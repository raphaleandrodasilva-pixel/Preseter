#include "Engine.h"
#include "RealtimeAudio.h"

#include "Output.h"
#include "TransportGrid.h"

#include <juce_audio_processors/format/juce_AudioPluginFormatManagerHelpers.h>

#include <array>
#include <atomic>
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <optional>
#include <set>
#include <string>
#include <vector>

#if JUCE_WINDOWS
 #include <windows.h>
 #include <psapi.h>
 #pragma comment(lib, "psapi.lib")
#elif JUCE_LINUX
 #include <unistd.h>
 #include <dlfcn.h>
 #include <link.h>
#endif

namespace preseter
{
namespace
{
/** Marca todas as bibliotecas carregadas como residentes (RTLD_NODELETE). Plugins como
    Vital e Surge deixam threads próprias (render da janela) vivas por instantes depois
    de destruídos; se o host fizer dlclose do binário nesse meio tempo, a thread executa
    código já desmapeado e derruba o motor. Mantendo o binário mapeado, o descarregar
    só libera a instância. */
void keepLoadedModulesResident()
{
   #if JUCE_LINUX
    std::vector<std::string> names;
    dl_iterate_phdr ([] (dl_phdr_info* info, size_t, void* data) -> int
    {
        if (info->dlpi_name != nullptr && info->dlpi_name[0] != 0)
            static_cast<std::vector<std::string>*> (data)->emplace_back (info->dlpi_name);
        return 0;
    }, &names);

    static std::set<std::string> pinned;
    for (const auto& name : names)
    {
        if (! pinned.insert (name).second)
            continue;
        if (auto* handle = dlopen (name.c_str(), RTLD_LAZY | RTLD_NOLOAD | RTLD_NODELETE))
            dlclose (handle);
    }
   #endif
}

/** MidiBuffer com capacidade reservada fora da thread de áudio. Os filtros de MIDI
    do grafo o reaproveitam a cada bloco (clear + swapWith) em vez de criar um
    MidiBuffer local, que alocava no heap a cada bloco com MIDI (roteiro P0, 2.1). */
struct ScratchMidi
{
    ScratchMidi() { buffer.ensureSize (4096); }
    juce::MidiBuffer buffer;
};

class NoteRangeFilter final : public juce::AudioProcessor
{
public:
    NoteRangeFilter()
        : juce::AudioProcessor (BusesProperties())
    {
        for (auto& channel : noteMap) channel.fill (-1);
    }

    const juce::String getName() const override { return "Preseter Note Range"; }
    void prepareToPlay (double, int) override {}
    void releaseResources() override {}
    bool isBusesLayoutSupported (const BusesLayout&) const override { return true; }
    void processBlock (juce::AudioBuffer<float>& audio, juce::MidiBuffer& midi) override
    {
        juce::ignoreUnused (audio);
        if (! midiEnabled.load())
        {
            midi.clear();
            return;
        }
        auto& accepted = scratch.buffer;
        accepted.clear();
        const bool releasing = releaseOnly.load();
        const int transpose = transposeSemitones.load();
        const int velocityLow = velocityMinimum.load();
        const int velocityHigh = velocityMaximum.load();
        for (const auto metadata : midi)
        {
            const auto message = metadata.getMessage();
            bool pass = true;
            // Layer do patch anterior (cauda): só recebe o que solta as notas que ele
            // já tinha. Note-off segue o caminho normal abaixo (só passa se a nota
            // estiver ativa neste layer).
            if (releasing && ! message.isNoteOff() && ! isReleaseMessage (message))
                continue;
            if (message.isNoteOn())
            {
                const int inputNote = message.getNoteNumber();
                const int note = inputNote + transpose;
                const int velocity = message.getVelocity();
                pass = note >= minimum.load()
                    && note <= maximum.load()
                    && note >= 0
                    && note <= 127
                    && velocity >= velocityLow
                    && velocity <= velocityHigh;
                if (pass)
                {
                    noteMap[(size_t) message.getChannel() - 1][(size_t) inputNote] = note;
                    ++activeNotes[(size_t) message.getChannel() - 1][(size_t) note];
                    accepted.addEvent (juce::MidiMessage::noteOn (message.getChannel(), note, (juce::uint8) velocity),
                                       metadata.samplePosition);
                }
                continue;
            }
            if (message.isNoteOff())
            {
                const int inputNote = message.getNoteNumber();
                const auto channelIndex = (size_t) message.getChannel() - 1;
                int note = noteMap[channelIndex][(size_t) inputNote];
                if (note < 0)
                    note = inputNote + transpose;
                pass = note >= 0 && note <= 127;
                if (pass)
                {
                    auto& count = activeNotes[channelIndex][(size_t) note];
                    pass = count > 0;
                    if (pass) --count;
                    noteMap[channelIndex][(size_t) inputNote] = -1;
                }
                if (pass)
                    accepted.addEvent (juce::MidiMessage::noteOff (message.getChannel(), note,
                                                                   (juce::uint8) message.getVelocity()),
                                       metadata.samplePosition);
                continue;
            }
            if (message.isAllNotesOff() || message.isAllSoundOff())
            {
                activeNotes = {};
                for (auto& channel : noteMap) channel.fill (-1);
            }

            if (pass)
                accepted.addEvent (message, metadata.samplePosition);
        }
        midi.swapWith (accepted);
    }
    bool hasEditor() const override { return false; }
    juce::AudioProcessorEditor* createEditor() override { return nullptr; }
    bool acceptsMidi() const override { return true; }
    bool producesMidi() const override { return true; }
    double getTailLengthSeconds() const override { return 0.0; }
    int getNumPrograms() override { return 1; }
    int getCurrentProgram() override { return 0; }
    void setCurrentProgram (int) override {}
    const juce::String getProgramName (int) override { return {}; }
    void changeProgramName (int, const juce::String&) override {}
    void getStateInformation (juce::MemoryBlock&) override {}
    void setStateInformation (const void*, int) override {}

    void setRange (int minNote, int maxNote)
    {
        minimum.store (minNote);
        maximum.store (maxNote);
    }

    void setVelocityRange (int minVelocity, int maxVelocity)
    {
        velocityMinimum.store (juce::jlimit (1, 127, minVelocity));
        velocityMaximum.store (juce::jlimit (1, 127, maxVelocity));
    }

    void setTranspose (int semitones)
    {
        transposeSemitones.store (semitones);
    }

    /** Usado na geração em lote: evita que Program Change chegue a outros layers. */
    void setMidiEnabled (bool enabled)
    {
        midiEnabled.store (enabled);
    }

    /**
     * Layer do patch anterior que ainda soa (cauda, "lingering"): deixa passar só o
     * que solta notas — note-off das notas ativas neste layer, pedal (sustain,
     * sostenuto, soft) solto e all-notes/sound-off. Sem isto uma tecla ou o pedal
     * pressionados na troca de patch deixavam a nota presa no patch anterior.
     */
    void setReleaseOnly (bool enabled)
    {
        releaseOnly.store (enabled);
    }

private:
    static bool isReleaseMessage (const juce::MidiMessage& message) noexcept
    {
        if (message.isAllNotesOff() || message.isAllSoundOff() || message.isResetAllControllers())
            return true;
        if (message.isController())
        {
            const int controller = message.getControllerNumber();
            return (controller == 64 || controller == 66 || controller == 67)
                && message.getControllerValue() < 64;
        }
        return false;
    }

    /** MIDI do bloco, reaproveitado (capacidade reservada): um MidiBuffer local alocava no heap a cada bloco com MIDI. */
    ScratchMidi scratch;
    std::atomic<bool> releaseOnly { false };
    std::atomic<int> minimum { 0 };
    std::atomic<int> maximum { 127 };
    std::atomic<int> velocityMinimum { 1 };
    std::atomic<int> velocityMaximum { 127 };
    std::atomic<int> transposeSemitones { 0 };
    std::atomic<bool> midiEnabled { true };
    std::array<std::array<unsigned int, 128>, 16> activeNotes {};
    /** Nota de entrada -> nota transposta do note-on ainda ativo (-1 = nenhuma). */
    std::array<std::array<int, 128>, 16> noteMap {};
};

/**
 * Arpejador MIDI por layer (Fase 7.2).
 *
 * Consome note-on/note-off do layer e gera as notas do arp no lugar das
 * originais. Sincronizado ao BPM do host, sem alocar na thread de áudio.
 */
class ArpeggiatorProcessor final : public juce::AudioProcessor
{
public:
    ArpeggiatorProcessor()
        : juce::AudioProcessor (BusesProperties())
    {
        resetHeld();
    }

    const juce::String getName() const override { return "Preseter Arpeggiator"; }
    void prepareToPlay (double rate, int) override
    {
        sampleRate = rate > 0 ? rate : 44100.0;
        reset();
    }
    void releaseResources() override {}
    bool isBusesLayoutSupported (const BusesLayout&) const override { return true; }

    void processBlock (juce::AudioBuffer<float>& audio, juce::MidiBuffer& midi) override
    {
        juce::ignoreUnused (audio);
        const int numSamples = audio.getNumSamples();
        if (numSamples <= 0) return;
        const int64_t blockStart = processedSamples;
        const int64_t blockEnd = blockStart + numSamples;

        // D1: quando o transporte está tocando, o arp segue a grade do relógio
        // mestre. Parado, mantém o comportamento livre de sempre.
        const bool transportPlaying = masterClock != nullptr
                                   && masterClock->isPlayingAtBlockStart();
        const bool transportChanged = transportPlaying != transportWasPlaying;
        transportWasPlaying = transportPlaying;

        if (! enabled.load())
        {
            if (currentNote >= 0)
                midi.addEvent (juce::MidiMessage::noteOff (currentChannel, currentNote), 0);
            resetPerformance();
            pendingAllOff.store (false);
            processedSamples = blockEnd;
            return;
        }

        auto& output = scratch.buffer;
        output.clear();

        if (transportChanged)
        {
            if (currentNote >= 0)
                output.addEvent (juce::MidiMessage::noteOff (currentChannel, currentNote), 0);
            resetPerformance();
        }

        if (pendingAllOff.exchange (false))
        {
            stopCurrent (output, blockStart, numSamples);
            resetHeld();
            nextStepAbs = -1.0;
            gateAbs = -1.0;
            gridGatePpq = -1.0;
            stepIndex = 0;
        }

        for (const auto metadata : midi)
        {
            const auto message = metadata.getMessage();
            if (message.isNoteOn())
            {
                handleNoteOn (message, blockStart + metadata.samplePosition);
                continue;
            }
            if (message.isNoteOff())
            {
                handleNoteOff (message);
                continue;
            }
            if (message.isAllNotesOff() || message.isAllSoundOff())
            {
                stopCurrent (output, blockStart, numSamples);
                resetHeld();
                nextStepAbs = -1.0;
                gateAbs = -1.0;
                gridGatePpq = -1.0;
                output.addEvent (message, juce::jlimit (0, numSamples - 1, metadata.samplePosition));
                continue;
            }
            output.addEvent (message, juce::jlimit (0, numSamples - 1, metadata.samplePosition));
        }

        if (transportPlaying)
            pumpTransport (numSamples, output);
        else
            pump (blockStart, blockEnd, numSamples, output);
        midi.swapWith (output);
        processedSamples = blockEnd;
    }

    bool hasEditor() const override { return false; }
    juce::AudioProcessorEditor* createEditor() override { return nullptr; }
    bool acceptsMidi() const override { return true; }
    bool producesMidi() const override { return true; }
    double getTailLengthSeconds() const override { return 0.0; }
    int getNumPrograms() override { return 1; }
    int getCurrentProgram() override { return 0; }
    void setCurrentProgram (int) override {}
    const juce::String getProgramName (int) override { return {}; }
    void changeProgramName (int, const juce::String&) override {}
    void getStateInformation (juce::MemoryBlock&) override {}
    void setStateInformation (const void*, int) override {}

    void setEnabled (bool value)
    {
        if (enabled.exchange (value) != value)
            pendingAllOff.store (true);
    }
    void setMode (int value) { mode.store (juce::jlimit (0, 4, value)); }
    void setRate (int value) { rateIndex.store (juce::jlimit (0, 5, value)); }
    void setOctaves (int value) { octaves.store (juce::jlimit (1, 4, value)); }
    void setGate (double value) { gate.store (juce::jlimit (10.0f, 100.0f, (float) value)); }
    void setSwing (double value) { swing.store (juce::jlimit (0.0f, 75.0f, (float) value)); }
    void setHold (bool value)
    {
        if (hold.exchange (value) != value && ! value)
            pendingAllOff.store (true);
    }
    void setTempo (double value) { bpm.store (juce::jlimit (20.0, 300.0, value)); }

    /** D1: liga o arp ao relógio mestre. Sem ele, o arp livre continua como antes. */
    void setMasterClock (const MasterClock* clockToUse) noexcept { masterClock = clockToUse; }

    bool isEnabled() const { return enabled.load(); }
    int getMode() const { return mode.load(); }
    int getRate() const { return rateIndex.load(); }
    int getOctaves() const { return octaves.load(); }
    double getGate() const { return (double) gate.load(); }
    double getSwing() const { return (double) swing.load(); }
    bool getHold() const { return hold.load(); }

private:
    /** MIDI do bloco, reaproveitado (capacidade reservada): um MidiBuffer local alocava no heap a cada bloco com MIDI. */
    ScratchMidi scratch;
    void reset()
    {
        resetPerformance();
        processedSamples = 0;
    }

    void resetPerformance()
    {
        resetHeld();
        currentNote = -1;
        currentChannel = 1;
        currentVelocity = 100;
        nextStepAbs = -1.0;
        gateAbs = -1.0;
        stepIndex = 0;
        gridStep = -1;
        gridGatePpq = -1.0;
        pendingAllOff.store (false);
    }

    void resetHeld()
    {
        held.fill (false);
        heldCount = 0;
        playedCount = 0;
        physicalHeld = 0;
        latchArmed = false;
    }

    static int rateToDivision (int index)
    {
        switch (index)
        {
            case 0: return 1;          // 1/4
            case 1: return 2;          // 1/8
            case 2: return 3;          // 1/8T
            case 3: return 4;          // 1/16
            case 4: return 6;          // 1/16T
            default: return 8;         // 1/32
        }
    }

    double samplesPerStep() const
    {
        const double tempo = bpm.load();
        const int division = rateToDivision (rateIndex.load());
        return (60.0 / tempo) * (4.0 / (double) division) * sampleRate;
    }

    void handleNoteOn (const juce::MidiMessage& message, int64_t absoluteSample)
    {
        const int note = message.getNoteNumber();
        if (hold.load() && latchArmed && physicalHeld <= 0)
        {
            resetHeld();
        }

        if (! held[(size_t) note])
        {
            held[(size_t) note] = true;
            velocities[(size_t) note] = message.getVelocity();
            channels[(size_t) note] = message.getChannel();
            int position = 0;
            while (position < heldCount && heldNotes[(size_t) position] < note) ++position;
            for (int i = heldCount; i > position; --i)
                heldNotes[(size_t) i] = heldNotes[(size_t) (i - 1)];
            heldNotes[(size_t) position] = note;
            ++heldCount;
            playedNotes[(size_t) playedCount] = note;
            ++playedCount;
            ++physicalHeld;
        }
        else
        {
            velocities[(size_t) note] = message.getVelocity();
        }

        if (nextStepAbs < 0.0)
        {
            nextStepAbs = (double) absoluteSample;
            stepIndex = 0;
        }
    }

    void handleNoteOff (const juce::MidiMessage& message)
    {
        const int note = message.getNoteNumber();
        if (! held[(size_t) note]) return;

        if (hold.load())
        {
            physicalHeld = juce::jmax (0, physicalHeld - 1);
            if (physicalHeld == 0) latchArmed = true;
            return;
        }

        removeHeld (note);
    }

    void removeHeld (int note)
    {
        if (! held[(size_t) note]) return;
        held[(size_t) note] = false;
        physicalHeld = juce::jmax (0, physicalHeld - 1);

        int position = 0;
        while (position < heldCount && heldNotes[(size_t) position] != note) ++position;
        if (position < heldCount)
        {
            for (int i = position; i < heldCount - 1; ++i)
                heldNotes[(size_t) i] = heldNotes[(size_t) (i + 1)];
            --heldCount;
        }
        for (int i = 0; i < playedCount; ++i)
        {
            if (playedNotes[(size_t) i] != note) continue;
            for (int j = i; j < playedCount - 1; ++j)
                playedNotes[(size_t) j] = playedNotes[(size_t) (j + 1)];
            --playedCount;
            break;
        }

        if (heldCount == 0)
        {
            nextStepAbs = -1.0;
            stepIndex = 0;
            // gateAbs fica para o pump emitir o note-off da última nota.
        }
    }

    int noteForStep (int& sourceNote, int& channel, int& velocity)
    {
        const int count = heldCount;
        const int oct = octaves.load();
        if (count <= 0 || oct <= 0) return -1;
        const int total = count * oct;
        const int currentMode = mode.load();
        const int index = stepIndex;

        int position = 0;
        if (currentMode == 0) // up
            position = index % total;
        else if (currentMode == 1) // down
            position = total - 1 - (index % total);
        else if (currentMode == 2) // up/down
        {
            const int cycle = total > 1 ? total * 2 - 2 : 1;
            const int offset = index % cycle;
            position = offset >= total ? cycle - offset : offset;
        }
        else if (currentMode == 3) // random
            position = random.nextInt (juce::jmax (1, total));
        else // played
        {
            const int octave = (index % total) / count;
            const int noteIndex = (index % total) % count;
            sourceNote = playedNotes[(size_t) juce::jlimit (0, playedCount - 1, noteIndex)];
            channel = channels[(size_t) sourceNote];
            velocity = velocities[(size_t) sourceNote];
            return juce::jlimit (0, 127, sourceNote + 12 * octave);
        }

        const int noteIndex = position % count;
        const int octave = position / count;
        sourceNote = heldNotes[(size_t) noteIndex];
        channel = channels[(size_t) sourceNote];
        velocity = velocities[(size_t) sourceNote];
        return juce::jlimit (0, 127, sourceNote + 12 * octave);
    }

    void addNoteOn (juce::MidiBuffer& output, int64_t absoluteSample, int64_t blockStart, int numSamples, int channel, int note, int velocity)
    {
        const int position = juce::jlimit (0, numSamples - 1, (int) (absoluteSample - blockStart));
        output.addEvent (juce::MidiMessage::noteOn (channel, note, (juce::uint8) juce::jlimit (1, 127, velocity)), position);
    }

    void stopCurrent (juce::MidiBuffer& output, int64_t blockStart, int numSamples)
    {
        if (currentNote < 0) return;
        const int position = juce::jlimit (0, numSamples - 1, (int) (gateAbs >= 0.0 ? gateAbs - blockStart : 0));
        output.addEvent (juce::MidiMessage::noteOff (currentChannel, currentNote), position);
        currentNote = -1;
        gateAbs = -1.0;
    }

    void pump (int64_t blockStart, int64_t blockEnd, int numSamples, juce::MidiBuffer& output)
    {
        // Termina a nota atual mesmo depois que a última tecla foi solta.
        if (gateAbs >= 0.0 && gateAbs <= (double) blockEnd)
        {
            output.addEvent (juce::MidiMessage::noteOff (currentChannel, currentNote),
                             juce::jlimit (0, numSamples - 1, (int) (gateAbs - blockStart)));
            gateAbs = -1.0;
            currentNote = -1;
        }

        if (nextStepAbs < 0.0) return;
        if (nextStepAbs < (double) blockStart) nextStepAbs = (double) blockStart;

        const double base = samplesPerStep();
        const double gateFactor = (double) gate.load() / 100.0;
        const double swingFactor = (double) swing.load() / 100.0;

        while (nextStepAbs >= 0.0)
        {
            const double offset = (stepIndex % 2 == 1) ? base * swingFactor * 0.5 : 0.0;
            const double stepAbs = nextStepAbs + offset;
            if (stepAbs > (double) blockEnd) break;

            if (gateAbs >= 0.0)
            {
                const double offAbs = juce::jmin (gateAbs, stepAbs);
                output.addEvent (juce::MidiMessage::noteOff (currentChannel, currentNote),
                                 juce::jlimit (0, numSamples - 1, (int) (offAbs - blockStart)));
                gateAbs = -1.0;
                currentNote = -1;
            }

            int sourceNote = -1;
            int channel = 1;
            int velocity = 100;
            const int note = noteForStep (sourceNote, channel, velocity);
            if (note >= 0)
            {
                currentNote = note;
                currentChannel = channel;
                currentVelocity = velocity;
                addNoteOn (output, stepAbs, blockStart, numSamples, channel, note, velocity);
                gateAbs = stepAbs + base * gateFactor;
            }

            nextStepAbs += base;
            ++stepIndex;
        }

        if (gateAbs >= 0.0 && gateAbs <= (double) blockEnd)
        {
            output.addEvent (juce::MidiMessage::noteOff (currentChannel, currentNote),
                             juce::jlimit (0, numSamples - 1, (int) (gateAbs - blockStart)));
            gateAbs = -1.0;
            currentNote = -1;
        }
    }

    /**
     * D1: agenda os passos na grade do relógio mestre (ppq), em vez de contar
     * amostras a partir da primeira nota. A posição de cada evento é convertida
     * para a amostra do bloco com a mesma aritmética do metrônomo
     * (`TransportGrid.h`), então os dois ficam em fase.
     */
    void pumpTransport (int numSamples, juce::MidiBuffer& output)
    {
        const double ppqStart = masterClock->ppqAtBlockStart();
        const double ppqPerSample = masterClock->ppqPerSample();
        if (ppqPerSample <= 0.0) return;

        const double stepLen = transport::stepLengthPpq (rateToDivision (rateIndex.load()));
        const double swingPercent = (double) swing.load();
        const double gateLen = stepLen * (double) gate.load() / 100.0;

        if (gridStep < 0)
            gridStep = transport::firstIndexAtOrAfter (ppqStart, stepLen);

        const auto emitOff = [&] (double ppq)
        {
            if (currentNote < 0)
            {
                gridGatePpq = -1.0;
                return;
            }
            const int offset = transport::sampleOffsetForPpq (ppq, ppqStart, ppqPerSample,
                                                              numSamples);
            output.addEvent (juce::MidiMessage::noteOff (currentChannel, currentNote), offset);
            currentNote = -1;
            gridGatePpq = -1.0;
        };

        if (gridGatePpq >= 0.0
            && transport::eventInBlock (gridGatePpq, ppqStart, ppqPerSample, numSamples))
            emitOff (gridGatePpq);

        while (true)
        {
            const double stepPpq = transport::gridPpq ((std::int64_t) gridStep, stepLen,
                                                       swingPercent);
            if (! transport::eventInBlock (stepPpq, ppqStart, ppqPerSample, numSamples))
                break;

            if (gridGatePpq >= 0.0 && gridGatePpq < stepPpq)
                emitOff (gridGatePpq);

            int sourceNote = -1;
            int channel = 1;
            int velocity = 100;
            const int note = noteForStep (sourceNote, channel, velocity);
            if (note >= 0)
            {
                const int offset = transport::sampleOffsetForPpq (stepPpq, ppqStart,
                                                                  ppqPerSample, numSamples);
                output.addEvent (juce::MidiMessage::noteOn (channel, note,
                                                           (juce::uint8) juce::jlimit (1, 127, velocity)),
                                 offset);
                currentNote = note;
                currentChannel = channel;
                currentVelocity = velocity;
                gridGatePpq = stepPpq + gateLen;
            }

            ++gridStep;
            ++stepIndex;
        }
    }

    std::atomic<bool> enabled { false };
    std::atomic<int> mode { 0 };
    std::atomic<int> rateIndex { 3 };
    std::atomic<int> octaves { 1 };
    std::atomic<float> gate { 50.0f };
    std::atomic<float> swing { 0.0f };
    std::atomic<bool> hold { false };
    std::atomic<double> bpm { 120.0 };

    /** D1: relógio mestre. Nulo = arp sem transporte (comportamento livre). */
    const MasterClock* masterClock = nullptr;
    bool transportWasPlaying = false;
    /** Próximo passo da grade em ppq; -1 = alinhar no próximo bloco. */
    int gridStep = -1;
    double gridGatePpq = -1.0;

    double sampleRate = 44100.0;
    int64_t processedSamples = 0;
    double nextStepAbs = -1.0;
    double gateAbs = -1.0;
    int stepIndex = 0;
    int currentNote = -1;
    int currentChannel = 1;
    int currentVelocity = 100;
    std::atomic<bool> pendingAllOff { false };

    std::array<bool, 128> held {};
    std::array<int, 128> heldNotes {};
    std::array<int, 128> playedNotes {};
    std::array<int, 128> velocities {};
    std::array<int, 128> channels {};
    int heldCount = 0;
    int playedCount = 0;
    int physicalHeld = 0;
    bool latchArmed = false;
    juce::Random random;
};

/** Proteção simples contra clipping no master (-0,45 dBFS). */
class SafetyLimiterProcessor final : public juce::AudioProcessor
{
public:
    SafetyLimiterProcessor()
        : juce::AudioProcessor (BusesProperties()
                                    .withInput ("Input", juce::AudioChannelSet::stereo(), true)
                                    .withOutput ("Output", juce::AudioChannelSet::stereo(), true))
    {
    }

    const juce::String getName() const override { return "Preseter Safety Limiter"; }
    void prepareToPlay (double rate, int) override
    {
        const double sampleRate = rate > 0.0 ? rate : 48000.0;
        releaseAlpha = (float) (1.0 - std::exp (-1.0 / (kReleaseSeconds * sampleRate)));
        gain = 1.0f;
    }
    void releaseResources() override {}
    bool isBusesLayoutSupported (const BusesLayout& layout) const override
    {
        return layout.getMainInputChannelSet() == juce::AudioChannelSet::stereo()
            && layout.getMainOutputChannelSet() == juce::AudioChannelSet::stereo();
    }

    /**
     * Limitador de pico com os canais ligados: quando a amostra passa do teto,
     * o ganho cai na hora (sem ultrapassar) e volta em ~120 ms. Antes isto era
     * um clipador por amostra (tanh acima de 0.9): todo pico virava distorção.
     */
    void processBlock (juce::AudioBuffer<float>& audio, juce::MidiBuffer& midi) override
    {
        juce::ignoreUnused (midi);
        const int channels = juce::jmin (2, audio.getNumChannels());
        const int samples = audio.getNumSamples();
        if (channels <= 0 || samples <= 0)
            return;

        auto* left = audio.getWritePointer (0);
        auto* right = channels > 1 ? audio.getWritePointer (1) : nullptr;
        float lowest = 1.0f;

        for (int i = 0; i < samples; ++i)
        {
            const float level = right != nullptr ? juce::jmax (std::abs (left[i]), std::abs (right[i]))
                                                 : std::abs (left[i]);
            const float target = level > kThreshold ? kThreshold / level : 1.0f;
            if (target < gain)
                gain = target;                          // ataque instantâneo: nunca passa do teto
            else
                gain += (target - gain) * releaseAlpha; // volta suave

            left[i] *= gain;
            if (right != nullptr)
                right[i] *= gain;
            lowest = juce::jmin (lowest, gain);
        }

        // Maior redução desde a última leitura (painel de diagnóstico).
        auto current = maxReduction.load (std::memory_order_relaxed);
        const float reduction = 1.0f - lowest;
        while (reduction > current
               && ! maxReduction.compare_exchange_weak (current, reduction, std::memory_order_relaxed))
        {
        }
    }

    /** Maior redução de ganho (dB, positivo) desde a leitura anterior; zera o contador. */
    float takeMaxReductionDb() noexcept
    {
        const float reduction = maxReduction.exchange (0.0f, std::memory_order_relaxed);
        return reduction > 0.0f ? -juce::Decibels::gainToDecibels (1.0f - reduction, -60.0f) : 0.0f;
    }

    bool hasEditor() const override { return false; }
    juce::AudioProcessorEditor* createEditor() override { return nullptr; }
    bool acceptsMidi() const override { return false; }
    bool producesMidi() const override { return false; }
    double getTailLengthSeconds() const override { return 0.0; }
    int getNumPrograms() override { return 1; }
    int getCurrentProgram() override { return 0; }
    void setCurrentProgram (int) override {}
    const juce::String getProgramName (int) override { return {}; }
    void changeProgramName (int, const juce::String&) override {}
    void getStateInformation (juce::MemoryBlock&) override {}
    void setStateInformation (const void*, int) override {}

private:
    static constexpr float kThreshold = 0.891f; // -1 dBFS
    static constexpr double kReleaseSeconds = 0.12;
    float releaseAlpha = 0.0002f;
    float gain = 1.0f;
    std::atomic<float> maxReduction { 0.0f };
};

/** Clique do metrônomo (Fase 6.2). */
class MetronomeProcessor final : public juce::AudioProcessor
{
public:
    MetronomeProcessor()
        : juce::AudioProcessor (BusesProperties()
                                    .withInput ("Input", juce::AudioChannelSet::stereo(), true)
                                    .withOutput ("Output", juce::AudioChannelSet::stereo(), true))
    {
    }

