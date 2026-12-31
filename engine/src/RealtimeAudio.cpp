#include "RealtimeAudio.h"

#include <atomic>

#if JUCE_LINUX
 #include <pthread.h>
 #include <sched.h>
 #include <signal.h>
 #include <sys/resource.h>
 #include <sys/syscall.h>
 #include <unistd.h>
#endif

namespace preseter::realtime
{
namespace
{
std::atomic<int> currentState { (int) State::unknown };
std::atomic<int> currentPriority { 0 };
std::atomic<long> audioTid { 0 };
std::atomic<long> requestedTid { 0 };

/** Prioridade pedida: a mesma faixa do PipeWire (data-loop roda em RR 20). */
constexpr int kWantedPriority = 20;
/** Teto de CPU contínua em tempo real (µs). O callback dorme a cada bloco, então
    só estoura se o motor travar em laço; aí rebaixamos a thread. */
constexpr rlim_t kRtTimeSoftUs = 100000;
constexpr rlim_t kRtTimeHardUs = 200000;

void setState (State s, int prio = 0) noexcept
{
    currentState.store ((int) s, std::memory_order_relaxed);
    currentPriority.store (prio, std::memory_order_relaxed);
}

#if JUCE_LINUX
/** Espera depois do primeiro callback antes de pedir tempo real: a abertura do
    stream (PipeWire-JACK negociando portas e buffers na mesma thread) passava
    de 100 ms de CPU seguida e, em tempo real, derrubava o motor no boot. */
constexpr int kSettleMs = 1500;

void onRealtimeCpuExceeded (int) noexcept
{
    // Async-signal-safe: só syscalls e atômicos.
    const long tid = audioTid.load (std::memory_order_relaxed);
    if (tid > 0)
    {
        sched_param param {};
        param.sched_priority = 0;
        // O rtkit liga SCHED_RESET_ON_FORK; sem privilégio não dá para desligar
        // a flag, então pedir só SCHED_OTHER falhava com EPERM, a thread seguia
        // em tempo real e o kernel matava o motor (SIGKILL) aos 200 ms.
        int policy = SCHED_OTHER;
       #ifdef SCHED_RESET_ON_FORK
        policy |= SCHED_RESET_ON_FORK;
       #endif
        if (sched_setscheduler ((pid_t) tid, policy, &param) != 0)
            sched_setscheduler ((pid_t) tid, SCHED_OTHER, &param);
    }
    currentState.store ((int) State::demoted, std::memory_order_relaxed);
    currentPriority.store (0, std::memory_order_relaxed);
}

/** Teto de CPU contínua em tempo real. Também reaplicado antes de cada pedido ao
    rtkit: depois do primeiro SIGXCPU o kernel sobe o limite suave em 1 s, que
    passa do teto duro, e a próxima trava viraria SIGKILL direto. */
void applyRtTimeLimits() noexcept
{
    rlimit current {};
    if (getrlimit (RLIMIT_RTTIME, &current) != 0)
        return;
    rlimit limit {};
    limit.rlim_max = current.rlim_max == RLIM_INFINITY ? kRtTimeHardUs
                                                       : std::min (current.rlim_max, kRtTimeHardUs);
    limit.rlim_cur = std::min (kRtTimeSoftUs, limit.rlim_max);
    setrlimit (RLIMIT_RTTIME, &limit);
}

bool isRealtimePolicy (int policy) noexcept
{
    // O rtkit liga SCHED_RESET_ON_FORK junto com a política.
   #ifdef SCHED_RESET_ON_FORK
    policy &= ~SCHED_RESET_ON_FORK;
   #endif
    return policy == SCHED_FIFO || policy == SCHED_RR;
}

/** Política atual de uma thread pelo tid (funciona de qualquer thread). */
bool threadIsRealtime (long tid, int& prio) noexcept
{
    const int policy = sched_getscheduler ((pid_t) tid);
    if (! isRealtimePolicy (policy))
        return false;
    sched_param param {};
    if (sched_getparam ((pid_t) tid, &param) == 0)
        prio = param.sched_priority;
    return true;
}
#endif
} // namespace

void installSafetyLimits()
{
   #if JUCE_LINUX
    struct sigaction action {};
    action.sa_handler = onRealtimeCpuExceeded;
    sigemptyset (&action.sa_mask);
    sigaction (SIGXCPU, &action, nullptr);
    applyRtTimeLimits();
   #endif
}

void noteAudioThread() noexcept
{
   #if JUCE_LINUX
    thread_local bool seen = false;
    if (seen)
        return;
    seen = true;

    const long tid = (long) syscall (SYS_gettid);
    audioTid.store (tid, std::memory_order_relaxed);

    int prio = 0;
    if (threadIsRealtime (tid, prio))
    {
        setState (State::host, prio);
        return;
    }

    rlimit rtprio {};
    if (getrlimit (RLIMIT_RTPRIO, &rtprio) == 0 && rtprio.rlim_cur > 0)
    {
        sched_param param {};
        param.sched_priority = (int) std::min<rlim_t> (rtprio.rlim_cur, (rlim_t) kWantedPriority);
        if (pthread_setschedparam (pthread_self(), SCHED_FIFO, &param) == 0)
        {
            setState (State::limits, param.sched_priority);
            return;
        }
    }
    setState (State::pending);
   #endif
}

void requestWhenAudioStarts()
{
   #if JUCE_LINUX
    juce::Thread::launch ([]
    {
        // Espera o primeiro callback da thread nova (até ~5 s).
        for (int i = 0; i < 100; ++i)
        {
            const auto s = (State) currentState.load (std::memory_order_relaxed);
            if (s != State::unknown && audioTid.load (std::memory_order_relaxed) != requestedTid.load())
                break;
            juce::Thread::sleep (50);
        }
        const long tid = audioTid.load (std::memory_order_relaxed);
        if (tid <= 0 || (State) currentState.load() != State::pending)
            return;

        // Deixa a abertura do stream assentar antes de virar tempo real.
        for (int waited = 0; waited < kSettleMs; waited += 50)
        {
            juce::Thread::sleep (50);
            if (audioTid.load (std::memory_order_relaxed) != tid)
                return; // o áudio reiniciou: a próxima chamada cuida da thread nova
        }
        if ((State) currentState.load() != State::pending)
            return;

        applyRtTimeLimits();
        requestedTid.store (tid);

        // Mesmo pedido que o PipeWire faz ao rtkit. Roda fora do áudio; o
        // dbus-send vem com o sistema (pacote dbus).
        juce::ChildProcess call;
        const juce::StringArray args {
            "dbus-send", "--system", "--print-reply", "--reply-timeout=2000",
            "--dest=org.freedesktop.RealtimeKit1", "/org/freedesktop/RealtimeKit1",
            "org.freedesktop.RealtimeKit1.MakeThreadRealtimeWithPID",
            "uint64:" + juce::String ((juce::int64) getpid()),
            "uint64:" + juce::String ((juce::int64) tid),
            "uint32:" + juce::String (kWantedPriority)
        };
        if (call.start (args, juce::ChildProcess::wantStdOut | juce::ChildProcess::wantStdErr))
            call.waitForProcessToFinish (4000);

        // A thread pode ter sido trocada (reinício do áudio) enquanto pedíamos.
        if (audioTid.load() != tid)
            return;
        int prio = 0;
        if (threadIsRealtime (tid, prio))
            setState (State::rtkit, prio);
        else
            setState (State::normal);
    });
   #endif
}

State state() noexcept { return (State) currentState.load (std::memory_order_relaxed); }
int priority() noexcept { return currentPriority.load (std::memory_order_relaxed); }

juce::String stateName()
{
    switch (state())
    {
        case State::unknown: return "unknown";
        case State::normal:  return "normal";
        case State::pending: return "pending";
        case State::limits:  return "limits";
        case State::rtkit:   return "rtkit";
        case State::host:    return "host";
        case State::demoted: return "demoted";
    }
    return "unknown";
}
}
