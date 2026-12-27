# Roteiro (writing-block.md) — diagnóstico e plano de execução

> Primeiro passe sobre `docs/writing-block.md`, seguindo a seção 12: analisar antes, não
> duplicar o que já existe, mudanças pequenas e testáveis. Primeiro passe: 18/12/2026; segundo e terceiro: 19/12/2026.
> **Teste de ouvido com placa: não feito neste passe.** Tudo abaixo foi verificado com
> testes offline e compilação.

## 1. O que já existe (não refazer)

| Item do roteiro | Situação | Onde |
|---|---|---|
| 2.3 Monitoramento: xruns, maior intervalo entre callbacks, espera/segura da trava, RSS/CPU | existe | `swapStats`, `processStats`, `AudioTimingMeter` (`TROCA-PATCH-DIAGNOSTICO.md`) |
| 2.3 Vozes ativas por instrumento | existe | `SamplerProcessor::describe()` → `voices`/`maxVoices` |
| 3.1 SF2 e SFZ, `exclusiveClass`, `scaleTuning`, `lochan/hichan`, crossfade de velocity | existe | `SAMPLER-FORMATOS.md` |
| 3.2 Cache de instrumentos (mesmo arquivo carregado uma vez) | existe | `sampler::InstrumentCache` |
| 3.3 Interpolação Hermite (opção) | existe, desligada por padrão | P10 em `PERFORMANCE-RELATORIO.md` |
| 4.1 Preparação antecipada, carga em segundo plano, troca com debounce, bypass silencioso do patch que chega | existe | P5, P6, P7.2; `TROCA-DE-PATCH-SEM-FALHA.md` |
| 5 Filtro de entrada MIDI por dispositivo | em andamento (não commitado) | `src/shared/midi-filter.ts`, `MidiInputFilterPanel.tsx` |

## 2. Problemas reais encontrados neste passe

| # | Problema | Gravidade | Situação |
|---|---|---|---|
| A | **Roubo de voz do sampler cortava a voz seco** (`active = false`): clique audível quando a polifonia estoura (piano com pedal) | alta (ao vivo) | **corrigido** |
| B | Roubo não protegia a tecla segurada: entre vozes sem release, roubava a mais antiga, mesmo com vozes só no pedal disponíveis | média | **corrigido** |
| C | `SamplerProcessor::setPolyphonyLimit` durava um bloco: `syncParameters()` relia o parâmetro "Vozes" e sobrescrevia | baixa (sem chamadores hoje) | **corrigido** |
| D | **`juce::MidiBuffer` local no callback de áudio**: aloca no heap a cada bloco com MIDI, na thread de áudio | média | **corrigido** |
| E | `graph.rebuild()` rodava com a `audioGraphLock` na mão: o callback esperava até ~45 ms (Linux, bancada) a cada troca com nó novo | alta | **corrigido no 2º passe** |
| H | **Nota presa na troca de patch**: o patch anterior (lingering) perdia o MIDI; tecla ou pedal pressionados na troca deixavam a nota soando para sempre e o layer nunca era descarregado. Afeta o padrão do app ("Silenciar patch anterior" desligado) | alta (ao vivo) | **corrigido no 2º passe** |
| I | `MidiBuffer` local em três processadores do grafo (filtro de notas de cada layer, arpejador, MIDI Thru): alocação no heap a cada bloco com MIDI | média | **corrigido no 2º passe** |
| F | Sampler soma L+R para mono e guarda PCM em 16 bits: 24/32-bit/float perdem resolução (3.1 "preservar resolução") | média | a fazer (P1) |
| G | Note-off de voz no pedal: correto. Note-off com `instrumentLock` ocupado (troca de instrumento) descarta o MIDI do bloco — nota pode ficar sem note-off se a troca ocorrer entre on e off; `installInstrument` zera as vozes, então não fica presa | baixa | só observado |

## 3. O que mudou

### A + B — roubo de voz com fade e prioridade (`engine/src/sampler/SamplerProcessor.*`)

