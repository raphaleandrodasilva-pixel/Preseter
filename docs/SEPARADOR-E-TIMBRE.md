# Preseter — Separador de faixas, exportação em mp3 e timbre parecido

Spec executável para o OpenCode. Escrito em 30/11/2026. Base: `main` na 1.3.8 (`633e5ef`).
Substitui o plano `separacao-e-patch-de-synth.md` (mesmo conteúdo, reordenado e automatizado).
As decisões do Rafael estão **no fim** (seção 12). Onde faltar decisão, use o **padrão assumido** e siga.

---

## 0. Objetivo (em ordem de prioridade)

1. **Separar** um mp3/wav em faixas (bateria, baixo, voz, outros; opção de 6 faixas) e **exportar em mp3** — substitui uma assinatura de separador online (Moises).
2. **Timbre parecido:** a partir de uma faixa separada (principalmente "outros"/teclados/synth), sugerir e montar um timbre com os **instrumentos nativos do Preseter** (Zyn, Dexed, JX, Piano, Órgão, Tines/Wurly, Synth2, **sampler** etc.).
3. Player multi-faixa (mute/solo) dentro do patch — **opcional, por último**.

O item 1 é o que garante valor. O item 2 é uma **aposta**: só continua se o teste automático (etapa M3) passar.

## 1. Regras gerais

- Branch: `feat/separador`. **Não mexer em `main`, tags ou versão.** Um commit por etapa.
- **Nada novo no caminho de áudio ao vivo.** Separação, análise e matching são offline.
- **Tudo atrás da flag** `experimental.audioSeparation = false` (padrão). Com ela desligada: sem menu, sem botão, sem IPC (o main recusa com erro claro). `renderPreview` fica **fora** da flag (é utilitário).
- Trabalho pesado nunca na thread principal do Electron: processo filho ou `worker_threads`.
- Código novo em módulo próprio: `src/main/analysis/`, `src/renderer/components/song/`, `src/shared/analysis/`.
- O repositório é público (AGPL-3.0-or-later): "não distribuir" = não entra na release e não é anunciado; o código continua visível.
- Reaproveitar o que existe: `resolveFfmpegPath()` (`src/main/recording/RecordingManager.ts:28`), `PresetManager`, padrão `scripts/generate-effect-presets.mjs`/`check-effect-presets.mjs`, bancada offline do motor (`--zyn-controls-test`).
- Todo texto de UI em PT-BR e nos arquivos i18n (es/en) como o resto do app.

## 2. Como trabalhar (automação)

- Execute as etapas **na ordem**. Rode build + testes (`npm test`, e os testes do motor quando houver) após cada etapa.
- Escreva `docs/SEPARADOR-RELATORIO.md` e atualize a cada etapa: o que foi feito, comandos, números medidos, o que falhou.
- **Pontos de parada** (pare, escreva o relatório e aguarde o Rafael): **G0** (fim da S0), **G1** (fim da S4), **G2** (fim da M3).
- Fora desses pontos, não pergunte: decida pelo padrão assumido da seção 12 e registre no relatório.
- Se algo bloquear (download, modelo indisponível, licença), registre no relatório, siga para a próxima etapa que não dependa dele e avise no resumo.
- Dados de teste: se existir `testdata/musicas/` (arquivos que o Rafael colocar), use-os. Se não existir, gere material sintético (seção M3) e marque as medidas como "sintéticas".

---

## Parte A — Separador e exportação

### S0 — Spike do separador (nada entra no app)

1. Confirmar toolchain (CMake, compilador do projeto).
2. Obter `demucs.cpp` e os modelos GGML do `htdemucs` e `htdemucs_6s`. **Conferir nomes exatos dos arquivos e as licenças (código e pesos) na fonte — não assumir MIT.** Registrar no relatório.
3. Confirmar no ffmpeg embarcado: `ffmpeg -filters` tem `loudnorm`, `alimiter`, `amix`, `rubberband`? Registrar quais existem.
4. Decodificar: `ffmpeg -y -i musica.mp3 -ar 44100 -ac 2 -c:a pcm_s16le musica.wav`.
5. Rodar o separador (4 e 6 faixas) e **cronometrar** (CPU, RAM de pico).
6. Medidas objetivas por faixa: duração igual à original (±1 amostra), pico, RMS, correlação da soma das faixas com o original (≈ deve reconstruir), energia de vazamento (quanto de bateria aparece na faixa de voz, por banda).
7. Salvar os WAVs em `testdata/saida-s0/` para o Rafael **ouvir e comparar com o Moises**.

