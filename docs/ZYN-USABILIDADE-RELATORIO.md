# Preseter Zyn — o que foi corrigido e o que foi medido

Branch `fix/zyn-usabilidade`, criada a partir de `test/zyn-controls-offline` (`0851323`, o teste offline
com áudio) com o commit `51c7b74` ("Aprender…") trazido por cherry-pick. `main` e tags intocados; versão
continua **1.3.7**.

## Commits

| Commit | Tarefa |
|---|---|
| `test(zyn): teste offline opcional, bancada e retorno ao neutro (U1/U2)` | opção de build, harness determinístico, `scripts/zyn-controls-test.js`, correção do D1 |
| `feat(zyn): painel em português, nomes por tipo de efeito e fxstress no pior caso (U3/U4)` | rótulos PT-BR, nomes/valores seguros dos FX, `fxstress` |

## O que foi medido (Windows 10, i3-6006U, 48 kHz, sem placa)

Todas as medidas usam o teste offline do engine, que carrega presets reais, move o controle e mede o áudio
(nível, brilho, afinação, ataque, release, largura, modulação, cauda) descontando o ruído do próprio preset.
Nada foi ouvido: o teste com a placa continua com o Rafael.

### U1 — teste offline integrado

- Fonte em `engine/src/test/ZynControlsTest.cpp`, compilada **só** com
  `-DPRESETER_BUILD_ZYN_CONTROLS_TEST=ON` (desligado por padrão; o binário normal não muda).
- `scripts/zyn-controls-test.js` roda o modo completo e o `restore`, lê o JSON e reprova quando um controle
  da lista "funcionam" não age em nenhum preset, quando um CC deixa de reagir, quando o estado não volta ao
  preset (`restore`) ou quando o `fxstress` falha/aloca.
- Workflow manual `.github/workflows/zyn-controls.yml` (Linux) — **não executado** nesta máquina; o engine
  não é compilado no CI normal, então ficou como job manual para não arriscar o build do `main`.
- O harness ficou determinístico: base/mín/máx na **mesma instância** (o Zyn usa relógio absoluto nos LFOs,
  então duas instâncias do mesmo preset não começam em fase igual) e um diagnóstico novo
  (`describeZynMacroState`) lê o Part para comparar o estado antes/depois — sem depender do áudio.

### U2 / D1 — voltar o controle ao neutro restaura o preset

Causa confirmada no código: `writeMacros` só escrevia quando o valor saía do neutro
(`if (rateScale != 1)`, `if (depthOffset != 0)`, `if (overrideWidth)`, `if (macros.adEngine >= 0)`,
`if (macros.fxType[i] < 0) continue`). Ao voltar ao neutro, o último valor ficava.

Correção: os macros agora escrevem **sempre** a partir da base capturada do preset:

- LFOs: `freq = base × escala` e `intensidade = base + offset`;
- largura estéreo: `PStereo`/`PBandwidth`/`Pstereo` originais (0 % = mono, 100 % = preset);
- AD/SUB: `Padenabled`/`Psubenabled` originais quando o seletor está em "Preset";
- FX: tipo e P1–P3 originais quando o tipo está em "Preset" (`changeeffectrt` + parâmetros guardados).

Resultado do modo `restore` (estado do Part, determinístico):

| Medida | Antes | Depois |
|---|---|---|
| Verificações | 54 (2 presets) | 54 |
| Falhas de estado | Vibrato, Filter/Tremolo LFO, Stereo Width, AD/SUB, FX não voltavam | **0** |

O áudio ainda "difere" em `modulacao_*` em parte das verificações — é a fase do LFO avançando entre os
renders dentro da mesma instância, não o preset. Nível, brilho, afinacao, ataque, release e largura voltam.

### U3 / D2 — efeitos internos usáveis

| Item | Antes | Depois |
|---|---|---|
| Nomes | "FX1 P1/P2/P3" | nome real por tipo (Reverb: Volume/Pan/Tempo; Echo: Volume/Pan/Atraso; Chorus/Phaser/Alienwah/DynFilter: Volume/Pan/LFO; Distortion: Volume/Pan/Mistura L/R; EQ: Volume; Sympathetic: Volume/Pan/Q; Reverse: Volume/Pan/Atraso) — conferido em `Effects/*.cpp` |
| Escolher tipo | parâmetros ficavam em 64 | valores seguros por tipo (volume audível, delay curto) |
| Tipo "Preset" | knobs pareciam editar e não faziam nada | knobs ocultos + dica "usando o efeito do preset" |
| `bad_alloc` | apareceu 1× no relato | **não reproduziu**: 300 trocas de tipo × 3 slots com P3 = 127 (pior caso), 0 silenciosos, 0 falhas de alocação, pool de 8 MB |

