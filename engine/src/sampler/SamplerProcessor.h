#pragma once

#include "SamplerInstrument.h"

#include <juce_audio_processors/juce_audio_processors.h>

#include <atomic>
#include <memory>
#include <vector>

namespace preseter
{
/** Instrumento nativo do Preseter: toca SF2/SFZ sem depender de plugin externo. */
class SamplerProcessor final : public juce::AudioProcessor
{
public:
    enum ParamIndex
    {
        attack = 0,
        decay,
        sustain,
        release,
        cutoff,
        resonance,
        velocity,
        transpose,
        fineTune,
        polyphony,
        outputGain,
        paramCount
    };

    SamplerProcessor();
    ~SamplerProcessor() override = default;

    const juce::String getName() const override { return "Preseter Sampler"; }

    void prepareToPlay (double sampleRate, int samplesPerBlock) override;
    void releaseResources() override {}
    bool isBusesLayoutSupported (const BusesLayout& layouts) const override;
    void processBlock (juce::AudioBuffer<float>& audio, juce::MidiBuffer& midi) override;
    void processBlockBypassed (juce::AudioBuffer<float>& audio, juce::MidiBuffer& midi) override;

    juce::AudioProcessorEditor* createEditor() override { return nullptr; }
    bool hasEditor() const override { return false; }

    bool acceptsMidi() const override { return true; }
    bool producesMidi() const override { return false; }
    bool isMidiEffect() const override { return false; }
    double getTailLengthSeconds() const override { return 6.0; }

    int getNumPrograms() override;
    int getCurrentProgram() override;
    void setCurrentProgram (int index) override;
    const juce::String getProgramName (int index) override;
    void changeProgramName (int index, const juce::String& newName) override;
    void getStateInformation (juce::MemoryBlock& destData) override;
    void setStateInformation (const void* data, int sizeInBytes) override;

    bool loadFile (const juce::File& file, int bank, int program, juce::String& error);
    bool isLoaded() const noexcept { return instrument != nullptr && instrument->isLoaded(); }
    juce::String getSourcePath() const { return instrument != nullptr ? instrument->getSourcePath() : juce::String(); }
    juce::String describe() const;
    juce::var describeRegions() const;
    int getActiveVoices() const noexcept { return activeVoices.load(); }
    int getMaxVoices() const noexcept { return maxVoices.load(); }
    void setPolyphonyLimit (int voices) noexcept;
    /** Libera `count` vozes (fade curto), na mesma ordem do roubo de voz; devolve quantas.
        Só na thread de áudio. Usado pelo SGM para o teto de vozes somando as partes. */
    int shedVoices (int count) noexcept;
    void setLoopsEnabled (bool enabled) noexcept { loopsEnabled.store (enabled); }
    bool areLoopsEnabled() const noexcept { return loopsEnabled.load(); }
    /**
     * P10: interpolação da leitura dos samples. `linear` é o padrão (som igual ao
     * de sempre); `hermite` usa 4 pontos (menos aliasing em transposições).
     */
    void setHermiteInterpolation (bool enabled) noexcept { hermiteInterpolation.store (enabled); }
    bool isHermiteInterpolation() const noexcept { return hermiteInterpolation.load(); }
    /**
     * Samples estéreo tocam em estéreo (L e R separados). Desligado = o
     * comportamento antigo: L+R somados em mono. Padrão: ligado.
     */
    void setStereoPlayback (bool enabled) noexcept { stereoPlayback.store (enabled); }
    bool isStereoPlayback() const noexcept { return stereoPlayback.load(); }
    /** Faixa do pitch bend em semitons (padrão ±2). */
    void setPitchBendRangeSemitones (float semitones) noexcept
    {
        pitchBendRangeSemitones.store (juce::jlimit (0.0f, 24.0f, semitones));
    }
    /** Limite do release (s) ao soltar a nota; 0 = sem limite. O SGM usa no
        arpejador/gate para cada passo soltar mesmo em pads de release longo. */
    /**
     * Sensibilidade ao toque fixa para todas as regiões (0..1), no lugar do
     * amp_veltrack do arquivo; −1 volta ao do arquivo. O Preseter Piano usa
     * nas bibliotecas que só ligam a sensibilidade por CC (Splendid, CP80).
     */
    void setVelTrackOverride (float value) noexcept { velTrackOverride.store (value); }
    /** Abafa a cauda das notas (tira o chiado de fundo de samples ruidosos): o corte
        de cada voz desce de `startHz` até `floorHz` com constante `seconds`. 0 = desligado. */
    void setTailDamping (float seconds, float startHz = 16000.0f, float floorHz = 3000.0f) noexcept
    {
        tailStartHz.store (startHz);
        tailFloorHz.store (floorHz);
        tailSeconds.store (juce::jmax (0.0f, seconds));
    }
    void setReleaseCap (float seconds) noexcept { releaseCap.store (seconds, std::memory_order_relaxed); }
    float cappedRelease (float seconds) const noexcept
    {
        const float cap = releaseCap.load (std::memory_order_relaxed);
        return cap > 0.0f && seconds > cap ? cap : seconds;
    }
    /** Profundidade do vibrato pelo CC1 (modulação) em cents; 0 = sem vibrato do CC1. */
    void setModWheelVibratoCents (float cents) noexcept
    {
        modWheelVibratoCents.store (juce::jlimit (0.0f, 200.0f, cents));
    }
    /** Vibrato fixo (cents) e taxa (Hz) — usado pelo Preseter SGM. */
    void setBaseVibrato (float cents, float rateHz) noexcept
    {
        baseVibratoCents.store (juce::jlimit (0.0f, 200.0f, cents));
        vibratoRateHz.store (juce::jlimit (0.1f, 30.0f, rateHz));
    }
    /** Corta todas as vozes na hora (panic). */
    void panicNow() noexcept;
    /**
     * Modo SFZ completo (Preseter Piano): toca as regiões condicionadas a CC
     * (on_locc/locc), os disparos de release (trigger=release, com rt_decay) e
     * lorand/hirand. Desligado (padrão), o Sampler toca como sempre tocou.
     */
    void setExtendedSfz (bool enabled) noexcept { extendedSfz.store (enabled); }

private:
    /** Teste offline do roubo de voz (test/sampler-voices). */
    friend struct SamplerVoiceTestAccess;
    class SamplerParameter;

