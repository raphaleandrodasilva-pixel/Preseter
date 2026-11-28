#!/usr/bin/env node
/**
 * Mede o custo de carregar os efeitos dos barramentos do concert (Aux 1 =
 * Reverb, Aux 2 = Delay) e de um insert de patch (EQ), que é o que a primeira
 * troca de patch depois de abrir um concert faz.
 *
 *   node scripts/bench-insert-load.js
 */
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const readline = require('readline');

function findEngine() {
  const explicit = process.env.PRESETER_ENGINE;
  if (explicit) return explicit;
  const exe = process.platform === 'win32' ? 'PreseterEngine.exe' : 'PreseterEngine';
  const base = path.join(__dirname, '..', 'engine', 'build', 'PreseterEngine_artefacts');
  return ['Release', 'Debug', 'RelWithDebInfo', '.']
    .map((dir) => path.join(base, dir, exe))
    .find((candidate) => fs.existsSync(candidate));
}

const engine = findEngine();
if (!engine || !fs.existsSync(engine)) {
  console.error('Motor não encontrado. Compile o engine primeiro.');
  process.exit(2);
}

const root = path.join(__dirname, '..', 'vendor', 'calfnxt', 'plugins');
const EFFECTS = {
  reverb: path.join(root, 'calfNXTReverb.vst3'),
  delay: path.join(root, 'calfNXTDelay.vst3'),
  eq: path.join(root, 'calfNXTEqualizer.vst3'),
  stereo: path.join(root, 'calfNXTStereo.vst3'),
};

const child = spawn(engine, [], { stdio: ['pipe', 'pipe', 'inherit'], windowsHide: true });
const pending = new Map();
let nextId = 1;
let readyResolve;
const ready = new Promise((resolve) => (readyResolve = resolve));

readline.createInterface({ input: child.stdout }).on('line', (line) => {
  let message;
  try { message = JSON.parse(line); } catch { return; }
  if (message.event === 'ready') readyResolve(message);
  else if (message.id !== undefined && pending.has(message.id)) {
    const request = pending.get(message.id);
    pending.delete(message.id);
    message.ok ? request.resolve(message.result) : request.reject(new Error(message.error));
  }
});

function request(cmd, payload = {}, timeoutMs = 300000) {
  const id = nextId++;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { pending.delete(id); reject(new Error(`Tempo esgotado em "${cmd}".`)); }, timeoutMs);
    pending.set(id, {
      resolve: (value) => { clearTimeout(timer); resolve(value); },
      reject: (error) => { clearTimeout(timer); reject(error); },
    });
    child.stdin.write(JSON.stringify({ id, cmd, ...payload }) + '\n');
  });
}

const ms = (start) => Math.round(performance.now() - start);
const sleep = (delay) => new Promise((resolve) => setTimeout(resolve, delay));

async function quit() {
  try { await request('audioStop', {}, 5000); } catch { /* já parado */ }
  try { await request('quit', {}, 3000); } catch { /* encerrando */ }
  child.stdin.end();
  setTimeout(() => child.kill(), 1000).unref();
}

(async () => {
  await Promise.race([
    ready,
    sleep(15000).then(() => { throw new Error('O motor não ficou pronto em 15 s.'); }),
  ]);

  try {
    const audio = await request('audioStart', {
      type: 'Windows Audio', inputs: 0, outputs: 2, sampleRate: 44100, bufferSize: 256, midi: false,
    });
    console.log(`áudio: ${audio.current?.name} @ ${audio.current?.bufferSize}`);
  } catch (error) {
    console.log(`sem áudio (${error.message}); medindo só a instanciação`);
  }

  const runs = [
    ['aux1', 'reverb'],
    ['aux2', 'delay'],
    ['patch', 'eq'],
    ['patch', 'stereo'],
  ];

  for (const [owner, key] of runs) {
    const started = performance.now();
    try {
      await request('setInsert', { layerId: owner, slot: 0, path: EFFECTS[key] });
      console.log(`${owner.padEnd(6)} ${key.padEnd(7)} ${String(ms(started)).padStart(6)} ms (carregar)`);
    } catch (error) {
      console.log(`${owner.padEnd(6)} ${key.padEnd(7)} FALHOU: ${error.message}`);
      continue;
    }

    // Uma segunda passada não recarrega (mesmo caminho): mede o caminho idempotente.
    const again = performance.now();
    await request('setInsert', { layerId: owner, slot: 0, path: EFFECTS[key] }).catch(() => null);
    console.log(`${owner.padEnd(6)} ${key.padEnd(7)} ${String(ms(again)).padStart(6)} ms (já carregado)`);
  }

  await quit();
})().catch(async (error) => {
  console.error('FALHA:', error.message);
  await quit();
  process.exitCode = 1;
});
