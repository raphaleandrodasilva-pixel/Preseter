// Teste offline dos controles do Preseter Zyn: carrega presets reais, move cada
// controle do APVTS aos extremos, renderiza uma nota e mede se o ÁUDIO mudou.
// Uso: preseter-engine --zyn-controls-test <pasta-de-bancos> [saida.json] [n-presets]
#include "../native/ZynFactory.h"
#include "../native/NativeProcessor.h"

#include <juce_audio_processors/juce_audio_processors.h>

#include <cmath>
#include <complex>
#include <cstdio>
#include <vector>

namespace
{
constexpr double kRate = 48000.0;
constexpr int kBlock = 256;

struct Metrics
{
    double rmsDb = -200, peak = 0, centroid = 0, pitch = 0, attackMs = 0, releaseMs = 0;
    double width = 1, amIndex = 0, pitchSpread = 0, centroidSpread = 0, tailAfterOffDb = -200;
    bool finite = true;
};

void fft (std::vector<std::complex<double>>& a)
{
    const size_t n = a.size();
    for (size_t i = 1, j = 0; i < n; ++i)
    {
        size_t bit = n >> 1;
        for (; j & bit; bit >>= 1) j ^= bit;
        j ^= bit;
        if (i < j) std::swap (a[i], a[j]);
    }
    for (size_t len = 2; len <= n; len <<= 1)
    {
        const double ang = -2.0 * juce::MathConstants<double>::pi / (double) len;
        const std::complex<double> wl (std::cos (ang), std::sin (ang));
        for (size_t i = 0; i < n; i += len)
        {
            std::complex<double> w (1);
            for (size_t k = 0; k < len / 2; ++k)
            {
                const auto u = a[i + k], v = a[i + k + len / 2] * w;
                a[i + k] = u + v;
                a[i + k + len / 2] = u - v;
                w *= wl;
            }
        }
    }
}

/** Centroide e pico (com interpolação parabólica) de uma janela mono. */
void spectrum (const std::vector<float>& mono, size_t start, size_t n, double& centroid, double& peakHz)
{
    std::vector<std::complex<double>> a (n);
    for (size_t i = 0; i < n; ++i)
    {
        const double w = 0.5 - 0.5 * std::cos (2.0 * juce::MathConstants<double>::pi * (double) i / (double) n);
        a[i] = (start + i < mono.size() ? (double) mono[start + i] : 0.0) * w;
    }
    fft (a);
    double num = 0, den = 0, best = 0;
    size_t bi = 1;
    for (size_t k = 1; k < n / 2; ++k)
    {
        const double f = (double) k * kRate / (double) n;
        const double m = std::abs (a[k]);
        if (f < 12000.0) { num += f * m; den += m; }
        if (f > 30.0 && f < 4000.0 && m > best) { best = m; bi = k; }
    }
    centroid = den > 0 ? num / den : 0;
    const double y0 = std::abs (a[bi - 1]), y1 = std::abs (a[bi]), y2 = std::abs (a[bi + 1]);
    const double d = (y0 - 2 * y1 + y2) != 0 ? 0.5 * (y0 - y2) / (y0 - 2 * y1 + y2) : 0;
    peakHz = ((double) bi + d) * kRate / (double) n;
}

Metrics measure (const std::vector<float>& L, const std::vector<float>& R, size_t offAt)
{
    Metrics m;
    std::vector<float> mono (L.size());
    double sl = 0, sr = 0, slr = 0;
    for (size_t i = 0; i < L.size(); ++i)
    {
        if (! std::isfinite (L[i]) || ! std::isfinite (R[i])) { m.finite = false; return m; }
        mono[i] = 0.5f * (L[i] + R[i]);
        m.peak = std::max (m.peak, (double) std::max (std::abs (L[i]), std::abs (R[i])));
    }
    // envelope por janelas de 5 ms
    const size_t w = (size_t) (kRate * 0.005);
    std::vector<double> env;
    for (size_t i = 0; i + w <= mono.size(); i += w)
    {
        double s = 0;
        for (size_t k = 0; k < w; ++k) s += (double) mono[i + k] * mono[i + k];
        env.push_back (std::sqrt (s / (double) w));
    }
    const size_t offW = offAt / w;
    // steady: 0.5 s antes do note-off
    const size_t sFrom = offW > 100 ? offW - 100 : 0;
    double sum = 0, sum2 = 0, cnt = 0, envPeak = 0;
    for (size_t i = sFrom; i < offW && i < env.size(); ++i) { sum += env[i]; sum2 += env[i] * env[i]; ++cnt; }
    for (size_t i = 0; i < offW && i < env.size(); ++i) envPeak = std::max (envPeak, env[i]);
    const double mean = cnt ? sum / cnt : 0;
    m.rmsDb = 20.0 * std::log10 (std::max (1e-9, mean));
    m.amIndex = mean > 1e-9 && cnt ? std::sqrt (std::max (0.0, sum2 / cnt - mean * mean)) / mean : 0;
    for (size_t i = 0; i < env.size() && i < offW; ++i)
        if (env[i] >= 0.5 * envPeak) { m.attackMs = (double) i * 5.0; break; }
    const double ref = mean;
    m.releaseMs = 0;
    for (size_t i = offW; i < env.size(); ++i)
        if (env[i] < ref * 0.01) { m.releaseMs = (double) (i - offW) * 5.0; break; }
    if (m.releaseMs == 0 && offW < env.size()) m.releaseMs = (double) (env.size() - offW) * 5.0;
    m.tailAfterOffDb = 20.0 * std::log10 (std::max (1e-9, env.size() > offW + 40 ? env[offW + 40] : 0.0));
    for (size_t i = (size_t) (kRate * 0.3); i < offAt && i < L.size(); ++i)
    { sl += (double) L[i] * L[i]; sr += (double) R[i] * R[i]; slr += (double) L[i] * R[i]; }
    m.width = (sl > 0 && sr > 0) ? slr / std::sqrt (sl * sr) : 1.0;
    // espectro em 0.4..1.4 s (1 s); variação em 8 janelas de 0.125 s
    const size_t big = 65536;
    double c, p;
    spectrum (mono, (size_t) (kRate * 0.3), big, c, p);
    m.centroid = c; m.pitch = p;
    std::vector<double> ps, cs;
    for (int k = 0; k < 8; ++k)
    {
        spectrum (mono, (size_t) (kRate * (0.3 + 0.125 * k)), 8192, c, p);
        ps.push_back (p); cs.push_back (c);
    }
    auto sd = [] (const std::vector<double>& v) {
        double a = 0; for (auto x : v) a += x; a /= (double) v.size();
        double s = 0; for (auto x : v) s += (x - a) * (x - a);
        return std::sqrt (s / (double) v.size()) / std::max (1.0, a); };
    m.pitchSpread = sd (ps); m.centroidSpread = sd (cs);
    return m;
}

struct Rig
{
    std::unique_ptr<juce::AudioProcessor> zyn;
    juce::AudioBuffer<float> buf { 2, kBlock };

