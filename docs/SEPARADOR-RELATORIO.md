# Relatório — Separador de faixas (S0)

Spike da etapa **S0** da spec `docs/SEPARADOR-E-TIMBRE.md`.
Branch: `feat/separador` (a partir de `main` @ `fc24418`).
Data: 03/12/2026.
Ambiente: Windows x64, MSVC 14.44.35207 (VS 2022 Build Tools), CMake 4.4.4.

> Status: **concluída** — aguardando o G0 (julgamento de ouvido com música real).
> Medidor: `scripts/separador/medir.mjs`.
> Build do separador no Linux: `docs/SEPARADOR-BUILD-LINUX.md` (`scripts/separador/build-demucs.sh`).

---

## 1. Toolchain

| Item | Resultado |
|---|---|
| CMake | 4.4.4 — presente |
| Compilador | MSVC 14.44.35207 (x64) — presente |
| Node | presente |
| ffmpeg | `node_modules/ffmpeg-static/ffmpeg.exe` |
| **Máquina de teste** | **Intel i3-6006U, 2 núcleos / 4 threads, 2,0 GHz (2016)** — bem abaixo de um PC moderno. Os tempos medidos são um piso pessimista |

## 2. ffmpeg embarcado — filtros necessários

`ffmpeg -filters` no binário do `ffmpeg-static`:

| Filtro | Presente |
|---|---|
| `loudnorm` | sim |
| `alimiter` | sim |
| `amix` | sim |
| `asetrate` | sim |
| `atempo` | sim |
| **`rubberband`** | **sim** |

Consequência: a transposição da S3 pode usar `rubberband` (melhor que `asetrate/atempo`), então o aviso de "±5 semitons deforma a voz" fica mais leve.

## 3. Separador escolhido

`sevagh/demucs.cpp` — port em C++/Eigen do Demucs v4 (hybrid transformer).

- Licença do código: **MIT** (verificado em `LICENSE`).
- Modelos suportados: `hdemucs_mmi` (v3), `htdemucs` (4s), `htdemucs_6s` (6s), `htdemucs_ft` (4 modelos).
- **`htdemucs_6s` existe** (era dúvida da spec, §19 e decisão 4) → a opção de 6 faixas é viável.

### Pesos (GGML)

Origem: `huggingface.co/datasets/Retrobear/demucs.cpp`.

| Arquivo | Tamanho |
|---|---|
| `ggml-model-htdemucs-4s-f16.bin` | 83.994.361 B (80,1 MiB) |
| `ggml-model-htdemucs-6s-f16.bin` | 54.855.129 B (52,3 MiB) |
| `ggml-model-htdemucs_ft_*` (4) | 83.994.361 B cada |
| `ggml-model-hdemucs_mmi-v3-f16.bin` | 167.294.211 B (159,5 MiB) |

Licença declarada no dataset card: **MIT**. Origem declarada: pesos do Demucs (Meta) e corpus **MUSDB18** citado.

> **Observação registrada:** os pesos são declarados MIT, mas o corpus de treino (MUSDB18) é de uso acadêmico. Como o plano é **baixar o modelo pela Loja** (sem redistribuir no instalador), o risco de distribuição fica baixo. Registrar a origem em `credits.ts`.

### Modelo GGML: menor que o esperado

Os 4s têm **80 MiB**, não os ~300 MB estimados no plano. Isso **facilita** a decisão de empacotamento:
- binário do CLI: alguns MB;
- pesos: 80 MiB (4s) ou 135 MiB (4s + 6s).
Ainda vale baixar pela Loja, mas o argumento de tamanho pesa menos.

## 4. Adaptações necessárias para compilar com MSVC

O `CMakeLists.txt` do projeto é escrito para GCC/Clang e **não compila no Windows sem patch**. Achados (todos contornados no spike, e a repetir na integração):

