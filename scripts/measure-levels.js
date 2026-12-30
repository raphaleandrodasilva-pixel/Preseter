#!/usr/bin/env node
/**
 * Mede o volume de instrumentos no motor (dispositivo nulo, sem placa de som).
 *
 * Toca o mesmo acorde (C3 C4 E4 G4 C5, velocity 100, 2,5 s) em cada
 * instrumento e programa, grava o Master e calcula o RMS (0,3 s a 2,5 s) e o
 * pico. O número é o do Master, depois do limitador de saída.
 *
 * Uso:
 *   node scripts/measure-levels.js [instrumentos] [--programs=N] [--out=pasta]
 *
 *   instrumentos: lista separada por vírgula de ids nativos (preseter.organ,
 *   preseter.jx, ...) ou caminhos de plugin (.vst3/.lv2). Padrão: todos os
 *   nativos. Plugins de terceiros tocam só o programa que abrem por padrão.
 *
 *   --only=8,10,29 mede só esses programas (um instrumento por vez).
 *   --velocity=127 toca forte (padrão 100). A coluna "limitador" mostra
 *   quanto o limitador de segurança (-1 dBFS) precisou cortar: 0 = sem clip.
 *   sampler:<arquivo> mede o sampler nativo com um SF2/SFZ (programa 0).
 *
 *   PRESETER_ENGINE escolhe o executável do motor (padrão: build Release).
 */
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const readline = require('readline');

const args = process.argv.slice(2);
const option = (name, fallback) => {
  const found = args.find((arg) => arg.startsWith(`--${name}=`));
  return found ? found.slice(name.length + 3) : fallback;
};
const NATIVE = ['preseter.organ', 'preseter.tines', 'preseter.piano', 'preseter.dx',
  'preseter.jx', 'preseter.dexed', 'preseter.zyn', 'preseter.synth2', 'preseter.sgm'];
/** Bibliotecas do Piano e do SGM (PRESETER_SOUNDS muda a pasta; padrão ~/PreseterSons). */
const SOUNDS = process.env.PRESETER_SOUNDS || path.join(os.homedir(), 'PreseterSons');
const positional = args.filter((arg) => !arg.startsWith('--'));
const plugins = positional.length ? positional.join(',').split(',').map((item) => item.trim()).filter(Boolean) : NATIVE;
const maxPrograms = Number(option('programs', '8'));
/** --velocity=N (padrão 100; use 127 para tocar forte). */
const VELOCITY = Math.max(1, Math.min(127, Number(option('velocity', '100'))));
const out = option('out', fs.mkdtempSync(path.join(os.tmpdir(), 'preseter-levels-')));
fs.mkdirSync(out, { recursive: true });

const resources = '/opt/Preseter/resources';
const exe = process.env.PRESETER_ENGINE || path.join(__dirname, '..', 'engine', 'build', 'PreseterEngine_artefacts', 'Release',
  process.platform === 'win32' ? 'PreseterEngine.exe' : 'PreseterEngine');
const child = spawn(exe, [], { stdio: ['pipe', 'pipe', 'ignore'], env: { ...process.env, PRESETER_NULL_AUDIO: '1' } });
const pending = new Map();
let nextId = 1;
let readyResolve;
const ready = new Promise((resolve) => (readyResolve = resolve));
readline.createInterface({ input: child.stdout }).on('line', (line) => {
  let message;
  try { message = JSON.parse(line); } catch { return; }
  if (message.event === 'ready') readyResolve();
  else if (pending.has(message.id)) {
    const handler = pending.get(message.id);
    pending.delete(message.id);
    message.ok ? handler.resolve(message.result) : handler.reject(new Error(message.error));
  }
});
const request = (cmd, payload = {}, timeoutMs = 120000) => new Promise((resolve, reject) => {
  const id = nextId++;
  const timer = setTimeout(() => { pending.delete(id); reject(new Error(`timeout ${cmd}`)); }, timeoutMs);
  pending.set(id, {
    resolve: (value) => { clearTimeout(timer); resolve(value); },
    reject: (error) => { clearTimeout(timer); reject(error); },
  });
  child.stdin.write(JSON.stringify({ id, cmd, ...payload }) + '\n');
});
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** RMS (dBFS, média L/R) e pico de um WAV PCM de 16/24/32 bits. */
function analyse(file) {
  const data = fs.readFileSync(file);
  let offset = 12;
  let channels = 2; let rate = 48000; let bits = 24; let start = 0; let size = 0;
  while (offset + 8 <= data.length) {
    const id = data.toString('ascii', offset, offset + 4);
    const length = data.readUInt32LE(offset + 4);
    if (id === 'fmt ') {
      channels = data.readUInt16LE(offset + 10);
      rate = data.readUInt32LE(offset + 12);
      bits = data.readUInt16LE(offset + 22);
    } else if (id === 'data') {
      start = offset + 8;
      size = Math.min(length, data.length - start);
    }
    offset += 8 + length + (length & 1);
  }
  const bytes = bits / 8;
  const frames = Math.floor(size / (bytes * channels));
  const read = (frame, channel) => {
    const at = start + (frame * channels + channel) * bytes;
    if (bits === 16) return data.readInt16LE(at) / 32768;
    if (bits === 24) return data.readIntLE(at, 3) / 8388608;
    return data.readInt32LE(at) / 2147483648;
  };
  let peak = 0; let sum = 0; let count = 0;
  for (let frame = 0; frame < frames; frame += 1) {
    for (let channel = 0; channel < Math.min(2, channels); channel += 1) {
      const value = read(frame, channel);
      peak = Math.max(peak, Math.abs(value));
      if (frame >= 0.3 * rate && frame < 2.5 * rate) { sum += value * value; count += 1; }
    }
  }
  const rms = count ? Math.sqrt(sum / count) : 0;
  return { rmsDb: rms > 0 ? 20 * Math.log10(rms) : -Infinity, peak };
}