    /** Renderiza `seconds`; midiAt(blockStartSample) pode adicionar eventos. */
    template <typename F>
    void render (std::vector<float>& L, std::vector<float>& R, double seconds, F midiAt)
    {
        const size_t total = (size_t) (seconds * kRate) / kBlock * kBlock;
        L.assign (total, 0.f); R.assign (total, 0.f);
        for (size_t pos = 0; pos < total; pos += kBlock)
        {
            juce::MidiBuffer midi;
            midiAt (pos, midi);
            buf.clear();
            zyn->processBlock (buf, midi);
            std::copy (buf.getReadPointer (0), buf.getReadPointer (0) + kBlock, L.begin() + (long) pos);
            std::copy (buf.getReadPointer (1), buf.getReadPointer (1) + kBlock, R.begin() + (long) pos);
        }
    }

    /** Acorde de 6 notas: nível estável. */
    double chordDb()
    {
        std::vector<float> L, R;
        render (L, R, 2.0, [&] (size_t pos, juce::MidiBuffer& m) {
            if (pos == 0) for (int n : { 48, 55, 60, 64, 67, 72 }) m.addEvent (juce::MidiMessage::noteOn (1, n, (juce::uint8) 100), 1);
            if (pos == (size_t) (kRate * 1.5) / kBlock * kBlock) m.addEvent (juce::MidiMessage::allNotesOff (1), 0); });
        double s2 = 0; size_t a = (size_t) (kRate * 1.0), b = (size_t) (kRate * 1.45);
        for (size_t i = a; i < b; ++i) s2 += 0.5 * ((double) L[i] * L[i] + (double) R[i] * R[i]);
        std::vector<float> x, y;
        render (x, y, 0.4, [&] (size_t pos, juce::MidiBuffer& m) { if (pos == 0) m.addEvent (juce::MidiMessage::allSoundOff (1), 0); });
        return 10.0 * std::log10 (std::max (1e-12, s2 / (double) (b - a)));
    }

    /** Medição curta da varredura (U7): só o suficiente para achar silêncio/pico. */
    Metrics shortNote()
    {
        std::vector<float> L, R;
        const size_t off = (size_t) (kRate * 1.0) / kBlock * kBlock;
        render (L, R, 1.2, [&] (size_t pos, juce::MidiBuffer& m) {
            if (pos == 0) m.addEvent (juce::MidiMessage::noteOn (1, 60, (juce::uint8) 100), 1);
            if (pos == off) m.addEvent (juce::MidiMessage::noteOff (1, 60), 0); });
        auto r = measure (L, R, off);
        std::vector<float> a, b;
        render (a, b, 0.2, [&] (size_t pos, juce::MidiBuffer& m) {
            if (pos == 0) { m.addEvent (juce::MidiMessage::controllerEvent (1, 64, 0), 0);
                            m.addEvent (juce::MidiMessage::allSoundOff (1), 0); }});
        return r;
    }

    Metrics shortChord()
    {
        std::vector<float> L, R;
        const size_t off = (size_t) (kRate * 0.9) / kBlock * kBlock;
        render (L, R, 1.1, [&] (size_t pos, juce::MidiBuffer& m) {
            if (pos == 0) for (int n : { 48, 55, 60, 64, 67, 72 }) m.addEvent (juce::MidiMessage::noteOn (1, n, (juce::uint8) 100), 1);
            if (pos == off) m.addEvent (juce::MidiMessage::allNotesOff (1), 0); });
        auto r = measure (L, R, off);
        std::vector<float> a, b;
        render (a, b, 0.2, [&] (size_t pos, juce::MidiBuffer& m) {
            if (pos == 0) { m.addEvent (juce::MidiMessage::controllerEvent (1, 64, 0), 0);
                            m.addEvent (juce::MidiMessage::allSoundOff (1), 0); }});
        return r;
    }

    /** Acorde de 6 notas com métricas completas (pico, etc.) para a varredura. */
    Metrics chord()
    {
        std::vector<float> L, R;
        const size_t off = (size_t) (kRate * 1.5) / kBlock * kBlock;
        render (L, R, 1.9, [&] (size_t pos, juce::MidiBuffer& m) {
            if (pos == 0) for (int n : { 48, 55, 60, 64, 67, 72 }) m.addEvent (juce::MidiMessage::noteOn (1, n, (juce::uint8) 100), 1);
            if (pos == off) m.addEvent (juce::MidiMessage::allNotesOff (1), 0); });
        auto r = measure (L, R, off);
        std::vector<float> a, b;
        render (a, b, 0.4, [&] (size_t pos, juce::MidiBuffer& m) {
            if (pos == 0) { m.addEvent (juce::MidiMessage::controllerEvent (1, 64, 0), 0);
                            m.addEvent (juce::MidiMessage::allSoundOff (1), 0); }});
        return r;
    }

    /** Resultado do teste de legato (U6): pitch cedo/tarde e queda do envelope. */
    struct LegatoProbe
    {
        double hzEarly = 0;  // 30 ms depois da 2ª nota
        double hzLate = 0;   // 400 ms depois (release da 1ª já passou)
        double dipDb = 0;    // mínima do envelope após a 2ª nota vs. antes dela
    };

