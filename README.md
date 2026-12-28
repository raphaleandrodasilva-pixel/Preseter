# Preseter

**Software livre de performance ao vivo para músicos.** Organize seus sons em sets e patches, toque no palco com teclado, pedais e controladores MIDI, e carregue VST3/LV2 sem sair do app — inspirado no MainStage e no Gig Performer.

> **Feito para Linux.** A partir da versão 1.5.1 o Preseter é desenvolvido e testado só no Linux (Ubuntu/Debian e derivados, PipeWire ou JACK).

## Telas

### Perform — a tela do show

![Perform](docs/img/perform.png)

Patch list à esquerda, controles do patch no centro, teclado na tela e botões de pânico/troca. Tudo mapeável para MIDI.

### Editar — workspace e mapping

![Editar](docs/img/edit.png)

Monte o layout do patch arrastando controles, edite os channel strips (instrumento, inserts, sends e Master do Patch) e mapeie cada controle para um CC, nota ou pedal. A roda do mouse dá zoom no workspace e **Ajustar** mostra o layout inteiro.

### Layout — editor visual

![Layout](docs/img/layout.png)

Inspetor de controles, paleta de knobs/faders/pads e o canvas do show. Selecione vários controles arrastando uma caixa, alinhe, distribua, agrupe (Ctrl+G), copie/cole e use o menu do botão direito.

### Loja — plugins e samples

![Loja](docs/img/loja.png)

Catálogo de plugins para Linux (livres e comerciais) e bibliotecas de samples, atualizado pelo GitHub, com instalação em um clique e filtros por tipo, categoria e status.

## Recursos

- **Concert → Sets → Patches**: organização completa, com troca por Program Change, setas, atalhos de teclado e busca.
- **Assistente de novo patch**: comece de um modelo pronto (piano, órgão, pad, bateria…), importe patches de outro arquivo ou crie um vazio.
- **Desfazer/refazer** na edição (Ctrl+Z / Ctrl+Shift+Z) e aviso para salvar ao fechar.
- **Anfitrião de plugins**: VST3 e LV2 (Guitarix embutido), com editor nativo, presets, estado por patch e MIDI learn.
- **Instrumentos nativos**: órgão, piano elétrico (Tines/Wurly), piano acústico, DX10, JX10, Synth2, Zyn (ZynAddSubFX), bateria e sampler (SF2/SFZ).
- **34 efeitos embutidos** (29 calfnXT + 5 Guitarix) com painéis próprios, presets em valores reais (dB, ms, Hz), versões para insert e para Aux, reset por duplo clique, roda do mouse e entrada numérica.
- **Console ao vivo**: Master do Patch, 4 Aux (reverb/delay), sends por layer, 4 saídas, pan e mute.
- **Tudo mapeável**: controles de tela, pedais, expressão, sustain, knobs e pads via MIDI learn; mappings por concert/set/patch.
- **Palco**: modo Perform em tela cheia (a tela não apaga nem o PC suspende durante o show), metrônomo, afinador, gravação (WAV/MP3/FLAC) e modo de performance.
- **Coleções prontas**: 40 patches de fábrica (Factory 40) e templates de concert (guitarra, show de 10 músicas, full set).
- **Motor de áudio próprio** (JUCE/C++): baixa latência via ALSA, JACK ou PipeWire, host clock (BPM) para plugins sincronizados.
- **Desempenho no Linux**: o áudio pede prioridade de tempo real ao sistema (rtkit, sem senha e sem configurar grupos), com proteção contra travamento. O painel de diagnóstico mostra a prioridade do áudio e o perfil de energia, com um botão para usar **performance**.

## Download

