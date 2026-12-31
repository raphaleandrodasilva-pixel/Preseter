#include "SamplerProcessor.h"

#include <cmath>

namespace preseter
{
namespace
{
/** Catmull-Rom de 4 pontos (P10): a curva passa por `b` e `c`. */
inline float catmullRom (float a, float b, float c, float d, float t) noexcept
{
    const float t2 = t * t;
    const float t3 = t2 * t;
    return 0.5f * ((2.0f * b)
                   + (-a + c) * t
                   + (2.0f * a - 5.0f * b + 4.0f * c - d) * t2
                   + (-a + 3.0f * b - 3.0f * c + d) * t3);
}
} // namespace
namespace
{
constexpr float kMinDb = -24.0f;
constexpr float kMaxDb = 12.0f;

/**
 * Ganho equal-power do crossfade de velocity de uma região (SFZ xfin/xfout).
 * Sem os opcodes o ganho é 1, então nenhuma biblioteca atual muda.
 */
float velocityCrossfadeGain (const sampler::Region& region, float velocity) noexcept
{
    auto fade = [] (bool present, int low, int high, bool rising, float value) noexcept
    {
        if (! present || high <= low)
            return 1.0f;

        const float t = juce::jlimit (0.0f, 1.0f,
                                      (value - (float) low) / (float) (high - low));
        const float angle = t * juce::MathConstants<float>::halfPi;
        return rising ? std::sin (angle) : std::cos (angle);
    };

    return fade (region.xfIn, region.xfInLow, region.xfInHigh, true, velocity)
         * fade (region.xfOut, region.xfOutLow, region.xfOutHigh, false, velocity);
}
} // namespace

// ---------------------------------------------------------------------------
// Parâmetro exposto ao host/app (aparece em "params" como os plugins)
// ---------------------------------------------------------------------------
class SamplerProcessor::SamplerParameter final : public juce::AudioProcessorParameter
{
public:
    SamplerParameter (const juce::String& nameToUse, float minimum, float maximum, float defaultVal,
                      const juce::String& labelToUse, std::atomic<float>& target, bool polyphonicParam = false)
        : parameterName (nameToUse), minValue (minimum), maxValue (maximum),
          defaultValue (defaultVal), label (labelToUse), value (target), polyphonic (polyphonicParam)
    {
    }

    float getValue() const override
    {
        if (polyphonic)
        {
            const auto voices = juce::roundToInt (value.load());
            for (int i = 0; i < kVoiceChoices; ++i)
                if (voiceChoice (i) >= voices)
                    return (float) i / (float) (kVoiceChoices - 1);
            return 1.0f;
        }
        return juce::jlimit (0.0f, 1.0f, (value.load() - minValue) / (maxValue - minValue));
    }

    void setValue (float newValue) override
    {
        if (polyphonic)
        {
            const int index = juce::jlimit (0, kVoiceChoices - 1,
                                            juce::roundToInt (juce::jlimit (0.0f, 1.0f, newValue) * (kVoiceChoices - 1)));
            value.store ((float) voiceChoice (index));
            return;
        }
        value.store (minValue + juce::jlimit (0.0f, 1.0f, newValue) * (maxValue - minValue));
    }

    float getDefaultValue() const override
    {
        if (polyphonic)
            return 2.0f / 3.0f; // 64 vozes
        return juce::jlimit (0.0f, 1.0f, (defaultValue - minValue) / (maxValue - minValue));
    }

    juce::String getName (int maximumStringLength) const override
    {
        return parameterName.substring (0, maximumStringLength);
    }

    juce::String getLabel() const override { return label; }

    juce::String getText (float normalisedValue, int) const override
    {
        if (polyphonic)
        {
            const int index = juce::jlimit (0, kVoiceChoices - 1,
                                            juce::roundToInt (juce::jlimit (0.0f, 1.0f, normalisedValue) * (kVoiceChoices - 1)));
            return juce::String (voiceChoice (index));
        }

        const float physical = minValue + juce::jlimit (0.0f, 1.0f, normalisedValue) * (maxValue - minValue);
        if (parameterName == "Vozes")
            return juce::String (juce::roundToInt (physical));
        if (parameterName == "Ganho")
            return juce::String (physical, 1) + " dB";
        if (parameterName == "Transpose")
            return juce::String (juce::roundToInt (physical)) + " st";
        if (parameterName == "Fine tune")
            return juce::String (juce::roundToInt (physical)) + " ct";
        if (parameterName == "Filtro")
            return juce::String (juce::roundToInt (physical)) + " Hz";
        if (parameterName == juce::String::fromUTF8 ("Ressonância") || parameterName == "Sustain" || parameterName == "Velocity")
            return juce::String (juce::roundToInt (physical * 100.0f)) + "%";
        return juce::String (physical, 2);
    }

    float getValueForText (const juce::String& text) const override
    {
        const float physical = text.getFloatValue();
        return juce::jlimit (0.0f, 1.0f, (physical - minValue) / (maxValue - minValue));
    }

    int getNumSteps() const override
    {
        return polyphonic ? (kVoiceChoices - 1) : AudioProcessorParameter::getNumSteps();
    }

    bool isDiscrete() const override { return polyphonic; }

private:
    static constexpr int kVoiceChoices = 4;
    static int voiceChoice (int index)
    {
        static const int choices[kVoiceChoices] = { 16, 32, 64, 128 };
        return choices[juce::jlimit (0, kVoiceChoices - 1, index)];
    }

