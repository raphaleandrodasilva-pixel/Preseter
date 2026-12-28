#pragma once

#include <juce_core/juce_core.h>

namespace preseter::realtime
{
/** Estado da prioridade da thread de áudio, para o painel de diagnóstico. */
enum class State : int
{
    unknown = 0,   // o áudio ainda não começou
    normal,        // sem tempo real (o sistema não permitiu)
    pending,       // pedindo ao rtkit
    limits,        // SCHED_FIFO direto (limits.d / grupo audio)
    rtkit,         // concedido pelo rtkit (mesmo caminho do PipeWire)
    host,          // a thread já veio em tempo real (JACK / PipeWire-JACK)
    demoted        // passou do limite de CPU contínua e voltou ao normal
};

/** Chamar uma vez no início do processo: limita o tempo de CPU contínuo das
    threads de tempo real (exigência do rtkit) e, se estourar, rebaixa a thread
    de áudio em vez de deixar o kernel matar o motor. */
void installSafetyLimits();

/** Chamar no callback de áudio. Só faz algo na primeira vez de cada thread:
    anota a thread e tenta SCHED_FIFO. Sem alocação, sem bloqueio. */
void noteAudioThread() noexcept;

/** Chamar fora da thread de áudio quando o dispositivo inicia: espera a thread
    de áudio aparecer e, se o FIFO direto falhou, pede ao rtkit. */
void requestWhenAudioStarts();

State state() noexcept;
int priority() noexcept;
juce::String stateName();
}
