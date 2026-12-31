#include "PianoProcessor.h"
#include "../MasterClock.h"

#include <cmath>

namespace preseter::native
{
namespace
{
// CCs do próprio Salamander Grand Piano V3 (ver o cabeçalho do .sfz).
constexpr int kCcStringResonance = 20;
constexpr int kCcKeyOff = 21;
constexpr int kCcPedalNoise = 22;

/**
 * Modelos de piano. Os CCs de ressonância/ruído de cada biblioteca (−1 = a
 * biblioteca não tem) e o ajuste de nível. Medido em 30/12 sem compressão
 * nenhuma: um acorde forte (velocity 110) chega perto de 0 dBFS sem acionar o
 * limitador do app. O piano real tem picos ~20 dB acima da média, então fica
 * mais baixo que os outros instrumentos; a "Proteção de pico" (opcional)
 * devolve o volume antigo comprimindo só os picos.
 */
struct PianoModel
{
    const char* name;
    int ccString, ccKeyOff, ccPedal;
    float trimDb;
    /** Sensibilidade ao toque fixa (0..1) ou −1 para usar a do arquivo. Splendid,
        Headroom e CP80 só ligam a sensibilidade por CC no Sforzando. */
    float velTrack;
    /** Peso do "Dynamic Range": bibliotecas normalizadas (todas as camadas no
        mesmo nível) precisam de mais para soar com a dinâmica do Salamander. */
    float dynamicScale;
    /** Abafamento da cauda das notas (s; 0 = não) e corte final (Hz): tira o
        chiado de fundo das gravações mais ruidosas sem tocar no ataque. */
    float tailSeconds, tailFloorHz;
    /** Passa-altas contra o ronco grave da sala (Hz; 0 = não). */
    float rumbleHz;
    /** Passa-baixas contra o ruído de dither acima de 16 kHz (Hz; 0 = não). */
    float airCutHz = 0.0f;
};

constexpr PianoModel kModels[PianoProcessor::kModelCount] = {
    { "Cauda · Salamander", kCcStringResonance, kCcKeyOff, kCcPedalNoise, -9.0f, -1.0f, 1.0f, 0.0f, 0.0f, 0.0f },
    { "Cauda · Steinway",   70, -1, -1, -7.0f, 1.0f, 2.85f, 0.0f, 0.0f, 0.0f },
    { "Cauda · C3",         -1, -1, -1, -2.5f, 1.0f, 2.5f, 1.5f, 3000.0f, 40.0f },
    { "Armário",            -1, -1, -1, -6.0f, 1.0f, 2.5f, 0.0f, 0.0f, 0.0f, 13000.0f },
    { "Elétrico · CP80",    -1, -1, -1, -11.5f, 1.0f, 2.85f, 0.0f, 0.0f, 0.0f },
};

/** Divisões do delay em semínimas: 1/16, 1/8T, 1/8, 1/8., 1/4T, 1/4, 1/4., 1/2. */
constexpr double kDelayBeats[] = { 0.25, 1.0 / 3.0, 0.5, 0.75, 2.0 / 3.0, 1.0, 1.5, 2.0 };
constexpr int kDelayDivisions = (int) (sizeof (kDelayBeats) / sizeof (kDelayBeats[0]));
constexpr double kMaxDelaySeconds = 2.5;

struct PianoProgram
{
    const char* name;
    float master, close, room, amb;
    float string, keyOff, pedal;
    float release, curve, dynamic, bright, width;
    // Palco: timbre (0 normal, 1 soft, 2 mid, 3 bright) e efeitos.
    int timbre = 0;
    float comp = 0.0f;                    // quantidade; 0 desliga
    float eqBass = 0.0f, eqTreble = 0.0f; // dB; os dois 0 desligam o EQ
    int modType = -1;                     // −1 desligado; 0 trem, 1 pan, 2 chorus, 3 phaser
    float modRate = 4.0f, modDepth = 0.5f;
    int delayDiv = -1;                    // −1 desligado
    float delayFeedback = 0.35f, delayMix = 0.2f;
    int reverbType = -1;                  // −1 desligado; 0 room, 1 stage, 2 hall
    float reverbAmount = 0.3f;
};

// Valores físicos (dB, 0..1, %, ...). Curva: 0 suave, 1 normal, 2 firme, 3 fixa.
// Master acertado em 30/12 para todos ficarem perto de -20 dBFS (scripts/measure-levels.js),
// o mesmo nível do mda Piano que o Preseter Piano substituiu.
const PianoProgram kPrograms[] = {
    { "Concert Grand", 2.0f,   0.0f, -14.0f, -24.0f, 0.5f, 0.5f, 0.5f, 0.15f, 1.0f, 0.35f,  0.0f, 100.0f },
    { "Brilhante",     4.0f,   0.0f, -18.0f, -30.0f, 0.4f, 0.4f, 0.4f, 0.10f, 2.0f, 0.40f,  5.0f, 110.0f },
    { "Suave",         1.0f,   0.0f, -14.0f, -22.0f, 0.6f, 0.5f, 0.5f, 0.25f, 0.0f, 0.25f, -6.0f,  90.0f },
    { "Estúdio",       3.5f,   0.0f, -60.0f, -60.0f, 0.5f, 0.4f, 0.3f, 0.10f, 1.0f, 0.35f,  1.0f, 100.0f },
    { "Sala de concerto", -3.5f, -3.0f, -12.0f, -10.0f, 0.6f, 0.5f, 0.5f, 0.20f, 1.0f, 0.40f, 0.0f, 120.0f },
    { "Íntimo",        3.5f,   0.0f, -20.0f, -60.0f, 0.7f, 0.8f, 0.8f, 0.15f, 0.0f, 0.30f, -3.0f,  70.0f },
    // Palco: timbre e efeitos embutidos (o modelo de piano não muda com o programa).
    { "Palco · Pop",    1.0f, 0.0f, -60.0f, -60.0f, 0.4f, 0.4f, 0.3f, 0.10f, 1.0f, 0.40f, 0.0f, 100.0f,
      3, 0.45f, 1.5f, 2.0f, -1, 4.0f, 0.5f, -1, 0.35f, 0.2f, 1, 0.22f },
    { "Palco · Balada", 1.0f, 0.0f, -60.0f, -60.0f, 0.6f, 0.5f, 0.5f, 0.25f, 0.0f, 0.30f, 0.0f, 110.0f,
      1, 0.25f, 0.0f, 0.0f, -1, 4.0f, 0.5f, -1, 0.35f, 0.2f, 2, 0.32f },
    { "Palco · Rock",   0.0f, 0.0f, -60.0f, -60.0f, 0.3f, 0.3f, 0.2f, 0.08f, 2.0f, 0.45f, 0.0f, 100.0f,
      3, 0.7f, 2.5f, 3.0f, -1, 4.0f, 0.5f, -1, 0.35f, 0.2f, 0, 0.18f },
    { "Palco · Tremolo", 1.0f, 0.0f, -60.0f, -60.0f, 0.4f, 0.4f, 0.3f, 0.12f, 1.0f, 0.35f, 0.0f, 100.0f,
      2, 0.3f, 0.0f, 0.0f, 0, 4.5f, 0.45f, -1, 0.35f, 0.2f, 0, 0.2f },
    { "Palco · Chorus", 1.0f, 0.0f, -60.0f, -60.0f, 0.4f, 0.4f, 0.3f, 0.15f, 1.0f, 0.35f, 0.0f, 100.0f,
      3, 0.3f, 0.0f, 1.5f, 2, 0.8f, 0.5f, 3, 0.3f, 0.15f, 2, 0.25f },
    { "Palco · Eco",    1.0f, 0.0f, -60.0f, -60.0f, 0.5f, 0.4f, 0.4f, 0.20f, 1.0f, 0.35f, 0.0f, 110.0f,
      1, 0.2f, 0.0f, 0.0f, -1, 4.0f, 0.5f, 5, 0.4f, 0.22f, 2, 0.35f },
    // Reverb: só o microfone de perto e o reverb do Preseter, sem compressor.
    { "Reverb · Sala",     2.0f, 0.0f, -60.0f, -60.0f, 0.5f, 0.5f, 0.5f, 0.15f, 1.0f, 0.35f, 0.0f, 100.0f,
      0, 0.0f, 0.0f, 0.0f, -1, 4.0f, 0.5f, -1, 0.35f, 0.2f, 0, 0.28f },
    { "Reverb · Palco",    2.0f, 0.0f, -60.0f, -60.0f, 0.5f, 0.5f, 0.5f, 0.15f, 1.0f, 0.35f, 0.0f, 100.0f,
      0, 0.0f, 0.0f, 0.0f, -1, 4.0f, 0.5f, -1, 0.35f, 0.2f, 1, 0.3f },
    { "Reverb · Hall",     1.5f, 0.0f, -60.0f, -60.0f, 0.6f, 0.5f, 0.5f, 0.20f, 1.0f, 0.38f, 0.0f, 110.0f,
      0, 0.0f, 0.0f, 0.0f, -1, 4.0f, 0.5f, -1, 0.35f, 0.2f, 2, 0.35f },
    { "Reverb · Balada",   1.5f, 0.0f, -60.0f, -60.0f, 0.6f, 0.5f, 0.5f, 0.25f, 0.0f, 0.30f, 0.0f, 110.0f,
      1, 0.0f, 0.0f, 0.0f, -1, 4.0f, 0.5f, -1, 0.35f, 0.2f, 2, 0.45f },
    { "Reverb · Catedral", 1.0f, 0.0f, -60.0f, -60.0f, 0.7f, 0.5f, 0.5f, 0.30f, 1.0f, 0.38f, -2.0f, 120.0f,
      0, 0.0f, 0.0f, 0.0f, -1, 4.0f, 0.5f, -1, 0.35f, 0.2f, 2, 0.6f },
};
constexpr int kProgramCount = (int) (sizeof (kPrograms) / sizeof (kPrograms[0]));

int toCc (float normalized) noexcept
{
    return juce::jlimit (0, 127, juce::roundToInt (normalized * 127.0f));
}

void setSamplerPhysical (SamplerProcessor& sampler, int index, float minimum, float maximum, float value)
{
    auto* parameter = sampler.getParameters()[index];
    if (parameter != nullptr)
        parameter->setValue (juce::jlimit (0.0f, 1.0f, (value - minimum) / (maximum - minimum)));
}

/** Faixa logarítmica (frequência, velocidade do LFO): a UI usa a mesma conta. */
juce::NormalisableRange<float> logRange (float minimum, float maximum)
{
    return juce::NormalisableRange<float> (
        minimum, maximum,
        [] (float lo, float hi, float v) { return lo * std::pow (hi / lo, v); },
        [] (float lo, float hi, float x) { return std::log (x / lo) / std::log (hi / lo); });
}
} // namespace

// ---- Carga dos modelos numa thread própria ------------------------------------

class PianoProcessor::Loader final : public juce::Thread
{
public:
    explicit Loader (PianoProcessor& ownerIn) : juce::Thread ("Preseter Piano loader"), owner (ownerIn) {}

