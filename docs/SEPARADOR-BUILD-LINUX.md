# Separador de faixas — guia de build no Linux (Ubuntu)

Para reconstruir o ambiente e refazer a etapa **S0** (`docs/SEPARADOR-E-TIMBRE.md`) depois de formatar o PC.

Tempo esperado: 15-25 min (a maior parte é compilar o Eigen/projeto e baixar 135 MB de modelos).

---

## 1. Pacotes

```bash
sudo apt update
sudo apt install -y git curl build-essential cmake libasound2-dev libopenblas-dev
```

`libopenblas-dev` é o que dá velocidade ao separador. Sem ele o build cai para OpenMP e fica ~2-4× mais lento.

Node 22+ (para o app e para o medidor):

```bash
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs
```

## 2. O repositório

```bash
git clone https://github.com/raphaleandrodasilva-pixel/Preseter.git
cd Preseter
git checkout feat/separador
npm ci
npm run build:engine:linux
npm test
```

> A branch `feat/separador` tem a spec e o relatório do spike. O código do separador
> ainda **não** é do app: a S0 é só validação.

## 3. O separador (um comando)

```bash
./scripts/separador/build-demucs.sh            # padrão: ~/preseter-separador
# ou
./scripts/separador/build-demucs.sh /caminho/qualquer
```

O script faz:

1. clona `sevagh/demucs.cpp`;
2. baixa **as dependências fixadas** (Eigen `dd8c71e`, libnyquist `767efd9`, googletest `e4fdb87`) — via tarball, sem `git submodule`;
3. configura com OpenBLAS (com fallback automático para OpenMP);
4. compila `demucs.cpp.main` e `demucs_mt.cpp.main`;
5. baixa os modelos GGML (`htdemucs` 80 MiB e `htdemucs_6s` 53 MiB).

Se você já tiver a pasta e só quiser recompilar, é seguro rodar de novo.

## 4. Testar com uma música

```bash
./scripts/separador/testar.sh "musica.mp3" 60 120 6s
```

| Argumento | Significado | Padrão |
|---|---|---|
| 1 | arquivo de áudio | obrigatório |
| 2 | segundos | 60 |
| 3 | início (segundos) | 0 |
| 4 | modelo (`4s` ou `6s`) | `6s` |

Saída: `testdata/saida-6s/*.wav` (float32), tempo total e as medições
(duração, pico, RMS, SNR de reconstrução e correlação entre faixas).

Variáveis úteis:

```bash
PRESETER_SEPARADOR=/caminho/preseter-separador ./scripts/separador/testar.sh ...
FFMPEG=/usr/bin/ffmpeg ./scripts/separador/testar.sh ...
```

## 5. Armadilhas já resolvidas (não repita)

| Armadilha | O que acontece | Solução |
|---|---|---|
| `git submodule update` | trava / não baixa | usar os tarballs (o script já faz) |
| Eigen 3.4.0 de release | `error C2665: resize` no MSVC | **não usar**; fixar `dd8c71e` |
| `-DUSE_OPENBLAS=ON` sem a lib | configure falha | `libopenblas-dev`, ou deixe o fallback agir |
| Modelos no lugar errado | `demucs_model_load returned false` | modelo `.bin` é o 1º argumento do CLI |
| 4 threads em 2 núcleos | pode não acelerar | teste `nproc`; às vezes menos threads é melhor |
| `nohup` esquecido | separação morre ao fechar o terminal | rodar em `tmux`/`screen` para músicas longas |

> No Linux **não** são necessários os patches de MSVC que o relatório descreve
> (flags `/O2`, `project()` antes das flags, `.string()` no `write_audio_file`).
> O `CMakeLists.txt` original é escrito para GCC/Clang.

## 6. O que comparar com o Windows

O spike foi medido num i3-6006U (2 núcleos, 2016): **9,0 min para 60 s** com o modelo 6s
e 6,4 GB de pico. Espere bem menos aqui, mas **meça** — não assuma.

Registre em `docs/SEPARADOR-RELATORIO.md` (seção 6) os números da máquina nova.

## 7. Decisão que ficou aberta (G0)

O relatório aponta que, no trecho de teste, a faixa **`piano` saiu praticamente vazia**
(−49,6 dB RMS) — o teclado provavelmente caiu em `other`/`guitar`. Para o caso de uso
principal (tecladista), isso é o que precisa ser resolvido antes de seguir para a S1.

Ao repetir o teste: ouça `other` e `piano` e veja onde o teclado está.
