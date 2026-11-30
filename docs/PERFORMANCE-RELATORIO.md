# Performance, RAM e leitor SFZ/SF2 — relatório

Branch `perf/ram-e-leitor` (sem tag/release; `main` intocado). Commits:

- `perf(p1)`: dispositivo de áudio nulo, `processStats` e `bench-patch-switch.js`
- `perf(p6)`: debounce da troca de patch
- `perf(p7)`: prova de conceito do concert inteiro (staged) + `graphRebuild`
- `docs(perf)`: este relatório
- `perf(p5)`: prepare idempotente (o `graph.rebuild()` não prepara o nó duas vezes)
- `perf(p7.2)`: nó do patch que está chegando em bypass silencioso
- `perf(p10)`: interpolação Hermite de 4 pontos, atrás de preferência (linear por padrão)

> **O que foi medido e o que não foi.** Todas as tabelas abaixo são de bancada **sem placa**, com um
> dispositivo de áudio nulo (`PRESETER_NULL_AUDIO=1`), 48 kHz, bloco 256, no i3-6006U do Rafael (Windows 10,
> 4,8 GB de RAM livre). Não houve teste de ouvido, ASIO real nem Linux. O que depende disso está marcado
> `a confirmar`.

## 1. Bancada (P1)

`node scripts/bench-patch-switch.js` abre o engine com o dispositivo nulo, carrega o `Factory 64.pst`,
prepara os 46 itens únicos (sampler + nativos) e mede a 1ª troca, 5 patches e 100 trocas. Por troca:
`swapStats` (espera/segura da trava por operação), `maxCallbackGapMs`, `xruns`, RSS/CPU (`processStats`).

### 1.1 Preparação (o que o app faz ao abrir o concert)

| Item | Tempo |
|---|---:|
| Salamander (SFZ, cache WAV quente) | 941 ms |
| MuseScore_General (SF2, 1º programa) | 748–831 ms |
| Sonatina (SF2, 1º programa) | 422–510 ms |
| Preseter Zyn (`nativePrepare`, bancos) | 1.217–1.380 ms |
| **Total dos 46 itens** | **3,7–4,0 s** |

### 1.2 Trocas

| Série | n | p50 | p90 | máx | gap máx | rebuild (trava) | xruns |
|---|---:|---:|---:|---:|---:|---:|---:|
| 1ª troca (com Aux/Master) | 1 | 46 ms | — | 46 ms | 7 ms | 0,6 ms | 0 |
| 5 patches | 5 | 21 ms | 1.431 ms | 1.879 ms | 7,1 ms | 4,5 ms | 0 |
| **100 trocas** | **100** | **26 ms** | **1.443 ms** | **3.088 ms** | **379 ms** | **384 ms** | **9** |
| **100 trocas (depois do P5)** | **100** | **23 ms** | **1.361 ms** | **3.041 ms** | **148 ms** | **150 ms** | **7** |

- **19 trocas** tiveram `rebuild > 50 ms`; **6** tiveram `gap > 50 ms`; **4** passaram de 100 ms.
- Depois do P5 (prepare idempotente): **4** trocas passam de 50 ms e o teto cai de 384 ms para 150 ms.
- Os totais de ~1,5–3 s são **carga de preset do Zyn** no `stage`, não o grafo:

| Patch | total | stage | pior operação |
|---|---:|---:|---|
| Worship Grand | 3.088 ms | 3.085 ms | `prepare` 193 ms |
| Vintage Analog Lead | 2.031 ms | 2.005 ms | `prepare` 11 ms |
| FM EP & Pad | 1.800 ms | 1.797 ms | `prepare` 228 ms |
| Grand & Pad | 1.542 ms | 1.538 ms | `prepare` 122 ms |
| Analog Poly Synth | 1.516 ms | 1.512 ms | `prepare` 8 ms |
| Modern Synth Lead | 1.462 ms | 1.397 ms | `prepare` 10 ms |

- Os picos de trava (até **384 ms**) aparecem em patches **sem Zyn**, logo depois de um patch pesado:

| Patch | total | commit | rebuild | espera do callback | gap | xrun |
|---|---:|---:|---:|---:|---:|---:|
| Wurlitzer EP | 885 ms | 382 ms | 381 ms | 378 ms | 379 ms | 1 |
| Vintage Transistor Organ | 330 ms | 124 ms | 124 ms | 119 ms | 120 ms | 1 |
| Harpsichord | 120 ms | 105 ms | 104 ms | 100 ms | 101 ms | 1 |
| Soft Grand | 105 ms | 86 ms | 86 ms | 84 ms | 85 ms | 1 |
| Bass & Grand Split | 70 ms | 67 ms | 66 ms | 66 ms | 66 ms | 1 |