- O vetor de vozes tem 256 + 32 posições. As 32 extras recebem as vozes roubadas, que fazem
  um fade de 5 ms (`Envelope::fastRelease`, que só encurta um release) e não contam para a
  polifonia. Só se 32 roubos se acumularem dentro de 5 ms há corte seco (da voz em fade mais antiga).
- Ordem de quem perde a voz: já em release → só no pedal → tecla segurada; empate: a mais antiga.
- Voz roubada ignora note-off e pedal (não alonga o fade).

### C — `setPolyphonyLimit` grava no parâmetro "Vozes" (fonte da verdade).

### D — `Engine::callbackMidi` (membro), `ensureSize(8192)` no `audioDeviceAboutToStart`,
`clear()` a cada bloco (mantém a capacidade). Conferido no JUCE 8.0.13 que
`MidiMessageCollector::removeNextBlockOfMessages` copia com `addEvent` (não troca o buffer).

### Teste novo — `engine/test/sampler-voices/main.cpp`

Gera um SFZ de teste (DC em loop) no diretório temporário; não precisa de arquivos externos.

```bash
cmake -S engine -B engine/build -DPRESETER_BUILD_SAMPLER_VOICES_TEST=ON
cmake --build engine/build --target PreseterSamplerVoicesTest
engine/build/PreseterSamplerVoicesTest_artefacts/Release/PreseterSamplerVoicesTest
```

Confere: limite de polifonia respeitado; a 9ª nota com limite 8 rouba a tecla mais antiga;
**maior salto entre samples no bloco do roubo 0,008** (o primeiro passo do fade; corte seco
daria ~0,35); voz roubada some em ~10 ms mesmo com note-off; pedal e release na ordem certa.

## 3b. Segundo passe (19/12)

### E — `graph.rebuild()` fora da trava (`Engine::rebuildConnections`)

As conexões continuam sendo editadas com a `audioGraphLock`; o `graph.rebuild()` (que chama o
`prepareToPlay` dos nós novos — nos plugins de terceiros não dá para evitar — e monta a ordem
de processamento) roda depois de soltá-la. É o uso previsto pelo JUCE 8: o callback só usa a
sequência de render pronta, trocada por SpinLock com try-lock (`RenderSequenceExchange`), e a
sequência guarda `Node::Ptr`, então um nó removido vive até a sequência antiga sair. Todas as
edições do grafo rodam na thread de mensagens (stdin → `callAsync`), então não há duas
reconstruções ao mesmo tempo.

Bancada (`node scripts/bench-patch-switch.js --concert=Colecao.pst`, áudio nulo, 48 kHz,
bloco 256 = 5,3 ms, 100 trocas, Linux, duas rodadas cada):

| | Antes (engine de `/opt`) | Depois |
|---|---:|---:|
| Callback esperando a trava (máx.) | 44,7 / 40,5 ms | 3,9 / 0,4 / 0,13 ms |
| Maior intervalo entre callbacks | 47,6 / 43,6 ms | 9,9 / 7,3 / 7,7 ms |
| xruns | 18 / 18 | 2 / 0 / 0 |
| Trava segurada pelo `rebuild` (máx.) | 44,6 / 43,0 ms | 1,3 / 1,1 / 0,7 ms |

`falhas=76/57` (plugins LV2/inserts que esta bancada não carrega) é igual antes e depois.
Nota gravada depois da troca (`--record=60`): idêntica nos dois engines (pico 0,444).

### H — patch anterior recebe só "solturas" (`NoteRangeFilter::setReleaseOnly`)

O layer lingering continua ligado ao MIDI, mas o filtro de notas dele só deixa passar
note-off das notas que **ele** tinha ativas, pedal solto (CC 64/66/67 < 64) e
all-notes/sound-off/reset. Nota nova, pedal pressionado, pitch bend etc. não chegam nele.

Reprodução (roteiro de teste fora do repositório, SFZ que sustenta enquanto a tecla está
pressionada): nota no patch A → troca para B sem silenciar → solta tecla (ou pedal).

| | Engine antigo | Engine novo |
|---|---|---|
| Vozes no A depois de soltar | 1 (presa) | 0 |
| A depois de 6 s | continua lingering | descarregado |
| Nota nova depois da troca | — | toca só no B |

