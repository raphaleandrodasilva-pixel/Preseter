#include "NativeProcessor.h"

#include "drums/DrumKitEngine.h"
#include "drums/DrumSequencer.h"
#include "MdaFactories.h"
#include "DexedFactory.h"
#include "ZynFactory.h"
#include "SgmProcessor.h"
#include "PianoProcessor.h"
#include "../MasterClock.h"

#include "EngineCore/InitPatch.hpp"
#include "EngineCore/ParamFormat.hpp"
#include "EngineCore/Params.hpp"

#include <algorithm>
#include <cmath>

namespace preseter
{
namespace native
{
namespace
{
constexpr double kTwoPi = 6.283185307179586;
constexpr double kOrganRatios[9] = { 0.5, 1.5, 1.0, 2.0, 3.0, 4.0, 5.0, 6.0, 8.0 };

/** Estúdio do órgão (processOrganStudio). */
constexpr float kOrganSideGain = 0.5f;
constexpr float kOrganStudioTrim = 1.0f;
constexpr float kOrganLowShelfDb = 2.5f;
constexpr float kOrganMudDb = -2.0f;
constexpr float kOrganPresenceDb = 6.0f;
constexpr float kOrganRoomGain = 0.5f;

/**
 * D6: padrão de bateria em texto compacto para o XML do estado.
 * Formato: `v1;stepsPerBar;bars;swing*100;trackCount|pad,mute,level*100,steps...`
 * onde cada passo é `..` (desligado) ou a velocity em hex (01..7f).
 */
juce::String serializeDrumPattern (const preseter::drums::DrumPattern& pattern)
{
    juce::String text;
    text << "v1;" << pattern.stepsPerBar << ";" << pattern.bars << ";"
         << juce::roundToInt (pattern.swing * 100.0f) << ";" << pattern.trackCount;

    const int total = pattern.totalSteps();
    for (int t = 0; t < pattern.trackCount; ++t)
    {
        const auto& track = pattern.tracks[(size_t) t];
        text << "|" << track.pad << "," << (track.mute ? 1 : 0) << ","
             << juce::roundToInt (track.levelDb * 100.0f) << ",";

        for (int s = 0; s < total; ++s)
        {
            const auto& step = track.steps[(size_t) s];
            if (! step.on)
            {
                text << "..";
                continue;
            }

            text << juce::String::toHexString (juce::jlimit (1, 127, step.velocity))
                        .paddedLeft ('0', 2)
                        .toLowerCase();
        }
    }
    return text;
}

bool parseDrumPattern (const juce::String& text, preseter::drums::DrumPattern& pattern)
{
    juce::StringArray parts;
    parts.addTokens (text, "|", "");
    if (parts.size() < 1)
        return false;

    juce::StringArray header;
    header.addTokens (parts[0], ";", "");
    if (header.size() < 5 || header[0] != "v1")
        return false;

    const int stepsPerBar = header[1].getIntValue();
    const int bars = header[2].getIntValue();
    if (! preseter::drums::isSupportedStepsPerBar (stepsPerBar)
        || ! preseter::drums::isSupportedBars (bars))
        return false;

    pattern = preseter::drums::DrumPattern {};
    pattern.stepsPerBar = stepsPerBar;
    pattern.bars = bars;
    pattern.swing = (float) header[3].getIntValue() / 100.0f;

    const int requestedTracks = juce::jlimit (0, preseter::drums::kMaxTracks,
                                              header[4].getIntValue());
    const int total = pattern.totalSteps();

    for (int t = 0; t < requestedTracks && t + 1 < parts.size(); ++t)
    {
        juce::StringArray fields;
        fields.addTokens (parts[t + 1], ",", "");
        if (fields.size() < 4)
            continue;

        auto& track = pattern.tracks[(size_t) pattern.trackCount];
        track.pad = juce::jlimit (0, 15, fields[0].getIntValue());
        track.mute = fields[1].getIntValue() != 0;
        track.levelDb = (float) fields[2].getIntValue() / 100.0f;

        const auto& encodedSteps = fields[3];
        for (int s = 0; s < total; ++s)
        {
            const auto token = encodedSteps.substring (s * 2, s * 2 + 2);
            auto& step = track.steps[(size_t) s];
            if (token.isEmpty() || token == "..")
            {
                step.on = false;
                step.velocity = 100;
            }
            else
            {
                step.on = true;
                step.velocity = juce::jlimit (1, 127, (int) token.getHexValue32());
            }
        }

        ++pattern.trackCount;
    }

    return true;
}
constexpr double kTineRatios[4] = { 1.0, 6.27, 17.55, 34.5 };
constexpr double kTineAmps[4] = { 1.0, 0.45, 0.22, 0.10 };
constexpr double kTineDecay[4] = { 0.99986, 0.99935, 0.9982, 0.9960 };
constexpr double kReedRatios[4] = { 1.0, 2.0, 3.0, 4.2 };
constexpr double kReedAmps[4] = { 1.0, 0.5, 0.3, 0.15 };
constexpr double kReedDecay[4] = { 0.99972, 0.99910, 0.9978, 0.9955 };

juce::String kindName (NativeKind kind)
{
    if (kind == NativeKind::organ) return "Preseter Organ";
    if (kind == NativeKind::tines) return "Preseter Rhodes";
    if (kind == NativeKind::mdaPiano) return "Preseter Piano";
    if (kind == NativeKind::mdaDx10) return "Preseter DX10";
    if (kind == NativeKind::mdaJx10) return "Preseter JX10";
    if (kind == NativeKind::dexed) return "Preseter Dexed";
    if (kind == NativeKind::zyn) return "Preseter Zyn";
    if (kind == NativeKind::synth2) return "Preseter Synth2";
    if (kind == NativeKind::drums) return "Preseter Drums";
    if (kind == NativeKind::sgm) return "Preseter SGM";
    return "Preseter Wurly";
}

juce::String kindId (NativeKind kind)
{
    if (kind == NativeKind::organ) return "preseter.organ";
    if (kind == NativeKind::tines) return "preseter.tines";
    if (kind == NativeKind::mdaPiano) return "preseter.piano";
    if (kind == NativeKind::mdaDx10) return "preseter.dx";
    if (kind == NativeKind::mdaJx10) return "preseter.jx";
    if (kind == NativeKind::synth2) return "preseter.synth2";
    if (kind == NativeKind::drums) return "preseter.drums";
    if (kind == NativeKind::sgm) return "preseter.sgm";
    return "preseter.reeds";
}
} // namespace

std::unique_ptr<NativeProcessor> createNativeProcessor (const juce::String& id)
{
    if (id == "preseter.organ") return std::make_unique<NativeProcessor> (NativeKind::organ, id, kindName (NativeKind::organ));
    if (id == "preseter.tines") return std::make_unique<NativeProcessor> (NativeKind::tines, id, kindName (NativeKind::tines));
    if (id == "preseter.reeds") return std::make_unique<NativeProcessor> (NativeKind::reeds, id, kindName (NativeKind::reeds));
    if (id == "preseter.piano") return std::make_unique<NativeProcessor> (NativeKind::mdaPiano, id, kindName (NativeKind::mdaPiano));
    if (id == "preseter.dx") return std::make_unique<NativeProcessor> (NativeKind::mdaDx10, id, kindName (NativeKind::mdaDx10));
    if (id == "preseter.jx") return std::make_unique<NativeProcessor> (NativeKind::mdaJx10, id, kindName (NativeKind::mdaJx10));
    if (id == "preseter.dexed") return std::make_unique<NativeProcessor> (NativeKind::dexed, id, kindName (NativeKind::dexed));
    if (id == "preseter.zyn") return std::make_unique<NativeProcessor> (NativeKind::zyn, id, kindName (NativeKind::zyn));
    if (id == "preseter.synth2") return std::make_unique<NativeProcessor> (NativeKind::synth2, id, kindName (NativeKind::synth2));
    if (id == "preseter.drums") return std::make_unique<NativeProcessor> (NativeKind::drums, id, kindName (NativeKind::drums));
    if (id == "preseter.sgm") return std::make_unique<NativeProcessor> (NativeKind::sgm, id, kindName (NativeKind::sgm));
    return nullptr;
}

/** Parâmetro inteiro do Synth2 com o texto formatado pelo próprio motor (Hz,
    semitons, divisões de tempo...), igual ao painel do Synth1/Synth2. */
class Synth2Parameter final : public juce::AudioParameterInt
{
public:
    Synth2Parameter (const juce::ParameterID& parameterID, const juce::String& name,
                     int synth2Index, int minimum, int maximum, int defaultValue)
        : AudioParameterInt (parameterID, name, minimum, maximum, defaultValue),
          index (synth2Index), minValue (minimum), maxValue (maximum)
    {
    }

