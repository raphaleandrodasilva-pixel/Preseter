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
    /** Corta todas as vozes na hora (panic). */
    void panicNow() noexcept;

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
    };

    void handleMidi (const juce::MidiMessage& message);
    void killAll() noexcept;
    void startNote (int note, int channel, float velocity);
    void releaseNote (int note, int channel);
    void releaseAll (bool sustainedOnly);
    void syncParameters();
    int findFreeVoice();
    /** Polifonia máxima configurável; o vetor de vozes tem `kStealTail` vozes a mais para os fades de roubo. */
    static constexpr int kMaxPolyphony = 256;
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

    JUCE_DECLARE_NON_COPYABLE_WITH_LEAK_DETECTOR (SamplerProcessor)
};
} // namespace preseter
