#include "PianoProcessor.h"

#include <cmath>

namespace preseter::native
{
namespace
{
// CCs do próprio Salamander Grand Piano V3 (ver o cabeçalho do .sfz).
constexpr int kCcStringResonance = 20;
constexpr int kCcKeyOff = 21;
constexpr int kCcPedalNoise = 22;

struct PianoProgram
{
    const char* name;
    float master, close, room, amb;
    float string, keyOff, pedal;
    float release, curve, dynamic, bright, width;
};

// Valores físicos (dB, 0..1, %, ...). Curva: 0 suave, 1 normal, 2 firme, 3 fixa.
// Master acertado em 30/12 para todos ficarem perto de -20 dBFS (scripts/measure-levels.js),
// o mesmo nível do mda Piano que o Preseter Piano substituiu.
constexpr PianoProgram kPrograms[] = {
    { "Concert Grand", 2.0f,   0.0f, -14.0f, -24.0f, 0.5f, 0.5f, 0.5f, 0.15f, 1.0f, 0.35f,  0.0f, 100.0f },
    { "Brilhante",     4.0f,   0.0f, -18.0f, -30.0f, 0.4f, 0.4f, 0.4f, 0.10f, 2.0f, 0.40f,  5.0f, 110.0f },
    { "Suave",         1.0f,   0.0f, -14.0f, -22.0f, 0.6f, 0.5f, 0.5f, 0.25f, 0.0f, 0.25f, -6.0f,  90.0f },
    { "Estúdio",       3.5f,   0.0f, -60.0f, -60.0f, 0.5f, 0.4f, 0.3f, 0.10f, 1.0f, 0.35f,  1.0f, 100.0f },
    { "Sala de concerto", -3.5f, -3.0f, -12.0f, -10.0f, 0.6f, 0.5f, 0.5f, 0.20f, 1.0f, 0.40f, 0.0f, 120.0f },
    { "Íntimo",        3.5f,   0.0f, -20.0f, -60.0f, 0.7f, 0.8f, 0.8f, 0.15f, 0.0f, 0.30f, -3.0f,  70.0f },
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
} // namespace

juce::AudioProcessorValueTreeState::ParameterLayout PianoProcessor::createLayout()
{
    juce::AudioProcessorValueTreeState::ParameterLayout layout;
    const auto add = [&layout] (const char* id, const char* name, float minimum, float maximum,
                                float step, float defaultValue)
    {
        layout.add (std::make_unique<juce::AudioParameterFloat> (
            juce::ParameterID { id, 1 }, name,
            juce::NormalisableRange<float> (minimum, maximum, step), defaultValue));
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
    sampler->setRateAndBufferSizeDetails (currentSampleRate, samplesPerBlock);
    sampler->prepareToPlay (currentSampleRate, samplesPerBlock);
    roomBuffer.setSize (2, block, false, true, false);
    ambBuffer.setSize (2, block, false, true, false);

    roomReverb.setSampleRate (currentSampleRate);
    ambReverb.setSampleRate (currentSampleRate);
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

    const juce::dsp::ProcessSpec spec { currentSampleRate, (juce::uint32) block, 1 };
    shelfLeft.prepare (spec);
    shelfRight.prepare (spec);
    shelfDb = 1000.0f;
    updateFilters();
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
    if (std::abs (db - shelfDb) < 0.01f)
        return;
    shelfDb = db;
    auto coefficients = juce::dsp::IIR::Coefficients<float>::makeHighShelf (
        currentSampleRate, 2800.0, 0.7071, juce::Decibels::decibelsToGain (db));
    *shelfLeft.coefficients = *coefficients;
    *shelfRight.coefficients = *coefficients;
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
    const float dynamic = param ("piano_dynamic");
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

    // CCs do Salamander (ruídos e ressonância) e a curva de velocity.
    samplerMidi.clear();
    const int ccs[3] = { kCcStringResonance, kCcKeyOff, kCcPedalNoise };
    const int values[3] = { toCc (param ("piano_string")), toCc (param ("piano_keyoff")), toCc (param ("piano_pedal")) };
    for (int i = 0; i < 3; ++i)
        if (values[i] != sentCc[i])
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

    // Brilho (high shelf) e largura estéreo (M/S).
    for (int i = 0; i < numSamples; ++i)
    {
        left[i] = shelfLeft.processSample (left[i]);
        right[i] = shelfRight.processSample (right[i]);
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
    const float master = juce::Decibels::decibelsToGain (param ("piano_master"));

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

    audio.applyGain (close * master);
    if (fits && room > 0.0f)
    {
        audio.addFrom (0, 0, roomBuffer, 0, 0, numSamples, room * master);
        audio.addFrom (1, 0, roomBuffer, 1, 0, numSamples, room * master);
    }
    if (fits && amb > 0.0f)
    {
        audio.addFrom (0, 0, ambBuffer, 0, 0, numSamples, amb * master);
        audio.addFrom (1, 0, ambBuffer, 1, 0, numSamples, amb * master);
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
}

bool PianoProcessor::loadLibrary (const juce::File& file, juce::String& error)
{
    libraryPath = file.getFullPathName();
    loaded.store (false);
    if (! file.existsAsFile())
    {
        error = juce::String::fromUTF8 ("Salamander Grand Piano não encontrado: ") + libraryPath;
        loadError = error;
        return false;
    }
    if (! sampler->loadFile (file, 0, 0, error))
    {
        loadError = error;
        return false;
    }
    loadError.clear();
    loaded.store (true);
    return true;
}

juce::var PianoProcessor::describeLibrary() const
{
    auto result = juce::var (new juce::DynamicObject());
    auto* object = result.getDynamicObject();
    object->setProperty ("loaded", loaded.load());
    object->setProperty ("path", libraryPath);
    object->setProperty ("error", loadError);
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
}
} // namespace preseter::native