    juce::String parameterName;
    float minValue = 0.0f;
    float maxValue = 1.0f;
    float defaultValue = 0.0f;
    juce::String label;
    std::atomic<float>& value;
    bool polyphonic = false;
};

// ---------------------------------------------------------------------------
// Envelope e filtro
// ---------------------------------------------------------------------------
void SamplerProcessor::Envelope::start (float attackTime, float decayTime, float sustainValue,
                                        float releaseTime, double sampleRate)
{
    const float sr = (float) juce::jmax (1.0, sampleRate);
    attackDelta = attackTime <= 0.0005f ? 1.0f : 1.0f / (attackTime * sr);
    decayCoef = decayTime <= 0.001f ? 1.0f : 1.0f - std::exp (-1.0f / (decayTime * sr * 0.25f));
    sustainLevel = juce::jlimit (0.0f, 1.0f, sustainValue);
    const float releaseSamples = juce::jmax (16.0f, releaseTime * sr);
    releaseCoef = std::exp (-6.0f / releaseSamples);
    level = 0.0f;
    stage = Stage::attack;
}

void SamplerProcessor::Envelope::noteOff (float releaseTime, double sampleRate)
{
    if (stage == Stage::idle || stage == Stage::release)
        return;
    const float sr = (float) juce::jmax (1.0, sampleRate);
    const float releaseSamples = juce::jmax (16.0f, releaseTime * sr);
    releaseCoef = std::exp (-6.0f / releaseSamples);
    stage = Stage::release;
}

void SamplerProcessor::Envelope::fastRelease (float releaseTime, double sampleRate) noexcept
{
    if (stage == Stage::idle)
        return;
    const float sr = (float) juce::jmax (1.0, sampleRate);
    const float coef = std::exp (-6.0f / juce::jmax (16.0f, releaseTime * sr));
    releaseCoef = stage == Stage::release ? juce::jmin (releaseCoef, coef) : coef;
    stage = Stage::release;
}

float SamplerProcessor::Envelope::next() noexcept
{
    switch (stage)
    {
        case Stage::attack:
            level += attackDelta;
            if (level >= 1.0f)
            {
                level = 1.0f;
                stage = Stage::decay;
            }
            break;

        case Stage::decay:
            level += (sustainLevel - level) * decayCoef;
            if (std::abs (level - sustainLevel) < 0.0005f)
            {
                level = sustainLevel;
                stage = Stage::sustain;
            }
            break;

        case Stage::sustain:
            level = sustainLevel;
            break;

        case Stage::release:
            level *= releaseCoef;
            if (level < 0.0005f)
            {
                level = 0.0f;
                stage = Stage::idle;
            }
            break;

        case Stage::idle:
        default:
            level = 0.0f;
            break;
    }
    return level;
}

void SamplerProcessor::Svf::set (float cutoffHz, float q, double sampleRate)
{
    const float sr = (float) juce::jmax (1.0, sampleRate);
    const float frequency = juce::jlimit (20.0f, sr * 0.45f, cutoffHz);
    const float g = std::tan (juce::MathConstants<float>::pi * frequency / sr);
    const float k = 1.0f / juce::jmax (0.2f, q);
    a1 = 1.0f / (1.0f + g * (g + k));
    a2 = g * a1;
    a3 = g * a2;
}

float SamplerProcessor::Svf::process (float input) noexcept
{
    const float v3 = input - ic2;
    const float v1 = a1 * ic1 + a2 * v3;
    const float v2 = ic2 + a2 * ic1 + a3 * v3;
    ic1 = 2.0f * v1 - ic1;
    ic2 = 2.0f * v2 - ic2;
    return v2;
}

// ---------------------------------------------------------------------------
// Processor
// ---------------------------------------------------------------------------
SamplerProcessor::SamplerProcessor()
    : juce::AudioProcessor (BusesProperties().withOutput (juce::String::fromUTF8 ("Saída"), juce::AudioChannelSet::stereo(), true))
{
    for (auto& value : values)
        value.store (0.0f);

    const auto add = [this] (int index, const juce::String& name, float minValue, float maxValue,
                             float defaultValue, const juce::String& label, bool discrete = false)
    {
        addParameter (new SamplerParameter (name, minValue, maxValue, defaultValue, label,
                                            values[index], discrete));
    };

    add (ParamIndex::attack, "Ataque", 0.0f, 2.0f, 0.0f, "s");
    add (ParamIndex::decay, "Decay", 0.0f, 5.0f, 0.0f, "s");
    add (ParamIndex::sustain, "Sustain", 0.0f, 1.0f, 1.0f, "");
    add (ParamIndex::release, "Release", 0.0f, 5.0f, 0.0f, "s");
    add (ParamIndex::cutoff, "Filtro", 100.0f, 20000.0f, 20000.0f, "Hz");
    add (ParamIndex::resonance, juce::String::fromUTF8 ("Ressonância"), 0.0f, 1.0f, 0.0f, "");
    add (ParamIndex::velocity, "Velocity", 0.0f, 1.0f, 1.0f, "");
    add (ParamIndex::transpose, "Transpose", -24.0f, 24.0f, 0.0f, "st");
    add (ParamIndex::fineTune, "Fine tune", -100.0f, 100.0f, 0.0f, "ct");
    add (ParamIndex::polyphony, "Vozes", 16.0f, 128.0f, 64.0f, "", true);
    add (ParamIndex::outputGain, "Ganho", kMinDb, kMaxDb, 0.0f, "dB");

    voices.resize ((size_t) (kMaxPolyphony + kStealTail));
    for (auto* parameter : getParameters())
        parameter->setValue (parameter->getDefaultValue());
    syncParameters();
}

void SamplerProcessor::prepareToPlay (double sampleRate, int samplesPerBlock)
{
    // P5: mesmo taxa/bloco = o JUCE chamando de novo dentro de graph.rebuild()
    // para um nó que já foi preparado em addGraphNode. Repetir só custava tempo
    // com a trava do grafo e cortava vozes à toa.
    if (preparedBlock == samplesPerBlock && preparedRate == sampleRate)
        return;

    currentSampleRate = sampleRate > 0 ? sampleRate : 44100.0;
    blockSize = juce::jmax (1, samplesPerBlock);
    preparedRate = sampleRate;
    preparedBlock = samplesPerBlock;
    resetVoices();
}

bool SamplerProcessor::isBusesLayoutSupported (const BusesLayout& layouts) const
{
    return layouts.getMainOutputChannelSet() == juce::AudioChannelSet::stereo()
        || layouts.getMainOutputChannelSet() == juce::AudioChannelSet::mono();
}

int SamplerProcessor::getNumPrograms()
{
    return juce::jmax (1, instrument ? instrument->getProgramCount() : 1);
}

int SamplerProcessor::getCurrentProgram()
{
    return currentProgram;
}

void SamplerProcessor::setCurrentProgram (int index)
{
    if (instrument == nullptr)
        return;
    const int count = instrument->getProgramCount();
    if (count <= 0)
        return;

    index = juce::jlimit (0, count - 1, index);
    const int bank = instrument->getPresetBank (index);
    const int program = instrument->getPresetProgram (index);

    juce::String error;
    auto loaded = sampler::InstrumentCache::get().load (
        juce::File (instrument->getSourcePath()), bank, program, error);
    if (loaded == nullptr)
        return;

    currentBank = bank;
    currentProgram = loaded->getSelectedProgram();
    // Trocar de instrumento volta a respeitar os loops do arquivo. "Loop
    // desligado" é um ajuste do instrumento original do patch (um piano do
    // Full Set, por exemplo); herdado por uma gaita ou um órgão, a nota
    // morreria em menos de um segundo com a tecla ainda segurada.
    loopsEnabled.store (true);
    installInstrument (std::move (loaded));
}

void SamplerProcessor::installInstrument (std::shared_ptr<sampler::Instrument> loaded)
{
    std::shared_ptr<sampler::Instrument> previous;
    {
        const juce::SpinLock::ScopedLockType lock (instrumentLock);
        previous = std::move (instrument);
        instrument = std::move (loaded);
        resetVoices();
        // Modo SFZ completo: os CCs partem dos valores iniciais do arquivo
        // (set_cc/set_hdcc), como num player SFZ. O modo comum não muda.
        if (extendedSfz.load() && instrument != nullptr)
        {
            const auto& initial = instrument->getInitialCc();
            for (size_t cc = 0; cc < initial.size(); ++cc)
                if (initial[cc] >= 0 && cc != 64)
                    ccState[cc] = initial[cc];
        }
    }
    // `previous` é liberado aqui, fora da trava.
}

const juce::String SamplerProcessor::getProgramName (int index)
{
    if (instrument == nullptr)
        return {};
    if (index >= 0 && index < instrument->getPrograms().size())
        return instrument->getPrograms()[index];
    return {};
}

void SamplerProcessor::changeProgramName (int, const juce::String&) {}

bool SamplerProcessor::loadFile (const juce::File& file, int bank, int program, juce::String& error)
{
    // Carrega fora da trava (pode ler o disco); só a troca acontece sob ela.
    juce::String cacheError;
    auto loaded = sampler::InstrumentCache::get().load (file, bank, program, cacheError);
    if (loaded == nullptr)
    {
        error = cacheError.isNotEmpty() ? cacheError
                                        : juce::String ("Nao foi possivel carregar o instrumento.");
        return false;
    }

    currentBank = bank;
    currentProgram = loaded->getSelectedProgram();
    installInstrument (std::move (loaded));
    return true;
}

void SamplerProcessor::setPolyphonyLimit (int count) noexcept
{
    // O parâmetro "Vozes" é a fonte da verdade: `syncParameters()` o relê a cada
    // bloco, então gravar só em `maxVoices` durava um bloco.
    const int limit = juce::jlimit (1, kMaxPolyphony, count);
    values[ParamIndex::polyphony].store ((float) limit);
    maxVoices.store (limit);
}

juce::String SamplerProcessor::describe() const
{
    if (instrument == nullptr)
        return "Nenhum sample carregado";
    return instrument->getFormat() + " · " + instrument->getName()
         + " · " + juce::String (instrument->getRegionCount()) + juce::String::fromUTF8 (" regiões")
         + " · " + juce::String (instrument->getSampleCount()) + " samples";
}

juce::var SamplerProcessor::describeRegions() const
{
    if (instrument == nullptr)
        return {};

    juce::Array<juce::var> list;
    // Regiões condicionadas a CC (pedal, ruídos) não entram no mapa de zonas.
    for (const auto& region : instrument->getRegions())
    {
        if (list.size() >= 512)
            break;
        if (region.ccConditional)
            continue;
        list.add (juce::var (new juce::DynamicObject()));
        auto* item = list.getReference (list.size() - 1).getDynamicObject();
        item->setProperty ("keyLow", region.keyLow);
        item->setProperty ("keyHigh", region.keyHigh);
        item->setProperty ("velLow", region.velLow);
        item->setProperty ("velHigh", region.velHigh);
        item->setProperty ("rootKey", region.rootKey);
        item->setProperty ("exclusiveClass", region.exclusiveClass);
        item->setProperty ("scaleTuning", region.scaleTuning);
        item->setProperty ("loop", region.loop);
        item->setProperty ("loopStart", (double) region.loopStart);
        item->setProperty ("loopEnd", (double) region.loopEnd);
        item->setProperty ("start", (double) region.start);
        item->setProperty ("end", (double) region.end);
        item->setProperty ("sampleRate", region.sampleRate);
        item->setProperty ("gain", region.gain);
        item->setProperty ("pan", region.pan);
        item->setProperty ("attack", region.attack);
        item->setProperty ("decay", region.decay);
        item->setProperty ("sustain", region.sustain);
        item->setProperty ("release", region.release);
        item->setProperty ("label", region.label);
    }

    auto result = juce::var (new juce::DynamicObject());
    auto* object = result.getDynamicObject();
    object->setProperty ("format", instrument != nullptr ? instrument->getFormat() : juce::String());
    object->setProperty ("name", instrument->getName());
    object->setProperty ("program", currentProgram);
    const auto& programs = instrument->getPrograms();
    object->setProperty ("programName",
                         currentProgram >= 0 && currentProgram < programs.size()
                             ? programs[currentProgram] : juce::String());
    object->setProperty ("regions", juce::var (list));
    object->setProperty ("missing", juce::var (instrument->getMissingSamples().joinIntoString ("\n")));
    object->setProperty ("file", instrument->getSourcePath());
    const juce::File sourceFile (instrument->getSourcePath());
    object->setProperty ("fileSize", sourceFile.existsAsFile() ? (double) sourceFile.getSize() : 0.0);
    object->setProperty ("voices", getActiveVoices());
    object->setProperty ("maxVoices", getMaxVoices());

    juce::Array<juce::var> presets;
    for (const auto& program : instrument->getPrograms())
        presets.add (program);
    object->setProperty ("programs", juce::var (presets));
    object->setProperty ("presetList", instrument->getPresetList());
    return result;
}

void SamplerProcessor::syncParameters()
{
    maxVoices.store (juce::jlimit (1, kMaxPolyphony, juce::roundToInt (values[ParamIndex::polyphony].load())));
}

int SamplerProcessor::pickStealVictim() const noexcept
{
    // Quem perde a voz, nesta ordem: já em release (tecla e pedal soltos),
    // depois a que só o pedal segura, por último a tecla segurada. Empate: a mais antiga.
    const auto rank = [] (const Voice& voice)
    {
        if (voice.envelope.stage == Envelope::Stage::release)
            return 0;
        return voice.sustained ? 1 : 2;
    };

    int victim = -1;
    for (int i = 0; i < (int) voices.size(); ++i)
    {
        const auto& voice = voices[(size_t) i];
        if (! voice.active || voice.stolen)
            continue;
        if (victim < 0)
        {
            victim = i;
            continue;
        }
        const auto& best = voices[(size_t) victim];
        const int r = rank (voice), rb = rank (best);
        if (r < rb || (r == rb && voice.order < best.order))
            victim = i;
    }
    return victim;
}

int SamplerProcessor::shedVoices (int count) noexcept
{
    // Só na thread de áudio (o SGM chama entre os blocos das partes).
    int shed = 0;
    while (shed < count)
    {
        const int victim = pickStealVictim();
        if (victim < 0)
            break;
        auto& voice = voices[(size_t) victim];
        voice.stolen = true;
        voice.sustained = false;
        voice.envelope.fastRelease (kStealFadeSeconds, currentSampleRate);
        ++shed;
    }
    if (shed > 0)
        activeVoices.store (juce::jmax (0, activeVoices.load() - shed));
    return shed;
}

int SamplerProcessor::findFreeVoice()
{
    // Roubo de voz (P0, roteiro 2.2): a voz roubada não é cortada seca (clique);
    // entra num fade de 5 ms numa das vozes de sobra (`kStealTail`) e deixa de
    // contar para a polifonia. A nota nova vai para uma voz livre.
    const int limit = juce::jlimit (1, kMaxPolyphony, maxVoices.load());
    int playing = 0;
    int firstFree = -1;
    for (int i = 0; i < (int) voices.size(); ++i)
    {
        const auto& voice = voices[(size_t) i];
        if (! voice.active)
        {
            if (firstFree < 0)
                firstFree = i;
        }
        else if (! voice.stolen)
        {
            ++playing;
        }
    }

    if (playing < limit && firstFree >= 0)
        return firstFree;

    const int victim = playing >= limit ? pickStealVictim() : -1;

    if (victim >= 0)
    {
        auto& voice = voices[(size_t) victim];
        voice.stolen = true;
        voice.sustained = false;
        voice.envelope.fastRelease (kStealFadeSeconds, currentSampleRate);
    }

    if (firstFree >= 0)
        return firstFree;

    // Sem voz de sobra (rajada maior que `kStealTail`): corta seca a voz em fade
    // mais antiga; se não houver, a vítima escolhida acima.
    int hardCut = -1;
    for (int i = 0; i < (int) voices.size(); ++i)
    {
        const auto& voice = voices[(size_t) i];
        if (voice.active && voice.stolen
            && (hardCut < 0 || voice.order < voices[(size_t) hardCut].order))
            hardCut = i;
    }
    if (hardCut < 0)
        hardCut = victim >= 0 ? victim : 0;

    voices[(size_t) hardCut].active = false;
    voices[(size_t) hardCut].stolen = false;
    return hardCut;
}

void SamplerProcessor::resetVoices()
{
    for (auto& voice : voices)
    {
        voice.active = false;
        voice.stolen = false;
        voice.envelope.stage = Envelope::Stage::idle;
        voice.filter.reset();
        voice.filterRight.reset();
    }
    activeVoices.store (0);
    sustainPedal = false;
}

const sampler::Sample* SamplerProcessor::voiceRegionSample (const Voice& voice) const
{
    if (instrument == nullptr || voice.regionIndex < 0)
        return nullptr;
    const auto& regions = instrument->getRegions();
    if (voice.regionIndex >= (int) regions.size())
        return nullptr;
    return instrument->getSample (regions[(size_t) voice.regionIndex].sample);
}

void SamplerProcessor::startNote (int note, int channel, float velocity)
{
    if (instrument == nullptr || ! instrument->isLoaded())
        return;

    const auto& regions = instrument->getRegions();
    const int velocityValue = juce::jlimit (1, 127, juce::roundToInt (velocity * 127.0f));
    const bool extended = extendedSfz.load();
    /** Vozes antigas a esta chamada (o choke não corta o que esta nota começar). */
    const juce::uint32 orderBeforeNote = voiceOrder;
    const float roll = random.nextFloat();

    if (note >= 0 && note < 128)
    {
        noteVelocity[note] = velocity;
        noteOnClock[note] = sampleClock;
        noteChannel[note] = channel;
        pendingRelease[note] = false;
    }

    for (int r = 0; r < (int) regions.size(); ++r)
    {
        const auto& region = regions[(size_t) r];
        if (region.releaseTrigger)
            continue;
        if (region.ccConditional)
        {
            if (! extended || region.onCc.cc >= 0 || ! regionCcAllowed (region))
                continue;
        }
        if (extended && (roll < region.randLow || roll >= region.randHigh))
            continue;
        if (note < region.keyLow || note > region.keyHigh)
            continue;
        if (velocityValue < region.velLow || velocityValue > region.velHigh)
            continue;
        // Regiões presas a um canal (SFZ lochan/hichan): as guitarras do Meta
        // mapeiam cada corda em um canal e o canal 1 é a posição padrão.
        if (channel > 0 && (channel < region.chanLow || channel > region.chanHigh))
            continue;
        if (region.sample < 0)
            continue;

        startRegionVoice (r, note, channel, velocity,
                          region.ccConditional ? regionCcGain (region) : 1.0f,
                          orderBeforeNote, false);
    }
}

bool SamplerProcessor::regionCcAllowed (const sampler::Region& region) const noexcept
{
    for (int i = 0; i < region.ccGateCount; ++i)
    {
        const auto& gate = region.ccGates[(size_t) i];
        if (gate.cc >= 0 && gate.cc < 128 && ! gate.contains (ccState[gate.cc]))
            return false;
    }
    return true;
}

float SamplerProcessor::regionCcGain (const sampler::Region& region) const noexcept
{
    if (region.ampCc < 0 || region.ampCc >= 128)
        return 1.0f;
    return juce::jmax (0.0f, region.ampCcAmount / 100.0f * (float) ccState[region.ampCc] / 127.0f);
}

void SamplerProcessor::fireReleaseTriggers (int note, int channel)
{
    if (instrument == nullptr || note < 0 || note >= 128)
        return;
    const auto& regions = instrument->getRegions();
    const float velocity = noteVelocity[note];
    const int velocityValue = juce::jlimit (1, 127, juce::roundToInt (velocity * 127.0f));
    const double heldSeconds = (double) (sampleClock - noteOnClock[note]) / juce::jmax (1.0, currentSampleRate);
    const juce::uint32 orderBefore = voiceOrder;
    const float roll = random.nextFloat();

    for (int r = 0; r < (int) regions.size(); ++r)
    {
        const auto& region = regions[(size_t) r];
        if (! region.releaseTrigger || region.sample < 0)
            continue;
        if (region.ccConditional && (region.onCc.cc >= 0 || ! regionCcAllowed (region)))
            continue;
        if (roll < region.randLow || roll >= region.randHigh)
            continue;
        if (note < region.keyLow || note > region.keyHigh)
            continue;
        if (velocityValue < region.velLow || velocityValue > region.velHigh)
            continue;
        if (channel > 0 && (channel < region.chanLow || channel > region.chanHigh))
            continue;

        // rt_decay: dB perdidos por segundo de nota segurada.
        const float decayDb = region.rtDecay * (float) heldSeconds;
        if (decayDb > 60.0f)
            continue;
        const float gain = juce::Decibels::decibelsToGain (-decayDb)
                         * (region.ccConditional ? regionCcGain (region) : 1.0f);
        if (gain <= 0.0f)
            continue;
        startRegionVoice (r, note, channel, velocity, gain, orderBefore, true);
    }
}

void SamplerProcessor::fireCcTriggers (int cc, int previous, int value)
{
    if (instrument == nullptr)
        return;
    const auto& regions = instrument->getRegions();
    const juce::uint32 orderBefore = voiceOrder;
    const float roll = random.nextFloat();
    for (int r = 0; r < (int) regions.size(); ++r)
    {
        const auto& region = regions[(size_t) r];
        if (region.onCc.cc != cc || region.sample < 0)
            continue;
        if (! region.onCc.contains (value) || region.onCc.contains (previous))
            continue;
        if (! regionCcAllowed (region))
            continue;
        if (roll < region.randLow || roll >= region.randHigh)
            continue;
        startRegionVoice (r, region.rootKey, 0, 0.8f, regionCcGain (region), orderBefore, true);
    }
}

void SamplerProcessor::startRegionVoice (int r, int note, int channel, float velocity, float extraGain,
                                         juce::uint32 orderBeforeNote, bool oneShot)
{
    const auto& regions = instrument->getRegions();
    const auto& region = regions[(size_t) r];
    const int velocityValue = juce::jlimit (1, 127, juce::roundToInt (velocity * 127.0f));
    const float transposeValue = values[ParamIndex::transpose].load();
    const float fine = values[ParamIndex::fineTune].load();
    const float attackAdd = values[ParamIndex::attack].load();
    const float decayAdd = values[ParamIndex::decay].load();
    const float sustainScale = values[ParamIndex::sustain].load();
    const float releaseAdd = values[ParamIndex::release].load();
    const float cutoffCap = values[ParamIndex::cutoff].load();
    const float resonanceAdd = values[ParamIndex::resonance].load();
    const float velTrackScale = values[ParamIndex::velocity].load();
    const float outputGain = juce::Decibels::decibelsToGain (values[ParamIndex::outputGain].load());

    // SF2 exclusiveClass: um chimbal fechado corta o aberto (e vice-versa).
    // Fade de 6 ms para não estalar; só corta vozes começadas antes desta nota.
    if (region.exclusiveClass > 0)
    {
        for (auto& other : voices)
            if (other.active && other.exclusiveClass == region.exclusiveClass
                && other.order <= orderBeforeNote && other.envelope.isActive())
                other.envelope.noteOff (0.006f, currentSampleRate);
    }

    const int index = findFreeVoice();
    auto& voice = voices[(size_t) index];

    voice.active = true;
    voice.note = note;
    voice.channel = channel;
    voice.regionIndex = r;
    voice.position = (double) region.start;
    voice.sustained = false;
    voice.stolen = false;
    voice.oneShot = oneShot;
    voice.order = ++voiceOrder;
    voice.exclusiveClass = region.exclusiveClass;

    const double semitones = (double) (note - region.rootKey) * (region.scaleTuning / 100.0)
                           + (double) transposeValue
                           + (region.tuneCents + (double) fine) / 100.0;
    voice.ratio = std::pow (2.0, semitones / 12.0)
                * (region.sampleRate > 0.0 ? region.sampleRate / currentSampleRate : 1.0);

    const float velocityCurve = std::pow (juce::jlimit (0.0f, 1.0f, velocity), 1.6f);
    const float overrideTrack = velTrackOverride.load();
    const float baseTrack = overrideTrack >= 0.0f ? overrideTrack : region.velTrack;
    const float velTrack = juce::jlimit (0.0f, 1.0f, baseTrack * velTrackScale);
    const float velGain = (1.0f - velTrack) + velTrack * velocityCurve;

    voice.gain = region.gain * velGain
               * velocityCrossfadeGain (region, (float) velocityValue)
               * outputGain * extraGain;
    const float pan = juce::jlimit (-1.0f, 1.0f, region.pan);
    const float angle = (pan + 1.0f) * 0.25f * juce::MathConstants<float>::pi;
    voice.gainLeft = std::cos (angle);
    voice.gainRight = std::sin (angle);

    voice.cutoff = juce::jlimit (100.0f, 20000.0f, juce::jmin (region.cutoff, cutoffCap));
    voice.resonance = juce::jlimit (0.0f, 1.0f, region.resonance + resonanceAdd);
    voice.filter.reset();
    voice.filterRight.reset();
    voice.filter.set (voice.cutoff, 0.707f + voice.resonance * 9.0f, currentSampleRate);
    voice.filterRight = voice.filter;
    voice.age = 0.0f;
    voice.appliedCutoff = voice.cutoff;

    // Disparos de release/CC são one-shot: sem o release extra do usuário
    // (eles tocam até o fim do sample).
    voice.envelope.start (region.attack + (oneShot ? 0.0f : attackAdd),
                          region.decay + (oneShot ? 0.0f : decayAdd),
                          juce::jlimit (0.0f, 1.0f, oneShot ? region.sustain : region.sustain * sustainScale),
                          oneShot ? region.release : cappedRelease (region.release + releaseAdd),
                          currentSampleRate);
}

void SamplerProcessor::releaseNote (int note, int channel)
{
    if (instrument == nullptr)
        return;
    // Modo SFZ completo: o abafador cai ao soltar a tecla (ou, com o pedal
    // pressionado, só quando o pedal subir) e dispara as regiões de release.
    if (extendedSfz.load() && note >= 0 && note < 128)
    {
        if (sustainPedal)
            pendingRelease[note] = true;
        else
            fireReleaseTriggers (note, channel);
    }
    for (auto& voice : voices)
    {
        // Voz roubada já está no fade curto; um note-off não pode alongá-lo.
        // Disparos one-shot (release/CC) tocam até o fim.
        if (! voice.active || voice.stolen || voice.oneShot || voice.note != note)
            continue;
        if (channel > 0 && voice.channel != channel)
            continue;

        const auto& regions = instrument->getRegions();
        if (voice.regionIndex < 0 || voice.regionIndex >= (int) regions.size())
            continue;
        const auto& region = regions[(size_t) voice.regionIndex];

        if (sustainPedal)
        {
            voice.sustained = true;
            continue;
        }
        voice.envelope.noteOff (cappedRelease (region.release + values[ParamIndex::release].load()), currentSampleRate);
    }
}

void SamplerProcessor::releaseAll (bool sustainedOnly)
{
    if (instrument == nullptr)
        return;
    const auto& regions = instrument->getRegions();
    for (auto& voice : voices)
    {
        if (! voice.active || voice.stolen)
            continue;
        if (sustainedOnly && ! voice.sustained)
            continue;
        if (voice.regionIndex >= 0 && voice.regionIndex < (int) regions.size())
        {
            const auto& region = regions[(size_t) voice.regionIndex];
            voice.envelope.noteOff (cappedRelease (region.release + values[ParamIndex::release].load()), currentSampleRate);
        }
        voice.sustained = false;
    }
}

void SamplerProcessor::killAll() noexcept
{
    for (auto& voice : voices)
    {
        voice.active = false;
        voice.sustained = false;
        voice.stolen = false;
        voice.envelope.stage = Envelope::Stage::idle;
        voice.filter.reset();
        voice.filterRight.reset();
    }
    activeVoices.store (0);
    sustainPedal = false;
    std::fill (std::begin (pendingRelease), std::end (pendingRelease), false);
    pitchBendSemitones = 0.0f;
    modWheel = 0.0f;
    expressionCc = 1.0f;
    expression = channelVolume;
    expressionSmoothed = expression;
}

void SamplerProcessor::panicNow() noexcept
{
    killAll();
}

void SamplerProcessor::trackController (const juce::MidiMessage& message)
{
    const int cc = message.getControllerNumber();
    if (cc < 0 || cc >= 128)
        return;
    const int previous = ccState[cc];
    const int value = message.getControllerValue();
    ccState[cc] = value;
    if (extendedSfz.load() && previous != value)
        fireCcTriggers (cc, previous, value);
}

void SamplerProcessor::handleMidi (const juce::MidiMessage& message)
{
    if (message.isNoteOn())
        startNote (message.getNoteNumber(), message.getChannel(), (float) message.getVelocity() / 127.0f);
    else if (message.isNoteOff())
        releaseNote (message.getNoteNumber(), message.getChannel());
    else if (message.isAllSoundOff())
        killAll();
    else if (message.isAllNotesOff())
    {
        sustainPedal = false;
        releaseAll (false);
    }
    else if (message.isSustainPedalOn())
    {
        trackController (message);
        sustainPedal = true;
    }
    else if (message.isSustainPedalOff())
    {
        trackController (message);
        sustainPedal = false;
        releaseAll (true);
        if (extendedSfz.load())
            for (int n = 0; n < 128; ++n)
                if (pendingRelease[n])
                {
                    pendingRelease[n] = false;
                    fireReleaseTriggers (n, noteChannel[n]);
                }
    }
    else if (message.isPitchWheel())
    {
        const int offset = message.getPitchWheelValue() - 8192;
        pitchBendSemitones = pitchBendRangeSemitones.load() * (float) offset
                           / (offset < 0 ? 8192.0f : 8191.0f);
    }
    else if (message.isController())
    {
        trackController (message);
        const float value = (float) message.getControllerValue() / 127.0f;
        switch (message.getControllerNumber())
        {
            case 1:   modWheel = value; break;
            // CC7 (volume do canal) e CC11 (expressão) se multiplicam, na curva
            // quadrática do General MIDI. O CC121 zera a expressão, não o volume.
            case 7:   channelVolume = value * value; expression = channelVolume * expressionCc; break;
            case 11:  expressionCc = value * value; expression = channelVolume * expressionCc; break;
            case 121: pitchBendSemitones = 0.0f; modWheel = 0.0f; expressionCc = 1.0f; expression = channelVolume; break;
            default:  break;
        }
    }
}

void SamplerProcessor::processBlockBypassed (juce::AudioBuffer<float>& audio, juce::MidiBuffer& midi)
{
    // P7.2: layer do patch que está chegando — mudo e sem voz nenhuma.
    audio.clear();
    midi.clear();
    activeVoices.store (0);
}

void SamplerProcessor::processBlock (juce::AudioBuffer<float>& audio, juce::MidiBuffer& midi)
{    juce::ScopedNoDenormals noDenormals;
    audio.clear();

    // Durante a troca de instrumento (só a troca de ponteiro) este bloco sai mudo.
    const juce::SpinLock::ScopedTryLockType lock (instrumentLock);
    if (! lock.isLocked())
    {
        midi.clear();
        return;
    }

    syncParameters();

    for (const auto metadata : midi)
        handleMidi (metadata.getMessage());
    midi.clear();

    const int numSamples = audio.getNumSamples();
    sampleClock += juce::jmax (0, numSamples);
    if (instrument == nullptr)
    {
        activeVoices.store (0);
        return;
    }
    const auto& regions = instrument->getRegions();
    if (numSamples <= 0 || regions.empty())
    {
        activeVoices.store (0);
        return;
    }
    const bool hermitian = hermiteInterpolation.load (std::memory_order_relaxed);
    const bool stereo = stereoPlayback.load (std::memory_order_relaxed);

    const int numChannels = audio.getNumChannels();
    auto* left = audio.getWritePointer (0);
    auto* right = numChannels > 1 ? audio.getWritePointer (1) : left;

    // Pitch bend e vibrato (mod wheel + vibrato fixo do SGM) por bloco;
    // expressão em rampa, sem cliques.
    const double vibratoDepth = (double) modWheel * (double) modWheelVibratoCents.load()
                              + (double) baseVibratoCents.load();
    const double vibratoCents = vibratoDepth * std::sin (vibratoPhase);
    vibratoPhase = std::fmod (vibratoPhase
                                  + juce::MathConstants<double>::twoPi * (double) vibratoRateHz.load()
                                        * numSamples / currentSampleRate,
                              juce::MathConstants<double>::twoPi);
    const double pitchFactor = std::pow (2.0, ((double) pitchBendSemitones + vibratoCents / 100.0) / 12.0);
    const float expressionStart = expressionSmoothed;
    const float expressionStep = (expression - expressionStart) / (float) numSamples;
    expressionSmoothed = expression;

    const float tailTau = tailSeconds.load (std::memory_order_relaxed);
    const float tailStart = tailStartHz.load (std::memory_order_relaxed);
    const float tailFloor = tailFloorHz.load (std::memory_order_relaxed);

    int active = 0;
    for (auto& voice : voices)
    {
        if (! voice.active)
            continue;

        if (voice.regionIndex < 0 || voice.regionIndex >= (int) regions.size())
        {
            voice.active = false;
            continue;
        }

        const auto& region = regions[(size_t) voice.regionIndex];
        const auto* sample = instrument->getSample (region.sample);
        if (sample == nullptr || ! sample->hasData())
        {
            voice.active = false;
            continue;
        }

        const juce::int64 end = juce::jmin (region.end, sample->frames);
        if (end <= region.start)
        {
            voice.active = false;
            continue;
        }

        const bool looping = loopsEnabled.load() && region.loop && region.loopEnd > region.loopStart + 8
                             && region.loopEnd <= end;
        const double loopStart = (double) region.loopStart;
        const double loopEnd = (double) region.loopEnd;

        // Estéreo real: cada canal do sample vai para o seu lado. O pan da região
        // vira balanço. Em 0, cada lado sai com 0,707, o mesmo nível do mono antigo
        // para conteúdo igual nos dois canais.
        const bool stereoSample = sample->channels == 2 && stereo;
        float sideLeft = voice.gainLeft, sideRight = voice.gainRight;
        if (stereoSample)
        {
            const float pan = juce::jlimit (-1.0f, 1.0f, region.pan);
            sideLeft  = 0.70710678f * (pan > 0.0f ? 1.0f - pan : 1.0f);
            sideRight = 0.70710678f * (pan < 0.0f ? 1.0f + pan : 1.0f);
        }
        const bool monoSample = sample->channels == 1;
        // Lê o canal `ch` (0 = L, 1 = R) do frame `index`; sample mono devolve o mesmo
        // valor nos dois; estéreo com a opção desligada devolve a média (o antigo).
        const auto read = [sample, monoSample, stereoSample] (juce::int64 index, int ch) noexcept
        {
            if (monoSample)
                return sample->at (index);
            const auto base = index * 2;
            if (stereoSample)
                return sample->at (base + ch);
            return (sample->at (base) + sample->at (base + 1)) * 0.5f;
        };

        if (tailTau > 0.0f)
        {
            // Abafamento da cauda: o corte desce com a idade da voz (o ataque fica intacto).
            const float target = juce::jmin (voice.cutoff,
                                             tailFloor + (tailStart - tailFloor) * std::exp (-voice.age / tailTau));
            if (std::abs (target - voice.appliedCutoff) > voice.appliedCutoff * 0.02f)
            {
                voice.appliedCutoff = target;
                const float q = 0.707f + voice.resonance * 9.0f;
                voice.filter.set (target, q, currentSampleRate);
                voice.filterRight.set (target, q, currentSampleRate);
            }
            voice.age += (float) (numSamples / currentSampleRate);
        }

        for (int i = 0; i < numSamples; ++i)
        {
            const float env = voice.envelope.next();
            if (! voice.envelope.isActive())
            {
                voice.active = false;
                break;
            }

            double position = voice.position;
            if (looping && position >= loopEnd)
                position = loopStart + std::fmod (position - loopStart, loopEnd - loopStart);

            const auto frame = (juce::int64) position;
            if (frame >= end - 1)
            {
                voice.active = false;
                break;
            }

            const float fraction = (float) (position - (double) frame);
            float valueLeft, valueRight;
            if (hermitian)
            {
                // P10: 4 pontos em vez de 2. Nos extremos da região, os pontos
                // vizinhos são presos (não leem fora do sample).
                const juce::int64 low = looping ? juce::jmax (region.start, (juce::int64) loopStart)
                                                : region.start;
                const juce::int64 high = looping ? juce::jmin (end - 1, (juce::int64) loopEnd - 1)
                                                 : end - 1;
                const auto i0 = juce::jlimit (low, high, frame - 1);
                const auto i1 = frame;
                const auto i2 = juce::jlimit (low, high, frame + 1);
                const auto i3 = juce::jlimit (low, high, frame + 2);

                valueLeft = catmullRom (read (i0, 0), read (i1, 0), read (i2, 0), read (i3, 0), fraction) / 32768.0f;
                valueRight = stereoSample
                    ? catmullRom (read (i0, 1), read (i1, 1), read (i2, 1), read (i3, 1), fraction) / 32768.0f
                    : valueLeft;
            }
            else
            {
                const float a = read (frame, 0);
                const float b = read (frame + 1, 0);
                valueLeft = (a + (b - a) * fraction) / 32768.0f;
                if (stereoSample)
                {
                    const float c = read (frame, 1);
                    const float d = read (frame + 1, 1);
                    valueRight = (c + (d - c) * fraction) / 32768.0f;
                }
                else
                {
                    valueRight = valueLeft;
                }
            }

            const float amp = env * voice.gain * (expressionStart + expressionStep * (float) (i + 1));
            valueLeft = voice.filter.process (valueLeft) * amp;
            valueRight = stereoSample ? voice.filterRight.process (valueRight) * amp : valueLeft;
            if (right != left)
            {
                left[i] += valueLeft * sideLeft;
                right[i] += valueRight * sideRight;
            }
            else
            {
                left[i] += (valueLeft + valueRight) * 0.5f * 0.707f;
            }

            voice.position += voice.ratio * pitchFactor;
            if (! looping && voice.position >= (double) end)
            {
                voice.active = false;
                break;
            }
        }

        // A voz roubada (fade de 5 ms) já não conta para a polifonia.
        if (voice.active && ! voice.stolen)
            ++active;
    }

    activeVoices.store (active);
}

void SamplerProcessor::getStateInformation (juce::MemoryBlock& destData)
{
    auto state = juce::var (new juce::DynamicObject());
    auto* object = state.getDynamicObject();
    object->setProperty ("file", instrument != nullptr ? instrument->getSourcePath() : juce::String());
    object->setProperty ("bank", currentBank);
    object->setProperty ("program", currentProgram);
    object->setProperty ("attack", (double) values[ParamIndex::attack].load());
    object->setProperty ("decay", (double) values[ParamIndex::decay].load());
    object->setProperty ("sustain", (double) values[ParamIndex::sustain].load());
    object->setProperty ("release", (double) values[ParamIndex::release].load());
    object->setProperty ("cutoff", (double) values[ParamIndex::cutoff].load());
    object->setProperty ("resonance", (double) values[ParamIndex::resonance].load());
    object->setProperty ("velocity", (double) values[ParamIndex::velocity].load());
    object->setProperty ("transpose", (double) values[ParamIndex::transpose].load());
    object->setProperty ("fineTune", (double) values[ParamIndex::fineTune].load());
    object->setProperty ("polyphony", (double) values[ParamIndex::polyphony].load());
    object->setProperty ("gain", (double) values[ParamIndex::outputGain].load());
    object->setProperty ("format", instrument != nullptr ? instrument->getFormat() : juce::String());
    object->setProperty ("loop", loopsEnabled.load());

    const auto text = juce::JSON::toString (state);
    destData.replaceAll (text.toRawUTF8(), (size_t) text.getNumBytesAsUTF8());
}

void SamplerProcessor::setStateInformation (const void* data, int sizeInBytes)
{
    if (data == nullptr || sizeInBytes <= 0)
        return;

    const auto text = juce::String::fromUTF8 (static_cast<const char*> (data), sizeInBytes);
    const auto state = juce::JSON::parse (text);
    if (auto* object = state.getDynamicObject())
    {
        const auto read = [&] (const juce::Identifier& key, float fallback)
        {
            if (! object->hasProperty (key))
                return fallback;
            return (float) (double) object->getProperty (key);
        };

        values[ParamIndex::attack].store (read ("attack", 0.0f));
        values[ParamIndex::decay].store (read ("decay", 0.0f));
        values[ParamIndex::sustain].store (read ("sustain", 1.0f));
        values[ParamIndex::release].store (read ("release", 0.0f));
        values[ParamIndex::cutoff].store (read ("cutoff", 20000.0f));
        values[ParamIndex::resonance].store (read ("resonance", 0.0f));
        values[ParamIndex::velocity].store (read ("velocity", 1.0f));
        values[ParamIndex::transpose].store (read ("transpose", 0.0f));
        values[ParamIndex::fineTune].store (read ("fineTune", 0.0f));
        values[ParamIndex::polyphony].store (read ("polyphony", 64.0f));
        values[ParamIndex::outputGain].store (read ("gain", 0.0f));
        if (object->hasProperty ("loop"))
            loopsEnabled.store ((bool) object->getProperty ("loop"));
        syncParameters();
    }
}
} // namespace preseter
