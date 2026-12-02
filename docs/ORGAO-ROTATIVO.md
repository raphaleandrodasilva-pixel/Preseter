# Preseter Organ — rotativo (vazamento e EQ)

O setBfree expõe dois ajustes de timbre do Leslie que ainda não estavam no
painel: o **vazamento do corneta** (`whirl.horn.leak`) e os **dois filtros que
moldam o sinal enviado ao horn** (`whirl.horn.filter.a/b.*`) — o “EQ” do
rotativo.

## Controles

| Controle | Parâmetro | Faixa | Padrão |
|---|---|---|---|
| Vazamento | `organ_rotary_leak` | 0–100 % | 15 % |
| EQ A: tipo | `organ_horn_eq_a_type` | 0–8 (LPF…high shelf) | LPF |
| EQ A: freq | `organ_horn_eq_a_hz` | 20–8000 Hz | 4500 Hz |
| EQ A: Q | `organ_horn_eq_a_q` | 0,1–6 | 2,7456 |
| EQ A: ganho | `organ_horn_eq_a_gain` | −48…+48 dB | −30 dB |
| EQ B: tipo | `organ_horn_eq_b_type` | 0–8 | Low shelf |
| EQ B: freq | `organ_horn_eq_b_hz` | 20–8000 Hz | 300 Hz |
| EQ B: Q | `organ_horn_eq_b_q` | 0,1–6 | 1,0 |
| EQ B: ganho | `organ_horn_eq_b_gain` | −48…+48 dB | −30 dB |

Os padrões são **os mesmos do setBfree**, então nada muda no som até você girar.

## Como aplica

- A interface grava os valores em atomics (`SetBfreeRotaryTone`); no começo de
  cada bloco de 32 amostras o wrapper aplica só o que mudou, chamando os
  setters originais do setBfree (`isetHornFilterAType`, `fsetHornFilterAFrequency`,
  …`fsetHornFilterBGain`) e escrevendo `whirl->leakLevel`.
- Não precisa recarregar o órgão: o cálculo de `leakage` é feito a cada bloco
  (`leakLevel * hornLevel`), e os filtros recalculam os coeficientes na hora.
- Nada foi reimplementado: tudo vem do código do setBfree já importado.