**Critério (binário, medido):** tempo ≤ 5 min por música no PC alvo e durações idênticas. A reconstrução da soma (SNR) é **diagnóstico, não reprova sozinha**: o htdemucs é híbrido (tempo + espectrograma) e a soma das faixas não reproduz o original exatamente. Registrar o SNR; só tratar como alerta se ficar abaixo de ~15 dB. O gate real é tempo + o ouvido do Rafael no G0.

**Plano B** se `demucs.cpp` não compilar ou for lento: ONNX Runtime com modelo exportado (verificar licença). Se nenhum servir, a feature para aqui.

**G0 — PARAR.** Entregar relatório + arquivos para ouvir.

### S1 — Módulo, flag, dados em disco

- `src/main/analysis/SeparationService.ts`: `isInstalled()`, `ensureModel()`, `separate({ file, songDir, stems: 4|6, model }, onProgress)`, `cancel()`. Um job por vez (fila global).
  - ffmpeg → WAV 44.1k estéreo temporário → `spawn` do separador → saída em `<songDir>/.tmp` → renomear para nomes canônicos e mover no fim (nunca deixar pasta pela metade). Cancelar apaga o `.tmp`.
  - Progresso: ler stdout/stderr com regex tolerante; sem barra, progresso por etapa.
- Concert é arquivo (`.pst`): mídia numa **pasta irmã** `<concertName>.media/Songs/<música>/` com `original.<ext>`, `analysis.json`, `stems/`. Fallback se não gravável: `userData/media/<hash do caminho>`.
- **Faixas em FLAC** (não WAV) para economizar disco (~200 MB/música em WAV); o JUCE lê FLAC.
- `analysis.json` versionado, caminhos **relativos**, opcional (se sumir, o resto funciona).
- Tipos opcionais em `src/shared/types.ts` (`StemTrack`, `SongMedia`): tudo opcional, zero migração.
- Flag em `userData` (padrão do `audio-settings.json`).
- Binário do separador via `extraResources` (pequeno); **modelo (~300 MB) baixado, nunca no instalador**: estender `StoreItemType` com `'model'` (`src/shared/store.ts:20`) e destino `userData/models/<id>/` no `StoreService`. Se o catálogo da Loja ainda não tiver o item, deixar `ensureModel()` aceitar um caminho local configurado e registrar no relatório.
- IPC: `song-import`, `song-separate`, `song-separation-state`, `song-cancel-separation`, `song-open-folder`; progresso por evento `song-separation-progress`.
- Testes: `SeparationService.test.ts` (spawn falso, progresso, cancelamento, `.tmp` → final).

### S2 — BPM, tom e fila

- Detector simples de BPM e tom (offline, em worker), gravado em `analysis.json`; editável à mão depois. Registrar a precisão em 3 músicas (BPM conhecido).
- Fila para várias músicas em sequência, com tempo estimado.

### S3 — Exportação

Modos: faixas separadas; mix; **minus-one** (tudo menos uma faixa); lote (uma pasta por música).

- **Ainda não existe mixer no patch** (ele só vem na P1). Por isso, no MVP, **mute, solo e ganho por faixa moram no próprio diálogo de exportação** (caixa de seleção + controle de ganho por faixa). O mix e o minus-one respeitam o que estiver marcado ali.
- Para tocar por cima, o MVP usa o `playback` que já existe, carregando o mp3 exportado (mix ou minus-one). Sem código novo no motor.

- **Faixas separadas saem com o nível original** (mesmo ganho para todas), para continuarem somando certo num DAW. **Loudnorm só no mix e no minus-one.**
- Mix: `amix=inputs=N:normalize=0`, `alimiter=limit=0.891`, `loudnorm` por último (−14 LUFS, TP −1.5), duas passadas se o modo de uma só variar mais de ±1 LU.
- Formatos: mp3 (bitrate escolhido; padrão 320 kbps), wav, flac. Tags ID3 (título, artista, faixa). Nomes: `Música - Bateria.mp3`, `Música - Sem Vocal.mp3`; acentos preservados.
- Um `.txt` com BPM, tom, duração e faixas incluídas.
- Transposição opcional: usar `rubberband` se existir no ffmpeg; senão `asetrate/atempo` e avisar na UI que ±5 semitons deforma a voz.
- Contagem (click) **fora do MVP**: exige sintetizar o click a partir do BPM (não é filtro do ffmpeg). Se o Rafael pedir, vira etapa própria depois do G1.
- O tom no `.txt` é mostrado **com confiança** e editável; um detector simples erra, então ele **nunca bloqueia a exportação**.
- Pasta de destino + "Abrir pasta". ZIP só se o Rafael decidir (item 7 da seção 12).
- Texto fixo na tela de exportar: "Para uso pessoal e ensaio. Nada é enviado para a nuvem."
- Testes: `ExportService.test.ts` (filtro correto para 1, 3 e 4 faixas; `normalize=0`; faixas sem loudnorm; mix com loudnorm); teste real (pula se não houver ffmpeg) com 2 WAVs sintéticos: duração correta e soma sem clipar.