    const juce::String getName() const override { return "Preseter Metronome"; }
    void prepareToPlay (double rate, int) override { sampleRate = rate > 0 ? rate : 44100.0; }
    void releaseResources() override {}
    bool isBusesLayoutSupported (const BusesLayout& layout) const override
    {
        return layout.getMainInputChannelSet() == juce::AudioChannelSet::stereo()
            && layout.getMainOutputChannelSet() == juce::AudioChannelSet::stereo();
    }
    void processBlock (juce::AudioBuffer<float>& audio, juce::MidiBuffer& midi) override
    {
        juce::ignoreUnused (midi);
        const int samples = audio.getNumSamples();
        const int channels = audio.getNumChannels();
        if (samples <= 0 || channels <= 0) return;

        const bool on = enabled.load();
        const int beatsPerBar = juce::jmax (1, numerator.load());
        const int denominator = juce::jmax (1, denominatorValue.load());
        const double beatLengthPpq = 4.0 / (double) denominator;
        const float gain = juce::Decibels::decibelsToGain (volumeDb.load());

        // D1: com o transporte tocando, o clique segue a grade do relógio
        // mestre (amostra exata). Parado, mantém a contagem livre de antes.
        const bool transportPlaying = masterClock != nullptr
                                   && masterClock->isPlayingAtBlockStart();
        if (transportPlaying != transportWasPlaying)
        {
            transportWasPlaying = transportPlaying;
            transportBeat = transportPlaying ? 0 : -1;
            nextBeatOffset = -1;
            lastBeat = -1;
            ppqPosition = 0.0;
            clickRemaining = 0;
        }

        double ppqStart = 0.0;
        double ppqPerSample = tempo.load() / 60.0 / sampleRate;

        if (transportPlaying)
        {
            ppqStart = masterClock->ppqAtBlockStart();
            ppqPerSample = masterClock->ppqPerSample();
            if (transportBeat < 0)
                transportBeat = (int) transport::firstIndexAtOrAfter (ppqStart, beatLengthPpq);
            nextBeatOffset = -1;
            advanceBeatOffset (beatLengthPpq, ppqStart, ppqPerSample, samples);
        }

        for (int sample = 0; sample < samples; ++sample)
        {
            if (transportPlaying)
            {
                if (nextBeatOffset == sample)
                {
                    if (on)
                        triggerTransportClick (beatsPerBar);
                    ++transportBeat;
                    advanceBeatOffset (beatLengthPpq, ppqStart, ppqPerSample, samples);
                }
            }
            else if (on)
            {
                const double ppq = ppqPosition;
                const int beat = (int) std::floor (ppq / beatLengthPpq);
                if (beat != lastBeat)
                {
                    lastBeat = beat;
                    const int beatInBar = ((beat % beatsPerBar) + beatsPerBar) % beatsPerBar;
                    const bool accent = accentFirstBeat.load() && beatInBar == 0;
                    clickFrequency = accent ? 1760.0 : 1320.0;
                    clickRemaining = samplesForClick;
                    clickAccent = accent;
                }
                ppqPosition += ppqPerSample;
                if (ppqPosition > 1.0e9) ppqPosition = 0.0;
            }
            else
            {
                ppqPosition = 0.0;
                lastBeat = -1;
            }

            if (clickRemaining > 0)
            {
                const float phase = (float) (2.0 * juce::MathConstants<double>::pi * clickFrequency
                                             * (samplesForClick - clickRemaining) / sampleRate);
                const float envelope = (float) clickRemaining / (float) samplesForClick;
                const float click = std::sin (phase) * envelope * gain * (clickAccent ? 0.5f : 0.35f);
                --clickRemaining;
                for (int ch = 0; ch < channels; ++ch)
                    audio.addSample (ch, sample, click);
            }
        }
    }
    bool hasEditor() const override { return false; }
    juce::AudioProcessorEditor* createEditor() override { return nullptr; }
    bool acceptsMidi() const override { return false; }
    bool producesMidi() const override { return false; }
    double getTailLengthSeconds() const override { return 0.0; }
    int getNumPrograms() override { return 1; }
    int getCurrentProgram() override { return 0; }
    void setCurrentProgram (int) override {}
    const juce::String getProgramName (int) override { return {}; }
    void changeProgramName (int, const juce::String&) override {}
    void getStateInformation (juce::MemoryBlock&) override {}
    void setStateInformation (const void*, int) override {}

    /** D1: liga o metrônomo ao relógio mestre. */
    void setMasterClock (const MasterClock* clockToUse) noexcept { masterClock = clockToUse; }

    void configure (bool shouldBeEnabled, double volume, bool accent, double bpmIn,
                    int numeratorIn, int denominatorIn, bool playingIn)
    {
        const bool wasEnabled = enabled.exchange (shouldBeEnabled);
        volumeDb.store (juce::jlimit (-60.0, 6.0, volume));
        accentFirstBeat.store (accent);
        setClock (bpmIn, numeratorIn, denominatorIn, playingIn);
        if (wasEnabled != shouldBeEnabled)
        {
            ppqPosition = 0.0;
            lastBeat = -1;
            clickRemaining = 0;
            transportWasPlaying = false;
            transportBeat = -1;
            nextBeatOffset = -1;
        }
    }

    void setClock (double bpmIn, int numeratorIn, int denominatorIn, bool playingIn)
    {
        juce::ignoreUnused (playingIn);
        tempo.store (juce::jlimit (20.0, 300.0, bpmIn));
        numerator.store (juce::jmax (1, numeratorIn));
        denominatorValue.store (juce::jmax (1, denominatorIn));
    }

    bool isEnabled() const { return enabled.load(); }
    double getVolumeDb() const { return volumeDb.load(); }
    bool isAccentFirstBeat() const { return accentFirstBeat.load(); }

private:
    /** D1: próximo clique da grade do transporte, em amostra do bloco (-1 = nenhum). */
    void advanceBeatOffset (double beatLengthPpq, double ppqStart, double ppqPerSample,
                            int samples)
    {
        nextBeatOffset = -1;
        if (transportBeat < 0)
            return;

        const double beatPpq = transport::gridPpq ((std::int64_t) transportBeat,
                                                   beatLengthPpq, 0.0);
        if (! transport::eventInBlock (beatPpq, ppqStart, ppqPerSample, samples))
            return;

        nextBeatOffset = transport::sampleOffsetForPpq (beatPpq, ppqStart, ppqPerSample, samples);
    }

    void triggerTransportClick (int beatsPerBar)
    {
        const int beatInBar = ((transportBeat % beatsPerBar) + beatsPerBar) % beatsPerBar;
        const bool accent = accentFirstBeat.load() && beatInBar == 0;
        clickFrequency = accent ? 1760.0 : 1320.0;
        clickRemaining = samplesForClick;
        clickAccent = accent;
    }

    std::atomic<bool> enabled { false };
    std::atomic<bool> playing { false };
    std::atomic<bool> accentFirstBeat { true };
    std::atomic<double> volumeDb { -12.0 };
    std::atomic<double> tempo { 120.0 };
    std::atomic<int> numerator { 4 };
    std::atomic<int> denominatorValue { 4 };
    /** D1: relógio mestre (nulo = sem transporte). */
    const MasterClock* masterClock = nullptr;
    bool transportWasPlaying = false;
    int transportBeat = -1;
    int nextBeatOffset = -1;
    double sampleRate = 44100.0;
    int samplesForClick = 2048;
    double ppqPosition = 0.0;
    int lastBeat = -1;
    int clickRemaining = 0;
    double clickFrequency = 1320.0;
    bool clickAccent = false;
};

/** Grava a saída do concert em WAV (Fase 6.4). */
class RecorderProcessor final : public juce::AudioProcessor
{
public:
    RecorderProcessor()
        : juce::AudioProcessor (BusesProperties()
                                    .withInput ("Input", juce::AudioChannelSet::stereo(), true)
                                    .withOutput ("Output", juce::AudioChannelSet::stereo(), true)),
          thread ("Preseter Recorder")
    {
    }
    ~RecorderProcessor() override { stop(); }

    const juce::String getName() const override { return "Preseter Recorder"; }
    void prepareToPlay (double rate, int) override { sampleRate = rate > 0 ? rate : 44100.0; }
    void releaseResources() override {}
    bool isBusesLayoutSupported (const BusesLayout& layout) const override
    {
        return layout.getMainInputChannelSet() == juce::AudioChannelSet::stereo()
            && layout.getMainOutputChannelSet() == juce::AudioChannelSet::stereo();
    }
    void processBlock (juce::AudioBuffer<float>& audio, juce::MidiBuffer& midi) override
    {
        juce::ignoreUnused (midi);
        if (writer != nullptr)
            writer->write (audio.getArrayOfReadPointers(), audio.getNumSamples());
    }
    bool hasEditor() const override { return false; }
    juce::AudioProcessorEditor* createEditor() override { return nullptr; }
    bool acceptsMidi() const override { return false; }
    bool producesMidi() const override { return false; }
    double getTailLengthSeconds() const override { return 0.0; }
    int getNumPrograms() override { return 1; }
    int getCurrentProgram() override { return 0; }
    void setCurrentProgram (int) override {}
    const juce::String getProgramName (int) override { return {}; }
    void changeProgramName (int, const juce::String&) override {}
    void getStateInformation (juce::MemoryBlock&) override {}
    void setStateInformation (const void*, int) override {}

    juce::String start (const juce::String& path)
    {
        stop();
        if (path.isEmpty()) return utf8 ("Informe o arquivo de gravação.");
        auto file = juce::File (path);
        file.deleteFile();
        auto stream = std::make_unique<juce::FileOutputStream> (file);
        if (! stream->openedOk()) return utf8 ("Não foi possível criar o arquivo de gravação.");

        juce::WavAudioFormat format;
        auto* writerToOwn = format.createWriterFor (
            stream.release(), getSampleRate() > 0 ? getSampleRate() : sampleRate, 2, 24, {}, 0);
        if (writerToOwn == nullptr) return utf8 ("Não foi possível iniciar a gravação em WAV.");

        writer = std::make_unique<juce::AudioFormatWriter::ThreadedWriter> (writerToOwn, thread, 32768);
        thread.startThread();
        return {};
    }

    void stop()
    {
        writer.reset();
        thread.stopThread (2000);
    }

    bool isRecording() const { return writer != nullptr; }

private:
    juce::TimeSliceThread thread;
    std::unique_ptr<juce::AudioFormatWriter::ThreadedWriter> writer;
    double sampleRate = 44100.0;
};

/** Plugin Playback: toca um arquivo de áudio no concert (Fase 6.4). */
class PlaybackProcessor final : public juce::AudioProcessor
{
public:
    PlaybackProcessor()
        : juce::AudioProcessor (BusesProperties()
                                    .withOutput ("Output", juce::AudioChannelSet::stereo(), true))
    {
        formatManager.registerBasicFormats();
    }

    const juce::String getName() const override { return "Preseter Playback"; }
    void prepareToPlay (double, int) override {}
    void releaseResources() override {}
    bool isBusesLayoutSupported (const BusesLayout& layout) const override
    {
        return layout.getMainInputChannelSet().isDisabled()
            && layout.getMainOutputChannelSet() == juce::AudioChannelSet::stereo();
    }
    void processBlock (juce::AudioBuffer<float>& audio, juce::MidiBuffer& midi) override
    {
        juce::ignoreUnused (midi);
        audio.clear();
        if (! playing.load() || buffer.getNumSamples() == 0) return;

        const int position = positionSamples.load();
        const int remaining = buffer.getNumSamples() - position;
        if (remaining <= 0) { playing.store (false); return; }
        const int count = juce::jmin (audio.getNumSamples(), remaining);
        for (int ch = 0; ch < juce::jmin (2, audio.getNumChannels()); ++ch)
            audio.addFrom (ch, 0, buffer, juce::jmin (ch, buffer.getNumChannels() - 1), position, count);
        const int next = position + count;
        positionSamples.store (next >= buffer.getNumSamples() ? 0 : next);
        if (next >= buffer.getNumSamples()) playing.store (false);
    }
    bool hasEditor() const override { return false; }
    juce::AudioProcessorEditor* createEditor() override { return nullptr; }
    bool acceptsMidi() const override { return false; }
    bool producesMidi() const override { return false; }
    double getTailLengthSeconds() const override { return 0.0; }
    int getNumPrograms() override { return 1; }
    int getCurrentProgram() override { return 0; }
    void setCurrentProgram (int) override {}
    const juce::String getProgramName (int) override { return {}; }
    void changeProgramName (int, const juce::String&) override {}
    void getStateInformation (juce::MemoryBlock&) override {}
    void setStateInformation (const void*, int) override {}

    juce::String load (const juce::String& path)
    {
        stop();
        auto file = juce::File (path);
        if (! file.existsAsFile()) return utf8 ("Arquivo de playback não encontrado.");
        std::unique_ptr<juce::AudioFormatReader> reader (formatManager.createReaderFor (file));
        if (reader == nullptr) return utf8 ("Formato de áudio não suportado para playback.");
        buffer.setSize (juce::jmin (2, (int) reader->numChannels), (int) reader->lengthInSamples);
        reader->read (&buffer, 0, (int) reader->lengthInSamples, 0, true, true);
        loadedPath = path;
        return {};
    }

    void play() { if (buffer.getNumSamples() > 0) { positionSamples.store (0); playing.store (true); } }
    void stop()
    {
        playing.store (false);
        positionSamples.store (0);
    }
    bool isPlaying() const { return playing.load(); }
    bool isLoaded() const { return buffer.getNumSamples() > 0; }
    juce::String getLoadedPath() const { return loadedPath; }

private:
    juce::AudioFormatManager formatManager;
    juce::AudioBuffer<float> buffer;
    std::atomic<bool> playing { false };
    std::atomic<int> positionSamples { 0 };
    juce::String loadedPath;
};

/** Strip de entrada de áudio (guitarra/microfone) do patch (Fase 3.5). */
class AudioInputProcessor final : public juce::AudioProcessor
{
public:
    AudioInputProcessor()
        : juce::AudioProcessor (BusesProperties()
                                    .withInput ("Input", juce::AudioChannelSet::stereo(), true)
                                    .withOutput ("Output", juce::AudioChannelSet::stereo(), true))
    {
    }

    const juce::String getName() const override { return "Preseter Audio Input"; }
    void prepareToPlay (double rate, int) override { sampleRate = rate > 0 ? rate : 44100.0; }
    void releaseResources() override {}
    bool isBusesLayoutSupported (const BusesLayout& layout) const override
    {
        return layout.getMainInputChannelSet() == juce::AudioChannelSet::stereo()
            && layout.getMainOutputChannelSet() == juce::AudioChannelSet::stereo();
    }

    void processBlock (juce::AudioBuffer<float>& audio, juce::MidiBuffer& midi) override
    {
        juce::ignoreUnused (midi);
        const int samples = audio.getNumSamples();
        const int channels = audio.getNumChannels();
        if (samples <= 0 || channels <= 0)
            return;

        const float gain = juce::Decibels::decibelsToGain (volumeDb.load());
        const float panValue = pan.load();
        const float leftGain = panValue <= 0.0f ? 1.0f : 1.0f - panValue;
        const float rightGain = panValue >= 0.0f ? 1.0f : 1.0f + panValue;
        const bool isMono = mono.load();
        const bool silent = muted.load() || feedbackDetected.load();
        float peak = 0.0f;

        for (int sample = 0; sample < samples; ++sample)
        {
            const float left = audio.getSample (0, sample);
            const float right = (! isMono && channels > 1) ? audio.getSample (1, sample) : left;
            if (enabled.load() && analysisCount < (int) analysisBuffer.size())
            {
                analysisBuffer[(size_t) analysisCount++] = isMono ? left : (left + right) * 0.5f;
                if (analysisCount >= (int) analysisBuffer.size())
                {
                    pitchHz.store (detectPitch (analysisBuffer.data(), analysisCount, sampleRate));
                    analysisCount = 0;
                }
            }
            const float outLeft = left * gain * leftGain;
            const float outRight = right * gain * rightGain;
            peak = juce::jmax (peak, juce::jmax (std::abs (outLeft), std::abs (outRight)));

            audio.setSample (0, sample, silent ? 0.0f : outLeft);
            if (channels > 1)
                audio.setSample (1, sample, silent ? 0.0f : outRight);
        }

        peakLevel.store (peak);

        // Detector simples de feedback: nível altíssimo por ~2 s silencia o canal.
        if (feedbackProtection.load() && ! silent)
        {
            if (peak > 0.9f)
                ++loudBlocks;
            else
                loudBlocks = juce::jmax (0, loudBlocks - 2);

            const int blocksForTwoSeconds = juce::jmax (1, (int) std::round (sampleRate * 2.0 / juce::jmax (1, samples)));
            if (loudBlocks > blocksForTwoSeconds)
            {
                loudBlocks = 0;
                feedbackDetected.store (true);
            }
        }
        else
        {
            loudBlocks = 0;
        }
    }

    bool hasEditor() const override { return false; }
    juce::AudioProcessorEditor* createEditor() override { return nullptr; }
    bool acceptsMidi() const override { return false; }
    bool producesMidi() const override { return false; }
    double getTailLengthSeconds() const override { return 0.0; }
    int getNumPrograms() override { return 1; }
    int getCurrentProgram() override { return 0; }
    void setCurrentProgram (int) override {}
    const juce::String getProgramName (int) override { return {}; }
    void changeProgramName (int, const juce::String&) override {}
    void getStateInformation (juce::MemoryBlock&) override {}
    void setStateInformation (const void*, int) override {}

    void configure (bool shouldBeEnabled, int channel, bool shouldBeMono, float volume,
                    float panPosition, bool shouldBeMuted, bool protect, int outputBus,
                    bool patchDestination = false)
    {
        enabled.store (shouldBeEnabled);
        inputChannel.store (juce::jmax (0, channel));
        mono.store (shouldBeMono);
        volumeDb.store (volume);
        pan.store (panPosition);
        muted.store (shouldBeMuted);
        feedbackProtection.store (protect);
        output.store (juce::jlimit (1, 4, outputBus));
        toPatch.store (patchDestination);
        if (! shouldBeEnabled)
        {
            analysisCount = 0;
            pitchHz.store (0.0f);
        }
    }

    void resetFeedback()
    {
        feedbackDetected.store (false);
        loudBlocks = 0;
    }

    bool isEnabled() const { return enabled.load(); }
    bool isMono() const { return mono.load(); }
    int getInputChannel() const { return inputChannel.load(); }
    int getOutput() const { return output.load(); }
    bool isPatchDestination() const { return toPatch.load(); }
    bool isMuted() const { return muted.load(); }
    bool isFeedbackProtection() const { return feedbackProtection.load(); }
    bool hasFeedback() const { return feedbackDetected.load(); }
    float getVolumeDb() const { return volumeDb.load(); }
    float getPan() const { return pan.load(); }
    float getPeak() const { return peakLevel.load(); }
    float getPitchHz() const { return pitchHz.load(); }

private:
    std::atomic<bool> enabled { false };
    std::atomic<int> inputChannel { 0 };
    std::atomic<bool> mono { true };
    std::atomic<float> volumeDb { 0.0f };
    std::atomic<float> pan { 0.0f };
    std::atomic<bool> muted { false };
    std::atomic<bool> feedbackProtection { true };
    std::atomic<bool> feedbackDetected { false };
    std::atomic<float> peakLevel { 0.0f };
    std::atomic<float> pitchHz { 0.0f };
    std::atomic<int> output { 1 };
    /** true = entrada processada pelo bus do patch (Master do Patch). */
    std::atomic<bool> toPatch { false };
    double sampleRate = 44100.0;
    int loudBlocks = 0;
    std::array<float, 2048> analysisBuffer {};
    int analysisCount = 0;

    static float detectPitch (const float* samples, int count, double rate)
    {
        if (count < 256 || rate <= 0.0) return 0.0f;
        double mean = 0.0;
        for (int i = 0; i < count; ++i) mean += samples[i];
        mean /= count;
        double energy = 0.0;
        for (int i = 0; i < count; ++i)
        {
            const double value = samples[i] - mean;
            energy += value * value;
        }
        if (energy < 1.0e-7) return 0.0f;

        const int minLag = juce::jmax (2, (int) (rate / 1500.0));
        const int maxLag = juce::jmin (count / 2, (int) (rate / 60.0));
        double best = 0.0;
        int bestLag = -1;
        for (int lag = minLag; lag <= maxLag; ++lag)
        {
            double correlation = 0.0;
            for (int i = 0; i + lag < count; ++i)
                correlation += (samples[i] - mean) * (samples[i + lag] - mean);
            if (correlation > best)
            {
                best = correlation;
                bestLag = lag;
            }
        }
        if (bestLag < 0 || best < energy * 0.3)
            return 0.0f;
        return (float) (rate / bestLag);
    }
};

/** Filtro global de MIDI Thru: bloqueia mensagens marcadas como "Don't pass thru" (Fase 4.5). */
class MidiThruFilter final : public juce::AudioProcessor
{
public:
    MidiThruFilter()
        : juce::AudioProcessor (BusesProperties())
    {
        for (auto& type : blocked)
            for (auto& channel : type)
                for (auto& value : channel) value.store (false);
    }

    const juce::String getName() const override { return "Preseter MIDI Thru"; }
    void prepareToPlay (double, int) override {}
    void releaseResources() override {}
    bool isBusesLayoutSupported (const BusesLayout&) const override { return true; }
    void processBlock (juce::AudioBuffer<float>& audio, juce::MidiBuffer& midi) override
    {
        juce::ignoreUnused (audio);
        auto& accepted = scratch.buffer;
        accepted.clear();
        for (const auto metadata : midi)
        {
            const auto message = metadata.getMessage();
            const int type = typeOf (message);
            const int number = numberOf (message);
            const int channel = juce::jlimit (0, 15, message.getChannel() - 1);
            if (type < 0 || ! blocked[(size_t) type][(size_t) channel][(size_t) number].load())
                accepted.addEvent (message, metadata.samplePosition);
        }
        midi.swapWith (accepted);
    }
    bool hasEditor() const override { return false; }
    juce::AudioProcessorEditor* createEditor() override { return nullptr; }
    bool acceptsMidi() const override { return true; }
    bool producesMidi() const override { return true; }
    double getTailLengthSeconds() const override { return 0.0; }
    int getNumPrograms() override { return 1; }
    int getCurrentProgram() override { return 0; }
    void setCurrentProgram (int) override {}
    const juce::String getProgramName (int) override { return {}; }
    void changeProgramName (int, const juce::String&) override {}
    void getStateInformation (juce::MemoryBlock&) override {}
    void setStateInformation (const void*, int) override {}

    void clear()
    {
        for (auto& type : blocked)
            for (auto& channel : type)
                for (auto& value : channel) value.store (false);
    }

    void setBlocked (int type, int channel, int number, bool value)
    {
        if (type < 0 || type > 4) return;
        blocked[(size_t) type][(size_t) juce::jlimit (0, 15, channel)]
               [(size_t) juce::jlimit (0, 127, number)].store (value);
    }

private:
    /** MIDI do bloco, reaproveitado (capacidade reservada): um MidiBuffer local alocava no heap a cada bloco com MIDI. */
    ScratchMidi scratch;
    static int typeOf (const juce::MidiMessage& message)
    {
        if (message.isController()) return 0;
        if (message.isNoteOnOrOff()) return 1;
        if (message.isPitchWheel()) return 2;
        if (message.isAftertouch() || message.isChannelPressure()) return 3;
        if (message.isProgramChange()) return 4;
        return -1;
    }

    static int numberOf (const juce::MidiMessage& message)
    {
        if (message.isController()) return message.getControllerNumber();
        if (message.isNoteOnOrOff() || message.isAftertouch()) return message.getNoteNumber();
        if (message.isProgramChange()) return message.getProgramChangeNumber();
        return 0;
    }

    std::array<std::array<std::array<std::atomic<bool>, 128>, 16>, 5> blocked {};
};

class ChannelStripProcessor final : public juce::AudioProcessor
{
public:
    explicit ChannelStripProcessor (std::atomic<int>* soloCount = nullptr)
        : juce::AudioProcessor (BusesProperties()
                                    .withInput ("Input", juce::AudioChannelSet::stereo(), true)
                                    .withOutput ("Output", juce::AudioChannelSet::stereo(), true)),
          sharedSoloCount (soloCount)
    {
    }

    const juce::String getName() const override { return "Preseter Channel Strip"; }
    void prepareToPlay (double rate, int blockSize) override
    {
        currentSampleRate.store (rate > 0.0 ? rate : 44100.0, std::memory_order_relaxed);
        peakDecay = std::pow (0.5f, (float) blockSize / (float) (juce::jmax (1.0, rate) * 0.35));
    }
    void releaseResources() override {}
    bool isBusesLayoutSupported (const BusesLayout& layout) const override
    {
        return layout.getMainInputChannelSet() == juce::AudioChannelSet::stereo()
            && layout.getMainOutputChannelSet() == juce::AudioChannelSet::stereo();
    }
    /** T3: fade curto ao entrar no palco, para a troca de patch não estalar. */
    void startFadeIn (double seconds = 0.006)
    {
        const int length = juce::jmax (1, (int) std::lround (currentSampleRate.load (std::memory_order_relaxed) * seconds));
        fadeLength.store (length, std::memory_order_relaxed);
        fadeRemaining.store (length, std::memory_order_relaxed);
    }
    void processBlock (juce::AudioBuffer<float>& audio, juce::MidiBuffer& midi) override
    {
        juce::ignoreUnused (midi);
        const auto isSoloed = solo.load();
        const auto shouldSilence = muted.load()
            || (sharedSoloCount != nullptr && sharedSoloCount->load() > 0 && ! isSoloed);
        const auto gain = juce::Decibels::decibelsToGain (volumeDb.load());
        const auto balance = pan.load();
        const auto law = panLawDb.load();
        float leftGain = balance > 0.0f ? 1.0f - balance : 1.0f;
        float rightGain = balance < 0.0f ? 1.0f + balance : 1.0f;
        if (law <= -5.5f)
        {
            leftGain = (1.0f - balance) * 0.5f;
            rightGain = (1.0f + balance) * 0.5f;
            if (panLawCompensated.load()) { leftGain *= 2.0f; rightGain *= 2.0f; }
        }
        else if (law <= -4.0f)
        {
            const float angle = (balance + 1.0f) * juce::MathConstants<float>::pi * 0.25f;
            leftGain = std::pow (std::cos (angle), 1.5f);
            rightGain = std::pow (std::sin (angle), 1.5f);
            if (panLawCompensated.load()) { leftGain *= 1.6818f; rightGain *= 1.6818f; }
        }
        else if (law <= -2.0f)
        {
            const float angle = (balance + 1.0f) * juce::MathConstants<float>::pi * 0.25f;
            leftGain = std::cos (angle);
            rightGain = std::sin (angle);
            if (panLawCompensated.load()) { leftGain *= 1.4142f; rightGain *= 1.4142f; }
        }
        leftGain *= gain;
        rightGain *= gain;
        float blockPeak = 0.0f;

        if (shouldSilence)
        {
            audio.clear();
        }
        else
        {
            int fadeLeft = fadeRemaining.load (std::memory_order_relaxed);
            const int fadeTotal = fadeLength.load (std::memory_order_relaxed);
            for (int channel = 0; channel < audio.getNumChannels(); ++channel)
            {
                auto* samples = audio.getWritePointer (channel);
                const auto channelGain = channel == 0 ? leftGain : rightGain;
                const int numSamples = audio.getNumSamples();
                int sample = 0;
                int remaining = fadeLeft;
                if (remaining > 0 && fadeTotal > 0)
                {
                    const float invFade = 1.0f / (float) fadeTotal;
                    for (; sample < numSamples && remaining > 0; ++sample, --remaining)
                    {
                        samples[sample] *= channelGain * (1.0f - (float) remaining * invFade);
                        blockPeak = juce::jmax (blockPeak, std::abs (samples[sample]));
                    }
                }
                for (; sample < numSamples; ++sample)
                {
                    samples[sample] *= channelGain;
                    blockPeak = juce::jmax (blockPeak, std::abs (samples[sample]));
                }
            }
            if (fadeLeft > 0)
                fadeRemaining.store (juce::jmax (0, fadeLeft - audio.getNumSamples()),
                                     std::memory_order_relaxed);
        }

        const auto decayedPeak = peak.load() * peakDecay;
        peak.store (juce::jmax (blockPeak, decayedPeak));
    }

    /**
     * P7.2: nó do patch que está chegando (staged) fica em bypass. O padrão do
     * JUCE chamaria processBlock; aqui o bloco sai mudo e sem custo.
     */
    void processBlockBypassed (juce::AudioBuffer<float>& audio, juce::MidiBuffer& midi) override
    {
        juce::ignoreUnused (midi);
        audio.clear();
        peak.store (peak.load() * peakDecay);
    }
    bool hasEditor() const override { return false; }
    juce::AudioProcessorEditor* createEditor() override { return nullptr; }
    bool acceptsMidi() const override { return false; }
    bool producesMidi() const override { return false; }
    double getTailLengthSeconds() const override { return 0.0; }
    int getNumPrograms() override { return 1; }
    int getCurrentProgram() override { return 0; }
    void setCurrentProgram (int) override {}
    const juce::String getProgramName (int) override { return {}; }
    void changeProgramName (int, const juce::String&) override {}
    void getStateInformation (juce::MemoryBlock&) override {}
    void setStateInformation (const void*, int) override {}

    void setVolumeDb (float value) { volumeDb.store (value); }
    void setPan (float value) { pan.store (value); }
    void setPanLaw (float db, bool compensated)
    {
        panLawDb.store (db);
        panLawCompensated.store (compensated);
    }
    void setMuted (bool value) { muted.store (value); }
    void setSolo (bool value) { solo.store (value); }
    float getVolumeDb() const { return volumeDb.load(); }
    float getPan() const { return pan.load(); }
    bool isMuted() const { return muted.load(); }
    bool isSolo() const { return solo.load(); }
    float getPeakDb() const { return juce::Decibels::gainToDecibels (peak.load(), -100.0f); }

private:
    std::atomic<int>* sharedSoloCount = nullptr;
    std::atomic<float> volumeDb { 0.0f };
    std::atomic<float> pan { 0.0f };
    std::atomic<float> panLawDb { 0.0f };
    std::atomic<bool> panLawCompensated { false };
    std::atomic<float> peak { 0.0f };
    std::atomic<bool> muted { false };
    std::atomic<bool> solo { false };
    float peakDecay = 0.99f;
    std::atomic<double> currentSampleRate { 44100.0 };
    std::atomic<int> fadeLength { 0 };
    std::atomic<int> fadeRemaining { 0 };
};

/** Ganho de um send post-fader: o nível do send é aplicado aqui (Fase 3.2). */
class SendGainProcessor final : public juce::AudioProcessor
{
public:
    SendGainProcessor()
        : juce::AudioProcessor (BusesProperties()
                                    .withInput ("Input", juce::AudioChannelSet::stereo(), true)
                                    .withOutput ("Output", juce::AudioChannelSet::stereo(), true))
    {
    }

    const juce::String getName() const override { return "Preseter Send"; }
    void prepareToPlay (double, int) override {}
    void releaseResources() override {}
    bool isBusesLayoutSupported (const BusesLayout& layout) const override
    {
        return layout.getMainInputChannelSet() == juce::AudioChannelSet::stereo()
            && layout.getMainOutputChannelSet() == juce::AudioChannelSet::stereo();
    }
    void processBlock (juce::AudioBuffer<float>& audio, juce::MidiBuffer& midi) override
    {
        juce::ignoreUnused (midi);
        audio.applyGain (juce::Decibels::decibelsToGain (gainDb.load()));
    }
    bool hasEditor() const override { return false; }
    juce::AudioProcessorEditor* createEditor() override { return nullptr; }
    bool acceptsMidi() const override { return false; }
    bool producesMidi() const override { return false; }
    double getTailLengthSeconds() const override { return 0.0; }
    int getNumPrograms() override { return 1; }
    int getCurrentProgram() override { return 0; }
    void setCurrentProgram (int) override {}
    const juce::String getProgramName (int) override { return {}; }
    void changeProgramName (int, const juce::String&) override {}
    void getStateInformation (juce::MemoryBlock&) override {}
    void setStateInformation (const void*, int) override {}