1. `cmake_minimum_required(VERSION 3.0)` — o CMake 4.x recusa políticas < 3.5. Trocar para 3.5.
2. `set(CMAKE_CXX_FLAGS "-Wall -Wextra")` — o MSVC interpreta `-Wextra` como `/Wextra` → `error D8021`. Precisa de flags por compilador.
3. `CMAKE_CXX_FLAGS_RELEASE` com `-Ofast -march=native -fno-...` — inválido no MSVC. Equivalente usado: `/O2 /Ob2 /fp:fast /arch:AVX2`.
4. **Ordem**: as flags são definidas **antes** do `project()`. Nessa posição a variável `MSVC` ainda não existe, então `if (MSVC)` é falso. O `project()` precisa vir antes.
5. `USE_OPENBLAS=ON` é o padrão e exige `find_package(BLAS REQUIRED)` — não existe no Windows. Usar `-DUSE_OPENBLAS=OFF` (cai no ramo OpenMP, que o MSVC tem: `-openmp`).
6. `add_subdirectory(vendor/googletest)` é incondicional; sem o submódulo, o configure falha. Guardar por `if (EXISTS ...)`.
7. `git submodule update` travou (7 processos parados, nada baixado em ~10 min). Contornado com tarballs dos **commits fixados**:
   - `vendor/eigen` → `dd8c71e62852b2fe429edb6682ac91fd1c578a26` (2023-11-23, via API do GitLab — o endpoint `/archive/` responde com desafio Cloudflare);
   - `vendor/libnyquist` → `767efd97cdd7a281d193296586e708490eb6e54f`.
8. **Atenção:** a release **Eigen 3.4.0 não serve**. Compila até `src/crosstransformer.cpp`, onde o MSVC falha com
   `error C2665: resize … não é possível converter 'const std::array<int,3>' em 'const Eigen::DSizes<__int64,3> &'` (Tensor.h:398).
   O commit fixado tem sobrecargas de `resize` (`std::array<Index,N>` e `Sizes<...>`) que a 3.4.0 não tem.
   **A integração tem de fixar a mesma Eigen**, senão o build quebra.
9. `cli-apps/demucs.cpp:230` e `cli-apps/demucs_mt.cpp:227` — `write_audio_file(waveform, p_target)` passa um `std::filesystem::path` onde a função espera `std::string`; o GCC converte, o MSVC não (`error C2664`). Patch: `p_target.string()`.
10. Artefatos gerados: `demucs.cpp.main.exe` (2,9 MB), `demucs_mt.cpp.main.exe` (2,9 MB) e `demucs.cpp.lib.lib` (19,9 MB, estática — não precisa ser embarcada).

### Interface do CLI (para a S1)

```
demucs.cpp.main    <modelo.bin> <entrada.wav> <pasta-saida>
demucs_mt.cpp.main <modelo.bin> <entrada.wav> <pasta-saida> <threads>
```

Saída por faixa: `target_0_drums.wav`, `target_1_bass.wav`, `target_2_other.wav`, `target_3_vocals.wav`,
e no modelo 6s também `target_4_guitar.wav` e `target_5_piano.wav`.

Implicações para a S1: **há progresso parseável** — cada worker imprime `[THREAD n] (xx.xxx%)`. Basta ler a maior
porcentagem entre as threads. Não é uma barra contínua, mas dá para estimar e mostrar avanço real.
O carregamento do modelo custa ~0,84 s (não é o gargalo; o gargalo é a inferência).

## 5. Material de teste

O repositório não tem áudio. Gerado material **sintético** (o spec permite, §2), em `testdata/sintetico/`:

| Arquivo | Conteúdo |
|---|---|
| `bateria.wav` | ruído rosa com gate em 0,5 s (transiente) |
| `baixo.wav` | senoide 55 Hz com tremolo 3 Hz |
| `teclado.wav` | senoide 440 Hz com tremolo 0,5 Hz |
| `mix.wav` | soma dos três (amix, `normalize=0`, ganhos 0,9/0,9/0,7) |

60 s, 44.1 kHz, estéreo, PCM 16 bits.

> **Aviso:** material sintético serve para medir tempo, duração e se o pipeline funciona. **Não serve para julgar qualidade** — o modelo foi treinado em música. O veredito de ouvido do G0 exige música real: colocar MP3s em `testdata/musicas/` e repetir.