### S4 — Interface mínima

`SongPanel.tsx` (só com a flag): importar, escolher 4 ou 6 faixas, separar, progresso/cancelar, lista de faixas, "Exportar", "Abrir pasta". Nenhum controle novo na tela Perform nesta etapa.

**G1 — PARAR.** Relatório: tempos, tamanhos, mp3 exportados em `testdata/saida-s3/`, o que ficou de fora. O Rafael confirma que substitui o Moises antes de seguir para a Parte B.

---

## Parte B — Timbre parecido (aposta; só se o Rafael mandar seguir após o G1)

### M1 — `renderPreview` no motor

- Comando `renderPreview { kind, program|bank+program|samplePath, notes[], velocity[], seconds, params, path }` → `{ ok, path, ms }`.
- **Sempre numa instância offline, fora do motor ao vivo:** processo próprio (modo CLI como `--zyn-controls-test`) ou segunda instância do motor sem placa de áudio. `prepareToPlay` fora do tempo real, laço de `processBlock`, escrita 24-bit. **Não recusar** quando o áudio estiver aberto: o refino de parâmetros e o A/B precisam renderizar em laço com o app aberto, e o palco não é tocado porque o render não usa o grafo ao vivo. Rodar com prioridade baixa e **pausar os jobs em lote** (M2) enquanto um patch estiver tocando na Perform.
- Cobrir todos os instrumentos nativos: Zyn, Dexed, JX, Piano, Órgão, Tines, Wurly, Synth2, Drums e **sampler** (programa/SFZ/SF2 + cutoff/ADSR).
- Parâmetros normalizados 0–1 pela mesma tabela de macros da UI; os que exigem `applyparameters` (PADsynth) devolvem `unsupported-param`.
- Determinístico: mesma entrada → mesmo WAV (hash).
- Testes de motor: WAV válido, não vazio, duração correta, determinismo, um caso por instrumento.

### M2 — Impressões digitais dos presets

- `scripts/generate-timbre-fingerprints.mjs` (+ `--check`), no padrão do gerador de efeitos. Saída: `src/shared/analysis/fingerprints.json`.
- Percorre todos os presets/programas nativos, incluindo os do sampler (cada programa). 2 renders por preset (nota única e tríade, 1,5 s).
- **Subconjunto priorizado com teto.** O custo é alto (no teste anterior cada preset do Zyn levou ~4 s; um SF2 pode ter 100+ programas; 2 renders por preset), então não varrer tudo de uma vez:
  1. primeiro: Dexed, Piano, Órgão, Tines/Wurly, JX, Synth2 e **1 programa representativo por família** no sampler;
  2. depois: bancos curados do Zyn (os do catálogo de sons);
  3. por último, em segundo plano: o resto do Zyn e os demais programas do sampler.
  Teto por execução (ex.: 200 presets ou 30 min, o que vier antes); o `--check` valida só o subconjunto já gerado e lista o que falta. **Retomável** (grava aos poucos). Registre o tempo real por instrumento no relatório.
- Vetor: log-mel (40 bandas, média no sustain), brilho (centroide), inclinação espectral, ataque, taxa de decaimento, largura do unison, largura estéreo, taxa de modulação. Versão do vetor (`fingerprintVersion`).
- `AudioFeatures.ts` com FFT/envelopes e testes (senoide de 440 Hz no bin certo; ADSR sintético).

### M3 — Autoteste de acerto (sem ouvido) — decide se a Parte B continua

1. Escolher N presets conhecidos por família (piano, e-piano, órgão, baixo, lead, pad, sino FM, cordas do sampler).
2. Renderizar o preset (as mesmas notas), renderizar bateria e baixo do próprio Preseter, **misturar** (níveis variados).
3. Rodar o separador na mistura e extrair a faixa "outros" (e também usar a faixa ideal, sem mistura, como teto).
4. Rodar o matching (distância do fingerprint) e medir: **o preset certo está no top 1? no top 3?** Por família e por instrumento.
5. Relatório com a tabela de acertos (ideal vs. separado) e o desempenho por família.

**Critério:** top 3 ≥ 70% nas famílias de preset fixo (piano, órgão, e-piano, sampler, Dexed) com a faixa separada. Abaixo disso, mudar o vetor (mel → MFCC, incluir envelope) e repetir uma vez. Se ainda falhar, **cortar a Parte B** e fechar no G2.

