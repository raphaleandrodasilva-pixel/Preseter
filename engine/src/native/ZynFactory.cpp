#include "ZynFactory.h"

#include "Misc/Part.h"
#include "Misc/Allocator.h"
#include "Misc/Microtonal.h"
#include "Misc/Time.h"
#include "Misc/Sync.h"
#include "Misc/XMLwrapper.h"
#include "DSP/FFTwrapper.h"
#include "Params/Controller.h"
#include "Params/ADnoteParameters.h"
#include "Synth/OscilGen.h"
#include "Params/SUBnoteParameters.h"
#include "Params/PADnoteParameters.h"
#include "Params/EnvelopeParams.h"
#include "Params/LFOParams.h"
#include "Effects/EffectMgr.h"
#include "Output.h"
#include "tlsf.h"

#include <algorithm>
#include <array>
#include <atomic>
#include <cmath>
#include <cstdint>
#include <cstdlib>
#include <cstring>
#include <memory>
#include <vector>

namespace preseter
{
namespace native
{
namespace
{
/** Contadores do Z0/Z2. Tudo atômico e sem I/O; o alocador do Part passa por aqui. */
struct ZynDiagnosticsCounters
{
    std::atomic<uint64_t> allocCount { 0 };
    std::atomic<uint64_t> allocBytes { 0 };
    std::atomic<uint64_t> freeCount { 0 };
    std::atomic<uint64_t> allocInAudio { 0 };
    std::atomic<uint64_t> freeInAudio { 0 };
    /** Só conta se o pool falhar e algo cair no heap (o normal é 0). */
    std::atomic<uint64_t> heapAllocCount { 0 };
    std::atomic<uint64_t> heapAllocInAudio { 0 };
    std::atomic<uint64_t> allocFailures { 0 };
    std::atomic<bool> inAudioBlock { false };
};

/** Perfil de uma carga de preset (só na message thread). */
struct ZynLoadProfile
{
    juce::String path;
    int index = -1;
    bool ok = false;
    int64_t fileBytes = 0;
    bool gzip = false;
    int loadXmlResult = 0;
    double createMs = 0.0;
    double loadXmlMs = 0.0;
    double applyParametersMs = 0.0;
    double initializeRtMs = 0.0;
    double prewarmMs = 0.0;
    double installMs = 0.0;
    double destroyOldMs = 0.0;
    double totalMs = 0.0;
};

static uint64_t diagTicksNow() noexcept
{
    return (uint64_t) juce::Time::getHighResolutionTicks();
}

static double diagTicksToMs (uint64_t ticks) noexcept
{
    const auto perSecond = juce::Time::getHighResolutionTicksPerSecond();
    return perSecond > 0 ? (double) ticks * 1000.0 / (double) perSecond : 0.0;
}

static double diagElapsedMs (uint64_t startTicks) noexcept
{
    return diagTicksToMs (diagTicksNow() - startTicks);
}

static bool isGzipFile (const juce::String& path)
{
    const juce::File file (path);
    juce::FileInputStream stream (file);
    if (! stream.openedOk())
        return false;

    char magic[2] {};
    return stream.read (magic, 2) == 2
        && (juce::uint8) magic[0] == 0x1f
        && (juce::uint8) magic[1] == 0x8b;
}

static juce::var profileToVar (const ZynLoadProfile& profile)
{
    return Obj()
        .set ("path", profile.path)
        .set ("index", profile.index)
        .set ("ok", profile.ok)
        .set ("fileBytes", (juce::int64) profile.fileBytes)
        .set ("gzip", profile.gzip)
        .set ("loadXmlResult", profile.loadXmlResult)
        .set ("createMs", profile.createMs)
        .set ("loadXmlMs", profile.loadXmlMs)
        .set ("applyParametersMs", profile.applyParametersMs)
        .set ("initializeRtMs", profile.initializeRtMs)
        .set ("prewarmMs", profile.prewarmMs)
        .set ("installMs", profile.installMs)
        .set ("destroyOldMs", profile.destroyOldMs)
        .set ("totalMs", profile.totalMs);
}

/** Marca o callback de áudio para os contadores do alocador. */
struct AudioBlockFlag
{
    explicit AudioBlockFlag (std::atomic<bool>& flagToUse) : flag (flagToUse)
    {
        flag.store (true, std::memory_order_relaxed);
    }

    ~AudioBlockFlag()
    {
        flag.store (false, std::memory_order_relaxed);
    }

    std::atomic<bool>& flag;
};

/**
 * Alocador do Part sobre uma arena TLSF pré-reservada.
 *
 * O Zyn aloca cada nota (AD/SUB/PAD) no NoteOn. Com malloc, isso acontece na
 * thread de áudio (Z0 mediu 1600 alocações em 20 notas). A arena de 8 MB é
 * criada junto com o instrumento, fora do áudio; o NoteOn só fatia o pool.
 * Se o pool acabar, a alocação falha e a nota é descartada — nunca cai no heap.
 */
class ZynPoolAllocator final : public zyn::Allocator
{
public:
    static constexpr size_t kArenaBytes = 8 * 1024 * 1024;

    explicit ZynPoolAllocator (ZynDiagnosticsCounters& countersToUse)
        : counters (countersToUse),
          arena (std::make_unique<char[]> (kArenaBytes)),
          tlsf (tlsf_create_with_pool (arena.get(), kArenaBytes))
    {
    }

    ~ZynPoolAllocator() override
    {
        if (tlsf != nullptr)
            tlsf_destroy (tlsf);
    }

    void* alloc_mem (size_t size) override
    {
        counters.allocCount.fetch_add (1, std::memory_order_relaxed);
        if (counters.inAudioBlock.load (std::memory_order_relaxed))
            counters.allocInAudio.fetch_add (1, std::memory_order_relaxed);

        void* memory = tlsf != nullptr ? tlsf_malloc (tlsf, size) : nullptr;
        if (memory == nullptr)
        {
            counters.allocFailures.fetch_add (1, std::memory_order_relaxed);
            return nullptr;
        }

        counters.allocBytes.fetch_add ((uint64_t) size, std::memory_order_relaxed);
        return memory;
    }

    void dealloc_mem (void* memory) override
    {
        counters.freeCount.fetch_add (1, std::memory_order_relaxed);
        if (counters.inAudioBlock.load (std::memory_order_relaxed))
            counters.freeInAudio.fetch_add (1, std::memory_order_relaxed);

        if (memory != nullptr && tlsf != nullptr)
            tlsf_free (tlsf, memory);
    }

