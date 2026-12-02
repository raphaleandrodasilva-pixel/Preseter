#pragma once

#include <array>
#include <cstdint>
#include <memory>

namespace preseter
{
namespace native
{
/** Evento MIDI já normalizado (canal 0 = manual superior). */
struct SetBfreeMidiEvent
{
    int samplePosition = 0;
    std::uint8_t data[3] {};
    std::uint8_t size = 0;
};

/**
    Timbre do rotativo (Leslie) do setBfree: vazamento do corneta e os dois
    filtros que moldam o sinal enviado ao horn (o "EQ" do rotativo).
*/
struct SetBfreeRotaryTone
{
    /** `whirl.horn.leak`: 0..1 (0,15 é o padrão do setBfree). */
    float leak = 0.15f;
    /** Tipo de filtro (0 LPF, 1 HPF, 2 BPF0, 3 BPF1, 4 notch, 5 allpass, 6 peaking, 7 low shelf, 8 high shelf). */
    int filterAType = 0;
    float filterAFreq = 4500.0f;
    float filterAQ = 2.7456f;
    float filterAGainDb = -30.0f;
    int filterBType = 7;
    float filterBFreq = 300.0f;
    float filterBQ = 1.0f;
    float filterBGainDb = -30.0f;
};

/**
    Wrapper do DSP original do setBfree (tonegen + vibrato/chorus + preamp +
    reverb + Leslie). Reproduz a mesma ordem de inicialização e de
    processamento do `b_synth/lv2.c` do setBfree.

    Nada aqui implementa síntese própria: todo o áudio vem do código GPL do
    setBfree importado em `engine/third_party/setbfree`.
*/
class SetBfreeOrgan
{
public:
    SetBfreeOrgan();
    ~SetBfreeOrgan();

    SetBfreeOrgan (const SetBfreeOrgan&) = delete;
    SetBfreeOrgan& operator= (const SetBfreeOrgan&) = delete;

    /** Recria o instrumento para a taxa de amostragem informada. */
    void prepare (double sampleRate);
    void release();

    /** Desliga todas as notas sem recriar o instrumento. */
    void panic();

    void setDrawbars (const std::array<int, 9>& values);
    void setPercussion (bool enabled, bool soft, bool fast, bool thirdHarmonic);

    /** 0 = desligado, 1..3 = V1..V3, 4..6 = C1..C3. */
    void setVibrato (int mode);

    /** 0 = parado, 1 = lento, 2 = rápido, 3 = freio. */
    void setLeslie (int mode);

    void setOverdrive (float amount);
    void setReverb (float mix);
    void setKeyClick (float amount);

    /**
        Timbre do rotativo. Pode ser chamado da message thread: os valores vão
        para atomics e são aplicados no começo do próximo bloco de áudio.
    */
    void setRotaryTone (const SetBfreeRotaryTone& tone);

    /**
        Ganho de saída calibrado por valor de overdrive.

        O setBfree varia muito de nível conforme o "character" escolhido
        (a curva de overdrive muda o feedback). Esta tabela normaliza o
        volume percebido, sem tocar no DSP nem no timbre. Valores medidos
        com o teste de nulidade (`--sweep-overdrive`).
    */
    static float outputTrim (float overdriveAmount);

    /** 0..1, aplicado no pedal de expressão (swell) do setBfree. */
    void setVolume (float amount);

    void process (float* left,
                  float* right,
                  int numSamples,
                  const SetBfreeMidiEvent* events,
                  int numEvents);

    /**
        Consome a última velocidade de Leslie recebida por CC1, para a UI
        poder refletir o mod wheel. Retorna -1 quando não há mudança pendente.
    */
    int takePendingLeslieMode();

private:
    struct Impl;
    std::unique_ptr<Impl> impl;
};
} // namespace native
} // namespace preseter