    struct Envelope
    {
        enum class Stage { idle, attack, decay, sustain, release };
        Stage stage = Stage::idle;
        float level = 0.0f;
        float attackDelta = 1.0f;
        float decayCoef = 0.0f;
        float sustainLevel = 1.0f;
        float releaseCoef = 0.0f;

        void start (float attackTime, float decayTime, float sustainValue, float releaseTime, double sampleRate);
        void noteOff (float releaseTime, double sampleRate);
        /** Release forçado e curto (roubo de voz): só encurta, nunca alonga um release. */
        void fastRelease (float releaseTime, double sampleRate) noexcept;
        float next() noexcept;
        bool isActive() const noexcept { return stage != Stage::idle; }
    };

    struct Svf
    {
        float ic1 = 0.0f, ic2 = 0.0f;
        float a1 = 0.0f, a2 = 0.0f, a3 = 0.0f;
        void set (float cutoffHz, float q, double sampleRate);
        float process (float input) noexcept;
        void reset() noexcept { ic1 = ic2 = 0.0f; }
    };

    struct Voice
    {
        bool active = false;
        int note = 60;
        int channel = 1;
        int regionIndex = -1;
        double position = 0.0;
        double ratio = 1.0;
        float gain = 1.0f;
        float gainLeft = 0.707f;
        float gainRight = 0.707f;
        float cutoff = 20000.0f;
        float resonance = 0.0f;
        /** Idade da voz (s) e corte aplicado agora (abafamento da cauda). */
        float age = 0.0f;
        float appliedCutoff = 20000.0f;
        Envelope envelope;
        Svf filter;
        /** Estado do filtro do canal direito (samples estéreo). */
        Svf filterRight;
        bool sustained = false;
        /** Voz roubada: está no fade curto e não conta para a polifonia. */
        bool stolen = false;
        juce::uint32 order = 0;
        /** SF2 `exclusiveClass` da região (0 = sem choke). */
        int exclusiveClass = 0;
        /** Disparo de release ou de CC: toca até o fim e não responde a note-off. */
        bool oneShot = false;
    };