    void addMemory (void*, size_t) override {}
    bool lowMemory (unsigned, size_t) const override { return false; }

private:
    ZynDiagnosticsCounters& counters;
    std::unique_ptr<char[]> arena;
    tlsf_t tlsf = nullptr;
};

constexpr int kZynBlockSize = 32;

/**
 * Um instrumento completo do Zyn, com tudo de que o Part depende.
 *
 * Como no MiddleWare do Zyn original, um preset novo é montado fora da thread
 * de áudio (carregar o XML, gerar as tabelas do PADsynth) e só depois troca de
 * lugar com o instrumento que está tocando. Assim a thread de áudio nunca lê
 * um Part pela metade. O Part é o último membro: é destruído primeiro.
 */
struct EnvelopeBase
{
    float attack = 0.009f;
    float decay = 0.009f;
    float release = 0.009f;
    int sustain = 64;
    /** `PA_val`: quantidade do envelope (no filtro é a profundidade da modulação). */
    int amount = 64;
};

/** Estado de um LFO do preset: profundidade (0–127), velocidade (Hz) e forma. */
struct LfoBase
{
    int intensity = 0;
    float rate = 1.0f;
    /** `PLFOtype`: 0 sine … 7 random. */
    int wave = 0;
};

/** Efeito interno do preset: tipo e os 3 parâmetros principais. */
struct FxBase
{
    int type = 0;
    std::array<unsigned char, 3> params { 64, 64, 64 };
};

/** Valores do preset usados como base dos macros. */
struct EngineBases
{
    std::array<float, NUM_KIT_ITEMS> adVolume {};
    std::array<float, NUM_KIT_ITEMS> subVolume {};
    std::array<int, NUM_KIT_ITEMS> padVolume {};
    std::array<EnvelopeBase, NUM_KIT_ITEMS> adAmp {};
    std::array<EnvelopeBase, NUM_KIT_ITEMS> adFilter {};
    std::array<EnvelopeBase, NUM_KIT_ITEMS> subAmp {};
    std::array<EnvelopeBase, NUM_KIT_ITEMS> subFilter {};
    std::array<EnvelopeBase, NUM_KIT_ITEMS> padAmp {};
    std::array<EnvelopeBase, NUM_KIT_ITEMS> padFilter {};
    /** `PDetune` cru do preset (8192 = sem detune). */
    std::array<int, NUM_KIT_ITEMS> adDetune {};
    std::array<int, NUM_KIT_ITEMS> subDetune {};
    std::array<int, NUM_KIT_ITEMS> padDetune {};
    /** `PBandwidth` do AD: escala junto com a largura estéreo. */
    std::array<int, NUM_KIT_ITEMS> adBandwidth {};
    /** `PStereo`/`Pstereo` do preset: 100% da largura devolve este valor. */
    std::array<bool, NUM_KIT_ITEMS> adStereo {};
    std::array<bool, NUM_KIT_ITEMS> subStereo {};
    std::array<bool, NUM_KIT_ITEMS> padStereo {};
    /** Motores ligados/desligados no preset ("Preset" em AD/SUB Engine). */
    std::array<bool, NUM_KIT_ITEMS> adEnabled {};
    std::array<bool, NUM_KIT_ITEMS> subEnabled {};
    /** Filtro e punch do preset (F1 dos motores), por kit item. */
    std::array<float, NUM_KIT_ITEMS> adFilterFreq {};
    std::array<float, NUM_KIT_ITEMS> adFilterQ {};
    std::array<int, NUM_KIT_ITEMS> adFilterType {};
    std::array<int, NUM_KIT_ITEMS> adFilterCategory {};
    std::array<int, NUM_KIT_ITEMS> adFilterStages {};
    std::array<int, NUM_KIT_ITEMS> adPunchStrength {};
    std::array<int, NUM_KIT_ITEMS> adPunchTime {};
    std::array<int, NUM_KIT_ITEMS> adPunchStretch {};
    std::array<int, NUM_KIT_ITEMS> adPunchVelSensing {};
    std::array<bool, NUM_KIT_ITEMS> subFilterEnabled {};
    std::array<float, NUM_KIT_ITEMS> subFilterFreq {};
    std::array<float, NUM_KIT_ITEMS> subFilterQ {};
    std::array<int, NUM_KIT_ITEMS> subFilterType {};
    std::array<int, NUM_KIT_ITEMS> subFilterCategory {};
    std::array<int, NUM_KIT_ITEMS> subFilterStages {};
    std::array<float, NUM_KIT_ITEMS> padFilterFreq {};
    std::array<float, NUM_KIT_ITEMS> padFilterQ {};
    std::array<int, NUM_KIT_ITEMS> padFilterType {};
    std::array<int, NUM_KIT_ITEMS> padFilterCategory {};
    std::array<int, NUM_KIT_ITEMS> padFilterStages {};
    /** F2: timbre do preset por kit item (AD guarda uma base por voz). */
    std::array<std::array<int, NUM_VOICES>, NUM_KIT_ITEMS> adWave {};
    std::array<std::array<int, NUM_VOICES>, NUM_KIT_ITEMS> adWaveShape {};
    std::array<int, NUM_KIT_ITEMS> subStages {};
    std::array<int, NUM_KIT_ITEMS> subBandwidth {};
    std::array<int, NUM_KIT_ITEMS> subMagType {};
    std::array<int, NUM_KIT_ITEMS> subBwStretch {};
    std::array<int, NUM_KIT_ITEMS> padBandwidth {};
    std::array<int, NUM_KIT_ITEMS> padBwScale {};
    std::array<int, NUM_KIT_ITEMS> padProfile {};
    std::array<int, NUM_KIT_ITEMS> padQuality {};
    /** F4: uníssono do preset por voz do ADsynth. */
    std::array<std::array<int, NUM_VOICES>, NUM_KIT_ITEMS> adUnisonSize {};
    std::array<std::array<int, NUM_VOICES>, NUM_KIT_ITEMS> adUnisonDetune {};
    std::array<std::array<int, NUM_VOICES>, NUM_KIT_ITEMS> adUnisonStereo {};
    /** Tipo e parâmetros originais dos 3 efeitos internos. */
    std::array<FxBase, 3> fx {};
    std::array<LfoBase, NUM_KIT_ITEMS> adFreqLfo {};
    std::array<LfoBase, NUM_KIT_ITEMS> adAmpLfo {};
    std::array<LfoBase, NUM_KIT_ITEMS> adFilterLfo {};
    std::array<LfoBase, NUM_KIT_ITEMS> padFreqLfo {};
    std::array<LfoBase, NUM_KIT_ITEMS> padAmpLfo {};
    std::array<LfoBase, NUM_KIT_ITEMS> padFilterLfo {};
};

struct ZynInstance
{
    EngineBases bases;
    std::unique_ptr<zyn::SYNTH_T> synth;
    std::unique_ptr<ZynPoolAllocator> allocator;
    std::unique_ptr<zyn::FFTwrapper> fft;
    std::unique_ptr<zyn::Microtonal> microtonal;
    std::unique_ptr<zyn::AbsTime> absTime;
    std::unique_ptr<zyn::Sync> sync;
    std::unique_ptr<zyn::Part> part;
};

class ZynProcessor final : public juce::AudioProcessor,
                           private juce::AsyncUpdater,
                           private juce::AudioProcessorValueTreeState::Listener
{
public:
    ZynProcessor()
        : AudioProcessor (BusesProperties().withOutput ("Output", juce::AudioChannelSet::stereo(), true)),
          apvts (*this, nullptr, "ZYN", createLayout())
    {
        setRateAndBufferSizeDetails (44100.0, 256);
        for (auto& word : heldNotes)
            word.store (0, std::memory_order_relaxed);
        for (auto& velocity : heldVelocity)
            velocity.store (100, std::memory_order_relaxed);

        auto fresh = createInstance (44100.0);
        finishInstance (*fresh);
        install (std::move (fresh));

        loader = std::make_unique<Loader> (*this);
        if (! loader->startThread (juce::Thread::Priority::low))
            loader.reset();

        apvts.addParameterListener ("padEngine", this);
    }

    ~ZynProcessor() override
    {
        // Nenhum reload pode começar depois que o processor está indo embora.
        cancelPendingUpdate();
        apvts.removeParameterListener ("padEngine", this);
        if (loader != nullptr)
            loader->stopThread (5000);
    }

    void setBankDirs (const juce::String& factory, const juce::String& user)
    {
        factoryDir = factory;
        userDir = user;
        scanPrograms();
    }

    void reloadBank()
    {
        const auto path = currentPath;
        scanPrograms();
        int found = -1;
        for (int i = 0; i < (int) programs.size(); ++i)
            if (programs[(size_t) i].path == path)
                found = i;
        if (found >= 0)
        {
            currentProgram = found;
            return;
        }
        currentProgram = juce::jlimit (0, juce::jmax (0, (int) programs.size() - 1), currentProgram);
    }

    int activeVoices() const { return voiceCount.load(); }

    void prepareToPlay (double sampleRate, int samplesPerBlock) override
    {
        juce::ignoreUnused (samplesPerBlock);
        const double rate = sampleRate > 0.0 ? sampleRate : 44100.0;
        fadeSampleRate = rate;
        audioRunning.store (false, std::memory_order_relaxed);
        fadeState.store (0, std::memory_order_relaxed);
        fadeGain = 1.0f;

        if (instance != nullptr && rate == currentSampleRate)
        {
            audioRunning.store (true, std::memory_order_relaxed);
            return;
        }

        // A taxa mudou: monta o mesmo instrumento na taxa nova.
        const auto saved = captureInstrument();
        auto fresh = createInstance (rate);
        if (saved.isNotEmpty())
            readInstrument (*fresh->part, saved);
        finishInstance (*fresh);
        prewarmInstance (*fresh);
        applyHeldNotes (*fresh);
        install (std::move (fresh));
        audioRunning.store (true, std::memory_order_relaxed);
    }

    void releaseResources() override
    {
        audioRunning.store (false, std::memory_order_relaxed);
        fadeState.store (0, std::memory_order_relaxed);
        fadeGain = 1.0f;
        const juce::SpinLock::ScopedLockType lock (instanceLock);
        if (instance != nullptr)
            instance->part->AllNotesOff();
    }

    bool isBusesLayoutSupported (const BusesLayout& layouts) const override
    {
        return layouts.getMainOutputChannelSet() == juce::AudioChannelSet::stereo()
            && layouts.getMainInputChannelSet() == juce::AudioChannelSet::disabled();
    }

    void processBlock (juce::AudioBuffer<float>& buffer, juce::MidiBuffer& midi) override
    {
        // Z0: só uma flag atômica por bloco; nenhum log/alocação aqui.
        AudioBlockFlag audioFlag (diagCounters.inAudioBlock);
        juce::ScopedNoDenormals noDenormals;
        buffer.clear();

        // Durante a troca de preset (só a troca de ponteiro) este bloco sai mudo.
        const juce::SpinLock::ScopedTryLockType lock (instanceLock);
        if (! lock.isLocked() || instance == nullptr)
        {
            midi.clear();
            return;
        }

        auto& part = *instance->part;
        applyMacros (part, false);

        // F2 do PADsynth: timbre que exige refazer as tabelas. Lido aqui (a
        // thread de áudio já lê o APVTS todo bloco) porque o listener só chega
        // na message thread — e o valor tem de ser visto mesmo sem ela.
        const auto padTimbre = readPadTimbre();
        if (padTimbre != lastPadTimbre)
        {
            lastPadTimbre = padTimbre;
            padTimbreDirty.store (true, std::memory_order_relaxed);
        }

        auto* left = buffer.getWritePointer (0);
        auto* right = buffer.getNumChannels() > 1 ? buffer.getWritePointer (1) : nullptr;
        const int numSamples = buffer.getNumSamples();
        const float gain = part.gain;
        const float pan = juce::jlimit (0.0f, 1.0f, part.panning);
        const float gainL = gain * std::sqrt (1.0f - pan);
        const float gainR = gain * std::sqrt (pan);

        int position = 0;
        auto it = midi.begin();
        const auto end = midi.end();

        // Fade de 8 ms: o worker espera a saída chegar a zero antes de trocar o
        // ponteiro e o preset novo entra subindo; sem isso a troca pode estalar.
        const int fade = fadeState.load (std::memory_order_relaxed);
        const float fadeStep = (float) (1.0 / juce::jmax (1.0, 0.008 * fadeSampleRate));

        // O Zyn sempre calcula blocos de 32 amostras. O que sobra de um bloco
        // fica guardado para o próximo buffer, então qualquer tamanho de buffer
        // da placa funciona sem estalos.
        while (position < numSamples)
        {
            if (pendingPos >= kZynBlockSize)
            {
                for (; it != end; ++it)
                {
                    const auto metadata = *it;
                    if (metadata.samplePosition >= position + kZynBlockSize)
                        break;
                    handleMidi (part, metadata.getMessage());
                }

                part.ComputePartSmps();
                ++(*instance->absTime); // o relógio do Zyn (LFOs com atraso e fade)
                std::memcpy (pendingL, part.partoutl, sizeof (pendingL));
                std::memcpy (pendingR, part.partoutr, sizeof (pendingR));
                pendingPos = 0;
            }

            const int count = juce::jmin (kZynBlockSize - pendingPos, numSamples - position);
            if (fade == 0)
            {
                for (int i = 0; i < count; ++i)
                {
                    left[position + i] += pendingL[pendingPos + i] * gainL;
                    if (right != nullptr)
                        right[position + i] += pendingR[pendingPos + i] * gainR;
                }
            }
            else
            {
                for (int i = 0; i < count; ++i)
                {
                    if (fade == 1)
                        fadeGain = juce::jmax (0.0f, fadeGain - fadeStep);
                    else
                        fadeGain = juce::jmin (1.0f, fadeGain + fadeStep);

                    left[position + i] += pendingL[pendingPos + i] * gainL * fadeGain;
                    if (right != nullptr)
                        right[position + i] += pendingR[pendingPos + i] * gainR * fadeGain;
                }
            }
            pendingPos += count;
            position += count;
        }

        if (fade == 1 && fadeGain <= 0.0f)
            fadeState.store (0, std::memory_order_relaxed);
        else if (fade == 2 && fadeGain >= 1.0f)
            fadeState.store (0, std::memory_order_relaxed);

        // Eventos do fim do buffer valem para o próximo bloco do Zyn.
        for (; it != end; ++it)
            handleMidi (part, (*it).getMessage());

        voiceCount.store (part.activeVoices());
        midi.clear();

        // F2 do PADsynth: as tabelas só podem ser refeitas sem nota soando (as
        // notas leem os buffers do PADnoteParameters). O reload entra quando
        // você solta as teclas; a troca tem fade, então a cauda não estala.
        if (padTimbreDirty.load (std::memory_order_relaxed) && noHeldNotes())
        {
            padTimbreDirty.store (false, std::memory_order_relaxed);
            if (loader != nullptr)
                loader->requestAsync (loadedProgram.load (std::memory_order_relaxed));
            else
                triggerAsyncUpdate();
        }
    }

    juce::AudioProcessorEditor* createEditor() override { return nullptr; }
    bool hasEditor() const override { return false; }
    const juce::String getName() const override { return "Preseter Zyn"; }
    bool acceptsMidi() const override { return true; }
    bool producesMidi() const override { return false; }
    bool isMidiEffect() const override { return false; }
    double getTailLengthSeconds() const override { return 2.0; }

    int getNumPrograms() override { return juce::jmax (1, (int) programs.size()); }
    int getCurrentProgram() override { return currentProgram; }

    void setCurrentProgram (int index) override
    {
        if (programs.empty())
            return;

        const int target = juce::jlimit (0, (int) programs.size() - 1, index);

        // O preset novo tem de soar como foi programado: os macros do painel
        // (cutoff, LFOs, largura, motores, FX) voltam ao neutro antes da carga,
        // senão `writeMacros` reaplica os ajustes do preset anterior por cima.
        resetMacrosToDefaults();

        if (loader != nullptr)
        {
            // O worker carrega e instala; esta thread espera o resultado para
            // manter o erro síncrono que o engine devolve ao renderer.
            loader->request (target);
            return;
        }

        loadProgramOnWorker (target);
    }

    /** Devolve todos os macros do painel ao valor padrão (neutro). */
    void resetMacrosToDefaults()
    {
        for (auto* parameterObject : getParameters())
            if (parameterObject != nullptr)
                parameterObject->setValueNotifyingHost (parameterObject->getDefaultValue());
    }

    /** Executa na thread do Loader (ou na message thread, sem loader). */
    bool loadProgramOnWorker (int target)
    {
        if (target < 0 || target >= (int) programs.size())
            return false;

        if (! loadPreset (programs[(size_t) target].path, target))
            return false;

        currentProgram = target;
        currentPath = programs[(size_t) target].path;
        loadedProgram.store (target, std::memory_order_relaxed);
        loadCounter.fetch_add (1, std::memory_order_relaxed);
        return true;
    }

    void setHeldNote (int note, int velocity, bool held)
    {
        if (note < 0 || note > 127)
            return;

        const size_t word = (size_t) (note / 64);
        const uint64_t bit = 1ull << (note % 64);
        if (held)
        {
            heldNotes[word].fetch_or (bit, std::memory_order_relaxed);
            heldVelocity[(size_t) note].store ((uint8_t) juce::jlimit (0, 127, velocity),
                                               std::memory_order_relaxed);
        }
        else
        {
            heldNotes[word].fetch_and (~bit, std::memory_order_relaxed);
        }
    }

    void clearHeldNotes()
    {
        heldNotes[0].store (0, std::memory_order_relaxed);
        heldNotes[1].store (0, std::memory_order_relaxed);
    }

    bool noHeldNotes() const
    {
        return heldNotes[0].load (std::memory_order_relaxed) == 0
            && heldNotes[1].load (std::memory_order_relaxed) == 0;
    }

    const juce::String getProgramName (int index) override
    {
        if (programs.empty())
            return "Init";
        const int target = juce::jlimit (0, (int) programs.size() - 1, index);
        return programs[(size_t) target].display;
    }

    void changeProgramName (int, const juce::String&) override {}

    void getStateInformation (juce::MemoryBlock& destData) override
    {
        juce::ValueTree root ("PreseterZyn");
        root.setProperty ("program", currentProgram, nullptr);
        root.setProperty ("programPath", currentPath, nullptr);
        root.appendChild (apvts.copyState(), nullptr);

        const auto instrument = captureInstrument();
        root.setProperty ("instrument", instrument, nullptr);

        if (auto xml = root.createXml())
            copyXmlToBinary (*xml, destData);
    }

    void setStateInformation (const void* data, int sizeInBytes) override
    {
        auto xml = getXmlFromBinary (data, sizeInBytes);
        if (xml == nullptr)
            return;

        auto root = juce::ValueTree::fromXml (*xml);
        if (! root.hasType ("PreseterZyn"))
            return;

        auto parameters = root.getChildWithName (apvts.state.getType());
        if (parameters.isValid())
            apvts.replaceState (parameters);

        const auto instrument = root.getProperty ("instrument").toString();
        if (instrument.isNotEmpty())
        {
            auto fresh = createInstance (currentSampleRate);
            if (readInstrument (*fresh->part, instrument))
            {
                finishInstance (*fresh);
                prewarmInstance (*fresh);
                applyHeldNotes (*fresh);
                install (std::move (fresh));
            }
        }

        const auto path = root.getProperty ("programPath").toString();
        int found = -1;
        for (int i = 0; i < (int) programs.size(); ++i)
            if (programs[(size_t) i].path == path)
                found = i;
        currentPath = path;
        currentProgram = found >= 0 ? found
                                    : juce::jlimit (0, juce::jmax (0, (int) programs.size() - 1),
                                                    (int) root.getProperty ("program", 0));
        macrosDirty.store (true);
    }

    // ---- Diagnóstico Z0 (message thread) ---------------------------------
    bool loadPresetForDiagnostics (const juce::String& path, juce::var& result)
    {
        const bool ok = loadPreset (path);
        result = Obj().set ("ok", ok).set ("profile", profileToVar (lastProfile));
        return ok;
    }

    juce::var describePrograms() const
    {
        juce::Array<juce::var> list;
        for (size_t i = 0; i < programs.size(); ++i)
        {
            const auto& program = programs[i];
            list.add (Obj()
                          .set ("index", (int) i)
                          .set ("display", program.display)
                          .set ("path", program.path)
                          .set ("fileBytes", (juce::int64) juce::File (program.path).getSize())
                          .set ("gzip", isGzipFile (program.path)));
        }
        return juce::var (list);
    }

    /**
     * Teste offline (U2): valores vivos que os macros escrevem no Part do preset
     * atual. É o que o modo `restore` compara antes/depois de mexer e voltar um
     * controle — determinístico, ao contrário de medir o áudio de novo.
     */
    /** Quais motores existem no preset atual (para a interface esmaecer o resto). */
    juce::var describeEnginePresence()
    {
        const juce::SpinLock::ScopedTryLockType lock (instanceLock);
        if (! lock.isLocked() || instance == nullptr)
            return {};

        bool ad = false, sub = false, pad = false;
        for (int n = 0; n < NUM_KIT_ITEMS; ++n)
        {
            ad  = ad  || instance->part->kit[n].adpars  != nullptr;
            sub = sub || instance->part->kit[n].subpars != nullptr;
            pad = pad || instance->part->kit[n].padpars != nullptr;
        }
        return Obj().set ("ad", ad).set ("sub", sub).set ("pad", pad);
    }

    juce::var describeMacroState()
    {
        juce::Array<juce::var> kit;
        juce::Array<juce::var> fx;

        {
            const juce::SpinLock::ScopedTryLockType lock (instanceLock);
            if (! lock.isLocked() || instance == nullptr)
                return {};

            const auto& part = *instance->part;
            for (int n = 0; n < NUM_KIT_ITEMS; ++n)
            {
                auto entry = Obj()
                                 .set ("index", n)
                                 .set ("adEnabled", part.kit[n].Padenabled)
                                 .set ("subEnabled", part.kit[n].Psubenabled)
                                 .set ("padEnabled", part.kit[n].Ppadenabled);

                if (part.kit[n].adpars != nullptr)
                {
                    const auto& global = part.kit[n].adpars->GlobalPar;
                    entry.set ("adStereo", global.PStereo)
                         .set ("adBandwidth", (int) global.PBandwidth)
                         .set ("vibratoRate", global.FreqLfo != nullptr ? global.FreqLfo->freq : 0.0f)
                         .set ("vibratoDepth", global.FreqLfo != nullptr ? (int) global.FreqLfo->Pintensity : 0)
                         .set ("ampLfoDepth", global.AmpLfo != nullptr ? (int) global.AmpLfo->Pintensity : 0)
                         .set ("filterLfoRate", global.FilterLfo != nullptr ? global.FilterLfo->freq : 0.0f)
                         .set ("filterLfoDepth", global.FilterLfo != nullptr ? (int) global.FilterLfo->Pintensity : 0)
                         .set ("punchStrength", (int) global.PPunchStrength)
                         .set ("punchTime", (int) global.PPunchTime)
                         .set ("punchStretch", (int) global.PPunchStretch)
                         .set ("punchVelocity", (int) global.PPunchVelocitySensing)
                         .set ("adWave", part.kit[n].adpars->VoicePar[0].OscilGn != nullptr
                             ? (int) part.kit[n].adpars->VoicePar[0].OscilGn->Pcurrentbasefunc : -1)
                         .set ("adWaveShape", part.kit[n].adpars->VoicePar[0].OscilGn != nullptr
                             ? (int) part.kit[n].adpars->VoicePar[0].OscilGn->Pbasefuncpar : -1)
                         .set ("adAmpAttack", global.AmpEnvelope != nullptr ? global.AmpEnvelope->A_dt : 0.0f)
                         .set ("adAmpSustain", global.AmpEnvelope != nullptr ? (int) global.AmpEnvelope->PS_val : 0)
                         .set ("adFilterAmount", global.FilterEnvelope != nullptr
                             ? (int) global.FilterEnvelope->PA_val : 0)
                         .set ("vibratoWave", global.FreqLfo != nullptr ? (int) global.FreqLfo->PLFOtype : -1)
                         .set ("filterLfoWave", global.FilterLfo != nullptr
                             ? (int) global.FilterLfo->PLFOtype : -1)
                         .set ("ampLfoWave", global.AmpLfo != nullptr ? (int) global.AmpLfo->PLFOtype : -1)
                         .set ("adUnisonSize", (int) part.kit[n].adpars->VoicePar[0].Unison_size)
                         .set ("adUnisonDetune", (int) part.kit[n].adpars->VoicePar[0].Unison_frequency_spread)
                         .set ("adUnisonStereo", (int) part.kit[n].adpars->VoicePar[0].Unison_stereo_spread);
                    if (global.GlobalFilter != nullptr)
                        entry.set ("adFilterFreq", global.GlobalFilter->basefreq)
                             .set ("adFilterQ", global.GlobalFilter->baseq)
                             .set ("adFilterType", (int) global.GlobalFilter->Ptype)
                             .set ("adFilterCategory", (int) global.GlobalFilter->Pcategory)
                             .set ("adFilterStages", (int) global.GlobalFilter->Pstages);
                }
                if (part.kit[n].subpars != nullptr)
                {
                    entry.set ("subStereo", part.kit[n].subpars->Pstereo)
                         .set ("subFilterEnabled", part.kit[n].subpars->PGlobalFilterEnabled)
                         .set ("subStages", (int) part.kit[n].subpars->Pnumstages)
                         .set ("subBandwidth", (int) part.kit[n].subpars->Pbandwidth)
                         .set ("subMagType", (int) part.kit[n].subpars->Phmagtype)
                         .set ("subBwStretch", (int) part.kit[n].subpars->Pbwscale)
                         .set ("subAmpAttack", part.kit[n].subpars->AmpEnvelope != nullptr
                             ? part.kit[n].subpars->AmpEnvelope->A_dt : 0.0f)
                         .set ("subAmpSustain", part.kit[n].subpars->AmpEnvelope != nullptr
                             ? (int) part.kit[n].subpars->AmpEnvelope->PS_val : 0)
                         .set ("subFilterAmount", part.kit[n].subpars->GlobalFilterEnvelope != nullptr
                             ? (int) part.kit[n].subpars->GlobalFilterEnvelope->PA_val : 0);
                    if (const auto* filter = part.kit[n].subpars->GlobalFilter)
                        entry.set ("subFilterFreq", filter->basefreq)
                             .set ("subFilterQ", filter->baseq)
                             .set ("subFilterType", (int) filter->Ptype)
                             .set ("subFilterCategory", (int) filter->Pcategory)
                             .set ("subFilterStages", (int) filter->Pstages);
                }
                if (part.kit[n].padpars != nullptr)
                {
                    entry.set ("padBandwidth", (int) part.kit[n].padpars->Pbandwidth)
                         .set ("padBwScale", (int) part.kit[n].padpars->Pbwscale)
                         .set ("padProfile", (int) part.kit[n].padpars->Phrpos.type)
                         .set ("padQuality", (int) part.kit[n].padpars->Pquality.samplesize)
                         .set ("padAmpAttack", part.kit[n].padpars->AmpEnvelope != nullptr
                             ? part.kit[n].padpars->AmpEnvelope->A_dt : 0.0f)
                         .set ("padAmpSustain", part.kit[n].padpars->AmpEnvelope != nullptr
                             ? (int) part.kit[n].padpars->AmpEnvelope->PS_val : 0)
                         .set ("padFilterAmount", part.kit[n].padpars->FilterEnvelope != nullptr
                             ? (int) part.kit[n].padpars->FilterEnvelope->PA_val : 0);
                }
                if (part.kit[n].padpars != nullptr && part.kit[n].padpars->GlobalFilter != nullptr)
                {
                    const auto* filter = part.kit[n].padpars->GlobalFilter;
                    entry.set ("padFilterFreq", filter->basefreq)
                         .set ("padFilterQ", filter->baseq)
                         .set ("padFilterType", (int) filter->Ptype)
                         .set ("padFilterCategory", (int) filter->Pcategory)
                         .set ("padFilterStages", (int) filter->Pstages);
                }

                kit.add (entry);
            }

            for (int i = 0; i < 3; ++i)
            {
                juce::Array<juce::var> params;
                for (int p = 0; p < 3; ++p)
                    params.add ((int) part.partefx[i]->geteffectparrt (p));

                fx.add (Obj()
                            .set ("index", i)
                            .set ("type", part.partefx[i]->geteffect())
                            .set ("params", juce::var (params)));
            }
        }

        return Obj().set ("program", currentProgram)
                    .set ("kit", juce::var (kit))
                    .set ("fx", juce::var (fx));
    }

    juce::var describeDiagnostics()
    {
        juce::var partInfo;
        {
            const juce::SpinLock::ScopedTryLockType lock (instanceLock);
            if (lock.isLocked() && instance != nullptr)
            {
                const auto& part = *instance->part;
                juce::Array<juce::var> kit;
                for (int n = 0; n < NUM_KIT_ITEMS; ++n)
                    kit.add (Obj()
                                 .set ("enabled", part.kit[n].Penabled)
                                 .set ("add", part.kit[n].Padenabled)
                                 .set ("sub", part.kit[n].Psubenabled)
                                 .set ("pad", part.kit[n].Ppadenabled));

                partInfo = Obj()
                    .set ("volume", part.Volume)
                    .set ("panning", (int) part.Ppanning)
                    .set ("velSensitivity", (int) part.Pvelsns)
                    .set ("velOffset", (int) part.Pveloffs)
                    .set ("keyLimit", (int) part.Pkeylimit)
                    .set ("minKey", (int) part.Pminkey)
                    .set ("maxKey", (int) part.Pmaxkey)
                    .set ("legato", part.Plegatomode)
                    .set ("portamento", part.ctl.portamento.portamento)
                    .set ("portamentoTime", (int) part.ctl.portamento.time)
                    .set ("bendRangeCents", (int) part.ctl.pitchwheel.bendrange)
                    .set ("modWheelDepth", (int) part.ctl.modwheel.depth)
                    .set ("filterCutoffDepth", (int) part.ctl.filtercutoff.depth)
                    .set ("filterQDepth", (int) part.ctl.filterq.depth)
                    .set ("cutoffData", part.ctl.filtercutoff.data)
                    .set ("resonanceData", part.ctl.filterq.data)
                    .set ("bendRangeDownCents", (int) part.ctl.pitchwheel.bendrange_down)
                    .set ("splitBend", part.ctl.pitchwheel.is_split)
                    .set ("portamentoProportional", part.ctl.portamento.proportional)
                    .set ("portamentoPropRate", (int) part.ctl.portamento.propRate)
                    .set ("portamentoPropDepth", (int) part.ctl.portamento.propDepth)
                    .set ("panningDepth", (int) part.ctl.panning.depth)
                    .set ("bandwidthDepth", (int) part.ctl.bandwidth.depth)
                    .set ("resonanceCenterDepth", (int) part.ctl.resonancecenter.depth)
                    .set ("resonanceBandwidthDepth", (int) part.ctl.resonancebandwidth.depth)
                    .set ("volumeReceive", part.ctl.volume.receive)
                    .set ("fmAmpReceive", part.ctl.fmamp.receive)
                    .set ("adVolume", part.kit[0].adpars != nullptr ? part.kit[0].adpars->GlobalPar.Volume : 0.0f)
                    .set ("subVolume", part.kit[0].subpars != nullptr ? part.kit[0].subpars->Volume : 0.0f)
                    .set ("padVolume", part.kit[0].padpars != nullptr ? (int) part.kit[0].padpars->PVolume : 0)
                    .set ("ampAttack", part.kit[0].adpars != nullptr && part.kit[0].adpars->GlobalPar.AmpEnvelope != nullptr
                        ? part.kit[0].adpars->GlobalPar.AmpEnvelope->A_dt : 0.0f)
                    .set ("ampSustain", part.kit[0].adpars != nullptr && part.kit[0].adpars->GlobalPar.AmpEnvelope != nullptr
                        ? (int) part.kit[0].adpars->GlobalPar.AmpEnvelope->PS_val : 0)
                    .set ("filterAttack", part.kit[0].adpars != nullptr && part.kit[0].adpars->GlobalPar.FilterEnvelope != nullptr
                        ? part.kit[0].adpars->GlobalPar.FilterEnvelope->A_dt : 0.0f)
                    .set ("filterAmount", part.kit[0].adpars != nullptr && part.kit[0].adpars->GlobalPar.FilterEnvelope != nullptr
                        ? (int) part.kit[0].adpars->GlobalPar.FilterEnvelope->PA_val : 0)
                    .set ("adDetune", part.kit[0].adpars != nullptr
                        ? (int) part.kit[0].adpars->GlobalPar.PDetune : 0)
                    .set ("adStereo", part.kit[0].adpars != nullptr
                        ? part.kit[0].adpars->GlobalPar.PStereo : false)
                    .set ("adBandwidth", part.kit[0].adpars != nullptr
                        ? (int) part.kit[0].adpars->GlobalPar.PBandwidth : 0)
                    .set ("adWave", part.kit[0].adpars != nullptr
                        && part.kit[0].adpars->VoicePar[0].OscilGn != nullptr
                        ? (int) part.kit[0].adpars->VoicePar[0].OscilGn->Pcurrentbasefunc : -1)
                    .set ("adWaveShape", part.kit[0].adpars != nullptr
                        && part.kit[0].adpars->VoicePar[0].OscilGn != nullptr
                        ? (int) part.kit[0].adpars->VoicePar[0].OscilGn->Pbasefuncpar : -1)
                    .set ("subStages", part.kit[0].subpars != nullptr
                        ? (int) part.kit[0].subpars->Pnumstages : 0)
                    .set ("subBandwidth", part.kit[0].subpars != nullptr
                        ? (int) part.kit[0].subpars->Pbandwidth : 0)
                    .set ("subMagType", part.kit[0].subpars != nullptr
                        ? (int) part.kit[0].subpars->Phmagtype : 0)
                    .set ("subBwStretch", part.kit[0].subpars != nullptr
                        ? (int) part.kit[0].subpars->Pbwscale : 0)
                    .set ("padBandwidth", part.kit[0].padpars != nullptr
                        ? (int) part.kit[0].padpars->Pbandwidth : 0)
                    .set ("padBwScale", part.kit[0].padpars != nullptr
                        ? (int) part.kit[0].padpars->Pbwscale : 0)
                    .set ("padProfile", part.kit[0].padpars != nullptr
                        ? (int) part.kit[0].padpars->Phrpos.type : 0)
                    .set ("padQuality", part.kit[0].padpars != nullptr
                        ? (int) part.kit[0].padpars->Pquality.samplesize : 0)
                    .set ("vibratoIntensity", part.kit[0].adpars != nullptr
                        && part.kit[0].adpars->GlobalPar.FreqLfo != nullptr
                        ? (int) part.kit[0].adpars->GlobalPar.FreqLfo->Pintensity : -1)
                    .set ("vibratoRate", part.kit[0].adpars != nullptr
                        && part.kit[0].adpars->GlobalPar.FreqLfo != nullptr
                        ? part.kit[0].adpars->GlobalPar.FreqLfo->freq : 0.0f)
                    .set ("filterLfoIntensity", part.kit[0].adpars != nullptr
                        && part.kit[0].adpars->GlobalPar.FilterLfo != nullptr
                        ? (int) part.kit[0].adpars->GlobalPar.FilterLfo->Pintensity : -1)
                    .set ("ampLfoIntensity", part.kit[0].adpars != nullptr
                        && part.kit[0].adpars->GlobalPar.AmpLfo != nullptr
                        ? (int) part.kit[0].adpars->GlobalPar.AmpLfo->Pintensity : -1)
                    .set ("fx1Type", part.partefx[0]->geteffect())
                    .set ("fx2Type", part.partefx[1]->geteffect())
                    .set ("fx3Type", part.partefx[2]->geteffect())
                    .set ("expressionReceive", part.ctl.expression.receive)
                    .set ("sustainReceive", part.ctl.sustain.receive)
                    .set ("kit", juce::var (kit));
            }
        }

        return Obj()
            .set ("last", profileToVar (lastProfile))
            .set ("allocCount", (juce::int64) diagCounters.allocCount.load())
            .set ("allocBytes", (juce::int64) diagCounters.allocBytes.load())
            .set ("freeCount", (juce::int64) diagCounters.freeCount.load())
            .set ("allocInAudio", (juce::int64) diagCounters.allocInAudio.load())
            .set ("freeInAudio", (juce::int64) diagCounters.freeInAudio.load())
            .set ("heapAllocCount", (juce::int64) diagCounters.heapAllocCount.load())
            .set ("heapAllocInAudio", (juce::int64) diagCounters.heapAllocInAudio.load())
            .set ("allocFailures", (juce::int64) diagCounters.allocFailures.load())
            .set ("arenaBytes", (juce::int64) ZynPoolAllocator::kArenaBytes)
            .set ("programCount", (int) programs.size())
            .set ("loadCount", loadCounter.load (std::memory_order_relaxed))
            .set ("padTimbreDirty", padTimbreDirty.load (std::memory_order_relaxed))
            .set ("currentProgram", currentProgram)
            .set ("activeVoices", activeVoices())
            .set ("blockSize", kZynBlockSize)
            .set ("sampleRate", currentSampleRate)
            .set ("part", partInfo);
    }

    void resetDiagnostics()
    {
        diagCounters.allocCount.store (0);
        diagCounters.allocBytes.store (0);
        diagCounters.freeCount.store (0);
        diagCounters.allocInAudio.store (0);
        diagCounters.freeInAudio.store (0);
        diagCounters.heapAllocCount.store (0);
        diagCounters.heapAllocInAudio.store (0);
        diagCounters.allocFailures.store (0);
        lastProfile = ZynLoadProfile {};
    }

private:
    struct Program
    {
        juce::String path;
        juce::String display;
    };

    struct MacroState
    {
        float volume = 0.0f;
        float pan = 0.0f;
        int voices = 32;
        int keyShift = 0;
        bool mono = false;
        bool fx[3] = { false, false, false };

        int velSensitivity = 64;
        int velOffset = 64;
        int keyLimit = 15;
        int minKey = 0;
        int maxKey = 127;
        bool portamento = false;
        int portamentoTime = 64;
        bool legato = false;

        int bendRange = 2; // semitons
        int modWheelDepth = 80;
        int filterCutoffDepth = 64;
        int filterQDepth = 64;
        int cutoff = 64;      // 64 = neutro; offset ao vivo via controlador
        int resonance = 64;   // 64 = neutro
        bool expressionReceive = true;
        bool sustainReceive = true;

        int bendRangeDown = 0;
        bool splitBend = false;
        bool portamentoProportional = false;
        int portamentoPropRate = 80;
        int portamentoPropDepth = 90;
        int portamentoPitchThresh = 3;
        int panningDepth = 64;
        int bandwidthDepth = 64;
        int resonanceCenterDepth = 64;
        int resonanceBandwidthDepth = 64;
        bool volumeReceive = true;
        bool fmAmpReceive = true;

        float adVolume = 0.0f;  // offset em dB
        float subVolume = 0.0f; // offset em dB
        int padVolume = 0;      // offset em unidades 0..127

        float ampAttack = 1.0f;
        float ampDecay = 1.0f;
        float ampRelease = 1.0f;
        int ampSustain = 0;
        float filterAttack = 1.0f;
        float filterDecay = 1.0f;
        float filterRelease = 1.0f;
        int filterSustain = 0;

        /** -1 = manter o que veio no preset; 0 = desligar; 1 = ligar. */
        int adEngine = -1;
        int subEngine = -1;
        /** PADsynth exige `applyparameters` (tabelas): o reload roda no worker. */
        int padEngine = -1;

        /**
         * F1 dos motores: filtro e punch como offsets sobre o preset.
         * Filtro: corte em cents (0 = preset), Q como multiplicador (1 = preset),
         * tipo/categoria/estágios com -1 = preset.
         */
        float adFilterCutoff = 0.0f;
        float adFilterQ = 1.0f;
        int adFilterType = -1;
        int adFilterCategory = -1;
        int adFilterStages = -1;
        int adPunchStrength = 0;
        int adPunchTime = 0;
        int adPunchStretch = 0;
        int adPunchVelSensing = 0;

        int subFilterEnabled = -1;
        float subFilterCutoff = 0.0f;
        float subFilterQ = 1.0f;
        int subFilterType = -1;
        int subFilterCategory = -1;
        int subFilterStages = -1;

        float padFilterCutoff = 0.0f;
        float padFilterQ = 1.0f;
        int padFilterType = -1;
        int padFilterCategory = -1;
        int padFilterStages = -1;

        /**
         * F2 dos motores: timbre. -1 = "Preset" (mantém o que veio no .xiz).
         * AD/SUB escrevem ao vivo; PAD entra assado no próximo reload porque o
         * `applyparameters` refaz as tabelas (e as notas em curso leem delas).
         */
        int adWave = -1;
        int adWaveShape = -1;
        int subStages = -1;
        int subBandwidth = -1;
        int subMagType = -1;
        int subBwStretch = -1;
        int padBandwidth = -1;
        int padBwScale = -1;
        int padProfile = -1;
        int padQuality = -1;

        /**
         * F3: envelope de amplitude por motor, multiplicando o global
         * (1 = neutro; sustain é offset) e quantidade do envelope de filtro
         * somada à global. A forma dos LFOs vale para AD e PAD.
         */
        float adAmpAttack = 1.0f;
        float adAmpDecay = 1.0f;
        float adAmpRelease = 1.0f;
        int adAmpSustain = 0;
        float subAmpAttack = 1.0f;
        float subAmpDecay = 1.0f;
        float subAmpRelease = 1.0f;
        int subAmpSustain = 0;
        float padAmpAttack = 1.0f;
        float padAmpDecay = 1.0f;
        float padAmpRelease = 1.0f;
        int padAmpSustain = 0;
        int adFilterAmount = 0;
        int subFilterAmount = 0;
        int padFilterAmount = 0;
        /** -1 = forma do preset; 0 sine … 7 random. */
        int vibratoWave = -1;
        int filterLfoWave = -1;
        int ampLfoWave = -1;

        /** F4: uníssono do ADsynth (todas as vozes); -1 = preset. */
        int adUnisonSize = -1;
        int adUnisonDetune = -1;
        int adUnisonStereo = -1;

        /** Offset em `PA_val` do envelope de filtro (0 = neutro, 64 = máximo). */
        int filterEnvAmount = 0;
        /** Detune fino em cents somado ao preset (0 = neutro). */
        float detune = 0.0f;
        /** Largura estéreo: 100% = preset, 0% = mono, 200% = dobro. */
        float stereoWidth = 100.0f;
        /** Multiplicadores da velocidade e offsets da profundidade dos LFOs. */
        float vibratoRate = 1.0f;
        int vibratoDepth = 0;
        float filterLfoRate = 1.0f;
        int filterLfoDepth = 0;
        float ampLfoRate = 1.0f;
        int ampLfoDepth = 0;

        /** -1 = manter; 0..10 = tipo; P1..P3 só valem quando o tipo é escolhido. */
        int fxType[3] = { -1, -1, -1 };
        int fxParam[3][3] = { { 64, 64, 64 }, { 64, 64, 64 }, { 64, 64, 64 } };

        bool operator== (const MacroState& other) const
        {
            return volume == other.volume && pan == other.pan && voices == other.voices
                && keyShift == other.keyShift && mono == other.mono
                && fx[0] == other.fx[0] && fx[1] == other.fx[1] && fx[2] == other.fx[2]
                && velSensitivity == other.velSensitivity && velOffset == other.velOffset
                && keyLimit == other.keyLimit && minKey == other.minKey && maxKey == other.maxKey
                && portamento == other.portamento && portamentoTime == other.portamentoTime
                && legato == other.legato && bendRange == other.bendRange
                && modWheelDepth == other.modWheelDepth
                && filterCutoffDepth == other.filterCutoffDepth
                && filterQDepth == other.filterQDepth
                && cutoff == other.cutoff && resonance == other.resonance
                && expressionReceive == other.expressionReceive
                && sustainReceive == other.sustainReceive
                && bendRangeDown == other.bendRangeDown && splitBend == other.splitBend
                && portamentoProportional == other.portamentoProportional
                && portamentoPropRate == other.portamentoPropRate
                && portamentoPropDepth == other.portamentoPropDepth
                && portamentoPitchThresh == other.portamentoPitchThresh
                && panningDepth == other.panningDepth && bandwidthDepth == other.bandwidthDepth
                && resonanceCenterDepth == other.resonanceCenterDepth
                && resonanceBandwidthDepth == other.resonanceBandwidthDepth
                && volumeReceive == other.volumeReceive && fmAmpReceive == other.fmAmpReceive
                && adVolume == other.adVolume && subVolume == other.subVolume
                && padVolume == other.padVolume
                && ampAttack == other.ampAttack && ampDecay == other.ampDecay
                && ampRelease == other.ampRelease && ampSustain == other.ampSustain
                && filterAttack == other.filterAttack && filterDecay == other.filterDecay
                && filterRelease == other.filterRelease && filterSustain == other.filterSustain
                && adEngine == other.adEngine && subEngine == other.subEngine
                && padEngine == other.padEngine
                && adFilterCutoff == other.adFilterCutoff && adFilterQ == other.adFilterQ
                && adFilterType == other.adFilterType && adFilterCategory == other.adFilterCategory
                && adFilterStages == other.adFilterStages
                && adPunchStrength == other.adPunchStrength && adPunchTime == other.adPunchTime
                && adPunchStretch == other.adPunchStretch && adPunchVelSensing == other.adPunchVelSensing
                && subFilterEnabled == other.subFilterEnabled
                && subFilterCutoff == other.subFilterCutoff && subFilterQ == other.subFilterQ
                && subFilterType == other.subFilterType && subFilterCategory == other.subFilterCategory
                && subFilterStages == other.subFilterStages
                && padFilterCutoff == other.padFilterCutoff && padFilterQ == other.padFilterQ
                && padFilterType == other.padFilterType && padFilterCategory == other.padFilterCategory
                && padFilterStages == other.padFilterStages
                && adWave == other.adWave && adWaveShape == other.adWaveShape
                && subStages == other.subStages && subBandwidth == other.subBandwidth
                && subMagType == other.subMagType && subBwStretch == other.subBwStretch
                && padBandwidth == other.padBandwidth && padBwScale == other.padBwScale
                && padProfile == other.padProfile && padQuality == other.padQuality
                && adAmpAttack == other.adAmpAttack && adAmpDecay == other.adAmpDecay
                && adAmpRelease == other.adAmpRelease && adAmpSustain == other.adAmpSustain
                && subAmpAttack == other.subAmpAttack && subAmpDecay == other.subAmpDecay
                && subAmpRelease == other.subAmpRelease && subAmpSustain == other.subAmpSustain
                && padAmpAttack == other.padAmpAttack && padAmpDecay == other.padAmpDecay
                && padAmpRelease == other.padAmpRelease && padAmpSustain == other.padAmpSustain
                && adFilterAmount == other.adFilterAmount
                && subFilterAmount == other.subFilterAmount
                && padFilterAmount == other.padFilterAmount
                && vibratoWave == other.vibratoWave
                && filterLfoWave == other.filterLfoWave
                && ampLfoWave == other.ampLfoWave
                && adUnisonSize == other.adUnisonSize
                && adUnisonDetune == other.adUnisonDetune
                && adUnisonStereo == other.adUnisonStereo
                && filterEnvAmount == other.filterEnvAmount && detune == other.detune
                && stereoWidth == other.stereoWidth
                && vibratoRate == other.vibratoRate && vibratoDepth == other.vibratoDepth
                && filterLfoRate == other.filterLfoRate && filterLfoDepth == other.filterLfoDepth
                && ampLfoRate == other.ampLfoRate && ampLfoDepth == other.ampLfoDepth
                && fxType[0] == other.fxType[0] && fxType[1] == other.fxType[1]
                && fxType[2] == other.fxType[2]
                && fxParam[0][0] == other.fxParam[0][0] && fxParam[0][1] == other.fxParam[0][1]
                && fxParam[0][2] == other.fxParam[0][2]
                && fxParam[1][0] == other.fxParam[1][0] && fxParam[1][1] == other.fxParam[1][1]
                && fxParam[1][2] == other.fxParam[1][2]
                && fxParam[2][0] == other.fxParam[2][0] && fxParam[2][1] == other.fxParam[2][1]
                && fxParam[2][2] == other.fxParam[2][2];
        }
    };

    /** Carrega presets numa thread de baixa prioridade; a message thread
        espera o resultado para manter o erro síncrono do Z1. */
    class Loader final : public juce::Thread
    {
    public:
        explicit Loader (ZynProcessor& ownerToUse)
            : juce::Thread ("Zyn preset loader"), owner (ownerToUse)
        {
        }

        ~Loader() override
        {
            stopThread (5000);
        }

        bool request (int index)
        {
            pending.store (index, std::memory_order_relaxed);
            done.reset();
            wake.signal();
            if (! done.wait (120000))
                return false;
            return result.load (std::memory_order_relaxed);
        }

        /** Pedido sem espera (thread de áudio: F2 do PADsynth). */
        void requestAsync (int index)
        {
            asyncPending.store (index, std::memory_order_relaxed);
            wake.signal();
        }

        void run() override
        {
            setPriority (juce::Thread::Priority::low); // longe do áudio

            while (! threadShouldExit())
            {
                if (! wake.wait (100))
                    continue;
                wake.reset();

                const int index = pending.exchange (-1, std::memory_order_relaxed);
                if (index >= 0)
                {
                    result.store (owner.loadProgramOnWorker (index), std::memory_order_relaxed);
                    done.signal();
                }

                const int asyncIndex = asyncPending.exchange (-1, std::memory_order_relaxed);
                if (asyncIndex >= 0)
                {
                    owner.loadProgramOnWorker (asyncIndex);
                    if (asyncPending.load (std::memory_order_relaxed) >= 0)
                        wake.signal();
                }
            }
        }

    private:
        std::atomic<int> asyncPending { -1 };
        ZynProcessor& owner;
        std::atomic<int> pending { -1 };
        std::atomic<bool> result { false };
        juce::WaitableEvent wake { false };
        juce::WaitableEvent done { false };
    };

    /** Declarado antes de `instance` para sobreviver à destruição do Part,
        que devolve memória pelo mesmo alocador. */
    ZynDiagnosticsCounters diagCounters;
    /** Só a message thread escreve/lê. */
    ZynLoadProfile lastProfile;

    juce::AudioProcessorValueTreeState apvts;

    /** Instrumento que está tocando. Troca só sob `instanceLock`. */
    std::unique_ptr<ZynInstance> instance;
    juce::SpinLock instanceLock;
    std::unique_ptr<Loader> loader;

    /** Fade de 8 ms na troca: 0 = parado, 1 = saindo, 2 = entrando. */
    std::atomic<int> fadeState { 0 };
    std::atomic<bool> audioRunning { false };
    float fadeGain = 1.0f;          // só a thread de áudio escreve
    double fadeSampleRate = 44100.0;

    /** Notas seguradas (128 bits) e última velocity, para re-articular no preset novo. */
    std::array<std::atomic<uint64_t>, 2> heldNotes;
    std::array<std::atomic<uint8_t>, 128> heldVelocity;

    int gzipCompression = 1;
    int interpolation = 0;
    double currentSampleRate = 44100.0;

    std::vector<Program> programs;
    juce::String factoryDir;
    juce::String userDir;
    int currentProgram = 0;
    juce::String currentPath;

    // Só a thread de áudio usa (sob instanceLock).
    MacroState lastMacros;
    float pendingL[kZynBlockSize] {};
    float pendingR[kZynBlockSize] {};
    int pendingPos = kZynBlockSize;

    std::atomic<bool> macrosDirty { true };
    /** Valor de `padEngine` já assado no instrumento atual (para não recarregar à toa). */
    std::atomic<int> bakedPadEngine { -1 };
    /** F2 do PADsynth: mudou o timbre e falta recarregar quando não houver nota. */
    std::atomic<bool> padTimbreDirty { false };
    /** Programa já carregado (a thread de áudio pede o reload do timbre). */
    std::atomic<int> loadedProgram { 0 };
    /** Cargas concluídas (o teste espera o reload do timbre do PAD). */
    std::atomic<int> loadCounter { 0 };
    /** Últimos valores de timbre do PAD aplicados (lidos pela thread de áudio). */
    std::array<int, 4> lastPadTimbre { -9999, -9999, -9999, -9999 };

    std::atomic<int> voiceCount { 0 };
    /** Posição atual da alavanca (-8192..8191), levada para o próximo preset. */
    std::atomic<int> pitchWheel { 0 };

    static juce::AudioProcessorValueTreeState::ParameterLayout createLayout()
    {
        juce::AudioProcessorValueTreeState::ParameterLayout layout;
        layout.add (std::make_unique<juce::AudioParameterFloat> (
            juce::ParameterID { "volume", 1 }, "Volume",
            juce::NormalisableRange<float> (-40.0f, 13.3f, 0.1f), 0.0f));
        layout.add (std::make_unique<juce::AudioParameterFloat> (
            juce::ParameterID { "pan", 1 }, "Pan",
            juce::NormalisableRange<float> (-1.0f, 1.0f, 0.01f), 0.0f));
        layout.add (std::make_unique<juce::AudioParameterInt> (
            juce::ParameterID { "voices", 1 }, "Voices", 0, 64, 32));
        layout.add (std::make_unique<juce::AudioParameterInt> (
            juce::ParameterID { "keyShift", 1 }, "Key Shift", -24, 24, 0));
        layout.add (std::make_unique<juce::AudioParameterBool> (
            juce::ParameterID { "mono", 1 }, "Mono", false));
        layout.add (std::make_unique<juce::AudioParameterBool> (
            juce::ParameterID { "fx1", 1 }, "FX1 Bypass", false));
        layout.add (std::make_unique<juce::AudioParameterBool> (
            juce::ParameterID { "fx2", 1 }, "FX2 Bypass", false));
        layout.add (std::make_unique<juce::AudioParameterBool> (
            juce::ParameterID { "fx3", 1 }, "FX3 Bypass", false));

        const auto addInt = [&layout] (const char* id, const char* name,
                                       int min, int max, int defaultValue)
        {
            layout.add (std::make_unique<juce::AudioParameterInt> (
                juce::ParameterID { id, 1 }, name, min, max, defaultValue));
        };
        const auto addBool = [&layout] (const char* id, const char* name, bool defaultValue)
        {
            layout.add (std::make_unique<juce::AudioParameterBool> (
                juce::ParameterID { id, 1 }, name, defaultValue));
        };
        const auto addFloat = [&layout] (const char* id, const char* name,
                                         float min, float max, float step, float defaultValue)
        {
            layout.add (std::make_unique<juce::AudioParameterFloat> (
                juce::ParameterID { id, 1 }, name,
                juce::NormalisableRange<float> (min, max, step), defaultValue));
        };

        addInt ("velSensitivity", "Vel Sensitivity", 0, 127, 64);
        addInt ("velOffset", "Vel Offset", 0, 127, 64);
        addInt ("keyLimit", "Key Limit", 0, 127, 15);
        addInt ("minKey", "Min Key", 0, 127, 0);
        addInt ("maxKey", "Max Key", 0, 127, 127);
        addBool ("portamento", "Portamento", false);
        addInt ("portamentoTime", "Portamento Time", 0, 127, 64);
        addBool ("legato", "Legato", false);
        addInt ("bendRange", "Bend Range", -24, 24, 2);
        addInt ("modWheelDepth", "Mod Wheel Depth", 0, 127, 80);
        addInt ("filterCutoffDepth", "Filter Cutoff Depth", 0, 127, 64);
        addInt ("filterQDepth", "Filter Q Depth", 0, 127, 64);
        addInt ("cutoff", "Cutoff", 0, 127, 64);
        addInt ("resonance", "Resonance", 0, 127, 64);
        addBool ("expressionReceive", "Expression Receive", true);
        addBool ("sustainReceive", "Sustain Receive", true);
        addInt ("adEngine", "AD Engine", -1, 1, -1);
        addInt ("subEngine", "SUB Engine", -1, 1, -1);
        addInt ("padEngine", "PAD Engine", -1, 1, -1);

        // F1 dos motores: filtro (categoria/tipo/estágios/corte/Q) e punch do
        // ADsynth, filtro do SUBsynth e do PADsynth. Tudo offset sobre o preset:
        // 0 cents / ×1 / "Preset" = neutro. O Zyn já atualiza notas em andamento
        // (FilterParams::changed), então vale ao vivo.
        addFloat ("adFilterCutoff", "AD Filter Cutoff", -4800.0f, 4800.0f, 10.0f, 0.0f);
        addFloat ("adFilterQ", "AD Filter Q", 0.25f, 4.0f, 0.01f, 1.0f);
        addInt ("adFilterType", "AD Filter Type", -1, 8, -1);
        addInt ("adFilterCategory", "AD Filter Category", -1, 4, -1);
        addInt ("adFilterStages", "AD Filter Stages", -1, 5, -1);
        addInt ("adPunchStrength", "AD Punch Strength", -127, 127, 0);
        addInt ("adPunchTime", "AD Punch Time", -127, 127, 0);
        addInt ("adPunchStretch", "AD Punch Stretch", -127, 127, 0);
        addInt ("adPunchVelSensing", "AD Punch Velocity", -127, 127, 0);
        addInt ("subFilterEnabled", "SUB Filter Enabled", -1, 1, -1);
        addFloat ("subFilterCutoff", "SUB Filter Cutoff", -4800.0f, 4800.0f, 10.0f, 0.0f);
        addFloat ("subFilterQ", "SUB Filter Q", 0.25f, 4.0f, 0.01f, 1.0f);
        addInt ("subFilterType", "SUB Filter Type", -1, 8, -1);
        addInt ("subFilterCategory", "SUB Filter Category", -1, 4, -1);
        addInt ("subFilterStages", "SUB Filter Stages", -1, 5, -1);
        addFloat ("padFilterCutoff", "PAD Filter Cutoff", -4800.0f, 4800.0f, 10.0f, 0.0f);
        addFloat ("padFilterQ", "PAD Filter Q", 0.25f, 4.0f, 0.01f, 1.0f);
        addInt ("padFilterType", "PAD Filter Type", -1, 8, -1);
        addInt ("padFilterCategory", "PAD Filter Category", -1, 4, -1);
        addInt ("padFilterStages", "PAD Filter Stages", -1, 5, -1);

        // F2 dos motores: timbre. -1 = "Preset". AD e SUB valem ao vivo (o Zyn
        // calcula o espectro por nota); PAD precisa regerar as tabelas
        // (`applyparameters`) e entra no reload quando não houver nota soando.
        addInt ("adWave", "AD Waveform", -1, 16, -1);
        addInt ("adWaveShape", "AD Wave Shape", -1, 127, -1);
        addInt ("subStages", "SUB Stages", -1, 5, -1);
        addInt ("subBandwidth", "SUB Bandwidth", -1, 127, -1);
        addInt ("subMagType", "SUB Magnitude Type", -1, 4, -1);
        addInt ("subBwStretch", "SUB Bandwidth Stretch", -1, 127, -1);
        addInt ("padBandwidth", "PAD Bandwidth", -1, 1000, -1);
        addInt ("padBwScale", "PAD Bandwidth Scale", -1, 7, -1);
        addInt ("padProfile", "PAD Profile", -1, 7, -1);
        addInt ("padQuality", "PAD Quality", -1, 6, -1);

        // F3: envelope de amplitude por motor (× sobre o global; sustain é
        // offset), quantidade do envelope de filtro e forma dos LFOs.
        addFloat ("adAmpAttack", "AD Amp Attack", 0.25f, 4.0f, 0.01f, 1.0f);
        addFloat ("adAmpDecay", "AD Amp Decay", 0.25f, 4.0f, 0.01f, 1.0f);
        addFloat ("adAmpRelease", "AD Amp Release", 0.25f, 4.0f, 0.01f, 1.0f);
        addInt ("adAmpSustain", "AD Amp Sustain", -64, 64, 0);
        addFloat ("subAmpAttack", "SUB Amp Attack", 0.25f, 4.0f, 0.01f, 1.0f);
        addFloat ("subAmpDecay", "SUB Amp Decay", 0.25f, 4.0f, 0.01f, 1.0f);
        addFloat ("subAmpRelease", "SUB Amp Release", 0.25f, 4.0f, 0.01f, 1.0f);
        addInt ("subAmpSustain", "SUB Amp Sustain", -64, 64, 0);
        addFloat ("padAmpAttack", "PAD Amp Attack", 0.25f, 4.0f, 0.01f, 1.0f);
        addFloat ("padAmpDecay", "PAD Amp Decay", 0.25f, 4.0f, 0.01f, 1.0f);
        addFloat ("padAmpRelease", "PAD Amp Release", 0.25f, 4.0f, 0.01f, 1.0f);
        addInt ("padAmpSustain", "PAD Amp Sustain", -64, 64, 0);
        addInt ("adFilterAmount", "AD Filter Amount", -64, 64, 0);
        addInt ("subFilterAmount", "SUB Filter Amount", -64, 64, 0);
        addInt ("padFilterAmount", "PAD Filter Amount", -64, 64, 0);
        addInt ("vibratoWave", "Vibrato Wave", -1, 7, -1);
        addInt ("filterLfoWave", "Filter LFO Wave", -1, 7, -1);
        addInt ("ampLfoWave", "Tremolo Wave", -1, 7, -1);

        // F4: uníssono do ADsynth (todas as vozes), -1 = preset.
        addInt ("adUnisonSize", "AD Unison Size", -1, 50, -1);
        addInt ("adUnisonDetune", "AD Unison Detune", -1, 127, -1);
        addInt ("adUnisonStereo", "AD Unison Stereo", -1, 127, -1);

        addInt ("filterEnvAmount", "Filter Env Amount", -64, 64, 0);
        addFloat ("detune", "Detune", -35.0f, 35.0f, 0.5f, 0.0f);
        addFloat ("stereoWidth", "Stereo Width", 0.0f, 200.0f, 1.0f, 100.0f);
        addFloat ("vibratoRate", "Vibrato Rate", 0.25f, 4.0f, 0.01f, 1.0f);
        addInt ("vibratoDepth", "Vibrato Depth", -64, 64, 0);
        addFloat ("filterLfoRate", "Filter LFO Rate", 0.25f, 4.0f, 0.01f, 1.0f);
        addInt ("filterLfoDepth", "Filter LFO Depth", -64, 64, 0);
        addFloat ("ampLfoRate", "Tremolo Rate", 0.25f, 4.0f, 0.01f, 1.0f);
        addInt ("ampLfoDepth", "Tremolo Depth", -64, 64, 0);

        addInt ("bendRangeDown", "Bend Range Down", -24, 24, 0);
        addBool ("splitBend", "Split Bend", false);
        addBool ("portamentoProportional", "Portamento Proportional", false);
        addInt ("portamentoPropRate", "Portamento Prop Rate", 0, 127, 80);
        addInt ("portamentoPropDepth", "Portamento Prop Depth", 0, 127, 90);
        addInt ("portamentoPitchThresh", "Portamento Pitch Thresh", 0, 127, 3);
        addInt ("panningDepth", "Panning Depth", 0, 127, 64);
        addInt ("bandwidthDepth", "Bandwidth Depth", 0, 127, 64);
        addInt ("resonanceCenterDepth", "Resonance Center Depth", 0, 127, 64);
        addInt ("resonanceBandwidthDepth", "Resonance Bandwidth Depth", 0, 127, 64);
        addBool ("volumeReceive", "Volume Receive", true);
        addBool ("fmAmpReceive", "FM Amp Receive", true);

        addFloat ("adVolume", "AD Volume", -24.0f, 12.0f, 0.1f, 0.0f);
        addFloat ("subVolume", "SUB Volume", -24.0f, 12.0f, 0.1f, 0.0f);
        addInt ("padVolume", "PAD Volume", -64, 64, 0);

        addFloat ("ampAttack", "Amp Attack", 0.25f, 4.0f, 0.01f, 1.0f);
        addFloat ("ampDecay", "Amp Decay", 0.25f, 4.0f, 0.01f, 1.0f);
        addFloat ("ampRelease", "Amp Release", 0.25f, 4.0f, 0.01f, 1.0f);
        addInt ("ampSustain", "Amp Sustain", -64, 64, 0);
        addFloat ("filterAttack", "Filter Attack", 0.25f, 4.0f, 0.01f, 1.0f);
        addFloat ("filterDecay", "Filter Decay", 0.25f, 4.0f, 0.01f, 1.0f);
        addFloat ("filterRelease", "Filter Release", 0.25f, 4.0f, 0.01f, 1.0f);
        addInt ("filterSustain", "Filter Sustain", -64, 64, 0);

        for (int fx = 0; fx < 3; ++fx)
        {
            const auto n = juce::String (fx + 1);
            addInt (("fx" + n + "Type").toRawUTF8(), ("FX" + n + " Type").toRawUTF8(),
                    -1, 10, -1);
            for (int p = 0; p < 3; ++p)
            {
                const auto pn = juce::String (p + 1);
                addInt (("fx" + n + "P" + pn).toRawUTF8(),
                        ("FX" + n + " P" + pn).toRawUTF8(), 0, 127, 64);
            }
        }
        return layout;
    }

    float value (const char* id) const
    {
        const auto* parameter = apvts.getRawParameterValue (id);
        return parameter != nullptr ? parameter->load() : 0.0f;
    }

    /** Timbre do PADsynth (F2): só estes exigem refazer as tabelas. */
    std::array<int, 4> readPadTimbre() const
    {
        return { (int) std::lround (value ("padBandwidth")),
                 (int) std::lround (value ("padBwScale")),
                 (int) std::lround (value ("padProfile")),
                 (int) std::lround (value ("padQuality")) };
    }

    MacroState currentMacros() const
    {
        MacroState state;
        state.volume = value ("volume");
        state.pan = value ("pan");
        state.voices = (int) std::lround (value ("voices"));
        state.keyShift = (int) std::lround (value ("keyShift"));
        state.mono = value ("mono") >= 0.5f;
        state.fx[0] = value ("fx1") >= 0.5f;
        state.fx[1] = value ("fx2") >= 0.5f;
        state.fx[2] = value ("fx3") >= 0.5f;

        state.velSensitivity = (int) std::lround (value ("velSensitivity"));
        state.velOffset = (int) std::lround (value ("velOffset"));
        state.keyLimit = (int) std::lround (value ("keyLimit"));
        state.minKey = (int) std::lround (value ("minKey"));
        state.maxKey = (int) std::lround (value ("maxKey"));
        state.portamento = value ("portamento") >= 0.5f;
        state.portamentoTime = (int) std::lround (value ("portamentoTime"));
        state.legato = value ("legato") >= 0.5f;
        state.bendRange = (int) std::lround (value ("bendRange"));
        state.modWheelDepth = (int) std::lround (value ("modWheelDepth"));
        state.filterCutoffDepth = (int) std::lround (value ("filterCutoffDepth"));
        state.filterQDepth = (int) std::lround (value ("filterQDepth"));
        state.cutoff = (int) std::lround (value ("cutoff"));
        state.resonance = (int) std::lround (value ("resonance"));
        state.expressionReceive = value ("expressionReceive") >= 0.5f;
        state.sustainReceive = value ("sustainReceive") >= 0.5f;
        state.adEngine = (int) std::lround (value ("adEngine"));
        state.subEngine = (int) std::lround (value ("subEngine"));
        state.padEngine = (int) std::lround (value ("padEngine"));

        state.adFilterCutoff = value ("adFilterCutoff");
        state.adFilterQ = value ("adFilterQ");
        state.adFilterType = (int) std::lround (value ("adFilterType"));
        state.adFilterCategory = (int) std::lround (value ("adFilterCategory"));
        state.adFilterStages = (int) std::lround (value ("adFilterStages"));
        state.adPunchStrength = (int) std::lround (value ("adPunchStrength"));
        state.adPunchTime = (int) std::lround (value ("adPunchTime"));
        state.adPunchStretch = (int) std::lround (value ("adPunchStretch"));
        state.adPunchVelSensing = (int) std::lround (value ("adPunchVelSensing"));

        state.subFilterEnabled = (int) std::lround (value ("subFilterEnabled"));
        state.subFilterCutoff = value ("subFilterCutoff");
        state.subFilterQ = value ("subFilterQ");
        state.subFilterType = (int) std::lround (value ("subFilterType"));
        state.subFilterCategory = (int) std::lround (value ("subFilterCategory"));
        state.subFilterStages = (int) std::lround (value ("subFilterStages"));

        state.padFilterCutoff = value ("padFilterCutoff");
        state.padFilterQ = value ("padFilterQ");
        state.padFilterType = (int) std::lround (value ("padFilterType"));
        state.padFilterCategory = (int) std::lround (value ("padFilterCategory"));
        state.padFilterStages = (int) std::lround (value ("padFilterStages"));

        state.adWave = (int) std::lround (value ("adWave"));
        state.adWaveShape = (int) std::lround (value ("adWaveShape"));
        state.subStages = (int) std::lround (value ("subStages"));
        state.subBandwidth = (int) std::lround (value ("subBandwidth"));
        state.subMagType = (int) std::lround (value ("subMagType"));
        state.subBwStretch = (int) std::lround (value ("subBwStretch"));
        state.padBandwidth = (int) std::lround (value ("padBandwidth"));
        state.padBwScale = (int) std::lround (value ("padBwScale"));
        state.padProfile = (int) std::lround (value ("padProfile"));
        state.padQuality = (int) std::lround (value ("padQuality"));

        state.adAmpAttack = value ("adAmpAttack");
        state.adAmpDecay = value ("adAmpDecay");
        state.adAmpRelease = value ("adAmpRelease");
        state.adAmpSustain = (int) std::lround (value ("adAmpSustain"));
        state.subAmpAttack = value ("subAmpAttack");
        state.subAmpDecay = value ("subAmpDecay");
        state.subAmpRelease = value ("subAmpRelease");
        state.subAmpSustain = (int) std::lround (value ("subAmpSustain"));
        state.padAmpAttack = value ("padAmpAttack");
        state.padAmpDecay = value ("padAmpDecay");
        state.padAmpRelease = value ("padAmpRelease");
        state.padAmpSustain = (int) std::lround (value ("padAmpSustain"));
        state.adFilterAmount = (int) std::lround (value ("adFilterAmount"));
        state.subFilterAmount = (int) std::lround (value ("subFilterAmount"));
        state.padFilterAmount = (int) std::lround (value ("padFilterAmount"));
        state.vibratoWave = (int) std::lround (value ("vibratoWave"));
        state.filterLfoWave = (int) std::lround (value ("filterLfoWave"));
        state.ampLfoWave = (int) std::lround (value ("ampLfoWave"));
        state.adUnisonSize = (int) std::lround (value ("adUnisonSize"));
        state.adUnisonDetune = (int) std::lround (value ("adUnisonDetune"));
        state.adUnisonStereo = (int) std::lround (value ("adUnisonStereo"));

        state.filterEnvAmount = (int) std::lround (value ("filterEnvAmount"));
        state.detune = value ("detune");
        state.stereoWidth = value ("stereoWidth");
        state.vibratoRate = value ("vibratoRate");
        state.vibratoDepth = (int) std::lround (value ("vibratoDepth"));
        state.filterLfoRate = value ("filterLfoRate");
        state.filterLfoDepth = (int) std::lround (value ("filterLfoDepth"));
        state.ampLfoRate = value ("ampLfoRate");
        state.ampLfoDepth = (int) std::lround (value ("ampLfoDepth"));

        state.bendRangeDown = (int) std::lround (value ("bendRangeDown"));
        state.splitBend = value ("splitBend") >= 0.5f;
        state.portamentoProportional = value ("portamentoProportional") >= 0.5f;
        state.portamentoPropRate = (int) std::lround (value ("portamentoPropRate"));
        state.portamentoPropDepth = (int) std::lround (value ("portamentoPropDepth"));
        state.portamentoPitchThresh = (int) std::lround (value ("portamentoPitchThresh"));
        state.panningDepth = (int) std::lround (value ("panningDepth"));
        state.bandwidthDepth = (int) std::lround (value ("bandwidthDepth"));
        state.resonanceCenterDepth = (int) std::lround (value ("resonanceCenterDepth"));
        state.resonanceBandwidthDepth = (int) std::lround (value ("resonanceBandwidthDepth"));
        state.volumeReceive = value ("volumeReceive") >= 0.5f;
        state.fmAmpReceive = value ("fmAmpReceive") >= 0.5f;

        state.adVolume = value ("adVolume");
        state.subVolume = value ("subVolume");
        state.padVolume = (int) std::lround (value ("padVolume"));

        state.ampAttack = value ("ampAttack");
        state.ampDecay = value ("ampDecay");
        state.ampRelease = value ("ampRelease");
        state.ampSustain = (int) std::lround (value ("ampSustain"));
        state.filterAttack = value ("filterAttack");
        state.filterDecay = value ("filterDecay");
        state.filterRelease = value ("filterRelease");
        state.filterSustain = (int) std::lround (value ("filterSustain"));

        for (int fx = 0; fx < 3; ++fx)
        {
            const auto n = juce::String (fx + 1);
            state.fxType[fx] = (int) std::lround (value (("fx" + n + "Type").toRawUTF8()));
            for (int p = 0; p < 3; ++p)
            {
                const auto pn = juce::String (p + 1);
                state.fxParam[fx][p] = (int) std::lround (
                    value (("fx" + n + "P" + pn).toRawUTF8()));
            }
        }
        return state;
    }

    void writeMacros (zyn::Part& part, const MacroState& macros, const ZynInstance& instance)
    {
        part.setVolumedB (macros.volume);
        part.setPpanning ((char) juce::jlimit (0, 127, (int) std::lround ((macros.pan + 1.0f) * 63.5f)));
        part.setvoicelimit ((unsigned char) juce::jlimit (0, 64, macros.voices));
        part.Pkeyshift = (unsigned char) juce::jlimit (0, 127, 64 + macros.keyShift);
        part.Ppolymode = ! macros.mono;
        part.Plegatomode = macros.legato;
        for (int i = 0; i < 3; ++i)
            part.Pefxbypass[i] = macros.fx[i];

        part.Pvelsns = (unsigned char) juce::jlimit (0, 127, macros.velSensitivity);
        part.Pveloffs = (unsigned char) juce::jlimit (0, 127, macros.velOffset);
        part.setkeylimit ((unsigned char) juce::jlimit (0, 127, macros.keyLimit));

        const int lowKey = juce::jlimit (0, 127, macros.minKey);
        const int highKey = juce::jlimit (0, 127, macros.maxKey);
        part.Pminkey = (unsigned char) juce::jmin (lowKey, highKey);
        part.Pmaxkey = (unsigned char) juce::jmax (lowKey, highKey);

        part.ctl.portamento.time = (unsigned char) juce::jlimit (0, 127, macros.portamentoTime);
        part.ctl.portamento.portamento = macros.portamento;
        part.ctl.setportamento (macros.portamento ? 127 : 0);

        part.ctl.pitchwheel.bendrange = (short) juce::jlimit (-6400, 6400, macros.bendRange * 100);
        part.ctl.setpitchwheel (pitchWheel.load());

        part.ctl.modwheel.depth = (unsigned char) juce::jlimit (0, 127, macros.modWheelDepth);
        part.ctl.setmodwheel();

        part.ctl.filtercutoff.depth = (unsigned char) juce::jlimit (0, 127, macros.filterCutoffDepth);
        part.ctl.filtercutoff.data = juce::jlimit (0, 127, macros.cutoff);
        part.ctl.setfiltercutoff();
        part.ctl.filterq.depth = (unsigned char) juce::jlimit (0, 127, macros.filterQDepth);
        part.ctl.filterq.data = juce::jlimit (0, 127, macros.resonance);
        part.ctl.setfilterq();

        part.ctl.expression.receive = macros.expressionReceive;
        part.ctl.setexpression();
        part.ctl.sustain.receive = macros.sustainReceive;

        part.ctl.pitchwheel.is_split = macros.splitBend;
        part.ctl.pitchwheel.bendrange_down =
            (short) juce::jlimit (-6400, 6400, macros.bendRangeDown * 100);
        part.ctl.setpitchwheel (pitchWheel.load());

        part.ctl.portamento.proportional = macros.portamentoProportional;
        part.ctl.portamento.propRate = (unsigned char) juce::jlimit (0, 127, macros.portamentoPropRate);
        part.ctl.portamento.propDepth = (unsigned char) juce::jlimit (0, 127, macros.portamentoPropDepth);
        part.ctl.portamento.pitchthresh = (unsigned char) juce::jlimit (0, 127, macros.portamentoPitchThresh);

        part.ctl.panning.depth = (unsigned char) juce::jlimit (0, 127, macros.panningDepth);
        part.ctl.setpanning();
        part.ctl.bandwidth.depth = (unsigned char) juce::jlimit (0, 127, macros.bandwidthDepth);
        part.ctl.setbandwidth();
        part.ctl.resonancecenter.depth = (unsigned char) juce::jlimit (0, 127, macros.resonanceCenterDepth);
        part.ctl.setresonancecenter();
        part.ctl.resonancebandwidth.depth = (unsigned char) juce::jlimit (0, 127, macros.resonanceBandwidthDepth);
        part.ctl.setresonancebw();

        part.ctl.volume.receive = macros.volumeReceive;
        part.ctl.setvolume();
        part.ctl.fmamp.receive = macros.fmAmpReceive;
        part.ctl.setfmamp();

        // Volumes dos motores são offsets sobre o valor do preset (base capturada
        // no load). Detune, largura estéreo, LFOs e a quantidade do envelope de
        // filtro também partem do preset, guardado em `EngineBases`.
        const bool stereoOn = macros.stereoWidth > 0.5f;
        const float widthScale = juce::jlimit (0.0f, 2.0f, macros.stereoWidth / 100.0f);

        /** `PDetune` é 8192 = 0 cents; no tipo padrão, 8192 unidades = 35 cents. */
        const auto detuned = [] (int base, float cents)
        {
            return (unsigned short) juce::jlimit (
                0, 16383, (int) std::lround ((double) base + (double) cents / 35.0 * 8192.0));
        };

        // U2: escreve SEMPRE a partir da base do preset. Antes, um `if` só
        // escrevia quando o knob saía do neutro; ao voltar, o último valor ficava
        // e o som não voltava ao do preset.
        const auto applyLfo = [] (zyn::LFOParams* lfo, const LfoBase& base,
                                  float rateScale, int depthOffset, int wave)
        {
            if (lfo == nullptr)
                return;
            lfo->freq = juce::jlimit (0.01f, 40.0f, base.rate * rateScale);
            lfo->Pintensity = (unsigned char) juce::jlimit (0, 127, base.intensity + depthOffset);
            // F3: -1 = mantém a forma que veio no preset.
            lfo->PLFOtype = (unsigned char) juce::jlimit (0, 7, wave >= 0 ? wave : base.wave);
        };

        // F1 dos motores: filtro sempre escrito a partir da base do preset.
        // `changed = true` faz o Zyn atualizar as notas que já estão soando
        // (mesmo mecanismo que o editor original usa).
        const auto applyFilter = [] (zyn::FilterParams* filter, float baseFreq, float baseQ,
                                     int baseType, int baseCategory, int baseStages,
                                     int type, int category, int stages,
                                     float cutoffCents, float qScale)
        {
            if (filter == nullptr)
                return;
            filter->basefreq = juce::jlimit (31.25f, 32000.0f,
                                             baseFreq * std::pow (2.0f, cutoffCents / 1200.0f));
            filter->baseq = juce::jlimit (0.1f, 1000.0f, baseQ * juce::jmax (0.01f, qScale));
            // -1 = "Preset": devolve o valor original (mesma regra do U2).
            filter->Pcategory = (unsigned) juce::jlimit (
                0, 4, category >= 0 ? category : baseCategory);
            filter->Ptype = (unsigned) juce::jlimit (0, 8, type >= 0 ? type : baseType);
            filter->Pstages = (unsigned) juce::jlimit (
                0, 5, stages >= 0 ? stages : baseStages);
            filter->changed = true;
        };
        const auto punch = [] (int base, int offset)
        {
            return (unsigned char) juce::jlimit (0, 127, base + offset);
        };

        for (int n = 0; n < NUM_KIT_ITEMS; ++n)
        {
            if (part.kit[n].adpars != nullptr)
            {
                auto* ad = part.kit[n].adpars;
                auto& global = ad->GlobalPar;
                global.Volume = instance.bases.adVolume[(size_t) n] + macros.adVolume;
                global.PDetune = detuned (instance.bases.adDetune[(size_t) n], macros.detune);
                global.PStereo = instance.bases.adStereo[(size_t) n] && stereoOn;
                global.PBandwidth = (unsigned char) juce::jlimit (
                    0, 127, (int) std::lround (instance.bases.adBandwidth[(size_t) n] * widthScale));
                applyLfo (global.FreqLfo, instance.bases.adFreqLfo[(size_t) n],
                          macros.vibratoRate, macros.vibratoDepth, macros.vibratoWave);
                applyLfo (global.AmpLfo, instance.bases.adAmpLfo[(size_t) n],
                          macros.ampLfoRate, macros.ampLfoDepth, macros.ampLfoWave);
                applyLfo (global.FilterLfo, instance.bases.adFilterLfo[(size_t) n],
                          macros.filterLfoRate, macros.filterLfoDepth, macros.filterLfoWave);
                applyFilter (global.GlobalFilter,
                             instance.bases.adFilterFreq[(size_t) n],
                             instance.bases.adFilterQ[(size_t) n],
                             instance.bases.adFilterType[(size_t) n],
                             instance.bases.adFilterCategory[(size_t) n],
                             instance.bases.adFilterStages[(size_t) n],
                             macros.adFilterType, macros.adFilterCategory, macros.adFilterStages,
                             macros.adFilterCutoff, macros.adFilterQ);
                global.PPunchStrength = punch (instance.bases.adPunchStrength[(size_t) n],
                                               macros.adPunchStrength);
                global.PPunchTime = punch (instance.bases.adPunchTime[(size_t) n],
                                           macros.adPunchTime);
                global.PPunchStretch = punch (instance.bases.adPunchStretch[(size_t) n],
                                              macros.adPunchStretch);
                global.PPunchVelocitySensing = punch (instance.bases.adPunchVelSensing[(size_t) n],
                                                      macros.adPunchVelSensing);
                // F2: forma de onda vale para as 8 vozes do kit item. O Zyn
                // refaz o espectro na próxima consulta (mesmo caminho do
                // editor original); "Preset" devolve a base de cada voz.
                for (int v = 0; v < NUM_VOICES; ++v)
                {
                    auto& voice = ad->VoicePar[v];
                    // F4: uníssono vale para as vozes habilitadas; -1 = preset.
                    voice.Unison_size = (unsigned char) juce::jlimit (
                        1, 50, macros.adUnisonSize >= 0
                            ? macros.adUnisonSize : instance.bases.adUnisonSize[(size_t) n][(size_t) v]);
                    voice.Unison_frequency_spread = (unsigned char) juce::jlimit (
                        0, 127, macros.adUnisonDetune >= 0
                            ? macros.adUnisonDetune : instance.bases.adUnisonDetune[(size_t) n][(size_t) v]);
                    voice.Unison_stereo_spread = (unsigned char) juce::jlimit (
                        0, 127, macros.adUnisonStereo >= 0
                            ? macros.adUnisonStereo : instance.bases.adUnisonStereo[(size_t) n][(size_t) v]);

                    if (auto* osc = voice.OscilGn)
                    {
                        osc->Pcurrentbasefunc = (unsigned char) juce::jlimit (
                            0, 127, macros.adWave >= 0
                                ? macros.adWave : instance.bases.adWave[(size_t) n][(size_t) v]);
                        osc->Pbasefuncpar = (unsigned char) juce::jlimit (
                            0, 127, macros.adWaveShape >= 0
                                ? macros.adWaveShape : instance.bases.adWaveShape[(size_t) n][(size_t) v]);
                    }
                }
            }
            if (part.kit[n].subpars != nullptr)
            {
                auto* sub = part.kit[n].subpars;
                sub->Volume = instance.bases.subVolume[(size_t) n] + macros.subVolume;
                sub->PDetune = detuned (instance.bases.subDetune[(size_t) n], macros.detune);
                sub->Pstereo = instance.bases.subStereo[(size_t) n] && stereoOn;
                sub->PGlobalFilterEnabled = macros.subFilterEnabled < 0
                    ? instance.bases.subFilterEnabled[(size_t) n]
                    : macros.subFilterEnabled == 1;
                // F2: o SUBnote monta o espectro a partir destes campos ao
                // iniciar a nota, então vale ao vivo sem regerar tabelas.
                sub->Pnumstages = (unsigned char) juce::jlimit (
                    1, 5, macros.subStages >= 0
                        ? macros.subStages : instance.bases.subStages[(size_t) n]);
                sub->Pbandwidth = (unsigned char) juce::jlimit (
                    0, 127, macros.subBandwidth >= 0
                        ? macros.subBandwidth : instance.bases.subBandwidth[(size_t) n]);
                sub->Phmagtype = (unsigned char) juce::jlimit (
                    0, 4, macros.subMagType >= 0
                        ? macros.subMagType : instance.bases.subMagType[(size_t) n]);
                sub->Pbwscale = (unsigned char) juce::jlimit (
                    0, 127, macros.subBwStretch >= 0
                        ? macros.subBwStretch : instance.bases.subBwStretch[(size_t) n]);
                applyFilter (sub->GlobalFilter,
                             instance.bases.subFilterFreq[(size_t) n],
                             instance.bases.subFilterQ[(size_t) n],
                             instance.bases.subFilterType[(size_t) n],
                             instance.bases.subFilterCategory[(size_t) n],
                             instance.bases.subFilterStages[(size_t) n],
                             macros.subFilterType, macros.subFilterCategory, macros.subFilterStages,
                             macros.subFilterCutoff, macros.subFilterQ);
            }
            if (part.kit[n].padpars != nullptr)
            {
                auto* pad = part.kit[n].padpars;
                pad->PVolume = (unsigned char) juce::jlimit (
                    0, 127, instance.bases.padVolume[(size_t) n] + macros.padVolume);
                pad->PDetune = detuned (instance.bases.padDetune[(size_t) n], macros.detune);
                pad->PStereo = instance.bases.padStereo[(size_t) n] && stereoOn;
                applyFilter (pad->GlobalFilter,
                             instance.bases.padFilterFreq[(size_t) n],
                             instance.bases.padFilterQ[(size_t) n],
                             instance.bases.padFilterType[(size_t) n],
                             instance.bases.padFilterCategory[(size_t) n],
                             instance.bases.padFilterStages[(size_t) n],
                             macros.padFilterType, macros.padFilterCategory, macros.padFilterStages,
                             macros.padFilterCutoff, macros.padFilterQ);
                applyLfo (pad->FreqLfo, instance.bases.padFreqLfo[(size_t) n],
                          macros.vibratoRate, macros.vibratoDepth, macros.vibratoWave);
                applyLfo (pad->AmpLfo, instance.bases.padAmpLfo[(size_t) n],
                          macros.ampLfoRate, macros.ampLfoDepth, macros.ampLfoWave);
                applyLfo (pad->FilterLfo, instance.bases.padFilterLfo[(size_t) n],
                          macros.filterLfoRate, macros.filterLfoDepth, macros.filterLfoWave);
            }
        }

        const auto applyEnvelope = [] (zyn::EnvelopeParams* envelope, const EnvelopeBase& base,
                                       float attackScale, float decayScale, int sustainOffset,
                                       float releaseScale, int amountOffset)
        {
            if (envelope == nullptr)
                return;
            envelope->A_dt = juce::jlimit (0.001f, 10.0f, base.attack * attackScale);
            envelope->D_dt = juce::jlimit (0.001f, 10.0f, base.decay * decayScale);
            envelope->R_dt = juce::jlimit (0.001f, 10.0f, base.release * releaseScale);
            envelope->PS_val = (unsigned char) juce::jlimit (0, 127, base.sustain + sustainOffset);
            envelope->PA_val = (unsigned char) juce::jlimit (0, 127, base.amount + amountOffset);
        };

        for (int n = 0; n < NUM_KIT_ITEMS; ++n)
        {
            if (part.kit[n].adpars != nullptr)
            {
                auto* ad = part.kit[n].adpars;
                applyEnvelope (ad->GlobalPar.AmpEnvelope, instance.bases.adAmp[(size_t) n],
                               macros.ampAttack * macros.adAmpAttack,
                               macros.ampDecay * macros.adAmpDecay,
                               macros.ampSustain + macros.adAmpSustain,
                               macros.ampRelease * macros.adAmpRelease, 0);
                applyEnvelope (ad->GlobalPar.FilterEnvelope, instance.bases.adFilter[(size_t) n],
                               macros.filterAttack, macros.filterDecay, macros.filterSustain,
                               macros.filterRelease, macros.filterEnvAmount + macros.adFilterAmount);
            }
            if (part.kit[n].subpars != nullptr)
            {
                auto* sub = part.kit[n].subpars;
                applyEnvelope (sub->AmpEnvelope, instance.bases.subAmp[(size_t) n],
                               macros.ampAttack * macros.subAmpAttack,
                               macros.ampDecay * macros.subAmpDecay,
                               macros.ampSustain + macros.subAmpSustain,
                               macros.ampRelease * macros.subAmpRelease, 0);
                applyEnvelope (sub->GlobalFilterEnvelope, instance.bases.subFilter[(size_t) n],
                               macros.filterAttack, macros.filterDecay, macros.filterSustain,
                               macros.filterRelease, macros.filterEnvAmount + macros.subFilterAmount);
            }
            if (part.kit[n].padpars != nullptr)
            {
                auto* pad = part.kit[n].padpars;
                applyEnvelope (pad->AmpEnvelope, instance.bases.padAmp[(size_t) n],
                               macros.ampAttack * macros.padAmpAttack,
                               macros.ampDecay * macros.padAmpDecay,
                               macros.ampSustain + macros.padAmpSustain,
                               macros.ampRelease * macros.padAmpRelease, 0);
                applyEnvelope (pad->FilterEnvelope, instance.bases.padFilter[(size_t) n],
                               macros.filterAttack, macros.filterDecay, macros.filterSustain,
                               macros.filterRelease, macros.filterEnvAmount + macros.padFilterAmount);
            }
        }

        // -1 = preserva o que veio no preset; 0/1 desliga/liga o motor no kit inteiro.
        for (int n = 0; n < NUM_KIT_ITEMS; ++n)
            if (part.kit[n].adpars != nullptr)
                part.kit[n].Padenabled = macros.adEngine < 0
                    ? instance.bases.adEnabled[(size_t) n]
                    : macros.adEngine == 1;
        for (int n = 0; n < NUM_KIT_ITEMS; ++n)
            if (part.kit[n].subpars != nullptr)
                part.kit[n].Psubenabled = macros.subEngine < 0
                    ? instance.bases.subEnabled[(size_t) n]
                    : macros.subEngine == 1;
        // O PADsynth não entra aqui: ligar/desligar exige gerar as tabelas
        // (`applyparameters`), então é um macro "assado" no reload.

        // FX internos: tipo e 3 parâmetros. Com o tipo no "Preset" (−1), devolve
        // o efeito e os parâmetros que vieram no preset (U2).
        for (int i = 0; i < 3; ++i)
        {
            const auto& base = instance.bases.fx[(size_t) i];
            const bool fromPreset = macros.fxType[i] < 0;
            const int type = fromPreset ? base.type : macros.fxType[i];

            if (part.partefx[i]->geteffect() != type)
                part.partefx[i]->changeeffectrt (type);

            for (int p = 0; p < 3; ++p)
            {
                const int value = fromPreset ? (int) base.params[(size_t) p] : macros.fxParam[i][p];
                part.partefx[i]->seteffectparrt (p, (unsigned char) juce::jlimit (0, 127, value));
            }
        }
    }

    /** Thread de áudio: aplica os knobs do painel quando eles mudam. */
    void applyMacros (zyn::Part& part, bool force)
    {
        const auto macros = currentMacros();
        if (! force && ! macrosDirty.exchange (false) && macros == lastMacros)
            return;
        lastMacros = macros;
        writeMacros (part, macros, *instance);
    }

    /** O PADsynth precisa regerar as tabelas: o reload é pedido ao worker. */
    void parameterChanged (const juce::String& parameterID, float newValue) override
    {
        if (parameterID != "padEngine")
            return;
        if ((int) std::lround (newValue) == bakedPadEngine.load (std::memory_order_relaxed))
            return;
        triggerAsyncUpdate();
    }

    /**
     * Macros que só valem depois de `applyparameters` (tabelas do PADsynth).
     * Roda no worker/load, antes de aplicar os parâmetros.
     */
    void applyBakedMacros (ZynInstance& fresh)
    {
        const int pad = (int) std::lround (value ("padEngine"));
        bakedPadEngine.store (pad, std::memory_order_relaxed);
        if (fresh.part == nullptr)
            return;

        // F2 do PADsynth: estes campos só valem depois de refazer as tabelas,
        // e isso acontece no `applyparameters` do fim da carga. Escrever aqui
        // (antes) é o que dá efeito sem tocar nas notas que estão soando.
        const int padBandwidth = (int) std::lround (value ("padBandwidth"));
        const int padBwScale = (int) std::lround (value ("padBwScale"));
        const int padProfile = (int) std::lround (value ("padProfile"));
        const int padQuality = (int) std::lround (value ("padQuality"));

        for (int n = 0; n < NUM_KIT_ITEMS; ++n)
        {
            auto& item = fresh.part->kit[n];
            const bool hasEngine = item.adpars != nullptr || item.subpars != nullptr;
            if (! hasEngine && n != 0)
                continue;

            if (pad == 1 && item.padpars == nullptr)
            {
                item.padpars = new zyn::PADnoteParameters (
                    *fresh.synth, fresh.fft.get(), fresh.absTime.get());
                item.padpars->defaults();
            }
            if (item.padpars != nullptr && pad >= 0)
                item.Ppadenabled = pad == 1;

            if (item.padpars != nullptr)
            {
                if (padBandwidth >= 0)
                    item.padpars->Pbandwidth = (unsigned int) juce::jlimit (0, 1000, padBandwidth);
                if (padBwScale >= 0)
                    item.padpars->Pbwscale = (unsigned char) juce::jlimit (0, 7, padBwScale);
                if (padProfile >= 0)
                    item.padpars->Phrpos.type = (unsigned char) juce::jlimit (0, 7, padProfile);
                if (padQuality >= 0)
                    item.padpars->Pquality.samplesize = (unsigned char) juce::jlimit (0, 6, padQuality);
            }
        }
    }

    /** Message thread: recarrega o preset com o fade da troca de programa. */
    void handleAsyncUpdate() override
    {
        if (programs.empty())
            return;
        const int target = juce::jlimit (0, (int) programs.size() - 1, currentProgram);
        if (loader != nullptr)
            loader->request (target);
        else
            loadProgramOnWorker (target);
    }

    /** Monta um instrumento novo (padrão do Zyn) fora da thread de áudio. */
    std::unique_ptr<ZynInstance> createInstance (double sampleRate)
    {
        auto fresh = std::make_unique<ZynInstance>();

        fresh->synth = std::make_unique<zyn::SYNTH_T>();
        fresh->synth->samplerate = (unsigned int) std::lround (sampleRate);
        fresh->synth->buffersize = kZynBlockSize;
        fresh->synth->oscilsize = 1024;
        fresh->synth->alias();

        fresh->allocator = std::make_unique<ZynPoolAllocator> (diagCounters);
        // FFT própria: a área de trabalho da FFT nunca é dividida com a thread de áudio.
        fresh->fft = std::make_unique<zyn::FFTwrapper> (fresh->synth->oscilsize);
        fresh->microtonal = std::make_unique<zyn::Microtonal> (gzipCompression);
        fresh->absTime = std::make_unique<zyn::AbsTime> (*fresh->synth);
        fresh->sync = std::make_unique<zyn::Sync>();
        fresh->part = std::make_unique<zyn::Part> (*fresh->allocator, *fresh->synth, *fresh->absTime,
                                                   fresh->sync.get(), gzipCompression, interpolation,
                                                   fresh->microtonal.get(), fresh->fft.get(),
                                                   nullptr, nullptr);
        fresh->part->Penabled = true;
        fresh->part->Pnoteon = true;
        fresh->part->defaultsinstrument();
        currentSampleRate = sampleRate;
        return fresh;
    }

    /** Guarda os volumes do preset antes de aplicar os offsets dos macros. */
    void captureBases (ZynInstance& fresh)
    {
        const auto captureEnvelope = [] (zyn::EnvelopeParams* envelope)
        {
            EnvelopeBase base;
            if (envelope != nullptr)
            {
                base.attack = envelope->A_dt;
                base.decay = envelope->D_dt;
                base.release = envelope->R_dt;
                base.sustain = (int) envelope->PS_val;
                base.amount = (int) envelope->PA_val;
            }
            return base;
        };

        const auto captureLfo = [] (zyn::LFOParams* lfo)
        {
            LfoBase base;
            if (lfo != nullptr)
            {
                base.intensity = (int) lfo->Pintensity;
                base.rate = lfo->freq;
                base.wave = (int) lfo->PLFOtype;
            }
            return base;
        };

        for (int n = 0; n < NUM_KIT_ITEMS; ++n)
        {
            if (fresh.part->kit[n].adpars != nullptr)
            {
                auto* ad = fresh.part->kit[n].adpars;
                fresh.bases.adVolume[(size_t) n] = ad->GlobalPar.Volume;
                fresh.bases.adAmp[(size_t) n] = captureEnvelope (ad->GlobalPar.AmpEnvelope);
                fresh.bases.adFilter[(size_t) n] = captureEnvelope (ad->GlobalPar.FilterEnvelope);
                fresh.bases.adDetune[(size_t) n] = (int) ad->GlobalPar.PDetune;
                fresh.bases.adBandwidth[(size_t) n] = (int) ad->GlobalPar.PBandwidth;
                fresh.bases.adStereo[(size_t) n] = ad->GlobalPar.PStereo;
                fresh.bases.adEnabled[(size_t) n] = fresh.part->kit[n].Padenabled;
                if (ad->GlobalPar.GlobalFilter != nullptr)
                {
                    const auto* filter = ad->GlobalPar.GlobalFilter;
                    fresh.bases.adFilterFreq[(size_t) n] = filter->basefreq;
                    fresh.bases.adFilterQ[(size_t) n] = filter->baseq;
                    fresh.bases.adFilterType[(size_t) n] = (int) filter->Ptype;
                    fresh.bases.adFilterCategory[(size_t) n] = (int) filter->Pcategory;
                    fresh.bases.adFilterStages[(size_t) n] = (int) filter->Pstages;
                }
                fresh.bases.adPunchStrength[(size_t) n] = (int) ad->GlobalPar.PPunchStrength;
                fresh.bases.adPunchTime[(size_t) n] = (int) ad->GlobalPar.PPunchTime;
                fresh.bases.adPunchStretch[(size_t) n] = (int) ad->GlobalPar.PPunchStretch;
                fresh.bases.adPunchVelSensing[(size_t) n] = (int) ad->GlobalPar.PPunchVelocitySensing;
                for (int v = 0; v < NUM_VOICES; ++v)
                {
                    fresh.bases.adUnisonSize[(size_t) n][(size_t) v] = (int) ad->VoicePar[v].Unison_size;
                    fresh.bases.adUnisonDetune[(size_t) n][(size_t) v]
                        = (int) ad->VoicePar[v].Unison_frequency_spread;
                    fresh.bases.adUnisonStereo[(size_t) n][(size_t) v]
                        = (int) ad->VoicePar[v].Unison_stereo_spread;
                    if (auto* osc = ad->VoicePar[v].OscilGn)
                    {
                        fresh.bases.adWave[(size_t) n][(size_t) v] = (int) osc->Pcurrentbasefunc;
                        fresh.bases.adWaveShape[(size_t) n][(size_t) v] = (int) osc->Pbasefuncpar;
                    }
                }
                fresh.bases.adFreqLfo[(size_t) n] = captureLfo (ad->GlobalPar.FreqLfo);
                fresh.bases.adAmpLfo[(size_t) n] = captureLfo (ad->GlobalPar.AmpLfo);
                fresh.bases.adFilterLfo[(size_t) n] = captureLfo (ad->GlobalPar.FilterLfo);
            }
            if (fresh.part->kit[n].subpars != nullptr)
            {
                auto* sub = fresh.part->kit[n].subpars;
                fresh.bases.subVolume[(size_t) n] = sub->Volume;
                fresh.bases.subAmp[(size_t) n] = captureEnvelope (sub->AmpEnvelope);
                fresh.bases.subFilter[(size_t) n] = captureEnvelope (sub->GlobalFilterEnvelope);
                fresh.bases.subDetune[(size_t) n] = (int) sub->PDetune;
                fresh.bases.subStereo[(size_t) n] = sub->Pstereo;
                fresh.bases.subEnabled[(size_t) n] = fresh.part->kit[n].Psubenabled;
                fresh.bases.subFilterEnabled[(size_t) n] = sub->PGlobalFilterEnabled;
                fresh.bases.subStages[(size_t) n] = (int) sub->Pnumstages;
                fresh.bases.subBandwidth[(size_t) n] = (int) sub->Pbandwidth;
                fresh.bases.subMagType[(size_t) n] = (int) sub->Phmagtype;
                fresh.bases.subBwStretch[(size_t) n] = (int) sub->Pbwscale;
                if (sub->GlobalFilter != nullptr)
                {
                    const auto* filter = sub->GlobalFilter;
                    fresh.bases.subFilterFreq[(size_t) n] = filter->basefreq;
                    fresh.bases.subFilterQ[(size_t) n] = filter->baseq;
                    fresh.bases.subFilterType[(size_t) n] = (int) filter->Ptype;
                    fresh.bases.subFilterCategory[(size_t) n] = (int) filter->Pcategory;
                    fresh.bases.subFilterStages[(size_t) n] = (int) filter->Pstages;
                }
            }
            if (fresh.part->kit[n].padpars != nullptr)
            {
                auto* pad = fresh.part->kit[n].padpars;
                fresh.bases.padVolume[(size_t) n] = pad->PVolume;
                fresh.bases.padAmp[(size_t) n] = captureEnvelope (pad->AmpEnvelope);
                fresh.bases.padFilter[(size_t) n] = captureEnvelope (pad->FilterEnvelope);
                fresh.bases.padDetune[(size_t) n] = (int) pad->PDetune;
                fresh.bases.padStereo[(size_t) n] = pad->PStereo;
                fresh.bases.padBandwidth[(size_t) n] = (int) pad->Pbandwidth;
                fresh.bases.padBwScale[(size_t) n] = (int) pad->Pbwscale;
                fresh.bases.padProfile[(size_t) n] = (int) pad->Phrpos.type;
                fresh.bases.padQuality[(size_t) n] = (int) pad->Pquality.samplesize;
                if (pad->GlobalFilter != nullptr)
                {
                    const auto* filter = pad->GlobalFilter;
                    fresh.bases.padFilterFreq[(size_t) n] = filter->basefreq;
                    fresh.bases.padFilterQ[(size_t) n] = filter->baseq;
                    fresh.bases.padFilterType[(size_t) n] = (int) filter->Ptype;
                    fresh.bases.padFilterCategory[(size_t) n] = (int) filter->Pcategory;
                    fresh.bases.padFilterStages[(size_t) n] = (int) filter->Pstages;
                }
                fresh.bases.padFreqLfo[(size_t) n] = captureLfo (pad->FreqLfo);
                fresh.bases.padAmpLfo[(size_t) n] = captureLfo (pad->AmpLfo);
                fresh.bases.padFilterLfo[(size_t) n] = captureLfo (pad->FilterLfo);
            }
        }

        for (int i = 0; i < 3; ++i)
        {
            fresh.bases.fx[(size_t) i].type = fresh.part->partefx[i]->geteffect();
            for (int p = 0; p < 3; ++p)
                fresh.bases.fx[(size_t) i].params[(size_t) p] = fresh.part->partefx[i]->geteffectparrt (p);
        }
    }

    /**
     * Deixa o instrumento pronto para tocar, como o MiddleWare do Zyn faz ao
     * carregar um preset: gera as tabelas do PADsynth (sem elas o PADsynth
     * fica mudo), inicia os efeitos, aplica os knobs e a alavanca atual.
     */
    void finishInstance (ZynInstance& fresh, ZynLoadProfile* profile = nullptr)
    {
        const auto applyStart = diagTicksNow();
        applyBakedMacros (fresh);
        fresh.part->applyparameters();
        if (profile != nullptr)
            profile->applyParametersMs = diagElapsedMs (applyStart);

        const auto initStart = diagTicksNow();
        fresh.part->initialize_rt();
        if (profile != nullptr)
            profile->initializeRtMs = diagElapsedMs (initStart);

        captureBases (fresh);
        writeMacros (*fresh.part, currentMacros(), fresh);
        fresh.part->ctl.setpitchwheel (pitchWheel.load());
    }

    /** Roda alguns blocos silenciosos para as tabelas/efeitos ficarem quentes. */
    void prewarmInstance (ZynInstance& fresh, ZynLoadProfile* profile = nullptr)
    {
        const auto start = diagTicksNow();
        for (int i = 0; i < 8; ++i)
        {
            fresh.part->ComputePartSmps();
            ++(*fresh.absTime);
        }
        if (profile != nullptr)
            profile->prewarmMs = diagElapsedMs (start);
    }

    /** Re-articula no preset novo as notas que o usuário está segurando. */
    void applyHeldNotes (ZynInstance& fresh)
    {
        for (int note = 0; note < 128; ++note)
        {
            const auto word = heldNotes[(size_t) (note / 64)].load (std::memory_order_relaxed);
            if ((word & (1ull << (note % 64))) == 0)
                continue;

            const auto velocity = heldVelocity[(size_t) note].load (std::memory_order_relaxed);
            fresh.part->NoteOn ((zyn::note_t) note, velocity, 0);
        }
    }

    /** Coloca o instrumento novo para tocar; o antigo é destruído fora da trava. */
    void install (std::unique_ptr<ZynInstance> fresh, ZynLoadProfile* profile = nullptr)
    {
        const bool fade = audioRunning.load (std::memory_order_relaxed);
        if (fade)
        {
            // Pede ao áudio para descer até zero antes de trocar o ponteiro.
            fadeState.store (1, std::memory_order_relaxed);
            for (int i = 0; i < 200; ++i)
            {
                if (fadeState.load (std::memory_order_relaxed) == 0)
                    break;
                juce::Thread::sleep (1);
            }
        }

        const auto swapStart = diagTicksNow();
        {
            const juce::SpinLock::ScopedLockType lock (instanceLock);
            std::swap (instance, fresh);
            lastMacros = currentMacros();
            lastPadTimbre = readPadTimbre();
            pendingPos = kZynBlockSize;
            if (fade)
            {
                fadeGain = 0.0f;
                fadeState.store (2, std::memory_order_relaxed);
            }
            else
            {
                fadeGain = 1.0f;
                fadeState.store (0, std::memory_order_relaxed);
            }
        }
        if (profile != nullptr)
            profile->installMs = diagElapsedMs (swapStart);

        const auto destroyStart = diagTicksNow();
        fresh.reset();
        if (profile != nullptr)
            profile->destroyOldMs = diagElapsedMs (destroyStart);
    }

    bool loadPreset (const juce::String& path, int index = -1)
    {
        ZynLoadProfile profile;
        profile.path = path;
        profile.index = index;
        profile.fileBytes = juce::File (path).getSize();
        profile.gzip = isGzipFile (path);

        const auto totalStart = diagTicksNow();
        const auto createStart = totalStart;
        auto fresh = createInstance (currentSampleRate);
        profile.createMs = diagElapsedMs (createStart);

        const auto loadStart = diagTicksNow();
        profile.loadXmlResult = fresh->part->loadXMLinstrument (path.toRawUTF8());
        profile.loadXmlMs = diagElapsedMs (loadStart);

        if (profile.loadXmlResult != 0)
        {
            profile.totalMs = diagElapsedMs (totalStart);
            profile.ok = false;
            lastProfile = profile;
            return false;
        }

        finishInstance (*fresh, &profile);
        prewarmInstance (*fresh, &profile);
        applyHeldNotes (*fresh);
        install (std::move (fresh), &profile);
        profile.totalMs = diagElapsedMs (totalStart);
        profile.ok = true;
        lastProfile = profile;
        return true;
    }

    juce::String captureInstrument() const
    {
        if (instance == nullptr)
            return {};

        zyn::XMLwrapper xml;
        xml.beginbranch ("PRESETER_INSTRUMENT");
        instance->part->add2XMLinstrument (xml);
        xml.endbranch();

        char* data = xml.getXMLdata();
        if (data == nullptr)
            return {};

        const auto text = juce::String::fromUTF8 (data);
        std::free (data);
        return text;
    }

    static bool readInstrument (zyn::Part& part, const juce::String& text)
    {
        if (text.isEmpty())
            return false;

        zyn::XMLwrapper xml;
        if (! xml.putXMLdata (text.toRawUTF8()))
            return false;

        if (! xml.enterbranch ("PRESETER_INSTRUMENT"))
            return false;

        part.getfromXMLinstrument (xml);
        xml.exitbranch();
        return true;
    }

    static juce::String bankLabel (const juce::File& root, const juce::File& file,
                                   const juce::String& fallback)
    {
        auto relative = file.getParentDirectory().getRelativePathFrom (root)
                            .replaceCharacter ('\\', '/');
        if (relative.isEmpty() || relative == ".")
            return fallback;
        return fallback + "/" + relative;
    }

    void scanInto (const juce::String& rootPath, const juce::String& fallback)
    {
        if (rootPath.isEmpty())
            return;

        const juce::File root (rootPath);
        if (! root.isDirectory())
            return;

        juce::Array<juce::File> files;
        root.findChildFiles (files, juce::File::findFiles, true, "*.xiz");
        juce::File::NaturalFileComparator comparator (true);
        files.sort (comparator);

        for (const auto& file : files)
        {
            const auto bank = bankLabel (root, file, fallback);
            programs.push_back ({
                file.getFullPathName(),
                bank + " · " + file.getFileNameWithoutExtension()
            });
        }
    }

    void scanPrograms()
    {
        programs.clear();
        scanInto (factoryDir, juce::String::fromUTF8 ("Fábrica"));
        scanInto (userDir, "Meus presets");

        // Evita duplicar o mesmo arquivo se as pastas se sobrepuserem.
        std::sort (programs.begin(), programs.end(), [] (const Program& a, const Program& b)
        {
            if (a.display != b.display) return a.display.compareNatural (b.display) < 0;
            return a.path < b.path;
        });
        programs.erase (std::unique (programs.begin(), programs.end(), [] (const Program& a, const Program& b)
        {
            return a.path == b.path;
        }), programs.end());
    }

    void handleMidi (zyn::Part& part, const juce::MidiMessage& message)
    {
        if (message.isNoteOn())
        {
            setHeldNote (message.getNoteNumber(), message.getVelocity(), true);
            part.NoteOn (message.getNoteNumber(), (unsigned char) message.getVelocity(), 0);
        }
        else if (message.isNoteOff())
        {
            setHeldNote (message.getNoteNumber(), 0, false);
            part.NoteOff (message.getNoteNumber());
        }
        else if (message.isPitchWheel())
        {
            // O MIDI vai de 0 a 16383 com centro em 8192; o Zyn espera -8192..8191.
            const int bend = message.getPitchWheelValue() - 8192;
            pitchWheel.store (bend);
            part.SetController (zyn::C_pitchwheel, bend);
        }
        else if (message.isController())
        {
            const int controller = message.getControllerNumber();
            if (controller == 120 || controller == 123)
            {
                clearHeldNotes();
                part.AllNotesOff();
            }
            else
            {
                if (controller == 121)
                    pitchWheel.store (0);
                part.SetController ((unsigned int) controller, message.getControllerValue());
            }
        }
        else if (message.isAllNotesOff() || message.isAllSoundOff())
        {
            clearHeldNotes();
            part.AllNotesOff();
        }
    }

    JUCE_DECLARE_NON_COPYABLE_WITH_LEAK_DETECTOR (ZynProcessor)
};
} // namespace

std::unique_ptr<juce::AudioProcessor> createZyn()
{
    return std::make_unique<ZynProcessor>();
}

int zynActiveVoices (juce::AudioProcessor* processor)
{
    if (auto* zyn = dynamic_cast<ZynProcessor*> (processor))
        return zyn->activeVoices();
    return 0;
}

void setZynBankDirs (juce::AudioProcessor* processor,
                     const juce::String& factoryDir,
                     const juce::String& userDir)
{
    if (auto* zyn = dynamic_cast<ZynProcessor*> (processor))
        zyn->setBankDirs (factoryDir, userDir);
}

bool reloadZynBank (juce::AudioProcessor* processor)
{
    if (auto* zyn = dynamic_cast<ZynProcessor*> (processor))
    {
        zyn->reloadBank();
        return true;
    }
    return false;
}

juce::var describeZynPrograms (juce::AudioProcessor* processor)
{
    if (auto* zyn = dynamic_cast<ZynProcessor*> (processor))
        return zyn->describePrograms();
    return {};
}

bool loadZynPresetForDiagnostics (juce::AudioProcessor* processor,
                                  const juce::String& path,
                                  juce::var& result){
    if (auto* zyn = dynamic_cast<ZynProcessor*> (processor))
        return zyn->loadPresetForDiagnostics (path, result);
    return false;
}

juce::var describeZynMacroState (juce::AudioProcessor* processor)
{
    if (auto* zyn = dynamic_cast<ZynProcessor*> (processor))
        return zyn->describeMacroState();
    return {};
}

juce::var describeZynDiagnostics (juce::AudioProcessor* processor)
{
    if (auto* zyn = dynamic_cast<ZynProcessor*> (processor))
        return zyn->describeDiagnostics();
    return {};
}

juce::var describeZynEngines (juce::AudioProcessor* processor)
{
    if (auto* zyn = dynamic_cast<ZynProcessor*> (processor))
        return zyn->describeEnginePresence();
    return {};
}

void resetZynDiagnostics (juce::AudioProcessor* processor)
{
    if (auto* zyn = dynamic_cast<ZynProcessor*> (processor))
        zyn->resetDiagnostics();
}
} // namespace native
} // namespace preseter