**G2 — PARAR.** Mostrar a tabela e a recomendação (seguir ou parar).

### M4 — Matching e interface (só se o G2 passar e o Rafael mandar)

- `PatchMatcher.ts`: família (piano, e-piano, órgão, pad, lead, baixo, cordas, bateria, outros) com confiança; se < 0,4, mostrar "não identifiquei; escolha a família". Voz: sem alvo.
- Roteamento família → instrumento nativo (inclui sampler para cordas e pianos).
- **Escolha automática do melhor trecho:** janela onde a faixa tem menos vazamento (pouca bateria/voz, estável); permitir o usuário escolher outro.
- **Notas:** o candidato toca as mesmas notas — acorde segurado no teclado MIDI; senão, detecção simples da nota ou do acorde (monofônico primeiro); senão, tríade na fundamental, **maior ou menor conforme o tom detectado (S2)** — tríade maior fixa erra em pad menor.
- Ajuste de parâmetros só nos que não exigem `applyparameters` (cutoff, resonance, ADSR, unison, envelope do filtro); no sampler, escolher programa + cutoff/ADSR.
- **Efeitos:** estimar reverb e delay (cauda, repetições) e sugerir o preset de efeito mais próximo dos que o Preseter já tem.
- Top 3 com similaridade (%), nunca "igual". A/B **seco contra seco** (ou molhado contra molhado), mesmo nível, sem clique. Pad julgado no contexto.
- Aplicar em um layer e/ou salvar como preset (`category: "Do áudio"`, guardando `source: { song, stem, createdAt }`).
- Testes: ranking determinístico com vetores fixos; roteamento por família.

---

## Parte C — Opcional, por último

### P1 — Player multi-faixa no motor

`StemPlayer` novo, **sem alterar** o `PlaybackProcessor` atual (`Engine.cpp:978`). Comandos `stemsLoad/Play/Stop/Seek/Mix/State`. Mute/solo/ganho com rampa curta (sem clique). Elemento `stems` na Perform com MIDI learn. Aceite: 4–6 faixas sincronizadas por 10 minutos sem deriva; sem regressão no `playback` atual. Só se o Rafael pedir.

---

## 10. Licenças e créditos

- Conferir a licença do código **e dos pesos** de cada separador/modelo na fonte antes de empacotar ou baixar. **Não usar** modelos com licença só para uso não comercial.
- Adicionar o separador, `demucs.cpp` e o modelo em `src/shared/credits.ts` e `licenses/`.
- ffmpeg já consta nos créditos; confirmar que o binário usado traz os filtros necessários.

## 11. Aceite geral (checklist para o relatório)

- [ ] S0: tempos, reconstrução, filtros do ffmpeg, licenças registrados.
- [ ] S1–S4: importar → separar → faixas em FLAC → exportar mp3/wav/flac; cancelar não deixa lixo; flag desligada = nenhum rastro na interface.
- [ ] Faixas exportadas com nível original; mix e minus-one normalizados (−14 ± 1 LUFS).
- [ ] Fechar e reabrir o concerto: faixas continuam; mover `.pst` + `.media` funciona.
- [ ] Sem regressão: testes existentes, troca de patch e Zyn.
- [ ] M1–M3 (se feitos): `renderPreview` determinístico; tabela de acertos entregue.

---

## 12. Decisões do Rafael (padrão assumido se não responder)

| # | Decisão | Padrão assumido |
|---|---|---|
| 1 | Resultado do teste de ouvido da S0 (G0) contra o Moises | OpenCode **para** no G0 e espera |
| 2 | Seguir para a Parte B (timbre) depois do G1 | **Não** — só com ordem explícita |
| 3 | Bitrate padrão do mp3 | 320 kbps (escolhível na exportação) |
| 4 | 4 faixas ou 6 faixas como padrão | **4** (6 como opção, com aviso de vazamento) |
| 5 | Formato das faixas guardadas no disco | **FLAC** |
| 6 | Modelo baixado pela Loja ou caminho local | Loja se o item existir; senão caminho local configurável |
| 7 | ZIP na exportação (exigiria dependência nova, ex.: `archiver`, MIT) | **Não** no MVP; só pasta |
| 8 | Distribuir o módulo nas releases | **Não** — fica atrás da flag, fora da release |
| 9 | Player multi-faixa (P1) | **Não** agora |
| 10 | Versão/tag/merge da branch `feat/separador` | **Não mexer** em `main`, tags e versão; branch aberta para o Rafael |
| 11 | Se o G2 falhar | Cortar a Parte B e manter só separador e exportação |