    void handleMidi (const juce::MidiMessage& message);
    void killAll() noexcept;
    void startNote (int note, int channel, float velocity);
    /** Começa uma voz para a região `r` (comum a nota, release e disparo por CC). */
    void startRegionVoice (int r, int note, int channel, float velocity, float extraGain,
                           juce::uint32 orderBeforeNote, bool oneShot);
    /** Condições de CC da região (modo SFZ completo). */
    bool regionCcAllowed (const sampler::Region& region) const noexcept;
    float regionCcGain (const sampler::Region& region) const noexcept;
    void fireReleaseTriggers (int note, int channel);
    void fireCcTriggers (int cc, int previous, int value);
    void trackController (const juce::MidiMessage& message);
    void releaseNote (int note, int channel);
    void releaseAll (bool sustainedOnly);
    void syncParameters();
    int findFreeVoice();
    int pickStealVictim() const noexcept;
    /** Polifonia máxima configurável; o vetor de vozes tem `kStealTail` vozes a mais para os fades de roubo. */
    static constexpr int kMaxPolyphony = 128;
    static constexpr int kStealTail = 32;
    /** Duração do fade de uma voz roubada (s). */
    static constexpr float kStealFadeSeconds = 0.005f;
    void resetVoices();
    /** Troca o instrumento sob `instrumentLock` (a thread de áudio nunca o vê pela metade). */
    void installInstrument (std::shared_ptr<sampler::Instrument> loaded);
    const sampler::Sample* voiceRegionSample (const Voice& voice) const;

    std::shared_ptr<sampler::Instrument> instrument;
    /** Protege `instrument` e as vozes durante a troca de arquivo ou preset. */
    juce::SpinLock instrumentLock;
    std::vector<Voice> voices;
    juce::uint32 voiceOrder = 0;

    std::atomic<float> values[paramCount];
    double currentSampleRate = 44100.0;
    int blockSize = 512;
    /** P5: taxa/bloco do último prepare (evita o re-prepare dentro do rebuild). */
    double preparedRate = 0.0;
    int preparedBlock = 0;
    int currentProgram = 0;
    int currentBank = 0;
    bool sustainPedal = false;
    // Controles de expressão (só na thread de áudio).
    float pitchBendSemitones = 0.0f;
    float modWheel = 0.0f;
    std::atomic<float> pitchBendRangeSemitones { 2.0f };
    std::atomic<float> modWheelVibratoCents { 40.0f };
    std::atomic<float> baseVibratoCents { 0.0f };
    std::atomic<float> vibratoRateHz { 5.5f };
    float expression = 1.0f;
    float expressionSmoothed = 1.0f;
    /** CC7 e CC11 já na curva (valor²); `expression` é o produto dos dois. */
    float channelVolume = 1.0f;
    float expressionCc = 1.0f;
    double vibratoPhase = 0.0;
    std::atomic<int> activeVoices { 0 };
    std::atomic<int> maxVoices { 64 };
    std::atomic<bool> loopsEnabled { true };
    std::atomic<bool> hermiteInterpolation { false };
    std::atomic<bool> stereoPlayback { true };
    std::atomic<bool> extendedSfz { false };
    /** Estado do modo SFZ completo (só a thread de áudio mexe). */
    int ccState[128] {};
    std::atomic<float> velTrackOverride { -1.0f };
    std::atomic<float> tailSeconds { 0.0f };
    std::atomic<float> tailStartHz { 16000.0f };
    std::atomic<float> tailFloorHz { 3000.0f };
    float noteVelocity[128] {};
    juce::int64 noteOnClock[128] {};
    int noteChannel[128] {};
    bool pendingRelease[128] {};
    juce::int64 sampleClock = 0;
    juce::Random random;

    std::atomic<float> releaseCap { 0.0f };

    JUCE_DECLARE_NON_COPYABLE_WITH_LEAK_DETECTOR (SamplerProcessor)
};
} // namespace preseter