## 6. Medições

### 6.1 Modelo 4 faixas (`htdemucs`, 84 MB)

| Métrica | Valor |
|---|---|
| Áudio de entrada | 60 s, 44,1 kHz, estéreo |
| **Tempo total** | **12,23 min** |
| **Razão** | **12,2× o tempo real** |
| Carga do modelo | 0,84 s |
| **RAM de pico** | **5,75 GB** |
| Faixas geradas | 4 |
| Duração de cada faixa | 2.646.000 amostras = 60,000 s (**idêntica**, ±0) |
| Formato de saída | **WAV float32**, estéreo, 44,1 kHz (21,2 MB por faixa) |
| SNR da reconstrução | **22,03 dB** (acima do alerta de 15 dB) |

Pico/RMS por faixa:

| Faixa | Pico | RMS |
|---|---|---|
| `target_0_drums` | −13,89 dBFS | −28,97 dBFS |
| `target_1_bass` | −17,49 dBFS | −32,57 dBFS |
| `target_2_other` | −10,69 dBFS | −29,59 dBFS |
| `target_3_vocals` | −40,37 dBFS | −58,84 dBFS |

`vocals` quase silenciosa (−58,8 dB RMS) — **correto**, o mix sintético não tem voz.

### 6.2 Extrapolação para música real

Com 12,2× o tempo real **nesta máquina**:

| Duração da música | Tempo estimado |
|---|---|
| 3:00 | ~37 min |
| 4:00 | ~49 min |
| 5:00 | ~61 min |

O critério da spec é **≤ 5 min por música**. Nesta máquina, fica **~10× acima**.

> Isso não invalida o separador — invalida a *expectativa de tempo* num PC fraco. Precisa de decisão no G0:
> ou o alvo é um PC moderno (mais núcleos), ou o produto assume tempos longos com fila em segundo plano,
> ou se avalia um modelo mais leve.

### 6.3 Memória

5,75 GB de pico é alto para um PC de 8 GB (vai paginar). Registrar como requisito mínimo realista:
**8 GB livres**, idealmente 16 GB.

### 6.4 O que o material sintético **não** prova

A matriz de correlação mostra que o modelo distribuiu os tons sintéticos de forma arbitrária
(o tom de 55 Hz foi para `drums`, o de 440 Hz para `bass`/`other`). Isso é esperado: o modelo foi treinado
em música. **Nenhuma conclusão de qualidade pode sair daqui.** O julgamento de ouvido do G0 exige música real.

### 6.5 Modelo 6 faixas (`htdemucs_6s`, 53 MB)

| Métrica | Valor |
|---|---|
| Áudio de entrada | 60 s, 44,1 kHz, estéreo |
| **Tempo total** | **10,42 min** (10,4× o tempo real) |
| **RAM de pico** | **6,01 GB** |
| Faixas geradas | 6 (`drums`, `bass`, `other`, `vocals`, `guitar`, `piano`) |
| Duração de cada faixa | 2.646.000 amostras = 60,000 s (**idêntica**) |
| SNR da reconstrução | **15,75 dB** (pior que o 4s, dentro do alerta) |

Pico/RMS:

| Faixa | Pico | RMS | Comentário |
|---|---|---|---|
| `drums` | −12,03 | −31,94 | |
| `bass` | −17,14 | −27,14 | |
| `piano` | −23,74 | −33,07 | **o "teclado" sintético foi para piano** |
| `other` | −27,74 | −59,31 | quase vazio |
| `vocals` | −33,54 | −57,84 | vazio (sem voz no mix) |
| `guitar` | −23,34 | −57,59 | vazio (sem guitarra no mix) |

Correlação com as fontes verdadeiras (o que mais importa para o caso do Rafael):

| Faixa separada | × bateria | × baixo | × teclado |
|---|---|---|---|
| `drums` | **0,94** | 0,00 | 0,05 |
| `bass` | 0,07 | **0,93** | 0,25 |
| `piano` | 0,03 | 0,00 | **0,83** |

