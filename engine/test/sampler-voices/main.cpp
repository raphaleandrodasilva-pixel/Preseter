/*
 * Teste offline do roubo de voz do Preseter Sampler (roteiro P0, 2.2).
 *
 * Gera um SFZ com um sample constante (DC) em loop, num diretório temporário, e confere:
 *  1. Polifonia respeitada: com limite 8, a 9ª nota rouba uma voz.
 *  2. Sem clique: o roubo não dá salto de um sample para o outro (fade de ~5 ms).
 *  3. Prioridade: voz só no pedal é roubada antes de uma tecla segurada.
 *  4. Voz em release é roubada antes das outras.
 *  5. A voz roubada some depois do fade e o note-off dela não alonga o fade.
 *  6. Notas presas: rajada aleatória de note-on/off e pedal; soltando tudo, nenhuma voz fica.
 *  7. Troca de instrumento com nota soando: nenhuma voz fica, e a próxima nota toca.
 *  8. All-notes-off com o pedal pressionado solta tudo.
 *  9. Estéreo real: sample com L = 0,5 e R = 0 sai só na esquerda; desligado, sai em mono.
 * 10. Sampler vazio: ler o estado (troca de VST) não derruba o motor.
 * 11. Modo SFZ completo (Preseter Piano): regiões por CC, trigger=release e on_locc só
 *     tocam com ele ligado; o release espera o pedal subir.
 *
 *   cmake -S engine -B engine/build -DPRESETER_BUILD_SAMPLER_VOICES_TEST=ON
 *   cmake --build engine/build --target PreseterSamplerVoicesTest
 *   engine/build/PreseterSamplerVoicesTest_artefacts/Release/preseter-sampler-voices-test
 */
#include "sampler/SamplerProcessor.h"

#include <cmath>
#include <cstdio>

namespace preseter
{
struct SamplerVoiceTestAccess
{
    static int countStolen (const SamplerProcessor& p)
    {
        int n = 0;
        for (const auto& v : p.voices)
            if (v.active && v.stolen)
                ++n;
        return n;
    }

    static bool noteStolen (const SamplerProcessor& p, int note)
    {
        for (const auto& v : p.voices)
            if (v.active && v.stolen && v.note == note)
                return true;
        return false;
    }

    static int countActive (const SamplerProcessor& p)
    {
        int n = 0;
        for (const auto& v : p.voices)
            if (v.active)
                ++n;
        return n;
    }

    static int countPlaying (const SamplerProcessor& p)
    {
        int n = 0;
        for (const auto& v : p.voices)
            if (v.active && ! v.stolen)
                ++n;
        return n;
    }
};
} // namespace preseter

namespace
{
using Access = preseter::SamplerVoiceTestAccess;
constexpr double kRate = 48000.0;
constexpr int kBlock = 256;
int failures = 0;

void check (bool ok, const char* what)
{
    std::printf ("%s  %s\n", ok ? "ok  " : "FAIL", what);
    if (! ok)
        ++failures;
}

bool writeFixture (const juce::File& dir)
{
    // 1 s de DC (meia escala), mono, 16 bits.
    juce::AudioBuffer<float> pcm (1, (int) kRate);
    for (int i = 0; i < pcm.getNumSamples(); ++i)
        pcm.setSample (0, i, 0.5f);

    juce::WavAudioFormat wav;
    auto wavFile = dir.getChildFile ("dc.wav");
    wavFile.deleteFile();
    std::unique_ptr<juce::OutputStream> stream (wavFile.createOutputStream().release());
    if (stream == nullptr)
        return false;
    std::unique_ptr<juce::AudioFormatWriter> writer (wav.createWriterFor (stream.get(), kRate, 1, 16, {}, 0));
    if (writer == nullptr)
        return false;
    stream.release();
    writer->writeFromAudioSampleBuffer (pcm, 0, pcm.getNumSamples());
    writer.reset();

    // Estéreo: L = 0,5 e R = 0 (para conferir que os canais não se misturam).
    {
        juce::AudioBuffer<float> lr (2, (int) kRate);
        lr.clear();
        for (int i = 0; i < lr.getNumSamples(); ++i)
            lr.setSample (0, i, 0.5f);
        auto lrFile = dir.getChildFile ("lr.wav");
        lrFile.deleteFile();
        std::unique_ptr<juce::OutputStream> lrStream (lrFile.createOutputStream().release());
        if (lrStream == nullptr)
            return false;
        std::unique_ptr<juce::AudioFormatWriter> lrWriter (wav.createWriterFor (lrStream.get(), kRate, 2, 16, {}, 0));
        if (lrWriter == nullptr)
            return false;
        lrStream.release();
        lrWriter->writeFromAudioSampleBuffer (lr, 0, lr.getNumSamples());
        lrWriter.reset();
        if (! dir.getChildFile ("lr.sfz").replaceWithText (
                "<region> sample=lr.wav lokey=0 hikey=127 pitch_keycenter=60 amp_veltrack=0 "
                "ampeg_attack=0.001 loop_mode=loop_continuous loop_start=1000 loop_end=40000\n"))
            return false;
    }

    if (! dir.getChildFile ("cc.sfz").replaceWithText (
            "<region> sample=dc.wav key=60 amp_veltrack=0 ampeg_attack=0.001 ampeg_release=0.01\n"
            "<region> sample=dc.wav key=62 locc20=1 amplitude_oncc20=200 amp_veltrack=0 ampeg_attack=0.001\n"
            "<region> sample=dc.wav key=60 trigger=release amp_veltrack=0 ampeg_attack=0.001 volume=-6\n"
            "<region> sample=dc.wav lokey=-1 hikey=-1 pitch_keycenter=60 on_locc64=127 on_hicc64=127 amp_veltrack=0\n"))
        return false;

    return dir.getChildFile ("dc.sfz").replaceWithText (
        "<region> sample=dc.wav lokey=0 hikey=127 pitch_keycenter=60 amp_veltrack=0 "
        "ampeg_attack=0.01 ampeg_release=1 loop_mode=loop_continuous loop_start=1000 loop_end=40000\n");
}

struct Rig
{
    preseter::SamplerProcessor sampler;
    juce::AudioBuffer<float> audio { 2, kBlock };
    float last = 0.0f;

