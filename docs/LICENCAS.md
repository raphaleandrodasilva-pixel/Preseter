# Licenças e créditos

O Preseter é distribuído sob **AGPL-3.0-or-later** (veja `LICENSE`). Todo o software de
terceiros que roda ou acompanha o aplicativo está listado aqui, com licença e uso. A mesma
lista aparece na janela **Ajuda → Sobre** (fonte: `src/shared/credits.ts`).

## Aplicativo e plataforma

| Projeto | Licença | Uso |
|---|---|---|
| Preseter | AGPL-3.0-or-later | Aplicativo |
| JUCE 8 | AGPL-3.0 ou comercial | Motor de áudio, hospedagem VST3/LV2 e base da interface |
| Electron | MIT | Janela e runtime do aplicativo |
| Chromium | BSD-3-Clause e outras | Dentro do Electron (motor da interface) |
| Node.js | MIT | Dentro do Electron (processo principal) |
| React / React DOM | MIT | Interface |
| electron-updater | MIT | Atualizações automáticas |
| extract-zip | MIT | Importação de presets `.xiz` |
| FFmpeg (`ffmpeg-static`) | GPL-3.0-or-later | Gravação e exportação de áudio |

## Instrumentos nativos

| Projeto | Licença | Uso |
|---|---|---|
| ZynAddSubFX 3.0.7 (Nasca Octavian Paul) | GPL-2.0-or-later | Preseter Zyn (`engine/third_party/zyn`) |
| Mini-XML (mxml) | Apache-2.0 | Leitura dos presets do Zyn |
| rtosc | MIT | Comunicação interna do Zyn |
| TLSF (Matthew Conte) | Domínio público | Alocador de memória do Zyn |
| Dexed (Pascal Gauthier, msfa) | GPL-3.0 | Preseter Dexed (`engine/third_party/dexed`) |
| tuning-library (Surge Synth Team) | MIT | Afinação dentro do Dexed |
| MTS-ESP Client (ODDSound) | MIT | Afinação MTS dentro do Dexed |
| setBfree | GPL-2.0-or-later | Preseter Organ (`engine/third_party/setbfree`) |
| OpenWurli | GPL-3.0-or-later | Preseter Wurly (`engine/third_party/openwurli`) |
| Oxo Synth2 | MIT | Preseter Synth2 (`engine/third_party/oxo-synth2`) |
| MDA ePiano | MIT | Preseter Tines (`engine/third_party/mda-epiano`) |
| MDA Piano | MIT | Preseter Piano (`engine/third_party/mda-piano`) |
| MDA DX10 | MIT | Preseter DX10 (`engine/third_party/mda-dx10`) |
| MDA JX10 | MIT | Preseter JX10 (`engine/third_party/mda-jx10`) |
| MDA common | MIT | Base dos ports MDA (`engine/third_party/mda-common`) |

## Efeitos e hospedagem de plugins

| Projeto | Licença | Uso |
|---|---|---|
| Calf Studio Gear (calfNXT, fork boomshop/calfnxt) | GPL-3.0-or-later | Efeitos Preseter (`vendor/calfnxt`) |
| Guitarix | GPL-3.0-or-later | Efeitos Preseter de guitarra (`vendor/guitarix`) |
| zita-convolver / zita-resampler (Fons Adriaensen) | GPL-3.0-or-later | Dentro do Guitarix |
| FFTW | GPL-2.0-or-later | Dentro do Guitarix |
| LV2 SDK: lilv, serd, sord, sratom | ISC | Hospedagem de plugins LV2 |
| VST3 SDK (Steinberg) | GPL-3.0 / licença Steinberg | Hospedagem de plugins VST3 |
| ASIO SDK (Steinberg) | Licença ASIO (GPL-compatível) | Driver ASIO no Windows |
| Element (Kushview) | GPL-3.0-or-later | Referência de arquitetura de áudio (não distribuído) |

## Bibliotecas de som

| Projeto | Licença | Uso |
|---|---|---|
| MuseScore_General (S. Christian Collins, base FluidR3Mono) | MIT | Pianos, cordas, metais e kit do Preseter Drums |
| Sonatina Symphonic Orchestra (Mattias Westlund) | CC Sampling Plus 1.0 | Cordas, metais e sopros |
| Salamander Grand Piano (Alexander Holm) | CC BY 3.0 | Piano de cauda |
| Meta Open Sound — Meta Piano, Meta Nylon Guitar, Meta Steel Guitar (Meta Creative Audio) | CC0 1.0 | Pianos e violões opcionais da Loja |
| Steinway D-274 / Keppy-Steinway-Piano (KaleidonKep99) | CC BY-SA 4.0 | SoundFont opcional da Loja (download manual) |
| Greg Sullivan E-Pianos — CP80, Pianet T, Wurlitzer EP200 | CC BY 3.0 | Pianos elétricos opcionais da Loja |
| Splendid Grand Piano (AKAI, conversão de kinwie) | Domínio público | Piano acústico opcional da Loja |

As bibliotecas de som são baixadas na primeira execução (menu de configurações) e ficam em
`PreseterSons`, fora do instalador. O texto das licenças acompanha cada pasta de origem.

## Presets e bancos de fábrica

| Projeto | Licença | Uso |
|---|---|---|
| Bancos `.xiz` do ZynAddSubFX | GPL-2.0-or-later | Presets do Preseter Zyn (`vendor/zyn/banks`) |
| Cartuchos ROM do Dexed | GPL-3.0 | Presets do Preseter Dexed |
| Presets de fábrica do Synth2 (Oxo) | MIT | Presets do Preseter Synth2 (`presets/synth2`) |
| Biblioteca Factory 64 | AGPL-3.0-or-later | 64 timbres de fábrica (`libraries/factory-64`) |

## Ferramentas de desenvolvimento

Usadas para construir o Preseter; **não** fazem parte do binário distribuído.

| Projeto | Licença | Uso |
|---|---|---|
| TypeScript | Apache-2.0 | Código do aplicativo |
| Vite | MIT | Build da interface |
| Vitest | MIT | Testes |
| Tailwind CSS | MIT | Estilos |
| electron-builder | MIT | Instaladores |
| CMake, Ninja, MSVC e GCC | Licenças próprias | Compilação do motor |
| Rust (rustc/cargo) | MIT ou Apache-2.0 | Compilação do OpenWurli |

## Onde estão os textos completos

- Instalador Windows: `resources/licenses/` (setBfree, MDA, OpenWurli, Oxo Synth2, calfNXT,
  Guitarix, ZynAddSubFX, mxml, rtosc) e `LICENSE.electron.txt` / `LICENSES.chromium.html` na
  raiz da instalação.
- AppImage/deb: o mesmo conteúdo em `resources/licenses/`.
- Repositório: `engine/third_party/*/UPSTREAM.md` e `vendor/*/UPSTREAM.md` apontam para o
  projeto original, o commit usado e as alterações do porte.
