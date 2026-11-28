#!/usr/bin/env node
/**
 * Mede o custo real de carregar os instrumentos do Full Set no motor.
 *
 * Roda o engine compilado, pede `samplerPrepare` (o que a preparação do
 * concert faz) e `stageLoad` (o que a troca de patch faz) para cada programa
 * de sampler da coleção Factory 40, e mostra o tempo de cada um.
 *
 *   node scripts/bench-sampler-load.js [--warm]
 *
 * `--warm` só repete a medição depois de tudo carregado (cache de memória).
 */
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const readline = require('readline');

const args = process.argv.slice(2);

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

const sounds = path.join(require('os').homedir(), 'PreseterSons');
const FILES = {
  salamander: path.join(sounds, 'Salamander', 'SalamanderGrandPiano-master', 'Salamander Grand Piano V3.sfz'),
  sonatina: path.join(sounds, 'Sonatina', 'Sonatina_Symphonic_Orchestra.sf2'),
  musescore: path.join(sounds, 'MuseScore_General', 'MuseScore_General.sf2'),
};

// Os 25 programas de sampler do Full Set (Factory 40).
const ITEMS = [
  ['salamander', 0, 0],
  ['sonatina', 0, 0], ['sonatina', 0, 2], ['sonatina', 0, 3], ['sonatina', 0, 6],
  ['sonatina', 0, 8], ['sonatina', 0, 10], ['sonatina', 0, 12], ['sonatina', 0, 14],
  ['sonatina', 0, 16], ['sonatina', 0, 20], ['sonatina', 0, 27], ['sonatina', 0, 28],
  ['sonatina', 0, 29], ['sonatina', 0, 30], ['sonatina', 0, 31], ['sonatina', 0, 32],
  ['sonatina', 0, 36],
  ['musescore', 0, 7], ['musescore', 0, 24], ['musescore', 0, 25], ['musescore', 0, 27],
  ['musescore', 0, 34], ['musescore', 128, 0], ['musescore', 128, 24],
];

const child = spawn(engine, [], { stdio: ['pipe', 'pipe', 'inherit'], windowsHide: true });
child.stdin.on('error', () => { /* o motor pode sair antes do fim do stdin */ });
child.on('error', () => { /* encerrando */ });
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

function request(cmd, payload = {}, timeoutMs = 600000) {
  const id = nextId++;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      pending.delete(id);
      reject(new Error(`Tempo esgotado em "${cmd}".`));
    }, timeoutMs);
    pending.set(id, {
      resolve: (value) => { clearTimeout(timer); resolve(value); },
      reject: (error) => { clearTimeout(timer); reject(error); },
    });
    child.stdin.write(JSON.stringify({ id, cmd, ...payload }) + '\n');
  });
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const ms = (start) => Math.round(performance.now() - start);

/**
 * Fixture fria: copia N amostras do Salamander para uma pasta temporária e
 * escreve um SFZ que as usa. Serve para medir a conversão para o cache WAV,
 * que é o que pesa no primeiro carregamento (a cache do usuário já está cheia).
 */
function buildColdFixture(count) {
  const fs = require('fs');
  const os = require('os');
  const source = path.join(sounds, 'Salamander', 'SalamanderGrandPiano-master', 'Samples');
  const files = fs.readdirSync(source).filter((name) => name.endsWith('.flac')).slice(0, count);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'preseter-cold-'));
  const lines = [];
  files.forEach((name, index) => {
    fs.copyFileSync(path.join(source, name), path.join(dir, name));
    lines.push(`<region> sample=${name} lokey=${21 + index} hikey=${21 + index} pitch_keycenter=${21 + index}`);
  });
  const sfz = path.join(dir, 'cold-test.sfz');
  fs.writeFileSync(sfz, lines.join('\n'), 'utf8');
  return { dir, sfz, files: files.length };
}

async function measureColdPreload(count) {
  const fs = require('fs');
  const os = require('os');
  const cacheFolder = path.join(process.env.APPDATA ?? os.homedir(), 'Preseter', 'sample-cache');
  const before = new Set(fs.existsSync(cacheFolder) ? fs.readdirSync(cacheFolder) : []);
  const fixture = buildColdFixture(count);
  const started = performance.now();

  const cold = await request('samplerPrepare', { path: fixture.sfz, bank: 0, program: 0 }, 1800000);
  const coldMs = ms(started);
  const warmStart = performance.now();
  const warm = await request('samplerPrepare', { path: fixture.sfz, bank: 0, program: 0 }, 600000);
  const warmMs = ms(warmStart);

  console.log(
    `\n=== conversão para o cache WAV (${fixture.files} amostras FLAC) ===\n` +
    `frio  ${String(coldMs).padStart(6)} ms  (${cold.cacheHit ? 'hit' : 'miss'}, ` +
    `${cold.regions ?? '?'} regiões)\n` +
    `morno ${String(warmMs).padStart(6)} ms  (${warm.cacheHit ? 'hit' : 'miss'})`
  );

  // Limpa o que o teste criou (fixture e WAVs de cache órfãos).
  const after = fs.existsSync(cacheFolder) ? fs.readdirSync(cacheFolder) : [];
  for (const name of after) {
    if (!before.has(name)) {
      try { fs.unlinkSync(path.join(cacheFolder, name)); } catch { /* best effort */ }
    }
  }
  try { fs.rmSync(fixture.dir, { recursive: true, force: true }); } catch { /* best effort */ }
}