### I — `ScratchMidi` (membro com `ensureSize(4096)`) no lugar dos `MidiBuffer` locais.

### Teste do sampler ampliado (12 casos) e no CI

`engine/test/sampler-voices` ganhou: rajada aleatória de 3000 blocos (notas, pedal) sem nota
presa no fim; troca de instrumento com nota soando; all-notes-off com pedal. O job Linux de
`.github/workflows/build.yml` compila e roda o teste.

### Scripts de fumaça no Linux

- `null-audio-smoke`, `engine-organ-smoke`, `engine-organ-leslie-check`, `engine-epianos-smoke`
  e `engine-synth2-smoke` tinham o caminho `PreseterEngine.exe` fixo: agora escolhem pelo
  sistema e aceitam `PRESETER_ENGINE`.
- `engine-synth2-smoke` esperava `patchName` na resposta do `setProgram`, que nos nativos
  devolve só o programa (de propósito); agora lê o nome pela descrição do layer (`layers`).
- Todos passam no Linux com `PRESETER_NULL_AUDIO=1`. Bateria e silêncio com
  `--type="Null (virtual)" --output="Null (virtual)" --input="" --rate=48000 --buffer=256`.

## 3c. Terceiro passe (19/12)

### Sampler em estéreo real (`SamplerProcessor`)

Samples estéreo tocavam com L+R somados em mono (o piano saía idêntico nos dois lados).
Agora cada canal vai para o seu lado (filtro com estado separado por canal); o pan da região
vira balanço. Em 0, cada lado sai com 0,707 — o mesmo nível do mono antigo para conteúdo
igual nos dois canais. `setStereoPlayback(false)` volta ao comportamento antigo (ainda sem
comando/preferência: o `CommandRouter` e a tela de preferências têm trabalho em andamento).

Medido no Concert Grand da coleção (nota gravada depois da troca):

| Nota | Antes | Depois |
|---|---|---|
| 40 | L = R (correlação 1,000), pico 0,306 | correlação 0,30, pico 0,434 / 0,426 |
| 60 | L = R, pico 0,444 | correlação 0,52, pico 0,419 / 0,632 |
| 84 | L = R, pico 0,319 | correlação 0,17, pico 0,383 / 0,407 |

**Efeito no volume:** a soma L+R cancelava parte do som; em estéreo o piano fica em média
~2 dB mais forte (até +3,8 dB num lado). Pode ser preciso baixar o volume dos pianos nos
patches. CPU (24 vozes, 5% do callback) e RAM iguais. Teste: caso 9 de `sampler-voices`.

### Salvamento: gravação atômica, cópias de segurança e recuperação (`ConcertManager`)

- **Gravação atômica** (`writeFileAtomic`): grava num temporário e renomeia; uma queda no
  meio da gravação não corrompe o `.pst`. Vale também para sessão e recentes.
- **Cópias de segurança:** antes de sobrescrever um concert (se mudou), a versão anterior vai
  para `userData/backups/<nome>/`; ficam as 10 mais recentes.
- **Recuperação:** com alterações não salvas, uma cópia vai para `userData/recovery/` 3 s
  depois da última alteração. Ao abrir, se a sessão anterior caiu, o app pergunta se recupera
  (o concert volta com o caminho original e marcado como alterado). Salvar, ou "Não salvar" ao
  sair, apaga a cópia.
- Testes: `ConcertManager.recovery.test.ts` (10 casos).

### Loop de quedas do motor (`CrashLoopGuard`)

O motor já roda em processo separado e o app o reinicia após uma queda, recarregando o último
patch. Se o patch derruba o motor (plugin com defeito), isso virava loop. Agora, com 3 quedas
em 1 minuto, o motor volta **sem** recarregar o patch e um aviso aparece. Escolher outro patch
zera a contagem. Testes: `crash-loop.test.ts`.

### Tela de performance: próximo patch

