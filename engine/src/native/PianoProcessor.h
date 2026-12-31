#pragma once

#include "../sampler/SamplerProcessor.h"

#include <juce_audio_processors/juce_audio_processors.h>
#include <juce_dsp/juce_dsp.h>

#include <array>
#include <atomic>
#include <memory>

namespace preseter
{
class MasterClock;
}

namespace preseter::native
{
/**
 * Preseter Piano: piano de palco tocado com bibliotecas SFZ/SF2 livres.
 *
 * Modelos (parâmetro "Piano Model"): cauda Salamander (Yamaha C5), cauda
 * Steinway (Splendid), cauda C3 (Headroom), armário (Meta Piano), elétrico de
 * cauda (CP80). O main passa os caminhos
 * dos modelos (`setLibraryPaths`); a troca carrega numa thread própria e o
 * sampler troca o instrumento sob trava, sem parar o áudio.
 *
 * Cadeia: sampler → timbre → brilho → largura → microfones (Close/Room/Amb)
 * → EQ → compressor → modulação → delay → reverb → master. Os efeitos novos
 * começam desligados, então patches antigos soam como antes.
 */
class PianoProcessor final : public juce::AudioProcessor
{
public:
    static constexpr int kModelCount = 5;

    PianoProcessor();
    ~PianoProcessor() override;

    const juce::String getName() const override { return "Preseter Piano"; }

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
    int getCurrentProgram() override { return currentProgram; }
    void setCurrentProgram (int index) override;
    const juce::String getProgramName (int index) override;
    void changeProgramName (int, const juce::String&) override {}
    void getStateInformation (juce::MemoryBlock& destData) override;
    void setStateInformation (const void* data, int sizeInBytes) override;

    /** Carrega uma biblioteca já (thread de quem chama). Usado no load do layer. */
    bool loadLibrary (const juce::File& file, juce::String& error);
    /** Caminhos dos modelos (na ordem de "Piano Model"). Carrega o modelo atual se mudou. */
    void setLibraryPaths (const juce::StringArray& paths);
    juce::var describeLibrary() const;
    int getActiveVoices() const noexcept { return sampler->getActiveVoices(); }

    void setMasterClock (const MasterClock* clockToUse) noexcept { masterClock = clockToUse; }

    /** Espera a carga em andamento (testes e comandos síncronos). */
    bool waitForLoad (int timeoutMs);

private:
    class Loader;

    static juce::AudioProcessorValueTreeState::ParameterLayout createLayout();
    float param (const char* id) const noexcept;
    void setParam (const char* id, float physical);
    void syncSampler();
    void updateFilters();
    void updateEffects();
    juce::String pathForModel (int model) const;
    void finishLoad (int model, const juce::String& path, bool ok, const juce::String& error);
    void processEffects (float* left, float* right, int numSamples);
    void controlPeaks (float* left, float* right, int numSamples) noexcept;

    std::unique_ptr<SamplerProcessor> sampler;
    juce::AudioProcessorValueTreeState apvts;

    mutable juce::CriticalSection pathLock;
    juce::CriticalSection loadLock;
    std::atomic<bool> resendCc { false };
    juce::StringArray modelPaths;
    juce::String libraryPath;
    juce::String loadError;
    std::atomic<bool> loaded { false };
    std::atomic<int> loadedModel { -1 };
    std::atomic<int> requestedModel { -1 };
    std::atomic<bool> loading { false };
    std::atomic<float> modelTrim { 1.0f };
    std::atomic<int> modelForCc { 0 };
    std::unique_ptr<Loader> loader;
    int currentProgram = 0;
    int lastModelParam = -1;

    const MasterClock* masterClock = nullptr;

    double currentSampleRate = 44100.0;
    int maxBlock = 512;
    juce::MidiBuffer samplerMidi;
    juce::AudioBuffer<float> roomBuffer, ambBuffer, fxBuffer;
    juce::Reverb roomReverb, ambReverb, fxReverb;
    juce::dsp::IIR::Filter<float> shelfLeft, shelfRight;
    float shelfDb = 1000.0f;

    // Timbre (Soft/Mid/Bright): um shelf e um pico por canal.
    std::array<juce::dsp::IIR::Filter<float>, 2> timbreShelf, timbrePeak;
    /** Passa-altas por modelo (ronco grave); `rumbleModel` = modelo dos coeficientes. */
    std::array<juce::dsp::IIR::Filter<float>, 2> rumbleCut;
    /** Passa-baixas por modelo: [0..1] 1º estágio L/R, [2..3] 2º estágio L/R. */
    std::array<juce::dsp::IIR::Filter<float>, 4> airCut;
    int rumbleModel = -1;
    int timbreMode = -1;

    // EQ de 3 bandas.
    std::array<juce::dsp::IIR::Filter<float>, 2> eqLow, eqMid, eqHigh;
    float eqKey[4] { 1000.0f, 1000.0f, 1000.0f, 1000.0f };

    juce::dsp::Compressor<float> compressor;
    float compAmount = -1.0f;
    float compMakeup = 1.0f;

    juce::dsp::Chorus<float> chorus;
    juce::dsp::Phaser<float> phaser;
    double modPhase = 0.0;
    int modType = -1;
    float modRate = -1.0f, modDepth = -1.0f;

    juce::AudioBuffer<float> delayLine;
    int delayWrite = 0;
    int delayTail = 0;
    float peakEnvelope = 0.0f;
    float delayDamp[2] { 0.0f, 0.0f };
    float delaySmoothed = -1.0f;

    int reverbType = -1;
    float reverbTone = -1.0f;

    int sentCc[3] { -1, -1, -1 };
    float lastRelease = -1.0f, lastDynamic = -1.0f, lastFine = -1000.0f, lastTranspose = -1000.0f;
    int lastVoices = -1;

    JUCE_DECLARE_NON_COPYABLE_WITH_LEAK_DETECTOR (PianoProcessor)
};
} // namespace preseter::native
