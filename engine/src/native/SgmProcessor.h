#pragma once

#include "../sampler/SamplerProcessor.h"
#include "../sampler/SgmPrograms.h"
#include "../sampler/SgmPerformances.h"

#include <juce_audio_processors/juce_audio_processors.h>
#include <juce_dsp/juce_dsp.h>

#include <array>
#include <atomic>
#include <bitset>
#include <cstdint>
#include <memory>

struct b_whirl;

namespace preseter
{
class MasterClock;
}

namespace preseter::native
{
/**
 * Preseter SGM: instrumento multi-tímbrico com até 4 partes internas
 * (1 programa SGM por parte) + controles gerais da performance.
 *
 * O patch do Preseter continua vendo um único layer; por dentro, este
 * processador soma as partes (com key/velocity ranges próprios), aplica os
 * efeitos de cada parte (incluindo o Leslie whirl do setBfree) e depois os
 * efeitos globais da performance.
 */
class SgmProcessor final : public juce::AudioProcessor,
                           private juce::AudioProcessorValueTreeState::Listener
{
public:
    SgmProcessor();
    ~SgmProcessor() override;

    const juce::String getName() const override { return "Preseter SGM"; }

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
    double getTailLengthSeconds() const override { return 5.0; }

    int getNumPrograms() override;
    int getCurrentProgram() override;
    void setCurrentProgram (int index) override;
    const juce::String getProgramName (int index) override;
    void changeProgramName (int index, const juce::String& newName) override;
    void getStateInformation (juce::MemoryBlock& destData) override;
    void setStateInformation (const void* data, int sizeInBytes) override;

    /** Carrega a biblioteca SGM (SF2). */
    bool loadSgmFile (const juce::File& file, juce::String& error);
    bool isSgmLoaded() const noexcept { return loaded.load(); }
    juce::String getSgmPath() const { return sgmPath; }
    juce::String getSgmError() const { return loadError; }
    int getActiveVoices() const noexcept;
    juce::var describeSgm() const;
    /** Relógio mestre do motor (BPM/posição do app) para o arpejador/gate. */
    void setMasterClock (const MasterClock* clockToUse) noexcept { masterClock = clockToUse; }

    static constexpr int kPartCount = 4;
    /** Polifonia total do SGM e o mínimo garantido a cada parte. */
    static constexpr int kMaxTotalVoices = 64;
    static constexpr int kMinPartVoices = 8;
    /** Libera vozes da parte maior quando o total passa de kMaxTotalVoices (thread de áudio). */
    void enforceVoiceCeiling() noexcept;
    /** Cutoff (normalizado) abaixo do qual o programa "tem filtro" e o CC1 o abre. */
    static constexpr float kFilterModThreshold = 0.97f;
    static constexpr int kSoundParamCount = (int) sampler::sgmParamCount;

private:
    enum class LayerParam
    {
        enabled = 0,
        solo,
        volume,
        pan,
        transpose,
        keyLow,
        keyHigh,
        velLow,
        velHigh,
        program,
        count
    };

    enum GlobalParam
    {
        mode = 0,
        masterVolume,
        masterPan,
        masterWidth,
        masterTranspose,
        masterFine,
        masterReverb,
        masterReverbType,
        masterDelay,
        masterDelayTime,
        masterDelayFeedback,
        globalCount
    };

    /** Arpejador/gate por parte (Off, Up, Down, Up/Down, Random, Tocado, Gate). */
    enum class ArpParam
    {
        mode = 0,
        rate,
        octaves,
        gate,
        hold,
        count
    };

    struct ArpState
    {
        std::array<std::uint8_t, 128> velocity {};   // 0 = fora do conjunto
        std::array<bool, 128> physical {};
        std::array<int, 128> order {};
        int orderCount = 0;
        std::array<int, 128> sounding {};
        int soundingCount = 0;
        int gateRemaining = 0;
        long long lastStep = 0;
        int stepCounter = 0;
        int samplesSinceStep = 0;
        bool running = false;
        bool wasHold = false;
        std::uint32_t rng = 0x9e3779b9u;
        std::bitset<128> direct;                     // notas tocadas sem arp
    };

    struct Svf
    {
        float ic1 = 0.0f, ic2 = 0.0f;
        float a1 = 0.0f, a2 = 0.0f, a3 = 0.0f;
        void set (float cutoffHz, float q, double sampleRate);
        float process (float input) noexcept;
        void reset() noexcept { ic1 = ic2 = 0.0f; }
    };

    /** Biquad RBJ (low shelf / peak / high shelf) do EQ onboard. */
    struct Biquad
    {
        float b0 = 1.0f, b1 = 0.0f, b2 = 0.0f, a1 = 0.0f, a2 = 0.0f;
        float z1 = 0.0f, z2 = 0.0f;
        void setLowShelf (float freqHz, float gainDb, double sampleRate);
        void setPeak (float freqHz, float gainDb, float q, double sampleRate);
        void setHighShelf (float freqHz, float gainDb, double sampleRate);
        float process (float input) noexcept;
        void reset() noexcept { z1 = 0.0f; z2 = 0.0f; }
    };

    struct Part
    {
        std::unique_ptr<SamplerProcessor> sampler;
        juce::MidiBuffer midi;
        std::array<std::atomic<float>*, kSoundParamCount> soundParams {};
        std::array<std::atomic<float>*, (int) LayerParam::count> layerParams {};
        std::array<std::atomic<float>*, (int) ArpParam::count> arpParams {};
        ArpState arp;
        std::array<juce::AudioProcessorParameter*, SamplerProcessor::paramCount> samplerParams {};
        std::atomic<int> program { -1 };
        std::atomic<int> loadedProgram { -1 };
        std::atomic<int> family { 0 };
        bool wasActive = false;

        Svf filterL, filterR;
        std::array<Biquad, 3> eqLeft {};
        std::array<Biquad, 3> eqRight {};
        double tremoloPhase = 0.0;
        float compressorEnv = 0.0f;
        float compressorGainDb = 0.0f;
        juce::dsp::Chorus<float> chorus;
        juce::dsp::Reverb reverb;
        juce::dsp::DelayLine<float, juce::dsp::DelayLineInterpolationTypes::Linear> delayLine;

        b_whirl* whirl = nullptr;
        void* whirlMidiCfg = nullptr;
        void* whirlRunningConfig = nullptr;
        int whirlSpeedMode = -1;
        static constexpr int kWhirlChunk = 512;
        std::array<float, kWhirlChunk> whirlIn {};
        std::array<float, kWhirlChunk> whirlOutL {};
        std::array<float, kWhirlChunk> whirlOutR {};
        std::array<float, kWhirlChunk> whirlTmpL {};
        std::array<float, kWhirlChunk> whirlTmpR {};
    };

    static juce::AudioProcessorValueTreeState::ParameterLayout createLayout();
    void parameterChanged (const juce::String& parameterID, float newValue) override;

    float partSoundValue (int part, int param) const noexcept;
    float partLayerValue (int part, LayerParam param) const noexcept;
    float globalValue (int param) const noexcept;
    void setParamNormalized (const juce::String& name, float value);

    juce::String partSoundName (int part, int param) const;
    juce::String partLayerName (int part, LayerParam param) const;
    juce::String partArpName (int part, ArpParam param) const;
    float partArpValue (int part, ArpParam param) const noexcept;
    void runArp (Part& part, int partIndex, const juce::MidiBuffer& in, juce::MidiBuffer& out,
                 int numSamples, double beatStart, double beatsPerSample);
    static void releaseArpNotes (ArpState& arp, juce::MidiBuffer& out, int sample);
    static void resetArp (ArpState& arp);
    static const char* globalName (int param);
    static int programFromNormalized (float value) noexcept;
    static float normalizedFromProgram (int program) noexcept;
    static int layerKeyLow (float n) noexcept;
    static int layerKeyHigh (float n) noexcept;
    static int layerVelLow (float n) noexcept;
    static int layerVelHigh (float n) noexcept;
    static float layerVolumeNorm (float db) noexcept;
    static float layerVolumeDb (float n) noexcept;
    static float layerPan (float n) noexcept;
    static int layerTranspose (float n) noexcept;
    static float layerPanNorm (float pan) noexcept;
    static float layerTransposeNorm (int st) noexcept;

    bool isPartEnabled (int part) const noexcept;
    void applyPartProgramDefaults (int part, int programIndex);
    bool setPartProgram (int part, int programIndex, bool applyDefaults, bool loadIfEnabled);
    void ensurePartLoaded (int part);
    bool loadPartProgram (int part, int programIndex, juce::String& error);
    void loadPerformance (int performanceIndex);
    void syncPartSamplerParameters (int part);
    void preparePart (Part& part, double rate, int block);
    void releasePartWhirl (Part& part);
    void processPartEffects (int part, juce::AudioBuffer<float>& audio, int numSamples);
    void processPartWhirl (int part, juce::AudioBuffer<float>& audio, int numSamples);
    void processMasterEffects (juce::AudioBuffer<float>& audio, int numSamples);
    void processBlockBypassed();

    juce::AudioProcessorValueTreeState apvts;
    std::array<Part, kPartCount> parts;
    std::array<std::atomic<float>*, globalCount> globals {};

    juce::AudioBuffer<float> partBuffer;
    bool loadingPreset = false;
    int currentProgram = 0;
    juce::String sgmPath;
    juce::String loadError;
    std::atomic<bool> loaded { false };
    double currentSampleRate = 44100.0;
    float modWheel = 0.0f;
    /** CC1 suavizado (~30 ms) para o filtro abrir sem degraus. */
    float modWheelSmoothed = 0.0f;
    double freeBeat = 0.0;
    const MasterClock* masterClock = nullptr;
    juce::MidiBuffer arpInput;

    juce::dsp::DelayLine<float, juce::dsp::DelayLineInterpolationTypes::Linear> masterDelayLine { 2 };
    juce::dsp::Reverb masterReverbDsp;

    JUCE_DECLARE_NON_COPYABLE_WITH_LEAK_DETECTOR (SgmProcessor)
};
} // namespace preseter::native