O EQ do Zyn expõe só o volume (os outros parâmetros retornam 0 no `getpar`), então o painel mostra só ele.

### U4 / D3 — interface em português do Brasil

Rótulos traduzidos (`Cutoff` → Corte do filtro, `Resonance` → Ressonância, `Vibrato Rate/Depth` →
Vibrato: velocidade/profundidade, `Stereo Width` → Largura estéreo, `Detune` → Desafinação fina, `Amp Attack`
→ Ataque (amplitude) etc.) e valores com unidade (dB, ct, st, %, ×). O **nome do parâmetro do APVTS não
mudou** — estados salvos, MIDI learn e mapeamentos continuam iguais.

### Troca de programa devolve os controles ao programado (relato de 30/11)

Rafael notou que, depois de mexer num controle (ex.: cutoff) e trocar de programa, o controle não voltava
ao valor programado — no Zyn e possivelmente nos outros nativos. Causa: os macros do painel continuavam
valendo e eram reaplicados por cima do preset novo.

| Plugin | Correção | Verificação |
|---|---|---|
| **Zyn** | `setCurrentProgram` zera os macros (APVTS → padrão) antes de carregar o `.xiz`; o preset novo soa como programado | modo `program`: 5 macros sujos, troca de programa → estado do Part **idêntico** a um preset recarregado do zero e todos os macros neutros (0 falhas) |
| **Instrumentos internos** (Synth2, órgão, tines, Wurli) | `applyProgram` zera **todos** os parâmetros do APVTS e depois aplica os valores do programa | modo `natives`: synth2 16, órgão 13, tines 2, Wurli 3 parâmetros definidos pelo programa — 0 falhas |
| **Delegados** (MDA piano/DX10/JX10, Dexed) | o programa carrega a voz no próprio plugin (sem mudança de código) | modo `natives`: 6/10/22/91 parâmetros definidos — 0 falhas; globais (afinação mestra, bend, mod wheel) continuam, como no hardware |
| **Sampler** | mantém os ajustes do layer (vozes, loop, envelope, filtro) — decisão do Rafael | troca de programa só troca o instrumento SF2/SFZ |

Os dois modos entram em `scripts/zyn-controls-test.js` (`program` e `natives`) e reprovam a bancada.

### U6 — Legato e Mod Wheel

O teste agora mede o pitch 30 ms **e 400 ms** depois da segunda nota (quando o release da primeira já passou)
e a queda do envelope no segundo ataque (`extra` mode). Rodado em 2 presets:

| Preset | Modo | Hz 30 ms | Hz 400 ms | Queda no 2º ataque |
|---|---|---:|---:|---:|
| 1 | poli | 2615,7 | 2615,7 | 0,2 dB |
| 1 | Mono+Legato | 2093,5 | 2093,4 | 0,5 dB |
| 1 | Mono+Portamento | 2093,5 | 2093,5 | 1,1 dB |
| 2 | poli | 523,4 | 1568,4 | −1,0 dB |
| 2 | Mono+Legato | 529,0 | 524,9 | −4,7 dB |
| 2 | Mono+Portamento | 524,5 | 524,6 | −3,1 dB |

**Inconclusivo por áudio**, como o documento já previa (D4): o pico espectral pega harmônicos (2615 Hz é o
10º harmônico de 262 Hz) e a queda do envelope depende do preset. Não mexi no DSP: `writeMacros` grava
`Ppolymode` e `Plegatomode` na ordem certa e o Zyn só aplica legato em modo Mono; a dica "Legato atua no modo
Mono" continua visível no painel. **Precisa de ouvido** com a placa.

### U7 — presets ao abrir

Varredura completa concluída: **1318 presets**, 4 silenciosos, 434 com pico acima de 0 dBFS, 0 NaN/Inf.
O relatório está em `docs/ZYN-PRESETS-VALIDACAO.md` (dados brutos em `docs/zyn-scan-full.json`) — a
decisão do que corrigir é do Rafael; nada foi alterado nos presets.

Para repetir:

```bash
PreseterEngine --zyn-controls-test vendor/zyn/banks docs/zyn-scan-full.json 0 scan
node scripts/zyn-presets-validacao.js docs/zyn-scan-full.json
```

Os 4 silenciosos são presets de efeito/percussão (laser, clunk, tick) — provavelmente silêncio por design;
o volume alto de metade dos bancos é o ponto a decidir (o concert tem ganho por layer).

### U9 — MIDI learn