Pegue o instalador mais recente em **[Releases](https://github.com/raphaleandrodasilva-pixel/Preseter/releases)**:

- **`.deb`** (Ubuntu, Debian, Mint, Pop!_OS…): `sudo apt install ./preseter_<versão>_amd64.deb`. Atualiza sozinho pelo app.
- **AppImage** (qualquer distro): `chmod +x Preseter-*.AppImage` e execute.

O pacote `.deb` instala uma regra do polkit que deixa trocar o perfil de energia para "performance" sem pedir senha na sessão local. Ela é removida junto com o app.

> O Preseter é livre (AGPL-3.0-or-later). O instalador já inclui o motor e os efeitos embutidos.

## Desenvolvimento

Pré-requisitos: **Node.js 22+**, **Git** e, para compilar o motor, **CMake ≥ 3.25**, build-essential, libasound2-dev e libjack-jackd2-dev.

```bash
npm ci
npm run build:engine:linux   # compila o motor (engine/)
npm run dev                  # Vite + Electron em modo desenvolvimento
npm test                     # testes (Vitest)
npm run typecheck
npm run package:linux        # AppImage + .deb em release/
```

### Estrutura

```
engine/              motor de áudio em C++/JUCE (PreseterEngine)
src/main/            processo principal do Electron (plugins, áudio, concertos)
src/renderer/        interface React (Perform, Edit, Layout, Loja…)
src/shared/          tipos e contratos compartilhados
  effects/           catálogo de efeitos + presets
    presets-src/     fonte dos presets em valores reais (dB, ms, Hz)
vendor/              calfnXT (VST3) e Guitarix (LV2) embarcados
docs/                imagens e documentação
scripts/             geradores e utilitários
```

### Presets dos efeitos

Os presets **não são editados à mão** no catálogo: a fonte fica em
`src/shared/effects/presets-src/<efeito>.json` com valores reais e o normalizado é
gerado por:

```bash
node scripts/generate-effect-presets.mjs          # grava catalog.json / guitarix.json
node scripts/generate-effect-presets.mjs --check  # falha se estiver desatualizado
```

O teste de nível dos presets (RMS, pico e cauda) é opcional e usa o motor:

```bash
node scripts/check-effect-presets.mjs --effect preseter.reverb --preset hall
```

## Testes

```bash
npm test          # Vitest (interface, main, shared)
npm run typecheck # TypeScript (main + renderer)
```

## Licença

O Preseter é distribuído sob **AGPL-3.0-or-later** — veja [LICENSE](LICENSE).

Componentes de terceiros mantêm suas licenças. A lista completa, com licença e uso de cada
um, está na janela **Ajuda → Sobre** do aplicativo e em
[`src/shared/credits.ts`](src/shared/credits.ts). Resumo:

| Grupo | Projetos |
|---|---|
| Aplicativo e plataforma | JUCE 8 (AGPL-3.0/comercial), Electron (MIT), Chromium, Node.js, React (MIT), electron-updater, extract-zip, FFmpeg (GPL-3.0+) |
| Instrumentos nativos | ZynAddSubFX (GPL-2.0+), Dexed (GPL-3.0), setBfree (GPL-2.0+), OpenWurli (GPL-3.0+), Oxo Synth2 (MIT), MDA Piano/ePiano/DX10/JX10 (MIT), mxml (Apache-2.0), rtosc (MIT), TLSF (domínio público), tuning-library e MTS-ESP (MIT) |
| Efeitos e plugins | Calf Studio Gear/calfNXT (GPL-3.0+), Guitarix (GPL-3.0+), zita-convolver/resampler (GPL-3.0+), FFTW (GPL-2.0+), LV2 SDK (ISC), VST3 SDK (Steinberg) |
| Bibliotecas de som | MuseScore_General (MIT), Sonatina Symphonic Orchestra (CC Sampling Plus 1.0), Salamander Grand Piano (CC BY 3.0) |
| Presets | Bancos .xiz do Zyn (GPL-2.0+), cartuchos do Dexed (GPL-3.0), presets do Synth2 (MIT), Factory 64 (AGPL-3.0+) |

As licenças completas dos projetos de terceiros acompanham o instalador na pasta
`resources/licenses`.

## Créditos

Feito pela comunidade do Preseter. Contribuições, relatos de bugs e ideias são bem-vindos nas
[issues](https://github.com/raphaleandrodasilva-pixel/Preseter/issues).
