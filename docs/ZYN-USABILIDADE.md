# Preseter Zyn — deixar realmente usável (correções medidas com áudio)

> Documento para o OpenCode, em PT-BR. **Execute tudo em sequência, sem parar para perguntar.** Onde houver dúvida,
> escolha o **padrão** indicado, registre em `docs/ZYN-USABILIDADE-RELATORIO.md` e siga em frente.
> Pare **apenas** em: build/teste que não resolve em 2 tentativas; risco de perder dados do Rafael; fim (entregar o relatório
> com as **decisões do Rafael**, seção 6).
> Não afirmar que algo funciona sem teste; dizer o que foi e o que não foi testado. Não registrar um segundo
> `AudioIODeviceCallback`. Não mexer em `asio/` nem em `.vscode/`. Um commit por tarefa, com `npm run typecheck`,
> `npx vitest run` e o build do engine verdes. Branch `fix/zyn-usabilidade`; não mexer em `main` nem criar tag.
> Mantenha `.preseter`, bibliotecas e estados salvos compatíveis. Código do Zyn é GPL-2.0-or-later.

---

## 1. Relato do Rafael

"Confira como está o port do Zyn, garanta que fique realmente usável; acho que muitos controles não estão de fato
funcionando."

## 2. O que foi medido (HEAD `050ef65`, v1.3.6, engine Release no Linux, sem placa de áudio)

Foi criado um **teste offline com áudio real** (`--zyn-controls-test`, patch `zyn-controls-test.patch` anexo): carrega
presets reais do banco, move cada controle do APVTS aos extremos, toca uma nota (ou acorde/CC) e mede o áudio (nível,
brilho, afinação, ataque, release, largura, modulação, cauda), **descontando o ruído do próprio preset** e usando uma
**instância nova a cada medida**. Rodado em 5 presets estáveis e, nos testes específicos, em 3.

**Funcionam (mudam o som, medido):** Volume, Pan, Key Shift, Vel Sensitivity, Vel Offset, Min/Max Key, Cutoff,
Resonance, Detune, Vibrato Depth, Tremolo Depth, Amp Sustain (5/5 presets); Mono (acorde cai ~4–8 dB); Voices e Key Limit
(limite 1 e 2 reduzem o acorde: −20,5 / −17,6 dB contra −12,9 dB sem limite); Bend Range (pitch bend max muda de ~196 Hz
para ~1049 Hz conforme o alcance); Cutoff/Q Depth por CC74/CC71; Volume por CC7; Expressão CC11 e Sustain CC64 (e com
"Receive" desligado o CC é ignorado, como deve); os 10 tipos de FX interno, quando P1 (volume) está alto; Portamento
(no SuperSaw: 264 Hz contra 521 Hz sem portamento).

**Dependem do preset (parcial, não é bug por si):** Amp Attack/Decay/Release e os 4 do filtro (2–3 de 5 presets),
Filter Env Amount, Stereo Width, AD/SUB Engine, SUB/PAD Volume, Mod Wheel (só soa se o preset usa o mod wheel).

### Defeitos confirmados (medidos com áudio)

**D1 — Voltar o controle ao neutro NÃO restaura o som do preset** (mexer e voltar ao padrão deixa o som diferente do preset):

| Controle | Resultado medido |
|---|---|
| Vibrato Depth, Filter LFO Depth, Tremolo Depth | **não restaura** em 3/3 presets |
| Stereo Width (0% → 100%) | **não restaura** (fica mono) |
| AD Engine, SUB Engine (Ligado → Preset) | **não restaura** |
| FX1 Type (tipo escolhido → "preset" −1) | **não restaura** o efeito do preset (3/5) |
| Cutoff, Resonance, Detune, Filter Env Amount, Amp Release/Sustain, AD Volume | restaura OK |

Causa lida no código (`engine/src/native/ZynFactory.cpp`, `writeMacros`, ~l.1160–1370): estes macros só **escrevem** quando o
valor sai do neutro (`applyLfo`: `if (rateScale != 1.0f)` / `if (depthOffset != 0)`; `if (overrideWidth)`;
`if (macros.adEngine >= 0)`; `if (macros.fxType[i] < 0) continue;`). Ao voltar ao neutro nada é escrito de volta, então
o último valor fica. Os que restauram (Detune, envelopes, volumes) escrevem `base + offset` **sempre**.

**D2 — FX interno:** (a) o efeito do preset não volta (D1); (b) os knobs são genéricos "FX1 P1/P2/P3" sem dizer o que
fazem em cada tipo (P1 é o volume do efeito); (c) apareceu `failed to change effect parameter 2 to @: std::bad_alloc`
(pool do Zyn) **uma vez**, num estado com FX Type no máximo e P3 no máximo — **não reproduzido** em 300 trocas de tipo
seguidas (sem vazamento do pool). `a confirmar` o gatilho exato.