    void setGainDb (float value) { gainDb.store (value); }

private:
    std::atomic<float> gainDb { 0.0f };
};

juce::var toVarArray (const juce::StringArray& strings)
{
    juce::Array<juce::var> list;
    for (const auto& s : strings)
        list.add (s);
    return juce::var (list);
}

juce::var parameterToVar (juce::AudioProcessorParameter& p, int index)
{
    return Obj()
        .set ("index", index)
        .set ("id", juce::String (index))
        .set ("name", p.getName (128))
        .set ("label", p.getLabel())
        .set ("value", (double) p.getValue())
        .set ("defaultValue", (double) p.getDefaultValue())
        .set ("text", p.getCurrentValueAsText())
        .set ("stepCount", p.isDiscrete() ? p.getNumSteps() : 0)
        .set ("automatable", p.isAutomatable());
}
} // namespace

/**
 * Dispositivo de áudio nulo, para a bancada headless (P1).
 *
 * Só é registrado quando `PRESETER_NULL_AUDIO` está definido; o app nunca o vê.
 * Roda o callback do AudioDeviceManager numa thread própria, no bloco/taxa
 * pedidos, sem hardware — o mesmo callback (não é um segundo listener).
 */
class NullAudioDevice final : public juce::AudioIODevice
{
public:
    NullAudioDevice() : juce::AudioIODevice ("Null (virtual)", "Null (virtual)") {}
    ~NullAudioDevice() override { close(); }

    juce::StringArray getOutputChannelNames() override { return { "Out 1", "Out 2" }; }
    juce::StringArray getInputChannelNames() override { return { "In 1", "In 2" }; }
    juce::Array<double> getAvailableSampleRates() override { return { 44100.0, 48000.0, 96000.0 }; }
    juce::Array<int> getAvailableBufferSizes() override { return { 64, 128, 256, 512, 1024 }; }
    int getDefaultBufferSize() override { return 256; }

    juce::String open (const juce::BigInteger& inputChannels,
                       const juce::BigInteger& outputChannels,
                       double sampleRate, int bufferSizeSamples) override
    {
        stop();
        rate = sampleRate > 0.0 ? sampleRate : 48000.0;
        block = bufferSizeSamples > 0 ? bufferSizeSamples : 256;
        inputs = juce::jlimit (0, 2, inputChannels.countNumberOfSetBits());
        outputs = juce::jlimit (0, 2, outputChannels.countNumberOfSetBits());
        if (outputs <= 0)
            outputs = 2;
        opened = true;
        return {};
    }

    void close() override
    {
        stop();
        opened = false;
    }

    bool isOpen() override { return opened; }

    void start (juce::AudioIODeviceCallback* callback) override
    {
        stop();
        if (callback == nullptr)
            return;
        active = callback;
        callback->audioDeviceAboutToStart (this);
        playing = true;
        loop.startThread (juce::Thread::Priority::high);
    }

    void stop() override
    {
        playing = false;
        loop.stopThread (2000);
        if (active != nullptr)
        {
            auto* callback = active;
            active = nullptr;
            callback->audioDeviceStopped();
        }
    }

    bool isPlaying() override { return playing.load (std::memory_order_relaxed); }
    juce::String getLastError() override { return {}; }
    int getCurrentBufferSizeSamples() override { return block; }
    double getCurrentSampleRate() override { return rate; }
    int getCurrentBitDepth() override { return 32; }

    juce::BigInteger getActiveOutputChannels() const override
    {
        juce::BigInteger mask;
        mask.setRange (0, outputs, true);
        return mask;
    }

    juce::BigInteger getActiveInputChannels() const override
    {
        juce::BigInteger mask;
        mask.setRange (0, inputs, true);
        return mask;
    }

    int getOutputLatencyInSamples() override { return 0; }
    int getInputLatencyInSamples() override { return 0; }

private:
    class Loop final : public juce::Thread
    {
    public:
        explicit Loop (NullAudioDevice& deviceToUse)
            : juce::Thread ("Null audio"), device (deviceToUse) {}

        void run() override
        {
            auto next = juce::Time::getMillisecondCounterHiRes();
            while (! threadShouldExit())
            {
                device.renderBlock();
                next += 1000.0 * (double) device.block / device.rate;
                const auto now = juce::Time::getMillisecondCounterHiRes();
                if (now - next > 250.0)
                    next = now; // não tenta recuperar atraso grande de uma vez
                // Dorme sempre (no mínimo 1 ms): atrasado, o laço emendava blocos
                // sem bloquear e, com a thread em tempo real, passava dos 200 ms
                // de CPU contínua que o kernel tolera (SIGKILL).
                juce::Thread::sleep ((int) juce::jmax (1.0, std::floor (next - now)));
            }
        }

    private:
        NullAudioDevice& device;
    };

    void renderBlock()
    {
        const int channels = juce::jmax (outputs, inputs);
        if (channels <= 0 || block <= 0)
            return;

        juce::AudioBuffer<float> buffer (channels, block);
        buffer.clear();
        std::array<const float*, 8> inputPointers {};
        std::array<float*, 8> outputPointers {};
        for (int channel = 0; channel < channels; ++channel)
        {
            inputPointers[(size_t) channel] = channel < inputs ? buffer.getReadPointer (channel) : nullptr;
            outputPointers[(size_t) channel] = channel < outputs ? buffer.getWritePointer (channel) : nullptr;
        }

        if (auto* callback = active)
            callback->audioDeviceIOCallbackWithContext (inputPointers.data(), inputs,
                                                        outputPointers.data(), outputs,
                                                        block, {});
    }

    Loop loop { *this };
    juce::AudioIODeviceCallback* active = nullptr;
    std::atomic<bool> playing { false };
    bool opened = false;
    double rate = 48000.0;
    int block = 256;
    int inputs = 0;
    int outputs = 2;
};

class NullAudioDeviceType final : public juce::AudioIODeviceType
{
public:
    NullAudioDeviceType() : juce::AudioIODeviceType ("Null (virtual)") {}

    void scanForDevices() override {}
    juce::StringArray getDeviceNames (bool) const override { return { "Null (virtual)" }; }
    int getDefaultDeviceIndex (bool) const override { return 0; }
    int getIndexOfDevice (juce::AudioIODevice* device, bool) const override { return device != nullptr ? 0 : -1; }
    bool hasSeparateInputsAndOutputs() const override { return false; }