## 2. RAM e CPU (P2)

| Momento | RSS |
|---|---:|
| Engine vazio | 15,4 MB |
| Após preparar o Factory 64 | 525,7 MB |
| Após as trocas | 541–552 MB |
| Todos os 64 patches carregados (P7 PoC) | 757 MB |

CPU no ciclo de 100 trocas: **37,2 s de CPU em 40,7 s de parede** (~1 núcleo). Limite adotado (60% da RAM
livre): **2,9 GB**. O concert inteiro (P7) coube na RAM desta máquina.

## 3. Por que o `rebuild` segura 384 ms (P3)

O `graph.rebuild()` do JUCE, quando encontra **nós novos**, chama `prepareToPlay` de cada um dentro da
reconstrução (`applySettings`, `juce_AudioProcessorGraph.cpp` ~l. 404–483). O nosso `addGraphNode` já tinha
preparado o nó antes de entrar no grafo, mas o JUCE não sabe disso e **prepara de novo** — com a trava do
grafo na mão. Os 384 ms medidos coincidem com o `prepare` do mesmo conjunto de nós (148–383 ms), e o
callback esperou 378 ms.

Consequências:

- **O custo é o `prepareToPlay` de cada nó novo.** O nosso `addGraphNode` já prepara o nó fora da trava, mas o
  JUCE não sabe disso e prepara de novo dentro do `rebuild` — com a trava na mão. Preparar o Wurli/órgão
  custava ~383 ms e o callback esperava 378 ms.
- **P5 aplicado:** `NativeProcessor` e `SamplerProcessor` guardam taxa/bloco do último prepare e ignoram a
  repetição. O pico de trava caiu de **384 ms para 150 ms** e os xruns de 9 para 7 nas 100 trocas.
- O que sobrou (~150 ms) é o `prepareToPlay` dos **inserts de terceiros** (calfNXT Chorus/Phaser/Filter/Stereo)
  sendo chamado de novo: o processador é do plugin, não dá para memoizar por fora. Isso some quando o nó já
  está no grafo — o caminho do **P7** (janela de patches preparados).
- **P7 só com preparo adiantado** (não com “rebuild de aquecimento”): o custo é por nó novo, não por “primeira
  vez do grafo”. A 1ª troca medida foi 46 ms; o pico aparece quando um patch novo traz instrumento/efeito novo.

`a confirmar`: atribuição por nó dentro do `rebuild` (o JUCE não expõe os tempos internos; a correlação é
forte e o P5 confirmou a causa ao remover 234 ms do pico).

## 4. Primeira nota (P4)

Com o dispositivo nulo, gravei 1 s de uma nota (Dó 3) logo após a 1ª troca e analisei o WAV:

| Medida | Valor |
|---|---:|
| Atraso até o ataque | 14–20 ms |
| Pico | 0,248 |
| Maior buraco no meio da nota | 4 ms |
| Nota silenciosa? | não |

**Não apliquei o prefetch** (`PrefetchVirtualMemory`/`madvise`): não houve ganho medido — a primeira nota já
entra em ~1 bloco. `a confirmar` na máquina com a placa e pressão de memória (o mmap do Salamander é de
1,27 GB; o RSS depois da preparação é 525 MB, então nem todas as páginas estão residentes).

## 5. Troca rápida (P6) — implementado

`PatchLoadDebounce` (main): pedidos 1→2→3 em sequência só rodam o **último** que ainda está na fila. A carga
que já começou termina (o engine não tem cancelamento seguro no meio do `stageLoad`); o estado final é sempre
o último patch. Teste: `src/main/concert/patch-load-queue.test.ts`.

## 6. P7 — prova de conceito e bypass silencioso

Carreguei os 64 patches (83 layers, 82 inserts) em papel `staged`, sem commit:

| Medida | Antes do P7.2 | Depois do P7.2 |
|---|---:|---:|
| Tempo para carregar tudo | 20,9 s | 19,9 s |
| RSS | 757 MB | 757 MB |
| Uma reconstrução com todos os nós | **1.390 ms** (5 xruns) | **33 ms** (1 xrun) |
| CPU do callback com todos os nós parados | **~100%** | **~21%** |
| Tempo do callback ocupado | 100% | 33% |

O JUCE **processa os nós desconectados**. O P7.2 deixou o layer que está chegando em `bypass` (papel `staged`),
com `processBlockBypassed` silencioso no sampler, nos nativos e no channel strip: o bloco sai mudo sem DSP.
A reconstrução caiu para 33 ms porque os nós já estavam preparados (P5) e nada é reprocessado.

O que ainda custa ~21% de um núcleo são os **inserts de terceiros** (82 calfNXT) em nós bypassados: o plugin
continua sendo chamado, e cada um faz seu próprio processamento vazio. Com a janela (3–5 patches) em vez do
concert inteiro, isso fica abaixo de 2%.

