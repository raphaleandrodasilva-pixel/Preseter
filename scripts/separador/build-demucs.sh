#!/usr/bin/env bash
# Compila o separador (demucs.cpp) e baixa os modelos GGML.
#
#   ./build-demucs.sh [pasta-destino]
#
# Padrão da pasta: ~/preseter-separador
#
# Requisitos (Ubuntu/Debian):
#   sudo apt install -y git curl build-essential cmake libopenblas-dev
#
# Observações que custaram horas no spike (docs/SEPARADOR-RELATORIO.md):
#   * As dependências são FIXADAS em commits. O tarball de release do Eigen
#     (3.4.0) NÃO compila com MSVC e não é o que o projeto espera.
#   * Os submódulos do repositório podem travar; por isso baixamos tarballs.
set -euo pipefail

DEST="${1:-$HOME/preseter-separador}"
DEMUCS_REPO="https://github.com/sevagh/demucs.cpp.git"

EIGEN_SHA="dd8c71e62852b2fe429edb6682ac91fd1c578a26"
NYQ_SHA="767efd97cdd7a281d193296586e708490eb6e54f"
GTEST_SHA="e4fdb87e76b9fc4b01c54ad81aea19d6e994b994"

EIGEN_URL="https://gitlab.com/api/v4/projects/libeigen%2Feigen/repository/archive.tar.gz?sha=${EIGEN_SHA}"
NYQ_URL="https://codeload.github.com/ddiakopoulos/libnyquist/tar.gz/${NYQ_SHA}"
GTEST_URL="https://codeload.github.com/google/googletest/tar.gz/${GTEST_SHA}"

MODEL_BASE="https://huggingface.co/datasets/Retrobear/demucs.cpp/resolve/main"
MODELS="ggml-model-htdemucs-4s-f16.bin ggml-model-htdemucs-6s-f16.bin"

say() { printf '\n== %s\n' "$1"; }

say "Destino: $DEST"
mkdir -p "$DEST"
cd "$DEST"

if [ ! -d demucs.cpp/.git ]; then
  say "Clonando demucs.cpp"
  git clone --depth 1 "$DEMUCS_REPO" demucs.cpp
else
  say "demucs.cpp já existe; usando como está"
fi
cd demucs.cpp

# Baixa um tarball e extrai no diretório do submódulo (sem git).
fetch_dep() {
  local url="$1" dir="$2" name="$3"
  if [ -s "$dir/CMakeLists.txt" ]; then
    say "$name já presente"
    return
  fi
  say "Baixando $name"
  local tmp
  tmp="$(mktemp -d)"
  curl -fsSL "$url" | tar -xz -C "$tmp" --strip-components=1
  mkdir -p "$dir"
  cp -a "$tmp/." "$dir/"
  rm -rf "$tmp"
}

fetch_dep "$EIGEN_URL" vendor/eigen "Eigen ($EIGEN_SHA)"
fetch_dep "$NYQ_URL" vendor/libnyquist "libnyquist ($NYQ_SHA)"
fetch_dep "$GTEST_URL" vendor/googletest "googletest ($GTEST_SHA)"

say "Configurando (OpenBLAS)"
rm -rf build
if ! cmake -S . -B build -DCMAKE_BUILD_TYPE=Release -DUSE_OPENBLAS=ON >/tmp/demucs-cfg.log 2>&1; then
  say "OpenBLAS indisponível; caindo para OpenMP (mais lento)"
  rm -rf build
  cmake -S . -B build -DCMAKE_BUILD_TYPE=Release -DUSE_OPENBLAS=OFF
fi

say "Compilando"
cmake --build build -j"$(nproc)" --target demucs.cpp.main demucs_mt.cpp.main

# Modelos ficam fora do código, ao lado da pasta de build.
cd "$DEST"
mkdir -p ggml
for m in $MODELS; do
  if [ -s "ggml/$m" ]; then
    say "$m já baixado"
  else
    say "Baixando $m"
    curl -fL --progress-bar -o "ggml/$m" "$MODEL_BASE/$m"
  fi
done

say "Pronto"
ls -lh "$DEST/demucs.cpp/build/demucs.cpp.main" "$DEST/demucs.cpp/build/demucs_mt.cpp.main" 2>/dev/null || \
  ls -lh "$DEST/demucs.cpp/build/"*/demucs.cpp.main "$DEST/demucs.cpp/build/"*/demucs_mt.cpp.main 2>/dev/null || true
ls -lh "$DEST/ggml"
printf '\nUse: ./testar.sh <musica.mp3> 60 120 6s\n'