    void wake() { event.signal(); }

    /** Esquece a última falha (caminhos mudaram ou o usuário trocou o arquivo). */
    void forgetFailure()
    {
        const juce::ScopedLock lock (failLock);
        failedPath.clear();
    }

    void run() override
    {
        while (! threadShouldExit())
        {
            // Acorda a cada 100 ms para ver se o modelo mudou: o áudio só grava o
            // parâmetro, nada de sinalizar thread a partir do callback de áudio.
            event.wait (100);
            if (threadShouldExit())
                break;

            const int model = juce::jlimit (0, kModelCount - 1, juce::roundToInt (owner.param ("piano_model")));
            const auto path = owner.pathForModel (model);
            juce::String current, failed;
            {
                const juce::ScopedLock lock (owner.pathLock);
                current = owner.libraryPath;
            }
            {
                const juce::ScopedLock lock (failLock);
                failed = failedPath;
            }

            if (path.isEmpty())
            {
                const juce::String marker = "<none:" + juce::String (model) + ">";
                if (owner.loadedModel.load() != model && failed != marker)
                {
                    setFailed (marker);
                    owner.finishLoad (model, {}, false,
                                      juce::String::fromUTF8 ("Biblioteca deste modelo não configurada."));
                }
                continue;
            }
            if (path == current && owner.loaded.load())
            {
                if (owner.loadedModel.load() != model)
                    owner.finishLoad (model, path, true, {});
                continue;
            }
            if (path == failed)
                continue;

            owner.loading.store (true);
            juce::String error;
            bool ok = false;
            const juce::File file (path);
            if (! file.existsAsFile())
                error = juce::String::fromUTF8 ("Biblioteca não encontrada (baixe na Loja): ") + path;
            else
            {
                const juce::ScopedLock lock (owner.loadLock);
                ok = owner.sampler->loadFile (file, 0, 0, error);
            }
            setFailed (ok ? juce::String() : path);
            owner.finishLoad (model, path, ok, error);
            owner.loading.store (false);
        }
    }

private:
    void setFailed (const juce::String& path)
    {
        const juce::ScopedLock lock (failLock);
        failedPath = path;
    }