    LegatoProbe legatoProbe()
    {
        std::vector<float> L, R;
        const size_t second = (size_t) (kRate * 0.6) / kBlock * kBlock;
        render (L, R, 1.6, [&] (size_t pos, juce::MidiBuffer& m) {
            if (pos == 0) m.addEvent (juce::MidiMessage::noteOn (1, 60, (juce::uint8) 100), 1);
            if (pos == second) m.addEvent (juce::MidiMessage::noteOn (1, 72, (juce::uint8) 100), 1); });

        std::vector<float> mono (L.size());
        for (size_t i = 0; i < L.size(); ++i) mono[i] = 0.5f * (L[i] + R[i]);

        double c, hzEarly, hzLate;
        spectrum (mono, second + (size_t) (kRate * 0.03), 4096, c, hzEarly);
        spectrum (mono, second + (size_t) (kRate * 0.4), 4096, c, hzLate);

        const size_t w = (size_t) (kRate * 0.005);
        const auto level = [&] (size_t start)
        {
            double sum = 0;
            for (size_t k = 0; k < w && start + k < mono.size(); ++k) sum += (double) mono[start + k] * mono[start + k];
            return std::sqrt (sum / (double) w);
        };

        double before = 0;
        int countBefore = 0;
        for (size_t i = second > (size_t) (kRate * 0.15) ? second - (size_t) (kRate * 0.15) : 0;
             i + w <= second; i += w)
        { before += level (i); ++countBefore; }
        before = countBefore > 0 ? before / (double) countBefore : 0;

        double minAfter = 1.0e9;
        for (size_t i = second; i + w <= second + (size_t) (kRate * 0.15); i += w)
            minAfter = std::min (minAfter, level (i));

        LegatoProbe out;
        out.hzEarly = hzEarly;
        out.hzLate = hzLate;
        out.dipDb = 20.0 * std::log10 (std::max (1e-9, minAfter) / std::max (1e-9, before));
        return out;
    }

    /** Duas notas ligadas (60 depois 72 sem soltar): frequência logo depois da 2ª. */
    double glideHz()
    {
        std::vector<float> L, R;
        const size_t second = (size_t) (kRate * 0.6) / kBlock * kBlock;
        render (L, R, 1.2, [&] (size_t pos, juce::MidiBuffer& m) {
            if (pos == 0) m.addEvent (juce::MidiMessage::noteOn (1, 60, (juce::uint8) 100), 1);
            if (pos == second) m.addEvent (juce::MidiMessage::noteOn (1, 72, (juce::uint8) 100), 1); });
        std::vector<float> mono (L.size());
        for (size_t i = 0; i < L.size(); ++i) mono[i] = 0.5f * (L[i] + R[i]);
        double c, hz;
        spectrum (mono, second + (size_t) (kRate * 0.03), 4096, c, hz);
        std::vector<float> x, y;
        render (x, y, 0.4, [&] (size_t pos, juce::MidiBuffer& m) { if (pos == 0) m.addEvent (juce::MidiMessage::allSoundOff (1), 0); });
        return hz;
    }

    Metrics playNote (bool sustainPedal = false, int pitchBend = -1, int ccNum = -1, int ccVal = 0,
                      int ccNum2 = -1, int ccVal2 = 0)
    {
        std::vector<float> L, R;
        const size_t on = 0, off = (size_t) (kRate * 1.4) / kBlock * kBlock;
        render (L, R, 2.6, [&] (size_t pos, juce::MidiBuffer& m)
        {
            if (pos == on)
            {
                if (ccNum >= 0) m.addEvent (juce::MidiMessage::controllerEvent (1, ccNum, ccVal), 0);
                if (ccNum2 >= 0) m.addEvent (juce::MidiMessage::controllerEvent (1, ccNum2, ccVal2), 0);
                if (sustainPedal) m.addEvent (juce::MidiMessage::controllerEvent (1, 64, 127), 0);
                if (pitchBend >= 0) m.addEvent (juce::MidiMessage::pitchWheel (1, pitchBend), 0);
                m.addEvent (juce::MidiMessage::noteOn (1, 60, (juce::uint8) 100), 1);
            }
            if (pos == off) m.addEvent (juce::MidiMessage::noteOff (1, 60), 0);
        });
        auto r = measure (L, R, off);
        // flush: solta tudo e deixa morrer
        std::vector<float> a, b;
        render (a, b, 0.5, [&] (size_t pos, juce::MidiBuffer& m) {
            if (pos == 0) { m.addEvent (juce::MidiMessage::controllerEvent (1, 64, 0), 0);
                            m.addEvent (juce::MidiMessage::allNotesOff (1), 0);
                            m.addEvent (juce::MidiMessage::allSoundOff (1), 0);
                            m.addEvent (juce::MidiMessage::pitchWheel (1, 8192), 0); }});
        return r;
    }
};

juce::String json (const Metrics& m)
{
    return "{\"rmsDb\":" + juce::String (m.rmsDb, 2) + ",\"peak\":" + juce::String (m.peak, 3)
         + ",\"centroid\":" + juce::String (m.centroid, 1) + ",\"pitch\":" + juce::String (m.pitch, 2)
         + ",\"attackMs\":" + juce::String (m.attackMs, 1) + ",\"releaseMs\":" + juce::String (m.releaseMs, 1)
         + ",\"width\":" + juce::String (m.width, 3) + ",\"am\":" + juce::String (m.amIndex, 4)
         + ",\"pitchSpread\":" + juce::String (m.pitchSpread, 5) + ",\"centroidSpread\":" + juce::String (m.centroidSpread, 4)
         + ",\"tailDb\":" + juce::String (m.tailAfterOffDb, 1) + ",\"finite\":" + (m.finite ? "true" : "false") + "}";
}

Metrics gNoise;

/** O que mudou de forma audível, acima do ruído do próprio preset? */
juce::String diff (const Metrics& a, const Metrics& b)
{
    const auto& n = gNoise;
    juce::StringArray out;
    if (std::abs (a.rmsDb - b.rmsDb) > std::max (0.5, 2.5 * n.rmsDb) && (a.rmsDb > -80 || b.rmsDb > -80)) out.add ("nivel");
    if (a.centroid > 0 && std::abs (a.centroid - b.centroid) > std::max (0.03 * a.centroid, 2.5 * n.centroid)) out.add ("brilho");
    if (a.pitch > 0 && std::abs (1200.0 * std::log2 (std::max (1.0, b.pitch) / a.pitch)) > std::max (3.0, 2.5 * n.pitch)) out.add ("afinacao");
    if (std::abs (a.attackMs - b.attackMs) > std::max ({ 5.0, 0.15 * a.attackMs, 2.5 * n.attackMs })) out.add ("ataque");
    if (std::abs (a.releaseMs - b.releaseMs) > std::max ({ 30.0, 0.15 * a.releaseMs, 2.5 * n.releaseMs })) out.add ("release");
    if (std::abs (a.width - b.width) > std::max (0.05, 2.5 * n.width)) out.add ("largura");
    if (std::abs (a.amIndex - b.amIndex) > std::max (0.02, 2.5 * n.amIndex)) out.add ("modulacao_amp");
    if (std::abs (a.pitchSpread - b.pitchSpread) > std::max (0.0015, 2.5 * n.pitchSpread)) out.add ("modulacao_pitch");
    if (std::abs (a.centroidSpread - b.centroidSpread) > std::max (0.01, 2.5 * n.centroidSpread)) out.add ("modulacao_filtro");
    if (std::abs (a.tailAfterOffDb - b.tailAfterOffDb) > std::max (3.0, 2.5 * n.tailAfterOffDb)) out.add ("cauda");
    return out.joinIntoString ("+");
}
} // namespace