async function quit() {
  try { await request('quit', {}, 3000); } catch { /* encerrando */ }
  child.stdin.end();
  setTimeout(() => child.kill(), 1000).unref();
}

(async () => {
  await Promise.race([
    ready,
    sleep(15000).then(() => { throw new Error('O motor não ficou pronto em 15 s.'); }),
  ]);

  const stats0 = await request('samplerCacheStats');
  console.log(`cache: ${stats0.files} arquivo(s), ${stats0.entries} programa(s) em memória`);

  if (args.includes('--cold')) {
    const count = Number((args.find((arg) => arg.startsWith('--samples=')) ?? '').split('=')[1] ?? 48);
    await measureColdPreload(count);
    await quit();
    return;
  }

  if (args.includes('--queue')) {
    // Simula a abertura do concert como o app faz agora: enfileira tudo na
    // thread de pré-carga e espera, medindo também a latência da thread de
    // comandos durante a carga (troca de patch não pode ficar presa).
    const started = performance.now();
    await request('samplerPreload', {
      paths: ITEMS.map(([library, bank, program]) => ({ path: FILES[library], bank, program })),
    });
    let commandLatencyMax = 0;
    let status;
    for (;;) {
      const pollStart = performance.now();
      status = await request('samplerPreloadStatus');
      commandLatencyMax = Math.max(commandLatencyMax, performance.now() - pollStart);
      if (!status.running) break;
      await sleep(120);
    }
    const totalMs = ms(started);
    console.log(`fila: ${status.total} programa(s) em ${totalMs} ms ` +
      `(latência máx. de comando: ${commandLatencyMax.toFixed(0)} ms)`);

    const confirmStart = performance.now();
    let hits = 0;
    for (const [library, bank, program] of ITEMS) {
      const result = await request('samplerPrepare', { path: FILES[library], bank, program });
      if (result.cacheHit) hits += 1;
    }
    console.log(`confirmação de ${ITEMS.length} programas: ${ms(confirmStart)} ms, ${hits} hits`);
    await quit();
    return;
  }

  const passes = args.includes('--warm') ? [1, 2] : [1];
  for (const pass of passes) {
    console.log(`\n=== passe ${pass} — samplerPrepare (abertura do concert) ===`);
    const totals = {};
    for (const [library, bank, program] of ITEMS) {
      if (!totals[library]) totals[library] = { ms: 0, hits: 0, count: 0 };
      const start = performance.now();
      const result = await request('samplerPrepare', { path: FILES[library], bank, program });
      const took = ms(start);
      const entry = totals[library];
      entry.ms += took;
      entry.hits += result.cacheHit ? 1 : 0;
      entry.count += 1;
      console.log(
        `${library.padEnd(10)} ${String(bank).padStart(3)}:${String(program).padEnd(3)} ` +
        `${String(took).padStart(6)} ms  hit=${result.cacheHit ? 'S' : 'n'}  ` +
        `${result.regions ?? '?'} regiões, ${result.samples ?? '?'} samples`
      );
    }
    for (const [library, entry] of Object.entries(totals)) {
      console.log(`${library.padEnd(10)} total ${String(entry.ms).padStart(6)} ms  ` +
        `(${entry.count} programas, ${entry.hits} hits)`);
    }
  }

  console.log('\n=== stageLoad (troca de patch) ===');
  for (const [library, bank, program] of ITEMS) {
    const layerId = `bench-${library}-${bank}-${program}`;
    const start = performance.now();
    const loaded = await request('stageLoad', {
      plugin: 'preseter.sampler',
      layerId,
      samplePath: FILES[library],
      bank,
      program,
      minNote: 0,
      maxNote: 127,
      pinned: false,
    });
    const took = ms(start);
    const info = await request('samplerInfo', { layerId });
    const regions = Array.isArray(info.regions) ? info.regions.length : info.regions ?? '?';
    console.log(
      `${library.padEnd(10)} ${String(bank).padStart(3)}:${String(program).padEnd(3)} ` +
      `${String(took).padStart(6)} ms  ${loaded.name} (${regions} regiões)`
    );
    const unloadStart = performance.now();
    await request('unload', { layerId });
    console.log(`  unload ${ms(unloadStart)} ms`);
  }

  const stats = await request('samplerCacheStats');
  console.log(
    `\ncache final: ${stats.files} arquivo(s), ${stats.entries} programa(s), ` +
    `${stats.hits} hits, ${stats.misses} misses, ${stats.evictions} evictions`
  );

  await quit();
})().catch(async (error) => {
  console.error('FALHA:', error.message);
  await quit();
  process.exitCode = 1;
});
