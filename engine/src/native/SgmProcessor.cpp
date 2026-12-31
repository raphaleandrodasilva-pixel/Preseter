#include "SgmProcessor.h"
#include "../MasterClock.h"

#include <cmath>

extern "C"
{
#include "cfgParser.h"
#include "midi.h"
#include "state.h"
#include "whirl.h"
}

namespace preseter::native
{
namespace
{
constexpr double kTwoPi = 6.283185307179586;
constexpr const char* kPartLetters[4] = { "A", "B", "C", "D" };

constexpr const char* kSoundSuffix[sampler::sgmParamCount] = {
    "Attack", "Release", "Cutoff", "Resonance", "Velocity", "Fine", "Transpose",
    "Bend Range", "Drive", "Chorus", "Delay", "Reverb", "Reverb Type", "Compressor",
    "Tremolo", "Vibrato", "Leslie", "EQ Low", "EQ Mid", "EQ High",
};

static_assert ((int) sampler::sgmParamCount == (int) (sizeof (kSoundSuffix) / sizeof (kSoundSuffix[0])));

constexpr const char* kLayerSuffix[] = {
    "Enabled", "Solo", "Volume", "Pan", "Transpose", "Key Low", "Key High",
    "Vel Low", "Vel High", "Program",
};
constexpr int kLayerCount = (int) (sizeof (kLayerSuffix) / sizeof (kLayerSuffix[0]));

constexpr const char* kGlobalNames[] = {
    "Mode", "Master Volume", "Master Pan", "Master Width", "Master Transpose",
    "Master Fine", "Master Reverb", "Master Reverb Type", "Master Delay",
    "Master Delay Time", "Master Delay Feedback",
};
static_assert ((int) (sizeof (kGlobalNames) / sizeof (kGlobalNames[0])) == 11);

constexpr const char* kArpSuffix[] = {
    "Arp Mode", "Arp Rate", "Arp Octaves", "Arp Gate", "Arp Hold",
};
constexpr int kArpParamCount = (int) (sizeof (kArpSuffix) / sizeof (kArpSuffix[0]));
// Modos: Off, Up, Down, Up/Down, Random, Tocado (ordem em que foi tocado), Gate.
constexpr int kArpModeCount = 7;
constexpr int kArpModeGate = 6;
// Divisões: 1/4, 1/8, 1/8T, 1/16, 1/16T, 1/32 (em batidas de semínima).
constexpr double kArpRateBeats[] = { 1.0, 0.5, 1.0 / 3.0, 0.25, 1.0 / 6.0, 0.125 };
constexpr int kArpRateCount = (int) (sizeof (kArpRateBeats) / sizeof (kArpRateBeats[0]));
constexpr float kDefaultArpRateNorm = 3.0f / 5.0f; // 1/16
constexpr float kDefaultArpGateNorm = 0.5f;        // 55% do passo

constexpr float kDefaultVolumeNorm = 0.8333333f; // 0 dB numa escala -60..+12 dB
constexpr float kDefaultPanNorm = 0.5f;
constexpr float kDefaultWidthNorm = 0.5f;        // largura 1.0
constexpr float kDefaultTransposeNorm = 0.5f;
constexpr float kDefaultFineNorm = 0.5f;
constexpr float kDefaultReverbTypeNorm = 0.5f;   // Plate
constexpr float kDefaultDelayTimeNorm = 0.35f;
constexpr float kDefaultDelayFeedbackNorm = 0.35f;

int readIntProperty (const juce::ValueTree& state, const juce::Identifier& name, int fallback)
{
    const auto value = state.getProperty (name);
    if (value.isInt() || value.isDouble())
        return (int) value;
    if (value.isString())
        return value.toString().getIntValue();
    return fallback;
}
} // namespace

// ---------------------------------------------------------------------------
// Parâmetros
// ---------------------------------------------------------------------------
juce::String SgmProcessor::partSoundName (int part, int param) const
{
    return juce::String (kPartLetters[juce::jlimit (0, 3, part)])
         + " " + kSoundSuffix[juce::jlimit (0, (int) sampler::sgmParamCount - 1, param)];
}

juce::String SgmProcessor::partLayerName (int part, LayerParam param) const
{
    return juce::String (kPartLetters[juce::jlimit (0, 3, part)])
         + " " + kLayerSuffix[juce::jlimit (0, kLayerCount - 1, (int) param)];
}

juce::String SgmProcessor::partArpName (int part, ArpParam param) const
{
    return juce::String (kPartLetters[juce::jlimit (0, 3, part)])
         + " " + kArpSuffix[juce::jlimit (0, kArpParamCount - 1, (int) param)];
}

float SgmProcessor::partArpValue (int part, ArpParam param) const noexcept
{
    if (part < 0 || part >= kPartCount || (int) param < 0 || (int) param >= kArpParamCount)
        return 0.0f;
    const auto* value = parts[(size_t) part].arpParams[(size_t) param];
    return value != nullptr ? value->load() : 0.0f;
}

const char* SgmProcessor::globalName (int param)
{
    return kGlobalNames[juce::jlimit (0, 10, param)];
}

juce::AudioProcessorValueTreeState::ParameterLayout SgmProcessor::createLayout()
{
    juce::AudioProcessorValueTreeState::ParameterLayout layout;
    const auto add = [&layout] (const juce::String& name, float defaultValue)
    {
        layout.add (std::make_unique<juce::AudioParameterFloat> (
            juce::ParameterID { name, 1 }, name,
            juce::NormalisableRange<float> (0.0f, 1.0f, 0.0005f), defaultValue));
    };

    for (int p = 0; p < kPartCount; ++p)
    {
        const juce::String letter (kPartLetters[p]);
        for (int i = 0; i < (int) sampler::sgmParamCount; ++i)
            add (letter + " " + kSoundSuffix[i], sampler::kSgmNeutralDefaults[i]);

        add (letter + " Enabled", p == 0 ? 1.0f : 0.0f);
        add (letter + " Solo", 0.0f);
        add (letter + " Volume", kDefaultVolumeNorm);
        add (letter + " Pan", kDefaultPanNorm);
        add (letter + " Transpose", kDefaultTransposeNorm);
        add (letter + " Key Low", 0.0f);
        add (letter + " Key High", 1.0f);
        add (letter + " Vel Low", 0.0f);
        add (letter + " Vel High", 1.0f);
        add (letter + " Program", 0.0f);
    }

    add ("Mode", 0.0f);
    add ("Master Volume", kDefaultVolumeNorm);
    add ("Master Pan", kDefaultPanNorm);
    add ("Master Width", kDefaultWidthNorm);
    add ("Master Transpose", kDefaultTransposeNorm);
    add ("Master Fine", kDefaultFineNorm);
    add ("Master Reverb", 0.0f);
    add ("Master Reverb Type", kDefaultReverbTypeNorm);
    add ("Master Delay", 0.0f);
    add ("Master Delay Time", kDefaultDelayTimeNorm);
    add ("Master Delay Feedback", kDefaultDelayFeedbackNorm);

    // Arpejador/gate por parte: no fim da lista para não mudar os índices
    // dos parâmetros que já existiam (mapeamentos MIDI salvos).
    for (int p = 0; p < kPartCount; ++p)
    {
        const juce::String letter (kPartLetters[p]);
        add (letter + " Arp Mode", 0.0f);
        add (letter + " Arp Rate", kDefaultArpRateNorm);
        add (letter + " Arp Octaves", 0.0f);
        add (letter + " Arp Gate", kDefaultArpGateNorm);
        add (letter + " Arp Hold", 0.0f);
    }
    return layout;
}

int SgmProcessor::programFromNormalized (float value) noexcept
{
    return juce::jlimit (0, sampler::kSgmProgramCount - 1,
                         (int) std::lround (juce::jlimit (0.0f, 1.0f, value)
                                            * (float) (sampler::kSgmProgramCount - 1)));
}

float SgmProcessor::normalizedFromProgram (int program) noexcept
{
    if (sampler::kSgmProgramCount <= 1)
        return 0.0f;
    return (float) juce::jlimit (0, sampler::kSgmProgramCount - 1, program)
         / (float) (sampler::kSgmProgramCount - 1);
}

int SgmProcessor::layerKeyLow (float n) noexcept
{
    return juce::jlimit (0, 127, (int) std::lround (juce::jlimit (0.0f, 1.0f, n) * 127.0f));
}

int SgmProcessor::layerKeyHigh (float n) noexcept
{
    return juce::jlimit (0, 127, (int) std::lround (juce::jlimit (0.0f, 1.0f, n) * 127.0f));
}

int SgmProcessor::layerVelLow (float n) noexcept
{
    return juce::jlimit (1, 127, 1 + (int) std::lround (juce::jlimit (0.0f, 1.0f, n) * 126.0f));
}

int SgmProcessor::layerVelHigh (float n) noexcept
{
    return juce::jlimit (1, 127, 1 + (int) std::lround (juce::jlimit (0.0f, 1.0f, n) * 126.0f));
}

float SgmProcessor::layerVolumeNorm (float db) noexcept
{
    return juce::jlimit (0.0f, 1.0f, (db + 60.0f) / 72.0f);
}

float SgmProcessor::layerVolumeDb (float n) noexcept
{
    return -60.0f + juce::jlimit (0.0f, 1.0f, n) * 72.0f;
}

float SgmProcessor::layerPan (float n) noexcept
{
    return juce::jlimit (-1.0f, 1.0f, juce::jlimit (0.0f, 1.0f, n) * 2.0f - 1.0f);
}

float SgmProcessor::layerPanNorm (float pan) noexcept
{
    return juce::jlimit (0.0f, 1.0f, (pan + 1.0f) * 0.5f);
}

int SgmProcessor::layerTranspose (float n) noexcept
{
    return juce::jlimit (-24, 24, (int) std::lround (juce::jlimit (0.0f, 1.0f, n) * 48.0f - 24.0f));
}

float SgmProcessor::layerTransposeNorm (int st) noexcept
{
    return juce::jlimit (0.0f, 1.0f, (float) (juce::jlimit (-24, 24, st) + 24) / 48.0f);
}

// ---------------------------------------------------------------------------
// Ciclo de vida
// ---------------------------------------------------------------------------
SgmProcessor::SgmProcessor()
    : juce::AudioProcessor (BusesProperties().withOutput (juce::String::fromUTF8 ("Saída"), juce::AudioChannelSet::stereo(), true)),
      apvts (*this, nullptr, "SGM", createLayout())
{
    for (int p = 0; p < kPartCount; ++p)
    {
        auto& part = parts[(size_t) p];
        part.sampler = std::make_unique<SamplerProcessor>();
        part.sampler->setModWheelVibratoCents (0.0f);
        const auto& samplerParams = part.sampler->getParameters();
        for (int i = 0; i < SamplerProcessor::paramCount && i < (int) samplerParams.size(); ++i)
            part.samplerParams[(size_t) i] = samplerParams[(size_t) i];
        for (int i = 0; i < (int) sampler::sgmParamCount; ++i)
            part.soundParams[(size_t) i] = apvts.getRawParameterValue (partSoundName (p, i));
        for (int i = 0; i < kLayerCount; ++i)
            part.layerParams[(size_t) i] = apvts.getRawParameterValue (
                partLayerName (p, (LayerParam) i));
        for (int i = 0; i < kArpParamCount; ++i)
            part.arpParams[(size_t) i] = apvts.getRawParameterValue (partArpName (p, (ArpParam) i));
        part.program.store (p == 0 ? 0 : -1);
        part.family.store ((int) sampler::kSgmPrograms[0].family);
    }
    for (int i = 0; i < (int) GlobalParam::globalCount; ++i)
        globals[(size_t) i] = apvts.getRawParameterValue (globalName (i));

    for (int p = 0; p < kPartCount; ++p)
    {
        apvts.addParameterListener (partLayerName (p, LayerParam::program), this);
        apvts.addParameterListener (partLayerName (p, LayerParam::enabled), this);
    }
    partBuffer.setSize (2, 512, false, true, false);
}

SgmProcessor::~SgmProcessor()
{
    for (int p = 0; p < kPartCount; ++p)
    {
        apvts.removeParameterListener (partLayerName (p, LayerParam::program), this);
        apvts.removeParameterListener (partLayerName (p, LayerParam::enabled), this);
        releasePartWhirl (parts[(size_t) p]);
    }
}

void SgmProcessor::releasePartWhirl (Part& part)
{
    if (part.whirl != nullptr)
    {
        freeWhirl (part.whirl);
        part.whirl = nullptr;
    }
    if (part.whirlMidiCfg != nullptr)
    {
        freeMidiCfg (part.whirlMidiCfg);
        part.whirlMidiCfg = nullptr;
    }
    if (part.whirlRunningConfig != nullptr)
    {
        freeRunningConfig (part.whirlRunningConfig);
        part.whirlRunningConfig = nullptr;
    }
    part.whirlSpeedMode = -1;
}

void SgmProcessor::preparePart (Part& part, double rate, int block)
{
    if (part.sampler != nullptr)
        part.sampler->prepareToPlay (rate, juce::jmax (1, block));
    part.midi.ensureSize (4096);
    const juce::dsp::ProcessSpec spec { rate, (juce::uint32) juce::jmax (1, block), 2 };
    part.chorus.prepare (spec);
    part.chorus.reset();
    part.reverb.prepare (spec);
    part.reverb.reset();
    part.delayLine.setMaximumDelayInSamples ((int) (rate * 1.5) + 4);
    part.delayLine.prepare (spec);
    part.delayLine.reset();
    part.filterL.reset();
    part.filterR.reset();
    for (auto& band : part.eqLeft) band.reset();
    for (auto& band : part.eqRight) band.reset();
    part.tremoloPhase = 0.0;
    part.compressorEnv = 0.0f;
    part.compressorGainDb = 0.0f;
    part.wasActive = false;

    releasePartWhirl (part);
    part.whirlRunningConfig = allocRunningConfig();
    if (part.whirlRunningConfig != nullptr)
    {
        part.whirlMidiCfg = allocMidiCfg (part.whirlRunningConfig);
        if (part.whirlMidiCfg != nullptr)
        {
            initControllerTable (part.whirlMidiCfg);
            midiPrimeControllerMapping (part.whirlMidiCfg);
        }
    }
    part.whirl = allocWhirl();
    if (part.whirl != nullptr && part.whirlMidiCfg != nullptr)
        initWhirl (part.whirl, part.whirlMidiCfg, rate);
    else
        releasePartWhirl (part);
    part.whirlSpeedMode = -1;
}

void SgmProcessor::prepareToPlay (double sampleRate, int samplesPerBlock)
{
    currentSampleRate = sampleRate > 0.0 ? sampleRate : 44100.0;
    partBuffer.setSize (2, juce::jmax (samplesPerBlock, 512), false, true, false);

    for (auto& part : parts)
        preparePart (part, currentSampleRate, samplesPerBlock);

    const juce::dsp::ProcessSpec spec { currentSampleRate, (juce::uint32) juce::jmax (1, samplesPerBlock), 2 };
    masterDelayLine.setMaximumDelayInSamples ((int) (currentSampleRate * 1.5) + 4);
    masterDelayLine.prepare (spec);
    masterDelayLine.reset();
    masterReverbDsp.prepare (spec);
    masterReverbDsp.reset();
    modWheel = 0.0f;
    modWheelSmoothed = 0.0f;
    arpInput.ensureSize (4096);
    for (auto& part : parts)
    {
        part.midi.ensureSize (4096);
        resetArp (part.arp);
    }

    for (int p = 0; p < kPartCount; ++p)
        syncPartSamplerParameters (p);
}

bool SgmProcessor::isBusesLayoutSupported (const BusesLayout& layouts) const
{
    return layouts.getMainOutputChannelSet() == juce::AudioChannelSet::stereo()
        && layouts.getMainInputChannelSet() == juce::AudioChannelSet::disabled();
}

// ---------------------------------------------------------------------------
// Acesso a parâmetros
// ---------------------------------------------------------------------------
float SgmProcessor::partSoundValue (int part, int param) const noexcept
{
    if (part < 0 || part >= kPartCount || param < 0 || param >= (int) sampler::sgmParamCount)
        return 0.0f;
    const auto* value = parts[(size_t) part].soundParams[(size_t) param];
    return value != nullptr ? value->load() : sampler::kSgmNeutralDefaults[param];
}

float SgmProcessor::partLayerValue (int part, LayerParam param) const noexcept
{
    if (part < 0 || part >= kPartCount || (int) param < 0 || (int) param >= kLayerCount)
        return 0.0f;
    const auto* value = parts[(size_t) part].layerParams[(size_t) param];
    return value != nullptr ? value->load() : 0.0f;
}

float SgmProcessor::globalValue (int param) const noexcept
{
    if (param < 0 || param >= (int) GlobalParam::globalCount)
        return 0.0f;
    const auto* value = globals[(size_t) param];
    return value != nullptr ? value->load() : 0.0f;
}

void SgmProcessor::setParamNormalized (const juce::String& name, float value)
{
    if (auto* parameter = apvts.getParameter (name))
        parameter->setValueNotifyingHost (juce::jlimit (0.0f, 1.0f, value));
}

bool SgmProcessor::isPartEnabled (int part) const noexcept
{
    return partLayerValue (part, LayerParam::enabled) >= 0.5f;
}

static_assert (sizeof (sampler::kSgmProgramDefaults) / sizeof (sampler::kSgmProgramDefaults[0]) == (size_t) sampler::kSgmProgramCount,
               "kSgmProgramDefaults precisa de uma linha por programa");

void SgmProcessor::applyPartProgramDefaults (int part, int programIndex)
{
    // Padrões do programa = neutro + família + receita GM (SgmPrograms.h).
    const int index = juce::jlimit (0, sampler::kSgmProgramCount - 1, programIndex);
    for (int i = 0; i < (int) sampler::sgmParamCount; ++i)
        setParamNormalized (partSoundName (part, i), sampler::kSgmProgramDefaults[index][i]);
}

void SgmProcessor::parameterChanged (const juce::String& parameterID, float newValue)
{
    if (loadingPreset)
        return;

    for (int p = 0; p < kPartCount; ++p)
    {
        if (parameterID == partLayerName (p, LayerParam::program))
        {
            const int index = programFromNormalized (newValue);
            if (parts[(size_t) p].program.load() != index)
                setPartProgram (p, index, true, isPartEnabled (p));
            return;
        }
        if (parameterID == partLayerName (p, LayerParam::enabled))
        {
            if (newValue >= 0.5f)
            {
                const int index = parts[(size_t) p].program.load() >= 0
                    ? parts[(size_t) p].program.load()
                    : programFromNormalized (partLayerValue (p, LayerParam::program));
                setPartProgram (p, index, false, true);
            }
            return;
        }
    }
}

// ---------------------------------------------------------------------------
// Programas, performances e biblioteca
// ---------------------------------------------------------------------------
int SgmProcessor::getNumPrograms()
{
    return sampler::kSgmProgramCount + sampler::kSgmPerformanceCount;
}

int SgmProcessor::getCurrentProgram() { return currentProgram; }
void SgmProcessor::changeProgramName (int, const juce::String&) {}

const juce::String SgmProcessor::getProgramName (int index)
{
    if (index >= 0 && index < sampler::kSgmProgramCount)
        return juce::String::fromUTF8 (sampler::kSgmPrograms[index].name);
    const int performance = index - sampler::kSgmProgramCount;
    if (performance >= 0 && performance < sampler::kSgmPerformanceCount)
        return juce::String::fromUTF8 (sampler::kSgmPerformances[performance].name);
    return {};
}

bool SgmProcessor::loadPartProgram (int part, int programIndex, juce::String& error)
{
    if (part < 0 || part >= kPartCount || parts[(size_t) part].sampler == nullptr)
    {
        error = "Parte invalida.";
        return false;
    }
    programIndex = juce::jlimit (0, sampler::kSgmProgramCount - 1, programIndex);
    if (sgmPath.isEmpty())
    {
        error = "Caminho da biblioteca SGM (SGM-V2.01) nao configurado.";
        loadError = error;
        loaded.store (false);
        return false;
    }
    const juce::File file (sgmPath);
    if (! file.existsAsFile())
    {
        error = juce::String ("Biblioteca SGM (SGM-V2.01) nao encontrada: ") + sgmPath;
        loadError = error;
        loaded.store (false);
        return false;
    }

    const auto& info = sampler::kSgmPrograms[programIndex];
    juce::String samplerError;
    if (! parts[(size_t) part].sampler->loadFile (file, info.bank, info.program, samplerError))
    {
        error = samplerError.isNotEmpty()
            ? samplerError
            : juce::String ("Nao foi possivel carregar o programa SGM.");
        loadError = error;
        loaded.store (false);
        return false;
    }

    parts[(size_t) part].loadedProgram.store (programIndex);
    loadError.clear();
    loaded.store (true);
    return true;
}

bool SgmProcessor::setPartProgram (int part, int programIndex, bool applyDefaults, bool loadIfEnabled)
{
    if (part < 0 || part >= kPartCount)
        return false;
    programIndex = juce::jlimit (0, sampler::kSgmProgramCount - 1, programIndex);
    parts[(size_t) part].program.store (programIndex);
    const auto family = sampler::kSgmPrograms[programIndex].family;
    parts[(size_t) part].family.store ((int) family);
    if (applyDefaults)
        applyPartProgramDefaults (part, programIndex);
    if (loadIfEnabled && isPartEnabled (part) && sgmPath.isNotEmpty())
    {
        juce::String error;
        loadPartProgram (part, programIndex, error);
    }
    return true;
}

void SgmProcessor::ensurePartLoaded (int part)
{
    if (part < 0 || part >= kPartCount)
        return;
    auto& p = parts[(size_t) part];
    const int index = p.program.load() >= 0
        ? p.program.load()
        : programFromNormalized (partLayerValue (part, LayerParam::program));
    if (index >= 0 && p.loadedProgram.load() != index && sgmPath.isNotEmpty())
    {
        juce::String error;
        loadPartProgram (part, index, error);
    }
}

bool SgmProcessor::loadSgmFile (const juce::File& file, juce::String& error)
{
    sgmPath = file.getFullPathName();
    loadError.clear();
    loaded.store (false);
    for (auto& part : parts)
        part.loadedProgram.store (-1);

    if (! file.existsAsFile())
    {
        error = juce::String ("Biblioteca SGM (SGM-V2.01) nao encontrada: ") + sgmPath;
        loadError = error;
        return false;
    }

    bool anyLoaded = false;
    for (int p = 0; p < kPartCount; ++p)
    {
        const int index = parts[(size_t) p].program.load();
        if (index >= 0 && isPartEnabled (p))
        {
            juce::String partError;
            if (loadPartProgram (p, index, partError))
                anyLoaded = true;
            else if (loadError.isEmpty())
                loadError = partError;
        }
    }
    if (! anyLoaded)
    {
        error = loadError.isNotEmpty()
            ? loadError
            : juce::String ("Nenhuma parte ativa do SGM foi carregada.");
        return false;
    }
    loadError.clear();
    loaded.store (true);
    error.clear();
    return true;
}

void SgmProcessor::setCurrentProgram (int index)
{
    if (index < sampler::kSgmProgramCount)
    {
        index = juce::jlimit (0, sampler::kSgmProgramCount - 1, index);
        currentProgram = index;
        loadingPreset = true;
        setParamNormalized (globalName (GlobalParam::mode), 0.0f);
        setParamNormalized (partLayerName (0, LayerParam::enabled), 1.0f);
        setParamNormalized (partLayerName (0, LayerParam::program), normalizedFromProgram (index));
        // Programa toca com os próprios efeitos: os gerais e o arpejador que
        // vieram de uma performance não ficam ligados por baixo.
        setParamNormalized (globalName (GlobalParam::masterReverb), 0.0f);
        setParamNormalized (globalName (GlobalParam::masterDelay), 0.0f);
        for (int p = 0; p < kPartCount; ++p)
        {
            setParamNormalized (partArpName (p, ArpParam::mode), 0.0f);
            setParamNormalized (partArpName (p, ArpParam::hold), 0.0f);
        }
        loadingPreset = false;
        setPartProgram (0, index, true, true);
        return;
    }

    const int performance = index - sampler::kSgmProgramCount;
    loadPerformance (performance);
}

void SgmProcessor::loadPerformance (int performanceIndex)
{
    const int idx = juce::jlimit (0, sampler::kSgmPerformanceCount - 1, performanceIndex);
    const auto& performance = sampler::kSgmPerformances[idx];

    loadingPreset = true;
    setParamNormalized (globalName (GlobalParam::mode), 1.0f);
    setParamNormalized (globalName (GlobalParam::masterVolume), kDefaultVolumeNorm);
    setParamNormalized (globalName (GlobalParam::masterPan), kDefaultPanNorm);
    setParamNormalized (globalName (GlobalParam::masterWidth), kDefaultWidthNorm);
    setParamNormalized (globalName (GlobalParam::masterTranspose), kDefaultTransposeNorm);
    setParamNormalized (globalName (GlobalParam::masterFine), kDefaultFineNorm);
    // Efeitos gerais da performance (receita por categoria/combinação).
    setParamNormalized (globalName (GlobalParam::masterReverb), performance.reverb);
    setParamNormalized (globalName (GlobalParam::masterReverbType),
                        (float) juce::jlimit (0, 2, performance.reverbType) / 2.0f);
    setParamNormalized (globalName (GlobalParam::masterDelay), performance.delay);
    setParamNormalized (globalName (GlobalParam::masterDelayTime),
                        juce::jlimit (0.0f, 1.0f, (performance.delayMs - 60.0f) / 740.0f));
    setParamNormalized (globalName (GlobalParam::masterDelayFeedback), performance.delayFeedback);

    for (int p = 0; p < kPartCount; ++p)
    {
        if (p < performance.partCount)
        {
            const auto& src = performance.parts[p];
            setParamNormalized (partLayerName (p, LayerParam::program), normalizedFromProgram (src.program));
            setParamNormalized (partLayerName (p, LayerParam::enabled), 1.0f);
            setParamNormalized (partLayerName (p, LayerParam::solo), 0.0f);
            setParamNormalized (partLayerName (p, LayerParam::volume), layerVolumeNorm (src.volumeDb));
            setParamNormalized (partLayerName (p, LayerParam::pan), layerPanNorm (src.pan));
            setParamNormalized (partLayerName (p, LayerParam::transpose), layerTransposeNorm (src.transpose));
            setParamNormalized (partLayerName (p, LayerParam::keyLow), (float) src.keyLow / 127.0f);
            setParamNormalized (partLayerName (p, LayerParam::keyHigh), (float) src.keyHigh / 127.0f);
            setParamNormalized (partLayerName (p, LayerParam::velLow), (float) (src.velLow - 1) / 126.0f);
            setParamNormalized (partLayerName (p, LayerParam::velHigh), (float) (src.velHigh - 1) / 126.0f);
            parts[(size_t) p].program.store (src.program);
            const auto family = sampler::kSgmPrograms[src.program].family;
            parts[(size_t) p].family.store ((int) family);
            applyPartProgramDefaults (p, src.program);

            // Mixagem da parte dentro da performance: o espaço comum vem do
            // reverb/delay gerais; EQ e compressão abrem lugar para cada parte.
            const auto scaleSound = [this, p] (int param, float scale)
            {
                setParamNormalized (partSoundName (p, param), partSoundValue (p, param) * scale);
            };
            const auto offsetSound = [this, p] (int param, float offset)
            {
                setParamNormalized (partSoundName (p, param), partSoundValue (p, param) + offset);
            };
            scaleSound (sampler::sgmReverb, src.reverbScale);
            scaleSound (sampler::sgmDelay, src.delayScale);
            offsetSound (sampler::sgmEqLow, src.eqLowDb / 24.0f);
            offsetSound (sampler::sgmEqHigh, src.eqHighDb / 24.0f);
            offsetSound (sampler::sgmCompressor, src.compressorAdd);
            if (src.arpMode != 0)
            {
                // Com arp/gate cada passo precisa soltar: release curto e
                // ataque rápido, senão as notas repetidas se emendam.
                setParamNormalized (partSoundName (p, sampler::sgmRelease),
                                    juce::jmin (partSoundValue (p, sampler::sgmRelease), 0.06f));
                setParamNormalized (partSoundName (p, sampler::sgmAttack),
                                    juce::jmin (partSoundValue (p, sampler::sgmAttack), 0.02f));
            }

            setParamNormalized (partArpName (p, ArpParam::mode),
                                (float) juce::jlimit (0, kArpModeCount - 1, src.arpMode) / (float) (kArpModeCount - 1));
            setParamNormalized (partArpName (p, ArpParam::rate),
                                (float) juce::jlimit (0, kArpRateCount - 1, src.arpRate) / (float) (kArpRateCount - 1));
            setParamNormalized (partArpName (p, ArpParam::octaves),
                                (float) juce::jlimit (0, 3, src.arpOctaves - 1) / 3.0f);
            setParamNormalized (partArpName (p, ArpParam::gate), kDefaultArpGateNorm);
            setParamNormalized (partArpName (p, ArpParam::hold), 0.0f);
        }
        else
        {
            setParamNormalized (partLayerName (p, LayerParam::program), 0.0f);
            setParamNormalized (partLayerName (p, LayerParam::enabled), 0.0f);
            setParamNormalized (partLayerName (p, LayerParam::solo), 0.0f);
            setParamNormalized (partLayerName (p, LayerParam::volume), kDefaultVolumeNorm);
            setParamNormalized (partLayerName (p, LayerParam::pan), kDefaultPanNorm);
            setParamNormalized (partLayerName (p, LayerParam::transpose), kDefaultTransposeNorm);
            setParamNormalized (partLayerName (p, LayerParam::keyLow), 0.0f);
            setParamNormalized (partLayerName (p, LayerParam::keyHigh), 1.0f);
            setParamNormalized (partLayerName (p, LayerParam::velLow), 0.0f);
            setParamNormalized (partLayerName (p, LayerParam::velHigh), 1.0f);
            parts[(size_t) p].program.store (0);
            const auto family = sampler::kSgmPrograms[0].family;
            parts[(size_t) p].family.store ((int) family);
            applyPartProgramDefaults (p, 0);
            setParamNormalized (partArpName (p, ArpParam::mode), 0.0f);
            setParamNormalized (partArpName (p, ArpParam::rate), kDefaultArpRateNorm);
            setParamNormalized (partArpName (p, ArpParam::octaves), 0.0f);
            setParamNormalized (partArpName (p, ArpParam::gate), kDefaultArpGateNorm);
            setParamNormalized (partArpName (p, ArpParam::hold), 0.0f);
            parts[(size_t) p].loadedProgram.store (-1);
        }
    }
    loadingPreset = false;
    currentProgram = sampler::kSgmProgramCount + idx;

    for (int p = 0; p < performance.partCount; ++p)
    {
        juce::String error;
        if (! loadPartProgram (p, parts[(size_t) p].program.load(), error))
        {
            if (loadError.isEmpty())
                loadError = error;
        }
    }
}

void SgmProcessor::syncPartSamplerParameters (int part)
{
    auto& P = parts[(size_t) part];
    if (P.sampler == nullptr)
        return;

    const auto setSampler = [&P] (int index, float normalized)
    {
        if (index < 0 || index >= SamplerProcessor::paramCount)
            return;
        if (auto* parameter = P.samplerParams[(size_t) index])
            parameter->setValue (juce::jlimit (0.0f, 1.0f, normalized));
    };

    const float attack = partSoundValue (part, sampler::sgmAttack);
    setSampler (SamplerProcessor::attack, attack * attack);
    const float release = partSoundValue (part, sampler::sgmRelease);
    setSampler (SamplerProcessor::release, release * release * 0.8f);
    setSampler (SamplerProcessor::decay, 0.0f);
    setSampler (SamplerProcessor::sustain, 1.0f);
    setSampler (SamplerProcessor::cutoff, 1.0f);
    setSampler (SamplerProcessor::resonance, 0.0f);
    setSampler (SamplerProcessor::velocity, partSoundValue (part, sampler::sgmVelocity));

    const int masterTr = layerTranspose (globalValue (GlobalParam::masterTranspose));
    const int partTr = layerTranspose (partLayerValue (part, LayerParam::transpose));
    const int transpose = juce::jlimit (-24, 24, masterTr + partTr);
    setSampler (SamplerProcessor::transpose, (float) (transpose + 24) / 48.0f);

    const float masterFine = globalValue (GlobalParam::masterFine) * 200.0f - 100.0f;
    const float partFine = partSoundValue (part, sampler::sgmFine) * 200.0f - 100.0f;
    const float fine = juce::jlimit (-100.0f, 100.0f, masterFine + partFine);
    setSampler (SamplerProcessor::fineTune, (fine + 100.0f) / 200.0f);
    // Polifonia: 64 vozes no total, divididas conforme a demanda entre as partes
    // (como uma workstation). Cada parte pode usar o que as outras não estão usando,
    // com um mínimo garantido; acima do limite, a parte rouba das próprias vozes
    // (primeiro as soltas, depois as do pedal, por último as teclas seguradas).
    {
        int others = 0;
        for (int q = 0; q < kPartCount; ++q)
            if (q != part && parts[(size_t) q].sampler != nullptr)
                others += parts[(size_t) q].sampler->getActiveVoices();
        P.sampler->setPolyphonyLimit (juce::jmax (kMinPartVoices, kMaxTotalVoices - others));
    }
    setSampler (SamplerProcessor::outputGain, 24.0f / 36.0f); // 0 dB

    P.sampler->setPitchBendRangeSemitones (partSoundValue (part, sampler::sgmBendRange) * 12.0f);

    const int family = P.family.load();
    float vibrato = partSoundValue (part, sampler::sgmVibrato);
    // Cordas/metais/sopros acústicos: CC1 = vibrato. Os sintéticos (cutoff abaixo
    // do máximo) usam o CC1 para abrir o filtro.
    const bool hasFilter = partSoundValue (part, sampler::sgmCutoff) < kFilterModThreshold;
    if (! hasFilter
        && (family == (int) sampler::SgmFamily::strings
            || family == (int) sampler::SgmFamily::brass
            || family == (int) sampler::SgmFamily::winds))
    {
        vibrato += modWheel * 0.45f;
    }
    P.sampler->setBaseVibrato (juce::jlimit (0.0f, 1.5f, vibrato) * 35.0f, 5.2f);
}

void SgmProcessor::enforceVoiceCeiling() noexcept
{
    int counts[kPartCount] {};
    int total = 0;
    for (int q = 0; q < kPartCount; ++q)
    {
        if (parts[(size_t) q].sampler != nullptr)
            counts[q] = parts[(size_t) q].sampler->getActiveVoices();
        total += counts[q];
    }
    int excess = total - kMaxTotalVoices;
    while (excess > 0)
    {
        int largest = -1;
        for (int q = 0; q < kPartCount; ++q)
            if (counts[q] > kMinPartVoices && (largest < 0 || counts[q] > counts[largest]))
                largest = q;
        if (largest < 0)
            break;
        const int take = juce::jmin (excess, counts[largest] - kMinPartVoices);
        const int shed = parts[(size_t) largest].sampler->shedVoices (take);
        if (shed <= 0)
            break;
        counts[largest] -= shed;
        excess -= shed;
    }
}

int SgmProcessor::getActiveVoices() const noexcept
{
    int total = 0;
    for (const auto& part : parts)
        if (part.sampler != nullptr)
            total += part.sampler->getActiveVoices();
    return total;
}

juce::var SgmProcessor::describeSgm() const
{
    auto result = juce::var (new juce::DynamicObject());
    auto* object = result.getDynamicObject();
    object->setProperty ("loaded", loaded.load());
    object->setProperty ("path", sgmPath);
    object->setProperty ("error", loadError);
    object->setProperty ("program", currentProgram);
    object->setProperty ("performanceCount", sampler::kSgmPerformanceCount);
    return result;
}

// ---------------------------------------------------------------------------
// Estado
// ---------------------------------------------------------------------------
void SgmProcessor::getStateInformation (juce::MemoryBlock& destData)
{
    auto state = apvts.copyState();
    state.setProperty ("sgmPath", sgmPath, nullptr);
    state.setProperty ("sgmProgram", currentProgram, nullptr);
    if (auto xml = state.createXml())
        copyXmlToBinary (*xml, destData);
}

void SgmProcessor::setStateInformation (const void* data, int sizeInBytes)
{
    if (data == nullptr || sizeInBytes <= 0)
        return;
    auto xml = getXmlFromBinary (data, sizeInBytes);
    if (xml == nullptr)
        return;
    auto state = juce::ValueTree::fromXml (*xml);
    if (! state.isValid())
        return;

    const int program = juce::jlimit (0, getNumPrograms() - 1,
                                     readIntProperty (state, "sgmProgram", currentProgram));
    const auto savedPath = state.getProperty ("sgmPath").toString();

    loadingPreset = true;
    apvts.replaceState (state);
    loadingPreset = false;
    currentProgram = program;

    if (savedPath.isNotEmpty() && (sgmPath.isEmpty() || juce::File (savedPath).existsAsFile()))
        sgmPath = savedPath;

    loadError.clear();
    loaded.store (false);
    for (int p = 0; p < kPartCount; ++p)
    {
        auto& P = parts[(size_t) p];
        const int index = programFromNormalized (partLayerValue (p, LayerParam::program));
        P.program.store (index);
        P.loadedProgram.store (-1);
        P.family.store ((int) sampler::kSgmPrograms[index].family);
        if (isPartEnabled (p) && sgmPath.isNotEmpty())
        {
            juce::String error;
            loadPartProgram (p, index, error);
        }
    }
}

// ---------------------------------------------------------------------------
// Filtro (SVF) e efeitos por parte
// ---------------------------------------------------------------------------
void SgmProcessor::Svf::set (float cutoffHz, float q, double sampleRate)
{
    const float sr = (float) juce::jmax (1.0, sampleRate);
    const float frequency = juce::jlimit (20.0f, sr * 0.45f, cutoffHz);
    const float g = std::tan (juce::MathConstants<float>::pi * frequency / sr);
    const float k = 1.0f / juce::jmax (0.2f, q);
    a1 = 1.0f / (1.0f + g * (g + k));
    a2 = g * a1;
    a3 = g * a2;
}

float SgmProcessor::Svf::process (float input) noexcept
{
    const float v3 = input - ic2;
    const float v1 = a1 * ic1 + a2 * v3;
    const float v2 = ic2 + a2 * ic1 + a3 * v3;
    ic1 = 2.0f * v1 - ic1;
    ic2 = 2.0f * v2 - ic2;
    return v2;
}

void SgmProcessor::Biquad::setLowShelf (float freqHz, float gainDb, double sampleRate)
{
    const double sr = juce::jmax (1.0, sampleRate);
    const double A = std::pow (10.0, (double) gainDb / 40.0);
    const double w0 = juce::MathConstants<double>::twoPi * juce::jlimit (10.0, sr * 0.45, (double) freqHz) / sr;
    const double cosw = std::cos (w0);
    const double sinw = std::sin (w0);
    const double alpha = sinw * 0.5 * std::sqrt ((A + 1.0 / A) * (1.0 / 1.0 - 1.0) + 2.0);
    const double sqrtA = std::sqrt (A);
    const double a0 = (A + 1.0) + (A - 1.0) * cosw + 2.0 * sqrtA * alpha;
    b0 = (float) ((A * ((A + 1.0) - (A - 1.0) * cosw + 2.0 * sqrtA * alpha)) / a0);
    b1 = (float) ((2.0 * A * ((A - 1.0) - (A + 1.0) * cosw)) / a0);
    b2 = (float) ((A * ((A + 1.0) - (A - 1.0) * cosw - 2.0 * sqrtA * alpha)) / a0);
    a1 = (float) ((-2.0 * ((A - 1.0) + (A + 1.0) * cosw)) / a0);
    a2 = (float) (((A + 1.0) + (A - 1.0) * cosw - 2.0 * sqrtA * alpha) / a0);
}

void SgmProcessor::Biquad::setPeak (float freqHz, float gainDb, float q, double sampleRate)
{
    const double sr = juce::jmax (1.0, sampleRate);
    const double A = std::pow (10.0, (double) gainDb / 40.0);
    const double w0 = juce::MathConstants<double>::twoPi * juce::jlimit (10.0, sr * 0.45, (double) freqHz) / sr;
    const double cosw = std::cos (w0);
    const double alpha = std::sin (w0) / (2.0 * juce::jmax (0.1f, q));
    const double a0 = 1.0 + alpha / A;
    b0 = (float) ((1.0 + alpha * A) / a0);
    b1 = (float) ((-2.0 * cosw) / a0);
    b2 = (float) ((1.0 - alpha * A) / a0);
    a1 = (float) ((-2.0 * cosw) / a0);
    a2 = (float) ((1.0 - alpha / A) / a0);
}

void SgmProcessor::Biquad::setHighShelf (float freqHz, float gainDb, double sampleRate)
{
    const double sr = juce::jmax (1.0, sampleRate);
    const double A = std::pow (10.0, (double) gainDb / 40.0);
    const double w0 = juce::MathConstants<double>::twoPi * juce::jlimit (10.0, sr * 0.45, (double) freqHz) / sr;
    const double cosw = std::cos (w0);
    const double sinw = std::sin (w0);
    const double alpha = sinw * 0.5 * std::sqrt ((A + 1.0 / A) * (1.0 / 1.0 - 1.0) + 2.0);
    const double sqrtA = std::sqrt (A);
    const double a0 = (A + 1.0) - (A - 1.0) * cosw + 2.0 * sqrtA * alpha;
    b0 = (float) ((A * ((A + 1.0) + (A - 1.0) * cosw + 2.0 * sqrtA * alpha)) / a0);
    b1 = (float) ((-2.0 * A * ((A - 1.0) + (A + 1.0) * cosw)) / a0);
    b2 = (float) ((A * ((A + 1.0) + (A - 1.0) * cosw - 2.0 * sqrtA * alpha)) / a0);
    a1 = (float) ((2.0 * ((A - 1.0) - (A + 1.0) * cosw)) / a0);
    a2 = (float) (((A + 1.0) - (A - 1.0) * cosw - 2.0 * sqrtA * alpha) / a0);
}

float SgmProcessor::Biquad::process (float input) noexcept
{
    const float output = b0 * input + z1;
    z1 = b1 * input - a1 * output + z2;
    z2 = b2 * input - a2 * output;
    return output;
}

void SgmProcessor::processPartWhirl (int part, juce::AudioBuffer<float>& audio, int numSamples)
{
    auto& P = parts[(size_t) part];
    if (P.whirl == nullptr || numSamples <= 0 || audio.getNumChannels() < 2)
        return;

    const int family = P.family.load();
    const bool organ = family == (int) sampler::SgmFamily::organ;
    const int knob = juce::jlimit (0, 2, juce::roundToInt (partSoundValue (part, sampler::sgmLeslie) * 2.0f));

    // No órgão o CC1 ativa o Leslie (se estiver Parado) e acelera até Rápido.
    int modMode = 0;
    if (organ)
    {
        if (modWheel > 0.7f)
            modMode = 2;
        else if (modWheel > 0.05f)
            modMode = 1;
    }
    const int effective = organ ? juce::jmax (knob, modMode) : knob;
    if (! organ && effective == 0)
        return;

    if (effective != P.whirlSpeedMode)
    {
        const int selector = effective == 0 ? WHIRL_STOP
                           : effective == 1 ? WHIRL_SLOW
                                            : WHIRL_FAST;
        setRevSelect (P.whirl, selector);
        P.whirlSpeedMode = effective;
    }

    auto* left = audio.getWritePointer (0);
    auto* right = audio.getWritePointer (1);
    for (int position = 0; position < numSamples;)
    {
        const int count = juce::jmin (Part::kWhirlChunk, numSamples - position);
        for (int i = 0; i < count; ++i)
            P.whirlIn[(size_t) i] = 0.5f * (left[position + i] + right[position + i]);
        whirlProc3 (P.whirl, P.whirlIn.data(), P.whirlOutL.data(), P.whirlOutR.data(),
                    P.whirlTmpL.data(), P.whirlTmpR.data(), (size_t) count);
        for (int i = 0; i < count; ++i)
        {
            left[position + i] = P.whirlOutL[(size_t) i];
            right[position + i] = P.whirlOutR[(size_t) i];
        }
        position += count;
    }
}

void SgmProcessor::processPartEffects (int part, juce::AudioBuffer<float>& audio, int numSamples)
{
    auto& P = parts[(size_t) part];
    const int numChannels = audio.getNumChannels();
    if (numChannels <= 0 || numSamples <= 0)
        return;
    auto* left = audio.getWritePointer (0);
    auto* right = numChannels > 1 ? audio.getWritePointer (1) : nullptr;
    const int family = P.family.load();
    const float sr = (float) currentSampleRate;

    // 0) EQ onboard de 3 bandas: grave 120 Hz (shelf), médio 1 kHz (peak),
    //    agudo 8 kHz (shelf). Os acústicos já vêm com a curva na receita.
    {
        const float lowDb = partSoundValue (part, sampler::sgmEqLow) * 24.0f - 12.0f;
        const float midDb = partSoundValue (part, sampler::sgmEqMid) * 24.0f - 12.0f;
        const float highDb = partSoundValue (part, sampler::sgmEqHigh) * 24.0f - 12.0f;
        if (std::abs (lowDb) > 0.01f || std::abs (midDb) > 0.01f || std::abs (highDb) > 0.01f)
        {
            P.eqLeft[0].setLowShelf (120.0f, lowDb, currentSampleRate);
            P.eqRight[0].setLowShelf (120.0f, lowDb, currentSampleRate);
            P.eqLeft[1].setPeak (1000.0f, midDb, 0.9f, currentSampleRate);
            P.eqRight[1].setPeak (1000.0f, midDb, 0.9f, currentSampleRate);
            P.eqLeft[2].setHighShelf (8000.0f, highDb, currentSampleRate);
            P.eqRight[2].setHighShelf (8000.0f, highDb, currentSampleRate);
            for (int i = 0; i < numSamples; ++i)
            {
                float l = left[i];
                float r = right != nullptr ? right[i] : l;
                for (int band = 0; band < 3; ++band)
                {
                    l = P.eqLeft[(size_t) band].process (l);
                    r = P.eqRight[(size_t) band].process (r);
                }
                left[i] = l;
                if (right != nullptr)
                    right[i] = r;
            }
        }
    }

    // 1) Filtro (Cutoff/Resonance). Em todo programa com filtro (cutoff abaixo do
    //    máximo: synths, pads, synth bass/brass/strings) o CC1 abre o cutoff do
    //    ponto de repouso até o fim; a roda é suavizada para não dar degraus.
    const float cutoffNorm = partSoundValue (part, sampler::sgmCutoff);
    const bool hasFilter = cutoffNorm < kFilterModThreshold && family != (int) sampler::SgmFamily::drums;
    {
        const float resonanceNorm = partSoundValue (part, sampler::sgmResonance);
        float effectiveCutoff = cutoffNorm;
        if (hasFilter && modWheelSmoothed > 0.001f)
            effectiveCutoff = juce::jlimit (0.0f, 1.0f,
                                            cutoffNorm + (1.0f - cutoffNorm) * modWheelSmoothed);
        const float cutoffHz = 100.0f * std::pow (200.0f, effectiveCutoff);
        const float q = 0.707f + juce::jlimit (0.0f, 1.0f, resonanceNorm) * 5.5f;
        P.filterL.set (cutoffHz, q, currentSampleRate);
        P.filterR.set (cutoffHz, q, currentSampleRate);
        for (int i = 0; i < numSamples; ++i)
        {
            left[i] = P.filterL.process (left[i]);
            if (right != nullptr)
                right[i] = P.filterR.process (right[i]);
        }
    }

    // 2) Drive. No baixo/guitarra o CC1 soma drive.
    {
        float drive = partSoundValue (part, sampler::sgmDrive);
        if (family == (int) sampler::SgmFamily::bass && ! hasFilter)
            drive = juce::jlimit (0.0f, 1.0f, drive + modWheel * 0.5f);
        if (drive > 0.001f)
        {
            const float preGain = 1.0f + drive * 6.0f;
            const float postGain = 1.0f / (1.0f + drive * 1.5f);
            for (int i = 0; i < numSamples; ++i)
            {
                left[i] = std::tanh (left[i] * preGain) * postGain;
                if (right != nullptr)
                    right[i] = std::tanh (right[i] * preGain) * postGain;
            }
        }
    }

    // 3) Compressor.
    {
        const float amount = partSoundValue (part, sampler::sgmCompressor);
        if (amount > 0.001f)
        {
            const float thresholdDb = -6.0f - amount * 24.0f;
            const float ratio = 1.0f + amount * 5.0f;
            const float attackCoef = std::exp (-1.0f / (0.010f * sr));
            const float releaseCoef = std::exp (-1.0f / (0.120f * sr));
            const float gainCoef = std::exp (-1.0f / (0.005f * sr));
            const float makeupDb = amount * 3.0f;
            for (int i = 0; i < numSamples; ++i)
            {
                const float l = left[i];
                const float r = right != nullptr ? right[i] : l;
                const float level = juce::jmax (std::abs (l), std::abs (r));
                const float coef = level > P.compressorEnv ? attackCoef : releaseCoef;
                P.compressorEnv = level + (P.compressorEnv - level) * coef;
                float targetGainDb = 0.0f;
                if (P.compressorEnv > 1.0e-5f)
                {
                    const float levelDb = 20.0f * std::log10 (P.compressorEnv);
                    if (levelDb > thresholdDb)
                        targetGainDb = (thresholdDb - levelDb) * (1.0f - 1.0f / ratio);
                }
                P.compressorGainDb = targetGainDb + (P.compressorGainDb - targetGainDb) * gainCoef;
                const float gain = std::pow (10.0f, (P.compressorGainDb + makeupDb) / 20.0f);
                left[i] = l * gain;
                if (right != nullptr)
                    right[i] = r * gain;
            }
        }
        else
        {
            P.compressorEnv = 0.0f;
            P.compressorGainDb = 0.0f;
        }
    }

    // 4) Tremolo (EP). O CC1 soma profundidade no EP.
    {
        float tremolo = partSoundValue (part, sampler::sgmTremolo);
        if (family == (int) sampler::SgmFamily::ep)
            tremolo = juce::jlimit (0.0f, 1.0f, tremolo + modWheel * 0.5f);
        if (tremolo > 0.001f)
        {
            const double increment = juce::MathConstants<double>::twoPi * 4.8 / currentSampleRate;
            for (int i = 0; i < numSamples; ++i)
            {
                const float lfo = 0.5f * (1.0f - (float) std::sin (P.tremoloPhase));
                const float gain = 1.0f - tremolo * lfo;
                left[i] *= gain;
                if (right != nullptr)
                    right[i] *= gain;
                P.tremoloPhase += increment;
                if (P.tremoloPhase >= juce::MathConstants<double>::twoPi)
                    P.tremoloPhase -= juce::MathConstants<double>::twoPi;
            }
        }
    }

    // 5) Chorus / Ensemble.
    {
        const float mix = partSoundValue (part, sampler::sgmChorus);
        if (mix > 0.001f && numChannels >= 2)
        {
            P.chorus.setRate (0.5f + mix * 0.8f);
            P.chorus.setDepth (0.25f + mix * 0.55f);
            P.chorus.setCentreDelay (7.0f);
            P.chorus.setFeedback (0.08f);
            P.chorus.setMix (juce::jlimit (0.0f, 1.0f, mix * 0.75f));
            juce::dsp::AudioBlock<float> block (audio);
            juce::dsp::ProcessContextReplacing<float> context (block);
            P.chorus.process (context);
        }
    }

    // 6) Delay estéreo.
    {
        const float delayNorm = partSoundValue (part, sampler::sgmDelay);
        if (delayNorm > 0.001f && numChannels >= 2)
        {
            const float delaySamples = (0.24f + 0.18f * delayNorm) * sr;
            P.delayLine.setDelay (delaySamples);
            const float feedback = 0.32f + 0.12f * delayNorm;
            const float wetMix = delayNorm * 0.55f;
            for (int i = 0; i < numSamples; ++i)
            {
                const float inL = left[i];
                const float inR = right[i];
                const float wetL = P.delayLine.popSample (0);
                const float wetR = P.delayLine.popSample (1);
                P.delayLine.pushSample (0, inL + wetL * feedback);
                P.delayLine.pushSample (1, inR + wetR * feedback);
                left[i] = inL + wetL * wetMix;
                right[i] = inR + wetR * wetMix;
            }
        }
    }

    // 7) Reverb Room / Plate / Hall.
    {
        const float reverbNorm = partSoundValue (part, sampler::sgmReverb);
        if (reverbNorm > 0.001f && numChannels >= 2)
        {
            const int type = juce::jlimit (0, 2, juce::roundToInt (partSoundValue (part, sampler::sgmReverbType) * 2.0f));
            juce::dsp::Reverb::Parameters parameters;
            if (type == 0)
            {
                parameters.roomSize = 0.35f;
                parameters.damping = 0.65f;
                parameters.width = 0.8f;
            }
            else if (type == 1)
            {
                parameters.roomSize = 0.64f;
                parameters.damping = 0.35f;
                parameters.width = 1.0f;
            }
            else
            {
                parameters.roomSize = 0.86f;
                parameters.damping = 0.22f;
                parameters.width = 1.0f;
            }
            parameters.wetLevel = reverbNorm * 0.30f;
            parameters.dryLevel = 0.5f;
            parameters.freezeMode = 0.0f;
            P.reverb.setParameters (parameters);
            P.reverb.setEnabled (true);
            juce::dsp::AudioBlock<float> block (audio);
            juce::dsp::ProcessContextReplacing<float> context (block);
            P.reverb.process (context);
        }
        else
        {
            P.reverb.setEnabled (false);
        }
    }

    // 8) Leslie real do setBfree (o mesmo do Preseter Organ).
    processPartWhirl (part, audio, numSamples);
}

void SgmProcessor::processMasterEffects (juce::AudioBuffer<float>& audio, int numSamples)
{
    const int channels = audio.getNumChannels();
    if (channels <= 0 || numSamples <= 0)
        return;
    auto* left = audio.getWritePointer (0);
    auto* right = channels > 1 ? audio.getWritePointer (1) : nullptr;
    const float sr = (float) currentSampleRate;

    // Largura estéreo (mid/side).
    const float width = juce::jlimit (0.0f, 2.0f, globalValue (GlobalParam::masterWidth) * 2.0f);
    if (right != nullptr && std::abs (width - 1.0f) > 0.001f)
    {
        for (int i = 0; i < numSamples; ++i)
        {
            const float mid = (left[i] + right[i]) * 0.5f;
            const float side = (left[i] - right[i]) * 0.5f * width;
            left[i] = mid + side;
            right[i] = mid - side;
        }
    }

    // Pan / balanço geral.
    const float pan = layerPan (globalValue (GlobalParam::masterPan));
    if (std::abs (pan) > 0.001f)
    {
        const float leftGain = pan > 0.0f ? 1.0f - pan : 1.0f;
        const float rightGain = pan < 0.0f ? 1.0f + pan : 1.0f;
        for (int i = 0; i < numSamples; ++i)
        {
            left[i] *= leftGain;
            if (right != nullptr)
                right[i] *= rightGain;
        }
    }

    // Delay da performance.
    const float delayNorm = globalValue (GlobalParam::masterDelay);
    if (delayNorm > 0.001f && right != nullptr)
    {
        const float timeSec = 0.06f + juce::jlimit (0.0f, 1.0f, globalValue (GlobalParam::masterDelayTime)) * 0.74f;
        masterDelayLine.setDelay (timeSec * sr);
        const float feedback = juce::jlimit (0.0f, 0.85f, globalValue (GlobalParam::masterDelayFeedback));
        const float wetMix = juce::jlimit (0.0f, 0.8f, delayNorm * 0.6f);
        for (int i = 0; i < numSamples; ++i)
        {
            const float inL = left[i];
            const float inR = right[i];
            const float wetL = masterDelayLine.popSample (0);
            const float wetR = masterDelayLine.popSample (1);
            masterDelayLine.pushSample (0, inL + wetL * feedback);
            masterDelayLine.pushSample (1, inR + wetR * feedback);
            left[i] = inL + wetL * wetMix;
            right[i] = inR + wetR * wetMix;
        }
    }

    // Reverb da performance.
    const float reverbNorm = globalValue (GlobalParam::masterReverb);
    if (reverbNorm > 0.001f && right != nullptr)
    {
        const int type = juce::jlimit (0, 2, juce::roundToInt (globalValue (GlobalParam::masterReverbType) * 2.0f));
        juce::dsp::Reverb::Parameters parameters;
        if (type == 0)
        {
            parameters.roomSize = 0.35f;
            parameters.damping = 0.65f;
            parameters.width = 0.8f;
        }
        else if (type == 1)
        {
            parameters.roomSize = 0.64f;
            parameters.damping = 0.35f;
            parameters.width = 1.0f;
        }
        else
        {
            parameters.roomSize = 0.86f;
            parameters.damping = 0.22f;
            parameters.width = 1.0f;
        }
        parameters.wetLevel = reverbNorm * 0.30f;
        parameters.dryLevel = 0.5f;
        parameters.freezeMode = 0.0f;
        masterReverbDsp.setParameters (parameters);
        masterReverbDsp.setEnabled (true);
        juce::dsp::AudioBlock<float> block (audio);
        juce::dsp::ProcessContextReplacing<float> context (block);
        masterReverbDsp.process (context);
    }
    else
    {
        masterReverbDsp.setEnabled (false);
    }

    // Volume geral.
    const float gain = juce::Decibels::decibelsToGain (layerVolumeDb (globalValue (GlobalParam::masterVolume)));
    if (std::abs (gain - 1.0f) > 0.0001f)
    {
        for (int c = 0; c < channels; ++c)
            audio.applyGain (c, 0, numSamples, gain);
    }
}

// ---------------------------------------------------------------------------
// Processamento
// ---------------------------------------------------------------------------
void SgmProcessor::processBlock (juce::AudioBuffer<float>& audio, juce::MidiBuffer& midi)
{
    juce::ScopedNoDenormals noDenormals;
    const int numSamples = audio.getNumSamples();
    if (numSamples <= 0)
    {
        midi.clear();
        return;
    }

    for (const auto metadata : midi)
    {
        const auto message = metadata.getMessage();
        if (message.isController())
        {
            if (message.getControllerNumber() == 1)
                modWheel = (float) message.getControllerValue() / 127.0f;
            else if (message.getControllerNumber() == 121)
                modWheel = 0.0f;
        }
    }

    {
        const float coef = 1.0f - std::exp (-(float) numSamples / (float) (0.03 * juce::jmax (1.0, currentSampleRate)));
        modWheelSmoothed += (modWheel - modWheelSmoothed) * coef;
    }

    if (partBuffer.getNumChannels() < 2 || partBuffer.getNumSamples() < numSamples)
        partBuffer.setSize (2, juce::jmax (numSamples, partBuffer.getNumSamples()), false, false, true);

    audio.clear();
    if (audio.getNumChannels() < 1)
    {
        midi.clear();
        return;
    }

    const bool performanceMode = globalValue (GlobalParam::mode) >= 0.5f;
    bool anySolo = false;
    if (performanceMode)
    {
        for (int p = 0; p < kPartCount; ++p)
            if (isPartEnabled (p) && partLayerValue (p, LayerParam::solo) >= 0.5f)
                anySolo = true;
    }

    auto* outL = audio.getWritePointer (0);
    auto* outR = audio.getNumChannels() > 1 ? audio.getWritePointer (1) : nullptr;

    // Relógio do arpejador: o BPM do app; com o transporte tocando segue a
    // posição do host, parado usa um relógio próprio que nunca para (as
    // partes com a mesma divisão ficam em fase entre si).
    double bpm = 120.0;
    double beatStart = freeBeat;
    if (masterClock != nullptr)
    {
        bpm = juce::jlimit (20.0, 300.0, masterClock->tempoAtBlockStart());
        if (masterClock->isPlayingAtBlockStart())
            beatStart = masterClock->ppqAtBlockStart();
    }
    else if (auto* head = getPlayHead())
        if (auto position = head->getPosition())
        {
            bpm = juce::jlimit (20.0, 300.0, position->getBpm().orFallback (120.0));
            if (position->getIsPlaying())
                if (auto ppq = position->getPpqPosition())
                    beatStart = *ppq;
        }
    const double beatsPerSample = bpm / 60.0 / juce::jmax (1.0, currentSampleRate);
    freeBeat += beatsPerSample * (double) numSamples;
    if (freeBeat > 1.0e9)
        freeBeat = 0.0;

    // Teto de vozes somando as partes: se as notas do bloco anterior passaram de
    // kMaxTotalVoices (uma parte que entrou usou o mínimo garantido), a parte com
    // mais vozes libera o excesso (soltas e mais antigas primeiro, fade curto).
    enforceVoiceCeiling();

    for (int p = 0; p < kPartCount; ++p)
    {
        auto& P = parts[(size_t) p];
        bool active;
        if (! performanceMode)
            active = p == 0 && isPartEnabled (0);
        else
            active = isPartEnabled (p)
                  && (! anySolo || partLayerValue (p, LayerParam::solo) >= 0.5f);

        if (! active)
        {
            if (P.wasActive && P.sampler != nullptr)
                P.sampler->panicNow();
            P.wasActive = false;
            resetArp (P.arp);
            continue;
        }

        if (P.loadedProgram.load() < 0 || P.program.load() < 0)
        {
            if (P.wasActive && P.sampler != nullptr)
                P.sampler->panicNow();
            P.wasActive = false;
            continue;
        }

        syncPartSamplerParameters (p);

        arpInput.clear();
        const int keyLo = juce::jlimit (0, 127, layerKeyLow (partLayerValue (p, LayerParam::keyLow)));
        const int keyHi = juce::jlimit (0, 127, layerKeyHigh (partLayerValue (p, LayerParam::keyHigh)));
        const int velLo = layerVelLow (partLayerValue (p, LayerParam::velLow));
        const int velHi = layerVelHigh (partLayerValue (p, LayerParam::velHigh));

        for (const auto metadata : midi)
        {
            const auto message = metadata.getMessage();
            bool include = false;
            if (message.isNoteOn())
            {
                const int note = message.getNoteNumber();
                const int velocity = message.getVelocity();
                include = keyLo <= keyHi && velocity >= velLo && velocity <= velHi
                       && note >= keyLo && note <= keyHi;
            }
            else if (message.isNoteOff())
            {
                include = true;
            }
            else if (message.isProgramChange() || message.isSysEx())
            {
                include = false;
            }
            else
            {
                include = true;
            }
            if (include)
                arpInput.addEvent (message, metadata.samplePosition);
        }
        P.midi.clear();
        runArp (P, p, arpInput, P.midi, numSamples, beatStart, beatsPerSample);
        // Com arp/gate ligado cada passo solta rápido (60 ms no máximo).
        P.sampler->setReleaseCap (partArpValue (p, ArpParam::mode) * (float) (kArpModeCount - 1) >= 0.5f ? 0.06f : 0.0f);

        // Visão exata do bloco atual (o buffer interno pode ser maior que o bloco).
        juce::AudioBuffer<float> partView (partBuffer.getArrayOfWritePointers(), 2, numSamples);
        partView.clear();
        P.sampler->processBlock (partView, P.midi);
        processPartEffects (p, partView, numSamples);

        const float gain = juce::Decibels::decibelsToGain (layerVolumeDb (partLayerValue (p, LayerParam::volume)));
        const float pan = layerPan (partLayerValue (p, LayerParam::pan));
        const float leftGain = gain * (pan > 0.0f ? 1.0f - pan : 1.0f);
        const float rightGain = gain * (pan < 0.0f ? 1.0f + pan : 1.0f);
        const auto* srcL = partBuffer.getReadPointer (0);
        const auto* srcR = partBuffer.getReadPointer (1);
        for (int i = 0; i < numSamples; ++i)
        {
            outL[i] += srcL[i] * leftGain;
            if (outR != nullptr)
                outR[i] += srcR[i] * rightGain;
        }
        P.wasActive = true;
    }

    midi.clear();
    processMasterEffects (audio, numSamples);
}

// ---------------------------------------------------------------------------
// Arpejador / gate por parte
// ---------------------------------------------------------------------------
void SgmProcessor::releaseArpNotes (ArpState& arp, juce::MidiBuffer& out, int sample)
{
    for (int i = 0; i < arp.soundingCount; ++i)
        out.addEvent (juce::MidiMessage::noteOff (1, arp.sounding[(size_t) i]), sample);
    arp.soundingCount = 0;
    arp.gateRemaining = 0;
}

void SgmProcessor::resetArp (ArpState& arp)
{
    const auto seed = arp.rng;
    arp = ArpState {};
    arp.rng = seed;
}

void SgmProcessor::runArp (Part& part, int partIndex, const juce::MidiBuffer& in, juce::MidiBuffer& out,
                           int numSamples, double beatStart, double beatsPerSample)
{
    auto& A = part.arp;
    const int mode = juce::jlimit (0, kArpModeCount - 1,
                                   juce::roundToInt (partArpValue (partIndex, ArpParam::mode) * (float) (kArpModeCount - 1)));
    if (mode == 0)
    {
        // Sem arp: passa tudo e lembra das notas diretas (para soltar certo
        // se o arp for ligado com a tecla ainda apertada).
        if (A.running || A.soundingCount > 0 || A.orderCount > 0)
        {
            releaseArpNotes (A, out, 0);
            const auto direct = A.direct;
            resetArp (A);
            A.direct = direct;
        }
        for (const auto metadata : in)
        {
            const auto message = metadata.getMessage();
            if (message.isNoteOn())
                A.direct.set ((size_t) message.getNoteNumber());
            else if (message.isNoteOff())
                A.direct.reset ((size_t) message.getNoteNumber());
            out.addEvent (message, metadata.samplePosition);
        }
        return;
    }

    const bool hold = partArpValue (partIndex, ArpParam::hold) >= 0.5f;
    const int rate = juce::jlimit (0, kArpRateCount - 1,
                                   juce::roundToInt (partArpValue (partIndex, ArpParam::rate) * (float) (kArpRateCount - 1)));
    const double beatsPerStep = kArpRateBeats[rate];
    const int octaves = 1 + juce::jlimit (0, 3, juce::roundToInt (partArpValue (partIndex, ArpParam::octaves) * 3.0f));
    const float gateFraction = 0.1f + 0.9f * juce::jlimit (0.0f, 1.0f, partArpValue (partIndex, ArpParam::gate));
    const double stepSamples = beatsPerStep / juce::jmax (1.0e-9, beatsPerSample);
    const int gateSamples = juce::jmax (1, (int) (stepSamples * (double) gateFraction));

    const auto removeNote = [&A] (int note)
    {
        if (A.velocity[(size_t) note] == 0)
            return;
        A.velocity[(size_t) note] = 0;
        for (int i = 0; i < A.orderCount; ++i)
            if (A.order[(size_t) i] == note)
            {
                for (int j = i + 1; j < A.orderCount; ++j)
                    A.order[(size_t) (j - 1)] = A.order[(size_t) j];
                --A.orderCount;
                break;
            }
    };
    const auto clearSet = [&A, &removeNote]
    {
        while (A.orderCount > 0)
            removeNote (A.order[0]);
    };
    if (A.wasHold && ! hold)
        for (int note = 0; note < 128; ++note)
            if (! A.physical[(size_t) note])
                removeNote (note);
    A.wasHold = hold;

    const auto fireStep = [&] (int sample)
    {
        releaseArpNotes (A, out, sample);
        if (A.orderCount <= 0)
            return;
        const auto play = [&] (int note, int velocity)
        {
            if (note < 0 || note > 127 || A.soundingCount >= 128)
                return;
            out.addEvent (juce::MidiMessage::noteOn (1, note, (juce::uint8) juce::jlimit (1, 127, velocity)), sample);
            A.sounding[(size_t) A.soundingCount++] = note;
        };
        if (mode == kArpModeGate)
        {
            // Gate: repete o acorde segurado no tempo (note repeat).
            for (int i = 0; i < A.orderCount; ++i)
                play (A.order[(size_t) i], A.velocity[(size_t) A.order[(size_t) i]]);
        }
        else
        {
            std::array<int, 128> base {};
            int baseCount = 0;
            if (mode == 5)
            {
                for (int i = 0; i < A.orderCount; ++i)
                    base[(size_t) baseCount++] = A.order[(size_t) i];
            }
            else
            {
                for (int note = 0; note < 128; ++note)
                    if (A.velocity[(size_t) note] > 0)
                        base[(size_t) baseCount++] = note;
            }
            std::array<int, 512> sequence {};
            int length = 0;
            for (int o = 0; o < octaves; ++o)
                for (int i = 0; i < baseCount; ++i)
                    if (base[(size_t) i] + 12 * o <= 127)
                        sequence[(size_t) length++] = base[(size_t) i] + 12 * o;
            if (length <= 0)
                return;
            int index = 0;
            const int c = A.stepCounter;
            switch (mode)
            {
                case 1: index = c % length; break;
                case 2: index = length - 1 - (c % length); break;
                case 3:
                {
                    const int period = juce::jmax (1, 2 * length - 2);
                    const int k = c % period;
                    index = length == 1 ? 0 : (k < length ? k : period - k);
                    break;
                }
                case 4:
                    A.rng = A.rng * 1664525u + 1013904223u;
                    index = (int) ((A.rng >> 8) % (std::uint32_t) length);
                    break;
                default: index = c % length; break;
            }
            const int note = sequence[(size_t) index];
            int velocity = 100;
            for (int i = 0; i < baseCount; ++i)
                if ((note - base[(size_t) i]) % 12 == 0 && note >= base[(size_t) i])
                {
                    velocity = A.velocity[(size_t) base[(size_t) i]];
                    break;
                }
            play (note, velocity);
        }
        ++A.stepCounter;
        A.gateRemaining = gateSamples;
        A.samplesSinceStep = 0;
    };
    // Acorde que chega espalhado (teclas com poucos ms de diferença) entra no
    // passo que acabou de tocar, em vez de esperar o próximo.
    const int strumWindow = (int) (0.03 * currentSampleRate);

    auto it = in.begin();
    const auto end = in.end();
    for (int i = 0; i < numSamples; ++i)
    {
        while (it != end && (*it).samplePosition <= i)
        {
            const auto message = (*it).getMessage();
            ++it;
            if (message.isNoteOn())
            {
                const int note = message.getNoteNumber();
                bool anyPhysical = false;
                for (bool down : A.physical)
                    anyPhysical = anyPhysical || down;
                if (hold && ! anyPhysical)
                    clearSet(); // latch: nova mão substitui o acorde preso
                A.physical[(size_t) note] = true;
                if (A.velocity[(size_t) note] == 0)
                    A.order[(size_t) A.orderCount++] = note;
                A.velocity[(size_t) note] = (std::uint8_t) juce::jlimit (1, 127, (int) message.getVelocity());
                if (! A.running)
                {
                    A.running = true;
                    A.stepCounter = 0;
                    A.lastStep = (long long) std::floor ((beatStart + beatsPerSample * i) / beatsPerStep + 1.0e-9);
                    fireStep (i);
                }
                else if (mode == kArpModeGate && A.gateRemaining > 0 && A.samplesSinceStep < strumWindow
                         && A.soundingCount < 128)
                {
                    bool already = false;
                    for (int k = 0; k < A.soundingCount; ++k)
                        already = already || A.sounding[(size_t) k] == note;
                    if (! already)
                    {
                        out.addEvent (juce::MidiMessage::noteOn (1, note, A.velocity[(size_t) note]), i);
                        A.sounding[(size_t) A.soundingCount++] = note;
                    }
                }
            }
            else if (message.isNoteOff())
            {
                const int note = message.getNoteNumber();
                if (A.direct.test ((size_t) note))
                {
                    A.direct.reset ((size_t) note);
                    out.addEvent (message, i);
                    continue;
                }
                A.physical[(size_t) note] = false;
                if (! hold)
                    removeNote (note);
            }
            else if (message.isAllNotesOff() || message.isAllSoundOff())
            {
                releaseArpNotes (A, out, i);
                resetArp (A);
                out.addEvent (message, i);
            }
            else
            {
                out.addEvent (message, i);
            }
        }

        if (A.samplesSinceStep < (1 << 30))
            ++A.samplesSinceStep;
        if (A.gateRemaining > 0 && --A.gateRemaining == 0)
            releaseArpNotes (A, out, i);

        if (A.running)
        {
            if (A.orderCount <= 0)
            {
                A.running = false;
                releaseArpNotes (A, out, i);
                continue;
            }
            const auto step = (long long) std::floor ((beatStart + beatsPerSample * i) / beatsPerStep + 1.0e-9);
            if (step != A.lastStep)
            {
                A.lastStep = step;
                fireStep (i);
            }
        }
    }
}

void SgmProcessor::processBlockBypassed (juce::AudioBuffer<float>& audio, juce::MidiBuffer& midi)
{
    audio.clear();
    midi.clear();
}

} // namespace preseter::native