**O `htdemucs_6s` acertou a atribuição neste material**, enquanto o 4s embaralhou (jogou o tom de 55 Hz em `drums`).
Para o caso de uso do Rafael — **ter o teclado/piano em faixa própria** — isso é o argumento mais forte a favor do 6s.

Em compensação, o 6s reconstrói pior (15,75 dB contra 22,03 dB).

### 6.6 Música real — Felipe Rodrigues, "Grandes Coisas" (ao vivo)

Trecho 2:00–3:00, MP3 192 kbps 48 kHz → WAV 44,1 kHz estéreo. Modelo 6s.

| Métrica | Valor |
|---|---|
| **Tempo** | **8,97 min** (8,97× tempo real) |
| **RAM de pico** | **6,43 GB** |
| Faixas | 6, duração exata |
| Reconstrução | **22,08 dB** |
| Modelo 6s em material real | igualou o 4s em reconstrução (o sintético tinha piorado) |

Níveis:

| Faixa | Pico | RMS |
|---|---|---|
| `drums` | −2,72 | −16,72 |
| `bass` | −11,07 | −20,42 |
| `other` | −9,54 | −28,29 |
| `vocals` | −1,99 | −17,17 |
| `guitar` | −6,17 | −23,49 |
| **`piano`** | −18,95 | **−49,58** |

**Achado importante — `piano` saiu praticamente vazio** (−49,6 dB RMS, só transientes).
Duas explicações possíveis:
1. o trecho realmente não tem teclado/piano; ou
2. o teclado caiu em `other`/`guitar` — a fraqueza conhecida do `6s`, que o próprio plano previa.

Isso vai direto ao ponto que importa para o Rafael (tecladista). Precisa ser resolvido no ouvido:
ouvir `03 Outros` e `06 Piano` e ver onde o teclado foi parar.

Correlação entre faixas separadas (proxy de vazamento): todas baixas (máx. **0,32** entre `other` e `guitar`),
sem sinal de contaminação grosseira.

## 7. Conclusão e recomendação

### O que ficou provado

1. **O pipeline funciona de ponta a ponta no Windows/MSVC**, offline, sem Python.
2. **As faixas têm duração exata** e o conjunto reconstrói o original (22 dB no 4s).
3. **O 6s separa piano** de forma convincente no material de teste — o que é o requisito real do Rafael.
4. Modelo em **80 MiB (4s) / 53 MiB (6s)**, binário de **2,9 MB**. Cabe folgado na Loja, e o argumento de tamanho pesa menos que o previsto.
5. Binário e pesos, licenças declaradas **MIT** (origem MUSDB18 registrada).

### O que **não** ficou provado

1. **Qualidade em música real.** O material é sintético; o modelo foi treinado em música. Nenhum número aqui decide o G0.
2. **Tempo aceitável.** 12,2× o tempo real nesta máquina (i3-6006U, 2016) = ~49 min para uma música de 4 min.

### Recomendações para a decisão (G0)

- **Rodar o mesmo teste com 2-3 músicas reais** antes de qualquer coisa. Sem isso, o G0 não tem base.
- **Considerar o 6s como padrão**, não o 4s: para o caso de uso (tecladista querendo piano separado), o 6s resolve melhor, e é mais rápido aqui (10,4 min contra 12,2).
- **Tratar o tempo como requisito de produto**: ou o alvo é um PC com mais núcleos, ou a UI assume fila em segundo plano com estimativa honesta ("≈15 min nesta máquina").
- **RAM é requisito real**: 6 GB de pico. Mínimo prático: 8 GB livres; 16 GB recomendado. Isso precisa entrar na Loja/instalação como aviso.
- **Converter para FLAC 16 bits** na S1 (a origem é MP3 16 bits; float32/24 bits não agrega). Estimativa corrigida de disco: umas **250 MB por música em 6 faixas** (a spec dizia ~200 MB para 4).

### Veredito técnico

**GO condicional.** O separador compila, roda e produz faixas corretas; o que falta é o veredito de ouvido com música real e uma decisão sobre o tempo em hardware fraco.
