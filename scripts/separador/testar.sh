#!/usr/bin/env bash
# Roda o separador num arquivo de áudio e mede o resultado.
#
#   ./testar.sh <musica.mp3> [segundos=60] [inicio=0] [4s|6s=6s]
#
# Exemplo (trecho de 60 s a partir de 2:00, modelo de 6 faixas):
#   ./testar.sh "musica.mp3" 60 120 6s
#
# Variáveis:
#   PRESETER_SEPARADOR  pasta gerada pelo build-demucs.sh (padrão: ~/preseter-separador)
#   FFMPEG              binário do ffmpeg (padrão: node_modules/ffmpeg-static/ffmpeg)
set -euo pipefail

ARQ="${1:?uso: ./testar.sh <arquivo> [segundos] [inicio] [4s|6s]}"
SEG="${2:-60}"
INI="${3:-0}"
MODELO="${4:-6s}"

AQUI="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO="$(cd "$AQUI/../.." && pwd)"
SEP="${PRESETER_SEPARADOR:-$HOME/preseter-separador}"

case "$MODELO" in
  4s) MODELO_BIN="ggml-model-htdemucs-4s-f16.bin" ;;
  6s) MODELO_BIN="ggml-model-htdemucs-6s-f16.bin" ;;
  *) echo "modelo inválido: $MODELO (use 4s ou 6s)"; exit 1 ;;
esac

EXE="$SEP/demucs.cpp/build/demucs_mt.cpp.main"
[ -x "$EXE" ] || EXE="$SEP/demucs.cpp/build/Release/demucs_mt.cpp.main.exe"
[ -x "$EXE" ] || { echo "binário não encontrado em $SEP (rode build-demucs.sh)"; exit 1; }

MODEL="$SEP/ggml/$MODELO_BIN"
[ -s "$MODEL" ] || { echo "modelo não encontrado: $MODEL"; exit 1; }

if [ -z "${FFMPEG:-}" ]; then
  if [ -x "$REPO/node_modules/ffmpeg-static/ffmpeg" ]; then
    FFMPEG="$REPO/node_modules/ffmpeg-static/ffmpeg"
  else
    FFMPEG="ffmpeg"
  fi
fi

SAIDA="$REPO/testdata/saida-$MODELO"
mkdir -p "$SAIDA"
rm -f "$SAIDA"/*.wav

WAV="$(mktemp --suffix=.wav)"
trap 'rm -f "$WAV"' EXIT

echo "== cortando ${SEG}s a partir de ${INI}s"
"$FFMPEG" -y -hide_banner -loglevel error -ss "$INI" -t "$SEG" -i "$ARQ" \
  -ar 44100 -ac 2 -c:a pcm_s16le "$WAV"

echo "== separando com $MODELO (4 threads)"
INICIO_TS="$(date +%s)"
if command -v /usr/bin/time >/dev/null 2>&1; then
  /usr/bin/time -v "$EXE" "$MODEL" "$WAV" "$SAIDA" 4 2>"$SAIDA/.time.log" || true
  grep -E "Maximum resident|Elapsed \(wall" "$SAIDA/.time.log" || true
else
  "$EXE" "$MODEL" "$WAV" "$SAIDA" 4 >/dev/null
fi
FIM_TS="$(date +%s)"

echo "== tempo: $((FIM_TS - INICIO_TS)) s para ${SEG}s de áudio"
ls -lh "$SAIDA"/*.wav

if command -v node >/dev/null 2>&1 && [ -f "$AQUI/medir.mjs" ]; then
  echo
  node "$AQUI/medir.mjs" "$WAV" "$SAIDA" || true
fi