    juce::AudioIODevice* createDevice (const juce::String&, const juce::String&) override
    {
        return new NullAudioDevice();
    }
};

#if JUCE_LINUX
/**
 * Dispositivo JACK que nunca informa buffer 0 na partida do áudio.
 *
 * Pelo PipeWire-JACK, logo depois de ativar o cliente o `jack_get_buffer_size`
 * às vezes devolve 0 (bem mais em duplex). O `CallbackMaxSizeEnforcer` do
 * AudioDeviceManager guarda esse valor como tamanho máximo do bloco e o laço
 * `position += 0` nunca termina: a thread de áudio ficava presa a 100%, parar o
 * áudio travava e, em tempo real, o kernel matava o motor na abertura do app. O
 * grafo também era preparado com bloco 0.
 *
 * Durante a notificação de partida o tamanho vem do último valor válido (ou do
 * pedido); fora dela o valor real continua visível, para o app perceber o
 * "buffer 0" e tentar de novo como antes.
 */
class SafeBufferJackDevice final : public juce::AudioIODevice,
                                   private juce::AudioIODeviceCallback
{
public:
    explicit SafeBufferJackDevice (std::unique_ptr<juce::AudioIODevice> innerDevice)
        : juce::AudioIODevice (innerDevice->getName(), innerDevice->getTypeName()),
          inner (std::move (innerDevice)) {}

    ~SafeBufferJackDevice() override
    {
        inner->close();
    }

    juce::AudioIODevice* getInner() const noexcept { return inner.get(); }

    juce::StringArray getOutputChannelNames() override { return inner->getOutputChannelNames(); }
    juce::StringArray getInputChannelNames() override { return inner->getInputChannelNames(); }
    std::optional<juce::BigInteger> getDefaultOutputChannels() const override { return inner->getDefaultOutputChannels(); }
    std::optional<juce::BigInteger> getDefaultInputChannels() const override { return inner->getDefaultInputChannels(); }
    juce::Array<double> getAvailableSampleRates() override { return inner->getAvailableSampleRates(); }
    juce::Array<int> getAvailableBufferSizes() override { return inner->getAvailableBufferSizes(); }
    int getDefaultBufferSize() override { return inner->getDefaultBufferSize(); }

    juce::String open (const juce::BigInteger& inputChannels, const juce::BigInteger& outputChannels,
                       double sampleRate, int bufferSizeSamples) override
    {
        requestedBlock = bufferSizeSamples;
        return inner->open (inputChannels, outputChannels, sampleRate, bufferSizeSamples);
    }

    void close() override { inner->close(); }
    bool isOpen() override { return inner->isOpen(); }

    void start (juce::AudioIODeviceCallback* callback) override
    {
        // O interno sempre recebe este objeto como callback; se já estiver
        // tocando, o `start` do JUCE ignoraria a troca. Para antes (avisa o
        // callback anterior) e então liga o novo.
        if (inner->isPlaying())
            inner->stop();
        {
            const juce::ScopedLock lock (callbackLock);
            outer = callback;
        }
        // O JACK do JUCE chama `audioDeviceAboutToStart` passando o próprio
        // dispositivo; repassamos com este, que nunca diz bloco 0.
        if (callback != nullptr)
            inner->start (this);
    }

    void stop() override
    {
        inner->stop();
        const juce::ScopedLock lock (callbackLock);
        outer = nullptr;
    }

    bool isPlaying() override { return inner->isPlaying(); }
    juce::String getLastError() override { return inner->getLastError(); }

    int getCurrentBufferSizeSamples() override
    {
        const int raw = inner->getCurrentBufferSizeSamples();
        if (raw > 0)
        {
            lastGoodBlock = raw;
            return raw;
        }
        if (! starting)
            return raw;
        if (lastGoodBlock > 0)
            return lastGoodBlock;
        return requestedBlock > 0 ? requestedBlock : 1024;
    }

    double getCurrentSampleRate() override { return inner->getCurrentSampleRate(); }
    int getCurrentBitDepth() override { return inner->getCurrentBitDepth(); }
    juce::BigInteger getActiveOutputChannels() const override { return inner->getActiveOutputChannels(); }
    juce::BigInteger getActiveInputChannels() const override { return inner->getActiveInputChannels(); }
    int getOutputLatencyInSamples() override { return inner->getOutputLatencyInSamples(); }
    int getInputLatencyInSamples() override { return inner->getInputLatencyInSamples(); }
    juce::AudioWorkgroup getWorkgroup() const override { return inner->getWorkgroup(); }
    bool hasControlPanel() const override { return inner->hasControlPanel(); }
    bool showControlPanel() override { return inner->showControlPanel(); }
    bool setAudioPreprocessingEnabled (bool enabled) override { return inner->setAudioPreprocessingEnabled (enabled); }
    int getXRunCount() const noexcept override { return inner->getXRunCount(); }

private:
    void audioDeviceAboutToStart (juce::AudioIODevice*) override
    {
        juce::AudioIODeviceCallback* target = nullptr;
        {
            const juce::ScopedLock lock (callbackLock);
            target = outer;
        }
        if (target == nullptr)
            return;
        starting = true;
        target->audioDeviceAboutToStart (this);
        starting = false;
    }

    void audioDeviceIOCallbackWithContext (const float* const* inputs, int numInputs,
                                           float* const* outputs, int numOutputs, int numSamples,
                                           const juce::AudioIODeviceCallbackContext& context) override
    {
        // O JACK do JUCE já chama isto com a trava dele; esta só protege a troca
        // de `outer` (start/stop na thread de mensagens).
        const juce::ScopedLock lock (callbackLock);
        if (outer != nullptr)
            outer->audioDeviceIOCallbackWithContext (inputs, numInputs, outputs, numOutputs,
                                                     numSamples, context);
        else
            for (int channel = 0; channel < numOutputs; ++channel)
                if (outputs[channel] != nullptr)
                    juce::FloatVectorOperations::clear (outputs[channel], numSamples);
    }

    void audioDeviceStopped() override
    {
        juce::AudioIODeviceCallback* target = nullptr;
        {
            const juce::ScopedLock lock (callbackLock);
            target = outer;
        }
        if (target != nullptr)
            target->audioDeviceStopped();
    }

    void audioDeviceError (const juce::String& message) override
    {
        juce::AudioIODeviceCallback* target = nullptr;
        {
            const juce::ScopedLock lock (callbackLock);
            target = outer;
        }
        if (target != nullptr)
            target->audioDeviceError (message);
    }

    std::unique_ptr<juce::AudioIODevice> inner;
    juce::CriticalSection callbackLock;
    juce::AudioIODeviceCallback* outer = nullptr;
    int requestedBlock = 0;
    int lastGoodBlock = 0;
    bool starting = false;
};

/** Tipo "JACK" do JUCE com os dispositivos embrulhados em `SafeBufferJackDevice`. */
class SafeBufferJackType final : public juce::AudioIODeviceType,
                                 private juce::AudioIODeviceType::Listener
{
public:
    explicit SafeBufferJackType (std::unique_ptr<juce::AudioIODeviceType> innerType)
        : juce::AudioIODeviceType (innerType->getTypeName()), inner (std::move (innerType))
    {
        inner->addListener (this);
    }

    ~SafeBufferJackType() override { inner->removeListener (this); }

    void scanForDevices() override { inner->scanForDevices(); }
    juce::StringArray getDeviceNames (bool wantInputNames) const override { return inner->getDeviceNames (wantInputNames); }
    int getDefaultDeviceIndex (bool forInput) const override { return inner->getDefaultDeviceIndex (forInput); }
    bool hasSeparateInputsAndOutputs() const override { return inner->hasSeparateInputsAndOutputs(); }

    int getIndexOfDevice (juce::AudioIODevice* device, bool asInput) const override
    {
        if (auto* wrapped = dynamic_cast<SafeBufferJackDevice*> (device))
            device = wrapped->getInner();
        return inner->getIndexOfDevice (device, asInput);
    }

    juce::AudioIODevice* createDevice (const juce::String& outputDeviceName,
                                       const juce::String& inputDeviceName) override
    {
        std::unique_ptr<juce::AudioIODevice> device (inner->createDevice (outputDeviceName, inputDeviceName));
        if (device == nullptr)
            return nullptr;
        return new SafeBufferJackDevice (std::move (device));
    }

private:
    void audioDeviceListChanged() override { callDeviceChangeListeners(); }

    std::unique_ptr<juce::AudioIODeviceType> inner;
};
#endif

void PreseterAudioDeviceManager::createAudioDeviceTypes (
    juce::OwnedArray<juce::AudioIODeviceType>& types)
{
    if (std::getenv ("PRESETER_NULL_AUDIO") != nullptr)
        types.add (new NullAudioDeviceType());

   #if JUCE_WINDOWS
    const auto addIfAvailable = [&types] (juce::AudioIODeviceType* type)
    {
        if (type != nullptr)
            types.add (type);
    };

    addIfAvailable (juce::AudioIODeviceType::createAudioIODeviceType_ASIO());
    addIfAvailable (juce::AudioIODeviceType::createAudioIODeviceType_WASAPI (
        juce::WASAPIDeviceMode::exclusive));
    addIfAvailable (juce::AudioIODeviceType::createAudioIODeviceType_WASAPI (
        juce::WASAPIDeviceMode::sharedLowLatency));
    addIfAvailable (juce::AudioIODeviceType::createAudioIODeviceType_DirectSound());
   #else
    juce::AudioDeviceManager::createAudioDeviceTypes (types);
   #endif

   #if JUCE_LINUX
    for (int i = 0; i < types.size(); ++i)
    {
        if (types[i]->getTypeName() != "JACK")
            continue;
        std::unique_ptr<juce::AudioIODeviceType> jack (types.removeAndReturn (i));
        types.insert (i, new SafeBufferJackType (std::move (jack)));
    }
   #endif
}

// ---------------------------------------------------------------------------
Engine::Engine()
{
    juce::addDefaultFormatsToManager (formatManager);

    dataDirectory = juce::File::getSpecialLocation (juce::File::userApplicationDataDirectory)
                        .getChildFile ("Preseter")
                        .getChildFile ("engine");
    dataDirectory.createDirectory();
    knownPluginsFile = dataDirectory.getChildFile ("known-plugins.xml");
    deadMansFile     = dataDirectory.getChildFile ("scan-deadman.txt");
    lv2BundlesFile   = dataDirectory.getChildFile ("lv2-bundles.txt");

    if (auto xml = juce::XmlDocument::parse (knownPluginsFile))
        knownPlugins.recreateFromXml (*xml);

    // O cache de plugins não carrega os bundles LV2 no lilv. Recarrega as
    // pastas vistas em scans anteriores para que um insert funcione já no boot.
    if (lv2BundlesFile.existsAsFile())
        lv2BundleFolders.addLines (lv2BundlesFile.loadFileAsString());
    lv2BundleFolders.removeEmptyStrings();
    lv2BundleFolders.removeDuplicates (false);
    warmLv2World();

    // D1: relógio mestre único. O playhead dos plugins e o metrônomo leem dele.
    playHead.setMasterClock (&masterClock);

    using IO = Graph::AudioGraphIOProcessor;
    audioInNode  = addGraphNode (std::make_unique<IO> (IO::audioInputNode));
    audioOutNode = addGraphNode (std::make_unique<IO> (IO::audioOutputNode));
    midiInNode   = addGraphNode (std::make_unique<IO> (IO::midiInputNode));
    midiThruNode = addGraphNode (std::make_unique<MidiThruFilter>());
    audioInputNode = addGraphNode (std::make_unique<AudioInputProcessor>());
    metronomeNode = addGraphNode (std::make_unique<MetronomeProcessor>());
    if (auto* metronome = dynamic_cast<MetronomeProcessor*> (metronomeNode->getProcessor()))
        metronome->setMasterClock (&masterClock);
    recorderNode = addGraphNode (std::make_unique<RecorderProcessor>());
    playbackNode = addGraphNode (std::make_unique<PlaybackProcessor>());
    masterNode   = addGraphNode (std::make_unique<ChannelStripProcessor>());
    limiterNode  = addGraphNode (std::make_unique<SafetyLimiterProcessor>());

    // Barramentos do concert: 4 Aux + 4 Output (Fase 3.2). O strip do barramento
    // não participa do solo (soloCount = nullptr), só do seu próprio mute.
    for (int i = 0; i < kAuxBuses; ++i)
    {
        Bus bus;
        bus.id = "aux" + juce::String (i + 1);
        bus.kind = Bus::Kind::aux;
        bus.index = i;
        bus.output = 1;
        bus.stripNode = addGraphNode (std::make_unique<ChannelStripProcessor>());
        buses.push_back (std::move (bus));
    }
    for (int i = 0; i < kOutputBuses; ++i)
    {
        Bus bus;
        bus.id = "output" + juce::String (i + 1);
        bus.kind = Bus::Kind::output;
        bus.index = i;
        bus.stripNode = addGraphNode (std::make_unique<ChannelStripProcessor>());
        buses.push_back (std::move (bus));
    }

    // Bus do Master do Patch: todos os layers passam por aqui antes da Output 1.
    // Ele tem os 4 inserts do patch e os 4 sends para os Aux do concert.
    {
        Bus bus;
        bus.id = "patch";
        bus.kind = Bus::Kind::patch;
        bus.index = 0;
        bus.stripNode = addGraphNode (std::make_unique<ChannelStripProcessor>());
        buses.push_back (std::move (bus));
    }

    deviceManager.addChangeListener (this);

    // Igual ao DeviceManager::attach do Element: um único callback de áudio,
    // ligado uma vez, antes de qualquer abertura de dispositivo. Não registrar
    // um segundo: o JUCE soma na saída o buffer dos callbacks extras.
    deviceManager.addAudioCallback (this);
    deviceManager.addMidiInputDeviceCallback ({}, this);
    audioCallbackAttached = true;
    midiCallbackAttached = true;
}

Engine::~Engine()
{
    *aliveFlag = false;
    // Fecha as janelas de edição antes de destruir os plugins (o editor as referencia).
    editorWindows.clear();
    stopTimer();
    deviceManager.removeMidiInputDeviceCallback ({}, this);
    stopAudio();
    deviceManager.removeAudioCallback (this);
    midiCallbackAttached = false;
    audioCallbackAttached = false;
    deviceManager.removeChangeListener (this);
    {
        const juce::ScopedLock lock (audioGraphLock);
        graph.clear();
    }
}

// ---- Áudio e MIDI -----------------------------------------------------------
Engine::Graph::Node::Ptr Engine::addGraphNode (std::unique_ptr<juce::AudioProcessor> processor)
{
    // T1: o nó ainda não está no grafo, então ninguém no áudio o toca. Preparar
    // aqui (fora da trava do grafo) tira do caminho crítico a alocação de
    // buffers/tabelas do sampler ou do plugin novo.
    if (processor != nullptr
        && audioPrepared.load (std::memory_order_acquire))
    {
        const double sampleRate = currentSampleRate.load (std::memory_order_relaxed);
        const int blockSize = currentBlockSize.load (std::memory_order_relaxed);
        if (sampleRate > 0.0 && blockSize > 0)
        {
            ScopedOpTimer timer (*this, GraphOp::prepare);
            processor->setRateAndBufferSizeDetails (sampleRate, blockSize);
            processor->prepareToPlay (sampleRate, blockSize);
        }
    }

    // `UpdateKind::none`: quem montou o nó decide quando reconstruir. Sem isso
    // cada addNode disparava uma reconstrução completa do grafo sob a trava.
    ScopedGraphLock lock (*this, GraphOp::add);
    return graph.addNode (std::move (processor), {}, Graph::UpdateKind::none);
}

void Engine::removeGraphNode (Graph::NodeID nodeId)
{
    Graph::Node::Ptr node;
    {
        ScopedGraphLock lock (*this, GraphOp::remove);
        node = graph.getNodeForId (nodeId);
        graph.removeNode (nodeId, Graph::UpdateKind::none);
    }
    // A última referência é solta fora da trava: liberar um sampler/piano grande
    // não pode segurar o callback de áudio.
    node.reset();
}

void Engine::quiesceBeforeEditorTeardown (const std::vector<Graph::Node::Ptr>& nodes)
{
    // Plugins como o Odin LV2 deixam o processamento chamar o editor; destruir a
    // janela enquanto o áudio ainda roda o plugin derrubava o motor. O grafo do
    // JUCE confere `isSuspended` antes de pegar a trava do callback, então além
    // de suspender espera o bloco que já estava em andamento terminar.
    bool any = false;
    for (const auto& node : nodes)
        if (node != nullptr && node->getProcessor() != nullptr)
        {
            node->getProcessor()->suspendProcessing (true);
            any = true;
        }
    if (! any || ! audioPrepared.load (std::memory_order_acquire))
        return;
    const double rate = juce::jmax (8000.0, currentSampleRate.load (std::memory_order_relaxed));
    const int block = juce::jmax (32, currentBlockSize.load (std::memory_order_relaxed));
    juce::Thread::sleep (juce::jlimit (2, 100, (int) std::ceil (2000.0 * block / rate) + 2));
}

void Engine::AudioTimingMeter::start (juce::AudioIODevice* device)
{
    xruns.store (0, std::memory_order_relaxed);
    maxGapMs.store (0.0, std::memory_order_relaxed);
    lastCallbackMs = 0.0;
    expectedMs = 0.0;
    if (device != nullptr)
    {
        const auto rate = device->getCurrentSampleRate();
        const auto buffer = device->getCurrentBufferSizeSamples();
        if (rate > 0.0 && buffer > 0)
            expectedMs = (1000.0 * buffer) / rate;
    }
}

void Engine::AudioTimingMeter::stop()
{
    lastCallbackMs = 0.0;
}

void Engine::AudioTimingMeter::endCallback (double startMs) noexcept
{
    if (expectedMs <= 0.0 || startMs <= 0.0)
        return;

    const auto load = (juce::Time::getMillisecondCounterHiRes() - startMs) / expectedMs;
    auto current = peakLoad.load (std::memory_order_relaxed);
    while (load > current
           && ! peakLoad.compare_exchange_weak (current, load, std::memory_order_relaxed))
    {
    }
}

double Engine::AudioTimingMeter::tick()
{
    if (expectedMs <= 0.0)
        return 0.0;

    const auto now = juce::Time::getMillisecondCounterHiRes();
    if (lastCallbackMs > 0.0)
    {
        const auto gap = now - lastCallbackMs;
        if (gap > expectedMs * 1.75)
            xruns.fetch_add (1, std::memory_order_relaxed);

        auto currentMax = maxGapMs.load (std::memory_order_relaxed);
        while (gap > currentMax
               && ! maxGapMs.compare_exchange_weak (currentMax, gap,
                                                    std::memory_order_relaxed))
        {
        }
    }
    lastCallbackMs = now;
    return now;
}

void Engine::resetSwapStats()
{
    for (auto& stats : graphOpStats)
    {
        stats.count.store (0, std::memory_order_relaxed);
        stats.waitTicks.store (0, std::memory_order_relaxed);
        stats.holdTicks.store (0, std::memory_order_relaxed);
        stats.maxWaitTicks.store (0, std::memory_order_relaxed);
        stats.maxHoldTicks.store (0, std::memory_order_relaxed);
    }
    midiReceived.store (0, std::memory_order_relaxed);
    midiNoteOnReceived.store (0, std::memory_order_relaxed);
    midiDelivered.store (0, std::memory_order_relaxed);
    midiNoteOnDelivered.store (0, std::memory_order_relaxed);
    midiWhileLocked.store (0, std::memory_order_relaxed);
    timingMeter.xruns.store (0, std::memory_order_relaxed);
    timingMeter.maxGapMs.store (0.0, std::memory_order_relaxed);
    timingMeter.peakLoad.store (0.0, std::memory_order_relaxed);
}

juce::var Engine::describeSwapStats() const
{
    const auto ticksPerSecond = juce::Time::getHighResolutionTicksPerSecond();
    const auto toMs = [ticksPerSecond] (uint64_t ticks)
    {
        return ticksPerSecond > 0 ? (double) ticks * 1000.0 / (double) ticksPerSecond : 0.0;
    };

    static constexpr const char* names[] = {
        "add", "remove", "rebuild", "unload", "commit", "graphRebuild", "prepare", "callback"
    };

    juce::Array<juce::var> ops;
    for (size_t i = 0; i < (size_t) GraphOp::count; ++i)
    {
        const auto& stats = graphOpStats[i];
        ops.add (Obj()
                     .set ("name", names[i])
                     .set ("count", (juce::int64) stats.count.load (std::memory_order_relaxed))
                     .set ("waitTotalMs", toMs (stats.waitTicks.load (std::memory_order_relaxed)))
                     .set ("holdTotalMs", toMs (stats.holdTicks.load (std::memory_order_relaxed)))
                     .set ("waitMaxMs", toMs (stats.maxWaitTicks.load (std::memory_order_relaxed)))
                     .set ("holdMaxMs", toMs (stats.maxHoldTicks.load (std::memory_order_relaxed))));
    }

    return Obj()
        .set ("ops", juce::var (ops))
        .set ("midi", Obj()
                          .set ("received", (juce::int64) midiReceived.load (std::memory_order_relaxed))
                          .set ("noteOnReceived", (juce::int64) midiNoteOnReceived.load (std::memory_order_relaxed))
                          .set ("delivered", (juce::int64) midiDelivered.load (std::memory_order_relaxed))
                          .set ("noteOnDelivered", (juce::int64) midiNoteOnDelivered.load (std::memory_order_relaxed))
                          .set ("duringGraphChange", (juce::int64) midiWhileLocked.load (std::memory_order_relaxed)))
        .set ("xruns", timingMeter.xruns.load (std::memory_order_relaxed))
        .set ("maxCallbackGapMs", timingMeter.maxGapMs.load (std::memory_order_relaxed))
        .set ("expectedBlockMs", timingMeter.expectedMs)
        .set ("lockHeld", graphLockHeld.load (std::memory_order_relaxed));
}

void Engine::audioDeviceAboutToStart (juce::AudioIODevice* device)
{
    if (device == nullptr)
        return;

    timingMeter.start (device);
    // Sem limits.d, o rtkit dá a prioridade de tempo real à thread nova.
    realtime::requestWhenAudioStarts();

    const juce::ScopedLock lock (audioGraphLock);
    audioPrepared.store (false, std::memory_order_release);

    const double sampleRate = device->getCurrentSampleRate();
    const int blockSize = device->getCurrentBufferSizeSamples();
    currentSampleRate.store (sampleRate, std::memory_order_relaxed);
    currentBlockSize.store (blockSize, std::memory_order_relaxed);

    // D1: o relógio mestre passa a contar com a taxa do dispositivo e volta ao
    // compasso 1 quando o áudio (re)inicia.
    masterClock.setSampleRate (sampleRate);
    masterClock.reset();
    const int numIn = device->getActiveInputChannels().countNumberOfSetBits();
    const int numOut = device->getActiveOutputChannels().countNumberOfSetBits();

    midiCollector.reset (sampleRate);
    callbackMidi.clear();
    callbackMidi.ensureSize (8192);

    graph.releaseResources();

    // Mesmo caminho do AudioEngine do Element: prepara o grafo com a taxa,
    // block size e canais reais do dispositivo.
    graph.setPlayConfigDetails (juce::jmax (0, numIn),
                                juce::jmax (1, numOut),
                                sampleRate,
                                blockSize);
    graph.prepareToPlay (sampleRate, blockSize);
    graph.reset();

    inputScratch.setSize (juce::jmax (0, numIn - numOut), blockSize, false, false, true);
    audioPrepared.store (true, std::memory_order_release);
}

void Engine::audioDeviceIOCallbackWithContext (
    const float* const* inputChannelData,
    int numInputChannels,
    float* const* outputChannelData,
    int numOutputChannels,
    int numSamples,
    const juce::AudioIODeviceCallbackContext&)
{
    juce::ScopedNoDenormals noDenormals;
    // Primeiro bloco de cada thread de áudio: pede tempo real (sem alocar).
    realtime::noteAudioThread();
    struct LoadScope
    {
        AudioTimingMeter& meter;
        double startMs;
        ~LoadScope() { meter.endCallback (startMs); }
    } loadScope { timingMeter, timingMeter.tick() };

    if (numSamples <= 0 || numOutputChannels <= 0)
        return;

    const auto clearOutputs = [outputChannelData, numOutputChannels, numSamples]
    {
        for (int channel = 0; channel < numOutputChannels; ++channel)
            if (outputChannelData[channel] != nullptr)
                juce::FloatVectorOperations::clear (outputChannelData[channel], numSamples);
    };

    if (! audioPrepared.load (std::memory_order_acquire))
    {
        clearOutputs();
        return;
    }

    ScopedGraphLock lock (*this, GraphOp::callback);
    if (! audioPrepared.load (std::memory_order_acquire))
    {
        clearOutputs();
        return;
    }

    const int totalChannels = juce::jmax (numInputChannels, numOutputChannels);
    if (totalChannels > 32)
    {
        clearOutputs();
        return;
    }

    std::array<float*, 32> channelPointers {};
    for (int channel = 0; channel < totalChannels; ++channel)
    {
        float* destination = nullptr;

        if (channel < numOutputChannels)
        {
            destination = outputChannelData[channel];
        }
        else
        {
            const int extra = channel - numOutputChannels;
            if (extra < inputScratch.getNumChannels())
                destination = inputScratch.getWritePointer (extra);
        }

        if (destination == nullptr)
            continue;

        if (channel < numInputChannels && inputChannelData[channel] != nullptr)
            std::memcpy (destination, inputChannelData[channel],
                         sizeof (float) * (size_t) numSamples);
        else
            juce::FloatVectorOperations::clear (destination, numSamples);

        channelPointers[(size_t) channel] = destination;
    }

    juce::AudioBuffer<float> buffer (channelPointers.data(), totalChannels, numSamples);
    // Sem alocação: `clear()` mantém a capacidade reservada no início do dispositivo.
    auto& midi = callbackMidi;
    midi.clear();
    midiCollector.removeNextBlockOfMessages (midi, numSamples);

    for (const auto metadata : midi)
    {
        midiDelivered.fetch_add (1, std::memory_order_relaxed);
        if (metadata.getMessage().isNoteOn())
            midiNoteOnDelivered.fetch_add (1, std::memory_order_relaxed);
    }

    // D1: publica a posição deste bloco antes de processar o grafo. Arp,
    // metrônomo, sequenciador (D4) e os plugins leem a mesma posição.
    masterClock.beginBlock (numSamples);

    graph.processBlock (buffer, midi);
}

void Engine::audioDeviceStopped()
{
    timingMeter.stop();
    const juce::ScopedLock lock (audioGraphLock);
    audioPrepared.store (false, std::memory_order_release);
    graph.releaseResources();
    inputScratch.setSize (0, 0);
}

void Engine::handleIncomingMidiMessage (juce::MidiInput* source, const juce::MidiMessage& message)
{
    // Filtro de entrada por dispositivo: um modwheel com defeito (CC 1) some
    // aqui, antes de chegar aos instrumentos/plugins.
    if (isMidiInputBlocked (source, message))
        return;

    midiReceived.fetch_add (1, std::memory_order_relaxed);
    if (message.isNoteOn())
        midiNoteOnReceived.fetch_add (1, std::memory_order_relaxed);
    const int lockOp = graphLockOp.load (std::memory_order_relaxed);
    if (lockOp >= 0 && lockOp != (int) GraphOp::callback)
        midiWhileLocked.fetch_add (1, std::memory_order_relaxed);
    if (audioPrepared.load (std::memory_order_acquire))
        midiCollector.addMessageToQueue (message);
}

juce::String Engine::startAudio (const juce::var& options)
{
    const int numIn  = options.hasProperty ("inputs")  ? (int) options["inputs"]  : 0;
    const int numOut = options.hasProperty ("outputs") ? (int) options["outputs"] : 2;
    const bool useDefaultChannels = options.hasProperty ("useDefaultChannels")
                                    && (bool) options["useDefaultChannels"];
    const bool followDevice = options.hasProperty ("followDevice")
                              && (bool) options["followDevice"];

    juce::String requestedType;
    if (options.hasProperty ("type"))
        requestedType = options["type"].toString().trim();

    auto isTypeAvailable = [this] (const juce::String& typeName)
    {
        if (typeName.isEmpty())
            return true;

        for (auto* type : deviceManager.getAvailableDeviceTypes())
            if (type->getTypeName().equalsIgnoreCase (typeName))
                return true;

        return false;
    };

    bool requestedAvailable = isTypeAvailable (requestedType);
    if (! requestedAvailable && requestedType.containsIgnoreCase ("JACK"))
        return utf8 ("JACK não está disponível neste engine. Compile com PRESETER_ENABLE_JACK=ON e instale libjack.");

    const bool isJack = requestedType.containsIgnoreCase ("JACK");

    // Sem configuração salva no Windows, começa no modo que o Element usa.
    if (! isJack && requestedType.isEmpty())
    {
       #if JUCE_WINDOWS
        requestedType = "Windows Audio (Low Latency Mode)";
       #endif
    }

    requestedAvailable = isTypeAvailable (requestedType);
    if (! requestedAvailable && requestedType.isNotEmpty())
        return utf8 ("O backend de áudio solicitado não está disponível: ") + requestedType;

    // O modo padrão segue os canais ativos do driver, como o Element.
    juce::AudioDeviceManager::AudioDeviceSetup setup;
    if (options.hasProperty ("output")) setup.outputDeviceName = options["output"].toString();
    if (options.hasProperty ("input"))  setup.inputDeviceName  = options["input"].toString();

    // Em ASIO o mesmo nome identifica entrada e saída (ASIO4ALL v2).
    if (requestedType.containsIgnoreCase ("ASIO"))
    {
        if (setup.outputDeviceName.isEmpty())
            setup.outputDeviceName = setup.inputDeviceName;
        if (setup.inputDeviceName.isEmpty())
            setup.inputDeviceName = setup.outputDeviceName;
    }

    // O servidor JACK manda na taxa e no buffer; não sobrescrever.
    if (! isJack && ! followDevice && options.hasProperty ("sampleRate"))
        setup.sampleRate = (double) options["sampleRate"];
    if (! isJack && ! followDevice && options.hasProperty ("bufferSize"))
        setup.bufferSize = (int) options["bufferSize"];

    if (isJack || ! useDefaultChannels)
    {
        setup.useDefaultInputChannels  = false;
        setup.useDefaultOutputChannels = false;
        setup.inputChannels.clear();
        setup.outputChannels.clear();
        setup.inputChannels.setRange (0, numIn, true);
        setup.outputChannels.setRange (0, numOut, true);
    }
    else
    {
        setup.useDefaultInputChannels  = true;
        setup.useDefaultOutputChannels = true;
        setup.inputChannels.clear();
        setup.outputChannels.clear();
    }

    // Sem dispositivo explícito, usa o primeiro do backend escolhido.
    if (requestedAvailable && requestedType.isNotEmpty())
    {
        for (auto* type : deviceManager.getAvailableDeviceTypes())
        {
            if (! type->getTypeName().equalsIgnoreCase (requestedType))
                continue;

            type->scanForDevices();
            const auto outputs = type->getDeviceNames (false);
            if (setup.outputDeviceName.isEmpty() && ! outputs.isEmpty())
                setup.outputDeviceName = outputs[0];

            if (setup.inputDeviceName.isEmpty())
            {
                const auto inputs = type->getDeviceNames (true);
                if (! inputs.isEmpty())
                    setup.inputDeviceName = inputs[0];
            }

            if (requestedType.containsIgnoreCase ("ASIO"))
            {
                const auto name = setup.outputDeviceName.isNotEmpty() ? setup.outputDeviceName
                                                                      : setup.inputDeviceName;
                setup.outputDeviceName = name;
                setup.inputDeviceName = name;
            }
            break;
        }
    }

    auto* currentDevice = deviceManager.getCurrentAudioDevice();
    const auto currentSetup = deviceManager.getAudioDeviceSetup();
    const int currentInputs = currentDevice != nullptr
        ? currentDevice->getActiveInputChannels().countNumberOfSetBits()
        : 0;
    const int currentOutputs = currentDevice != nullptr
        ? currentDevice->getActiveOutputChannels().countNumberOfSetBits()
        : 0;
    const bool channelsMatch = useDefaultChannels
        ? currentSetup.useDefaultInputChannels && currentSetup.useDefaultOutputChannels
        : ! currentSetup.useDefaultInputChannels && ! currentSetup.useDefaultOutputChannels
          && currentInputs == numIn && currentOutputs == numOut;
    const bool typeMatches = currentDevice != nullptr
        && (requestedType.isEmpty()
            || currentDevice->getTypeName().equalsIgnoreCase (requestedType));
    const bool sameDevice = typeMatches
        && channelsMatch
        && (setup.outputDeviceName.isEmpty() || currentSetup.outputDeviceName == setup.outputDeviceName)
        && (setup.inputDeviceName.isEmpty() || currentSetup.inputDeviceName == setup.inputDeviceName);
    const bool sameRate = followDevice || setup.sampleRate <= 0.0
        || std::abs (currentSetup.sampleRate - setup.sampleRate) < 0.5;
    const bool sameBuffer = followDevice || setup.bufferSize <= 0
        || currentSetup.bufferSize == setup.bufferSize;

    // Mesma configuração e dispositivo aberto: não reabre.
    if (sameDevice && sameRate && sameBuffer)
    {
        rebuildConnections();
        return {};
    }

    // Troca de configuração no dispositivo aberto: setAudioDeviceSetup, como
    // o Element. Só fecha/reabre se o driver recusar.
    if (! isJack && currentDevice != nullptr && typeMatches)
    {
        const auto error = deviceManager.setAudioDeviceSetup (setup, true);
        if (error.isEmpty())
        {
            rebuildConnections();
            return {};
        }
    }

    // Abre do zero. Fecha o dispositivo, mas mantém os callbacks ligados.
    stopAudio();

    juce::String error;
    if (isJack)
    {
        error = deviceManager.initialise (numIn, numOut, nullptr, true);
        if (error.isNotEmpty())
            return utf8 ("JACK não abriu. Inicie o servidor JACK/PipeWire e confira as portas. ") + error;

        if (requestedAvailable && requestedType.isNotEmpty())
            deviceManager.setCurrentAudioDeviceType (requestedType, true);

        if (deviceManager.getCurrentAudioDevice() == nullptr)
            return utf8 ("JACK não abriu. Inicie o servidor JACK/PipeWire e confira as portas.");

        error = deviceManager.setAudioDeviceSetup (setup, true);
        if (error.isNotEmpty())
            return utf8 ("JACK não abriu. Inicie o servidor JACK/PipeWire e confira as portas. ") + error;
    }
    else
    {
        // Sem máscaras no XML, o JUCE usa os canais padrão do driver, como o Element.
        juce::XmlElement xml ("DEVICESETUP");
        if (requestedType.isNotEmpty())
            xml.setAttribute ("deviceType", requestedType);
        if (setup.outputDeviceName.isNotEmpty()
            && setup.outputDeviceName == setup.inputDeviceName)
            xml.setAttribute ("audioDeviceName", setup.outputDeviceName);
        else
        {
            if (setup.outputDeviceName.isNotEmpty())
                xml.setAttribute ("audioOutputDeviceName", setup.outputDeviceName);
            if (setup.inputDeviceName.isNotEmpty())
                xml.setAttribute ("audioInputDeviceName", setup.inputDeviceName);
        }
        if (setup.sampleRate > 0.0)
            xml.setAttribute ("audioDeviceRate", setup.sampleRate);
        if (setup.bufferSize > 0)
            xml.setAttribute ("audioDeviceBufferSize", setup.bufferSize);
        if (! useDefaultChannels)
        {
            xml.setAttribute ("audioDeviceInChans", setup.inputChannels.toString (2));
            xml.setAttribute ("audioDeviceOutChans", setup.outputChannels.toString (2));
        }

        // Não deixar o fallback interno do JUCE trocar para o primeiro backend (ASIO).
        error = deviceManager.initialise (128, 128, &xml, false, {}, nullptr);
        if (error.isEmpty() && deviceManager.getCurrentAudioDevice() == nullptr)
            error = utf8 ("Nenhum dispositivo de áudio pôde ser aberto.");

        if (error.isNotEmpty())
        {
            const auto requestedError = error;
            deviceManager.closeAudioDevice();

            juce::XmlElement defaultSetup ("DEVICESETUP");
            if (requestedType.isNotEmpty())
                defaultSetup.setAttribute ("deviceType", requestedType);

            error = deviceManager.initialise (128, 128, &defaultSetup, false, {}, nullptr);
            if (error.isEmpty() && deviceManager.getCurrentAudioDevice() == nullptr)
                error = utf8 ("Nenhum dispositivo de áudio pôde ser aberto.");

            if (error.isNotEmpty())
                return utf8 ("Falha ao abrir o backend de áudio solicitado (")
                    + requestedType + utf8 ("). Configuração salva: ") + requestedError
                    + utf8 ("; tentativa com padrões do mesmo backend: ") + error;
        }

        if (error.isNotEmpty())
            return error;
    }

    // O JUCE pode devolver "sem erro" mesmo sem nenhum dispositivo aberto.
    if (deviceManager.getCurrentAudioDevice() == nullptr)
        return isJack
            ? utf8 ("JACK não abriu. Inicie o servidor JACK/PipeWire e confira as portas.")
            : utf8 ("Nenhum dispositivo de áudio pôde ser aberto. Verifique a placa de som e o driver.");

    // O callback já foi ligado no construtor (como o DeviceManager::attach
    // do Element); startAudio não adiciona nem remove callbacks.

    if (! options.hasProperty ("midi") || (bool) options["midi"])
        for (const auto& device : juce::MidiInput::getAvailableDevices())
            deviceManager.setMidiInputDeviceEnabled (device.identifier, true);

    rebuildConnections();
    return {};
}

void Engine::stopAudio()
{
    // O callback permanece ligado (como no DeviceManager::attach do Element).
    // O JUCE chama audioDeviceStopped antes de fechar; esse callback libera o
    // grafo sem competir com o processamento de áudio.
    deviceManager.closeAudioDevice();
}

bool Engine::isAudioRunning() const
{
    return audioCallbackAttached && deviceManager.getCurrentAudioDevice() != nullptr;
}

void Engine::rebuildGraphNow()
{
    rebuildConnections();
}

void Engine::setSamplerHermiteInterpolation (bool enabled)
{
    samplerHermiteInterpolation.store (enabled);
    // Vale para os layers já carregados (o próximo patch pega na criação).
    for (auto& layer : layers)
        if (layer.sampler != nullptr)
            layer.sampler->setHermiteInterpolation (enabled);
}

juce::var Engine::processStats() const
{
    juce::int64 rssBytes = 0;
    double cpuSeconds = 0.0;
    int pid = 0;

   #if JUCE_WINDOWS
    pid = (int) GetCurrentProcessId();
    PROCESS_MEMORY_COUNTERS_EX counters {};
    if (GetProcessMemoryInfo (GetCurrentProcess(),
                              reinterpret_cast<PROCESS_MEMORY_COUNTERS*> (&counters),
                              sizeof (counters)))
        rssBytes = (juce::int64) counters.WorkingSetSize;

    FILETIME creation {}, exitTime {}, kernel {}, user {};
    if (GetProcessTimes (GetCurrentProcess(), &creation, &exitTime, &kernel, &user))
    {
        const auto toSeconds = [] (const FILETIME& time)
        {
            return ((double) time.dwHighDateTime * 4294967296.0 + (double) time.dwLowDateTime)
                 / 10000000.0;
        };
        cpuSeconds = toSeconds (kernel) + toSeconds (user);
    }
   #elif JUCE_LINUX
    pid = (int) getpid();
    if (auto* file = std::fopen ("/proc/self/statm", "r"))
    {
        long pages = 0, resident = 0;
        if (std::fscanf (file, "%ld %ld", &pages, &resident) == 2)
            rssBytes = (juce::int64) resident * 4096;
        std::fclose (file);
    }
    if (auto* file = std::fopen ("/proc/self/stat", "r"))
    {
        // Campos 14 e 15 (utime/stime) em ticks; o nome do processo pode ter
        // espaços, então pula até o ')' antes de contar.
        char buffer[1024] {};
        if (std::fgets (buffer, (int) sizeof (buffer), file) != nullptr)
        {
            if (auto* close = std::strrchr (buffer, ')'))
            {
                long utime = 0, stime = 0;
                if (std::sscanf (close + 2, "%*c %*d %*d %*d %*d %*d %*u %*u %*u %*u %*u %ld %ld",
                                 &utime, &stime) == 2)
                {
                    const long ticks = (long) juce::jmax (1, (int) sysconf (_SC_CLK_TCK));
                    cpuSeconds = (double) (utime + stime) / (double) ticks;
                }
            }
        }
        std::fclose (file);
    }
   #endif

    return Obj()
        .set ("pid", pid)
        .set ("rssBytes", rssBytes)
        .set ("cpuSeconds", cpuSeconds);
}

juce::var Engine::describeDiagnostics()
{
    juce::var audio;
    if (auto* device = deviceManager.getCurrentAudioDevice())
    {
        const auto rate = device->getCurrentSampleRate();
        const auto bufferSize = device->getCurrentBufferSizeSamples();
        const auto toMs = [rate] (int samples) { return rate > 0 ? samples * 1000.0 / rate : 0.0; };
        audio = Obj()
                    .set ("type", device->getTypeName())
                    .set ("device", device->getName())
                    .set ("sampleRate", rate)
                    .set ("bufferSize", bufferSize)
                    .set ("blockMs", toMs (bufferSize))
                    .set ("outputLatencyMs", toMs (device->getOutputLatencyInSamples()))
                    .set ("inputLatencyMs", toMs (device->getInputLatencyInSamples()))
                    // Média suavizada do JUCE (tempo do callback / duração do bloco).
                    .set ("load", deviceManager.getCpuUsage())
                    .set ("peakLoad", timingMeter.peakLoad.exchange (0.0, std::memory_order_relaxed))
                    .set ("xruns", timingMeter.xruns.load (std::memory_order_relaxed))
                    .set ("maxGapMs", timingMeter.maxGapMs.load (std::memory_order_relaxed))
                    .set ("realtime", realtime::stateName())
                    .set ("realtimePriority", realtime::priority())
                    .set ("limiterReductionDb", limiterNode != nullptr
                        ? (double) dynamic_cast<SafetyLimiterProcessor&> (*limiterNode->getProcessor()).takeMaxReductionDb()
                        : 0.0);
    }

    juce::Array<juce::var> layerList;
    int totalVoices = 0;
    for (const auto& layer : layers)
    {
        juce::String name, kind;
        int voices = 0, maxVoices = 0;
        if (layer.sampler != nullptr)
        {
            kind = "sampler";
            name = layer.sampler->getName();
            voices = layer.sampler->getActiveVoices();
            maxVoices = layer.sampler->getMaxVoices();
        }
        else if (layer.native != nullptr)
        {
            kind = "native";
            name = layer.native->getName();
            voices = layer.native->getActiveVoices();
        }
        else
        {
            kind = "plugin";
            if (layer.pluginNode != nullptr && layer.pluginNode->getProcessor() != nullptr)
                name = layer.pluginNode->getProcessor()->getName();
        }
        totalVoices += voices;

        const char* role = "active";
        switch (layer.role)
        {
            case Layer::Role::active:    role = "active"; break;
            case Layer::Role::staged:    role = "staged"; break;
            case Layer::Role::adopted:   role = "adopted"; break;
            case Layer::Role::lingering: role = "lingering"; break;
        }

        layerList.add (Obj()
                           .set ("id", layer.id)
                           .set ("pluginId", layer.pluginId)
                           .set ("name", name)
                           .set ("kind", kind)
                           .set ("role", juce::String (role))
                           .set ("pinned", layer.pinned)
                           .set ("voices", voices)
                           .set ("maxVoices", maxVoices));
    }

    const auto cache = sampler::InstrumentCache::get().stats();
    return Obj()
        .set ("running", isAudioRunning())
        .set ("audio", audio)
        .set ("process", processStats())
        .set ("layers", juce::var (layerList))
        .set ("totalVoices", totalVoices)
        .set ("samplerCache", Obj()
                                  .set ("files", cache.files)
                                  .set ("entries", cache.entries)
                                  .set ("maxFiles", cache.maxFiles)
                                  .set ("maxEntries", cache.maxEntries)
                                  .set ("hits", (juce::int64) cache.hits)
                                  .set ("misses", (juce::int64) cache.misses)
                                  .set ("evictions", (juce::int64) cache.evictions))
        .set ("midi", Obj()
                          .set ("received", (juce::int64) midiReceived.load (std::memory_order_relaxed))
                          .set ("delivered", (juce::int64) midiDelivered.load (std::memory_order_relaxed)));
}

juce::var Engine::describeDevices (bool rescan)
{
    // O Element varre os drivers uma vez no boot. Varrer ASIO/WASAPI/DirectSound
    // a cada consulta (e o app consulta em cada carga de plugin) mexe nos
    // endpoints da placa enquanto o ASIO4ALL está com ela aberta.
    const bool scan = rescan || ! deviceTypesScanned;
    deviceTypesScanned = true;

    juce::Array<juce::var> types;
    bool asioBackendAvailable = false;
    bool asioDriverAvailable = false;
    bool jackAvailable = false;

    #if defined (JUCE_JACK) && JUCE_JACK
    const bool jackBackendAvailable = true;
    #else
    const bool jackBackendAvailable = false;
    #endif

    for (auto* type : deviceManager.getAvailableDeviceTypes())
    {
        if (scan)
            type->scanForDevices();

        juce::Array<juce::var> outputs, inputs;
        for (const auto& name : type->getDeviceNames (false)) outputs.add (name);
        for (const auto& name : type->getDeviceNames (true))  inputs.add (name);
        if (type->getTypeName().containsIgnoreCase ("ASIO"))
        {
            asioBackendAvailable = true;
            asioDriverAvailable = ! outputs.isEmpty() || ! inputs.isEmpty();
        }
        if (type->getTypeName().containsIgnoreCase ("JACK"))
            jackAvailable = ! outputs.isEmpty() || ! inputs.isEmpty();

        types.add (Obj()
                       .set ("type", type->getTypeName())
                       .set ("outputs", juce::var (outputs))
                       .set ("inputs", juce::var (inputs)));
    }

    juce::var current;
    if (auto* device = deviceManager.getCurrentAudioDevice())
    {
        const auto rate = device->getCurrentSampleRate();
        juce::Array<juce::var> availableSampleRates;
        for (const auto sampleRate : device->getAvailableSampleRates())
            availableSampleRates.add (sampleRate);

        juce::Array<juce::var> availableBufferSizes;
        for (const auto bufferSize : device->getAvailableBufferSizes())
            availableBufferSizes.add (bufferSize);

        current = Obj()
                      .set ("type", device->getTypeName())
                      .set ("name", device->getName())
                      .set ("sampleRate", rate)
                      .set ("bufferSize", device->getCurrentBufferSizeSamples())
                      .set ("inputChannels", device->getActiveInputChannels().countNumberOfSetBits())
                      .set ("outputChannels", device->getActiveOutputChannels().countNumberOfSetBits())
                      .set ("outputLatencyMs", rate > 0 ? device->getOutputLatencyInSamples() * 1000.0 / rate : 0.0)
                      .set ("availableSampleRates", juce::var (availableSampleRates))
                      .set ("availableBufferSizes", juce::var (availableBufferSizes))
                      .set ("hasControlPanel", device->hasControlPanel())
                      .set ("xruns", timingMeter.xruns.load (std::memory_order_relaxed));
    }

    juce::Array<juce::var> midiInputs;
    for (const auto& device : juce::MidiInput::getAvailableDevices())
        midiInputs.add (Obj()
                            .set ("name", device.name)
                            .set ("identifier", device.identifier)
                            .set ("enabled", deviceManager.isMidiInputDeviceEnabled (device.identifier)));

    return Obj()
        .set ("running", isAudioRunning())
        .set ("current", current)
        .set ("audioTypes", juce::var (types))
        .set ("midiInputs", juce::var (midiInputs))
        .set ("asioSupported", asioBackendAvailable)
        .set ("asioDriverAvailable", asioDriverAvailable)
        .set ("asioUnavailableReason", asioBackendAvailable
            ? (asioDriverAvailable ? juce::String() : juce::String ("Backend ASIO compilado, mas nenhum driver ASIO foi encontrado."))
            : audioConfigurationError())
        .set ("jackSupported", jackBackendAvailable)
        .set ("jackAvailable", jackBackendAvailable && jackAvailable)
        .set ("jackUnavailableReason", ! jackBackendAvailable
            ? juce::String::fromUTF8 ("JACK não foi compilado neste engine. Instale libjack-jackd2-dev e recompile com PRESETER_ENABLE_JACK=ON.")
            : (jackAvailable
                ? juce::String()
                : juce::String ("JACK compilado, mas nenhum servidor JACK/PipeWire foi encontrado. Inicie o jackd ou o pipewire-jack.")));
}

juce::var Engine::describeAudioConfiguration (bool rescan)
{
    return describeDevices (rescan);
}

juce::String Engine::showAudioControlPanel()
{
    auto* device = deviceManager.getCurrentAudioDevice();
    if (device == nullptr)
        return utf8 ("Nenhum dispositivo de áudio está aberto.");
    if (! device->hasControlPanel())
        return utf8 ("Este driver não tem painel de controle.");

    // Mesmo fluxo do AudioDeviceSelectorComponent do JUCE (usado pelo Element):
    // se o painel indicar mudança, fecha e reabre o último dispositivo para
    // aplicar buffer/saídas escolhidos no driver.
    if (device->showControlPanel())
    {
        deviceManager.closeAudioDevice();
        deviceManager.restartLastAudioDevice();
        rebuildConnections();
    }
    return {};
}

juce::String Engine::audioConfigurationError()
{
    for (auto* type : deviceManager.getAvailableDeviceTypes())
        if (type->getTypeName().containsIgnoreCase ("ASIO"))
            return {};
    return utf8 ("ASIO indisponível neste engine. Recompile com PRESETER_ENABLE_ASIO=ON e informe o caminho do ASIO SDK da Steinberg.");
}

juce::var Engine::describeMixState() const
{
    juce::Array<juce::var> layerStates;
    for (const auto& layer : layers)
    {
        auto* strip = layer.stripNode != nullptr
            ? dynamic_cast<ChannelStripProcessor*> (layer.stripNode->getProcessor())
            : nullptr;
        if (strip == nullptr)
            continue;

        juce::Array<juce::var> sends;
        for (int aux = 0; aux < kAuxBuses; ++aux)
            sends.add ((double) layer.sendLevelDb[(size_t) aux]);

        layerStates.add (Obj()
            .set ("layerId", layer.id)
            .set ("volumeDb", strip->getVolumeDb())
            .set ("pan", strip->getPan())
            .set ("muted", strip->isMuted())
            .set ("solo", strip->isSolo())
            .set ("peakDb", strip->getPeakDb())
            .set ("output", layer.output)
            .set ("patchSendDb", (double) layer.patchSendDb)
            .set ("sends", juce::var (sends)));
    }

    juce::Array<juce::var> auxStates, outputStates;
    juce::Array<juce::var> patchSends;
    juce::var patchState;
    for (const auto& bus : buses)
    {
        auto* strip = bus.stripNode != nullptr
            ? dynamic_cast<ChannelStripProcessor*> (bus.stripNode->getProcessor())
            : nullptr;
        if (strip == nullptr)
            continue;

        auto state = Obj()
            .set ("bus", bus.id)
            .set ("volumeDb", strip->getVolumeDb())
            .set ("pan", strip->getPan())
            .set ("muted", strip->isMuted())
            .set ("peakDb", strip->getPeakDb());
        if (bus.kind == Bus::Kind::aux)
            auxStates.add (state.set ("output", bus.output));
        else if (bus.kind == Bus::Kind::output)
            outputStates.add (state);
        else if (bus.kind == Bus::Kind::patch)
        {
            for (int aux = 0; aux < kAuxBuses; ++aux)
                patchSends.add ((double) bus.sendLevelDb[(size_t) aux]);
            patchState = state.set ("sends", juce::var (patchSends));
        }
    }

    auto* master = masterNode != nullptr
        ? dynamic_cast<ChannelStripProcessor*> (masterNode->getProcessor())
        : nullptr;
    auto masterState = Obj()
        .set ("volumeDb", master != nullptr ? master->getVolumeDb() : 0.0f)
        .set ("muted", master != nullptr && master->isMuted())
        .set ("peakDb", master != nullptr ? master->getPeakDb() : -100.0f);

    return Obj()
        .set ("layers", juce::var (layerStates))
        .set ("aux", juce::var (auxStates))
        .set ("outputs", juce::var (outputStates))
        .set ("patch", patchState)
        .set ("master", masterState);
}

juce::String Engine::setLayerMix (const juce::String& layerId, const juce::var& options,
                                  juce::var& result)
{
    const int index = findLayer (layerId);
    if (index < 0)
        return utf8 ("Layer de instrumento não encontrado.");
    auto* strip = dynamic_cast<ChannelStripProcessor*> (
        layers[(size_t) index].stripNode->getProcessor());
    if (strip == nullptr)
        return utf8 ("O channel strip deste layer não está disponível.");

    auto volumeDb = strip->getVolumeDb();
    auto pan = strip->getPan();
    auto muted = strip->isMuted();
    auto solo = strip->isSolo();
    if (options.hasProperty ("volumeDb"))
    {
        const auto& value = options["volumeDb"];
        if (! (value.isInt() || value.isInt64() || value.isDouble())
            || ! std::isfinite ((double) value)
            || (double) value < -60.0 || (double) value > 24.0)
            return utf8 ("O volume deve ser um número entre -60 e +24 dB.");
        volumeDb = (float) (double) value;
    }
    if (options.hasProperty ("pan"))
    {
        const auto& value = options["pan"];
        if (! (value.isInt() || value.isInt64() || value.isDouble())
            || ! std::isfinite ((double) value)
            || (double) value < -1.0 || (double) value > 1.0)
            return utf8 ("O pan deve ser um número entre -1 (esquerda) e +1 (direita).");
        pan = (float) (double) value;
    }
    if (options.hasProperty ("muted"))
    {
        const auto& value = options["muted"];
        if (! value.isBool())
            return "O estado muted deve ser booleano.";
        muted = (bool) value;
    }
    if (options.hasProperty ("solo"))
    {
        const auto& value = options["solo"];
        if (! value.isBool())
            return "O estado solo deve ser booleano.";
        solo = (bool) value;
    }

    strip->setVolumeDb (volumeDb);
    strip->setPan (pan);
    strip->setMuted (muted);
    strip->setSolo (solo);
    updateSoloState();
    result = describeMixState();
    return {};
}

juce::String Engine::setAudioInput (const juce::var& options, juce::var& result)
{
    auto* input = audioInputNode != nullptr
        ? dynamic_cast<AudioInputProcessor*> (audioInputNode->getProcessor())
        : nullptr;
    if (input == nullptr)
        return utf8 ("O strip de entrada de áudio não está disponível.");

    const bool enabled = options.hasProperty ("enabled") ? (bool) options["enabled"] : false;
    const int channel = options.hasProperty ("inputChannel")
        ? juce::jlimit (0, 15, (int) options["inputChannel"])
        : 0;
    const bool mono = ! (options.hasProperty ("mode") && options["mode"].toString() == "stereo");
    const float volume = options.hasProperty ("volumeDb")
        ? juce::jlimit (-60.0f, 6.0f, (float) (double) options["volumeDb"])
        : 0.0f;
    const float panPosition = options.hasProperty ("pan")
        ? juce::jlimit (-1.0f, 1.0f, (float) (double) options["pan"])
        : 0.0f;
    const bool muted = options.hasProperty ("muted") && (bool) options["muted"];
    const bool protect = ! options.hasProperty ("feedbackProtection")
        || (bool) options["feedbackProtection"];
    const int output = options.hasProperty ("output")
        ? juce::jlimit (1, 4, (int) options["output"])
        : 1;
    const bool toPatch = options.hasProperty ("destination")
        && options["destination"].toString() == "patch";

    input->configure (enabled, channel, mono, volume, panPosition, muted, protect, output, toPatch);
    if (options.hasProperty ("resetFeedback") && (bool) options["resetFeedback"])
        input->resetFeedback();

    rebuildConnections();
    result = describeAudioInput();
    return {};
}

juce::var Engine::describeAudioInput() const
{
    auto* input = audioInputNode != nullptr
        ? dynamic_cast<AudioInputProcessor*> (audioInputNode->getProcessor())
        : nullptr;
    if (input == nullptr)
        return Obj().set ("enabled", false);

    return Obj()
        .set ("enabled", input->isEnabled())
        .set ("inputChannel", input->getInputChannel())
        .set ("mode", input->isMono() ? "mono" : "stereo")
        .set ("volumeDb", (double) input->getVolumeDb())
        .set ("pan", (double) input->getPan())
        .set ("muted", input->isMuted())
        .set ("feedbackProtection", input->isFeedbackProtection())
        .set ("output", input->getOutput())
        .set ("destination", input->isPatchDestination() ? "patch" : "output")
        .set ("peakDb", (double) juce::Decibels::gainToDecibels (input->getPeak(), -100.0f))
        .set ("pitchHz", (double) input->getPitchHz())
        .set ("feedback", input->hasFeedback());
}

juce::String Engine::setMasterMix (const juce::var& options, juce::var& result)
{
    auto* strip = masterNode != nullptr
        ? dynamic_cast<ChannelStripProcessor*> (masterNode->getProcessor())
        : nullptr;
    if (strip == nullptr)
        return utf8 ("O channel strip Master não está disponível.");

    auto volumeDb = strip->getVolumeDb();
    auto muted = strip->isMuted();
    if (options.hasProperty ("volumeDb"))
    {
        const auto& value = options["volumeDb"];
        if (! (value.isInt() || value.isInt64() || value.isDouble())
            || ! std::isfinite ((double) value)
            || (double) value < -60.0 || (double) value > 24.0)
            return utf8 ("O volume Master deve ser um número entre -60 e +24 dB.");
        volumeDb = (float) (double) value;
    }
    if (options.hasProperty ("muted"))
    {
        const auto& value = options["muted"];
        if (! value.isBool())
            return "O estado muted Master deve ser booleano.";
        muted = (bool) value;
    }

    strip->setVolumeDb (volumeDb);
    strip->setMuted (muted);
    result = describeMixState();
    return {};
}

juce::String Engine::setMidiInputEnabled (const juce::String& identifier, bool enabled)
{
    if (! isAudioRunning())
        return utf8 ("Inicie o áudio antes (comando audioStart).");

    for (const auto& device : juce::MidiInput::getAvailableDevices())
    {
        if (device.identifier == identifier || device.name == identifier)
        {
            deviceManager.setMidiInputDeviceEnabled (device.identifier, enabled);
            return {};
        }
    }

    return utf8 ("Dispositivo MIDI não encontrado: ") + identifier;
}

// ---- Plugins -------------------------------------------------------------------
juce::StringArray Engine::getFormatNames() const
{
    juce::StringArray names;
    for (int i = 0; i < formatManager.getNumFormats(); ++i)
        names.add (formatManager.getFormat (i)->getName());
    return names;
}

juce::var Engine::pluginToVar (const juce::PluginDescription& d) const
{
    return Obj()
        .set ("id", d.createIdentifierString())
        .set ("name", d.name)
        .set ("manufacturer", d.manufacturerName)
        .set ("version", d.version)
        .set ("category", d.category)
        .set ("format", d.pluginFormatName)
        .set ("path", d.fileOrIdentifier)
        .set ("isInstrument", d.isInstrument)
        .set ("inputs", d.numInputChannels)
        .set ("outputs", d.numOutputChannels);
}

juce::var Engine::listKnownPlugins() const
{
    juce::Array<juce::var> list;
    for (const auto& description : knownPlugins.getTypes())
        list.add (pluginToVar (description));
    return juce::var (list);
}

juce::StringArray Engine::getBlacklistedPlugins() const
{
    return knownPlugins.getBlacklistedFiles();
}

/** Uma pasta é um bundle LV2 (ou contém bundles) se tiver manifest.ttl. */
static bool looksLikeLv2Bundle (const juce::File& folder)
{
    if (! folder.isDirectory())
        return false;

    if (folder.getChildFile ("manifest.ttl").existsAsFile())
        return true;

    for (const auto& child : folder.findChildFiles (juce::File::findDirectories, false, "*"))
        if (child.getChildFile ("manifest.ttl").existsAsFile())
            return true;

    return false;
}

/** Acrescenta as pastas de bundle (ou as filhas delas) que existirem. */
static void collectLv2Bundles (const juce::File& folder, juce::StringArray& out)
{
    if (! folder.isDirectory())
        return;

    if (folder.getChildFile ("manifest.ttl").existsAsFile())
    {
        out.addIfNotAlreadyThere (folder.getFullPathName());
        return;
    }

    for (const auto& child : folder.findChildFiles (juce::File::findDirectories, false, "*"))
        if (child.getChildFile ("manifest.ttl").existsAsFile())
            out.addIfNotAlreadyThere (child.getFullPathName());
}

void Engine::rememberLv2Folders (const juce::StringArray& paths)
{
    // Descarta pastas que não existem mais (ex.: caminho do build dev depois
    // de instalar o app empacotado).
    for (int i = lv2BundleFolders.size(); --i >= 0;)
        if (! juce::File (lv2BundleFolders[i]).isDirectory())
            lv2BundleFolders.remove (i);

    juce::StringArray next (lv2BundleFolders);
    for (const auto& path : paths)
        collectLv2Bundles (juce::File (path), next);

    if (next.size() == lv2BundleFolders.size())
        return;

    lv2BundleFolders = next;
    lv2WorldWarm = false;
    lv2BundlesFile.replaceWithText (lv2BundleFolders.joinIntoString ("\n") + "\n");
}

void Engine::warmLv2World()
{
    if (lv2WorldWarm || lv2BundleFolders.isEmpty())
        return;

    juce::AudioPluginFormat* lv2 = nullptr;
    for (int i = 0; i < formatManager.getNumFormats(); ++i)
    {
        auto* format = formatManager.getFormat (i);
        if (format->getName().containsIgnoreCase ("LV2"))
        {
            lv2 = format;
            break;
        }
    }

    if (lv2 == nullptr)
        return;

    for (const auto& path : lv2BundleFolders)
    {
        if (! juce::File (path).isDirectory())
            continue;

        // O formato LV2 carrega o bundle no lilv ao listar os tipos da pasta;
        // não precisamos das descrições, só do efeito colateral.
        juce::OwnedArray<juce::PluginDescription> found;
        lv2->findAllTypesForFile (found, path);
    }

    lv2WorldWarm = true;
}

int Engine::warmLv2Bundles (const juce::StringArray& paths)
{
    rememberLv2Folders (paths);
    warmLv2World();
    return lv2BundleFolders.size();
}

bool Engine::beginNextScanFormat()
{
    while (scanState.nextFormatIndex < formatManager.getNumFormats())
    {
        auto* format = formatManager.getFormat (scanState.nextFormatIndex++);

        const bool isLv2 = format->getName().containsIgnoreCase ("LV2");
        auto paths = format->getDefaultLocationsToSearch();
        for (const auto& extra : scanState.extraPaths)
        {
            const juce::File folder (extra);

            // O scanner LV2 não deve tentar abrir pastas de VST2/VST3 como
            // bundles LV2; isso gerava erros de "manifest.ttl" no lilv.
            if (isLv2 && ! looksLikeLv2Bundle (folder))
                continue;

            paths.add (folder);
        }

        if (paths.getNumPaths() == 0)
            continue;

        scanState.scanner = std::make_unique<juce::PluginDirectoryScanner> (
            knownPlugins, *format, paths, true, deadMansFile, false);
        return true;
    }

    return false;
}

void Engine::scan (const juce::StringArray& extraPaths, bool rescan, Progress progress, Done done)
{
    if (scanState.active)
    {
        done ({}, utf8 ("Já existe uma varredura em andamento."));
        return;
    }

    if (rescan)
    {
        knownPlugins.clear();
        // KnownPluginList::clear() não mexe na blacklist: sem isto, um plugin
        // que falhou uma vez nunca mais é tentado, nem ao pedir para escanear
        // de novo (caso do Surge XT instrumento).
        knownPlugins.clearBlacklistedFiles();
        // O scan-deadman.txt é mantido de propósito: ele registra plugins que
        // derrubaram o processo. Apagar aqui faria o motor cair de novo no
        // mesmo plugin a cada rescan. Para retentar um caso específico existe
        // o comando `unblacklist`, que também limpa esse registro.
    }

    scanState = {};
    scanState.active     = true;
    scanState.extraPaths = extraPaths;
    scanState.progress   = std::move (progress);
    scanState.done       = std::move (done);

    // Guarda os bundles e carrega no mundo já: o scanner pula arquivos que já
    // estão no cache e o mundo precisa estar quente para carregar o insert.
    rememberLv2Folders (extraPaths);
    warmLv2World();

    if (beginNextScanFormat())
        startTimer (1);
    else
        finishScan();
}

void Engine::timerCallback()
{
    if (scanState.scanner == nullptr)
    {
        finishScan();
        return;
    }

    juce::String pluginName;
    const bool hasMore = scanState.scanner->scanNextFile (true, pluginName);

    if (pluginName.isNotEmpty() && scanState.progress)
        scanState.progress (pluginName);

    if (! hasMore)
    {
        scanState.failedFiles.addArray (scanState.scanner->getFailedFiles());
        scanState.scanner.reset();

        if (! beginNextScanFormat())
            finishScan();
    }
}

void Engine::finishScan()
{
    stopTimer();
    saveKnownPlugins();

    auto done   = std::move (scanState.done);
    auto failed = scanState.failedFiles;
    scanState = {};

    if (done)
        done (Obj()
                  .set ("count", knownPlugins.getNumTypes())
                  .set ("plugins", listKnownPlugins())
                  .set ("failed", toVarArray (failed))
                  .set ("blacklisted", toVarArray (knownPlugins.getBlacklistedFiles())),
              {});
}

void Engine::saveKnownPlugins()
{
    if (auto xml = knownPlugins.createXml())
        xml->writeTo (knownPluginsFile);
}

bool Engine::unblacklistPlugin (const juce::String& path)
{
    if (path.isEmpty())
        return false;

    const auto before = knownPlugins.getBlacklistedFiles().size();
    knownPlugins.removeFromBlacklist (path);
    const bool wasBlacklisted = knownPlugins.getBlacklistedFiles().size() != before;

    // O scan-deadman.txt guarda quem derrubou o processo. Sem limpar aqui, o
    // próximo scanner blacklistaria o plugin de novo antes de tentar carregá-lo.
    if (deadMansFile.existsAsFile())
    {
        juce::StringArray crashed;
        deadMansFile.readLines (crashed);
        const int index = crashed.indexOf (path);
        if (index >= 0)
        {
            crashed.remove (index);
            if (crashed.isEmpty())
                deadMansFile.deleteFile();
            else
                deadMansFile.replaceWithText (crashed.joinIntoString ("\n"), false, false, "\n");
        }
    }

    if (! wasBlacklisted)
        return false;

    saveKnownPlugins();
    return true;
}

bool Engine::findDescription (const juce::String& key, juce::PluginDescription& out)
{
    if (auto d = knownPlugins.getTypeForIdentifierString (key)) { out = *d; return true; }
    if (auto d = knownPlugins.getTypeForFile (key))             { out = *d; return true; }

    // Ainda não passou pelo scan: pergunta direto aos formatos.
    for (int i = 0; i < formatManager.getNumFormats(); ++i)
    {
        auto* format = formatManager.getFormat (i);
        if (! format->fileMightContainThisPluginType (key))
            continue;

        juce::OwnedArray<juce::PluginDescription> found;
        format->findAllTypesForFile (found, key);

        if (! found.isEmpty())
        {
            out = *found.getFirst();
            return true;
        }
    }

    return false;
}

int Engine::findLayer (const juce::String& layerId) const
{
    for (size_t i = 0; i < layers.size(); ++i)
        if (layers[i].id == layerId)
            return (int) i;
    return -1;
}

juce::String Engine::resolveLayerId (const juce::String& layerId) const
{
    if (layerId.isNotEmpty())
        return layerId;
    return layers.empty() ? juce::String() : layers.front().id;
}

juce::AudioPluginInstance* Engine::getPlugin (const juce::String& requestedLayerId,
                                              int insertSlot) const
{
    // Um `id` de barramento ("aux1".."output4") endereça os inserts do barramento.
    if (insertSlot >= 0 && requestedLayerId.isNotEmpty())
    {
        const int busIndex = findBus (requestedLayerId);
        if (busIndex >= 0)
        {
            if (insertSlot >= kMaxInserts)
                return nullptr;
            const auto& node = buses[(size_t) busIndex].insertNodes[(size_t) insertSlot];
            return node != nullptr
                ? dynamic_cast<juce::AudioPluginInstance*> (node->getProcessor())
                : nullptr;
        }
    }

    const auto layerId = resolveLayerId (requestedLayerId);
    const int index = findLayer (layerId);
    if (index < 0)
        return nullptr;

    const auto& layer = layers[(size_t) index];
    Graph::Node::Ptr node;
    if (insertSlot < 0)
    {
        node = layer.pluginNode;
    }
    else if (insertSlot < kMaxInserts)
    {
        node = layer.insertNodes[(size_t) insertSlot];
    }

    if (node == nullptr)
        return nullptr;
    return dynamic_cast<juce::AudioPluginInstance*> (node->getProcessor());
}

juce::AudioProcessor* Engine::getProcessor (const juce::String& requestedLayerId,
                                            int insertSlot) const
{
    if (insertSlot >= 0 && requestedLayerId.isNotEmpty())
    {
        if (const int busIndex = findBus (requestedLayerId); busIndex >= 0)
        {
            if (insertSlot >= kMaxInserts)
                return nullptr;
            const auto& node = buses[(size_t) busIndex].insertNodes[(size_t) insertSlot];
            return node != nullptr ? node->getProcessor() : nullptr;
        }
    }

    const auto layerId = resolveLayerId (requestedLayerId);
    const int index = findLayer (layerId);
    if (index < 0)
        return nullptr;

    const auto& layer = layers[(size_t) index];
    Graph::Node::Ptr node;
    if (insertSlot < 0)
    {
        // Instrumentos delegados (MDA) expõem os parâmetros do AudioProcessor
        // original; o engine usa essa instância para params/estado.
        if (layer.native != nullptr)
            if (auto* delegated = layer.native->getParameterProcessor())
                return delegated;
        node = layer.pluginNode;
    }
    else if (insertSlot < kMaxInserts)
    {
        node = layer.insertNodes[(size_t) insertSlot];
    }

    return node != nullptr ? node->getProcessor() : nullptr;
}

int Engine::getActiveVoices (const juce::String& requestedLayerId) const
{
    const auto layerId = resolveLayerId (requestedLayerId);
    const int index = findLayer (layerId);
    if (index < 0)
        return 0;

    const auto& layer = layers[(size_t) index];
    return layer.native != nullptr ? layer.native->getActiveVoices() : 0;
}

int Engine::findBus (const juce::String& busId) const
{
    // Compatibilidade: versões antigas da interface chamavam o Master do Patch
    // de "master"; o barramento existe como "patch".
    const auto wanted = busId == "master" ? juce::String ("patch") : busId;
    for (size_t i = 0; i < buses.size(); ++i)
        if (buses[i].id == wanted)
            return (int) i;
    return -1;
}juce::String Engine::outputBusId (int output) const
{
    return "output" + juce::String (juce::jlimit (1, kOutputBuses, output));
}

Engine::Graph::Node::Ptr* Engine::insertSlotNode (const juce::String& ownerId, int slot)
{
    if (slot < 0 || slot >= kMaxInserts)
        return nullptr;

    if (ownerId.isNotEmpty())
        if (const int busIndex = findBus (ownerId); busIndex >= 0)
            return &buses[(size_t) busIndex].insertNodes[(size_t) slot];

    const int layerIndex = findLayer (resolveLayerId (ownerId));
    if (layerIndex < 0)
        return nullptr;
    return &layers[(size_t) layerIndex].insertNodes[(size_t) slot];
}

bool* Engine::insertSlotBypass (const juce::String& ownerId, int slot)
{
    if (slot < 0 || slot >= kMaxInserts)
        return nullptr;

    if (ownerId.isNotEmpty())
        if (const int busIndex = findBus (ownerId); busIndex >= 0)
            return &buses[(size_t) busIndex].insertBypass[(size_t) slot];

    const int layerIndex = findLayer (resolveLayerId (ownerId));
    if (layerIndex < 0)
        return nullptr;
    return &layers[(size_t) layerIndex].insertBypass[(size_t) slot];
}

void Engine::loadPlugin (const juce::String& idOrPath, const juce::String& requestedLayerId,
                         int minNote, int maxNote, Done done, bool staged, bool pinned, bool allowAdopt)
{
    juce::PluginDescription description;
    if (! findDescription (idOrPath, description))
    {
        done ({}, utf8 ("Plugin não encontrado: ") + idOrPath);
        return;
    }
    warmLv2World();
    if (minNote < 0 || maxNote > 127 || minNote > maxNote)
    {
        done ({}, utf8 ("A região do layer deve estar entre as notas 0 e 127, com início menor ou igual ao fim."));
        return;
    }

    const auto layerId = requestedLayerId.isNotEmpty() ? requestedLayerId : juce::Uuid().toString();
    if (findLayer (layerId) >= 0 || loadingLayerIds.contains (layerId))
    {
        done ({}, utf8 ("Já existe um instrumento com este identificador de layer."));
        return;
    }

    const auto pluginId = description.createIdentifierString();

    // Reaproveita a instância do mesmo plugin do patch atual (ou de um que ainda toca).
    // Strips do concert/set (pinned) não são reaproveitados: continuam carregados.
    // O aquecimento (`allowAdopt = false`) nunca toma a instância de um patch que está tocando.
    if (staged && allowAdopt)
    {
        for (int i = 0; i < (int) layers.size(); ++i)
        {
            auto& candidate = layers[(size_t) i];
            if (candidate.pluginId != pluginId || candidate.pinned)
                continue;
            if (candidate.role != Layer::Role::active && candidate.role != Layer::Role::lingering)
                continue;

            Layer layer;
            layer.id = layerId;
            layer.pluginId = pluginId;
            layer.minNote = minNote;
            layer.maxNote = maxNote;
            layer.role = Layer::Role::adopted;
            layer.pluginNode = candidate.pluginNode;   // a instância continua viva e soando
            layer.midiFilterNode = addGraphNode (std::make_unique<NoteRangeFilter>());
            layer.midiFxNode = addGraphNode (std::make_unique<ArpeggiatorProcessor>());
            layer.stripNode = addGraphNode (std::make_unique<ChannelStripProcessor> (&soloLayerCount));

            if (layer.midiFilterNode == nullptr || layer.midiFxNode == nullptr || layer.stripNode == nullptr)
            {
                if (layer.midiFilterNode != nullptr) removeGraphNode (layer.midiFilterNode->nodeID);
                if (layer.midiFxNode != nullptr) removeGraphNode (layer.midiFxNode->nodeID);
                if (layer.stripNode != nullptr) removeGraphNode (layer.stripNode->nodeID);
                done ({}, utf8 ("Não foi possível adicionar o instrumento ao grafo de áudio."));
                return;
            }
            if (auto* filter = dynamic_cast<NoteRangeFilter*> (layer.midiFilterNode->getProcessor()))
            {
                filter->setRange (minNote, maxNote);
                filter->setTranspose (transposeSemitones.load());
            }

            // Some com o layer antigo, mas preserva o nó do plugin (agora é do novo layer).
            // Os inserts do patch anterior não seguem junto: o patch novo recarrega os seus.
            destroyEditorWindowsFor (candidate.id);
            for (auto& insertNode : candidate.insertNodes)
                if (insertNode != nullptr)
                {
                    removeGraphNode (insertNode->nodeID);
                    insertNode = nullptr;
                }
            for (auto& sendNode : candidate.sendNodes)
                if (sendNode != nullptr)
                {
                    removeGraphNode (sendNode->nodeID);
                    sendNode = nullptr;
                }
            candidate.pluginNode = nullptr;
            if (candidate.midiFilterNode != nullptr) removeGraphNode (candidate.midiFilterNode->nodeID);
            if (candidate.midiFxNode != nullptr) removeGraphNode (candidate.midiFxNode->nodeID);
            if (candidate.stripNode != nullptr) removeGraphNode (candidate.stripNode->nodeID);
            layers.erase (layers.begin() + i);

            layers.push_back (std::move (layer));
            updateSoloState();
            if (! staged)
                rebuildConnections();
            done (describeLoadedPlugin (layerId), {});
            return;
        }
    }

    loadingLayerIds.add (layerId);

    double sampleRate = 44100.0;
    int blockSize = 512;
    {
        const juce::ScopedLock lock (audioGraphLock);
        const auto graphSampleRate = graph.getSampleRate();
        const auto graphBlockSize = graph.getBlockSize();
        if (graphSampleRate > 0)
            sampleRate = graphSampleRate;
        if (graphBlockSize > 0)
            blockSize = graphBlockSize;
    }
    std::weak_ptr<bool> alive = aliveFlag;

    formatManager.createPluginInstanceAsync (
        description, sampleRate, blockSize,
        [this, alive, done, layerId, pluginId, minNote, maxNote, staged, pinned] (
            std::unique_ptr<juce::AudioPluginInstance> instance, const juce::String& error)
        {
            const auto stillAlive = alive.lock();
            if (stillAlive == nullptr || ! *stillAlive)
                return;

            if (instance != nullptr)
                keepLoadedModulesResident();

            loadingLayerIds.removeString (layerId);
            if (instance == nullptr)
            {
                done ({}, error.isNotEmpty() ? error : juce::String (utf8 ("Falha ao criar a instância do plugin.")));
                return;
            }

            Layer layer;
            layer.id = layerId;
            layer.pluginId = pluginId;
            layer.minNote = minNote;
            layer.maxNote = maxNote;
            layer.role = staged ? Layer::Role::staged : Layer::Role::active;
            layer.pinned = pinned;
            instance->setPlayHead (&playHead);
            layer.midiFilterNode = addGraphNode (std::make_unique<NoteRangeFilter>());
            layer.midiFxNode = addGraphNode (std::make_unique<ArpeggiatorProcessor>());
            layer.pluginNode = addGraphNode (std::move (instance));
            layer.stripNode = addGraphNode (
                std::make_unique<ChannelStripProcessor> (&soloLayerCount));
            if (layer.midiFilterNode == nullptr || layer.midiFxNode == nullptr
                || layer.pluginNode == nullptr || layer.stripNode == nullptr)
            {
                if (layer.midiFilterNode != nullptr) removeGraphNode (layer.midiFilterNode->nodeID);
                if (layer.midiFxNode != nullptr) removeGraphNode (layer.midiFxNode->nodeID);
                if (layer.pluginNode != nullptr) removeGraphNode (layer.pluginNode->nodeID);
                if (layer.stripNode != nullptr) removeGraphNode (layer.stripNode->nodeID);
                done ({}, utf8 ("Não foi possível adicionar o instrumento ao grafo de áudio."));
                return;
            }
            if (auto* arp = dynamic_cast<ArpeggiatorProcessor*> (layer.midiFxNode->getProcessor()))
                arp->setTempo (playHead.getTempo());
            if (auto* filter = dynamic_cast<NoteRangeFilter*> (layer.midiFilterNode->getProcessor()))
            {
                filter->setRange (minNote, maxNote);
                filter->setTranspose (transposeSemitones.load());
            }

            layers.push_back (std::move (layer));
            updateSoloState();
            if (! staged)
                rebuildConnections();
            done (describeLoadedPlugin (layerId), {});
        });
}

void Engine::stagePlugin (const juce::String& idOrPath, const juce::String& layerId,
                          int minNote, int maxNote, Done done, bool allowAdopt)
{
    loadPlugin (idOrPath, layerId, minNote, maxNote, std::move (done), true, false, allowAdopt);
}

void Engine::loadSampler (const juce::String& filePath, const juce::String& requestedLayerId,                          int bank, int program, int minNote, int maxNote,
                          const juce::var& options, Done done, bool staged)
{
    if (minNote < 0 || maxNote > 127 || minNote > maxNote)
    {
        done ({}, utf8 ("A região do layer deve estar entre as notas 0 e 127, com início menor ou igual ao fim."));
        return;
    }

    const auto layerId = requestedLayerId.isNotEmpty() ? requestedLayerId : juce::Uuid().toString();
    if (findLayer (layerId) >= 0 || loadingLayerIds.contains (layerId))
    {
        done ({}, utf8 ("Já existe um instrumento com este identificador de layer."));
        return;
    }

    const juce::File file (filePath);
    auto processor = std::make_unique<SamplerProcessor>();
    juce::String error;
    // Sampler vazio: o layer e criado sem sample; o arquivo pode ser carregado
    // depois por samplerReload (a interface cria o layer "+ Sampler" assim).
    if (filePath.isNotEmpty() && ! processor->loadFile (file, bank, program, error))
    {
        done ({}, error.isNotEmpty() ? error : juce::String (utf8 ("Não foi possível carregar o sample.")));
        return;
    }

    auto* sampler = processor.get();

    Layer layer;
    layer.id = layerId;
    layer.pluginId = "preseter.sampler";
    layer.minNote = minNote;
    layer.maxNote = maxNote;
    layer.role = staged ? Layer::Role::staged : Layer::Role::active;
    layer.midiFilterNode = addGraphNode (std::make_unique<NoteRangeFilter>());
    layer.midiFxNode = addGraphNode (std::make_unique<ArpeggiatorProcessor>());
    layer.pluginNode = addGraphNode (std::move (processor));
    layer.stripNode = addGraphNode (std::make_unique<ChannelStripProcessor> (&soloLayerCount));
    layer.sampler = sampler;

    if (layer.midiFilterNode == nullptr || layer.midiFxNode == nullptr
        || layer.pluginNode == nullptr || layer.stripNode == nullptr)
    {
        if (layer.midiFilterNode != nullptr) removeGraphNode (layer.midiFilterNode->nodeID);
        if (layer.midiFxNode != nullptr) removeGraphNode (layer.midiFxNode->nodeID);
        if (layer.pluginNode != nullptr) removeGraphNode (layer.pluginNode->nodeID);
        if (layer.stripNode != nullptr) removeGraphNode (layer.stripNode->nodeID);
        done ({}, utf8 ("Não foi possível adicionar o instrumento ao grafo de áudio."));
        return;
    }

    if (auto* arp = dynamic_cast<ArpeggiatorProcessor*> (layer.midiFxNode->getProcessor()))
        arp->setTempo (playHead.getTempo());
    if (auto* filter = dynamic_cast<NoteRangeFilter*> (layer.midiFilterNode->getProcessor()))
    {
        filter->setRange (minNote, maxNote);
        filter->setTranspose (transposeSemitones.load());
    }

    if (options.isObject())
    {
        const auto text = juce::JSON::toString (options);
        if (text.length() > 2)
            sampler->setStateInformation (text.toRawUTF8(), text.getNumBytesAsUTF8());
    }

    // P10: opção global (preferência); linear por padrão.
    sampler->setHermiteInterpolation (samplerHermiteInterpolation.load());

    layers.push_back (std::move (layer));
    updateSoloState();
    if (! staged)
        rebuildConnections();
    done (describeLoadedPlugin (layerId), {});
}

void Engine::loadNative (const juce::String& nativeId, const juce::String& requestedLayerId,
                         int minNote, int maxNote, const juce::var& options,
                         Done done, bool staged)
{
    if (minNote < 0 || maxNote > 127 || minNote > maxNote)
    {
        done ({}, utf8 ("A região do layer deve estar entre as notas 0 e 127, com início menor ou igual ao fim."));
        return;
    }

    auto processor = native::createNativeProcessor (nativeId);
    if (processor == nullptr)
    {
        done ({}, utf8 ("Instrumento nativo desconhecido: ") + nativeId);
        return;
    }

    const auto layerId = requestedLayerId.isNotEmpty() ? requestedLayerId : juce::Uuid().toString();
    if (findLayer (layerId) >= 0 || loadingLayerIds.contains (layerId))
    {
        done ({}, utf8 ("Já existe um instrumento com este identificador de layer."));
        return;
    }

    if (options.isObject())
    {
        if (nativeId == "preseter.synth2")
            processor->loadSynth2FactoryPrograms (options.getProperty ("factoryPatches", "").toString());

        if (nativeId == "preseter.zyn")
            processor->setZynBankDirs (options.getProperty ("zynBankDir", "").toString(),
                                       options.getProperty ("zynUserDir", "").toString());

        if (nativeId == "preseter.piano")
        {
            const auto pianoPath = options.getProperty ("samplePath", "").toString();
            if (pianoPath.isNotEmpty())
            {
                juce::String pianoError;
                processor->loadPianoLibrary (juce::File (pianoPath), pianoError);
            }
            // Modelos do painel de palco (caminhos resolvidos pelo main).
            if (auto* list = options.getProperty ("pianoLibraries", juce::var()).getArray())
            {
                juce::StringArray paths;
                for (const auto& item : *list)
                    paths.add (item.toString());
                processor->setPianoLibraryPaths (paths);
            }
        }

        if (nativeId == "preseter.sgm")
        {
            auto sgmPath = options.getProperty ("samplePath", "").toString();
            if (sgmPath.isEmpty())
                sgmPath = options.getProperty ("sgmPath", "").toString();
            if (sgmPath.isNotEmpty())
            {
                juce::String sgmError;
                processor->loadSgmFile (juce::File (sgmPath), sgmError);
            }
        }

        const int program = (int) options.getProperty ("programIndex", 0);
        processor->setCurrentProgram (program);
    }

    // D3: Preseter Drums — o main resolve o caminho do kit e o motor o carrega
    // aqui, antes de o processador entrar no grafo. Sem kit, fica silencioso.
    if (nativeId == "preseter.drums" && options.isObject())
    {
        const auto kitPath = options["samplePath"].toString();
        if (kitPath.isNotEmpty())
        {
            const int kitBank = (int) options.getProperty ("kitBank", 128);
            const int kitProgram = (int) options.getProperty ("kitProgram", 0);
            juce::String kitError;
            processor->loadDrumKit (juce::File (kitPath), kitBank, kitProgram, kitError);
        }
    }

    auto* nativeProcessor = processor.get();
    processor->setPlayHead (&playHead);
    processor->setMasterClock (&masterClock);

    Layer layer;
    layer.id = layerId;
    layer.pluginId = nativeId;
    layer.minNote = minNote;
    layer.maxNote = maxNote;
    layer.role = staged ? Layer::Role::staged : Layer::Role::active;
    layer.midiFilterNode = addGraphNode (std::make_unique<NoteRangeFilter>());
    layer.midiFxNode = addGraphNode (std::make_unique<ArpeggiatorProcessor>());
    layer.pluginNode = addGraphNode (std::move (processor));
    layer.stripNode = addGraphNode (std::make_unique<ChannelStripProcessor> (&soloLayerCount));
    layer.native = nativeProcessor;

    if (layer.midiFilterNode == nullptr || layer.midiFxNode == nullptr
        || layer.pluginNode == nullptr || layer.stripNode == nullptr)
    {
        if (layer.midiFilterNode != nullptr) removeGraphNode (layer.midiFilterNode->nodeID);
        if (layer.midiFxNode != nullptr) removeGraphNode (layer.midiFxNode->nodeID);
        if (layer.pluginNode != nullptr) removeGraphNode (layer.pluginNode->nodeID);
        if (layer.stripNode != nullptr) removeGraphNode (layer.stripNode->nodeID);
        done ({}, utf8 ("Não foi possível adicionar o instrumento ao grafo de áudio."));
        return;
    }

    if (auto* arp = dynamic_cast<ArpeggiatorProcessor*> (layer.midiFxNode->getProcessor()))
        arp->setTempo (playHead.getTempo());
    if (auto* filter = dynamic_cast<NoteRangeFilter*> (layer.midiFilterNode->getProcessor()))
    {
        filter->setRange (minNote, maxNote);
        filter->setTranspose (transposeSemitones.load());
    }

    layers.push_back (std::move (layer));
    updateSoloState();
    if (! staged)
        rebuildConnections();
    done (describeLoadedPlugin (layerId), {});
}

juce::String Engine::reloadSampler (const juce::String& layerId, const juce::String& filePath,
                                    int bank, int program, const juce::var& options,
                                    juce::var& result){
    const int index = findLayer (resolveLayerId (layerId));
    if (index < 0 || layers[(size_t) index].sampler == nullptr)
        return utf8 ("Nenhum sampler carregado neste layer.");

    auto* sampler = layers[(size_t) index].sampler;
    juce::String error;
    if (! sampler->loadFile (juce::File (filePath), bank, program, error))
        return error.isNotEmpty() ? error : juce::String (utf8 ("Nao foi possivel carregar o sample."));

    if (options.isObject())
    {
        const auto text = juce::JSON::toString (options);
        if (text.length() > 2)
            sampler->setStateInformation (text.toRawUTF8(), text.getNumBytesAsUTF8());
    }

    sampler->setHermiteInterpolation (samplerHermiteInterpolation.load());

    result = describeLoadedPlugin (layerId);
    return {};
}

juce::String Engine::reloadDexedBank (const juce::String& layerId, juce::var& result)
{
    const int index = findLayer (resolveLayerId (layerId));
    if (index < 0 || layers[(size_t) index].native == nullptr)
        return utf8 ("Nenhum instrumento nativo carregado neste layer.");

    auto* native = layers[(size_t) index].native;
    if (! native->reloadDexedBank())
        return utf8 ("Este instrumento não é um Preseter Dexed.");

    result = describeLoadedPlugin (layerId);
    return {};
}

juce::String Engine::reloadZynBank (const juce::String& layerId, juce::var& result)
{
    const int index = findLayer (resolveLayerId (layerId));
    if (index < 0 || layers[(size_t) index].native == nullptr)
        return utf8 ("Nenhum instrumento nativo carregado neste layer.");

    auto* native = layers[(size_t) index].native;
    if (! native->reloadZynBank())
        return utf8 ("Este instrumento não é um Preseter Zyn.");

    result = describeLoadedPlugin (layerId);
    return {};
}

juce::String Engine::configurePiano (const juce::String& layerId, const juce::var& message, juce::var& result)
{
    const int index = findLayer (resolveLayerId (layerId));
    if (index < 0 || layers[(size_t) index].native == nullptr
        || layers[(size_t) index].native->getStableId() != "preseter.piano")
        return utf8 ("Este layer não é um Preseter Piano.");

    auto* native = layers[(size_t) index].native;
    if (auto* list = message.getProperty ("libraries", juce::var()).getArray())
    {
        juce::StringArray paths;
        for (const auto& item : *list)
            paths.add (item.toString());
        native->setPianoLibraryPaths (paths);
    }
    const int wait = (int) message.getProperty ("waitMs", 0);
    if (wait > 0)
        native->waitPianoLoad (juce::jmin (wait, 120000));

    result = describeLoadedPlugin (layerId);
    return {};
}

juce::var Engine::describeZynPrograms (const juce::String& layerId) const
{
    const int index = findLayer (resolveLayerId (layerId));
    if (index < 0)
        return {};

    const auto& layer = layers[(size_t) index];
    if (layer.native == nullptr || layer.native->getStableId() != "preseter.zyn")
        return {};

    return layer.native->describeZynPrograms();
}

juce::var Engine::describeZynDiagnostics (const juce::String& layerId) const
{
    const int index = findLayer (resolveLayerId (layerId));
    if (index < 0)
        return {};

    const auto& layer = layers[(size_t) index];
    if (layer.native == nullptr || layer.native->getStableId() != "preseter.zyn")
        return {};

    return layer.native->describeZynDiagnostics();
}

bool Engine::loadZynPresetForDiagnostics (const juce::String& layerId, const juce::String& path,
                                          juce::var& result)
{
    const int index = findLayer (resolveLayerId (layerId));
    if (index < 0)
        return false;

    auto& layer = layers[(size_t) index];
    if (layer.native == nullptr || layer.native->getStableId() != "preseter.zyn")
        return false;

    return layer.native->loadZynPresetForDiagnostics (path, result);
}

void Engine::resetZynDiagnostics (const juce::String& layerId)
{
    const int index = findLayer (resolveLayerId (layerId));
    if (index < 0)
        return;

    auto& layer = layers[(size_t) index];
    if (layer.native != nullptr && layer.native->getStableId() == "preseter.zyn")
        layer.native->resetZynDiagnostics();
}

juce::var Engine::commitPatchSwap (bool silencePrevious, const juce::StringArray& promote, bool exclusive)
{
    ScopedOpTimer timer (*this, GraphOp::commit);
    // `exclusive` com lista vazia = "não promove ninguém" (patch sem layers).
    const bool promoteAll = ! exclusive && promote.isEmpty();
    for (auto& layer : layers)
    {
        // Strips do concert/set não pertencem a nenhum patch: seguem como estão.
        if (layer.pinned)
            continue;

        const bool wanted = promoteAll || promote.contains (layer.id);

        if (layer.role == Layer::Role::staged || layer.role == Layer::Role::adopted)
        {
            // Patch aquecido que não é o pedido continua `staged` (mudo, sem CPU).
            if (! wanted)
                continue;
            layer.role = Layer::Role::active;
            // T3: o patch novo entra com um fade curto no strip; sem ele, a
            // descontinuidade na troca de conexões vira estalo.
            if (auto* strip = layer.stripNode != nullptr
                    ? dynamic_cast<ChannelStripProcessor*> (layer.stripNode->getProcessor())
                    : nullptr)
                strip->startFadeIn();
        }
        else if (layer.role == Layer::Role::active && ! wanted)
        {
            layer.role = Layer::Role::lingering;
        }
        else if (layer.role == Layer::Role::lingering && wanted)
        {
            // Voltou para um patch cuja cauda ainda soava (troca rápida 1→2→1):
            // o layer continua montado, então volta a ser o ativo. Antes ficava
            // `lingering` e o patch escolhido não tocava.
            layer.role = Layer::Role::active;
        }
    }

    // "Silence Previous Patch": corta o patch anterior na hora, sem esperar as caudas.
    // A reconstrução fica para o fim: antes, cada unload reconstruía o grafo
    // inteiro (uma janela de trava por layer descarregado).
    if (silencePrevious)
    {
        juce::StringArray toUnload;
        for (auto& layer : layers)
        {
            if (layer.role != Layer::Role::lingering)
                continue;
            // Patch aquecido não é descarregado: fica mudo (`staged`) para a
            // volta. Antes o silêncio o descarregava e, ao voltar, o patch
            // aquecido não tinha mais layers e ficava mudo.
            if (layer.keepMounted)
            {
                layer.role = Layer::Role::staged;
                layer.silentChecks = 0;
                continue;
            }
            toUnload.add (layer.id);
        }
        for (const auto& id : toUnload)
            unloadPlugin (id, false);
    }

    rebuildConnections();
    updateSoloState();
    updateTailTimer();

    juce::Array<juce::var> active, lingering, staged;
    for (const auto& layer : layers)
    {
        if (layer.role == Layer::Role::active)
            active.add (layer.id);
        else if (layer.role == Layer::Role::lingering)
            lingering.add (layer.id);
        else if (layer.role == Layer::Role::staged || layer.role == Layer::Role::adopted)
            staged.add (layer.id);
    }

    return Obj()
        .set ("active", juce::var (active))
        .set ("lingering", juce::var (lingering))
        .set ("staged", juce::var (staged));
}

bool Engine::setLayerKeepMounted (const juce::String& requestedLayerId, bool keepMounted)
{
    const int index = findLayer (resolveLayerId (requestedLayerId));
    if (index < 0)
        return false;
    layers[(size_t) index].keepMounted = keepMounted;
    return true;
}

bool Engine::unloadPlugin (const juce::String& requestedLayerId, bool rebuildNow)
{
    ScopedOpTimer timer (*this, GraphOp::unload);
    if (requestedLayerId.isEmpty())
    {
        const bool hadLayers = ! layers.empty();
        while (! layers.empty())
            unloadPlugin (layers.back().id, false);
        if (hadLayers && rebuildNow)
            rebuildConnections();
        return hadLayers;
    }

    const int index = findLayer (requestedLayerId);
    if (index < 0)
        return false;
    const auto layer = layers[(size_t) index];
    // A janela sai antes do plugin: o editor guarda ponteiros para a instância.
    if (hasEditorWindowFor (layer.id))
    {
        std::vector<Graph::Node::Ptr> nodes (layer.insertNodes.begin(), layer.insertNodes.end());
        nodes.push_back (layer.pluginNode);
        quiesceBeforeEditorTeardown (nodes);
    }
    destroyEditorWindowsFor (layer.id);
    for (const auto& insertNode : layer.insertNodes)
        if (insertNode != nullptr)
            removeGraphNode (insertNode->nodeID);
    for (const auto& sendNode : layer.sendNodes)
        if (sendNode != nullptr)
            removeGraphNode (sendNode->nodeID);
    if (layer.pluginNode != nullptr) removeGraphNode (layer.pluginNode->nodeID);
    if (layer.midiFilterNode != nullptr) removeGraphNode (layer.midiFilterNode->nodeID);
    if (layer.midiFxNode != nullptr) removeGraphNode (layer.midiFxNode->nodeID);
    if (layer.stripNode != nullptr) removeGraphNode (layer.stripNode->nodeID);
    for (int slot = 0; slot < kMaxInserts; ++slot)
        loadingInsertKeys.removeString (layer.id + "#" + juce::String (slot));
    layers.erase (layers.begin() + index);
    updateSoloState();
    if (rebuildNow)
        rebuildConnections();
    return true;
}

juce::String Engine::setLayerRange (const juce::String& layerId, int minNote, int maxNote)
{
    const int index = findLayer (layerId);
    if (index < 0)
        return utf8 ("Layer de instrumento não encontrado.");
    if (minNote < 0 || maxNote > 127 || minNote > maxNote)
        return utf8 ("A região do layer deve estar entre as notas 0 e 127, com início menor ou igual ao fim.");

    auto& layer = layers[(size_t) index];
    layer.minNote = minNote;
    layer.maxNote = maxNote;
    if (auto* filter = dynamic_cast<NoteRangeFilter*> (layer.midiFilterNode->getProcessor()))
        filter->setRange (minNote, maxNote);
    return {};
}

juce::String Engine::setLayerMidiEnabled (const juce::String& layerId, bool enabled)
{
    const int index = findLayer (layerId);
    if (index < 0)
        return utf8 ("Layer de instrumento não encontrado.");

    auto& layer = layers[(size_t) index];
    if (auto* filter = dynamic_cast<NoteRangeFilter*> (layer.midiFilterNode->getProcessor()))
        filter->setMidiEnabled (enabled);
    return {};
}

juce::String Engine::setLayerVelocityRange (const juce::String& layerId, int minVelocity, int maxVelocity)
{
    const int index = findLayer (layerId);
    if (index < 0)
        return utf8 ("Layer de instrumento não encontrado.");
    if (minVelocity < 1 || maxVelocity > 127 || minVelocity > maxVelocity)
        return utf8 ("A faixa de velocity deve estar entre 1 e 127, com início menor ou igual ao fim.");

    auto& layer = layers[(size_t) index];
    if (auto* filter = dynamic_cast<NoteRangeFilter*> (layer.midiFilterNode->getProcessor()))
        filter->setVelocityRange (minVelocity, maxVelocity);
    return {};
}

namespace
{
int arpModeFromString (const juce::String& value)
{
    if (value == "down") return 1;
    if (value == "updown") return 2;
    if (value == "random") return 3;
    if (value == "played") return 4;
    return 0;
}

juce::String arpModeToString (int value)
{
    switch (value)
    {
        case 1: return "down";
        case 2: return "updown";
        case 3: return "random";
        case 4: return "played";
        default: return "up";
    }
}

int arpRateFromString (const juce::String& value)
{
    if (value == "1/4") return 0;
    if (value == "1/8") return 1;
    if (value == "1/8T") return 2;
    if (value == "1/16") return 3;
    if (value == "1/16T") return 4;
    if (value == "1/32") return 5;
    return 3;
}

juce::String arpRateToString (int value)
{
    switch (value)
    {
        case 0: return "1/4";
        case 1: return "1/8";
        case 2: return "1/8T";
        case 4: return "1/16T";
        case 5: return "1/32";
        default: return "1/16";
    }
}
} // namespace

juce::String Engine::setArp (const juce::String& layerId, const juce::var& options, juce::var& result)
{
    const int index = findLayer (layerId);
    if (index < 0)
        return utf8 ("Layer de instrumento não encontrado.");
    auto& layer = layers[(size_t) index];
    auto* arp = layer.midiFxNode != nullptr
        ? dynamic_cast<ArpeggiatorProcessor*> (layer.midiFxNode->getProcessor())
        : nullptr;
    if (arp == nullptr)
        return utf8 ("O arpejador deste layer não está disponível.");

    if (options.hasProperty ("enabled"))
        arp->setEnabled ((bool) options["enabled"]);
    if (options.hasProperty ("mode"))
        arp->setMode (arpModeFromString (options["mode"].toString()));
    if (options.hasProperty ("rate"))
        arp->setRate (arpRateFromString (options["rate"].toString()));
    if (options.hasProperty ("octaves"))
        arp->setOctaves ((int) options["octaves"]);
    if (options.hasProperty ("gate"))
        arp->setGate ((double) options["gate"]);
    if (options.hasProperty ("swing"))
        arp->setSwing ((double) options["swing"]);
    if (options.hasProperty ("hold"))
        arp->setHold ((bool) options["hold"]);

    result = describeArp (layerId);
    return {};
}

juce::var Engine::describeArp (const juce::String& layerId) const
{
    const int index = findLayer (layerId);
    if (index < 0 || layers[(size_t) index].midiFxNode == nullptr) return {};
    auto* arp = dynamic_cast<ArpeggiatorProcessor*> (layers[(size_t) index].midiFxNode->getProcessor());
    if (arp == nullptr) return {};
    return Obj()
        .set ("layerId", layers[(size_t) index].id)
        .set ("enabled", arp->isEnabled())
        .set ("mode", arpModeToString (arp->getMode()))
        .set ("rate", arpRateToString (arp->getRate()))
        .set ("octaves", arp->getOctaves())
        .set ("gate", arp->getGate())
        .set ("swing", arp->getSwing())
        .set ("hold", arp->getHold());
}

juce::String Engine::setDrums (const juce::String& layerId, const juce::var& options,
                               juce::var& result)
{
    const int index = findLayer (layerId);
    if (index < 0)
        return utf8 ("Layer de instrumento não encontrado.");

    auto* nativeProcessor = layers[(size_t) index].native;
    if (nativeProcessor == nullptr || nativeProcessor->getNativeKind() != native::NativeKind::drums)
        return utf8 ("Este layer não é um Preseter Drums.");

    // `setDrums` também serve só para ligar/desligar: sem padrão no comando,
    // mantém o padrão atual.
    const bool hasPattern = options.isObject()
        && (options.hasProperty ("pattern") || options.hasProperty ("tracks")
            || options.hasProperty ("stepsPerBar"));

    if (hasPattern)
    {
        juce::String error;
        if (! nativeProcessor->setDrumPattern (options, error))
            return error;
    }

    if (options.isObject() && options.hasProperty ("enabled"))
        nativeProcessor->setDrumSequencerEnabled ((bool) options["enabled"]);

    if (options.isObject())
    {
        if (options.hasProperty ("gainDb"))
            nativeProcessor->setDrumGainDb ((float) (double) options["gainDb"]);
        if (options.hasProperty ("soloPad"))
            nativeProcessor->setDrumSolo ((int) options["soloPad"]);
    }

    result = nativeProcessor->describeDrums();
    return {};
}

juce::String Engine::loadDrumKit (const juce::String& layerId, const juce::String& path,
                                  int bank, int program, juce::var& result)
{
    const int index = findLayer (layerId);
    if (index < 0)
        return utf8 ("Layer de instrumento nao encontrado.");

    auto* nativeProcessor = layers[(size_t) index].native;
    if (nativeProcessor == nullptr || nativeProcessor->getNativeKind() != native::NativeKind::drums)
        return utf8 ("Este layer nao e um Preseter Drums.");

    const juce::File file (path);
    if (! file.existsAsFile())
        return utf8 ("Arquivo de kit nao encontrado.");

    juce::String error;
    if (! nativeProcessor->loadDrumKit (file, bank, program, error))
        return error.isNotEmpty() ? error : juce::String (utf8 ("Nao foi possivel carregar o kit."));

    result = nativeProcessor->describeDrums();
    return {};
}

juce::String Engine::setDrumPadSource (const juce::String& layerId, int pad,
                                       const juce::String& path, int bank, int program, int note,
                                       juce::var& result)
{
    const int index = findLayer (layerId);
    if (index < 0)
        return utf8 ("Layer de instrumento nao encontrado.");

    auto* nativeProcessor = layers[(size_t) index].native;
    if (nativeProcessor == nullptr || nativeProcessor->getNativeKind() != native::NativeKind::drums)
        return utf8 ("Este layer nao e um Preseter Drums.");

    if (pad < 0 || pad >= 16)
        return utf8 ("Pad invalido.");
    if (note < 0 || note > 127)
        return utf8 ("A nota do pad deve estar entre 0 e 127.");

    if (path.isEmpty())
    {
        nativeProcessor->clearDrumPadSource (pad);
    }
    else
    {
        const juce::File file (path);
        if (! file.existsAsFile())
            return utf8 ("Arquivo do sample nao encontrado.");

        juce::String error;
        if (! nativeProcessor->setDrumPadSource (pad, file, bank, program, note, error))
            return error.isNotEmpty() ? error : juce::String (utf8 ("Nao foi possivel carregar o sample do pad."));
    }

    result = nativeProcessor->describeDrums();
    return {};
}

juce::var Engine::describeDrums (const juce::String& layerId) const
{
    const int index = findLayer (layerId);
    if (index < 0)
        return {};

    const auto* nativeProcessor = layers[(size_t) index].native;
    if (nativeProcessor == nullptr || nativeProcessor->getNativeKind() != native::NativeKind::drums)
        return {};

    return nativeProcessor->describeDrums();
}

juce::var Engine::describeDrumsPosition (const juce::String& layerId) const
{
    const int index = findLayer (layerId);
    if (index < 0)
        return {};

    const auto* nativeProcessor = layers[(size_t) index].native;
    if (nativeProcessor == nullptr || nativeProcessor->getNativeKind() != native::NativeKind::drums)
        return {};

    return Obj()
        .set ("enabled", nativeProcessor->isDrumSequencerEnabled())
        .set ("currentStep", nativeProcessor->getDrumCurrentStep());
}

juce::String Engine::setTranspose (int semitones)
{
    if (semitones < -72 || semitones > 72)
        return utf8 ("O transpose deve estar entre -72 e +72 semitons.");

    transposeSemitones.store (semitones);
    for (auto& layer : layers)
        if (auto* filter = dynamic_cast<NoteRangeFilter*> (layer.midiFilterNode->getProcessor()))
            filter->setTranspose (semitones);
    return {};
}

bool Engine::isMidiInputBlocked (const juce::MidiInput* source, const juce::MidiMessage& message) const
{
    if (source == nullptr)
        return false;

    const juce::ScopedLock lock (midiFilterLock);
    if (midiInputFilters.empty())
        return false;

    const auto name = source->getName().trim().toLowerCase();
    const auto identifier = source->getIdentifier().trim().toLowerCase();
    const auto matches = [] (const juce::String& device, const juce::String& value) -> bool
    {
        if (device.isEmpty() || value.isEmpty())
            return false;
        if (device == value)
            return true;
        // Tolerância para pequenas diferenças de nome entre o Web MIDI e o JUCE
        // (ex.: "AKM320 MIDI 1" x "AKM320 MIDI 1 (20:0)").
        return device.length() >= 4 && value.length() >= 4
            && (value.contains (device) || device.contains (value));
    };
    const MidiInputFilterEntry* match = nullptr;
    for (const auto& entry : midiInputFilters)
    {
        for (const auto& device : entry.devices)
        {
            if (matches (device, name) || matches (device, identifier))
            {
                match = &entry;
                break;
            }
        }
        if (match != nullptr)
            break;
    }
    if (match == nullptr)
        return false;

    if (message.isController())
        return match->cc[(size_t) juce::jlimit (0, 127, message.getControllerNumber())];
    if (message.isNoteOnOrOff())
        return match->notes;
    if (message.isPitchWheel())
        return match->pitch;
    if (message.isAftertouch() || message.isChannelPressure())
        return match->aftertouch;
    if (message.isProgramChange())
        return match->program;
    if (message.isMidiClock() || message.isMidiStart() || message.isMidiStop() || message.isMidiContinue())
        return match->realtime;
    return false;
}

juce::String Engine::setMidiFilter (const juce::var& options)
{
    std::vector<MidiInputFilterEntry> next;
    const auto& filters = options["filters"];
    if (filters.isArray())
    {
        for (int index = 0; index < filters.size(); ++index)
        {
            const auto& item = filters[index];
            MidiInputFilterEntry entry;
            const auto addDevice = [&entry] (const juce::String& raw)
            {
                const auto value = raw.trim().toLowerCase();
                if (value.isNotEmpty() && ! entry.devices.contains (value))
                    entry.devices.add (value);
            };
            addDevice (item["device"].toString());
            if (item.hasProperty ("deviceId"))
                addDevice (item["deviceId"].toString());
            if (entry.devices.isEmpty())
                continue;

            if (const auto* cc = item["cc"].getArray())
                for (const auto& value : *cc)
                {
                    const int number = (int) value;
                    if (number >= 0 && number <= 127)
                        entry.cc[(size_t) number] = true;
                }
            entry.notes      = (bool) item["blockNotes"];
            entry.pitch      = (bool) item["blockPitch"];
            entry.aftertouch = (bool) item["blockAftertouch"];
            entry.program    = (bool) item["blockProgram"];
            entry.realtime   = (bool) item["blockRealtime"];
            next.push_back (std::move (entry));
        }
    }

    {
        const juce::ScopedLock lock (midiFilterLock);
        midiInputFilters = std::move (next);
    }
    return {};
}

juce::String Engine::setMidiThru (const juce::var& options)
{    auto* filter = midiThruNode != nullptr
        ? dynamic_cast<MidiThruFilter*> (midiThruNode->getProcessor())
        : nullptr;
    if (filter == nullptr)
        return utf8 ("O filtro de MIDI Thru não está disponível.");

    filter->clear();
    const auto& blocked = options["blocked"];
    if (! blocked.isArray())
        return {};

    auto typeIndex = [] (const juce::String& type) -> int
    {
        if (type == "cc") return 0;
        if (type == "note") return 1;
        if (type == "pitch") return 2;
        if (type == "aftertouch") return 3;
        if (type == "pc") return 4;
        return -1;
    };

    for (int index = 0; index < blocked.size(); ++index)
    {
        const auto& item = blocked[index];
        const int type = typeIndex (item["type"].toString());
        if (type < 0) continue;
        filter->setBlocked (type,
                            (int) item["channel"],
                            (int) item["number"],
                            true);
    }
    return {};
}

juce::String Engine::setHostClock (double bpm, int numerator, int denominator, bool playing)
{
    // D1: o relógio mestre é a fonte da verdade interna. O playhead legado
    // continua recebendo os valores para compatibilidade.
    masterClock.setTempo (bpm);
    masterClock.setTimeSignature (numerator, denominator);
    masterClock.setPlaying (playing);

    playHead.setTempo (bpm);
    playHead.setTimeSignature (numerator, denominator);
    playHead.setPlaying (playing);
    for (auto& layer : layers)
        if (layer.midiFxNode != nullptr)
            if (auto* arp = dynamic_cast<ArpeggiatorProcessor*> (layer.midiFxNode->getProcessor()))
                arp->setTempo (bpm);
    if (auto* metronome = metronomeNode != nullptr
            ? dynamic_cast<MetronomeProcessor*> (metronomeNode->getProcessor())
            : nullptr)
        metronome->setClock (bpm, numerator, denominator, playing);
    return {};
}

juce::var Engine::describeTransport() const
{
    const double ppq = masterClock.ppqAtBlockStart();
    const double barLength = juce::jmax (1.0e-6, masterClock.barLengthPpq());
    const double beatLength = juce::jmax (1.0e-6, masterClock.beatLengthPpq());
    const int barIndex = (int) std::floor (ppq / barLength);
    const int beatIndex = (int) std::floor ((ppq - (double) barIndex * barLength) / beatLength);

    return Obj()
        .set ("ppq", ppq)
        .set ("bar", barIndex + 1)
        .set ("beat", beatIndex + 1)
        .set ("tempo", masterClock.tempoAtBlockStart())
        .set ("playing", masterClock.isPlayingAtBlockStart())
        .set ("numerator", masterClock.getNumerator())
        .set ("denominator", masterClock.getDenominator());
}

juce::String Engine::setMetronome (bool enabled, double volumeDb, bool accentFirstBeat)
{
    auto* metronome = metronomeNode != nullptr
        ? dynamic_cast<MetronomeProcessor*> (metronomeNode->getProcessor())
        : nullptr;
    if (metronome == nullptr)
        return utf8 ("O metrônomo não está disponível.");
    metronome->configure (
        enabled,
        volumeDb,
        accentFirstBeat,
        playHead.getTempo(),
        playHead.getNumerator(),
        playHead.getDenominator(),
        playHead.isPlaying());
    return {};
}

juce::String Engine::startRecording (const juce::String& path)
{
    auto* recorder = recorderNode != nullptr
        ? dynamic_cast<RecorderProcessor*> (recorderNode->getProcessor())
        : nullptr;
    if (recorder == nullptr)
        return utf8 ("O gravador não está disponível.");
    return recorder->start (path);
}

void Engine::stopRecording()
{
    if (auto* recorder = recorderNode != nullptr
            ? dynamic_cast<RecorderProcessor*> (recorderNode->getProcessor())
            : nullptr)
        recorder->stop();
}

bool Engine::isRecording() const
{
    auto* recorder = recorderNode != nullptr
        ? dynamic_cast<RecorderProcessor*> (recorderNode->getProcessor())
        : nullptr;
    return recorder != nullptr && recorder->isRecording();
}

juce::String Engine::loadPlayback (const juce::String& path)
{
    auto* playback = playbackNode != nullptr
        ? dynamic_cast<PlaybackProcessor*> (playbackNode->getProcessor())
        : nullptr;
    if (playback == nullptr)
        return utf8 ("O Playback não está disponível.");
    const auto error = playback->load (path);
    if (error.isNotEmpty()) return error;
    rebuildConnections();
    return {};
}

void Engine::playPlayback()
{
    if (auto* playback = playbackNode != nullptr
            ? dynamic_cast<PlaybackProcessor*> (playbackNode->getProcessor())
            : nullptr)
        playback->play();
}

void Engine::stopPlayback()
{
    if (auto* playback = playbackNode != nullptr
            ? dynamic_cast<PlaybackProcessor*> (playbackNode->getProcessor())
            : nullptr)
        playback->stop();
}

juce::var Engine::describePlayback() const
{
    auto* playback = playbackNode != nullptr
        ? dynamic_cast<PlaybackProcessor*> (playbackNode->getProcessor())
        : nullptr;
    if (playback == nullptr) return Obj().set ("loaded", false);
    return Obj()
        .set ("loaded", playback->isLoaded())
        .set ("playing", playback->isPlaying())
        .set ("path", playback->getLoadedPath());
}

void Engine::setPanLaw (float db, bool compensated)
{
    auto apply = [db, compensated] (Graph::Node::Ptr node)
    {
        if (node != nullptr)
            if (auto* strip = dynamic_cast<ChannelStripProcessor*> (node->getProcessor()))
                strip->setPanLaw (db, compensated);
    };

    // Aplica a lei de pan só nos layers. Aplicar também nos buses e no master
    // acumularia -3 dB por estágio no centro e derrubaria o volume final.
    for (const auto& layer : layers) apply (layer.stripNode);
}

// ---- Inserts (efeitos por channel strip, Fase 3.1) ------------------------------

juce::var Engine::describeInsert (const juce::String& ownerId, int slot) const
{
    const bool validSlot = slot >= 0 && slot < kMaxInserts;
    const int busIndex = ownerId.isNotEmpty() ? findBus (ownerId) : -1;
    const int layerIndex = busIndex >= 0 ? -1 : findLayer (resolveLayerId (ownerId));
    const bool ownerExists = busIndex >= 0 || layerIndex >= 0;
    auto* plugin = validSlot ? getPlugin (ownerId, slot) : nullptr;
    const bool loaded = ownerExists && validSlot && plugin != nullptr;
    bool bypass = false;
    if (ownerExists && validSlot)
        bypass = busIndex >= 0 ? buses[(size_t) busIndex].insertBypass[(size_t) slot]
                               : layers[(size_t) layerIndex].insertBypass[(size_t) slot];

    auto out = Obj()
        .set ("layerId", ownerId.isNotEmpty() ? ownerId : resolveLayerId (ownerId))
        .set ("slot", slot)
        .set ("loaded", loaded)
        .set ("bypass", bypass);

    if (! loaded)
        return out.set ("id", juce::String())
                   .set ("name", juce::String())
                   .set ("manufacturer", juce::String())
                   .set ("format", juce::String())
                   .set ("path", juce::String())
                   .set ("inputs", 0)
                   .set ("outputs", 0);

    const auto description = plugin->getPluginDescription();
    return out.set ("id", description.createIdentifierString())
               .set ("name", description.name)
               .set ("manufacturer", description.manufacturerName)
               .set ("format", description.pluginFormatName)
               .set ("path", description.fileOrIdentifier)
               .set ("inputs", plugin->getTotalNumInputChannels())
               .set ("outputs", plugin->getTotalNumOutputChannels());
}

juce::var Engine::describeInserts (const juce::String& layerId) const
{
    juce::Array<juce::var> list;
    for (int slot = 0; slot < kMaxInserts; ++slot)
        list.add (describeInsert (layerId, slot));
    return juce::var (list);
}

void Engine::setInsert (const juce::String& requestedOwnerId, int slot,
                        const juce::String& idOrPath, bool bypass, Done done, bool rebuild)
{
    if (insertSlotNode (requestedOwnerId, slot) == nullptr)
    {
        if (slot < 0 || slot >= kMaxInserts)
            done ({}, utf8 ("Slot de insert inválido (use 0 a ") + juce::String (kMaxInserts - 1) + ").");
        else
            done ({}, utf8 ("Channel strip não encontrado para carregar o efeito."));
        return;
    }

    // O host pode ser um layer ou um barramento (aux/output).
    const bool isBus = requestedOwnerId.isNotEmpty() && findBus (requestedOwnerId) >= 0;
    const auto ownerId = isBus ? requestedOwnerId : resolveLayerId (requestedOwnerId);

    juce::PluginDescription description;
    if (! findDescription (idOrPath, description))
    {
        done ({}, utf8 ("Plugin não encontrado: ") + idOrPath);
        return;
    }
    warmLv2World();

    const auto key = ownerId + "#" + juce::String (slot);
    if (loadingInsertKeys.contains (key))
    {
        done ({}, utf8 ("Este slot de insert já está carregando."));
        return;
    }
    loadingInsertKeys.add (key);

    double sampleRate = 44100.0;
    int blockSize = 512;
    {
        const juce::ScopedLock lock (audioGraphLock);
        const auto graphSampleRate = graph.getSampleRate();
        const auto graphBlockSize = graph.getBlockSize();
        if (graphSampleRate > 0)
            sampleRate = graphSampleRate;
        if (graphBlockSize > 0)
            blockSize = graphBlockSize;
    }
    std::weak_ptr<bool> alive = aliveFlag;

    formatManager.createPluginInstanceAsync (
        description, sampleRate, blockSize,
        [this, alive, done, ownerId, slot, bypass, rebuild] (
            std::unique_ptr<juce::AudioPluginInstance> instance, const juce::String& error)
        {
            const auto stillAlive = alive.lock();
            if (stillAlive == nullptr || ! *stillAlive)
                return;

            if (instance != nullptr)
                keepLoadedModulesResident();

            loadingInsertKeys.removeString (ownerId + "#" + juce::String (slot));
            if (instance == nullptr)
            {
                done ({}, error.isNotEmpty() ? error
                                             : juce::String (utf8 ("Falha ao criar a instância do efeito.")));
                return;
            }

            auto* slotNode = insertSlotNode (ownerId, slot);
            if (slotNode == nullptr)
            {
                // O channel strip foi removido enquanto o efeito carregava.
                done ({}, utf8 ("O channel strip foi removido antes do efeito terminar de carregar."));
                return;
            }

            if (*slotNode != nullptr)
            {
                if (editorWindows.count (editorKey (ownerId, slot)) > 0)
                    quiesceBeforeEditorTeardown ({ *slotNode });
                destroyEditorWindow (editorKey (ownerId, slot));
                removeGraphNode ((*slotNode)->nodeID);
                *slotNode = nullptr;
            }

            auto node = addGraphNode (std::move (instance));
            if (node == nullptr)
            {
                done ({}, utf8 ("Não foi possível adicionar o efeito ao grafo de áudio."));
                return;
            }

            *slotNode = node;
            if (auto* bypassPtr = insertSlotBypass (ownerId, slot))
                *bypassPtr = bypass;
            if (rebuild)
                rebuildConnections();
            done (describeInsert (ownerId, slot), {});
        });
}

juce::String Engine::removeInsert (const juce::String& requestedOwnerId, int slot, juce::var& result)
{
    auto* slotNode = insertSlotNode (requestedOwnerId, slot);
    if (slotNode == nullptr)
        return slot < 0 || slot >= kMaxInserts
            ? juce::String (utf8 ("Slot de insert inválido."))
            : juce::String (utf8 ("Channel strip não encontrado para remover o efeito."));

    const bool isBus = requestedOwnerId.isNotEmpty() && findBus (requestedOwnerId) >= 0;
    const auto ownerId = isBus ? requestedOwnerId : resolveLayerId (requestedOwnerId);
    if (*slotNode != nullptr)
    {
        if (editorWindows.count (editorKey (ownerId, slot)) > 0)
            quiesceBeforeEditorTeardown ({ *slotNode });
        destroyEditorWindow (editorKey (ownerId, slot));
        removeGraphNode ((*slotNode)->nodeID);
        *slotNode = nullptr;
    }
    if (auto* bypassPtr = insertSlotBypass (ownerId, slot))
        *bypassPtr = false;
    rebuildConnections();
    result = describeInsert (ownerId, slot);
    return {};
}

juce::String Engine::setInsertBypass (const juce::String& requestedOwnerId, int slot, bool bypass,
                                      juce::var& result)
{
    auto* bypassPtr = insertSlotBypass (requestedOwnerId, slot);
    if (bypassPtr == nullptr)
        return slot < 0 || slot >= kMaxInserts
            ? juce::String (utf8 ("Slot de insert inválido."))
            : juce::String (utf8 ("Channel strip não encontrado para o efeito."));

    const bool isBus = requestedOwnerId.isNotEmpty() && findBus (requestedOwnerId) >= 0;
    const auto ownerId = isBus ? requestedOwnerId : resolveLayerId (requestedOwnerId);
    *bypassPtr = bypass;
    rebuildConnections();
    result = describeInsert (ownerId, slot);
    return {};
}

// ---- Sends e Aux/Output (Fase 3.2) ----------------------------------------------

juce::var Engine::describeBuses() const
{
    juce::Array<juce::var> list;
    for (const auto& bus : buses)
    {
        auto* strip = bus.stripNode != nullptr
            ? dynamic_cast<ChannelStripProcessor*> (bus.stripNode->getProcessor())
            : nullptr;
        auto state = Obj()
            .set ("bus", bus.id)
            .set ("kind", bus.kind == Bus::Kind::aux ? "aux"
                            : bus.kind == Bus::Kind::patch ? "patch" : "output")
            .set ("index", bus.index + 1)
            .set ("volumeDb", strip != nullptr ? strip->getVolumeDb() : 0.0f)
            .set ("pan", strip != nullptr ? strip->getPan() : 0.0f)
            .set ("muted", strip != nullptr && strip->isMuted())
            .set ("peakDb", strip != nullptr ? strip->getPeakDb() : -100.0f);
        if (bus.kind == Bus::Kind::aux)
            state = state.set ("output", bus.output);
        list.add (state);
    }
    return juce::var (list);
}

juce::String Engine::setBusMix (const juce::String& busId, const juce::var& options, juce::var& result)
{
    const int index = findBus (busId);
    if (index < 0)
        return utf8 ("Barramento não encontrado (use aux1..aux4, output1..output4 ou patch).");

    auto& bus = buses[(size_t) index];
    auto* strip = bus.stripNode != nullptr
        ? dynamic_cast<ChannelStripProcessor*> (bus.stripNode->getProcessor())
        : nullptr;
    if (strip == nullptr)
        return utf8 ("O channel strip deste barramento não está disponível.");

    auto volumeDb = strip->getVolumeDb();
    auto pan = strip->getPan();
    auto muted = strip->isMuted();
    auto output = bus.output;
    if (options.hasProperty ("volumeDb"))
    {
        const auto& value = options["volumeDb"];
        if (! (value.isInt() || value.isInt64() || value.isDouble())
            || ! std::isfinite ((double) value)
            || (double) value < -60.0 || (double) value > 24.0)
            return utf8 ("O volume deve ser um número entre -60 e +24 dB.");
        volumeDb = (float) (double) value;
    }
    if (options.hasProperty ("pan"))
    {
        const auto& value = options["pan"];
        if (! (value.isInt() || value.isInt64() || value.isDouble())
            || ! std::isfinite ((double) value)
            || (double) value < -1.0 || (double) value > 1.0)
            return utf8 ("O pan deve ser um número entre -1 (esquerda) e +1 (direita).");
        pan = (float) (double) value;
    }
    if (options.hasProperty ("muted"))
    {
        const auto& value = options["muted"];
        if (! value.isBool())
            return "O estado muted deve ser booleano.";
        muted = (bool) value;
    }
    if (options.hasProperty ("output"))
    {
        const auto& value = options["output"];
        if (! (value.isInt() || value.isInt64())
            || (int) value < 1 || (int) value > kOutputBuses)
            return utf8 ("A saída deve ser um número entre 1 e ") + juce::String (kOutputBuses) + ".";
        output = (int) value;
    }

    strip->setVolumeDb (volumeDb);
    strip->setPan (pan);
    strip->setMuted (muted);

    // Só os Aux redirecionam: mudar a saída altera o roteamento do grafo.
    const bool routingChanged = bus.output != output;
    bus.output = output;
    if (routingChanged)
        rebuildConnections();

    result = describeBuses();
    return {};
}

juce::String Engine::setSend (const juce::String& layerId, int aux, double levelDb)
{
    const int index = findLayer (layerId);
    if (index < 0)
        return utf8 ("Layer de instrumento não encontrado.");
    if (aux < 1 || aux > kAuxBuses)
        return utf8 ("Envie para um Aux entre 1 e ") + juce::String (kAuxBuses) + ".";
    if (! std::isfinite (levelDb) || levelDb < (double) kSendOffDb || levelDb > 6.0)
        return utf8 ("O nível do send deve ser um número entre -60 (desligado) e +6 dB.");

    auto& layer = layers[(size_t) index];
    const int auxIndex = aux - 1;
    layer.sendLevelDb[(size_t) auxIndex] = (float) levelDb;

    if (levelDb > (double) kSendOffDb && layer.sendNodes[(size_t) auxIndex] == nullptr)
    {
        auto node = addGraphNode (std::make_unique<SendGainProcessor>());
        if (node == nullptr)
            return utf8 ("Não foi possível criar o send para o Aux.");
        layer.sendNodes[(size_t) auxIndex] = node;
    }

    if (auto& sendNode = layer.sendNodes[(size_t) auxIndex])
        if (auto* send = dynamic_cast<SendGainProcessor*> (sendNode->getProcessor()))
            send->setGainDb ((float) levelDb);

    rebuildConnections();
    return {};
}

juce::String Engine::setPatchSend (int aux, double levelDb)
{
    if (aux < 1 || aux > kAuxBuses)
        return utf8 ("Envie o bus do patch para um Aux entre 1 e ") + juce::String (kAuxBuses) + ".";
    if (! std::isfinite (levelDb) || levelDb < (double) kSendOffDb || levelDb > 6.0)
        return utf8 ("O nível do send do patch deve ser um número entre -60 (desligado) e +6 dB.");

    const int busIndex = findBus ("patch");
    if (busIndex < 0)
        return utf8 ("O bus do patch não está disponível.");

    auto& bus = buses[(size_t) busIndex];
    const int auxIndex = aux - 1;
    bus.sendLevelDb[(size_t) auxIndex] = (float) levelDb;
    if (levelDb > (double) kSendOffDb && bus.sendNodes[(size_t) auxIndex] == nullptr)
    {
        auto node = addGraphNode (std::make_unique<SendGainProcessor>());
        if (node == nullptr)
            return utf8 ("Não foi possível criar o send do patch para o Aux.");
        bus.sendNodes[(size_t) auxIndex] = node;
    }
    if (auto& sendNode = bus.sendNodes[(size_t) auxIndex])
        if (auto* send = dynamic_cast<SendGainProcessor*> (sendNode->getProcessor()))
            send->setGainDb ((float) levelDb);

    rebuildConnections();
    return {};
}

juce::String Engine::setLayerPatchSend (const juce::String& layerId, double levelDb)
{
    const int index = findLayer (layerId);
    if (index < 0)
        return utf8 ("Layer de instrumento não encontrado.");
    if (! std::isfinite (levelDb) || levelDb < (double) kSendOffDb || levelDb > 6.0)
        return utf8 ("O nível do send para o bus do patch deve ser um número entre -60 (desligado) e +6 dB.");

    auto& layer = layers[(size_t) index];
    layer.patchSendDb = (float) levelDb;
    if (levelDb > (double) kSendOffDb && layer.patchSendNode == nullptr)
    {
        auto node = addGraphNode (std::make_unique<SendGainProcessor>());
        if (node == nullptr)
            return utf8 ("Não foi possível criar o send do layer para o bus do patch.");
        layer.patchSendNode = node;
    }
    if (auto* send = dynamic_cast<SendGainProcessor*> (layer.patchSendNode->getProcessor()))
        send->setGainDb ((float) levelDb);

    rebuildConnections();
    return {};
}

juce::String Engine::setLayerOutput (const juce::String& layerId, int output)
{
    const int index = findLayer (layerId);
    if (index < 0)
        return utf8 ("Layer de instrumento não encontrado.");
    if (output < 1 || output > kOutputBuses)
        return utf8 ("A saída deve ser um número entre 1 e ") + juce::String (kOutputBuses) + ".";

    layers[(size_t) index].output = output;
    rebuildConnections();
    return {};
}

juce::var Engine::describeLoadedPlugin (const juce::String& requestedLayerId) const
{
    const auto layerId = resolveLayerId (requestedLayerId);
    const int index = findLayer (layerId);
    if (index < 0)
        return {};

    const auto& layer = layers[(size_t) index];

    if (layer.sampler != nullptr)
    {
        int automatableCount = 0;
        for (auto* parameter : layer.sampler->getParameters())
            if (parameter->isAutomatable())
                ++automatableCount;

        return Obj()
            .set ("layerId", layer.id)
            .set ("id", "preseter.sampler")
            .set ("name", layer.sampler->getName())
            .set ("manufacturer", "Preseter")
            .set ("version", "1.0")
            .set ("category", "Instrument")
            .set ("format", "Native")
            .set ("path", layer.sampler->getSourcePath())
            .set ("isInstrument", true)
            .set ("inputs", 0)
            .set ("outputs", 2)
            .set ("minNote", layer.minNote)
            .set ("maxNote", layer.maxNote)
            .set ("pinned", layer.pinned)
            .set ("parameterCount", automatableCount)
            .set ("parameterCountTotal", layer.sampler->getParameters().size())
            .set ("program", layer.sampler->getCurrentProgram())
            .set ("programCount", layer.sampler->getNumPrograms())
            .set ("sampler", layer.sampler->describe())
            .set ("hermite", layer.sampler->isHermiteInterpolation())
            .set ("voices", layer.sampler->getActiveVoices())
            .set ("maxVoices", layer.sampler->getMaxVoices());
    }

    if (layer.native != nullptr)
    {
        auto* parameterSource = layer.native->getParameterProcessor();
        const auto& nativeParameters = parameterSource != nullptr
                                           ? parameterSource->getParameters()
                                           : layer.native->getParameters();
        int automatableCount = 0;
        for (auto* parameter : nativeParameters)
            if (parameter->isAutomatable())
                ++automatableCount;

        juce::Array<juce::var> programNames;
        const int nativeProgramCount = layer.native->getNumPrograms();
        for (int programIndex = 0; programIndex < nativeProgramCount; ++programIndex)
            programNames.add (layer.native->getProgramName (programIndex));
        auto result = Obj();
        result.set ("layerId", layer.id)
            .set ("id", layer.native->getStableId())
            .set ("name", layer.native->getName())
            .set ("manufacturer", "Preseter")
            .set ("version", "1.0")
            .set ("category", "Instrument")
            .set ("format", "Native")
            .set ("path", layer.native->getStableId())
            .set ("isInstrument", true)
            .set ("inputs", 0)
            .set ("outputs", 2)
            .set ("minNote", layer.minNote)
            .set ("maxNote", layer.maxNote)
            .set ("pinned", layer.pinned)
            .set ("parameterCount", automatableCount)
            .set ("parameterCountTotal", nativeParameters.size())
            .set ("program", layer.native->getCurrentProgram())
            .set ("programCount", nativeProgramCount)
            .set ("programNames", juce::var (programNames))
            .set ("patchName", layer.native->getSynth2PatchName());
        if (layer.native->getStableId() == "preseter.piano")
        {
            const auto piano = layer.native->describePiano();
            if (auto* object = piano.getDynamicObject())
            {
                result.set ("pianoLoaded", object->getProperty ("loaded"));
                result.set ("pianoPath", object->getProperty ("path"));
                result.set ("pianoError", object->getProperty ("error"));
                result.set ("pianoLoading", object->getProperty ("loading"));
                result.set ("pianoModel", object->getProperty ("model"));
                result.set ("pianoModels", object->getProperty ("models"));
                result.set ("pianoAvailable", object->getProperty ("available"));
            }
        }
        if (layer.native->getStableId() == "preseter.sgm")
        {
            const auto sgm = layer.native->describeSgm();
            if (auto* object = sgm.getDynamicObject())
            {
                result.set ("sgmLoaded", object->getProperty ("loaded"));
                result.set ("sgmPath", object->getProperty ("path"));
                result.set ("sgmError", object->getProperty ("error"));
            }
        }
        return result;
    }

    auto* plugin = getPlugin (layerId);
    if (plugin == nullptr)
        return {};

    const auto description = plugin->getPluginDescription();
    int automatableCount = 0;
    for (auto* parameter : plugin->getParameters())
        if (parameter->isAutomatable()) ++automatableCount;

    return Obj()
        .set ("layerId", layer.id)
        .set ("id", description.createIdentifierString())
        .set ("name", description.name)
        .set ("manufacturer", description.manufacturerName)
        .set ("version", description.version)
        .set ("category", description.category)
        .set ("format", description.pluginFormatName)
        .set ("path", description.fileOrIdentifier)
        .set ("isInstrument", description.isInstrument)
        .set ("inputs", plugin->getTotalNumInputChannels())
        .set ("outputs", plugin->getTotalNumOutputChannels())
        .set ("minNote", layer.minNote)
        .set ("maxNote", layer.maxNote)
        .set ("pinned", layer.pinned)
        .set ("parameterCount", automatableCount)
        .set ("parameterCountTotal", plugin->getParameters().size())
        .set ("program", plugin->getCurrentProgram())
        .set ("programCount", plugin->getNumPrograms());
}

juce::var Engine::describeLoadedPlugins() const
{
    juce::Array<juce::var> list;
    for (const auto& layer : layers)
        list.add (describeLoadedPlugin (layer.id));
    return juce::var (list);
}

juce::var Engine::describeSampler (const juce::String& requestedLayerId) const
{
    const int index = findLayer (resolveLayerId (requestedLayerId));
    if (index < 0)
        return {};
    const auto& layer = layers[(size_t) index];
    if (layer.sampler == nullptr)
        return {};
    return layer.sampler->describeRegions();
}

juce::var Engine::listParameters (const juce::String& requestedLayerId, bool includeNonAutomatable, int slot) const
{
    juce::Array<juce::var> list;

    // Zyn: diz à interface quais motores o preset atual tem. Os parâmetros de
    // motor ausente voltam com `available: false` (o painel esmaece).
    bool hasAd = true, hasSub = true, hasPad = true;
    const int zynLayer = findLayer (resolveLayerId (requestedLayerId));
    if (slot < 0 && zynLayer >= 0)
    {
        const auto& layer = layers[(size_t) zynLayer];
        if (layer.native != nullptr && layer.native->getStableId() == "preseter.zyn")
        {
            const auto engines = layer.native->describeZynEngines();
            if (! engines.isVoid())
            {
                hasAd = (bool) engines["ad"];
                hasSub = (bool) engines["sub"];
                hasPad = (bool) engines["pad"];
            }
        }
    }

    if (auto* processor = getProcessor (requestedLayerId, slot))
    {
        const auto& params = processor->getParameters();
        for (int i = 0; i < params.size(); ++i)
        {
            if (! includeNonAutomatable && ! params[i]->isAutomatable())
                continue;

            auto entry = parameterToVar (*params[i], i);
            if (slot < 0 && (! hasAd || ! hasSub || ! hasPad))
            {
                const auto name = params[i]->getName (64);
                const bool missing = (! hasAd && name.startsWith ("AD "))
                                  || (! hasSub && name.startsWith ("SUB "))
                                  || (! hasPad && name.startsWith ("PAD "));
                if (missing)
                    if (auto* object = entry.getDynamicObject())
                        object->setProperty ("available", false);
            }
            list.add (entry);
        }
    }
    return juce::var (list);
}

juce::String Engine::setParameter (const juce::String& layerId, int index, float normalizedValue, juce::var& result, int slot)
{
    auto* processor = getProcessor (layerId, slot);
    if (processor == nullptr) return utf8 ("Nenhum plugin carregado neste channel strip.");
    const auto& params = processor->getParameters();
    if (! juce::isPositiveAndBelow (index, params.size()))
        return utf8 ("Índice de parâmetro inválido: ") + juce::String (index);
    auto* parameter = params[index];
    parameter->setValueNotifyingHost (juce::jlimit (0.0f, 1.0f, normalizedValue));
    result = parameterToVar (*parameter, index);
    return {};
}

juce::String Engine::getParameter (const juce::String& layerId, int index, juce::var& result, int slot) const
{
    auto* processor = getProcessor (layerId, slot);
    if (processor == nullptr) return utf8 ("Nenhum plugin carregado neste channel strip.");
    const auto& params = processor->getParameters();
    if (! juce::isPositiveAndBelow (index, params.size()))
        return utf8 ("Índice de parâmetro inválido: ") + juce::String (index);
    result = parameterToVar (*params[index], index);
    return {};
}

juce::String Engine::getPluginState (const juce::String& layerId, juce::var& result,
                                     int insertSlot) const
{
    auto* processor = getProcessor (layerId, insertSlot);
    if (processor == nullptr)
        return insertSlot < 0 ? juce::String (utf8 ("Nenhum instrumento carregado neste layer."))
                              : juce::String (utf8 ("Nenhum efeito carregado neste slot."));

    if (auto* plugin = getPlugin (layerId, insertSlot))
        if (plugin->getPluginDescription().pluginFormatName == "LV2")
            return utf8 ("Estado de plugins LV2 não é suportado.");

    juce::MemoryBlock state;
    processor->getStateInformation (state);
    auto out = Obj()
        .set ("layerId", resolveLayerId (layerId))
        .set ("data", juce::Base64::toBase64 (state.getData(), state.getSize()));
    if (insertSlot >= 0)
        out = out.set ("slot", insertSlot);
    result = out;
    return {};
}

juce::String Engine::setPluginState (const juce::String& layerId, const juce::String& base64,
                                     juce::var& result, int insertSlot)
{
    auto* processor = getProcessor (layerId, insertSlot);
    if (processor == nullptr)
        return insertSlot < 0 ? juce::String (utf8 ("Nenhum instrumento carregado neste layer."))
                              : juce::String (utf8 ("Nenhum efeito carregado neste slot."));

    if (auto* plugin = getPlugin (layerId, insertSlot))
        if (plugin->getPluginDescription().pluginFormatName == "LV2")
            return utf8 ("Estado de plugins LV2 não é suportado.");

    juce::MemoryOutputStream decoded;
    if (! juce::Base64::convertFromBase64 (decoded, base64))
        return utf8 ("Estado do plugin inválido (base64).");

    processor->setStateInformation (decoded.getData(), (int) decoded.getDataSize());
    auto out = Obj()
        .set ("layerId", resolveLayerId (layerId))
        .set ("bytes", (int) decoded.getDataSize());
    if (insertSlot >= 0)
        out = out.set ("slot", insertSlot);
    result = out;
    return {};
}

juce::String Engine::savePluginPresetFile (const juce::String& layerId,
                                           const juce::String& filePath,
                                           juce::var& result)
{
    auto* plugin = getPlugin (layerId);
    if (plugin == nullptr)
        return utf8 ("Nenhum instrumento carregado neste timbre.");

   #if defined (JUCE_PLUGINHOST_VST3) && JUCE_PLUGINHOST_VST3
    if (plugin->getPluginDescription().pluginFormatName != "VST3")
        return utf8 ("Exportar .vstpreset só funciona em plugins VST3.");

    auto* client = plugin->getVST3Client();
    if (client == nullptr)
        return utf8 ("O plugin não expõe preset VST3.");

    const auto preset = client->getPreset();
    if (preset.getSize() == 0)
        return utf8 ("O plugin não forneceu um preset para exportar.");

    const juce::File target (filePath);
    if (! target.getParentDirectory().createDirectory())
        return utf8 ("Não foi possível criar a pasta do preset.");

    if (! target.replaceWithData (preset.getData(), preset.getSize()))
        return utf8 ("Não foi possível gravar o preset: ") + filePath;

    result = Obj()
        .set ("layerId", resolveLayerId (layerId))
        .set ("bytes", (int) preset.getSize())
        .set ("path", target.getFullPathName());
    return {};
   #else
    juce::ignoreUnused (filePath, result);
    return utf8 ("Este build do engine não inclui suporte a VST3.");
   #endif
}

juce::String Engine::saveVst2FxpFile (const juce::String& layerId,
                                      const juce::String& filePath,
                                      juce::var& result)
{
    auto* plugin = getPlugin (layerId);
    if (plugin == nullptr)
        return utf8 ("Nenhum instrumento carregado neste timbre.");

   #if defined (JUCE_PLUGINHOST_VST) && JUCE_PLUGINHOST_VST
    if (plugin->getPluginDescription().pluginFormatName != "VST")
        return utf8 ("Exportar .fxp só funciona em plugins VST2.");

    auto* client = plugin->getVSTClient();
    juce::MemoryBlock fxp;
    if (client == nullptr || ! client->saveToFXBFile (fxp, false) || fxp.getSize() == 0)
        return utf8 ("O plugin não expôs um estado .fxp.");

    const juce::File target (filePath);
    if (! target.getParentDirectory().createDirectory())
        return utf8 ("Não foi possível criar a pasta do preset.");
    if (! target.replaceWithData (fxp.getData(), fxp.getSize()))
        return utf8 ("Não foi possível gravar o preset: ") + filePath;

    result = Obj()
        .set ("layerId", resolveLayerId (layerId))
        .set ("bytes", (int) fxp.getSize())
        .set ("path", target.getFullPathName());
    return {};
   #else
    juce::ignoreUnused (filePath, result);
    return utf8 ("Este build do engine não inclui suporte a VST2.");
   #endif
}

juce::String Engine::setVst2FxpFile (const juce::String& layerId,
                                     const juce::String& filePath,
                                     juce::var& result)
{
    auto* plugin = getPlugin (layerId);
    if (plugin == nullptr)
        return utf8 ("Nenhum instrumento carregado neste timbre.");

   #if defined (JUCE_PLUGINHOST_VST) && JUCE_PLUGINHOST_VST
    if (plugin->getPluginDescription().pluginFormatName != "VST")
        return utf8 ("Presets .fxp só podem ser aplicados em plugins VST2.");

    const juce::File file (filePath);
    if (! file.existsAsFile())
        return utf8 ("Arquivo .fxp não encontrado: ") + filePath;

    juce::MemoryBlock data;
    if (! file.loadFileAsData (data) || data.getSize() < 60)
        return utf8 ("Arquivo .fxp inválido.");

    auto* bytes = static_cast<const juce::uint8*> (data.getData());
    if (std::memcmp (bytes, "CcnK", 4) != 0)
        return utf8 ("Arquivo .fxp inválido (cabeçalho).");

    const auto readBe32 = [] (const juce::uint8* p)
    {
        return ((juce::uint32) p[0] << 24) | ((juce::uint32) p[1] << 16)
             | ((juce::uint32) p[2] << 8) | (juce::uint32) p[3];
    };

    const auto fxpId = readBe32 (bytes + 16);
    const auto pluginId = (juce::uint32) plugin->getPluginDescription().uniqueId;
    if (pluginId != 0 && fxpId != pluginId)
        return utf8 ("Este .fxp pertence a outro plugin (ID não confere).");

    const auto magic = juce::String::fromUTF8 (reinterpret_cast<const char*> (bytes + 8), 4);
    if (magic == "FxBk")
        return utf8 ("Bancos .fxb não são suportados; use um .fxp.");

    if (magic == "FPCh")
    {
        const auto chunkSize = (int) readBe32 (bytes + 56);
        if (chunkSize <= 0 || (size_t) chunkSize + 60 > data.getSize())
            return utf8 ("O chunk do .fxp está inválido.");
        auto* client = plugin->getVSTClient();
        const juce::Span<const std::byte> chunk {
            reinterpret_cast<const std::byte*> (bytes + 60), (size_t) chunkSize };
        if (client == nullptr || ! client->setChunkData (chunk, true))
            return utf8 ("O plugin recusou o preset .fxp.");
    }
    else if (magic == "FxCk")
    {
        plugin->setStateInformation (data.getData(), (int) data.getSize());
    }
    else
    {
        return utf8 ("Formato .fxp não suportado.");
    }

    result = describeLoadedPlugin (layerId);
    return {};
   #else
    juce::ignoreUnused (filePath, result);
    return utf8 ("Este build do engine não inclui suporte a VST2.");
   #endif
}

void Engine::scanPluginPrograms (const juce::String& idOrPath, Done done)
{
    juce::PluginDescription description;
    if (! findDescription (idOrPath, description))
    {
        done ({}, utf8 ("Plugin não encontrado: ") + idOrPath);
        return;
    }

    double sampleRate = 44100.0;
    int blockSize = 512;
    {
        const juce::ScopedLock lock (audioGraphLock);
        const auto graphSampleRate = graph.getSampleRate();
        const auto graphBlockSize = graph.getBlockSize();
        if (graphSampleRate > 0)
            sampleRate = graphSampleRate;
        if (graphBlockSize > 0)
            blockSize = graphBlockSize;
    }
    std::weak_ptr<bool> alive = aliveFlag;

    formatManager.createPluginInstanceAsync (
        description, sampleRate, blockSize,
        [alive, done] (std::unique_ptr<juce::AudioPluginInstance> instance, const juce::String& error)
        {
            if (instance != nullptr)
                keepLoadedModulesResident();

            if (alive.lock() == nullptr)
                return;

            if (instance == nullptr)
            {
                done ({}, error.isNotEmpty() ? error
                                             : juce::String (utf8 ("Falha ao criar a instância do plugin.")));
                return;
            }

            const int count = juce::jmax (0, instance->getNumPrograms());
            juce::Array<juce::var> programs;
            for (int i = 0; i < count; ++i)
            {
                auto name = instance->getProgramName (i);
                if (name.isEmpty())
                    name = "Program " + juce::String (i + 1);
                programs.add (Obj().set ("index", i).set ("name", name));
            }

            done (Obj()
                      .set ("programs", juce::var (programs))
                      .set ("current", instance->getCurrentProgram())
                      .set ("count", count),
                  {});
        });
}

juce::String Engine::loadSynth2Patch (const juce::String& layerId, const juce::String& text,
                                      const juce::String& name, juce::var& result)
{
    const int layerIndex = findLayer (resolveLayerId (layerId));
    if (layerIndex < 0)
        return utf8 ("Nenhum instrumento carregado neste layer.");

    auto* native = layers[(size_t) layerIndex].native;
    if (native == nullptr || native->getStableId() != "preseter.synth2")
        return utf8 ("Este layer não é um Preseter Synth2.");

    if (! native->loadSynth2Patch (text, name))
        return utf8 ("Arquivo .sy1 inválido.");

    result = describeLoadedPlugin (layerId);
    return {};
}

juce::String Engine::exportSynth2Patch (const juce::String& layerId, const juce::String& name,
                                        juce::var& result) const
{
    const int layerIndex = findLayer (resolveLayerId (layerId));
    if (layerIndex < 0)
        return utf8 ("Nenhum instrumento carregado neste layer.");

    const auto* native = layers[(size_t) layerIndex].native;
    if (native == nullptr || native->getStableId() != "preseter.synth2")
        return utf8 ("Este layer não é um Preseter Synth2.");

    result = Obj().set ("data", native->exportSynth2Patch (name));
    return {};
}

juce::String Engine::setPluginProgram (const juce::String& layerId, int programIndex,
                                       juce::var& result)
{    const int layerIndex = findLayer (resolveLayerId (layerId));
    if (layerIndex >= 0 && layers[(size_t) layerIndex].native != nullptr)
    {
        auto* native = layers[(size_t) layerIndex].native;
        if (! juce::isPositiveAndBelow (programIndex, native->getNumPrograms()))
            return utf8 ("Programa inválido: ") + juce::String (programIndex);
        if (! native->setCurrentProgramChecked (programIndex))
            return utf8 ("Não foi possível carregar o programa \"")
                 + native->getProgramName (programIndex)
                 + utf8 ("\".");
        // A troca nativa devolve só o programa atual; os nomes ficam no cache
        // da interface e só são reenviados no load/reload do banco.
        result = Obj()
                     .set ("layerId", layers[(size_t) layerIndex].id)
                     .set ("program", native->getCurrentProgram())
                     .set ("programCount", native->getNumPrograms());
        return {};
    }

    if (layerIndex >= 0 && layers[(size_t) layerIndex].sampler != nullptr)
    {
        auto* sampler = layers[(size_t) layerIndex].sampler;
        if (! juce::isPositiveAndBelow (programIndex, sampler->getNumPrograms()))
            return utf8 ("Programa inválido: ") + juce::String (programIndex)
                 + utf8 (" (o sampler tem ") + juce::String (sampler->getNumPrograms()) + utf8 (" instrumentos).");
        sampler->setCurrentProgram (programIndex);
        result = describeLoadedPlugin (layerId);
        return {};
    }

    auto* plugin = getPlugin (layerId);
    if (plugin == nullptr)
        return utf8 ("Nenhum instrumento carregado neste layer.");

    const int count = plugin->getNumPrograms();
    if (! juce::isPositiveAndBelow (programIndex, count))
        return utf8 ("Programa inválido: ") + juce::String (programIndex)
             + utf8 (" (o plugin tem ") + juce::String (count) + utf8 (" programas).");

    plugin->setCurrentProgram (programIndex);
    result = describeLoadedPlugin (layerId);
    return {};
}

juce::String Engine::loadSoundFont (const juce::String& layerId, const juce::String& filePath,
                                    int programIndex, juce::var& result)
{
    auto* plugin = getPlugin (layerId);
    if (plugin == nullptr)
        return utf8 ("Nenhum instrumento carregado neste layer.");

    const auto description = plugin->getPluginDescription();
    const bool isJuicy = description.name.containsIgnoreCase ("juicysf")
                      || description.manufacturerName.containsIgnoreCase ("Birch");
    if (! isJuicy)
        return utf8 ("Este plugin não é um player de SoundFont (juicysfplugin).");

    const juce::File file (filePath);
    if (! file.existsAsFile())
        return utf8 ("SoundFont não encontrado: ") + filePath;

    if (description.pluginFormatName != "VST3")
        return utf8 ("O carregamento automático de SoundFont requer o juicysfplugin VST3.");

    // O juicysfplugin guarda o caminho do SF2 numa ValueTree serializada em XML.
    // Montamos o estado interno do plugin e o envelopamos no formato de estado
    // do host VST3 (VST3PluginState -> IComponent), que é o que o wrapper espera.
    juce::XmlElement pluginState ("MYPLUGINSETTINGS");
    pluginState.createNewChildElement ("params");
    auto* soundFont = pluginState.createNewChildElement ("soundFont");
    soundFont->setAttribute ("path", file.getFullPathName());

    juce::MemoryBlock componentState;
    juce::AudioProcessor::copyXmlToBinary (pluginState, componentState);

    juce::XmlElement vst3State ("VST3PluginState");
    vst3State.createNewChildElement ("IComponent")
        ->addTextElement (componentState.toBase64Encoding());

    juce::MemoryBlock state;
    juce::AudioProcessor::copyXmlToBinary (vst3State, state);
    plugin->setStateInformation (state.getData(), (int) state.getSize());

    if (programIndex >= 0)
    {
        const int count = plugin->getNumPrograms();
        if (juce::isPositiveAndBelow (programIndex, count))
            plugin->setCurrentProgram (programIndex);
    }

    result = describeLoadedPlugin (layerId);
    return {};
}

juce::String Engine::setPluginPresetFile (const juce::String& layerId, const juce::String& filePath,
                                          juce::var& result){
    auto* plugin = getPlugin (layerId);
    if (plugin == nullptr)
        return utf8 ("Nenhum instrumento carregado neste layer.");

    const juce::File file (filePath);
    if (! file.existsAsFile())
        return utf8 ("Arquivo de preset não encontrado: ") + filePath;

    if (plugin->getPluginDescription().pluginFormatName != "VST3")
        return utf8 ("Este preset .vstpreset só pode ser aplicado em plugins VST3.");

   #if defined (JUCE_PLUGINHOST_VST3) && JUCE_PLUGINHOST_VST3
    juce::MemoryBlock data;
    if (! file.loadFileAsData (data))
        return utf8 ("Não foi possível ler o preset: ") + filePath;

    auto* client = plugin->getVST3Client();
    if (client == nullptr || ! client->setPreset (data))
        return utf8 ("O plugin recusou o preset: ") + file.getFileName();

    result = describeLoadedPlugin (layerId);
    return {};
   #else
    juce::ignoreUnused (result);
    return utf8 ("Este build do engine não inclui suporte a VST3.");
   #endif
}

juce::String Engine::editorKey (const juce::String& layerId, int insertSlot) const
{
    return insertSlot < 0 ? layerId : layerId + "#insert#" + juce::String (insertSlot);
}

juce::String Engine::openPluginEditor (const juce::String& requestedLayerId, juce::var& result,
                                       int insertSlot)
{
    const auto layerId = resolveLayerId (requestedLayerId);

    if (insertSlot < 0)
    {
        const int layerIndex = findLayer (layerId);
        if (layerIndex >= 0 && layers[(size_t) layerIndex].native != nullptr)
        {
            const auto key = editorKey (layerId, insertSlot);
            if (auto existing = editorWindows.find (key); existing != editorWindows.end())
            {
                existing->second->toFront (true);
                result = Obj().set ("layerId", layerId).set ("open", true);
                return {};
            }
            auto* native = layers[(size_t) layerIndex].native;
            auto* editor = native->createEditorIfNeeded();
            if (editor == nullptr)
                return utf8 ("Este instrumento não tem janela de edição.");
            std::weak_ptr<bool> alive = aliveFlag;
            editorWindows[key] = std::make_unique<PluginEditorWindow> (
                native->getName(), editor,
                [this, alive, key]
                {
                    if (auto stillAlive = alive.lock(); stillAlive != nullptr && *stillAlive)
                        destroyEditorWindow (key);
                });
            result = Obj().set ("layerId", layerId).set ("open", true);
            return {};
        }
    }

    auto* plugin = getPlugin (layerId, insertSlot);
    if (plugin == nullptr)
        return insertSlot < 0 ? juce::String (utf8 ("Nenhum instrumento carregado neste layer."))
                              : juce::String (utf8 ("Nenhum efeito carregado neste slot."));

    const auto key = editorKey (layerId, insertSlot);

    if (auto existing = editorWindows.find (key); existing != editorWindows.end())
    {
        existing->second->toFront (true);
        auto open = Obj().set ("layerId", layerId).set ("open", true);
        if (insertSlot >= 0) open = open.set ("slot", insertSlot);
        result = open;
        return {};
    }

    auto* editor = plugin->createEditorIfNeeded();
    if (editor == nullptr)
        return utf8 ("Este plugin não tem janela de edição.");

    std::weak_ptr<bool> alive = aliveFlag;
    editorWindows[key] = std::make_unique<PluginEditorWindow> (
        plugin->getName(), editor,
        [this, alive, key]
        {
            if (auto stillAlive = alive.lock(); stillAlive != nullptr && *stillAlive)
                destroyEditorWindow (key);
        });

    auto open = Obj().set ("layerId", layerId).set ("open", true);
    if (insertSlot >= 0) open = open.set ("slot", insertSlot);
    result = open;
    return {};
}

juce::String Engine::closePluginEditor (const juce::String& requestedLayerId, juce::var& result,
                                        int insertSlot)
{
    const auto layerId = resolveLayerId (requestedLayerId);
    destroyEditorWindow (editorKey (layerId, insertSlot));
    auto closed = Obj().set ("layerId", layerId).set ("open", false);
    if (insertSlot >= 0) closed = closed.set ("slot", insertSlot);
    result = closed;
    return {};
}

bool Engine::destroyEditorWindow (const juce::String& key)
{
    const auto it = editorWindows.find (key);
    if (it == editorWindows.end())
        return false;

    editorWindows.erase (it);
    return true;
}

bool Engine::hasEditorWindowFor (const juce::String& layerId) const
{
    const auto prefix = layerId + "#insert#";
    for (const auto& entry : editorWindows)
        if (entry.first == layerId || entry.first.startsWith (prefix))
            return true;
    return false;
}

bool Engine::destroyEditorWindowsFor (const juce::String& layerId)
{
    const auto prefix = layerId + "#insert#";
    bool hadWindow = false;
    for (auto it = editorWindows.begin(); it != editorWindows.end();)
    {
        if (it->first == layerId || it->first.startsWith (prefix))
        {
            it = editorWindows.erase (it);
            hadWindow = true;
        }
        else
            ++it;
    }
    return hadWindow;
}

// ---- Grafo ---------------------------------------------------------------------
void Engine::changeListenerCallback (juce::ChangeBroadcaster*)
{
    // O dispositivo de áudio mudou (nº de canais, taxa...): reconecta o grafo.
    rebuildConnections();
}

void Engine::rebuildConnections()
{
    // As conexões são editadas com a trava; o `graph.rebuild()` roda depois, fora
    // dela (ver o fim desta função).
    std::optional<ScopedGraphLock> lock;
    lock.emplace (*this, GraphOp::rebuild);

    // D1: todo MIDI FX (arpejador) segue o mesmo relógio mestre.
    for (auto& layer : layers)
    {
        if (layer.midiFxNode != nullptr)
            if (auto* arp = dynamic_cast<ArpeggiatorProcessor*> (layer.midiFxNode->getProcessor()))
                arp->setMasterClock (&masterClock);

        // D4: o sequenciador de bateria também.
        if (layer.native != nullptr)
            layer.native->setMasterClock (&masterClock);
    }

    for (const auto& connection : graph.getConnections())
        graph.removeConnection (connection, Graph::UpdateKind::none);

    const int graphIn  = graph.getMainBusNumInputChannels();
    const int graphOut = graph.getMainBusNumOutputChannels();
    if (masterNode != nullptr && limiterNode != nullptr && metronomeNode != nullptr && recorderNode != nullptr && audioOutNode != nullptr)
        for (int ch = 0; ch < juce::jmin (2, graphOut); ++ch)
        {
            graph.addConnection ({ { masterNode->nodeID, ch }, { limiterNode->nodeID, ch } }, Graph::UpdateKind::none);
            graph.addConnection ({ { limiterNode->nodeID, ch }, { metronomeNode->nodeID, ch } }, Graph::UpdateKind::none);
            graph.addConnection ({ { metronomeNode->nodeID, ch }, { recorderNode->nodeID, ch } }, Graph::UpdateKind::none);
            graph.addConnection ({ { recorderNode->nodeID, ch }, { audioOutNode->nodeID, ch } }, Graph::UpdateKind::none);
        }

    if (midiInNode != nullptr && midiThruNode != nullptr)
        graph.addConnection ({ { midiInNode->nodeID, Graph::midiChannelIndex },
                               { midiThruNode->nodeID, Graph::midiChannelIndex } },
                             Graph::UpdateKind::none);

    // Liga `from` -> `to` respeitando mono/estéreo: fonte mono duplica no canal
    // direito; destino mono soma os dois canais (canais de insert podem ser mono).
    auto connectAudio = [this] (Graph::Node::Ptr from, Graph::Node::Ptr to)
    {
        if (from == nullptr || to == nullptr)
            return;
        auto* fromProc = from->getProcessor();
        auto* toProc = to->getProcessor();
        if (fromProc == nullptr || toProc == nullptr)
            return;

        const int outCh = juce::jmax (1, fromProc->getMainBusNumOutputChannels());
        const int inCh  = juce::jmax (1, toProc->getMainBusNumInputChannels());

        if (inCh == 1 && outCh >= 2)
        {
            for (int ch = 0; ch < juce::jmin (2, outCh); ++ch)
                graph.addConnection ({ { from->nodeID, ch }, { to->nodeID, 0 } }, Graph::UpdateKind::none);
            return;
        }

        for (int ch = 0; ch < juce::jmin (2, outCh, inCh); ++ch)
            graph.addConnection ({ { from->nodeID, ch }, { to->nodeID, ch } }, Graph::UpdateKind::none);
        if (outCh == 1 && inCh >= 2)
            graph.addConnection ({ { from->nodeID, 0 }, { to->nodeID, 1 } }, Graph::UpdateKind::none);
    };

    // Liga uma fonte ao barramento passando pela cadeia de inserts (pulando os com bypass).
    auto connectToBus = [&connectAudio] (Graph::Node::Ptr source, const Bus& bus)
    {
        if (source == nullptr || bus.stripNode == nullptr)
            return;

        Graph::Node::Ptr previous = source;
        for (int slot = 0; slot < kMaxInserts; ++slot)
        {
            if (bus.insertNodes[(size_t) slot] == nullptr || bus.insertBypass[(size_t) slot])
                continue;
            connectAudio (previous, bus.insertNodes[(size_t) slot]);
            previous = bus.insertNodes[(size_t) slot];
        }
        connectAudio (previous, bus.stripNode);
    };

    // Strip de entrada de áudio (guitarra/microfone, Fase 3.5). O canal do
    // dispositivo escolhido entra no processador; em estéreo usa também o seguinte.
    if (audioInputNode != nullptr && graphIn > 0)
    {
        if (auto* input = dynamic_cast<AudioInputProcessor*> (audioInputNode->getProcessor());
            input != nullptr && input->isEnabled())
        {
            const int start = juce::jlimit (0, graphIn - 1, input->getInputChannel());
            graph.addConnection ({ { audioInNode->nodeID, start }, { audioInputNode->nodeID, 0 } }, Graph::UpdateKind::none);
            if (! input->isMono() && start + 1 < graphIn)
                graph.addConnection ({ { audioInNode->nodeID, start + 1 }, { audioInputNode->nodeID, 1 } }, Graph::UpdateKind::none);

            if (input->isPatchDestination())
            {
                // Pedaleira ao vivo: a entrada passa pelos inserts do Master do
                // Patch (cadeia de efeitos do patch atual) antes de ir à saída.
                if (const int patchIndex = findBus ("patch"); patchIndex >= 0)
                    connectToBus (audioInputNode, buses[(size_t) patchIndex]);
            }
            else if (const int outIndex = findBus (outputBusId (input->getOutput())); outIndex >= 0)
                connectToBus (audioInputNode, buses[(size_t) outIndex]);
        }
    }

    // Plugin Playback: mistura o arquivo carregado na Output 1 (Fase 6.4).
    if (playbackNode != nullptr)
    {
        if (auto* playback = dynamic_cast<PlaybackProcessor*> (playbackNode->getProcessor());
            playback != nullptr && playback->isLoaded())
        {
            if (const int outIndex = findBus ("output1"); outIndex >= 0)
                connectToBus (playbackNode, buses[(size_t) outIndex]);
        }
    }

    // Output -> Master.
    for (const auto& bus : buses)
        if (bus.kind == Bus::Kind::output && bus.stripNode != nullptr)
            for (int ch = 0; ch < 2; ++ch)
                graph.addConnection ({ { bus.stripNode->nodeID, ch }, { masterNode->nodeID, ch } }, Graph::UpdateKind::none);

    // Bus do patch -> Output 1 (o Master do Patch continua sendo a Output 1 no
    // palco, mas agora com um strip próprio antes dela).
    for (const auto& bus : buses)
    {
        if (bus.kind != Bus::Kind::patch || bus.stripNode == nullptr)
            continue;
        if (const int outIndex = findBus ("output1"); outIndex >= 0)
            connectToBus (bus.stripNode, buses[(size_t) outIndex]);

        // Sends post-fader do bus do patch para os Aux (reverb/delay do concert).
        for (int aux = 0; aux < kAuxBuses; ++aux)
        {
            const auto& sendNode = bus.sendNodes[(size_t) aux];
            if (sendNode == nullptr || bus.sendLevelDb[(size_t) aux] <= kSendOffDb)
                continue;
            connectAudio (bus.stripNode, sendNode);
            if (const int auxBusIndex = findBus ("aux" + juce::String (aux + 1)); auxBusIndex >= 0)
                connectToBus (sendNode, buses[(size_t) auxBusIndex]);
        }
    }

    // Aux -> Output escolhido.
    for (const auto& bus : buses)
    {
        if (bus.kind != Bus::Kind::aux || bus.stripNode == nullptr)
            continue;
        if (const int outIndex = findBus (outputBusId (bus.output)); outIndex >= 0)
            connectToBus (bus.stripNode, buses[(size_t) outIndex]);
    }

    for (const auto& layer : layers)
    {
        auto* processor = getProcessor (layer.id);
        if (processor == nullptr || layer.stripNode == nullptr)
            continue;

        const bool audible = layer.role != Layer::Role::staged;
        // P7.2: o layer do patch que está chegando não toca nem gasta CPU. Sem
        // isto o JUCE processa os nós desconectados (100% do callback no PoC).
        if (layer.pluginNode != nullptr) layer.pluginNode->setBypassed (! audible);
        if (layer.stripNode != nullptr) layer.stripNode->setBypassed (! audible);
        for (int slot = 0; slot < kMaxInserts; ++slot)
            if (layer.insertNodes[(size_t) slot] != nullptr)
                layer.insertNodes[(size_t) slot]->setBypassed (! audible);
        // Strip do concert/set (pinned) vale como atual mesmo fora da troca de patch.
        const bool current = layer.role == Layer::Role::active || layer.pinned;

        // Cadeia de áudio: instrumento -> inserts (pulando os com bypass) -> channel strip.
        Graph::Node::Ptr previous = layer.pluginNode;
        for (int slot = 0; slot < kMaxInserts; ++slot)
        {
            if (layer.insertNodes[(size_t) slot] == nullptr || layer.insertBypass[(size_t) slot])
                continue;
            connectAudio (previous, layer.insertNodes[(size_t) slot]);
            previous = layer.insertNodes[(size_t) slot];
        }
        connectAudio (previous, layer.stripNode);

        // O channel strip manda o áudio para o bus do patch (Output 1) ou, em
        // patches antigos, direto para outra Output. O send para o bus do patch
        // aplica o ganho antes de entrar no strip do Master do Patch.
        if (audible)
        {
            Graph::Node::Ptr source = layer.stripNode;
            if (const int patchIndex = findBus ("patch");
                layer.output == 1 && patchIndex >= 0)
            {
                // Send do layer para o Master do Patch; -60 dB ou menos desliga.
                if (layer.patchSendDb > kSendOffDb)
                {
                    if (layer.patchSendNode != nullptr)
                    {
                        connectAudio (layer.stripNode, layer.patchSendNode);
                        source = layer.patchSendNode;
                    }
                    connectToBus (source, buses[(size_t) patchIndex]);
                }
            }
            else if (const int outIndex = findBus (outputBusId (layer.output)); outIndex >= 0)
            {
                connectToBus (layer.stripNode, buses[(size_t) outIndex]);
            }
        }

        // Sends post-fader para os Aux (partem do strip, depois do volume).
        for (int aux = 0; aux < kAuxBuses; ++aux)
        {
            const auto& sendNode = layer.sendNodes[(size_t) aux];
            if (! audible || sendNode == nullptr || layer.sendLevelDb[(size_t) aux] <= kSendOffDb)
                continue;
            connectAudio (layer.stripNode, sendNode);
            if (const int auxBusIndex = findBus ("aux" + juce::String (aux + 1)); auxBusIndex >= 0)
                connectToBus (sendNode, buses[(size_t) auxBusIndex]);
        }

        // Entrada do dispositivo só vai para efeitos carregados como layer. Muitos
        // instrumentos VST declaram um barramento de entrada; ligá-lo à placa
        // jogava o microfone/line-in (que o ASIO4ALL abre junto com a saída)
        // dentro do timbre. O Element também não liga entradas sozinho.
        if (! processor->acceptsMidi() && processor->getMainBusNumInputChannels() > 0)
            for (int ch = 0; ch < juce::jmin (processor->getMainBusNumInputChannels(), graphIn); ++ch)
                graph.addConnection ({ { audioInNode->nodeID, ch }, { layer.pluginNode->nodeID, ch } }, Graph::UpdateKind::none);

        // O patch atual (e os strips do concert/set) recebem todo o MIDI. O anterior
        // (lingering, tocando as caudas) recebe só o que solta as notas que já tinha
        // (note-off, pedal solto): sem isso, tecla ou pedal pressionados na troca
        // deixavam a nota presa no patch anterior, que nunca silenciava.
        const bool lingering = layer.role == Layer::Role::lingering && ! layer.pinned;
        if (layer.midiFilterNode != nullptr)
            if (auto* filter = dynamic_cast<NoteRangeFilter*> (layer.midiFilterNode->getProcessor()))
                filter->setReleaseOnly (lingering);

        if (current || lingering)
        {
            graph.addConnection ({ { midiThruNode->nodeID, Graph::midiChannelIndex },
                                   { layer.midiFilterNode->nodeID, Graph::midiChannelIndex } },
                                 Graph::UpdateKind::none);
            graph.addConnection ({ { layer.midiFilterNode->nodeID, Graph::midiChannelIndex },
                                   { layer.midiFxNode->nodeID, Graph::midiChannelIndex } },
                                 Graph::UpdateKind::none);
            graph.addConnection ({ { layer.midiFxNode->nodeID, Graph::midiChannelIndex },
                                   { layer.pluginNode->nodeID, Graph::midiChannelIndex } },
                                 Graph::UpdateKind::none);
        }
    }

    // Uma reconstrução só, no fim. Antes, cada add/remove reconstruía a ordem
    // de processamento do grafo com o callback de áudio esperando a trava,
    // o que podia causar estalos em cada troca de patch ou de dispositivo.
    //
    // Roteiro P0 (2.1): o `graph.rebuild()` roda FORA da `audioGraphLock`. Ele chama
    // o `prepareToPlay` dos nós novos (no caso dos plugins de terceiros, que não dá
    // para memoizar, era o que ainda segurava o áudio até ~150 ms) e monta a nova
    // ordem de processamento. O JUCE 8 já foi feito para isso: o callback só usa a
    // sequência de render pronta, trocada por um SpinLock com try-lock
    // (`RenderSequenceExchange`), e essa sequência guarda `Node::Ptr` dos nós, então
    // um nó removido continua vivo enquanto a sequência antiga toca. Enquanto a
    // nova não fica pronta, o áudio segue com a antiga. As edições do grafo (este
    // método, addGraphNode, removeGraphNode) rodam todas na thread de mensagens,
    // então não há duas reconstruções ao mesmo tempo.
    lock.reset();
    {
        ScopedOpTimer timer (*this, GraphOp::graphRebuild);
        graph.rebuild();
    }
}

void Engine::updateTailTimer()
{
    bool hasLingering = false;
    for (const auto& layer : layers)
        if (layer.role == Layer::Role::lingering)
            hasLingering = true;

    if (hasLingering && ! tailTimer.isTimerRunning())
        tailTimer.startTimerHz (8);
    else if (! hasLingering)
        tailTimer.stopTimer();
}

void Engine::drainLingeringLayers()
{
    juce::StringArray toUnload;
    bool demoted = false;
    for (auto& layer : layers)
    {
        if (layer.role != Layer::Role::lingering)
            continue;

        auto* strip = layer.stripNode != nullptr
            ? dynamic_cast<ChannelStripProcessor*> (layer.stripNode->getProcessor())
            : nullptr;
        const float peakDb = strip != nullptr ? strip->getPeakDb() : -100.0f;

        if (peakDb <= -60.0f)
            ++layer.silentChecks;
        else
            layer.silentChecks = 0;

        if (layer.silentChecks >= 4)   // ~0,5 s de silêncio
        {
            // Patch aquecido continua montado: mudo e sem CPU, para voltar
            // instantâneo. Ao fechar o concert ele é descarregado de verdade.
            if (layer.keepMounted)
            {
                layer.role = Layer::Role::staged;
                layer.silentChecks = 0;
                demoted = true;
            }
            else
            {
                toUnload.add (layer.id);
            }
        }
    }

    for (const auto& id : toUnload)
        unloadPlugin (id, false);

    if (! toUnload.isEmpty() || demoted)
        rebuildConnections();

    updateTailTimer();
}

void Engine::updateSoloState()
{
    int count = 0;
    for (const auto& layer : layers)
        if (auto* strip = layer.stripNode != nullptr
                ? dynamic_cast<ChannelStripProcessor*> (layer.stripNode->getProcessor())
                : nullptr)
            count += strip->isSolo() ? 1 : 0;
    soloLayerCount.store (count);
}

// ---- MIDI manual -----------------------------------------------------------------
juce::String Engine::sendMidi (const juce::MidiMessage& message)
{
    if (! isAudioRunning())
        return utf8 ("Inicie o áudio antes (comando audioStart).");

    auto copy = message;
    copy.setTimeStamp (juce::Time::getMillisecondCounterHiRes() * 0.001);
    midiReceived.fetch_add (1, std::memory_order_relaxed);
    if (copy.isNoteOn())
        midiNoteOnReceived.fetch_add (1, std::memory_order_relaxed);
    const int lockOp = graphLockOp.load (std::memory_order_relaxed);
    if (lockOp >= 0 && lockOp != (int) GraphOp::callback)
        midiWhileLocked.fetch_add (1, std::memory_order_relaxed);
    midiCollector.addMessageToQueue (copy);
    return {};
}

juce::String Engine::panic()
{
    // Samplers nativos cortam na hora, mesmo se o áudio estiver parado.
    for (auto& layer : layers)
        if (layer.sampler != nullptr)
            layer.sampler->panicNow();

    if (! isAudioRunning())
        return {};

    for (int channel = 1; channel <= 16; ++channel)
    {
        sendMidi (juce::MidiMessage::allSoundOff (channel));
        sendMidi (juce::MidiMessage::allNotesOff (channel));
        sendMidi (juce::MidiMessage::controllerEvent (channel, 1, 0));
        sendMidi (juce::MidiMessage::controllerEvent (channel, 11, 127));
        sendMidi (juce::MidiMessage::controllerEvent (channel, 64, 0));
        sendMidi (juce::MidiMessage::pitchWheel (channel, 8192));
    }

    return {};
}
} // namespace preseter