**D3 — Interface:** os rótulos dos knobs vêm do nome do parâmetro em inglês (`Cutoff`, `Resonance`, `Vibrato Rate`…).
O app é em português do Brasil.

**D4 — Medições inconclusivas (precisam de ouvido):** Legato (Mono+Legato soou 523 Hz em 1 de 3 presets; nos outros a
nota nova foi mascarada pelo release da anterior na janela medida) e Mod Wheel em presets sem modulação.

## 3. Tarefas (executar em ordem, sem parar entre elas)

**U1 — Integrar o teste offline.** Aplicar `zyn-controls-test.patch` (arquivo `engine/src/test/ZynControlsTest.cpp`,
gancho em `Main.cpp` e fonte no CMake). Deixar **opcional** (`PRESETER_BUILD_ZYN_CONTROLS_TEST`, desligado por padrão) e
documentar o uso: `preseter-engine --zyn-controls-test <pasta-de-bancos> <saida.json> <n-presets> [extra|restore|fxstress]`.
Criar `scripts/zyn-controls-test.js` que roda o modo completo e `restore`, lê o JSON/log e falha se um controle da lista
de "funcionam" ficar sem efeito ou se algum "restaura" falhar. Ligar ao CI do Linux se couber (rodar com poucos presets).

**U2 — Corrigir D1 (restaurar o neutro).** Em `writeMacros` e no que ele usa:
1. LFOs: sempre escrever `base × escala` e `base + offset` (mesmo com escala 1 e offset 0).
2. Largura estéreo: sempre escrever `PStereo`/`PBandwidth` a partir da base do preset; 100% = base.
3. Motores AD/SUB: guardar em `EngineBases` o `Padenabled`/`Psubenabled` original do preset e, com "Preset" (−1),
   **restaurar** o valor original. (PAD continua por reload.)
4. FX internos: guardar tipo e P1–P3 originais do preset; com tipo "Preset" (−1), **restaurar** o efeito original
   (usar `changeeffectrt` + parâmetros guardados; sem alocação na thread de áudio, como já é feito pelo pool).
5. Revisar **todos** os macros com a mesma regra: nenhum `if (valor != neutro)` antes de escrever.
Critério: o modo `restore` do teste mostra "OK (igual ao preset)" para todos os controles; teste unitário/Vitest do que
for possível no TypeScript.

**U3 — D2: efeitos internos usáveis.**
1. Nomes por tipo no painel (em vez de P1/P2/P3): usar os nomes reais dos 3 parâmetros principais de cada tipo
   (Reverb: Volume, Pan, Tempo; Echo: Volume, Pan, Delay; Chorus: Volume, Pan, Frequência; etc., conferindo em
   `Effects/*.cpp`); marcar `a confirmar` o que não estiver claro.
2. Ao escolher um tipo, os parâmetros partem de **valores seguros** do tipo (não 64 genérico), e o volume do efeito
   fica audível mas sem estourar.
3. Investigar o `bad_alloc`: reproduzir (FX Type no máximo + P3 no máximo em Echo/Reverse, que alocam buffers por
   tempo), medir o uso do pool de 8 MB por tipo e **limitar o parâmetro** ou **avisar** em vez de falhar calado.
Critério: `fxstress` sem `bad_alloc`; nomes por tipo no painel; efeito restaurado (U2).

**U4 — D3: interface em português do Brasil.** Traduzir todos os rótulos do `ZynPanel.tsx` e das dicas (mantendo os nomes
técnicos de APVTS como estão, para não quebrar estados salvos e mapeamentos MIDI). Ex.: Cutoff → Corte do filtro,
Resonance → Ressonância, Vibrato Rate/Depth → Vibrato: velocidade/profundidade, Stereo Width → Largura estéreo,
Detune → Desafinação fina, Filter Env Amount → Quantidade do envelope de filtro, Amp Attack → Ataque (amplitude) etc.
Mostrar valores com unidade (dB, ct, %, ×).

**U5 — Indicador de "sem efeito neste preset".** Quando um macro não tem como agir no preset carregado (por exemplo, o
preset não tem envelope de filtro, ou usa envelope livre), mostrar o knob **esmaecido** com a dica "este preset não usa
isso". Detectar no `EngineBases`/ao carregar (envelope livre `Pfreemode`, ausência de filtro/LFO, motor ausente).
Medido em 1318 presets: 44 usam envelope de amplitude livre e 47 de filtro livre (ADSR macro não age neles).

**U6 — Validar Legato e Mod Wheel (D4).** Estender o teste: medir a frequência **depois** que o release da 1ª nota passa
(janela de 300–600 ms) e com Legato ligado; para Mod Wheel, usar presets que tenham modulação. Se o Legato realmente não
age, corrigir (`Plegatomode` só vale em `Ppolymode=false`; confirmar a ordem em `writeMacros`) e deixar a dica "Legato
atua no modo Mono" visível junto ao botão.