O modo Perform já tinha patch atual, lista por sets, atalhos, ↑/↓, master mudo e gravação.
Entrou o **"Próximo:"** no cabeçalho — o mesmo patch que ↓ seleciona (a regra saiu para
`perform-nav.ts`, usada pelo teclado e pela tela; testes em `perform-nav.test.ts`).
Não conferido visualmente (o app não foi aberto).

### Itens avaliados e não implementados

| Item | Motivo |
|---|---|
| Descarregar samples sem uso / limite de RAM | Os samples são mapeados do disco (mmap): páginas sem uso são devolvidas pelo sistema sob pressão de memória. O cache já limita por contagem (16 arquivos / 128 programas). Limite em bytes só depois de medir na máquina do show. |
| 24 bits / float | SF2 é 16 bits; SFZ 24 bits exigiria largar o mapeamento direto e dobraria a RAM — decisão do Rafael. |
| Editor de instrumentos | Funcionalidade grande de interface; precisa de desenho com o Rafael. |
| Gerenciador MIDI | O filtro de entrada MIDI está em andamento (não commitado) e é a base; não mexi para não misturar. |
| Isolar cada plugin em processo próprio | Mudança de arquitetura grande; o processo separado do motor + recuperação + proteção de loop já cobrem o caso de palco. |
| Código de terceiros (Zyn, Dexed, mda) na thread de áudio | Revisado: ver 3d. |

## 3d. Revisão do código de terceiros na thread de áudio (19/12)

| Motor | Achado | Situação |
|---|---|---|
| ZynAddSubFX | Já auditado (`docs/ZYN-DIAGNOSTICO.md`): pool TLSF de 8 MB, 0 alocações medidas no áudio; o caminho de harmônicos adaptativos usa `adaptiveBuffer` pré-alocado. Só há `cerr` em caminhos de falha. | Ok, sem mudança. |
| Dexed | Program Change MIDI chamava `setCurrentProgram` na thread de áudio (carrega o patch e mexe em parâmetros). | Corrigido: o `NativeProcessor` retira o PC do buffer e aplica o programa na thread de mensagens. |
| Dexed | `CommandFifo` é sem trava; `keyboardState` tem trava sem disputa. | Ok. |
| Dexed | Saída de sysex usa `push_back` num `std::vector` (aloca). | Menor: só acontece ao enviar sysex para fora; não mexi. |
| mda JX10 / DX10 | Program Change MIDI chamava `setCurrentProgram` → `apvts.getParameter (String)` + `setValueNotifyingHost` no áudio. | Corrigido junto com o Dexed (mesmo desvio). O número do programa informado à interface também passou a ficar certo (antes ficava em 0). |
| mda Piano / JX10 / DX10 | `update()` roda a cada bloco e lia 12 / 25 / 17 parâmetros com `apvts.getRawParameterValue ("Nome")`: cada leitura cria uma `juce::String` (aloca) e busca por nome. | Corrigido: `mda-common/RawParamCache.h` guarda o ponteiro de cada parâmetro; o cache é aquecido no `prepareToPlay`, e no áudio sobra uma comparação de ponteiros. |

Validação: o motor compila; com o teste de Program Change (Dexed, JX e DX vão de 0 para 5, o Piano fica em 0), os testes de fumaça e o bench (40 trocas, 0 xruns), tudo passa.

## 3e. Painel de diagnóstico (26/12)

Roteiro 2.3 e P4.3. Antes, a interface mostrava só "Falhas aprox." e a CPU do sistema.

- **Motor:** novo comando `diagnostics` (`Engine::describeDiagnostics`) que junta numa leitura:
  - áudio: carga média (`AudioDeviceManager::getCpuUsage`), pico de carga desde a leitura anterior, buffer, duração do bloco, latência de saída e de entrada, falhas e maior intervalo entre callbacks;
  - memória (RSS) e tempo de CPU do processo;
  - vozes por camada, com o papel de cada uma (atual, anterior/caudas, chegando, preparado, fixo);
  - cache do sampler e contadores de MIDI.

  O pico é medido no próprio callback (`AudioTimingMeter::endCallback`: duas leituras de relógio e um CAS, sem trava nem alocação).
