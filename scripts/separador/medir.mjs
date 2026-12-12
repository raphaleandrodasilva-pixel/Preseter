// Medidor do spike S0: lê WAVs PCM 16 bits e calcula duração, pico, RMS,
// SNR da reconstrução e matriz de correlação entre fontes.
// Uso: node medir.mjs <original.wav> <pasta-saida>
import fs from 'node:fs';
import path from 'node:path';

function readWav(file) {
  const buf = fs.readFileSync(file);
  if (buf.toString('ascii', 0, 4) !== 'RIFF') throw new Error(`não é RIFF: ${file}`);
  let pos = 12;
  let fmt = null;
  let data = null;
  while (pos + 8 <= buf.length) {
    const id = buf.toString('ascii', pos, pos + 4);
    const size = buf.readUInt32LE(pos + 4);
    const body = pos + 8;
    if (id === 'fmt ') {
      fmt = {
        format: buf.readUInt16LE(body),
        channels: buf.readUInt16LE(body + 2),
        sampleRate: buf.readUInt32LE(body + 4),
        bits: buf.readUInt16LE(body + 14),
      };
    } else if (id === 'data') {
      data = buf.subarray(body, Math.min(body + size, buf.length));
    }
    pos = body + size + (size % 2);
  }
  if (!fmt || !data) throw new Error(`WAV sem fmt/data: ${file}`);
  const frames = Math.floor(data.length / ((fmt.bits / 8) * fmt.channels));
  const pcm = new Float64Array(frames * fmt.channels);
  if (fmt.format === 1 && fmt.bits === 16) {
    for (let i = 0; i < pcm.length; i += 1) pcm[i] = data.readInt16LE(i * 2);
  } else if (fmt.format === 3 && fmt.bits === 32) {
    for (let i = 0; i < pcm.length; i += 1) pcm[i] = data.readFloatLE(i * 4);
  } else {
    throw new Error(`formato não suportado: format=${fmt.format} bits=${fmt.bits}`);
  }
  return { ...fmt, frames, pcm, float: fmt.format === 3 };
}

const db = (v) => (v <= 0 ? -Infinity : 20 * Math.log10(v));

/** Downmix mono, como float normalizado. */
function mono(w) {
  const scale = w.float ? 1 : 32768;
  const out = new Float64Array(w.frames);
  for (let i = 0; i < w.frames; i += 1) {
    let sum = 0;
    for (let c = 0; c < w.channels; c += 1) sum += w.pcm[i * w.channels + c] / scale;
    out[i] = sum / w.channels;
  }
  return out;
}

function peakRms(x) {
  let peak = 0;
  let acc = 0;
  for (let i = 0; i < x.length; i += 1) {
    const v = Math.abs(x[i]);
    if (v > peak) peak = v;
    acc += x[i] * x[i];
  }
  return { peak: db(peak), rms: db(Math.sqrt(acc / Math.max(1, x.length))) };
}

function correlate(a, b) {
  const n = Math.min(a.length, b.length);
  let sa = 0;
  let sb = 0;
  let sab = 0;
  for (let i = 0; i < n; i += 1) {
    sa += a[i] * a[i];
    sb += b[i] * b[i];
    sab += a[i] * b[i];
  }
  const den = Math.sqrt(sa * sb);
  return den > 0 ? sab / den : 0;
}

const originalPath = process.argv[2];
const outDir = process.argv[3];
const ref = readWav(originalPath);
const refMono = mono(ref);

console.log(`# ${path.basename(originalPath)}`);
console.log(`frames=${ref.frames} ch=${ref.channels} sr=${ref.sampleRate} dur=${(ref.frames / ref.sampleRate).toFixed(3)}s`);

const files = fs.readdirSync(outDir).filter((f) => f.toLowerCase().endsWith('.wav')).sort();
const stems = [];
for (const name of files) {
  const w = readWav(path.join(outDir, name));
  const m = mono(w);
  const { peak, rms } = peakRms(m);
  const durationOk = Math.abs(w.frames - ref.frames) <= 1;
  console.log(`${name}: frames=${w.frames} (${durationOk ? 'ok' : 'DIFERENTE'}) peak=${peak.toFixed(2)}dBFS rms=${rms.toFixed(2)}dBFS`);
  stems.push({ name, mono: m, frames: w.frames });
}

// Soma das faixas vs original
const n = ref.frames;
const sum = new Float64Array(n);
for (const s of stems) {
  for (let i = 0; i < Math.min(n, s.mono.length); i += 1) sum[i] += s.mono[i];
}
let err = 0;
let sig = 0;
for (let i = 0; i < n; i += 1) {
  const e = refMono[i] - sum[i];
  err += e * e;
  sig += refMono[i] * refMono[i];
}
const snr = 10 * Math.log10(sig / Math.max(1e-20, err));
console.log(`reconstrução: SNR = ${snr.toFixed(2)} dB`);

// Matriz de correlação contra as fontes verdadeiras (quando existirem)
const truthDir = path.join(path.dirname(originalPath));
const truths = fs.readdirSync(truthDir)
  .filter((f) => f.toLowerCase().endsWith('.wav') && f !== path.basename(originalPath))
  .sort();
if (truths.length > 0) {
  console.log('\ncorrelação (faixa separada × fonte verdadeira):');
  const header = ['', ...truths.map((t) => t.replace(/\.wav$/i, ''))].join('\t');
  console.log(header);
  for (const s of stems) {
    const cells = truths.map((t) => correlate(s.mono, mono(readWav(path.join(truthDir, t)))).toFixed(2));
    console.log([s.name, ...cells].join('\t'));
  }
} else {
  // Sem verdade: correlação entre as próprias faixas. Alto = suspeita de vazamento.
  console.log('\ncorrelação entre faixas separadas (alto = vazamento provável):');
  console.log(['', ...stems.map((s) => s.name.replace(/^target_\d+_|\.wav$/g, ''))].join('\t'));
  for (const a of stems) {
    const cells = stems.map((b) => correlate(a.mono, b.mono).toFixed(2));
    console.log([a.name.replace(/^target_\d+_|\.wav$/g, ''), ...cells].join('\t'));
  }
}