    juce::String getText (float normalisedValue, int) const override
    {
        const auto value = minValue + (int) std::lround ((double) juce::jlimit (0.0f, 1.0f, normalisedValue)
                                                       * (double) (maxValue - minValue));
        return juce::String (oxo::s2::FormatParam (index, value));
    }

private:
    int index;
    int minValue;
    int maxValue;
};

juce::AudioProcessorValueTreeState::ParameterLayout NativeProcessor::createLayout (NativeKind kind)
{
    using namespace juce;
    AudioProcessorValueTreeState::ParameterLayout layout;

    if (kind == NativeKind::synth2)
    {
        for (int i = 0; i < oxo::s2::kParamCount; ++i)
        {
            const auto& info = oxo::s2::kParams[(size_t) i];
            layout.add (std::make_unique<Synth2Parameter> (
                ParameterID { info.key, 1 }, info.name, i, info.min, info.max,
                oxo::s2::kInitPatchValues[(size_t) i]));
        }

        // Volume mestre (fora do patch .sy1, como no Synth1/Synth2).
        layout.add (std::make_unique<Synth2Parameter> (
            ParameterID { "volume", 1 }, "volume", oxo::s2::kVolumeParamId, 0, 127, 64));
        return layout;
    }

    if (kind == NativeKind::mdaPiano || kind == NativeKind::mdaDx10
        || kind == NativeKind::mdaJx10)
        return layout;

    // D2: o Preseter Drums ainda não tem parâmetros (o kit e o sequenciador
    // entram nas próximas tarefas). Layout vazio, estado vazio serializável.
    if (kind == NativeKind::drums)
        return layout;

    if (kind == NativeKind::zyn || kind == NativeKind::sgm)
        return layout;

    const auto add = [&layout] (const char* id, const char* name, float minimum, float maximum,
                                float step, float defaultValue)
    {
        layout.add (std::make_unique<AudioParameterFloat> (
            ParameterID { id, 1 }, name, NormalisableRange<float> (minimum, maximum, step), defaultValue));
    };

    // Wurlitzer 200A (OpenWurli): no Preseter Rhodes os nomes levam "Wurli " na
    // frente (o tines já tem "Volume"); no Wurly antigo ficam como sempre.
    const auto addWurly = [&layout] (const juce::String& prefix)
    {
        const auto addNamed = [&layout, &prefix] (const char* id, const char* name, float minimum, float maximum,
                                                  float step, float defaultValue)
        {
            layout.add (std::make_unique<AudioParameterFloat> (
                ParameterID { id, 1 }, prefix + name, NormalisableRange<float> (minimum, maximum, step), defaultValue));
        };
        addNamed ("wurly_volume", "Volume", 0.0f, 100.0f, 1.0f, 80.0f);
        addNamed ("wurly_tremolo", "Tremolo Depth", 0.0f, 100.0f, 1.0f, 50.0f);
        addNamed ("wurly_speaker", "Speaker Character", 0.0f, 100.0f, 1.0f, 0.0f);
        addNamed ("wurly_mlp", "MLP Corrections", 0.0f, 1.0f, 1.0f, 0.0f);
        addNamed ("wurly_hammer", "Hammer Contact", 0.5f, 2.0f, 0.01f, 1.0f);
        addNamed ("wurly_damper", "Damper", 0.25f, 4.0f, 0.01f, 1.0f);
        addNamed ("wurly_reed_trim", "Reed Bar Trim", 0.0f, 25000.0f, 10.0f, 17200.0f);
        addNamed ("wurly_noise", "Noise", 0.0f, 1.0f, 1.0f, 0.0f);
        addNamed ("wurly_noise_gain", "Noise Gain", 0.0f, 100.0f, 1.0f, 0.0f);
    };

    if (kind == NativeKind::organ)
    {
        add ("organ_drawbar_16", "Drawbar 16'", 0.0f, 8.0f, 1.0f, 8.0f);
        add ("organ_drawbar_513", "Drawbar 5 1/3'", 0.0f, 8.0f, 1.0f, 8.0f);
        add ("organ_drawbar_8", "Drawbar 8'", 0.0f, 8.0f, 1.0f, 8.0f);
        add ("organ_drawbar_4", "Drawbar 4'", 0.0f, 8.0f, 1.0f, 0.0f);
        add ("organ_drawbar_223", "Drawbar 2 2/3'", 0.0f, 8.0f, 1.0f, 0.0f);
        add ("organ_drawbar_2", "Drawbar 2'", 0.0f, 8.0f, 1.0f, 0.0f);
        add ("organ_drawbar_135", "Drawbar 1 3/5'", 0.0f, 8.0f, 1.0f, 0.0f);
        add ("organ_drawbar_113", "Drawbar 1 1/3'", 0.0f, 8.0f, 1.0f, 0.0f);
        add ("organ_drawbar_1", "Drawbar 1'", 0.0f, 8.0f, 1.0f, 0.0f);
        add ("organ_percussion", "Percussao", 0.0f, 1.0f, 0.01f, 0.0f);
        add ("organ_perc_volume", "Volume da percussao", 0.0f, 1.0f, 0.01f, 0.5f);
        add ("organ_perc_decay", "Decaimento da percussao", 0.0f, 1.0f, 0.01f, 0.5f);
        add ("organ_perc_harmonic", "Harmonico da percussao", 0.0f, 1.0f, 0.01f, 0.3f);
        add ("organ_vibrato", "Vibrato/Chorus", 0.0f, 6.0f, 1.0f, 1.0f);
        add ("organ_chorus", "Profundidade do chorus", 0.0f, 1.0f, 0.01f, 0.25f);
        add ("organ_overdrive", "Overdrive", 0.0f, 1.0f, 0.01f, 0.1f);
        add ("organ_leslie", "Leslie (0 parado, 1 lento, 2 rapido, 3 freio)", 0.0f, 3.0f, 1.0f, 1.0f);
        add ("organ_reverb", "Reverb", 0.0f, 1.0f, 0.01f, 0.2f);
        add ("organ_key_click", "Key click", 0.0f, 1.0f, 0.01f, 0.3f);
        add ("organ_volume", "Volume", 0.0f, 1.0f, 0.01f, 0.8f);

        // Rotativo: vazamento do horn e os dois filtros que moldam o sinal
        // (o "EQ" do Leslie no setBfree). Defaults = os do setBfree.
        add ("organ_rotary_leak", "Vazamento do rotativo", 0.0f, 1.0f, 0.01f, 0.15f);
        add ("organ_horn_eq_a_type", "EQ A do rotativo: tipo", 0.0f, 8.0f, 1.0f, 0.0f);
        add ("organ_horn_eq_a_hz", "EQ A do rotativo: frequencia", 20.0f, 8000.0f, 5.0f, 4500.0f);
        add ("organ_horn_eq_a_q", "EQ A do rotativo: Q", 0.1f, 6.0f, 0.001f, 2.7456f);
        add ("organ_horn_eq_a_gain", "EQ A do rotativo: ganho", -48.0f, 48.0f, 1.0f, -30.0f);
        add ("organ_horn_eq_b_type", "EQ B do rotativo: tipo", 0.0f, 8.0f, 1.0f, 7.0f);
        add ("organ_horn_eq_b_hz", "EQ B do rotativo: frequencia", 20.0f, 8000.0f, 5.0f, 300.0f);
        add ("organ_horn_eq_b_q", "EQ B do rotativo: Q", 0.1f, 6.0f, 0.001f, 1.0f);
        add ("organ_horn_eq_b_gain", "EQ B do rotativo: ganho", -48.0f, 48.0f, 1.0f, -30.0f);
    }
    else if (kind == NativeKind::tines)
    {
        // MDA ePiano (base MIT de Paul Kellett / M.I. Hollemans).
        add ("tines_gain", "Gain", 0.0f, 1.0f, 0.01f, 0.8f);
        add ("tines_volume", "Volume", 0.0f, 1.0f, 0.01f, 0.8f);
        add ("tines_decay", "Envelope Decay", 0.0f, 100.0f, 1.0f, 50.0f);
        add ("tines_release", "Envelope Release", 0.0f, 100.0f, 1.0f, 50.0f);
        add ("tines_hardness", "Hardness", -50.0f, 50.0f, 0.1f, 0.0f);
        add ("tines_treble", "Treble Boost", -50.0f, 50.0f, 1.0f, 0.0f);
        add ("tines_modulation", "Modulation", 0.0f, 1.0f, 0.01f, 0.5f);
        add ("tines_lfo_rate", "LFO Rate", 0.0f, 1.0f, 0.01f, 0.65f);
        add ("tines_velocity", "Velocity Sensitivity", 0.0f, 100.0f, 1.0f, 25.0f);
        add ("tines_stereo", "Stereo Width", 0.0f, 200.0f, 1.0f, 100.0f);
        add ("tines_polyphony", "Polyphony", 1.0f, 32.0f, 1.0f, 16.0f);
        add ("tines_fine", "Fine Tuning", -50.0f, 50.0f, 0.1f, 0.0f);
        add ("tines_random", "Random Tuning", 0.0f, 1.0f, 0.01f, 0.0f);
        add ("tines_overdrive", "Overdrive", 0.0f, 100.0f, 0.1f, 0.0f);

        // Preseter Rhodes (30/12): o Wurly entrou aqui como segundo modelo. Os
        // parâmetros novos vão depois dos 14 do tines, para os índices (e os
        // mapeamentos MIDI dos patches salvos) continuarem os mesmos.
        add ("rhodes_model", "Model", 0.0f, 1.0f, 1.0f, 0.0f);
        addWurly ("Wurli ");
    }
    else
    {
        // Wurlitzer 200A (OpenWurli). Mantido para os patches antigos do Preseter Wurly.
        addWurly ("");
    }

    return layout;
}

NativeProcessor::NativeProcessor (NativeKind kindToUse, juce::String stable, juce::String display)
    : AudioProcessor (BusesProperties().withOutput ("Output", juce::AudioChannelSet::stereo(), true)),
      kind (kindToUse),
      stableId (std::move (stable)),
      displayName (std::move (display)),
      apvts (*this, nullptr, "PARAMETERS", createLayout (kindToUse))
{
    delegatedMidi.ensureSize (4096);
    levelTrimGain = juce::Decibels::decibelsToGain (levelTrimDb (kind));
    handlesMidiVolume = handlesMidiVolumeFor (kind);
    // O Preseter Piano tem a própria proteção de pico, opcional (o usuário
    // ouviu a compressão fixa no piano e pediu que ela fosse escolha dele).
    usesOutputPeakControl = kind != NativeKind::tines && kind != NativeKind::drums
                         && kind != NativeKind::mdaPiano;
    if (kind == NativeKind::organ)
        setBfree = std::make_unique<SetBfreeOrgan>();
    else if (kind == NativeKind::tines)
    {
        // Preseter Rhodes: tines (MDA ePiano) e Wurlitzer (OpenWurli) no mesmo layer.
        mdaEPiano = std::make_unique<MdaEPianoDsp>();
        wurli = std::make_unique<WurliProcessor>();
    }
    else if (kind == NativeKind::reeds)
        wurli = std::make_unique<WurliProcessor>();
    else if (kind == NativeKind::mdaPiano)
        // Preseter Piano: Salamander Grand Piano V3 (o mda Piano saiu em 30/12).
        delegatedProcessor = std::make_unique<PianoProcessor>();
    else if (kind == NativeKind::mdaDx10)
        delegatedProcessor = createMdaDx10();
    else if (kind == NativeKind::mdaJx10)
        delegatedProcessor = createMdaJx10();
    else if (kind == NativeKind::dexed)
        delegatedProcessor = createDexed();
    else if (kind == NativeKind::zyn)
        delegatedProcessor = createZyn();
    else if (kind == NativeKind::synth2)
        synth2 = std::make_unique<Synth2Dsp>();
    else if (kind == NativeKind::drums)
    {
        drumKit = std::make_unique<drums::DrumKitEngine>();
        drumSequencer = std::make_unique<drums::DrumSequencer>();
    }
    else if (kind == NativeKind::sgm)
    {
        delegatedProcessor = std::make_unique<SgmProcessor>();
    }

    applyProgram (0);
}

NativeProcessor::~NativeProcessor() = default;

void NativeProcessor::prepareToPlay (double newSampleRate, int samplesPerBlock)
{
    sampleRate = newSampleRate > 0.0 ? newSampleRate : 44100.0;

    // P5: o JUCE chama prepareToPlay de todo nó novo outra vez dentro de
    // `graph.rebuild()`, com a trava do grafo na mão. Preparar o Wurli ou o
    // órgão custa ~380 ms (tabelas e buffers); com a mesma taxa e bloco o
    // segundo prepare é repetição pura — e era ele o pico da troca de patch.
    if (preparedBlock == samplesPerBlock && preparedRate == sampleRate)
        return;

    preparedBlock = samplesPerBlock;
    preparedRate = sampleRate;
    peakEnvelope = 0.0f;
    peakAttack = (float) (1.0 - std::exp (-1.0 / (0.0005 * sampleRate)));
    peakRelease = (float) (1.0 - std::exp (-1.0 / (0.120 * sampleRate)));

    // D2/D3: Preseter Drums — prepara o motor de pads (o kit é carregado na
    // thread de mensagem, em `loadDrumKit`).
    if (kind == NativeKind::drums)
    {
        if (drumKit != nullptr)
            drumKit->prepare (sampleRate, samplesPerBlock);
        return;
    }

    if (kind == NativeKind::synth2)
    {
        if (synth2 != nullptr)
            synth2->prepare (sampleRate);
        synth2ForceParams.store (true);
        return;
    }

    if (delegatedProcessor)
    {
        delegatedProcessor->setRateAndBufferSizeDetails (sampleRate, samplesPerBlock);
        delegatedProcessor->prepareToPlay (sampleRate, samplesPerBlock);
        delegatedPrepared = true;
        return;
    }

    if (kind == NativeKind::tines)
    {
        if (mdaEPiano != nullptr)
            mdaEPiano->prepare (sampleRate);
        if (wurli != nullptr)
            wurli->prepare (sampleRate, samplesPerBlock);
        lastTinesModulation = -1.0f;
        lastRhodesModel = -1;
        rhodesEnvelope = 0.0f;
        rhodesAttack = (float) (1.0 - std::exp (-1.0 / (0.0015 * sampleRate)));
        rhodesRelease = (float) (1.0 - std::exp (-1.0 / (0.120 * sampleRate)));
        return;
    }

    if (kind == NativeKind::reeds)
    {
        if (wurli != nullptr)
            wurli->prepare (sampleRate, samplesPerBlock);
        return;
    }

    if (kind == NativeKind::organ)
    {
        // Reservado aqui para não alocar na thread de áudio.
        organScratch.setSize (1, juce::jmax (1, samplesPerBlock), false, false, true);
        prepareOrganStudio (sampleRate, samplesPerBlock);

        if (setBfree != nullptr)
        {
            setBfree->prepare (sampleRate);
            lastLeslieParam.store (-1);
            updateOrganParameters();
            organOutputGain = SetBfreeOrgan::outputTrim (parameter ("organ_overdrive"));
        }
        return;
    }

    resetDsp();
}

void NativeProcessor::resetDsp()
{
    for (auto& voice : voices)
        voice = Voice {};
    lfoPhase = 0.0;
    tremoloPhase = 0.0;
    modWheel = -1.0f;
    tremoloDepthSmoothed = 0.0f;
    tremoloDepthInitialized = false;
    toneStateL = 0.0f;
    toneStateR = 0.0f;
    reverbL = 0.0f;
    reverbR = 0.0f;
}

void NativeProcessor::releaseResources()
{
    if (delegatedProcessor)
        delegatedProcessor->releaseResources();
}

bool NativeProcessor::isBusesLayoutSupported (const BusesLayout& layouts) const
{
    return layouts.getMainOutputChannelSet() == juce::AudioChannelSet::stereo()
        && layouts.getMainInputChannelSet() == juce::AudioChannelSet::disabled();
}

double NativeProcessor::getTailLengthSeconds() const
{
    if (kind == NativeKind::drums) return 2.5;
    if (kind == NativeKind::synth2) return 4.5;
    return delegatedProcessor ? delegatedProcessor->getTailLengthSeconds() : 2.0;
}

int NativeProcessor::getActiveVoices() const noexcept
{
    if (kind == NativeKind::drums)
        return drumKit != nullptr ? drumKit->getActiveVoices() : 0;
    if (kind == NativeKind::synth2)
        return synth2 != nullptr ? synth2->activeVoices() : 0;
    if (kind == NativeKind::sgm)
    {
        if (auto* sgm = dynamic_cast<SgmProcessor*> (delegatedProcessor.get()))
            return sgm->getActiveVoices();
        return 0;
    }
    if (kind == NativeKind::mdaPiano)
    {
        if (auto* piano = dynamic_cast<PianoProcessor*> (delegatedProcessor.get()))
            return piano->getActiveVoices();
        return 0;
    }

    // Os portes do MDA inicializam o contador de vozes em prepareToPlay/reset
    // (o construtor do JX10 não o inicializa). Antes disso o valor é lixo.
    if (delegatedProcessor == nullptr || !delegatedPrepared)
        return 0;

    int voices = 0;
    if (kind == NativeKind::mdaDx10)
        voices = mdaDxActiveVoices (delegatedProcessor.get());
    else if (kind == NativeKind::mdaJx10)
        voices = mdaJxActiveVoices (delegatedProcessor.get());
    else if (kind == NativeKind::dexed)
        voices = dexedActiveVoices (delegatedProcessor.get());
    else if (kind == NativeKind::zyn)
        voices = zynActiveVoices (delegatedProcessor.get());

    return juce::jlimit (0, 64, voices);
}

float NativeProcessor::parameter (const char* id) const
{
    if (auto* value = apvts.getRawParameterValue (id))
        return value->load();
    return 0.0f;
}

void NativeProcessor::setParameterValue (const char* id, float value)
{
    if (auto* parameterObject = apvts.getParameter (id))
        parameterObject->setValueNotifyingHost (parameterObject->convertTo0to1 (value));
}

void NativeProcessor::resetParametersToDefaults()
{
    for (auto* parameterObject : getParameters())
        if (parameterObject != nullptr)
            parameterObject->setValueNotifyingHost (parameterObject->getDefaultValue());
}

NativeProcessor::Voice* NativeProcessor::findVoiceForNote (int note)
{
    for (auto& voice : voices)
        if (voice.active && ! voice.released && voice.note == note)
            return &voice;
    return nullptr;
}

NativeProcessor::Voice* NativeProcessor::allocateVoice()
{
    for (auto& voice : voices)
        if (! voice.active)
            return &voice;
    auto* oldest = &voices[0];
    for (auto& voice : voices)
        if (voice.age > oldest->age)
            oldest = &voice;
    return oldest;
}

void NativeProcessor::startNote (int note, float velocity)
{
    auto* voice = findVoiceForNote (note);
    if (voice == nullptr)
        voice = allocateVoice();
    if (voice == nullptr)
        return;

    *voice = Voice {};
    voice->active = true;
    voice->note = note;
    voice->velocity = juce::jlimit (0.0f, 1.0f, velocity);
    voice->frequency = 440.0 * std::pow (2.0, (note - 69) / 12.0);
    voice->envelope = 1.0f;
    voice->clickEnvelope = 1.0f;
    voice->percussionEnvelope = 1.0f;
    voice->age = 0.0;
    voice->modeEnvelope.fill (1.0f);
    voice->phase.fill (0.0);
    voice->modePhase.fill (0.0);
    voice->pan = juce::jlimit (-0.6f, 0.6f, (note - 60) / 90.0f);
}

void NativeProcessor::stopNote (int note)
{
    if (auto* voice = findVoiceForNote (note))
        voice->released = true;
}

void NativeProcessor::processBlockBypassed (juce::AudioBuffer<float>& buffer, juce::MidiBuffer& midi)
{
    // P7.2: layer do patch que está chegando — mudo e sem custo de DSP.
    buffer.clear();
    midi.clear();
}

float NativeProcessor::levelTrimDb (NativeKind kind) noexcept
{
    // Medido em 26/12 (docs/ROADMAP-DIAGNOSTICO.md, seção 3f). Diferenças
    // menores que 2 dB (Piano, Tines, Dexed) ficaram em 0. O DX10 ganhou menos
    // que o RMS pedia (+8) porque o ataque dele tem picos altos. Cada valor foi
    // conferido em duas medições seguidas (uma medição isolada do JX10 saiu
    // 10 dB fora e não se repetiu).
    switch (kind)
    {
        case NativeKind::organ:   return 3.0f;
        case NativeKind::reeds:   return 4.0f;
        case NativeKind::mdaDx10: return 4.0f;
        case NativeKind::mdaJx10: return -4.0f;
        case NativeKind::zyn:     return -3.0f;
        case NativeKind::synth2:  return -3.0f;
        default:                  return 0.0f;
    }
}

bool NativeProcessor::handlesMidiVolumeFor (NativeKind kind) noexcept
{
    switch (kind)
    {
        case NativeKind::mdaPiano:
        case NativeKind::mdaDx10:
        case NativeKind::mdaJx10:
        case NativeKind::zyn:
        case NativeKind::sgm:
            return false;
        default:
            return true;
    }
}

void NativeProcessor::processBlock (juce::AudioBuffer<float>& buffer, juce::MidiBuffer& midi)
{
    // CC7 (volume do canal) na curva quadrática do General MIDI, para os nativos
    // que não tratam o CC7 sozinhos. mda Piano/DX10/JX10 e Zyn já respondem ao
    // CC7 (medido: aplicar aqui também abaixava em dobro) e ficam de fora.
    // Lido antes do render, que consome o MIDI.
    if (handlesMidiVolume)
        for (const auto metadata : midi)
        {
            const auto message = metadata.getMessage();
            if (message.isController() && message.getControllerNumber() == 7)
            {
                const float value = (float) message.getControllerValue() / 127.0f;
                midiVolumeTarget = value * value;
            }
        }

    renderBlock (buffer, midi);

    // Rampa dentro do bloco: mexer no slider não estala.
    const float start = midiVolumeCurrent * levelTrimGain;
    const float end = midiVolumeTarget * levelTrimGain;
    midiVolumeCurrent = midiVolumeTarget;
    if (start != 1.0f || end != 1.0f)
    {
        if (start == end)
            buffer.applyGain (end);
        else
            for (int channel = 0; channel < buffer.getNumChannels(); ++channel)
                buffer.applyGainRamp (channel, 0, buffer.getNumSamples(), start, end);
    }
    if (usesOutputPeakControl)
        controlOutputPeaks (buffer);
}

void NativeProcessor::controlOutputPeaks (juce::AudioBuffer<float>& buffer) noexcept
{
    // Medido em 30/12 (acorde de 5 notas, velocity 100, scripts/measure-levels.js):
    // o limitador de saída cortava até 9 dB no Piano, 14 dB num preset do Zyn e
    // 2 a 4 dB no DX10, Synth2 e SGM. Compressão 5:1 só acima de -8 dBFS, com
    // ataque de 1,5 ms: o som normal (RMS perto de -20 dBFS) não muda; os picos
    // chegam ao limitador já domados, sem bombear.
    constexpr float kThreshold = 0.4f;     // -8 dBFS
    constexpr float kSlope = 1.0f - 1.0f / 5.0f;
    const int channels = juce::jmin (2, buffer.getNumChannels());
    const int samples = buffer.getNumSamples();
    if (channels <= 0 || samples <= 0 || peakAttack <= 0.0f)
        return;
    auto* left = buffer.getWritePointer (0);
    auto* right = channels > 1 ? buffer.getWritePointer (1) : nullptr;
    for (int i = 0; i < samples; ++i)
    {
        const float l = left[i];
        const float r = right != nullptr ? right[i] : l;
        const float level = juce::jmax (std::abs (l), std::abs (r));
        peakEnvelope += (level - peakEnvelope) * (level > peakEnvelope ? peakAttack : peakRelease);
        if (peakEnvelope <= kThreshold)
            continue;
        const float overDb = juce::Decibels::gainToDecibels (peakEnvelope / kThreshold);
        const float gain = juce::Decibels::decibelsToGain (-overDb * kSlope);
        left[i] = l * gain;
        if (right != nullptr)
            right[i] = r * gain;
    }
    // Silêncio/denormais não podem prender o envelope.
    if (! std::isfinite (peakEnvelope))
        peakEnvelope = 0.0f;
}

void NativeProcessor::controlRhodesPeaks (juce::AudioBuffer<float>& buffer) noexcept
{
    // Medido em 30/12 (acorde de 5 notas, velocity 127): pico de 2,2 antes,
    // com o limitador de saída cortando 7,8 dB. Corte fixo de 4 dB e
    // compressão 5:1 acima de -8 dBFS só nos picos.
    constexpr float kTrim = 0.631f;        // -4 dB
    constexpr float kThreshold = 0.4f;     // -8 dBFS
    constexpr float kSlope = 1.0f - 1.0f / 5.0f;
    const int channels = juce::jmin (2, buffer.getNumChannels());
    const int samples = buffer.getNumSamples();
    if (channels <= 0 || samples <= 0 || rhodesAttack <= 0.0f)
        return;
    auto* left = buffer.getWritePointer (0);
    auto* right = channels > 1 ? buffer.getWritePointer (1) : nullptr;
    for (int i = 0; i < samples; ++i)
    {
        float l = left[i] * kTrim;
        float r = right != nullptr ? right[i] * kTrim : l;
        const float level = juce::jmax (std::abs (l), std::abs (r));
        rhodesEnvelope += (level - rhodesEnvelope) * (level > rhodesEnvelope ? rhodesAttack : rhodesRelease);
        float gain = 1.0f;
        if (rhodesEnvelope > kThreshold)
        {
            const float overDb = juce::Decibels::gainToDecibels (rhodesEnvelope / kThreshold);
            gain = juce::Decibels::decibelsToGain (-overDb * kSlope);
        }
        left[i] = l * gain;
        if (right != nullptr)
            right[i] = r * gain;
    }
}

void NativeProcessor::renderWurli (juce::AudioBuffer<float>& buffer, juce::MidiBuffer& midi)
{
    if (wurli == nullptr)
    {
        buffer.clear();
        midi.clear();
        return;
    }

    WurliParameters wurly;
    wurly.volume = parameter ("wurly_volume") / 100.0f;
    wurly.tremolo = parameter ("wurly_tremolo") / 100.0f;
    wurly.speaker = parameter ("wurly_speaker") / 100.0f;
    wurly.mlp = parameter ("wurly_mlp") > 0.5f;
    wurly.hammer = parameter ("wurly_hammer");
    wurly.damper = parameter ("wurly_damper");
    wurly.reedTrim = parameter ("wurly_reed_trim");
    wurly.noise = parameter ("wurly_noise") > 0.5f;
    wurly.noiseGain = parameter ("wurly_noise_gain") / 100.0f;

    wurli->setParameters (wurly);
    wurli->process (buffer, midi);
}

void NativeProcessor::renderBlock (juce::AudioBuffer<float>& buffer, juce::MidiBuffer& midi)
{
    juce::ScopedNoDenormals noDenormals;

    // D3/D4: pads + sequenciador. O MIDI do teclado e os passos do sequenciador
    // são aplicados na amostra exata, com um array fixo (sem alocar).
    if (kind == NativeKind::drums)
    {
        buffer.clear();
        const int numSamples = buffer.getNumSamples();
        if (drumKit == nullptr || numSamples <= 0)
        {
            midi.clear();
            return;
        }

        drumKit->beginBlock();
        int inputCount = 0;
        for (const auto metadata : midi)
        {
            if (inputCount >= (int) drumInputEvents.size())
                break;

            const auto message = metadata.getMessage();
            if (message.isSysEx())
                continue; // sysex pode alocar ao copiar; o drums não o usa

            auto& event = drumInputEvents[(size_t) inputCount];
            event.position = juce::jlimit (0, numSamples, metadata.samplePosition);
            event.message = message;
            ++inputCount;
        }
        midi.clear();

        const int sequenceCount = drumSequencer != nullptr
            ? drumSequencer->process (numSamples)
            : 0;
        const auto* sequenceEvents = sequenceCount > 0 ? drumSequencer->getEvents() : nullptr;

        int inputIndex = 0;
        int sequenceIndex = 0;
        int position = 0;

        while (inputIndex < inputCount || sequenceIndex < sequenceCount)
        {
            const int nextInput = inputIndex < inputCount
                ? drumInputEvents[(size_t) inputIndex].position
                : numSamples;
            const int nextSequence = sequenceIndex < sequenceCount
                ? sequenceEvents[sequenceIndex].sampleOffset
                : numSamples;
            const int next = juce::jmin (nextInput, nextSequence);

            if (next > position)
            {
                drumKit->render (buffer, position, next - position);
                position = next;
            }

            while (inputIndex < inputCount
                   && drumInputEvents[(size_t) inputIndex].position == next)
            {
                const auto& message = drumInputEvents[(size_t) inputIndex].message;
                if (message.isNoteOn())
                    drumKit->noteOn (message.getNoteNumber(),
                                     (float) message.getVelocity() / 127.0f);
                else if (message.isAllNotesOff() || message.isAllSoundOff())
                    drumKit->allNotesOff();
                ++inputIndex;
            }

            while (sequenceIndex < sequenceCount
                   && sequenceEvents[sequenceIndex].sampleOffset == next)
            {
                const auto& event = sequenceEvents[sequenceIndex];
                drumKit->noteOn (36 + event.pad, (float) event.velocity / 127.0f);
                ++sequenceIndex;
            }
        }

        if (position < numSamples)
            drumKit->render (buffer, position, numSamples - position);
        return;
    }

    if (kind == NativeKind::synth2)
    {
        processSynth2 (buffer, midi);
        return;
    }

    if (delegatedProcessor)
    {
        buffer.clear();

        // Program Change vai para a thread de mensagens (ver delegatedPendingProgram).
        // Só nos que o tratavam dentro do processBlock (Dexed, DX10, JX10); o Zyn e o
        // mda Piano o ignoram e continuam assim. Lê o status direto dos bytes:
        // montar um MidiMessage de sysex alocaria.
        const bool deferProgramChange = kind == NativeKind::dexed
                                     || kind == NativeKind::mdaDx10
                                     || kind == NativeKind::mdaJx10;
        bool hasProgramChange = false;
        if (deferProgramChange)
            for (const auto metadata : midi)
                if (metadata.numBytes == 2 && (metadata.data[0] & 0xf0) == 0xc0)
                {
                    hasProgramChange = true;
                    break;
                }

        if (hasProgramChange)
        {
            delegatedMidi.clear();
            for (const auto metadata : midi)
            {
                if (metadata.numBytes == 2 && (metadata.data[0] & 0xf0) == 0xc0)
                    delegatedPendingProgram.store (metadata.data[1] & 0x7f, std::memory_order_relaxed);
                else
                    delegatedMidi.addEvent (metadata.data, metadata.numBytes, metadata.samplePosition);
            }
            midi.swapWith (delegatedMidi);
            triggerAsyncUpdate();
        }

        delegatedProcessor->processBlock (buffer, midi);
        return;
    }

    buffer.clear();

    if (kind == NativeKind::tines)
    {
        if (mdaEPiano == nullptr)
        {
            midi.clear();
            return;
        }

        // Preseter Rhodes: o modelo escolhe o motor. Na troca, o que parou de
        // tocar é zerado (nada de nota presa ao voltar para ele).
        const int model = parameter ("rhodes_model") >= 0.5f && wurli != nullptr ? 1 : 0;
        if (model != lastRhodesModel)
        {
            if (lastRhodesModel == 0)
                mdaEPiano->reset();
            else if (lastRhodesModel == 1 && wurli != nullptr)
                wurli->silence(); // reset() roda 0,6 s de warm-up: travava o áudio na troca
            lastRhodesModel = model;
        }

        if (model == 1)
        {
            renderWurli (buffer, midi);
            // O mesmo ganho que o Preseter Wurly tinha (levelTrimDb: +4 dB).
            buffer.applyGain (juce::Decibels::decibelsToGain (4.0f));
            return;
        }

        MdaEPianoParameters mda;
        mda.decay = parameter ("tines_decay");
        mda.release = parameter ("tines_release");
        mda.hardness = parameter ("tines_hardness");
        mda.treble = parameter ("tines_treble");
        mda.modulation = parameter ("tines_modulation");

        // Se o controle de Modulation da janela mudou, ele volta a mandar.
        if (std::abs (mda.modulation - lastTinesModulation) > 1.0e-4f)
        {
            lastTinesModulation = mda.modulation;
            mdaEPiano->clearModWheelOverride();
        }
        mda.lfoRate = parameter ("tines_lfo_rate");
        mda.velocity = parameter ("tines_velocity");
        mda.stereo = parameter ("tines_stereo");
        mda.polyphony = parameter ("tines_polyphony");
        mda.fine = parameter ("tines_fine");
        mda.random = parameter ("tines_random");
        mda.overdrive = parameter ("tines_overdrive");
        mda.volume = parameter ("tines_volume");

        mdaEPiano->setParameters (mda);
        mdaEPiano->process (buffer, midi);

        buffer.applyGain (parameter ("tines_gain"));
        controlRhodesPeaks (buffer);
        return;
    }

    if (kind == NativeKind::reeds)
    {
        renderWurli (buffer, midi);
        return;
    }


    if (kind == NativeKind::organ)
    {
        if (setBfree == nullptr)
        {
            midi.clear();
            return;
        }

        organEventCount = 0;

        for (const auto metadata : midi)
        {
            const auto message = metadata.getMessage();

            if (message.isAllNotesOff() || message.isAllSoundOff())
            {
                setBfree->panic();
                continue;
            }

            // Pedal de expressão (CC11) e reset de controladores (CC121): o
            // swell do setBfree recebe o knob de volume vezes o pedal.
            if (message.isController() && message.getControllerNumber() == 11)
            {
                organExpression = (float) message.getControllerValue() / 127.0f;
                continue;
            }
            if (message.isResetAllControllers())
            {
                organExpression = 1.0f;
                continue;
            }

            SetBfreeMidiEvent event;
            event.samplePosition = metadata.samplePosition;
            event.size = 3;

            if (message.isNoteOn())
            {
                event.data[0] = 0x90; // canal 0 = manual superior
                event.data[1] = (std::uint8_t) juce::jlimit (0, 127, message.getNoteNumber());
                event.data[2] = (std::uint8_t) juce::jlimit (1, 127, (int) message.getVelocity());
            }
            else if (message.isNoteOff())
            {
                event.data[0] = 0x80;
                event.data[1] = (std::uint8_t) juce::jlimit (0, 127, message.getNoteNumber());
                event.data[2] = 0;
            }
            else if (message.isController() && message.getControllerNumber() == 1)
            {
                // CC1 (modulação) = "rotary.speed-preset" no setBfree:
                // 0..42 lento, 43..85 parado, 86..127 rápido.
                event.data[0] = 0xB0; // canal 0
                event.data[1] = 1;
                event.data[2] = (std::uint8_t) juce::jlimit (0, 127,
                                                            message.getControllerValue());
            }
            else
            {
                continue;
            }

            if (organEventCount < (int) organEvents.size())
                organEvents[(size_t) organEventCount++] = event;
        }

        midi.clear();
        updateOrganParameters();

        auto* left = buffer.getWritePointer (0);
        const int numSamples = buffer.getNumSamples();

        if (buffer.getNumChannels() > 1)
        {
            setBfree->process (left, buffer.getWritePointer (1), numSamples,
                               organEvents.data(), organEventCount);
        }
        else
        {
            if (organScratch.getNumSamples() < numSamples)
                organScratch.setSize (1, numSamples, false, false, true);

            setBfree->process (left, organScratch.getWritePointer (0), numSamples,
                               organEvents.data(), organEventCount);
        }

        // Rampa de ganho entre blocos para o knob de overdrive não estalar.
        const float targetGain = SetBfreeOrgan::outputTrim (parameter ("organ_overdrive"));
        const float step = (targetGain - organOutputGain) / (float) juce::jmax (1, numSamples);

        for (int channel = 0; channel < buffer.getNumChannels(); ++channel)
        {
            auto* data = buffer.getWritePointer (channel);
            float gain = organOutputGain;

            for (int sample = 0; sample < numSamples; ++sample)
            {
                gain += step;
                data[sample] *= gain;
            }
        }

        organOutputGain = targetGain;
        processOrganStudio (buffer);
        for (int channel = 0; channel < buffer.getNumChannels(); ++channel)
        {
            auto* data = buffer.getWritePointer (channel);
            for (int sample = 0; sample < numSamples; ++sample)
                data[sample] = juce::jlimit (-1.0f, 1.0f, data[sample]);
        }

        const int midiLeslie = setBfree->takePendingLeslieMode();
        if (midiLeslie >= 0)
        {
            pendingLeslieFromMidi.store (midiLeslie);
            triggerAsyncUpdate();
        }
        return;
    }

    for (const auto metadata : midi)
    {
        const auto message = metadata.getMessage();
        if (message.isNoteOn())
            startNote (message.getNoteNumber(), message.getFloatVelocity());
        else if (message.isNoteOff())
            stopNote (message.getNoteNumber());
        else if (message.isAllNotesOff() || message.isAllSoundOff())
            for (auto& voice : voices)
                voice.released = true;
        else if (message.isController() && message.getControllerNumber() == 1)
            modWheel = juce::jlimit (0.0f, 1.0f, (float) message.getControllerValue() / 127.0f);
    }
    midi.clear();

    renderModal (buffer, buffer.getNumSamples());
}

void NativeProcessor::processSynth2 (juce::AudioBuffer<float>& buffer, juce::MidiBuffer& midi)
{
    buffer.clear();

    if (synth2 == nullptr)
    {
        midi.clear();
        return;
    }

    const int numSamples = buffer.getNumSamples();
    auto* left = buffer.getNumChannels() > 0 ? buffer.getWritePointer (0) : nullptr;
    auto* right = buffer.getNumChannels() > 1 ? buffer.getWritePointer (1) : nullptr;

    if (left == nullptr)
    {
        midi.clear();
        return;
    }

    /* O AudioProcessorGraph zera o playhead dos nós, então o tempo vem do
       relógio mestre do motor (BPM do app). Playhead só como reserva. */
    if (masterClock != nullptr)
    {
        synth2->setTransport (juce::jlimit (20.0, 300.0, masterClock->tempoAtBlockStart()),
                              masterClock->ppqAtBlockStart(),
                              masterClock->isPlayingAtBlockStart());
    }
    else if (auto* head = getPlayHead())
    {
        if (auto position = head->getPosition())
            synth2->setTransport (position->getBpm().orFallback (120.0),
                                  position->getPpqPosition().orFallback (0.0),
                                  position->getIsPlaying());
    }

    const bool force = synth2ForceParams.exchange (false, std::memory_order_relaxed);
    if (synth2PatchReload.exchange (false, std::memory_order_relaxed))
        synth2->requestPatchReload();

    synth2->beginPatchIfNeeded();

    for (int i = 0; i < kSynth2ParamCount; ++i)
    {
        const auto& info = oxo::s2::kParams[(size_t) i];
        const int value = juce::jlimit (info.min, info.max,
                                        juce::roundToInt (parameter (info.key)));
        if (force || value != synth2Values[(size_t) i])
        {
            synth2->setParam (i, value);
            synth2Values[(size_t) i] = value;
        }
    }

    const int volume = juce::jlimit (0, 127, juce::roundToInt (parameter ("volume")));
    if (force || volume != synth2Volume)
    {
        synth2->setVolume (volume);
        synth2Volume = volume;
    }

    synth2->beginBlock (numSamples);

    int pos = 0;
    for (const auto metadata : midi)
    {
        const auto message = metadata.getMessage();
        int at = juce::jlimit (pos, numSamples, metadata.samplePosition);
        if (message.isNoteOnOrOff())
            at &= ~15; // o original inicia/encerra notas no começo do sub-bloco de 16 samples
        at = juce::jlimit (pos, numSamples, at);

        if (at > pos)
        {
            synth2->render (left + pos, right != nullptr ? right + pos : nullptr, at - pos);
            pos = at;
        }

        if (message.isNoteOn())
            synth2->noteOn (message.getNoteNumber(), juce::jlimit (1, 127, (int) message.getVelocity()));
        else if (message.isNoteOff())
            synth2->noteOff (message.getNoteNumber());
        else if (message.isPitchWheel())
            synth2->pitchBend (message.getPitchWheelValue());
        else if (message.isController())
            synth2->controlChange (message.getControllerNumber(), message.getControllerValue());
        else if (message.isChannelPressure())
            synth2->channelPressure (message.getChannelPressureValue());
        else if (message.isProgramChange())
        {
            synth2PendingProgram.store (message.getProgramChangeNumber(), std::memory_order_relaxed);
            triggerAsyncUpdate();
        }
        else if (message.isAllNotesOff())
            synth2->allNotesOff (false);
        else if (message.isAllSoundOff())
            synth2->panic();
    }

    if (pos < numSamples)
        synth2->render (left + pos, right != nullptr ? right + pos : nullptr, numSamples - pos);

    midi.clear();
}

void NativeProcessor::handleAsyncUpdate()
{
    if (delegatedProcessor)
    {
        const int program = delegatedPendingProgram.exchange (-1, std::memory_order_relaxed);
        if (program >= 0)
            applyProgram (program); // o mesmo caminho do comando setProgram do app
        return;
    }

    if (kind == NativeKind::synth2)
    {
        const int program = synth2PendingProgram.exchange (-1, std::memory_order_relaxed);
        if (program >= 0)
        {
            applyProgram (program);
            synth2PatchReload.store (true, std::memory_order_relaxed);
        }
        return;
    }

    const int mode = pendingLeslieFromMidi.exchange (-1);
    if (mode < 0 || kind != NativeKind::organ)
        return;

    // Reflete o CC1 na UI (botões do Leslie). Roda na thread de mensagens.
    lastLeslieParam.store (mode);
    setParameterValue ("organ_leslie", (float) mode);
}

void NativeProcessor::prepareOrganStudio (double rate, int block)
{
    using Coefs = juce::dsp::IIR::Coefficients<float>;
    const auto low = Coefs::makeLowShelf (rate, 110.0, 0.7, juce::Decibels::decibelsToGain (kOrganLowShelfDb));
    const auto mud = Coefs::makePeakFilter (rate, 380.0, 0.8, juce::Decibels::decibelsToGain (kOrganMudDb));
    const auto presence = Coefs::makeHighShelf (rate, 2600.0, 0.7, juce::Decibels::decibelsToGain (kOrganPresenceDb));
    const auto air = Coefs::makeLowPass (rate, juce::jmin (13000.0, rate * 0.45), 0.707);
    for (int channel = 0; channel < 2; ++channel)
    {
        organLowShelf[(size_t) channel].coefficients = low;
        organMudCut[(size_t) channel].coefficients = mud;
        organPresence[(size_t) channel].coefficients = presence;
        organAirCut[(size_t) channel].coefficients = air;
        organLowShelf[(size_t) channel].reset();
        organMudCut[(size_t) channel].reset();
        organPresence[(size_t) channel].reset();
        organAirCut[(size_t) channel].reset();
    }

    const juce::dsp::ProcessSpec spec { rate, (juce::uint32) juce::jmax (1, block), 2 };
    organGlue.prepare (spec);
    organGlue.setThreshold (-20.0f);
    organGlue.setRatio (2.0f);
    organGlue.setAttack (15.0f);
    organGlue.setRelease (160.0f);

    organRoom.setSampleRate (rate);
    juce::Reverb::Parameters room;
    room.roomSize = 0.55f;
    room.damping = 0.5f;
    room.wetLevel = 1.0f;
    room.dryLevel = 0.0f;
    room.width = 1.0f;
    organRoom.setParameters (room);
    organRoom.reset();
    organRoomBuffer.setSize (2, juce::jmax (1, block) * 2, false, false, true);
    organRoomMix.reset (rate, 0.05);
    organRoomMix.setCurrentAndTargetValue (parameter ("organ_reverb"));
}

void NativeProcessor::processOrganStudio (juce::AudioBuffer<float>& buffer) noexcept
{
    const int numSamples = buffer.getNumSamples();
    if (buffer.getNumChannels() < 2 || numSamples <= 0)
        return;
    auto* left = buffer.getWritePointer (0);
    auto* right = buffer.getWritePointer (1);

    // Centro cheio: os lados da Leslie voltam para perto do centro.
    for (int i = 0; i < numSamples; ++i)
    {
        const float mid = 0.5f * (left[i] + right[i]);
        const float side = 0.5f * (left[i] - right[i]) * kOrganSideGain;
        left[i] = (mid + side) * kOrganStudioTrim;
        right[i] = (mid - side) * kOrganStudioTrim;
    }

    for (int channel = 0; channel < 2; ++channel)
    {
        auto* data = buffer.getWritePointer (channel);
        auto& lowShelf = organLowShelf[(size_t) channel];
        auto& mud = organMudCut[(size_t) channel];
        auto& presence = organPresence[(size_t) channel];
        auto& air = organAirCut[(size_t) channel];
        for (int i = 0; i < numSamples; ++i)
            data[i] = air.processSample (presence.processSample (mud.processSample (lowShelf.processSample (data[i]))));
    }

    {
        juce::dsp::AudioBlock<float> block (buffer.getArrayOfWritePointers(), 2, (size_t) numSamples);
        organGlue.process (juce::dsp::ProcessContextReplacing<float> (block));
    }

    organRoomMix.setTargetValue (parameter ("organ_reverb"));
    if (numSamples > organRoomBuffer.getNumSamples())
        return;
    auto* wetL = organRoomBuffer.getWritePointer (0);
    auto* wetR = organRoomBuffer.getWritePointer (1);
    std::memcpy (wetL, left, sizeof (float) * (size_t) numSamples);
    std::memcpy (wetR, right, sizeof (float) * (size_t) numSamples);
    organRoom.processStereo (wetL, wetR, numSamples);
    for (int i = 0; i < numSamples; ++i)
    {
        const float mix = kOrganRoomGain * organRoomMix.getNextValue();
        left[i] += mix * wetL[i];
        right[i] += mix * wetR[i];
    }
}

void NativeProcessor::updateOrganParameters()
{
    if (setBfree == nullptr)
        return;

    const std::array<int, 9> drawbars { {
        (int) std::lround (parameter ("organ_drawbar_16")),
        (int) std::lround (parameter ("organ_drawbar_513")),
        (int) std::lround (parameter ("organ_drawbar_8")),
        (int) std::lround (parameter ("organ_drawbar_4")),
        (int) std::lround (parameter ("organ_drawbar_223")),
        (int) std::lround (parameter ("organ_drawbar_2")),
        (int) std::lround (parameter ("organ_drawbar_135")),
        (int) std::lround (parameter ("organ_drawbar_113")),
        (int) std::lround (parameter ("organ_drawbar_1")),
    } };

    setBfree->setDrawbars (drawbars);

    setBfree->setPercussion (parameter ("organ_percussion") > 0.01f,
                             parameter ("organ_perc_volume") < 0.5f,
                             parameter ("organ_perc_decay") >= 0.5f,
                             parameter ("organ_perc_harmonic") >= 0.5f);

    setBfree->setVibrato ((int) std::lround (parameter ("organ_vibrato")));

    // Só reaplica quando o controle da janela muda: assim o CC1 (modulação)
    // pode assumir a velocidade do Leslie sem ser sobrescrito a cada bloco.
    const int leslieParam = (int) std::lround (parameter ("organ_leslie"));
    if (leslieParam != lastLeslieParam.load())
    {
        lastLeslieParam.store (leslieParam);
        setBfree->setLeslie (leslieParam);
    }

    setBfree->setOverdrive (parameter ("organ_overdrive"));
    // O reverb do setBfree (antes da Leslie) fica desligado: "Reverb" agora é a
    // sala estéreo depois dos microfones (processOrganStudio).
    setBfree->setReverb (0.0f);
    setBfree->setKeyClick (parameter ("organ_key_click"));

    SetBfreeRotaryTone rotary;
    rotary.leak = parameter ("organ_rotary_leak");
    rotary.filterAType = (int) std::lround (parameter ("organ_horn_eq_a_type"));
    rotary.filterAFreq = parameter ("organ_horn_eq_a_hz");
    rotary.filterAQ = parameter ("organ_horn_eq_a_q");
    rotary.filterAGainDb = parameter ("organ_horn_eq_a_gain");
    rotary.filterBType = (int) std::lround (parameter ("organ_horn_eq_b_type"));
    rotary.filterBFreq = parameter ("organ_horn_eq_b_hz");
    rotary.filterBQ = parameter ("organ_horn_eq_b_q");
    rotary.filterBGainDb = parameter ("organ_horn_eq_b_gain");
    setBfree->setRotaryTone (rotary);

    setBfree->setVolume (parameter ("organ_volume") * organExpression);
}

void NativeProcessor::renderModal (juce::AudioBuffer<float>& buffer, int numSamples)
{
    // Renderização do Preseter Reeds (o Tines usa o MDA ePiano em processBlock).
    const float gain = parameter ("reeds_gain");
    const float volume = parameter ("reeds_volume");
    const float tone = parameter ("reeds_tone");
    const float bell = parameter ("reeds_hammer");
    const float bark = parameter ("reeds_bark");
    const float tremRate = parameter ("reeds_trem_rate");
    const float tremDepth = parameter ("reeds_trem_depth");
    const float tremMode = parameter ("reeds_trem_mode");
    const float velocityAmount = parameter ("reeds_velocity");

    // CC1 (modulação) controla a profundidade do tremolo. Se o controle da
    // janela estiver em zero, o CC1 ainda consegue ativar até 50%.
    float effectiveDepth = tremDepth;
    if (modWheel >= 0.0f)
        effectiveDepth = modWheel * juce::jmax (tremDepth, 0.5f);
    effectiveDepth = juce::jlimit (0.0f, 1.0f, effectiveDepth);

    if (! tremoloDepthInitialized)
    {
        tremoloDepthSmoothed = effectiveDepth;
        tremoloDepthInitialized = true;
    }

    const float depthSmoothing = 1.0f - std::exp (-1.0f / (0.03f * (float) sampleRate));
    const double* ratios = kReedRatios;
    const double* amps = kReedAmps;
    const double* decays = kReedDecay;
    const double releaseCoeff = std::exp (-1.0 / (0.16 * sampleRate));
    const double tremIncrement = kTwoPi * juce::jlimit (0.0f, 10.0f, tremRate) / sampleRate;
    const float toneCoeff = 0.015f + tone * 0.55f;
    const float barkDrive = 1.0f + bark * 8.0f;

    auto* left = buffer.getWritePointer (0);
    auto* right = buffer.getNumChannels() > 1 ? buffer.getWritePointer (1) : left;

    for (int sample = 0; sample < numSamples; ++sample)
    {
        float mixL = 0.0f;
        float mixR = 0.0f;

        tremoloDepthSmoothed += depthSmoothing * (effectiveDepth - tremoloDepthSmoothed);

        const float lfo = std::sin ((float) tremoloPhase);
        tremoloPhase += tremIncrement;
        if (tremoloPhase > kTwoPi) tremoloPhase -= kTwoPi;

        const float depth = tremoloDepthSmoothed;
        float tremoloL = 1.0f - depth * 0.5f * (1.0f + lfo);
        float tremoloR = tremoloL;

        if (tremMode > 0.5f) // auto-pan
            tremoloR = 1.0f - depth * 0.5f * (1.0f - lfo);

        for (auto& voice : voices)
        {
            if (! voice.active) continue;
            if (voice.released)
            {
                voice.envelope *= (float) releaseCoeff;
                if (voice.envelope < 0.0001f)
                {
                    voice.active = false;
                    continue;
                }
            }

            double value = 0.0;
            for (int mode = 0; mode < 4; ++mode)
            {
                const double amp = amps[mode] * (mode == 0 ? 1.0 : 0.8);
                value += amp * voice.modeEnvelope[(size_t) mode] * std::sin (voice.modePhase[(size_t) mode]);
                voice.modePhase[(size_t) mode] += kTwoPi * voice.frequency * ratios[mode] / sampleRate;
                if (voice.modePhase[(size_t) mode] > kTwoPi) voice.modePhase[(size_t) mode] -= kTwoPi;
                voice.modeEnvelope[(size_t) mode] *= (float) decays[mode];
            }

            if (voice.clickEnvelope > 0.0001f)
            {
                value += (random.nextFloat() * 2.0f - 1.0f) * voice.clickEnvelope * 0.22;
                voice.clickEnvelope *= 0.9985f;
            }

            float driven = std::tanh ((float) value * barkDrive) / barkDrive * 1.6f;
            toneStateL += toneCoeff * (driven - toneStateL);
            toneStateR = toneStateL;
            const float velocityGain = juce::jmap (voice.velocity, 0.25f, 1.0f, 1.0f - velocityAmount * 0.5f, 1.0f);
            driven = toneStateL * voice.envelope * volume * gain * velocityGain;
            mixL += driven * tremoloL * (1.0f - voice.pan);
            mixR += driven * tremoloR * (1.0f + voice.pan);
            voice.age += 1.0;
        }

        left[sample] = juce::jlimit (-1.0f, 1.0f, mixL * 0.8f);
        if (right != left)
            right[sample] = juce::jlimit (-1.0f, 1.0f, mixR * 0.8f);
    }
}

int NativeProcessor::getNumPrograms()
{
    if (delegatedProcessor) return delegatedProcessor->getNumPrograms();
    if (kind == NativeKind::synth2)
        return synth2Programs.empty() ? 1 : (int) synth2Programs.size();
    if (kind == NativeKind::drums) return 1; // D2: "Kit vazio"; os kits entram na D3/D8.
    if (kind == NativeKind::organ) return 8;
    if (kind == NativeKind::tines) return 8; // Preseter Rhodes: 4 Rhodes + 4 Wurlitzer
    return 4;
}

int NativeProcessor::getCurrentProgram()
{
    if (delegatedProcessor) return delegatedProcessor->getCurrentProgram();
    return currentProgram;
}

void NativeProcessor::setCurrentProgram (int index)
{
    setCurrentProgramChecked (index);
}

bool NativeProcessor::setCurrentProgramChecked (int index)
{
    const int count = juce::jmax (1, getNumPrograms());
    const int target = juce::jlimit (0, count - 1, index);

    if (delegatedProcessor)
    {
        delegatedProcessor->setCurrentProgram (target);
        currentProgram = delegatedProcessor->getCurrentProgram();
        return currentProgram == target;
    }

    applyProgram (target);
    return currentProgram == target;
}

void NativeProcessor::applyProgram (int index)
{
    if (delegatedProcessor)
    {
        const int count = juce::jmax (1, delegatedProcessor->getNumPrograms());
        currentProgram = juce::jlimit (0, count - 1, index);
        delegatedProcessor->setCurrentProgram (currentProgram);
        return;
    }

    // Troca de programa é "carregar o som programado": primeiro devolve todos os
    // controles ao padrão e só depois aplica o que o programa define. Antes, os
    // parâmetros que o programa não escrevia ficavam com o ajuste do anterior
    // (no órgão, no tines, no Wurli e no Zyn).
    resetParametersToDefaults();

    if (kind == NativeKind::synth2)
    {
        currentProgram = juce::jlimit (0, getNumPrograms() - 1, index);
        const Synth2PatchValues& source = synth2Programs.empty()
            ? oxo::s2::kInitPatchValues
            : synth2Programs[(size_t) currentProgram].values;

        for (int i = 0; i < oxo::s2::kParamCount; ++i)
            setParameterValue (oxo::s2::kParams[(size_t) i].key, (float) source[(size_t) i]);

        const auto name = synth2Programs.empty()
            ? juce::String ("INIT")
            : synth2Programs[(size_t) currentProgram].name;
        apvts.state.setProperty ("synth2PatchName", name, nullptr);
        synth2ForceParams.store (true, std::memory_order_relaxed);
        return;
    }

    // D2: o Preseter Drums ainda não tem kits; mantém um programa vazio.
    if (kind == NativeKind::drums)
    {
        currentProgram = 0;
        return;
    }

    currentProgram = juce::jlimit (0, getNumPrograms() - 1, index);
    const auto setDrawbars = [this] (std::array<float, 9> values)
    {
        const char* ids[9] = {
            "organ_drawbar_16", "organ_drawbar_513", "organ_drawbar_8", "organ_drawbar_4",
            "organ_drawbar_223", "organ_drawbar_2", "organ_drawbar_135", "organ_drawbar_113",
            "organ_drawbar_1",
        };
        for (int i = 0; i < 9; ++i)
            setParameterValue (ids[i], values[(size_t) i]);
    };

    if (kind == NativeKind::organ)
    {
        // Todos os campos são definidos para um preset não herdar nada do anterior.
        // Só o Rock tem overdrive; o "Rock limpo" é o mesmo registro sem drive.
        struct OrganProgram
        {
            std::array<float, 9> drawbars;
            float percussion, percVolume, percDecay, percHarmonic;
            float vibrato, chorus, overdrive, leslie, reverb, keyClick;
        };
        static const OrganProgram programs[] = {
            // drawbars                         perc  pVol  pDec  pHar  vib  chor  drive lesl  rev   click
            { { 8, 8, 8, 0, 0, 0, 0, 0, 0 },   0.0f, 0.5f, 0.5f, 0.3f, 1, 0.20f, 0.0f, 1, 0.20f, 0.30f }, // Jazz
            { { 8, 8, 8, 8, 8, 8, 8, 8, 8 },   0.5f, 0.65f,0.55f,0.3f, 2, 0.40f, 0.0f, 1, 0.28f, 0.30f }, // Gospel
            { { 8, 8, 8, 8, 0, 0, 0, 0, 0 },   0.4f, 0.5f, 0.5f, 0.3f, 1, 0.25f, 0.5f, 2, 0.18f, 0.35f }, // Rock
            { { 8, 8, 0, 0, 0, 0, 0, 0, 0 },   0.0f, 0.5f, 0.5f, 0.3f, 0, 0.00f, 0.0f, 0, 0.12f, 0.30f }, // Combo
            { { 8, 8, 8, 8, 0, 0, 0, 0, 0 },   0.4f, 0.5f, 0.5f, 0.3f, 1, 0.25f, 0.0f, 1, 0.18f, 0.35f }, // Rock limpo
            { { 8, 3, 8, 0, 0, 0, 0, 0, 0 },   0.0f, 0.5f, 0.5f, 0.3f, 6, 0.30f, 0.0f, 1, 0.30f, 0.15f }, // Balada (C3)
            { { 8, 8, 8, 6, 0, 0, 0, 0, 0 },   0.6f, 0.6f, 0.45f,0.3f, 6, 0.25f, 0.0f, 1, 0.20f, 0.40f }, // Blues (C3)
            { { 8, 6, 8, 8, 6, 6, 0, 4, 4 },   0.0f, 0.5f, 0.5f, 0.3f, 0, 0.00f, 0.0f, 0, 0.45f, 0.10f }, // Igreja
        };
        const auto& program = programs[(size_t) juce::jlimit (0, (int) std::size (programs) - 1, currentProgram)];
        setDrawbars (program.drawbars);
        setParameterValue ("organ_percussion", program.percussion);
        setParameterValue ("organ_perc_volume", program.percVolume);
        setParameterValue ("organ_perc_decay", program.percDecay);
        setParameterValue ("organ_perc_harmonic", program.percHarmonic);
        setParameterValue ("organ_vibrato", program.vibrato);
        setParameterValue ("organ_chorus", program.chorus);
        setParameterValue ("organ_overdrive", program.overdrive);
        setParameterValue ("organ_leslie", program.leslie);
        setParameterValue ("organ_reverb", program.reverb);
        setParameterValue ("organ_key_click", program.keyClick);
        setParameterValue ("organ_volume", 0.82f);
        return;
    }

    if (kind == NativeKind::tines)
    {
        // Presets do MDA ePiano (Autopan, Default, Mellow e Bright).
        struct Program
        {
            float decay, release, hardness, treble, modulation, lfo;
            float velocity, stereo, polyphony, fine, random, overdrive;
        };

        static const Program programs[4] = {
            { 50.0f, 50.0f,   0.0f,   0.0f, 0.25f, 0.65f, 25.0f, 100.0f, 16.0f, 0.0f, 0.246f,  0.0f }, // Suitcase (Autopan)
            { 50.0f, 50.0f,   0.0f,   0.0f, 0.50f, 0.65f, 25.0f, 100.0f, 16.0f, 0.0f, 0.146f,  0.0f }, // Stage (Default)
            { 50.0f, 50.0f, -50.0f, -50.0f, 0.50f, 0.65f, 25.0f, 100.0f, 16.0f, 0.0f, 0.246f,  0.0f }, // Mellow
            { 50.0f, 50.0f,  50.0f,  30.0f, 0.50f, 0.65f, 25.0f, 100.0f, 16.0f, 0.0f, 0.146f, 50.0f }, // Bark (Bright)
        };

        // 4..7: os programas do Wurlitzer (os mesmos do Preseter Wurly).
        if (currentProgram >= 4)
        {
            setParameterValue ("rhodes_model", 1.0f);
            applyWurliProgram (currentProgram - 4);
            return;
        }
        setParameterValue ("rhodes_model", 0.0f);

        const auto& program = programs[juce::jlimit (0, 3, currentProgram)];
        setParameterValue ("tines_gain", 0.8f);
        setParameterValue ("tines_volume", 0.8f);
        setParameterValue ("tines_decay", program.decay);
        setParameterValue ("tines_release", program.release);
        setParameterValue ("tines_hardness", program.hardness);
        setParameterValue ("tines_treble", program.treble);
        setParameterValue ("tines_modulation", program.modulation);
        setParameterValue ("tines_lfo_rate", program.lfo);
        setParameterValue ("tines_velocity", program.velocity);
        setParameterValue ("tines_stereo", program.stereo);
        setParameterValue ("tines_polyphony", program.polyphony);
        setParameterValue ("tines_fine", program.fine);
        setParameterValue ("tines_random", program.random);
        setParameterValue ("tines_overdrive", program.overdrive);
        return;
    }

    applyWurliProgram (currentProgram);
}

void NativeProcessor::applyWurliProgram (int index)
{
    struct Program
    {
        float volume, tremolo, speaker, mlp, hammer, damper, reedTrim, noise, noiseGain;
    };

    static const Program programs[4] = {
        { 80.0f, 50.0f,   0.0f, 0.0f, 1.0f, 1.0f, 17200.0f, 0.0f, 0.0f }, // Clássico
        { 80.0f, 65.0f,  60.0f, 1.0f, 1.0f, 1.0f, 17200.0f, 0.0f, 0.0f }, // Suitcase
        { 80.0f,  0.0f,  30.0f, 0.0f, 1.0f, 1.0f, 17200.0f, 0.0f, 0.0f }, // Stage
        { 90.0f, 25.0f,  50.0f, 0.0f, 1.0f, 1.0f, 17200.0f, 0.0f, 0.0f }, // Bark
    };

    const auto& program = programs[juce::jlimit (0, 3, index)];
    setParameterValue ("wurly_volume", program.volume);
    setParameterValue ("wurly_tremolo", program.tremolo);
    setParameterValue ("wurly_speaker", program.speaker);
    setParameterValue ("wurly_mlp", program.mlp);
    setParameterValue ("wurly_hammer", program.hammer);
    setParameterValue ("wurly_damper", program.damper);
    setParameterValue ("wurly_reed_trim", program.reedTrim);
    setParameterValue ("wurly_noise", program.noise);
    setParameterValue ("wurly_noise_gain", program.noiseGain);
}

const juce::String NativeProcessor::getProgramName (int index)
{
    if (delegatedProcessor)
        return delegatedProcessor->getProgramName (index);
    if (kind == NativeKind::synth2)
    {
        if (synth2Programs.empty())
            return index == 0 ? juce::String ("INIT") : juce::String();
        return juce::isPositiveAndBelow (index, (int) synth2Programs.size())
            ? synth2Programs[(size_t) index].name
            : juce::String();
    }
    if (kind == NativeKind::drums)
        return index == 0 ? juce::String ("Kit vazio") : juce::String();
    if (kind == NativeKind::organ)
    {
        static const char* names[] = { "Jazz", "Gospel", "Rock", "Combo", "Rock limpo", "Balada", "Blues", "Igreja" };
        return juce::isPositiveAndBelow (index, 8) ? names[index] : juce::String();
    }
    if (kind == NativeKind::tines)
    {
        static const char* names[] = { "Rhodes Suitcase", "Rhodes Stage", "Rhodes Mellow", "Rhodes Bark",
                                       "Wurli Clássico", "Wurli Suitcase", "Wurli Stage", "Wurli Bark" };
        return juce::isPositiveAndBelow (index, 8) ? juce::String::fromUTF8 (names[index]) : juce::String();
    }
    // Os nomes têm acento: converte como UTF-8 (senão chega "ClÃ¡ssico" na tela).
    static const char* names[] = { "Clássico", "Suitcase", "Stage", "Bark" };
    return juce::isPositiveAndBelow (index, 4) ? juce::String::fromUTF8 (names[index]) : juce::String();
}

void NativeProcessor::changeProgramName (int index, const juce::String& newName)
{
    if (delegatedProcessor)
    {
        delegatedProcessor->changeProgramName (index, newName);
        return;
    }
    juce::ignoreUnused (index, newName);
}

void NativeProcessor::getStateInformation (juce::MemoryBlock& destData)
{
    if (delegatedProcessor)
    {
        delegatedProcessor->getStateInformation (destData);
        return;
    }

    if (kind == NativeKind::drums)
    {
        auto state = apvts.copyState();
        state.setProperty ("drumKitPath", drumKitPath, nullptr);
        state.setProperty ("drumKitBank", drumKitBank, nullptr);
        state.setProperty ("drumKitProgram", drumKitProgram, nullptr);
        state.setProperty ("drumPattern", serializeDrumPattern (drumPattern), nullptr);
        state.setProperty ("drumGainDb", juce::roundToInt (drumGainDb * 100.0f), nullptr);

        // Sample próprio por pad (v1.1). Ausente nos estados antigos.
        if (drumKit != nullptr)
        {
            for (int pad = 0; pad < drums::DrumKitEngine::kPadCount; ++pad)
            {
                const auto info = drumKit->getPadSourceInfo (pad);
                if (! info.active)
                    continue;
                const auto suffix = juce::String (pad);
                state.setProperty ("drumPadPath" + suffix, info.path, nullptr);
                state.setProperty ("drumPadBank" + suffix, info.bank, nullptr);
                state.setProperty ("drumPadProgram" + suffix, info.program, nullptr);
                state.setProperty ("drumPadNote" + suffix, info.note, nullptr);
            }
        }

        if (auto xml = state.createXml())
            copyXmlToBinary (*xml, destData);
        return;
    }

    if (auto xml = apvts.copyState().createXml())
        copyXmlToBinary (*xml, destData);
}

void NativeProcessor::setStateInformation (const void* data, int sizeInBytes)
{
    if (delegatedProcessor)
    {
        delegatedProcessor->setStateInformation (data, sizeInBytes);
        return;
    }
    if (auto xml = getXmlFromBinary (data, sizeInBytes))
    {
        auto state = juce::ValueTree::fromXml (*xml);
        if (kind == NativeKind::drums)
        {
            drumKitPath = state.getProperty ("drumKitPath").toString();

            // Atributos de XML viram strings no ValueTree: converte sem perder
            // o número (o `(int) var` de uma string daria 0).
            const auto readInt = [&state] (const juce::Identifier& name, int fallback)
            {
                const auto value = state.getProperty (name);
                if (value.isInt() || value.isDouble())
                    return (int) value;
                if (value.isString())
                    return value.toString().getIntValue();
                return fallback;
            };
            drumKitBank = readInt ("drumKitBank", 128);
            drumKitProgram = readInt ("drumKitProgram", 0);
            drumGainDb = juce::jlimit (-60.0f, 12.0f,
                                       (float) readInt ("drumGainDb", 0) / 100.0f);
            if (drumKit != nullptr)
                drumKit->setOutputGainDb (drumGainDb);

            // Recarrega o kit se o estado aponta para outro arquivo. A troca no
            // DrumKitEngine é segura: as vozes em andamento continuam no kit
            // antigo e as próximas usam o novo.
            if (drumKit != nullptr && drumKitPath.isNotEmpty())
            {
                const juce::File kitFile (drumKitPath);
                if (kitFile.existsAsFile()
                    && (drumKit->getSourcePath() != drumKitPath
                        || drumKit->getBank() != drumKitBank
                        || drumKit->getProgram() != drumKitProgram))
                {
                    juce::String ignored;
                    drumKit->load (kitFile, drumKitBank, drumKitProgram, ignored);
                }
            }

            // Sample próprio por pad (v1.1). O estado antigo não traz as
            // propriedades: nesse caso os pads continuam usando o kit.
            if (drumKit != nullptr)
            {
                for (int pad = 0; pad < drums::DrumKitEngine::kPadCount; ++pad)
                {
                    drumKit->clearPadSource (pad);
                    const auto suffix = juce::String (pad);
                    const auto padPath = state.getProperty ("drumPadPath" + suffix).toString();
                    if (padPath.isEmpty())
                        continue;

                    const juce::File padFile (padPath);
                    if (! padFile.existsAsFile())
                        continue;

                    const int padBank = readInt ("drumPadBank" + suffix, 128);
                    const int padProgram = readInt ("drumPadProgram" + suffix, 0);
                    const int padNote = juce::jlimit (
                        0, 127, readInt ("drumPadNote" + suffix,
                                         drums::DrumKitEngine::kFirstPadNote + pad));
                    juce::String ignored;
                    drumKit->loadPadSource (pad, padFile, padBank, padProgram, padNote, ignored);
                }
            }

            // Padrão (v1). Ausente = estado antigo: mantém o padrão atual (vazio
            // no instrumento novo), sem erro.
            const auto patternText = state.getProperty ("drumPattern").toString();
            drums::DrumPattern restored;
            if (patternText.isNotEmpty() && parseDrumPattern (patternText, restored))
            {
                drumPattern = drums::sanitizedPattern (restored);
                applyDrumPatternPadSettings (drumPattern);
                if (drumSequencer != nullptr)
                    drumSequencer->publishPattern (drumPattern);
            }
        }
        apvts.replaceState (state);
        if (kind == NativeKind::synth2)
        {
            synth2ForceParams.store (true, std::memory_order_relaxed);
            synth2PatchReload.store (true, std::memory_order_relaxed);
        }
    }
}

bool NativeProcessor::loadDrumKit (const juce::File& file, int bank, int program,
                                   juce::String& error)
{
    if (kind != NativeKind::drums || drumKit == nullptr)
        return false;

    if (! drumKit->load (file, bank, program, error))
        return false;

    drumKitPath = file.getFullPathName();
    drumKitBank = bank;
    drumKitProgram = program;
    drumKit->setOutputGainDb (drumGainDb);
    return true;
}

bool NativeProcessor::setDrumPadSource (int pad, const juce::File& file, int bank, int program,
                                        int note, juce::String& error)
{
    if (kind != NativeKind::drums || drumKit == nullptr)
    {
        error = "Este layer nao e um Preseter Drums.";
        return false;
    }
    if (pad < 0 || pad >= drums::DrumKitEngine::kPadCount)
    {
        error = "Pad invalido.";
        return false;
    }
    return drumKit->loadPadSource (pad, file, bank, program, note, error);
}

void NativeProcessor::clearDrumPadSource (int pad)
{
    if (drumKit != nullptr)
        drumKit->clearPadSource (pad);
}

juce::String NativeProcessor::describeDrumKit() const
{
    return drumKit != nullptr ? drumKit->describe() : juce::String();
}

bool NativeProcessor::loadSgmFile (const juce::File& file, juce::String& error)
{
    if (kind != NativeKind::sgm)
    {
        error = "Este instrumento nao e um Preseter SGM.";
        return false;
    }
    if (auto* sgm = dynamic_cast<SgmProcessor*> (delegatedProcessor.get()))
        return sgm->loadSgmFile (file, error);
    error = "Preseter SGM indisponivel.";
    return false;
}

bool NativeProcessor::loadPianoLibrary (const juce::File& file, juce::String& error)
{
    if (auto* piano = dynamic_cast<PianoProcessor*> (delegatedProcessor.get()))
        return piano->loadLibrary (file, error);
    error = "Este instrumento nao e o Preseter Piano.";
    return false;
}

bool NativeProcessor::setPianoLibraryPaths (const juce::StringArray& paths)
{
    if (auto* piano = dynamic_cast<PianoProcessor*> (delegatedProcessor.get()))
    {
        piano->setLibraryPaths (paths);
        return true;
    }
    return false;
}

bool NativeProcessor::waitPianoLoad (int timeoutMs)
{
    if (auto* piano = dynamic_cast<PianoProcessor*> (delegatedProcessor.get()))
        return piano->waitForLoad (timeoutMs);
    return false;
}

juce::var NativeProcessor::describePiano() const
{
    if (auto* piano = dynamic_cast<PianoProcessor*> (delegatedProcessor.get()))
        return piano->describeLibrary();
    return {};
}

juce::var NativeProcessor::describeSgm() const
{
    if (kind != NativeKind::sgm)
        return {};
    if (auto* sgm = dynamic_cast<SgmProcessor*> (delegatedProcessor.get()))
        return sgm->describeSgm();
    return {};
}

bool NativeProcessor::reloadDexedBank()
{
    if (kind != NativeKind::dexed || delegatedProcessor == nullptr)
        return false;
    return native::reloadDexedBank (delegatedProcessor.get());
}

void NativeProcessor::setZynBankDirs (const juce::String& factoryDir, const juce::String& userDir)
{
    if (kind == NativeKind::zyn && delegatedProcessor != nullptr)
        native::setZynBankDirs (delegatedProcessor.get(), factoryDir, userDir);
}

bool NativeProcessor::reloadZynBank()
{
    if (kind != NativeKind::zyn || delegatedProcessor == nullptr)
        return false;
    return native::reloadZynBank (delegatedProcessor.get());
}

juce::var NativeProcessor::describeZynPrograms() const
{
    if (kind != NativeKind::zyn || delegatedProcessor == nullptr)
        return {};
    return native::describeZynPrograms (delegatedProcessor.get());
}

juce::var NativeProcessor::describeZynDiagnostics() const
{
    if (kind != NativeKind::zyn || delegatedProcessor == nullptr)
        return {};
    return native::describeZynDiagnostics (delegatedProcessor.get());
}

juce::var NativeProcessor::describeZynEngines() const
{
    if (kind != NativeKind::zyn || delegatedProcessor == nullptr)
        return {};
    return native::describeZynEngines (delegatedProcessor.get());
}

bool NativeProcessor::loadZynPresetForDiagnostics (const juce::String& path, juce::var& result)
{
    if (kind != NativeKind::zyn || delegatedProcessor == nullptr)
        return false;
    return native::loadZynPresetForDiagnostics (delegatedProcessor.get(), path, result);
}

void NativeProcessor::resetZynDiagnostics()
{
    if (kind == NativeKind::zyn && delegatedProcessor != nullptr)
        native::resetZynDiagnostics (delegatedProcessor.get());
}

void NativeProcessor::setMasterClock (const MasterClock* clockToUse)
{
    masterClock = clockToUse;
    if (drumSequencer != nullptr)
        drumSequencer->setMasterClock (clockToUse);
    if (auto* sgm = dynamic_cast<SgmProcessor*> (delegatedProcessor.get()))
        sgm->setMasterClock (clockToUse);
    if (auto* piano = dynamic_cast<PianoProcessor*> (delegatedProcessor.get()))
        piano->setMasterClock (clockToUse);
}

void NativeProcessor::setDrumSequencerEnabled (bool shouldBeEnabled)
{
    if (drumSequencer != nullptr)
        drumSequencer->setEnabled (shouldBeEnabled);
}

bool NativeProcessor::isDrumSequencerEnabled() const
{
    return drumSequencer != nullptr && drumSequencer->isEnabled();
}

int NativeProcessor::getDrumCurrentStep() const
{
    return drumSequencer != nullptr ? drumSequencer->getCurrentStep() : -1;
}

void NativeProcessor::setDrumSolo (int pad)
{
    if (drumKit == nullptr)
        return;
    for (int index = 0; index < drums::DrumKitEngine::kPadCount; ++index)
        drumKit->setPadSolo (index, index == pad);
}

void NativeProcessor::setDrumGainDb (float db)
{
    drumGainDb = juce::jlimit (-60.0f, 12.0f, db);
    if (drumKit != nullptr)
        drumKit->setOutputGainDb (drumGainDb);
}

bool NativeProcessor::setDrumPattern (const juce::var& options, juce::String& error)
{
    if (kind != NativeKind::drums || drumSequencer == nullptr)
    {
        error = "Este layer nao e um Preseter Drums.";
        return false;
    }

    if (! options.isObject())
    {
        error = "Padrao invalido.";
        return false;
    }

    const juce::var patternVar = options.hasProperty ("pattern") ? options["pattern"] : options;
    if (! patternVar.isObject())
    {
        error = "Padrao invalido.";
        return false;
    }

    const int stepsPerBar = (int) patternVar.getProperty ("stepsPerBar", 16);
    const int bars = (int) patternVar.getProperty ("bars", 1);
    if (! drums::isSupportedStepsPerBar (stepsPerBar))
    {
        error = "stepsPerBar deve ser 8, 12, 16 ou 32.";
        return false;
    }
    if (! drums::isSupportedBars (bars))
    {
        error = "bars deve ser 1, 2 ou 4.";
        return false;
    }

    drums::DrumPattern pattern;
    pattern.stepsPerBar = stepsPerBar;
    pattern.bars = bars;
    pattern.swing = (float) (double) patternVar.getProperty ("swing", 0.0);

    if (auto* tracks = patternVar["tracks"].getArray())
    {
        int trackCount = 0;
        for (const auto& item : *tracks)
        {
            if (trackCount >= drums::kMaxTracks)
                break;
            if (! item.isObject())
                continue;

            auto& track = pattern.tracks[(size_t) trackCount];
            track.pad = juce::jlimit (0, 15, (int) item.getProperty ("pad", trackCount));
            track.mute = (bool) item.getProperty ("mute", false);
            track.levelDb = (float) (double) item.getProperty ("level", 0.0);
            track.tuneCents = juce::jlimit (-1200.0f, 1200.0f,
                (float) (double) item.getProperty ("tune", 0.0));
            track.pan = juce::jlimit (-1.0f, 1.0f,
                (float) (double) item.getProperty ("pan", 0.0));

            if (auto* steps = item["steps"].getArray())
            {
                const int total = pattern.totalSteps();
                int stepIndex = 0;
                for (const auto& stepVar : *steps)
                {
                    if (stepIndex >= total)
                        break;

                    auto& step = track.steps[(size_t) stepIndex];
                    if (stepVar.isObject())
                    {
                        step.on = (bool) stepVar.getProperty ("on", false);
                        step.velocity = juce::jlimit (1, 127,
                            (int) stepVar.getProperty ("velocity", 100));
                    }
                    else if (stepVar.isBool())
                    {
                        step.on = (bool) stepVar;
                        step.velocity = 100;
                    }
                    else if (stepVar.isInt() || stepVar.isDouble())
                    {
                        const int value = (int) stepVar;
                        step.on = value > 0;
                        step.velocity = value > 0 ? juce::jlimit (1, 127, value) : 100;
                    }
                    ++stepIndex;
                }
            }

            ++trackCount;
        }
        pattern.trackCount = trackCount;
    }

    drumPattern = drums::sanitizedPattern (pattern);
    applyDrumPatternPadSettings (drumPattern);
    drumSequencer->publishPattern (drumPattern);
    return true;
}

void NativeProcessor::applyDrumPatternPadSettings (const drums::DrumPattern& pattern)
{
    if (drumKit == nullptr)
        return;

    for (int t = 0; t < pattern.trackCount; ++t)
    {
        const auto& track = pattern.tracks[(size_t) t];
        drumKit->setPadLevelDb (track.pad, track.levelDb);
        drumKit->setPadMuted (track.pad, track.mute);
        drumKit->setPadTuneCents (track.pad, track.tuneCents);
        drumKit->setPadPan (track.pad, track.pan);
    }
}

juce::var NativeProcessor::describeDrums() const
{
    auto* object = new juce::DynamicObject();
    object->setProperty ("enabled", isDrumSequencerEnabled());
    object->setProperty ("currentStep",
                         drumSequencer != nullptr ? drumSequencer->getCurrentStep() : -1);
    object->setProperty ("stepsPerBar", drumPattern.stepsPerBar);
    object->setProperty ("bars", drumPattern.bars);
    object->setProperty ("swing", drumPattern.swing);
    object->setProperty ("trackCount", drumPattern.trackCount);
    object->setProperty ("totalSteps", drumPattern.totalSteps());
    object->setProperty ("gainDb", drumGainDb);
    object->setProperty ("kit", describeDrumKit());
    object->setProperty ("kitPath", drumKitPath);
    object->setProperty ("kitBank", drumKitBank);
    object->setProperty ("kitProgram", drumKitProgram);

    juce::Array<juce::var> tracks;
    for (int t = 0; t < drumPattern.trackCount; ++t)
    {
        const auto& track = drumPattern.tracks[(size_t) t];
        auto* trackObject = new juce::DynamicObject();
        trackObject->setProperty ("pad", track.pad);
        trackObject->setProperty ("mute", track.mute);
        trackObject->setProperty ("level", track.levelDb);
        trackObject->setProperty ("tune", track.tuneCents);
        trackObject->setProperty ("pan", track.pan);

        juce::Array<juce::var> steps;
        for (int s = 0; s < drumPattern.totalSteps(); ++s)
        {
            auto* stepObject = new juce::DynamicObject();
            stepObject->setProperty ("on", track.steps[(size_t) s].on);
            stepObject->setProperty ("velocity", track.steps[(size_t) s].velocity);
            steps.add (juce::var (stepObject));
        }
        trackObject->setProperty ("steps", steps);
        tracks.add (juce::var (trackObject));
    }
    object->setProperty ("tracks", tracks);

    juce::Array<juce::var> pads;
    for (int p = 0; p < drums::DrumKitEngine::kPadCount; ++p)
    {
        auto* padObject = new juce::DynamicObject();
        padObject->setProperty ("index", p);
        padObject->setProperty ("note", drums::DrumKitEngine::kFirstPadNote + p);
        padObject->setProperty ("name", juce::String::fromUTF8 (drums::DrumKitEngine::padName (p)));
        padObject->setProperty ("levelDb", drumKit != nullptr ? drumKit->getPadLevelDb (p) : 0.0f);
        padObject->setProperty ("muted", drumKit != nullptr && drumKit->getPadMuted (p));
        padObject->setProperty ("solo", drumKit != nullptr && drumKit->getPadSolo (p));
        padObject->setProperty ("tuneCents", drumKit != nullptr ? drumKit->getPadTuneCents (p) : 0.0f);
        padObject->setProperty ("pan", drumKit != nullptr ? drumKit->getPadPan (p) : 0.0f);

        if (drumKit != nullptr && drumKit->hasPadSource (p))
        {
            const auto source = drumKit->getPadSourceInfo (p);
            auto* sourceObject = new juce::DynamicObject();
            sourceObject->setProperty ("path", source.path);
            sourceObject->setProperty ("bank", source.bank);
            sourceObject->setProperty ("program", source.program);
            sourceObject->setProperty ("note", source.note);
            padObject->setProperty ("source", juce::var (sourceObject));
        }
        else
        {
            padObject->setProperty ("source", juce::var());
        }
        pads.add (juce::var (padObject));
    }
    object->setProperty ("pads", pads);

    return juce::var (object);
}

bool NativeProcessor::loadSynth2Patch (const juce::String& text, const juce::String& name)
{
    if (kind != NativeKind::synth2)
        return false;

    Synth2PatchValues values {};
    if (! Synth2Dsp::parseSy1 (text.toStdString(), values))
        return false;

    for (int i = 0; i < oxo::s2::kParamCount; ++i)
        setParameterValue (oxo::s2::kParams[(size_t) i].key, (float) values[(size_t) i]);

    apvts.state.setProperty ("synth2PatchName", name.isNotEmpty() ? name : "INIT", nullptr);
    currentProgram = -1; // patch avulso: não é um dos programas de fábrica
    synth2ForceParams.store (true, std::memory_order_relaxed);
    synth2PatchReload.store (true, std::memory_order_relaxed);
    return true;
}

void NativeProcessor::loadSynth2FactoryPrograms (const juce::String& directory)
{
    if (kind != NativeKind::synth2)
        return;

    synth2Programs.clear();

    juce::File root (directory);
    if (! root.isDirectory())
        return;

    juce::Array<juce::File> found;
    root.findChildFiles (found, juce::File::findFiles, false, "*.sy1");

    std::vector<juce::File> files;
    files.reserve ((size_t) found.size());
    for (const auto& file : found)
        files.push_back (file);

    std::sort (files.begin(), files.end(), [] (const juce::File& a, const juce::File& b)
    {
        return a.getFileName() < b.getFileName();
    });

    for (const auto& file : files)
    {
        Synth2PatchValues values {};
        std::string name;
        if (! Synth2Dsp::parseSy1 (file.loadFileAsString().toStdString(), values, &name))
            continue;

        Synth2Program program;
        program.name = juce::String::fromUTF8 (name.c_str(), (int) name.size());
        if (program.name.isEmpty())
            program.name = file.getFileNameWithoutExtension();
        program.values = values;
        synth2Programs.push_back (std::move (program));
    }

    currentProgram = juce::jlimit (0, getNumPrograms() - 1, currentProgram);
}

juce::String NativeProcessor::getSynth2PatchName() const
{
    if (kind != NativeKind::synth2)
        return {};
    const auto name = apvts.state.getProperty ("synth2PatchName").toString();
    return name.isNotEmpty() ? name : "INIT";
}

juce::String NativeProcessor::exportSynth2Patch (const juce::String& name) const
{
    if (kind != NativeKind::synth2)
        return {};

    Synth2PatchValues values {};
    for (int i = 0; i < oxo::s2::kParamCount; ++i)
        values[(size_t) i] = juce::roundToInt (parameter (oxo::s2::kParams[(size_t) i].key));

    const auto data = Synth2Dsp::writeSy1 (name.toStdString(), values);
    return juce::String::fromUTF8 (data.data(), (int) data.size());
}

juce::AudioProcessorEditor* NativeProcessor::createEditor()
{
    if (delegatedProcessor != nullptr && delegatedProcessor->hasEditor())
        return delegatedProcessor->createEditorIfNeeded();
    return new juce::GenericAudioProcessorEditor (this);
}

} // namespace native
} // namespace preseter