- **App:** Configurações > Áudio > Diagnóstico (`DiagnosticsPanel.tsx`) lê uma vez por segundo enquanto está aberto. O alerta fica em `diagnostics.ts`, com testes:
  - vermelho: falha nova ou pico ≥ 90%;
  - amarelo: carga média ≥ 70% ou camada no limite de vozes.
- **Validação:**
  - typecheck ok, 868 testes;
  - comando conferido no motor (dispositivo nulo);
  - bench de 40 trocas sem falhas, igual ao anterior.
- **Não conferido:** a aparência do painel, porque o app não foi aberto.

## 3f. Distorção na saída e nível dos instrumentos (26/12)

**Distorção.** O "limitador de segurança" do Master era um clipador por
amostra: `tanh` acima de 0,9. Todo pico virava distorção, em qualquer
instrumento, nativo ou de terceiros.

Agora é um limitador de pico com os canais ligados: teto de −1 dBFS, ataque
instantâneo (nunca passa do teto) e volta em 120 ms.

Teste com acorde de 10 notas, velocity 127, no Piano "School":

| | Antes | Depois |
|---|---:|---:|
| Amostras com o topo achatado | 2.614 | 86 |
| Amostras acima de 0,9 | 3.431 | 0 |

O painel de diagnóstico mostra quanto o limitador está segurando e avisa a
partir de 3 dB.

**Nível dos nativos.** `NativeProcessor::levelTrimDb`, um ajuste fixo por
instrumento depois do DSP. Medido com `scripts/measure-levels.js`: acorde de 5
notas, velocity 100, mediana dos programas de fábrica.

| Instrumento | Antes | Ajuste | Depois |
|---|---:|---:|---:|
| Organ | −23 | +3 dB | −19,8 |
| Wurly | −24,5 | +4 dB | −20,6 |
| DX10 | −28 | +4 dB | −24,2 (picos de ataque altos) |
| JX10 | −14,5 | −4 dB | −18,5 |
| Zyn | −17,5 | −3 dB | −20,5 |
| Synth2 | −17,4 | −3 dB | −20,4 |
| Piano / Tines / Dexed | −18 a −20 | 0 | −18,7 a −20,2 |

Referência de plugin comercial: Charlatan3 deu −17 dBFS no mesmo acorde. O Numa
Player abre sem som e não expõe programas ao host, então não foi medido.

Uma medição isolada do JX10 deu −25 e não se repetiu (três rodadas seguintes
deram −14,5). Cada ajuste foi conferido em mais de uma rodada.

## 4. Plano para os próximos passes (ordem do roteiro, P0 primeiro)

1. ~~P0 — trava do grafo~~ (feito, falta ouvir com a placa). ~~Varredura de alocação nos
   processadores do Engine~~ (feito; código de terceiros — Zyn, Dexed, mda — não revisado).
   ~~Teste de notas presas~~ (feito, sampler e troca de patch).
2. **P0 — teste com a placa:** troca de patch com piano no pedal e com pad segurado; ouvir se
   a nota do patch anterior solta ao tirar o pé/a mão e se não há estalo.
3. ~~`engine-synth2-smoke` e scripts com caminho `.exe` fixo~~ (feito).
4. **P1 — resolução (F):** ~~estéreo real no sampler~~ (3c); PCM em float ou 24 bits: medir RAM antes
   (Salamander e MuseScore) porque dobra a memória.
5. **P1 — memória (3.2):** descarregar instrumentos sem uso e limite de RAM do cache.
6. **P2–P4:** ~~persistência/backup~~ (3c), ~~próximo patch na tela de performance~~ (3c),
   ~~painel de diagnóstico~~ (3e); gerenciador MIDI e editor de instrumentos esperam desenho
   com o Rafael.

## 5. Limitações deste passe

- Sem teste de ouvido e sem placa: o fade de 5 ms foi verificado só numericamente.
- O tamanho da sobra (32 vozes) e o fade (5 ms) são constantes (`kStealTail`,
  `kStealFadeSeconds`), não preferências.
- O teste novo não entra no CI (o repositório não tem CI de C++ ainda — item 10 do roteiro).
