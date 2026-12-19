// Smoke do dispositivo nulo e do processStats (bancada P1).
const { spawn } = require('child_process');
const path = require('path');
const readline = require('readline');

const exe = process.env.PRESETER_ENGINE || path.join(__dirname, '..', 'engine', 'build', 'PreseterEngine_artefacts', 'Release',
  process.platform === 'win32' ? 'PreseterEngine.exe' : 'PreseterEngine');
const child = spawn(exe, [], { stdio: ['pipe', 'pipe', 'inherit'], windowsHide: true, env: { ...process.env, PRESETER_NULL_AUDIO: '1' } });
const pending = new Map();
let id = 1;
let resolveReady;
const ready = new Promise((r) => (resolveReady = r));
readline.createInterface({ input: child.stdout }).on('line', (line) => {
  let m;
  try { m = JSON.parse(line); } catch { return; }
  if (m.event === 'ready') return resolveReady(m);
  if (m.id !== undefined && pending.has(m.id)) {
    const p = pending.get(m.id);
    pending.delete(m.id);
    m.ok ? p.resolve(m.result) : p.reject(new Error(m.error));
  }
});
const request = (cmd, payload = {}, timeout = 30000) => new Promise((resolve, reject) => {
  const n = id++;
  const timer = setTimeout(() => { pending.delete(n); reject(new Error('timeout ' + cmd)); }, timeout);
  pending.set(n, { resolve: (v) => { clearTimeout(timer); resolve(v); }, reject: (e) => { clearTimeout(timer); reject(e); } });
  child.stdin.write(JSON.stringify({ id: n, cmd, ...payload }) + '\n');
});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  await ready;
  const devices = await request('devices');
  console.log('tipos:', devices.audioTypes.map((t) => t.type).join(', '));
  const start = await request('audioStart', {
    type: 'Null (virtual)', inputs: 0, outputs: 2, sampleRate: 48000, bufferSize: 256, midi: false,
  });
  console.log('audio:', JSON.stringify(start.current));
  await sleep(500);
  const stats = await request('processStats');
  console.log('processStats:', stats);
  const swap = await request('swapStats');
  console.log('callback count:', (swap.ops || []).find((op) => op.name === 'callback')?.count);
  await request('audioStop');
  await request('quit');
  child.stdin.end();
})().catch((error) => { console.error('FALHOU:', error.message); child.kill(); process.exitCode = 1; });