Implementado e testado. O learn dos nativos grava por **índice do parâmetro** (estável entre presets), no
patch atual (`patchId`) e substitui o CC anterior do mesmo controle. Testes novos em
`midi-learn.test.tsx`: arma e mapeia o próximo CC, Esc cancela sem gravar, mostra/limpa o mapping, o mapping
sobrevive à troca de preset e a conversão CC 0/127 (limiar 64 nos liga/desliga). Aplicação no concert segue
`mappingMin + (valor/127) × (max − min)`.

### U5 — knobs sem efeito

Implementado. O motor informa quais motores existem no preset (`available:false` nos parâmetros de um
AD/SUB/PAD ausente) e o painel esmaece a seção correspondente; desligar o motor no painel também esmaece.
Testes no painel cobrem os dois casos (`data-dimmed`).

### F1 — filtro e punch dos motores (novo)

Cada motor ganhou os controles de **filtro** do Zyn original (classe, tipo, estágios, corte e Q) e o ADsynth
ganhou o **punch** (força, tempo, stretch, velocity sensing). Tudo offset sobre o preset: corte em cents, Q como
multiplicador e tipo/classe/estágios com a opção "Preset" (que devolve o valor do `.xiz`).

- Aplicação ao vivo: `FilterParams::changed` faz o Zyn atualizar as notas em andamento — não precisa recarregar.
- Base do preset capturada na carga (`bases`), então girar um controle não "acumula" nem perde o original.
- Troca de programa devolve tudo ao neutro, junto com os macros (teste `program`: 1 preset, 0 falhas).
- Medido no `restore` (2 presets): **106 verificações, 0 falhas de estado**. No modo `full`, o filtro do ADsynth
  muda brilho no Accordion e o SUB/PAD mudam nível/brilho nos presets que usam esses motores.
- Painel testado (rótulos e seções) e traduzido em PT/EN/ES; MIDI learn por nome de parâmetro, como o resto.
- Fora da F1 naquele momento: forma de onda do ADsynth, harmônicos do SUBsynth, perfil/qualidade do PADsynth.

### F2 — timbre dos motores (novo)

Forma de onda e shape do ADsynth (17 formas), harmônicos/banda/magnitude do SUBsynth e banda/escala/perfil/
qualidade do PADsynth. AD e SUB valem ao vivo; o PAD refaz as tabelas num reload disparado ao soltar as teclas
(a thread de áudio compara os valores por bloco e pede a carga ao worker, com fade). "Preset" devolve o `.xiz`.

Medido no `restore` (2 presets): **111 verificações, 0 falhas de estado**; o teste espera o reload do PAD e
confirma estado ida/volta. Diferente da F1, estes controles trocam o timbre do preset — não são offset.

### F3 — envelopes por motor e forma dos LFOs (novo)

Ataque/decay/sustain/release de amplitude por motor (multiplicando o global), quantidade do envelope de filtro
por motor e forma dos LFOs de vibrato/filtro/tremolo (sine…random). Medido no `restore`: **161 verificações,
0 falhas de estado**. A faixa de velocity por item do kit não existe no Zyn (só `Pminkey`/`Pmaxkey`), e o
Preseter usa um item por patch — a faixa da parte já está no painel.

### F4 (parcial) — uníssono do ADsynth (novo)

Subvozes (1–50), desafinação e separação estéreo aplicadas a todas as vozes do ADsynth, com "Preset"
devolvendo o `.xiz`. `restore`: **143 verificações, 0 falhas de estado**. As 8 vozes individuais (forma,
FM, pan/volume por voz) ficam para uma fase própria.

## Decisões (seção 6 do documento) e o padrão assumido

| # | Decisão / teste | Padrão assumido |
|---|---|---|
| 1 | Ouvir os controles com a placa | só o teste offline; **a confirmar** com o Rafael |
| 2 | FX "Preset" restaura o efeito do preset | **sim**, implementado e medido |
| 3 | Knobs sem efeito no preset | ainda não esmaecidos (U5 pendente); os knobs do FX "Preset" ficaram ocultos |
| 4 | Rótulos em português | aplicada a lista proposta, com unidades |
| 5 | Presets silenciosos/estourados | só listados em `docs/ZYN-PRESETS-VALIDACAO.md`; Rafael decide |
| 6 | Versão/tag/merge | **não** mexidos: sem tag, sem merge, versão 1.3.7 |
| 7 | Controles sem MIDI learn | pendente (U9) |

## O que não foi testado

- Ouvido e placa de áudio real (ASIO/JACK): tudo aqui é medição offline.
- `fxstress` em Linux e o workflow manual.
- MIDI learn completo (U9) e o esmaecimento de knobs sem efeito (U5).
