#pragma once

#include "../sampler/SamplerProcessor.h"

#include <juce_audio_processors/juce_audio_processors.h>
#include <juce_dsp/juce_dsp.h>

#include <atomic>
#include <memory>

namespace preseter::native
{
/**
 * Preseter Piano: piano acústico tocado com o Salamander Grand Piano V3 (SFZ).
 *
 * Por dentro é um SamplerProcessor no modo SFZ completo (ruído de soltar a
 * tecla, ressonância das cordas e ruído do pedal, controlados pelos CCs 20, 21
 * e 22 do próprio Salamander), com curva de velocity, brilho, largura estéreo,
 * duas salas de reverb (Room e Amb) e volume geral.
 */
class PianoProcessor final : public juce::AudioProcessor
{
public:
    PianoProcessor();
    ~PianoProcessor() override = default;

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

    /** Carrega o Salamander (SFZ). */
    bool loadLibrary (const juce::File& file, juce::String& error);
    juce::var describeLibrary() const;
    int getActiveVoices() const noexcept { return sampler->getActiveVoices(); }

private:
    static juce::AudioProcessorValueTreeState::ParameterLayout createLayout();
    float param (const char* id) const noexcept;
    void setParam (const char* id, float physical);
    void syncSampler();
    void updateFilters();

    std::unique_ptr<SamplerProcessor> sampler;
    juce::AudioProcessorValueTreeState apvts;

    juce::String libraryPath;
    juce::String loadError;
    std::atomic<bool> loaded { false };
    int currentProgram = 0;

    double currentSampleRate = 44100.0;
    juce::MidiBuffer samplerMidi;
    juce::AudioBuffer<float> roomBuffer, ambBuffer;
    juce::Reverb roomReverb, ambReverb;
    juce::dsp::IIR::Filter<float> shelfLeft, shelfRight;
    float shelfDb = 1000.0f;
    int sentCc[3] { -1, -1, -1 };
    float lastRelease = -1.0f, lastDynamic = -1.0f, lastFine = -1000.0f, lastTranspose = -1000.0f;
    int lastVoices = -1;

    JUCE_DECLARE_NON_COPYABLE_WITH_LEAK_DETECTOR (PianoProcessor)
};
} // namespace preseter::native