Para ligar o P7 falta só:
1. papel `ready`/janela (carregar o próximo patch adiantado e promover no commit);
2. troca de papel + gate de MIDI (`setLayerMidiEnabled` já existe) usando o rebuild barato;
3. teto de RAM e modo “janela” (atual, anterior e 3 próximos) — nesta máquina o inteiro caiu em 757 MB, mas
   o teto de 2,9 GB e o CPU justificam a janela como padrão.

A opção “Montar concert inteiro” fica **desligada por padrão** (decisão 3).

## 7. Leitor SFZ/SF2 (P8–P11)

### P10 (Hermite) — implementado, opção desligada por padrão

`SamplerProcessor` ganhou `setHermiteInterpolation` (Catmull-Rom de 4 pontos, sem ler fora da região/loop).
Expõe-se em **Configurações → Geral → Sampler → Interpolação** (`linear` padrão, `hermite`). Vale só para o
sampler nativo (SFZ/SF2), não para plugins VST. Nada muda para quem não ligar a opção.

| 64 vozes em 48 kHz/256 (3 rodadas) | linear | hermite |
|---|---:|---:|
| CPU do callback (mediana) | 17% de 1 núcleo | 21% de 1 núcleo |
| xruns | 0 | 0 |

Em 4 vozes o custo extra é ~0,25% de um núcleo. A nota grave/aguda gravada fica praticamente igual em nota
que não precisa de transposição (o Salamander tem sample por tecla, razão 1,0 → os dois modos leem a mesma
amostra). A diferença aparece em SF2 (Sonatina/MuseScore), onde uma amostra cobre várias teclas.
`a confirmar` no ouvido, com a placa.

### P8, P9, P11 — não implementados

- **P8 (estéreo):** hoje o `SamplerProcessor` faz `(L+R)*0.5` e aplica pan depois. Preservar L/R exige dois
  filtros por voz (CPU e mudança de som em todos os patches) — fica atrás de opção numa próxima leva.
- **P9 (SFZ round-robin/xfade):** o parser só entende `sw_last` e condicionais de CC. O **Salamander** (único
  SFZ da Loja) usa só `sw_last` → **sem ganho no conteúdo de fábrica**. Fica para SFZ importado.
- **P11 (SF2):** o loader tem pan/timecents/velocity, sem LFO, envelope de modulação, `initialFilterFc/Q`,
  envios de efeito, `scaleTuning`/`exclusiveClass`. Falta o levantamento dos geradores usados por
  MuseScore_General/Sonatina antes de implementar (muda o som dos patches que já existem).

## 8. Linux (P12)

Não executado. O dispositivo nulo roda em qualquer SO; a bancada pode rodar no CI Ubuntu
(`PRESETER_NULL_AUDIO=1 node scripts/bench-patch-switch.js`). A página de JACK/PipeWire (`rtprio`/`memlock`,
buffer recomendado) e o teste com a placa onboard ficam com o Rafael.

## 9. Decisões (seção 6 do documento)

| # | Decisão | Padrão assumido |
|---|---|---|
| 1 | Teste de ouvido com a placa | só bancada; **a confirmar** |
| 2 | Teto de RAM | 60% da livre (2,9 GB aqui); janela se não couber |
| 3 | P7 ligado por padrão | **não** — opção desligada até aprovação (bypass silencioso já aplicado) |
| 4 | Estéreo/round-robin/Hermite/SF2 por padrão | Hermite existe, **desligado**; os outros não implementados |
| 5 | Cache 24 bits/float, `fmod` incremental, cache WAV pronto | não implementado; fica listado |
| 6 | Gate de MIDI (T3b) | não implementado; a bancada não mostrou nota perdida (ataque 14–20 ms) |
| 7 | Versão/tag/merge | branch `perf/ram-e-leitor`; `main` e tags intocados |
| 8 | Ubuntu real | pendente do Rafael |

## 10. O que falta para fechar o problema do Rafael

1. **P7.2 parte 2** (janela: carregar o próximo patch adiantado e promover no commit) — é o que elimina os
   ~150 ms restantes (inserts de terceiros) e os 1,5–3 s de Zyn por troca. O bypass silencioso e o prepare
   idempotente, que eram a base, já estão na branch.
2. **Teste com a placa** (ASIO 256/512): confirmar se a “falha no começo” é o gap da trava ou o ataque do
   instrumento.
3. **P4** só se o teste com a placa mostrar atraso na 1ª nota (na bancada foi 1 bloco).
4. **P8/P9/P11** atrás de opção, com medição de CPU por voz; **P10** já está pronto para ouvir.