    PianoProcessor& owner;
    juce::WaitableEvent event;
    juce::CriticalSection failLock;
    juce::String failedPath;
};

juce::AudioProcessorValueTreeState::ParameterLayout PianoProcessor::createLayout()
{
    juce::AudioProcessorValueTreeState::ParameterLayout layout;
    const auto add = [&layout] (const char* id, const char* name, float minimum, float maximum,
                                float step, float defaultValue)
    {
        layout.add (std::make_unique<juce::AudioParameterFloat> (
            juce::ParameterID { id, 1 }, juce::String::fromUTF8 (name),
            juce::NormalisableRange<float> (minimum, maximum, step), defaultValue));
    };
    const auto addLog = [&layout] (const char* id, const char* name, float minimum, float maximum, float defaultValue)
    {
        layout.add (std::make_unique<juce::AudioParameterFloat> (
            juce::ParameterID { id, 1 }, juce::String::fromUTF8 (name), logRange (minimum, maximum), defaultValue));
    };
    const auto& p = kPrograms[0];
    add ("piano_master", "Master", -24.0f, 6.0f, 0.1f, p.master);
    add ("piano_close", "Close", -60.0f, 6.0f, 0.1f, p.close);
    add ("piano_room", "Room", -60.0f, 0.0f, 0.1f, p.room);
    add ("piano_amb", "Amb", -60.0f, 0.0f, 0.1f, p.amb);
    add ("piano_string", "String Resonance", 0.0f, 1.0f, 0.01f, p.string);
    add ("piano_keyoff", "Key Off", 0.0f, 1.0f, 0.01f, p.keyOff);
    add ("piano_pedal", "Pedal Noise", 0.0f, 1.0f, 0.01f, p.pedal);
    add ("piano_release", "Release", 0.0f, 1.0f, 0.01f, p.release);
    add ("piano_curve", "Velocity Curve", 0.0f, 3.0f, 1.0f, p.curve);
    add ("piano_dynamic", "Dynamic Range", 0.0f, 1.0f, 0.01f, p.dynamic);
    add ("piano_bright", "Brightness", -12.0f, 12.0f, 0.1f, p.bright);
    add ("piano_width", "Stereo Width", 0.0f, 200.0f, 1.0f, p.width);
    add ("piano_fine", "Fine Tuning", -50.0f, 50.0f, 0.1f, 0.0f);
    add ("piano_transpose", "Transpose", -24.0f, 24.0f, 1.0f, 0.0f);
    add ("piano_voices", "Polyphony", 16.0f, 256.0f, 1.0f, 128.0f);

    // Painel de palco (no fim, para estados e mapeamentos antigos não mudarem de índice).
    add ("piano_model", "Piano Model", 0.0f, (float) (kModelCount - 1), 1.0f, 0.0f);
    add ("piano_timbre", "Timbre", 0.0f, 3.0f, 1.0f, 0.0f);

    add ("eq_on", "EQ On", 0.0f, 1.0f, 1.0f, 0.0f);
    add ("eq_bass", "EQ Bass", -15.0f, 15.0f, 0.1f, 0.0f);
    add ("eq_mid", "EQ Mid", -15.0f, 15.0f, 0.1f, 0.0f);
    addLog ("eq_midfreq", "EQ Mid Freq", 200.0f, 8000.0f, 1000.0f);
    add ("eq_treble", "EQ Treble", -15.0f, 15.0f, 0.1f, 0.0f);

    add ("comp_on", "Comp On", 0.0f, 1.0f, 1.0f, 0.0f);
    add ("comp_amount", "Comp Amount", 0.0f, 1.0f, 0.01f, 0.4f);

    add ("mod_on", "Mod On", 0.0f, 1.0f, 1.0f, 0.0f);
    add ("mod_type", "Mod Type", 0.0f, 3.0f, 1.0f, 0.0f);
    addLog ("mod_rate", "Mod Rate", 0.1f, 10.0f, 4.0f);
    add ("mod_depth", "Mod Depth", 0.0f, 1.0f, 0.01f, 0.5f);

    add ("dly_on", "Delay On", 0.0f, 1.0f, 1.0f, 0.0f);
    add ("dly_time", "Delay Time", 0.0f, (float) (kDelayDivisions - 1), 1.0f, 2.0f);
    add ("dly_feedback", "Delay Feedback", 0.0f, 0.9f, 0.01f, 0.35f);
    add ("dly_mix", "Delay Mix", 0.0f, 1.0f, 0.01f, 0.25f);
    add ("dly_pingpong", "Delay Ping Pong", 0.0f, 1.0f, 1.0f, 1.0f);

    add ("rev_on", "Reverb On", 0.0f, 1.0f, 1.0f, 0.0f);
    add ("rev_type", "Reverb Type", 0.0f, 2.0f, 1.0f, 1.0f);
    add ("rev_amount", "Reverb Amount", 0.0f, 1.0f, 0.01f, 0.3f);
    add ("rev_tone", "Reverb Tone", 0.0f, 1.0f, 0.01f, 0.5f);

    // Proteção de pico: +8 dB e 5:1 acima de −8 dBFS, só nos picos (o volume e
    // o som de antes). Desligada, o piano sai sem nenhuma compressão.
    add ("peak_on", "Peak Control", 0.0f, 1.0f, 1.0f, 0.0f);
    return layout;
}

PianoProcessor::PianoProcessor()
    : juce::AudioProcessor (BusesProperties().withOutput (juce::String::fromUTF8 ("Saída"), juce::AudioChannelSet::stereo(), true)),
      sampler (std::make_unique<SamplerProcessor>()),
      apvts (*this, nullptr, "PIANO", createLayout())
{
    sampler->setExtendedSfz (true);
    sampler->setModWheelVibratoCents (0.0f);
    sampler->setStereoPlayback (true);
    sampler->setLoopsEnabled (true);
    samplerMidi.ensureSize (4096);
    loader = std::make_unique<Loader> (*this);
    loader->startThread (juce::Thread::Priority::low);
}

PianoProcessor::~PianoProcessor()
{
    if (loader != nullptr)
    {
        loader->signalThreadShouldExit();
        loader->wake();
        // Uma carga grande pode estar no meio: espera bastante antes de desistir.
        loader->stopThread (20000);
    }
}

float PianoProcessor::param (const char* id) const noexcept
{
    if (auto* value = apvts.getRawParameterValue (id))
        return value->load();
    return 0.0f;
}

void PianoProcessor::setParam (const char* id, float physical)
{
    if (auto* parameter = apvts.getParameter (id))
        parameter->setValueNotifyingHost (parameter->convertTo0to1 (physical));
}

bool PianoProcessor::isBusesLayoutSupported (const BusesLayout& layouts) const
{
    return layouts.getMainOutputChannelSet() == juce::AudioChannelSet::stereo()
        && layouts.getMainInputChannelSet() == juce::AudioChannelSet::disabled();
}

void PianoProcessor::prepareToPlay (double sampleRate, int samplesPerBlock)
{
    currentSampleRate = sampleRate > 0.0 ? sampleRate : 44100.0;
    const int block = juce::jmax (512, samplesPerBlock);
    maxBlock = block;
    sampler->setRateAndBufferSizeDetails (currentSampleRate, samplesPerBlock);
    sampler->prepareToPlay (currentSampleRate, samplesPerBlock);
    rumbleModel = -1;
    roomBuffer.setSize (2, block, false, true, false);
    ambBuffer.setSize (2, block, false, true, false);
    fxBuffer.setSize (2, block, false, true, false);

    roomReverb.setSampleRate (currentSampleRate);
    ambReverb.setSampleRate (currentSampleRate);
    fxReverb.setSampleRate (currentSampleRate);
    juce::Reverb::Parameters room;
    room.roomSize = 0.38f;
    room.damping = 0.55f;
    room.wetLevel = 1.0f;
    room.dryLevel = 0.0f;
    room.width = 0.9f;
    roomReverb.setParameters (room);
    juce::Reverb::Parameters amb;
    amb.roomSize = 0.86f;
    amb.damping = 0.35f;
    amb.wetLevel = 1.0f;
    amb.dryLevel = 0.0f;
    amb.width = 1.0f;
    ambReverb.setParameters (amb);
    roomReverb.reset();
    ambReverb.reset();
    fxReverb.reset();

    const juce::dsp::ProcessSpec mono { currentSampleRate, (juce::uint32) block, 1 };
    shelfLeft.prepare (mono);
    shelfRight.prepare (mono);
    for (size_t c = 0; c < 2; ++c)
    {
        for (auto* filter : { &timbreShelf[c], &timbrePeak[c], &eqLow[c], &eqMid[c], &eqHigh[c], &rumbleCut[c], &airCut[c], &airCut[c + 2] })
        {
            filter->prepare (mono);
            filter->reset();
        }
    }
    const juce::dsp::ProcessSpec stereo { currentSampleRate, (juce::uint32) block, 2 };
    compressor.prepare (stereo);
    compressor.setAttack (8.0f);
    compressor.setRelease (140.0f);
    chorus.prepare (stereo);
    phaser.prepare (stereo);
    chorus.reset();
    phaser.reset();

    delayLine.setSize (2, (int) std::ceil (kMaxDelaySeconds * currentSampleRate) + 4, false, true, false);
    delayLine.clear();
    delayWrite = 0;
    delayTail = 0;
    delayDamp[0] = delayDamp[1] = 0.0f;
    delaySmoothed = -1.0f;

    shelfDb = 1000.0f;
    timbreMode = -1;
    for (auto& key : eqKey)
        key = 100000.0f;
    compAmount = -1.0f;
    modType = -1;
    modRate = modDepth = -1.0f;
    reverbType = -1;
    reverbTone = -1.0f;
    updateFilters();
    updateEffects();
    // O sampler foi preparado de novo: reenvia CCs e parâmetros.
    sentCc[0] = sentCc[1] = sentCc[2] = -1;
    lastRelease = lastDynamic = -1.0f;
    lastFine = lastTranspose = -1000.0f;
    lastVoices = -1;
    syncSampler();
}

void PianoProcessor::updateFilters()
{
    const float db = param ("piano_bright");
    if (std::abs (db - shelfDb) >= 0.01f)
    {
        shelfDb = db;
        auto coefficients = juce::dsp::IIR::Coefficients<float>::makeHighShelf (
            currentSampleRate, 2800.0, 0.7071, juce::Decibels::decibelsToGain (db));
        *shelfLeft.coefficients = *coefficients;
        *shelfRight.coefficients = *coefficients;
    }

    // Timbre do painel de palco: Soft escurece, Mid destaca o meio, Bright abre o agudo.
    const int timbre = juce::jlimit (0, 3, juce::roundToInt (param ("piano_timbre")));
    if (timbre != timbreMode)
    {
        timbreMode = timbre;
        using C = juce::dsp::IIR::Coefficients<float>;
        juce::ReferenceCountedObjectPtr<C> shelf, peak;
        switch (timbre)
        {
            case 1: // Soft
                shelf = C::makeHighShelf (currentSampleRate, 2500.0, 0.6, juce::Decibels::decibelsToGain (-7.0f));
                peak = C::makePeakFilter (currentSampleRate, 250.0, 0.8, juce::Decibels::decibelsToGain (1.5f));
                break;
            case 2: // Mid
                shelf = C::makeLowShelf (currentSampleRate, 180.0, 0.7, juce::Decibels::decibelsToGain (-3.0f));
                peak = C::makePeakFilter (currentSampleRate, 1300.0, 0.7, juce::Decibels::decibelsToGain (5.0f));
                break;
            case 3: // Bright
                shelf = C::makeHighShelf (currentSampleRate, 3500.0, 0.7, juce::Decibels::decibelsToGain (6.0f));
                peak = C::makePeakFilter (currentSampleRate, 220.0, 0.8, juce::Decibels::decibelsToGain (-2.5f));
                break;
            default: // Normal: não processa (ver processBlock)
                shelf = C::makeHighShelf (currentSampleRate, 3000.0, 0.7, 1.0f);
                peak = C::makePeakFilter (currentSampleRate, 1000.0, 0.7, 1.0f);
                break;
        }
        for (size_t c = 0; c < 2; ++c)
        {
            *timbreShelf[c].coefficients = *shelf;
            *timbrePeak[c].coefficients = *peak;
        }
    }
}

void PianoProcessor::updateEffects()
{
    using C = juce::dsp::IIR::Coefficients<float>;
    const float bass = param ("eq_bass"), mid = param ("eq_mid"), freq = param ("eq_midfreq"), treble = param ("eq_treble");
    if (bass != eqKey[0])
    {
        eqKey[0] = bass;
        auto coefficients = C::makeLowShelf (currentSampleRate, 110.0, 0.7, juce::Decibels::decibelsToGain (bass));
        for (auto& f : eqLow)
            *f.coefficients = *coefficients;
    }
    if (mid != eqKey[1] || freq != eqKey[2])
    {
        eqKey[1] = mid;
        eqKey[2] = freq;
        const double f0 = juce::jlimit (100.0, currentSampleRate * 0.45, (double) freq);
        auto coefficients = C::makePeakFilter (currentSampleRate, f0, 0.9, juce::Decibels::decibelsToGain (mid));
        for (auto& f : eqMid)
            *f.coefficients = *coefficients;
    }
    if (treble != eqKey[3])
    {
        eqKey[3] = treble;
        auto coefficients = C::makeHighShelf (currentSampleRate, juce::jmin (6000.0, currentSampleRate * 0.4), 0.7,
                                              juce::Decibels::decibelsToGain (treble));
        for (auto& f : eqHigh)
            *f.coefficients = *coefficients;
    }

    const float amount = param ("comp_amount");
    if (amount != compAmount)
    {
        compAmount = amount;
        const float threshold = -8.0f - 22.0f * amount;
        const float ratio = 1.5f + 4.5f * amount;
        compressor.setThreshold (threshold);
        compressor.setRatio (ratio);
        // Compensação parcial da redução no limiar, para o nível não cair muito.
        compMakeup = juce::Decibels::decibelsToGain (0.35f * (-threshold) * (1.0f - 1.0f / ratio));
    }

    const int type = juce::jlimit (0, 3, juce::roundToInt (param ("mod_type")));
    const float rate = param ("mod_rate"), depth = param ("mod_depth");
    if (type != modType || rate != modRate || depth != modDepth)
    {
        modType = type;
        modRate = rate;
        modDepth = depth;
        chorus.setRate (juce::jlimit (0.05f, 5.0f, rate * 0.5f));
        chorus.setDepth (0.15f + 0.6f * depth);
        chorus.setCentreDelay (9.0f);
        chorus.setFeedback (0.1f);
        chorus.setMix (0.5f);
        phaser.setRate (juce::jlimit (0.05f, 5.0f, rate * 0.25f));
        phaser.setDepth (0.3f + 0.6f * depth);
        phaser.setCentreFrequency (900.0f);
        phaser.setFeedback (0.45f);
        phaser.setMix (0.5f);
    }

    const int rType = juce::jlimit (0, 2, juce::roundToInt (param ("rev_type")));
    const float tone = param ("rev_tone");
    if (rType != reverbType || tone != reverbTone)
    {
        reverbType = rType;
        reverbTone = tone;
        juce::Reverb::Parameters p;
        const float sizes[3] = { 0.42f, 0.66f, 0.88f };
        p.roomSize = sizes[rType];
        p.damping = juce::jlimit (0.05f, 0.95f, 0.85f - 0.75f * tone);
        p.wetLevel = 1.0f;
        p.dryLevel = 0.0f;
        p.width = rType == 0 ? 0.8f : 1.0f;
        fxReverb.setParameters (p);
    }
}

void PianoProcessor::syncSampler()
{
    const float release = param ("piano_release");
    if (release != lastRelease)
    {
        lastRelease = release;
        // 0..1 → 0..3 s somados ao release dos samples (curva quadrática).
        setSamplerPhysical (*sampler, SamplerProcessor::release, 0.0f, 5.0f, release * release * 3.0f);
    }
    const float scale = kModels[juce::jlimit (0, kModelCount - 1, modelForCc.load())].dynamicScale;
    const float dynamic = juce::jmin (1.0f, param ("piano_dynamic") * scale);
    if (dynamic != lastDynamic)
    {
        lastDynamic = dynamic;
        setSamplerPhysical (*sampler, SamplerProcessor::velocity, 0.0f, 1.0f, dynamic);
    }
    const float fine = param ("piano_fine");
    if (fine != lastFine)
    {
        lastFine = fine;
        setSamplerPhysical (*sampler, SamplerProcessor::fineTune, -100.0f, 100.0f, fine);
    }
    const float transpose = param ("piano_transpose");
    if (transpose != lastTranspose)
    {
        lastTranspose = transpose;
        setSamplerPhysical (*sampler, SamplerProcessor::transpose, -24.0f, 24.0f, transpose);
    }
    const int voices = juce::roundToInt (param ("piano_voices"));
    if (voices != lastVoices)
    {
        lastVoices = voices;
        sampler->setPolyphonyLimit (voices);
    }
}

void PianoProcessor::processBlockBypassed (juce::AudioBuffer<float>& audio, juce::MidiBuffer& midi)
{
    audio.clear();
    midi.clear();
}

void PianoProcessor::processBlock (juce::AudioBuffer<float>& audio, juce::MidiBuffer& midi)
{
    juce::ScopedNoDenormals noDenormals;
    const int numSamples = audio.getNumSamples();
    if (numSamples <= 0)
    {
        midi.clear();
        return;
    }

    syncSampler();
    updateFilters();
    updateEffects();

    // CCs internos do modelo carregado (ruídos e ressonância) e a curva de velocity.
    samplerMidi.clear();
    const auto& model = kModels[juce::jlimit (0, kModelCount - 1, modelForCc.load())];
    const int ccs[3] = { model.ccString, model.ccKeyOff, model.ccPedal };
    const int values[3] = { toCc (param ("piano_string")), toCc (param ("piano_keyoff")), toCc (param ("piano_pedal")) };
    if (resendCc.exchange (false))
        sentCc[0] = sentCc[1] = sentCc[2] = -1;
    for (int i = 0; i < 3; ++i)
        if (ccs[i] >= 0 && values[i] != sentCc[i])
        {
            sentCc[i] = values[i];
            samplerMidi.addEvent (juce::MidiMessage::controllerEvent (1, ccs[i], values[i]), 0);
        }

    const int curve = juce::roundToInt (param ("piano_curve"));
    for (const auto metadata : midi)
    {
        auto message = metadata.getMessage();
        if (message.isNoteOn())
        {
            float v = (float) message.getVelocity() / 127.0f;
            switch (curve)
            {
                case 0:  v = std::pow (v, 0.65f); break; // suave: toca mais forte com menos força
                case 2:  v = std::pow (v, 1.5f); break;  // firme
                case 3:  v = 100.0f / 127.0f; break;     // fixa
                default: break;
            }
            message.setVelocity (juce::jlimit (1.0f / 127.0f, 1.0f, v));
        }
        // Piano acústico não tem pitch bend nem modulação: as rodas ficam
        // livres para o MIDI learn (ex.: CC1 → Room) sem mexer na afinação.
        if (message.isPitchWheel())
            continue;
        // Os CCs 20..22 são internos: o teclado não os altera. O CC1 não
        // modula o piano.
        if (message.isController())
        {
            const int cc = message.getControllerNumber();
            if (cc == 1 || cc == kCcStringResonance || cc == kCcKeyOff || cc == kCcPedalNoise)
                continue;
        }
        samplerMidi.addEvent (message, metadata.samplePosition);
    }
    midi.clear();

    sampler->processBlock (audio, samplerMidi);
    samplerMidi.clear();

    if (audio.getNumChannels() < 2)
        return;

    auto* left = audio.getWritePointer (0);
    auto* right = audio.getWritePointer (1);

    // Passa-altas contra o ronco grave de algumas gravações (por modelo).
    const int modelNow = juce::jlimit (0, kModelCount - 1, modelForCc.load());
    if (modelNow != rumbleModel)
    {
        rumbleModel = modelNow;
        if (kModels[modelNow].airCutHz > 0.0f)
        {
            auto lp = juce::dsp::IIR::Coefficients<float>::makeLowPass (currentSampleRate, kModels[modelNow].airCutHz, 0.707);
            for (size_t c = 0; c < 4; ++c)
            {
                *airCut[c].coefficients = *lp;
                airCut[c].reset();
            }
        }
        if (kModels[modelNow].rumbleHz > 0.0f)
        {
            auto hp = juce::dsp::IIR::Coefficients<float>::makeHighPass (currentSampleRate, kModels[modelNow].rumbleHz, 0.707);
            for (size_t c = 0; c < 2; ++c)
            {
                *rumbleCut[c].coefficients = *hp;
                rumbleCut[c].reset();
            }
        }
    }
    const bool rumbleOn = kModels[modelNow].rumbleHz > 0.0f;
    const bool airCutOn = kModels[modelNow].airCutHz > 0.0f;

    // Timbre, brilho (high shelf) e largura estéreo (M/S).
    const bool timbreOn = timbreMode > 0;
    for (int i = 0; i < numSamples; ++i)
    {
        float l = left[i], r = right[i];
        if (rumbleOn)
        {
            l = rumbleCut[0].processSample (l);
            r = rumbleCut[1].processSample (r);
        }
        if (airCutOn)
        {
            // Dois estágios (24 dB/oitava).
            l = airCut[2].processSample (airCut[0].processSample (l));
            r = airCut[3].processSample (airCut[1].processSample (r));
        }
        if (timbreOn)
        {
            l = timbrePeak[0].processSample (timbreShelf[0].processSample (l));
            r = timbrePeak[1].processSample (timbreShelf[1].processSample (r));
        }
        left[i] = shelfLeft.processSample (l);
        right[i] = shelfRight.processSample (r);
    }
    const float width = param ("piano_width") / 100.0f;
    if (std::abs (width - 1.0f) > 0.001f)
        for (int i = 0; i < numSamples; ++i)
        {
            const float mid = 0.5f * (left[i] + right[i]);
            const float side = 0.5f * (left[i] - right[i]) * width;
            left[i] = mid + side;
            right[i] = mid - side;
        }

    // Close (direto), Room e Amb (duas salas de reverb).
    const auto gainOf = [] (float db) { return db <= -59.9f ? 0.0f : juce::Decibels::decibelsToGain (db); };
    const float close = gainOf (param ("piano_close"));
    const float room = gainOf (param ("piano_room"));
    const float amb = gainOf (param ("piano_amb"));
    const float master = juce::Decibels::decibelsToGain (param ("piano_master")) * modelTrim.load();

    const bool fits = roomBuffer.getNumSamples() >= numSamples && ambBuffer.getNumSamples() >= numSamples;
    if (fits && room > 0.0f)
    {
        roomBuffer.copyFrom (0, 0, audio, 0, 0, numSamples);
        roomBuffer.copyFrom (1, 0, audio, 1, 0, numSamples);
        roomReverb.processStereo (roomBuffer.getWritePointer (0), roomBuffer.getWritePointer (1), numSamples);
    }
    if (fits && amb > 0.0f)
    {
        ambBuffer.copyFrom (0, 0, audio, 0, 0, numSamples);
        ambBuffer.copyFrom (1, 0, audio, 1, 0, numSamples);
        ambReverb.processStereo (ambBuffer.getWritePointer (0), ambBuffer.getWritePointer (1), numSamples);
    }

    audio.applyGain (close);
    if (fits && room > 0.0f)
    {
        audio.addFrom (0, 0, roomBuffer, 0, 0, numSamples, room);
        audio.addFrom (1, 0, roomBuffer, 1, 0, numSamples, room);
    }
    if (fits && amb > 0.0f)
    {
        audio.addFrom (0, 0, ambBuffer, 0, 0, numSamples, amb);
        audio.addFrom (1, 0, ambBuffer, 1, 0, numSamples, amb);
    }

    // Efeitos de palco, em pedaços do tamanho preparado.
    for (int start = 0; start < numSamples; start += maxBlock)
        processEffects (left + start, right + start, juce::jmin (maxBlock, numSamples - start));

    audio.applyGain (master);

    // Proteção de pico: +8 dB (o volume de antes) e só os picos comprimidos.
    if (param ("peak_on") > 0.5f)
    {
        audio.applyGain (juce::Decibels::decibelsToGain (8.0f));
        controlPeaks (left, right, numSamples);
    }
}

void PianoProcessor::controlPeaks (float* left, float* right, int numSamples) noexcept
{
    constexpr float kThreshold = 0.4f; // −8 dBFS
    constexpr float kSlope = 1.0f - 1.0f / 5.0f;
    const float attack = (float) (1.0 - std::exp (-1.0 / (0.0005 * currentSampleRate)));
    const float release = (float) (1.0 - std::exp (-1.0 / (0.120 * currentSampleRate)));
    for (int i = 0; i < numSamples; ++i)
    {
        const float level = juce::jmax (std::abs (left[i]), std::abs (right[i]));
        peakEnvelope += (level - peakEnvelope) * (level > peakEnvelope ? attack : release);
        if (peakEnvelope <= kThreshold)
            continue;
        const float overDb = juce::Decibels::gainToDecibels (peakEnvelope / kThreshold);
        const float gain = juce::Decibels::decibelsToGain (-overDb * kSlope);
        left[i] *= gain;
        right[i] *= gain;
    }
    if (! std::isfinite (peakEnvelope))
        peakEnvelope = 0.0f;
}

void PianoProcessor::processEffects (float* left, float* right, int numSamples)
{
    // EQ de 3 bandas.
    if (param ("eq_on") > 0.5f)
        for (int i = 0; i < numSamples; ++i)
        {
            left[i] = eqHigh[0].processSample (eqMid[0].processSample (eqLow[0].processSample (left[i])));
            right[i] = eqHigh[1].processSample (eqMid[1].processSample (eqLow[1].processSample (right[i])));
        }

    float* channels[2] { left, right };
    juce::dsp::AudioBlock<float> block (channels, 2, (size_t) numSamples);
    juce::dsp::ProcessContextReplacing<float> context (block);

    // Compressor.
    if (param ("comp_on") > 0.5f)
    {
        compressor.process (context);
        block.multiplyBy (compMakeup);
    }

    // Modulação: tremolo, auto-pan, chorus ou phaser.
    if (param ("mod_on") > 0.5f)
    {
        const double increment = (double) modRate / currentSampleRate;
        switch (modType)
        {
            case 0: // Tremolo
                for (int i = 0; i < numSamples; ++i)
                {
                    const float lfo = 0.5f + 0.5f * (float) std::sin (juce::MathConstants<double>::twoPi * modPhase);
                    const float gain = 1.0f - modDepth * 0.9f * lfo;
                    left[i] *= gain;
                    right[i] *= gain;
                    modPhase += increment;
                    if (modPhase >= 1.0) modPhase -= 1.0;
                }
                break;
            case 1: // Pan (lei de potência constante; no centro o ganho é 1)
                for (int i = 0; i < numSamples; ++i)
                {
                    const float pan = modDepth * (float) std::sin (juce::MathConstants<double>::twoPi * modPhase);
                    const float gl = std::sqrt (1.0f - pan);
                    const float gr = std::sqrt (1.0f + pan);
                    left[i] *= gl;
                    right[i] *= gr;
                    modPhase += increment;
                    if (modPhase >= 1.0) modPhase -= 1.0;
                }
                break;
            case 2:
                chorus.process (context);
                break;
            default:
                phaser.process (context);
                break;
        }
    }

    // Delay no tempo do app (relógio mestre), com realimentação abafada e ping-pong.
    // Desligado, a linha só esvazia: as repetições somem sozinhas, sem corte.
    const bool delayOn = param ("dly_on") > 0.5f;
    const int delayLength = delayLine.getNumSamples();
    if (delayOn)
        delayTail = delayLength * 6;
    if (delayLength > 8 && delayTail > 0)
    {
        double bpm = 120.0;
        if (masterClock != nullptr)
            bpm = juce::jlimit (20.0, 300.0, masterClock->tempoAtBlockStart());
        const int division = juce::jlimit (0, kDelayDivisions - 1, juce::roundToInt (param ("dly_time")));
        const float target = (float) juce::jlimit (10.0, (double) (delayLength - 4),
                                                  kDelayBeats[division] * 60.0 / bpm * currentSampleRate);
        if (delaySmoothed < 0.0f)
            delaySmoothed = target;
        const float feedback = param ("dly_feedback");
        const float mix = param ("dly_mix");
        const bool pingPong = param ("dly_pingpong") > 0.5f;
        constexpr float dampCoef = 0.35f;
        auto* dl = delayLine.getWritePointer (0);
        auto* dr = delayLine.getWritePointer (1);
        for (int i = 0; i < numSamples; ++i)
        {
            delaySmoothed += 0.0005f * (target - delaySmoothed);
            float readPos = (float) delayWrite - delaySmoothed;
            if (readPos < 0.0f)
                readPos += (float) delayLength;
            const int i0 = juce::jlimit (0, delayLength - 1, (int) readPos);
            const int i1 = (i0 + 1) % delayLength;
            const float frac = readPos - (float) (int) readPos;
            const float wl = dl[i0] + frac * (dl[i1] - dl[i0]);
            const float wr = dr[i0] + frac * (dr[i1] - dr[i0]);
            delayDamp[0] += dampCoef * (wl - delayDamp[0]);
            delayDamp[1] += dampCoef * (wr - delayDamp[1]);
            const float inL = delayOn ? left[i] : 0.0f;
            const float inR = delayOn ? right[i] : 0.0f;
            if (pingPong)
            {
                dl[delayWrite] = 0.5f * (inL + inR) + feedback * delayDamp[1];
                dr[delayWrite] = feedback * delayDamp[0];
            }
            else
            {
                dl[delayWrite] = inL + feedback * delayDamp[0];
                dr[delayWrite] = inR + feedback * delayDamp[1];
            }
            left[i] += mix * wl;
            right[i] += mix * wr;
            if (++delayWrite >= delayLength)
                delayWrite = 0;
        }
        if (! delayOn)
        {
            delayTail -= numSamples;
            if (delayTail <= 0)
            {
                delayLine.clear();
                delayDamp[0] = delayDamp[1] = 0.0f;
            }
        }
    }

    // Reverb Room/Stage/Hall.
    if (param ("rev_on") > 0.5f && fxBuffer.getNumSamples() >= numSamples)
    {
        const float amount = param ("rev_amount");
        fxBuffer.copyFrom (0, 0, left, numSamples);
        fxBuffer.copyFrom (1, 0, right, numSamples);
        fxReverb.processStereo (fxBuffer.getWritePointer (0), fxBuffer.getWritePointer (1), numSamples);
        const float wet = 0.6f * amount;
        const float dry = 1.0f - 0.25f * amount;
        const auto* wl = fxBuffer.getReadPointer (0);
        const auto* wr = fxBuffer.getReadPointer (1);
        for (int i = 0; i < numSamples; ++i)
        {
            left[i] = dry * left[i] + wet * wl[i];
            right[i] = dry * right[i] + wet * wr[i];
        }
    }
}

int PianoProcessor::getNumPrograms()
{
    return kProgramCount;
}

const juce::String PianoProcessor::getProgramName (int index)
{
    if (index < 0 || index >= kProgramCount)
        return {};
    return juce::String::fromUTF8 (kPrograms[index].name);
}

void PianoProcessor::setCurrentProgram (int index)
{
    index = juce::jlimit (0, kProgramCount - 1, index);
    currentProgram = index;
    const auto& p = kPrograms[index];
    setParam ("piano_master", p.master);
    setParam ("piano_close", p.close);
    setParam ("piano_room", p.room);
    setParam ("piano_amb", p.amb);
    setParam ("piano_string", p.string);
    setParam ("piano_keyoff", p.keyOff);
    setParam ("piano_pedal", p.pedal);
    setParam ("piano_release", p.release);
    setParam ("piano_curve", p.curve);
    setParam ("piano_dynamic", p.dynamic);
    setParam ("piano_bright", p.bright);
    setParam ("piano_width", p.width);
    // O modelo não muda com o programa (trocar de biblioteca é pesado).
    setParam ("piano_timbre", (float) p.timbre);
    setParam ("comp_on", p.comp > 0.0f ? 1.0f : 0.0f);
    if (p.comp > 0.0f)
        setParam ("comp_amount", p.comp);
    setParam ("eq_on", (p.eqBass != 0.0f || p.eqTreble != 0.0f) ? 1.0f : 0.0f);
    setParam ("eq_bass", p.eqBass);
    setParam ("eq_mid", 0.0f);
    setParam ("eq_midfreq", 1000.0f);
    setParam ("eq_treble", p.eqTreble);
    setParam ("mod_on", p.modType >= 0 ? 1.0f : 0.0f);
    if (p.modType >= 0)
    {
        setParam ("mod_type", (float) p.modType);
        setParam ("mod_rate", p.modRate);
        setParam ("mod_depth", p.modDepth);
    }
    setParam ("dly_on", p.delayDiv >= 0 ? 1.0f : 0.0f);
    if (p.delayDiv >= 0)
    {
        setParam ("dly_time", (float) p.delayDiv);
        setParam ("dly_feedback", p.delayFeedback);
        setParam ("dly_mix", p.delayMix);
        setParam ("dly_pingpong", 1.0f);
    }
    setParam ("rev_on", p.reverbType >= 0 ? 1.0f : 0.0f);
    if (p.reverbType >= 0)
    {
        setParam ("rev_type", (float) p.reverbType);
        setParam ("rev_amount", p.reverbAmount);
        setParam ("rev_tone", 0.5f);
    }
}

juce::String PianoProcessor::pathForModel (int model) const
{
    const juce::ScopedLock lock (pathLock);
    return juce::isPositiveAndBelow (model, modelPaths.size()) ? modelPaths[model] : juce::String();
}

void PianoProcessor::finishLoad (int model, const juce::String& path, bool ok, const juce::String& error)
{
    {
        const juce::ScopedLock lock (pathLock);
        if (ok)
        {
            libraryPath = path;
            loadError.clear();
        }
        else
            loadError = error;
    }
    if (ok)
    {
        loaded.store (true);
        loadedModel.store (model);
        modelForCc.store (model);
        const auto& info = kModels[juce::jlimit (0, kModelCount - 1, model)];
        modelTrim.store (juce::Decibels::decibelsToGain (info.trimDb));
        sampler->setVelTrackOverride (info.velTrack);
        sampler->setTailDamping (info.tailSeconds, 16000.0f, info.tailFloorHz);
        resendCc.store (true);
    }
}

bool PianoProcessor::loadLibrary (const juce::File& file, juce::String& error)
{
    if (! file.existsAsFile())
    {
        error = juce::String::fromUTF8 ("Salamander Grand Piano não encontrado: ") + file.getFullPathName();
        const juce::ScopedLock lock (pathLock);
        loadError = error;
        return false;
    }
    bool ok;
    {
        const juce::ScopedLock lock (loadLock);
        ok = sampler->loadFile (file, 0, 0, error);
    }
    if (! ok)
    {
        const juce::ScopedLock lock (pathLock);
        loadError = error;
        return false;
    }
    // Qual modelo é este arquivo? (o load inicial do layer é o Salamander)
    int model = 0;
    {
        const juce::ScopedLock lock (pathLock);
        const auto full = file.getFullPathName();
        for (int i = 0; i < juce::jmin (kModelCount, modelPaths.size()); ++i)
            if (modelPaths[i] == full)
                model = i;
    }
    finishLoad (model, file.getFullPathName(), true, {});
    return true;
}

void PianoProcessor::setLibraryPaths (const juce::StringArray& paths)
{
    {
        const juce::ScopedLock lock (pathLock);
        modelPaths = paths;
        // O load inicial veio pelo samplePath: descobre qual modelo ele é.
        for (int i = 0; i < juce::jmin (kModelCount, modelPaths.size()); ++i)
            if (loaded.load() && modelPaths[i] == libraryPath)
            {
                loadedModel.store (i);
                modelForCc.store (i);
                modelTrim.store (juce::Decibels::decibelsToGain (kModels[i].trimDb));
                sampler->setVelTrackOverride (kModels[i].velTrack);
                sampler->setTailDamping (kModels[i].tailSeconds, 16000.0f, kModels[i].tailFloorHz);
            }
    }
    if (loader != nullptr)
    {
        loader->forgetFailure();
        loader->wake();
    }
}

bool PianoProcessor::waitForLoad (int timeoutMs)
{
    const auto deadline = juce::Time::getMillisecondCounter() + (juce::uint32) juce::jmax (0, timeoutMs);
    // Dá tempo para o loader perceber a mudança antes de olhar o "loading".
    juce::Thread::sleep (250);
    while (juce::Time::getMillisecondCounter() < deadline)
    {
        const int model = juce::jlimit (0, kModelCount - 1, juce::roundToInt (param ("piano_model")));
        if (! loading.load())
        {
            if (loadedModel.load() == model)
                return true;
            const juce::ScopedLock lock (pathLock);
            if (loadError.isNotEmpty())
                return false;
        }
        juce::Thread::sleep (20);
    }
    return false;
}

juce::var PianoProcessor::describeLibrary() const
{
    auto result = juce::var (new juce::DynamicObject());
    auto* object = result.getDynamicObject();
    const juce::ScopedLock lock (pathLock);
    object->setProperty ("loaded", loaded.load());
    object->setProperty ("path", libraryPath);
    object->setProperty ("error", loadError);
    object->setProperty ("loading", loading.load());
    object->setProperty ("model", loadedModel.load());
    juce::Array<juce::var> available;
    juce::Array<juce::var> names;
    for (int i = 0; i < kModelCount; ++i)
    {
        const auto path = i < modelPaths.size() ? modelPaths[i] : juce::String();
        available.add (path.isNotEmpty() && juce::File (path).existsAsFile());
        names.add (juce::String::fromUTF8 (kModels[i].name));
    }
    object->setProperty ("available", available);
    object->setProperty ("models", names);
    return result;
}

void PianoProcessor::getStateInformation (juce::MemoryBlock& destData)
{
    auto state = apvts.copyState();
    state.setProperty ("pianoProgram", currentProgram, nullptr);
    if (auto xml = state.createXml())
        copyXmlToBinary (*xml, destData);
}

void PianoProcessor::setStateInformation (const void* data, int sizeInBytes)
{
    if (data == nullptr || sizeInBytes <= 0)
        return;
    // Estados antigos (mda Piano) não são deste formato: ficam os padrões.
    auto xml = getXmlFromBinary (data, sizeInBytes);
    if (xml == nullptr)
        return;
    auto state = juce::ValueTree::fromXml (*xml);
    if (! state.isValid() || ! state.hasType (apvts.state.getType()))
        return;
    apvts.replaceState (state);
    currentProgram = juce::jlimit (0, kProgramCount - 1, (int) state.getProperty ("pianoProgram", 0));
    if (loader != nullptr)
        loader->wake();
}
} // namespace preseter::native