const chord = [48, 60, 64, 67, 72];
const median = (values) => {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
};

(async () => {
  await Promise.race([ready, sleep(5000)]);
  await request('audioStart', { type: 'Null (virtual)', output: 'Null (virtual)', input: '', sampleRate: 48000, bufferSize: 512 });
  const summary = [];
  for (const plugin of plugins) {
    // sampler:<arquivo SF2/SFZ> mede o sampler nativo com um arquivo de sons.
    const samplerFile = plugin.startsWith('sampler:') ? plugin.slice('sampler:'.length) : null;
    const external = !samplerFile && (plugin.includes('/') || plugin.includes('\\'));
    const layerId = `levels-${summary.length}`;
    const extra = plugin === 'preseter.synth2' ? { factoryPatches: path.join(resources, 'synth2-presets') }
      : plugin === 'preseter.zyn' ? { zynBankDir: path.join(resources, 'zyn', 'banks'), zynUserDir: path.join(out, 'zyn-user') }
        : plugin === 'preseter.piano' ? { samplePath: path.join(SOUNDS, 'Salamander/SalamanderGrandPiano-master/Salamander Grand Piano V3.sfz') }
          : plugin === 'preseter.sgm' ? { samplePath: path.join(SOUNDS, 'Archive/SGM/SGM-V2.01.sf2') }
            : {};
    let info;
    try {
      info = await request('load', samplerFile
        ? { plugin: 'preseter.sampler', layerId, samplePath: samplerFile, bank: 0, programIndex: 0, loop: false, velocity: 1, polyphony: 64 }
        : external ? { path: plugin, layerId } : { plugin, layerId, ...extra });
      if (samplerFile) info = { ...info, name: `Sampler ${path.basename(samplerFile).slice(0, 10)}`, programCount: 1, programNames: [] };
    } catch (error) {
      console.log(`${plugin}: falhou ao carregar (${error.message})`);
      continue;
    }
    const names = info.programNames || [];
    const count = Math.max(1, info.programCount || names.length || 1);
    const only = option('only', '');
    const picks = only ? only.split(',').map(Number)
      : external ? [0]
      : count <= maxPrograms ? [...Array(count).keys()]
        : [...Array(maxPrograms).keys()].map((index) => Math.round(index * (count - 1) / (maxPrograms - 1)));
    const levels = [];
    let worstLimiter = 0;
    // Alguns plugins abrem vazios (Numa Player): --program=N escolhe o programa
    // antes de medir. Eles também carregam samples em segundo plano depois disso.
    if (external) {
      console.log(`${info.name}: ${count} programa(s)${names.length ? `, ex.: ${names.slice(0, 3).join(' | ')}` : ''}`);
      const program = option('program', '');
      if (program !== '') {
        try { await request('setProgram', { layerId, index: Number(program) }); } catch (error) { console.log(`setProgram falhou: ${error.message}`); }
      }
      await sleep(Number(option('settle', '8000')));
    }
    for (const program of picks) {
      if (!external) { try { await request('setProgram', { layerId, index: program }); } catch { /* sem programas */ } }
      await sleep(500);
      const file = path.join(out, `${summary.length}-${program}.wav`);
      await request('diagnostics'); // zera o pico do limitador
      await request('recordStart', { path: file });
      for (const note of chord) await request('noteOn', { note, velocity: VELOCITY });
      await sleep(2500);
      for (const note of chord) await request('noteOff', { note });
      await sleep(600);
      await request('recordStop');
      const { rmsDb, peak } = analyse(file);
      const limiterDb = (await request('diagnostics')).audio?.limiterReductionDb ?? 0;
      worstLimiter = Math.max(worstLimiter, limiterDb);
      levels.push(rmsDb);
      const name = (names[program] || info.name || '').slice(0, 28);
      console.log(`${(info.name || plugin).padEnd(18)} ${String(program).padStart(4)} ${name.padEnd(28)} RMS ${rmsDb.toFixed(1).padStart(6)} dBFS  pico ${peak.toFixed(2)}  limitador ${limiterDb > 0.05 ? `-${limiterDb.toFixed(1)} dB` : '0'}`);
    }
    await request('unload', { layerId }).catch(() => null);
    const audible = levels.filter((value) => value > -60);
    if (audible.length) summary.push({ name: info.name || plugin, median: median(audible), min: Math.min(...audible), max: Math.max(...audible), limiter: worstLimiter });
  }
  console.log('\nMediana por instrumento (programas acima de -60 dBFS):');
  for (const item of summary) {
    console.log(`  ${item.name.padEnd(18)} ${item.median.toFixed(1).padStart(6)} dBFS  (faixa ${item.min.toFixed(1)} a ${item.max.toFixed(1)})  pior limitador ${item.limiter > 0.05 ? `-${item.limiter.toFixed(1)} dB` : '0'}`);
  }
  console.log(`\nWAVs em ${out}`);
  child.stdin.end();
  setTimeout(() => process.exit(0), 300);
})().catch((error) => {
  console.error('FAIL', error.message);
  child.kill();
  process.exit(1);
});