**U7 — Presets usáveis ao abrir.** Garantir que cada pasta do banco abra com um preset audível e sem clipping: rodar
todos os 1318 no teste offline (nota e acorde), listar os **silenciosos**, os com **pico > 0 dBFS** e os com **ruído/NaN**,
e registrar em `docs/ZYN-PRESETS-VALIDACAO.md` (índice, nome, problema). Corrigir só o que for do porte (por exemplo
ganho padrão); o resto vira lista para o Rafael decidir.

**U9 — MIDI learn em todos os controles do Zyn.** Já preparado: cada controle útil ao vivo precisa aceitar MIDI learn.
1. Ler como o MIDI learn dos nativos (commit `e7127a0`) mapeia parâmetros e listar quais dos ~70 controles do Zyn ele cobre
   (botões, seletores de tipo de FX, motores e knobs). O que não for lido fica `a confirmar`.
2. Teste automatizado (no teste offline e/ou Vitest): para cada controle, mapear um CC, enviar valores 0 e 127 e conferir que o
   parâmetro vai ao mínimo e ao máximo; para botões (Mono, Legato, Portamento, bypass de FX) o CC age como liga/desliga
   (limiar 64); para seletores (tipo de FX, motores) o CC percorre as opções.
3. O mapeamento **sobrevive** a: salvar e abrir o concert, trocar de preset do Zyn, trocar de patch e voltar.
4. Mapeamento por **patch**: o mesmo CC pode controlar o Cutoff num patch e outro parâmetro em outro, sem vazar.
5. O painel mostra o CC mapeado em cada controle e permite limpar o mapeamento (clique direito ou duplo clique, seguindo o
   padrão dos outros nativos).
6. Os macros que dependem do reload (PAD Engine) aceitam MIDI sem disparar recargas em cascata (debounce no fim do gesto).
7. Os CC que o Zyn já usa direto (1, 7, 11, 64, 71, 74) continuam funcionando como controladores e **não** colidem com o
   MIDI learn: documentar a ordem de prioridade.
Critério: relatório com a tabela controle × (aceita MIDI learn, salva, por patch) e nenhum controle ao vivo sem MIDI learn
sem justificativa. Não renomear parâmetros do APVTS (os mapeamentos salvos dependem do nome).

**U8 — Fechamento.** Atualizar `docs/ZYN-CONTROLES.md` (o que foi medido), o Help e o README; escrever
`docs/ZYN-USABILIDADE-RELATORIO.md` com tabelas antes/depois, o que ficou `a confirmar`, o que **não** foi testado
(placa de áudio, ouvido) e as decisões abaixo, cada uma com o padrão que foi assumido.

## 4. Regras para o agente

1. Um commit por tarefa; nunca commitar com teste vermelho.
2. Nada de alocação, I/O, log ou espera por trava no callback de áudio.
3. Não reescrever o DSP do Zyn; só integração, painel e carga de presets.
4. Não afirmar que um controle funciona sem o teste offline (ou ouvido, quando for o caso) provar.
5. Manter nomes de parâmetros do APVTS (compatibilidade de estados salvos e MIDI learn); mudar só o rótulo.
6. Textos da interface em português do Brasil.

## 5. Riscos

| Risco | Mitigação |
|---|---|
| Restaurar o neutro mudar o som de patches antigos | Estado salvo guarda o valor do knob; só muda o que estava preso |
| Teste offline medir ruído do preset como efeito | Calibração de ruído por preset e instância nova por medida (já no teste) |
| Nomes por tipo de FX errados | Conferir em `Effects/*.cpp`; `a confirmar` no relatório |
| `bad_alloc` no pool | Limitar parâmetros e avisar; medir o pool por tipo |
| Medição sem placa não reproduzir o ouvido | Seção 6 item 1: Rafael confirma de ouvido |

## 6. Decisões e testes que ficam para o Rafael (padrão assumido)

| # | Decisão / teste | Padrão assumido |
|---|---|---|
| 1 | Ouvir os controles no app com a placa (Cutoff, vibrato, FX, Mono/Legato) | só o teste offline; Rafael confirma |
| 2 | Tipo de FX "Preset" restaura o efeito do preset | **sim**, sempre |
| 3 | Knobs sem efeito no preset: esmaecer ou esconder | **esmaecer** com dica |
| 4 | Rótulos em português (lista da U4) | usar a lista proposta |
| 5 | Presets silenciosos/estourados da U7 | só listar; Rafael decide remover |
| 6 | Versão/tag/merge da branch `fix/zyn-usabilidade` | **não** mexer |
| 7 | Controles sem MIDI learn (seletores, liga/desliga, PAD Engine) | liga/desliga por limiar 64; seletores percorrem as opções; PAD Engine com debounce |