int runZynControlsTest (const juce::StringArray& args)
{
    // Sem buffer: se o teste cair, o log até a queda não se perde.
    std::setvbuf (stdout, nullptr, _IONBF, 0);

    const auto banks = args.size() > 0 ? args[0] : juce::String();
    const auto outPath = args.size() > 1 ? args[1] : juce::String ("zyn-controls.json");
    const int wanted = args.size() > 2 ? args[2].getIntValue() : 8;

    Rig rig;
    rig.zyn = preseter::native::createZyn();
    preseter::native::setZynBankDirs (rig.zyn.get(), banks, banks + "/__user_vazio__");
    const int count = rig.zyn->getNumPrograms();
    std::printf ("programas: %d\n", count);
    if (count < 10) return 2;

    juce::String report = "{\"presets\":[";
    std::vector<juce::AudioProcessorParameter*> params;
    auto refreshParams = [&] { params.clear(); for (auto* q : rig.zyn->getParameters()) params.push_back (q); };
    refreshParams();
    std::printf ("parametros: %d\n", (int) params.size());

    auto loadProgram = [&] (int idx)
    {
        // instância nova a cada carga: nada herdado do teste anterior
        rig.zyn = preseter::native::createZyn();
        preseter::native::setZynBankDirs (rig.zyn.get(), banks, banks + "/__user_vazio__");
        refreshParams();
        rig.zyn->setRateAndBufferSizeDetails (kRate, kBlock);
        rig.zyn->prepareToPlay (kRate, kBlock);
        rig.zyn->setCurrentProgram (idx);
        rig.zyn->prepareToPlay (kRate, kBlock);
        for (auto* p : params) p->setValueNotifyingHost (p->getDefaultValue());
        rig.playNote();
    };
    /** Acumula no piso de ruído o que mudou entre duas medições do mesmo preset. */
    auto addNoise = [&] (const Metrics& base, const Metrics& r)
    {
        gNoise.rmsDb = std::max (gNoise.rmsDb, std::abs (r.rmsDb - base.rmsDb));
        gNoise.centroid = std::max (gNoise.centroid, std::abs (r.centroid - base.centroid));
        gNoise.pitch = std::max (gNoise.pitch, std::abs (1200.0 * std::log2 (std::max (1.0, r.pitch) / std::max (1.0, base.pitch))));
        gNoise.attackMs = std::max (gNoise.attackMs, std::abs (r.attackMs - base.attackMs));
        gNoise.releaseMs = std::max (gNoise.releaseMs, std::abs (r.releaseMs - base.releaseMs));
        gNoise.width = std::max (gNoise.width, std::abs (r.width - base.width));
        gNoise.amIndex = std::max (gNoise.amIndex, std::abs (r.amIndex - base.amIndex));
        gNoise.pitchSpread = std::max (gNoise.pitchSpread, std::abs (r.pitchSpread - base.pitchSpread));
        gNoise.centroidSpread = std::max (gNoise.centroidSpread, std::abs (r.centroidSpread - base.centroidSpread));
        gNoise.tailAfterOffDb = std::max (gNoise.tailAfterOffDb, std::abs (r.tailAfterOffDb - base.tailAfterOffDb));
    };

    auto calibrate = [&] (int idx, const Metrics& base)
    {
        juce::ignoreUnused (idx);
        gNoise = Metrics();
        // Piso de ruído medido na MESMA instância: o Zyn usa relógio absoluto nos
        // LFOs, então duas instâncias do mesmo preset não começam em fase igual.
        // Comparações entre instâncias diferentes não são confiáveis; por isso o
        // teste mede tudo na mesma instância e a restauração usa o estado do Part.
        for (int k = 0; k < 3; ++k)
            addNoise (base, rig.playNote());
    };

    // Varredura de todos os presets (U7): o preset abre audível, sem estourar e
    // sem NaN. Não calibra nada nem mede controles — roda em ~1 s por preset.
    if (args.size() > 3 && args[3] == "scan")
    {
        juce::String scanReport = "{\"presets\":[";
        bool first = true;
        int silentCount = 0, clippedCount = 0, nonFiniteCount = 0;
        for (int idx = 0; idx < count; ++idx)
        {
            loadProgram (idx);
            const auto note = rig.shortNote();
            const auto chord = rig.shortChord();
            const bool silent = note.rmsDb < -60 && chord.rmsDb < -60;
            const double peak = std::max (note.peak, chord.peak);
            const bool clipped = peak > 0.999;
            const bool good = note.finite && chord.finite;
            if (silent) ++silentCount;
            if (clipped) ++clippedCount;
            if (! good) ++nonFiniteCount;

            if (! first) scanReport << ",";
            first = false;
            scanReport << "{\"index\":" << idx
                       << ",\"name\":\"" << rig.zyn->getProgramName (idx).replace ("\"", "'") << "\""
                       << ",\"noteDb\":" << juce::String (note.rmsDb, 1)
                       << ",\"chordDb\":" << juce::String (chord.rmsDb, 1)
                       << ",\"peak\":" << juce::String (peak, 3)
                       << ",\"silent\":" << (silent ? "true" : "false")
                       << ",\"clipped\":" << (clipped ? "true" : "false")
                       << ",\"finite\":" << (good ? "true" : "false") << "}";

            if (idx % 100 == 0) std::printf ("%d/%d...\n", idx, count);
        }
        scanReport << "]}";
        juce::File (outPath).replaceWithText (scanReport);
        std::printf ("scan: %d presets | %d silenciosos | %d estourando | %d NaN -> %s\n",
                     count, silentCount, clippedCount, nonFiniteCount, outPath.toRawUTF8());
        return 0;
    }

    // só presets estáveis (o mesmo preset tocado de novo soa igual), espalhados pelos bancos
    std::vector<int> chosen;
    const int stepC = std::max (1, count / (wanted * 6));
    for (int idx = stepC / 2; idx < count && (int) chosen.size() < wanted; idx += stepC)
    {
        loadProgram (idx);
        const auto b = rig.playNote();
        if (b.rmsDb < -60) continue;
        calibrate (idx, b);
        const bool stable = gNoise.rmsDb < 1.2 && gNoise.pitch < 15.0
                            && gNoise.centroid < 0.08 * std::max (1.0, b.centroid);
        if (stable)
            chosen.push_back (idx);
        else
            std::printf ("  ignorado %d %s: ruido rms %.2f dB, pitch %.1f ct, cent %.0f Hz\n",
                         idx, rig.zyn->getProgramName (idx).toRawUTF8(), gNoise.rmsDb, gNoise.pitch,
                         gNoise.centroid);
    }
    std::printf ("presets estaveis escolhidos: %d\n", (int) chosen.size());

    if (args.size() > 3 && args[3] == "fxstress")
    {
        loadProgram (chosen.empty() ? 100 : chosen[0]);
        auto setInt = [&] (const char* nm, int v)
        {
            for (auto* q : params)
                if (q->getName (64) == nm)
                    if (auto* ap = dynamic_cast<juce::AudioParameterInt*> (q)) { *ap = v; return; }
        };
        int silent = 0;
        // Pior caso do pool: volume alto e o 3º parâmetro no máximo (Echo/Reverse
        // alocam buffers pelo tempo do delay).
        for (int i = 0; i < 300; ++i)
        {
            setInt ("FX1 Type", 1 + (i % 10)); setInt ("FX2 Type", 1 + ((i + 3) % 10)); setInt ("FX3 Type", 1 + ((i + 6) % 10));
            for (int fx = 1; fx <= 3; ++fx)
            {
                setInt (("FX" + juce::String (fx) + " P1").toRawUTF8(), 100);
                setInt (("FX" + juce::String (fx) + " P2").toRawUTF8(), 64);
                setInt (("FX" + juce::String (fx) + " P3").toRawUTF8(), 127);
            }
            const auto r = rig.playNote();
            if (r.rmsDb < -80) ++silent;
            if (i % 25 == 0) std::printf ("troca %3d: %.1f dB (silencios ate agora: %d)\n", i, r.rmsDb, silent);
        }
        const auto diag = preseter::native::describeZynDiagnostics (rig.zyn.get());
        std::printf ("fim: %d silencios em 300 trocas de tipo; pool %s bytes, falhas de alocacao: %s\n",
                     silent,
                     diag.getProperty ("arenaBytes", 0).toString().toRawUTF8(),
                     diag.getProperty ("allocFailures", 0).toString().toRawUTF8());
        return 0;
    }

    if (args.size() > 3 && args[3] == "engines")
    {
        // U5: o painel esmaece motor ausente. Aqui só conferimos a presença.
        for (int idx : chosen)
        {
            loadProgram (idx);
            const auto engines = preseter::native::describeZynEngines (rig.zyn.get());
            std::printf ("[%d] %s  ad=%d sub=%d pad=%d\n", idx,
                         rig.zyn->getProgramName (idx).toRawUTF8(),
                         (int) engines["ad"], (int) engines["sub"], (int) engines["pad"]);
        }
        return 0;
    }

    if (args.size() > 3 && args[3] == "restore")
    {
        // Mexer no controle e VOLTAR ao neutro: o som e o estado do Part precisam
        // voltar ao do preset. O estado (describeZynMacroState) é determinístico;
        // o áudio é registrado como confirmação (pode variar com LFO/instância).
        const char* names[] = { "Vibrato Depth", "Vibrato Rate", "Filter LFO Depth", "Filter LFO Rate", "Tremolo Depth",
                                "Tremolo Rate", "Stereo Width", "Detune", "Filter Env Amount", "Amp Attack", "Amp Release",
                                "Amp Sustain", "Cutoff", "Resonance", "AD Volume", "AD Engine", "SUB Engine", "FX1 Type",
                                "AD Filter Cutoff", "AD Filter Q", "AD Filter Type", "AD Filter Category", "AD Filter Stages",
                                "AD Punch Strength", "AD Punch Time", "AD Punch Stretch", "AD Punch Velocity",
                                "SUB Filter Enabled", "SUB Filter Cutoff", "SUB Filter Q", "SUB Filter Type",
                                "PAD Filter Cutoff", "PAD Filter Q", "PAD Filter Type",
                                "AD Waveform", "AD Wave Shape", "SUB Stages", "SUB Bandwidth",
                                "SUB Magnitude Type", "SUB Bandwidth Stretch",
                                "PAD Bandwidth", "PAD Bandwidth Scale", "PAD Profile",
                                "AD Amp Attack", "AD Amp Decay", "AD Amp Sustain", "AD Amp Release",
                                "AD Filter Amount", "SUB Amp Attack", "SUB Amp Decay", "SUB Amp Sustain",
                                "SUB Amp Release", "SUB Filter Amount", "PAD Amp Attack", "PAD Amp Decay",
                                "PAD Amp Sustain", "PAD Amp Release", "PAD Filter Amount",
                                "Vibrato Wave", "Filter LFO Wave", "Tremolo Wave",
                                "AD Unison Size", "AD Unison Detune", "AD Unison Stereo" };

        // O PAD regera as tabelas num reload: a thread de áudio pede o reload
        // ao soltar as teclas e o worker o executa. Aqui esperamos a carga.
        const auto loadsNow = [&]
        {
            return (int) preseter::native::describeZynDiagnostics (rig.zyn.get())
                .getProperty ("loadCount", 0);
        };
        const auto settle = [&] (const juce::String& nm, int loadsBefore, bool valueChanged)
        {
            if (! valueChanged)
                return;
            if (nm != "PAD Bandwidth" && nm != "PAD Bandwidth Scale" && nm != "PAD Profile")
                return;
            for (int t = 0; t < 400 && loadsNow() <= loadsBefore; ++t)
                juce::Thread::sleep (25);
            if (loadsNow() <= loadsBefore)
                std::printf ("   [settle %s] sem reload (loads=%d)\n", nm.toRawUTF8(), loadsNow());
        };

        juce::String report = "{\"presets\":[";
        bool firstPreset = true;
        int failed = 0, checked = 0;

        for (int idx : chosen)
        {
            const auto programName = rig.zyn->getProgramName (idx);
            std::printf ("\n[%d] %s\n", idx, programName.toRawUTF8());

            // Base de comparação: o mesmo caminho de carga, sem tocar em nada.
            loadProgram (idx);
            calibrate (idx, rig.playNote());

            if (! firstPreset) report << ",";
            firstPreset = false;
            report << "{\"index\":" << idx << ",\"name\":\"" << programName.replace ("\"", "'") << "\",\"checks\":[";
            bool firstCheck = true;

            for (auto* nm : names)
                for (int side = 0; side < 2; ++side)
                {
                    // A busca pelo parâmetro tem de ser DEPOIS do load: o preset
                    // novo tem outros objetos de parâmetro (o ponteiro antigo é lixo).
                    loadProgram (idx);
                    juce::AudioProcessorParameter* q = nullptr;
                    for (auto* c : params) if (c->getName (64) == nm) q = c;
                    if (q == nullptr) continue;

                    const auto stateBase = juce::JSON::toString (preseter::native::describeZynMacroState (rig.zyn.get()), false);
                    const auto base = rig.playNote();

                    const int loadsBefore = loadsNow();
                    const float before = q->getValue();
                    q->setValueNotifyingHost (side == 0 ? 0.0f : 1.0f);
                    const bool valueChanged = q->getValue() != before;
                    rig.playNote();
                    settle (nm, loadsBefore, valueChanged);
                    const auto stateMoved = juce::JSON::toString (preseter::native::describeZynMacroState (rig.zyn.get()), false);
                    const auto moved = rig.playNote();

                    const int loadsBeforeReset = loadsNow();
                    const float beforeReset = q->getValue();
                    q->setValueNotifyingHost (q->getDefaultValue());
                    const bool resetChanged = q->getValue() != beforeReset;
                    rig.playNote();
                    settle (nm, loadsBeforeReset, resetChanged);
                    const auto stateBack = juce::JSON::toString (preseter::native::describeZynMacroState (rig.zyn.get()), false);
                    const auto back = rig.playNote();

                    const auto dMove = diff (base, moved), dBack = diff (base, back);
                    const bool stateChanged = stateMoved != stateBase;
                    const bool stateRestored = stateBack == stateBase;
                    const bool audioRestored = dBack.isEmpty();

                    // Controle que não age neste preset (mínimo já é o neutro, motor
                    // ausente…) não entra na conta: é o caso da U5, não um bug.
                    if (! stateChanged && dMove.isEmpty())
                        continue;

                    ++checked;
                    if (! stateRestored) ++failed;

                    if (! firstCheck) report << ",";
                    firstCheck = false;
                    report << "{\"control\":\"" << nm << "\",\"side\":\"" << (side == 0 ? "min" : "max")
                           << "\",\"stateChanged\":" << (stateChanged ? "true" : "false")
                           << ",\"stateRestored\":" << (stateRestored ? "true" : "false")
                           << ",\"audioRestored\":" << (audioRestored ? "true" : "false")
                           << ",\"moved\":\"" << dMove << "\",\"back\":\"" << dBack << "\"}";

                    std::printf ("  %-18s %s: mexe=%-28s estado=%s | audio=%s\n",
                                 nm, side == 0 ? "min" : "max",
                                 dMove.isEmpty() ? "-" : dMove.toRawUTF8(),
                                 stateRestored ? "OK" : "NAO RESTAURA",
                                 audioRestored ? "OK" : ("difere: " + dBack).toRawUTF8());
                }

            report << "]}";
        }

        report << "]}";
        juce::File (outPath).replaceWithText (report);
        std::printf ("\nrestore: %d verificacao(oes), %d falha(s) de estado -> %s\n",
                     checked, failed, outPath.toRawUTF8());
        return 0;
    }

    if (args.size() > 3 && args[3] == "program")
    {
        // Trocar de programa precisa devolver os macros ao neutro: o preset novo
        // tem de soar como foi programado, não com os ajustes do anterior.
        auto setByName = [&] (const char* nm, float normalised)
        {
            for (auto* q : params)
                if (q->getName (64) == nm)
                {
                    q->setValueNotifyingHost (juce::jlimit (0.0f, 1.0f, normalised));
                    return;
                }
        };

        int failures = 0, checked = 0;
        for (size_t n = 0; n + 1 < chosen.size(); ++n)
        {
            const int a = chosen[n];
            const int b = chosen[n + 1];
            if (a == b) continue;
            ++checked;

            // Referência: programa B carregado do zero.
            loadProgram (b);
            rig.playNote();
            const auto reference = juce::JSON::toString (preseter::native::describeZynMacroState (rig.zyn.get()), false);

            // Mexe nos macros com o programa A e troca para B.
            loadProgram (a);
            rig.playNote();
            setByName ("Cutoff", 0.1f);
            setByName ("Vibrato Depth", 0.9f);
            setByName ("Stereo Width", 0.25f);
            setByName ("AD Engine", 1.0f);
            setByName ("FX1 Type", 0.6f);
            rig.playNote();
            rig.zyn->setCurrentProgram (b);
            rig.playNote();

            const auto after = juce::JSON::toString (preseter::native::describeZynMacroState (rig.zyn.get()), false);

            juce::StringArray dirty;
            for (auto* q : params)
                if (std::abs (q->getValue() - q->getDefaultValue()) > 1.0e-4f)
                    dirty.add (q->getName (64));

            const bool stateOk = after == reference;
            const bool macrosOk = dirty.isEmpty();
            std::printf ("  [%d -> %d] %-30s estado=%s  macros=%s%s\n",
                         a, b, rig.zyn->getProgramName (b).toRawUTF8(),
                         stateOk ? "OK" : "DIFERENTE",
                         macrosOk ? "OK (neutros)" : "FORA DO PADRAO",
                         macrosOk ? "" : (": " + dirty.joinIntoString (", ")).toRawUTF8());
            if (! stateOk || ! macrosOk) ++failures;
        }
        std::printf ("\nprogramas do Zyn: %d verificacao(oes), %d falha(s)\n", checked, failures);
        return failures == 0 ? 0 : 5;
    }

    if (args.size() > 3 && args[3] == "natives")
    {
        // Mesma regra nos instrumentos internos: mexer, trocar de programa e
        // comparar o vetor de parâmetros com o de uma instância limpa.
        const auto synth2Dir = args.size() > 4 ? args[4] : juce::String();
        const char* ids[] = { "preseter.synth2", "preseter.organ", "preseter.tines", "preseter.reeds",
                              "preseter.piano", "preseter.dx", "preseter.jx", "preseter.dexed" };

        auto paramSource = [] (preseter::native::NativeProcessor& p) -> juce::AudioProcessor&
        {
            if (auto* delegated = p.getParameterProcessor())
                return *delegated;
            return p;
        };
        auto snapshot = [] (juce::AudioProcessor& p)
        {
            std::vector<std::pair<juce::String, float>> rows;
            for (auto* q : p.getParameters())
                rows.emplace_back (q->getName (64), q->getValue());
            return rows;
        };
        auto make = [&] (const juce::String& id) -> std::unique_ptr<preseter::native::NativeProcessor>
        {
            auto p = preseter::native::createNativeProcessor (id);
            if (p == nullptr) return nullptr;
            if (id == "preseter.synth2" && synth2Dir.isNotEmpty())
                p->loadSynth2FactoryPrograms (synth2Dir);
            p->setRateAndBufferSizeDetails (kRate, kBlock);
            p->prepareToPlay (kRate, kBlock);
            return p;
        };

        int failures = 0;
        for (auto* id : ids)
        {
            auto reference = make (id);
            if (reference == nullptr) { std::printf ("  %-16s: nao criou\n", id); ++failures; continue; }
            if (reference->getNumPrograms() < 2)
            {
                std::printf ("  %-16s: %d programa(s) — nada a trocar\n", id, reference->getNumPrograms());
                continue;
            }

            // O que o programa define = parâmetros que mudam entre os programas 0
            // e 1. Parâmetros globais (afinação mestra, bend, mod wheel) ficam de
            // fora: em hardware eles não pertencem à voz.
            reference->setCurrentProgram (0);
            const auto atZero = snapshot (paramSource (*reference));
            reference->setCurrentProgram (1);
            const auto atOne = snapshot (paramSource (*reference));

            auto dirty = make (id);
            dirty->setCurrentProgram (0);
            auto& list = paramSource (*dirty).getParameters();
            for (int i = 0; i < list.size(); i += 3)
                list[i]->setValueNotifyingHost (list[i]->getValue() > 0.5f ? 0.05f : 0.95f);
            dirty->setCurrentProgram (1);
            const auto got = snapshot (paramSource (*dirty));

            juce::StringArray diffs;
            size_t defined = 0;
            const size_t count2 = std::min (atOne.size(), got.size());
            const bool strict = reference->getParameterProcessor() == nullptr;
            for (size_t i = 0; i < count2; ++i)
            {
                const bool programDefines = std::abs (atOne[i].second - atZero[i].second) > 1.0e-4f;
                if (! programDefines && ! strict)
                    continue; // delegado: global do plugin (afinação mestra, bend…)
                if (programDefines)
                    ++defined;
                if (std::abs (atOne[i].second - got[i].second) > 1.0e-4f)
                    diffs.add (atOne[i].first + " " + juce::String (got[i].second, 3)
                               + " (esperado " + juce::String (atOne[i].second, 3) + ")");
            }

            const bool ok = diffs.isEmpty() && defined > 0;
            std::printf ("  %-16s %s (%d parametro(s) do programa)\n", id,
                         ok ? "OK" : "DIFERENTE do programa", (int) defined);
            if (! ok)
            {
                for (int i = 0; i < juce::jmin (6, diffs.size()); ++i)
                    std::printf ("        %s\n", diffs[i].toRawUTF8());
                if (diffs.size() > 6)
                    std::printf ("        ... e %d outro(s)\n", diffs.size() - 6);
                ++failures;
            }
        }
        std::printf ("\nprogramas dos nativos: %d falha(s)\n", failures);
        return failures == 0 ? 0 : 6;
    }

    if (args.size() > 3 && args[3] == "extra")
    {
        auto setInt = [&] (const char* nm, int v)
        {
            for (auto* q : params)
                if (q->getName (64) == nm)
                {
                    auto* ap = dynamic_cast<juce::AudioParameterInt*> (q);
                    if (ap != nullptr) { *ap = v; return true; }
                }
            return false;
        };
        for (int idx : chosen)
        {
            std::printf ("\n[%d] %s\n", idx, rig.zyn->getProgramName (idx).toRawUTF8());
            loadProgram (idx);
            const auto base = rig.playNote();
            calibrate (idx, base);
            std::printf ("  base %.1f dB, ruido %.2f dB\n", base.rmsDb, gNoise.rmsDb);
            // FX1: cada tipo, com P1 (volume) alto
            for (int t = 0; t <= 10; ++t)
            {
                loadProgram (idx);
                setInt ("FX1 Type", t); setInt ("FX1 P1", 100);
                rig.playNote();
                const auto r = rig.playNote();
                std::printf ("  FX1 tipo %2d P1=100 -> %s\n", t, diff (base, r).isEmpty() ? "NADA" : diff (base, r).toRawUTF8());
            }
            // limites de voz
            double v[3];
            const int limits[3] = { 1, 2, 0 };
            for (int k = 0; k < 3; ++k) { loadProgram (idx); setInt ("Voices", limits[k] == 0 ? 32 : limits[k]); rig.playNote(); v[k] = rig.chordDb(); }
            std::printf ("  Voices=1:%.2f dB  Voices=2:%.2f dB  Voices=32:%.2f dB\n", v[0], v[1], v[2]);
            for (int k = 0; k < 3; ++k) { loadProgram (idx); setInt ("Key Limit", limits[k]); rig.playNote(); v[k] = rig.chordDb(); }
            std::printf ("  KeyLimit=1:%.2f dB  KeyLimit=2:%.2f dB  KeyLimit=0:%.2f dB\n", v[0], v[1], v[2]);
            // legato (precisa de Mono) e portamento
            for (int mode = 0; mode < 3; ++mode)
            {
                loadProgram (idx);
                if (mode >= 1) setInt ("Mono", 1);
                if (mode == 1) setInt ("Legato", 1);
                if (mode == 2) { setInt ("Portamento", 1); setInt ("Portamento Time", 110); }
                rig.playNote();
                const auto probe = rig.legatoProbe();
                std::printf ("  %s: Hz 30ms=%.1f / 400ms=%.1f, queda no 2o ataque=%.1f dB%s\n",
                             mode == 0 ? "poli" : mode == 1 ? "Mono+Legato" : "Mono+Portamento t=110",
                             probe.hzEarly, probe.hzLate, probe.dipDb,
                             (mode == 1 && probe.dipDb > -0.5) ? "  [sem reataque]" : "");
            }
        }
        return 0;
    }


    for (int n = 0; n < (int) chosen.size(); ++n)
    {
        const int idx = chosen[(size_t) n];
        loadProgram (idx);
        const auto base = rig.playNote();
        calibrate (idx, base);
        {
        std::printf ("\n[%d] %s  base: %.1f dB, centroide %.0f Hz, pico %.1f Hz, silencio=%s\n", idx,
                     rig.zyn->getProgramName (idx).toRawUTF8(), base.rmsDb, base.centroid, base.pitch,
                     base.rmsDb < -70 ? "SIM" : "nao");
        if (n) report << ",";
        report << "{\"index\":" << idx << ",\"name\":\"" << rig.zyn->getProgramName (idx).replace ("\"", "'")
               << "\",\"base\":" << json (base) << ",\"params\":[";

        bool firstParam = true;
        for (size_t pi = 0; pi < params.size(); ++pi)
        {
            const auto name = params[pi]->getName (64);
            if (name == "PAD Engine") continue; // exige reload: teste à parte

            // U2: mesma instância para base/mín/máx. O `writeMacros` reescreve
            // todos os campos a partir do preset, então não há vazamento de um
            // controle para o outro — e some a variação de fase de LFO entre
            // instâncias diferentes.
            Metrics lo, hi;
            for (int side = 0; side < 2; ++side)
            {
                params[pi]->setValueNotifyingHost (side == 0 ? 0.0f : 1.0f);
                rig.playNote(); // deixa a macro ser aplicada antes de medir
                (side == 0 ? lo : hi) = rig.playNote();
            }
            params[pi]->setValueNotifyingHost (params[pi]->getDefaultValue());
            rig.playNote();

            const auto dLo = diff (base, lo), dHi = diff (base, hi);
            if (! firstParam) report << ",";
            firstParam = false;
            report << "{\"name\":\"" << name << "\",\"lo\":\"" << dLo << "\",\"hi\":\"" << dHi
                   << "\",\"loM\":" << json (lo) << ",\"hiM\":" << json (hi) << "}";
            std::printf ("  %-26s lo:%-30s hi:%s\n", name.toRawUTF8(), dLo.isEmpty() ? "-" : dLo.toRawUTF8(),
                         dHi.isEmpty() ? "-" : dHi.toRawUTF8());
        }
        report << "],\"controllers\":[";

        // --- controladores via MIDI ---
        auto find = [&] (const char* nm) -> juce::AudioProcessorParameter* {
            for (auto* p : params) if (p->getName (64) == nm) return p; return nullptr; };
        auto reset = [&] { loadProgram (idx); };
        struct Case { juce::String label; juce::String d; };
        std::vector<Case> cases;

        // Base local na mesma instância dos casos de CC.
        reset();
        const auto baseCc = rig.playNote();
        cases.push_back ({ "pitch bend maximo (Bend Range padrao 2 st)", diff (baseCc, rig.playNote (false, 16383)) });
        cases.push_back ({ "mod wheel CC1=127", diff (baseCc, rig.playNote (false, -1, 1, 127)) });
        cases.push_back ({ "expressao CC11=20", diff (baseCc, rig.playNote (false, -1, 11, 20)) });
        cases.push_back ({ "volume CC7=30", diff (baseCc, rig.playNote (false, -1, 7, 30)) });
        cases.push_back ({ "cutoff CC74=10", diff (baseCc, rig.playNote (false, -1, 74, 10)) });
        cases.push_back ({ "ressonancia CC71=120", diff (baseCc, rig.playNote (false, -1, 71, 120)) });
        cases.push_back ({ "sustain CC64=127 (cauda apos soltar)", diff (baseCc, rig.playNote (true)) });
        reset();
        if (auto* p = find ("Expression Receive"))
        { const auto b = rig.playNote(); p->setValueNotifyingHost (0.f); rig.playNote();
          cases.push_back ({ "expressao CC11=20 com Receive DESLIGADO (deve igualar base)", diff (b, rig.playNote (false, -1, 11, 20)) }); }
        reset();
        if (auto* p = find ("Sustain Receive"))
        { const auto b = rig.playNote(); p->setValueNotifyingHost (0.f); rig.playNote();
          cases.push_back ({ "sustain com Receive DESLIGADO (deve igualar base)", diff (b, rig.playNote (true)) }); }
        // --- polifonia / glissando / profundidade de CC: comparar lo x hi do próprio controle ---
        auto pairTest = [&] (const char* ctl, const char* what, auto measureFn)
        {
            reset();
            auto* q = find (ctl);
            if (q == nullptr) return;
            double v[2] = { 0, 0 };
            for (int side = 0; side < 2; ++side)
            {
                q->setValueNotifyingHost (side == 0 ? 0.0f : 1.0f);
                rig.playNote();
                v[side] = measureFn();
            }
            q->setValueNotifyingHost (q->getDefaultValue());
            rig.playNote();
            cases.push_back ({ ctl, juce::String (what) + ": lo=" + juce::String (v[0], 2) + " hi=" + juce::String (v[1], 2)
                                    + (std::abs (v[0] - v[1]) > 0.5 ? "  [MUDA]" : "  [IGUAL]") });
        };
        pairTest ("Voices", "acorde de 6 notas (dB)", [&] { return rig.chordDb(); });
        pairTest ("Mono", "acorde de 6 notas (dB)", [&] { return rig.chordDb(); });
        pairTest ("Key Limit", "acorde de 6 notas (dB)", [&] { return rig.chordDb(); });
        pairTest ("Legato", "2a nota ligada: Hz logo apos", [&] { return rig.glideHz(); });
        pairTest ("Portamento", "2a nota ligada: Hz logo apos", [&] { return rig.glideHz(); });
        pairTest ("Bend Range", "pitch bend max: Hz", [&] { return rig.playNote (false, 16383).pitch; });
        pairTest ("Mod Wheel Depth", "mod wheel CC1=127: spread pitch x1000", [&] { return rig.playNote (false, -1, 1, 127).pitchSpread * 1000.0; });
        pairTest ("Filter Cutoff Depth", "CC74=10: brilho Hz", [&] { return rig.playNote (false, -1, 74, 10).centroid; });
        pairTest ("Filter Q Depth", "CC71=120: brilho Hz", [&] { return rig.playNote (false, -1, 71, 120).centroid; });
        pairTest ("Volume Receive", "CC7=30: dB", [&] { return rig.playNote (false, -1, 7, 30).rmsDb; });
        reset();
        if (auto* t = find ("FX1 Type"))
        {
            const auto b = rig.playNote();
            t->setValueNotifyingHost (1.0f); rig.playNote();
            t->setValueNotifyingHost (t->getDefaultValue());
            rig.playNote();
            cases.push_back ({ "FX1 Type: mexer e VOLTAR ao padrao restaura o preset? (deve igualar base)", diff (b, rig.playNote()) });
        }
        reset();
        bool fc = true;
        for (auto& c : cases)
        {
            if (! fc) report << ","; fc = false;
            report << "{\"case\":\"" << c.label.replace ("\"", "'") << "\",\"changed\":\"" << c.d << "\"}";
            std::printf ("  CC/MIDI %-60s -> %s\n", c.label.toRawUTF8(), c.d.isEmpty() ? "NADA" : c.d.toRawUTF8());
        }
        report << "]}";
        }
    }
    report << "]}";
    juce::File (outPath).replaceWithText (report);
    std::printf ("\nrelatorio: %s\n", outPath.toRawUTF8());
    return 0;
}