    /** Processa `blocks` blocos e devolve o maior salto entre samples seguidos (canal L). */
    float run (juce::MidiBuffer midi, int blocks = 1)
    {
        float maxJump = 0.0f;
        for (int b = 0; b < blocks; ++b)
        {
            audio.clear();
            sampler.processBlock (audio, midi);
            midi.clear();
            const auto* l = audio.getReadPointer (0);
            for (int i = 0; i < kBlock; ++i)
            {
                maxJump = std::max (maxJump, std::abs (l[i] - last));
                last = l[i];
            }
        }
        return maxJump;
    }

    void reset()
    {
        sampler.panicNow();
        run ({}, 4);
    }
};

juce::MidiBuffer on (std::initializer_list<int> notes)
{
    juce::MidiBuffer m;
    for (int n : notes)
        m.addEvent (juce::MidiMessage::noteOn (1, n, (juce::uint8) 100), 0);
    return m;
}

juce::MidiBuffer msg (const juce::MidiMessage& message)
{
    juce::MidiBuffer m;
    m.addEvent (message, 0);
    return m;
}
} // namespace

int main()
{
    juce::ScopedJuceInitialiser_GUI juce;
    auto dir = juce::File::getSpecialLocation (juce::File::tempDirectory).getChildFile ("preseter-sampler-voices-test");
    dir.createDirectory();
    if (! writeFixture (dir))
    {
        std::printf ("FAIL  nao foi possivel gravar o SFZ de teste em %s\n", dir.getFullPathName().toRawUTF8());
        return 1;
    }

    Rig rig;
    rig.sampler.prepareToPlay (kRate, kBlock);
    juce::String error;
    if (! rig.sampler.loadFile (dir.getChildFile ("dc.sfz"), 0, 0, error))
    {
        std::printf ("FAIL  loadFile: %s\n", error.toRawUTF8());
        return 1;
    }
    rig.sampler.setPolyphonyLimit (8);

    // 1 e 2: oito teclas seguradas, uma a uma; depois a nona.
    for (int n = 60; n < 68; ++n)
        rig.run (on ({ n }), 8);
    check (Access::countPlaying (rig.sampler) == 8, "8 vozes tocando com limite 8");
    // Um ataque de 10 ms sobe 1/480 por sample por voz; a referência é esse passo.
    const float jump = rig.run (on ({ 70 }), 1);
    std::printf ("      maior salto no bloco do roubo: %.5f\n", jump);
    check (Access::countPlaying (rig.sampler) == 8, "a 9a nota rouba: continua 8 vozes tocando");
    check (Access::noteStolen (rig.sampler, 60), "a voz roubada e a tecla mais antiga (60)");
    check (jump < 0.03f, "sem clique no roubo (salto < 0.03; corte seco daria ~0.35)");

    // 5: note-off da voz roubada não alonga o fade (release de 1 s na região).
    rig.run (msg (juce::MidiMessage::noteOff (1, 60)), 1);
    rig.run ({}, 2); // ~10 ms
    check (Access::countStolen (rig.sampler) == 0, "voz roubada some em ~10 ms, mesmo com note-off");
    rig.reset();

    // 3: 60..63 só no pedal, 64..67 seguradas; a 9a rouba a 60 (pedal), não a 64.
    rig.run (msg (juce::MidiMessage::controllerEvent (1, 64, 127)), 1);
    for (int n = 64; n < 68; ++n)
        rig.run (on ({ n }), 2);
    for (int n = 60; n < 64; ++n)
    {
        rig.run (on ({ n }), 2);
        rig.run (msg (juce::MidiMessage::noteOff (1, n)), 1);
    }
    rig.run (on ({ 72 }), 1);
    check (Access::noteStolen (rig.sampler, 60) && ! Access::noteStolen (rig.sampler, 64),
           "pedal: rouba a voz so no pedal (60) e poupa a tecla segurada mais antiga (64)");
    rig.run (msg (juce::MidiMessage::controllerEvent (1, 64, 0)), 1);
    rig.reset();

    // 4: 60 em release (sem pedal), 61..67 seguradas e mais novas; a 9a rouba a 60.
    rig.run (on ({ 60 }), 2);
    for (int n = 61; n < 68; ++n)
        rig.run (on ({ n }), 2);
    rig.run (msg (juce::MidiMessage::noteOff (1, 60)), 1);
    rig.run (on ({ 74 }), 1);
    check (Access::noteStolen (rig.sampler, 60), "release: rouba primeiro a voz ja em release");
    check (Access::countPlaying (rig.sampler) == 8, "continua no limite de 8");

    rig.reset();

    // 6: rajada aleatória (semente fixa) com polifonia 8, blocos de tamanhos variados.
    {
        juce::Random random (20261219);
        bool pedal = false;
        for (int step = 0; step < 3000; ++step)
        {
            juce::MidiBuffer m;
            const int events = random.nextInt (4);
            for (int e = 0; e < events; ++e)
            {
                const int note = 36 + random.nextInt (48);
                const int position = random.nextInt (kBlock);
                const int kind = random.nextInt (10);
                if (kind < 5)
                    m.addEvent (juce::MidiMessage::noteOn (1, note, (juce::uint8) (1 + random.nextInt (127))), position);
                else if (kind < 9)
                    m.addEvent (juce::MidiMessage::noteOff (1, note), position);
                else
                {
                    pedal = ! pedal;
                    m.addEvent (juce::MidiMessage::controllerEvent (1, 64, pedal ? 127 : 0), position);
                }
            }
            rig.run (m, 1);
            if (Access::countPlaying (rig.sampler) > 8)
            {
                check (false, "rajada: polifonia passou de 8");
                break;
            }
        }
        juce::MidiBuffer allOff;
        for (int note = 0; note < 128; ++note)
            allOff.addEvent (juce::MidiMessage::noteOff (1, note), 0);
        allOff.addEvent (juce::MidiMessage::controllerEvent (1, 64, 0), 0);
        rig.run (allOff, 1);
        rig.run ({}, (int) (2.5 * kRate / kBlock)); // release de 1 s na região
        check (Access::countActive (rig.sampler) == 0, "rajada: soltando teclas e pedal, nenhuma voz presa");
    }

    // 7: troca de instrumento com nota soando; o note-off chega depois da troca.
    rig.run (on ({ 60, 64 }), 4);
    if (! rig.sampler.loadFile (dir.getChildFile ("dc.sfz"), 0, 0, error))
        check (false, "recarregar o instrumento");
    rig.run (msg (juce::MidiMessage::noteOff (1, 60)), 1);
    rig.run ({}, 2);
    check (Access::countActive (rig.sampler) == 0, "troca de instrumento: nenhuma voz presa");
    rig.run (on ({ 67 }), 2);
    check (Access::countPlaying (rig.sampler) == 1, "troca de instrumento: a nota seguinte toca");
    rig.run (msg (juce::MidiMessage::noteOff (1, 67)), 1);
    rig.reset();

    // 8: all-notes-off (CC 123) com o pedal pressionado.
    rig.run (msg (juce::MidiMessage::controllerEvent (1, 64, 127)), 1);
    rig.run (on ({ 60, 62, 64 }), 2);
    rig.run (msg (juce::MidiMessage::allNotesOff (1)), 1);
    rig.run ({}, (int) (2.5 * kRate / kBlock));
    check (Access::countActive (rig.sampler) == 0, "all-notes-off com pedal: nenhuma voz presa");

    // 9: estéreo real.
    {
        Rig stereo;
        stereo.sampler.prepareToPlay (kRate, kBlock);
        if (! stereo.sampler.loadFile (dir.getChildFile ("lr.sfz"), 0, 0, error))
        {
            check (false, "carregar lr.sfz");
        }
        else
        {
            stereo.run (on ({ 60 }), 8);
            const float l = stereo.audio.getSample (0, kBlock - 1);
            const float r = stereo.audio.getSample (1, kBlock - 1);
            std::printf ("      estereo: L=%.4f R=%.4f\n", l, r);
            check (l > 0.3f && std::abs (r) < 0.001f, "estereo: o canal L do sample sai so na esquerda");

            stereo.reset();
            stereo.sampler.setStereoPlayback (false);
            stereo.run (on ({ 60 }), 8);
            const float ml = stereo.audio.getSample (0, kBlock - 1);
            const float mr = stereo.audio.getSample (1, kBlock - 1);
            std::printf ("      mono (opcao desligada): L=%.4f R=%.4f\n", ml, mr);
            check (std::abs (ml - mr) < 0.0001f && ml > 0.1f, "estereo desligado: L+R em mono (como antes)");
        }
    }

    // 10: sampler vazio (criado sem arquivo) e o estado lido na troca de VST.
    {
        preseter::SamplerProcessor empty;
        juce::MemoryBlock state;
        empty.getStateInformation (state);
        check (state.getSize() > 0, "sampler vazio: getStateInformation nao derruba e devolve o estado");
    }

    // 11: regiões por CC, release e on_locc.
    {
        Rig cc;
        cc.sampler.prepareToPlay (kRate, kBlock);
        if (! cc.sampler.loadFile (dir.getChildFile ("cc.sfz"), 0, 0, error))
        {
            check (false, "carregar cc.sfz");
        }
        else
        {
            const auto ccMsg = [] (int n, int v) { return msg (juce::MidiMessage::controllerEvent (1, n, v)); };
            const auto tail = (int) (0.1 * kRate / kBlock);

            // Sampler comum: nada disso toca (comportamento de sempre).
            cc.run (ccMsg (20, 64), 1);
            cc.run (on ({ 62 }), 2);
            check (Access::countActive (cc.sampler) == 0, "comum: regiao por CC fica muda");
            cc.run (msg (juce::MidiMessage::noteOff (1, 62)), 1);
            cc.run (on ({ 60 }), 2);
            cc.run (msg (juce::MidiMessage::noteOff (1, 60)), tail);
            check (Access::countActive (cc.sampler) == 0, "comum: trigger=release nao toca");
            cc.run (ccMsg (64, 127), 2);
            check (Access::countActive (cc.sampler) == 0, "comum: on_locc64 nao toca");
            cc.run (ccMsg (64, 0), 1);
            cc.reset();

            cc.sampler.setExtendedSfz (true);
            cc.run (ccMsg (20, 0), 1);
            cc.run (on ({ 62 }), 2);
            check (Access::countActive (cc.sampler) == 0, "completo: CC20 = 0 deixa a regiao muda (locc20=1)");
            cc.run (msg (juce::MidiMessage::noteOff (1, 62)), tail);
            cc.run (ccMsg (20, 127), 1);
            cc.run (on ({ 62 }), 2);
            check (Access::countActive (cc.sampler) == 1, "completo: CC20 = 127 toca a regiao");
            cc.run (msg (juce::MidiMessage::noteOff (1, 62)), tail * 3);
            cc.reset();

            cc.run (on ({ 60 }), 2);
            cc.run (msg (juce::MidiMessage::noteOff (1, 60)), tail);
            check (Access::countActive (cc.sampler) == 1, "completo: soltar a tecla dispara o release");
            cc.reset();

            cc.run (ccMsg (64, 127), 2);
            check (Access::countActive (cc.sampler) == 1, "completo: pedal para baixo dispara on_locc64");
            cc.reset();
            cc.run (ccMsg (64, 0), 1);

            cc.run (ccMsg (64, 127), 1);
            cc.reset();
            cc.sampler.setExtendedSfz (true);
            // panicNow solta o pedal no motor: pressiona de novo sem disparar (já em 127).
            cc.run (ccMsg (64, 0), 1);
            cc.run (ccMsg (64, 127), 1);
            cc.reset();
            cc.run (on ({ 60 }), 2);
            cc.run (msg (juce::MidiMessage::noteOff (1, 60)), tail);
            const int held = Access::countActive (cc.sampler);
            cc.run (ccMsg (64, 0), tail);
            const int after = Access::countActive (cc.sampler);
            std::printf ("      pedal: vozes com a tecla solta %d, depois do pedal subir %d\n", held, after);
            check (held >= 1 && after >= 1, "completo: com o pedal, o release so toca quando o pedal sobe");
        }
    }

    dir.deleteRecursively();
    std::printf (failures == 0 ? "\nTodos os testes passaram.\n" : "\n%d falha(s).\n", failures);
    return failures == 0 ? 0 : 1;
}
