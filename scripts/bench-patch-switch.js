#!/usr/bin/env node
/**
 * Bancada P1: troca de patch no engine, sem placa (dispositivo nulo).
 *
 * Abre o engine com PRESETER_NULL_AUDIO=1, carrega um concert `.pst` (padrão:
 * Factory 64), prepara os instrumentos e executa as trocas medindo, por troca:
 * tempo de stage/commit, swapStats (trava do grafo), maxCallbackGapMs, xruns,
 * RSS e CPU do processo.
 *
 *   node scripts/bench-patch-switch.js [--concert=...] [--sounds=...]
 *        [--blocks=256] [--switches=100] [--json=out.json] [--verbose]
 *
 * Não é um teste de áudio: o dispositivo nulo não tem placa. Mede o custo de
 * CPU/grafo e a cadência do callback.
 */
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const readline = require('readline');

const ROOT = path.resolve(__dirname, '..');
const args = process.argv.slice(2);
const arg = (name, fallback) => {
  const hit = args.find((value) => value.startsWith(`--${name}=`));
  return hit ? hit.slice(name.length + 3) : fallback;
};
const flag = (name) => args.includes(`--${name}`);

const ENGINE = process.env.PRESETER_ENGINE
  || path.join(ROOT, 'engine', 'build', 'PreseterEngine_artefacts', 'Release',
    process.platform === 'win32' ? 'PreseterEngine.exe' : 'PreseterEngine');
const CONCERT = arg('concert', path.join(os.homedir(), 'Documents', 'Preseter', 'Bibliotecas', 'Factory 64', 'Factory 64.pst'));
const SOUNDS = arg('sounds', path.join(os.homedir(), 'PreseterSons'));
const BLOCKS = Number(arg('blocks', '256'));
const SWITCHES = Number(arg('switches', '100'));
/** P10: segundos de carga (acorde) para medir CPU da interpolação. 0 = desliga. */
const LOAD_SECONDS = Number(arg('load', '0'));
const LOAD_VOICES = Number(arg('voices', '24'));
const JSON_PATH = arg('json', path.join(os.tmpdir(), 'preseter-bench-switch.json'));
const ZYN_BANKS = path.join(ROOT, 'vendor', 'zyn', 'banks');
const SYNTH2_PRESETS = path.join(ROOT, 'presets', 'synth2');
const ZYN_USER = path.join(os.tmpdir(), 'preseter-bench-zyn-user');

if (!fs.existsSync(ENGINE)) {
  console.error(`Motor não encontrado: ${ENGINE}`);
  process.exit(2);
}
if (!fs.existsSync(CONCERT)) {
  console.error(`Concert não encontrado: ${CONCERT}`);
  process.exit(2);
}

const child = spawn(ENGINE, [], {
  stdio: ['pipe', 'pipe', 'inherit'],
  windowsHide: true,
  env: { ...process.env, PRESETER_NULL_AUDIO: '1' },
});
child.stdin.on('error', () => {});
child.on('error', () => {});
const pending = new Map();
let nextId = 1;
let readyResolve;
const ready = new Promise((resolve) => { readyResolve = resolve; });
readline.createInterface({ input: child.stdout }).on('line', (line) => {
  let message;
  try { message = JSON.parse(line); } catch { return; }
  if (message.event === 'ready') { readyResolve(message); return; }
  if (message.id !== undefined && pending.has(message.id)) {
    const entry = pending.get(message.id);
    pending.delete(message.id);
    clearTimeout(entry.timer);
    message.ok ? entry.resolve(message.result) : entry.reject(new Error(message.error));
  }
});

function request (cmd, payload = {}, timeoutMs = 600000) {
  const id = nextId++;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      pending.delete(id);
      reject(new Error(`Tempo esgotado em "${cmd}".`));
    }, timeoutMs);
    pending.set(id, { resolve, reject, timer });
    child.stdin.write(JSON.stringify({ id, cmd, ...payload }) + '\n');
  });
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const round = (value) => Number.isFinite(value) ? Number(value.toFixed(2)) : value;
const pct = (list, fraction) => {
  const sorted = [...list].sort((a, b) => a - b);
  if (sorted.length === 0) return 0;
  return sorted[Math.min(sorted.length - 1, Math.floor(fraction * sorted.length))];
};

/** L?? um WAV PCM16/float32 e devolve in??cio, pico e buracos de sil??ncio (P1.2). */
function analyzeWav (file) {
  const buffer = fs.readFileSync(file);
  if (buffer.toString('ascii', 0, 4) !== 'RIFF') return { error: 'n??o ?? WAV' };
  let pos = 12;
  let format = 1;
  let channels = 1;
  let sampleRate = 48000;
  let bits = 16;
  let dataOffset = -1;
  let dataSize = 0;
  while (pos + 8 <= buffer.length) {
    const id = buffer.toString('ascii', pos, pos + 4);
    const size = buffer.readUInt32LE(pos + 4);
    if (id === 'fmt ') {
      format = buffer.readUInt16LE(pos + 8);
      channels = buffer.readUInt16LE(pos + 10);
      sampleRate = buffer.readUInt32LE(pos + 12);
      bits = buffer.readUInt16LE(pos + 22);
    } else if (id === 'data') {
      dataOffset = pos + 8;
      dataSize = size;
      break;
    }
    pos += 8 + size + (size & 1);
  }
  if (dataOffset < 0) return { error: 'sem data' };
  const bytesPerSample = bits / 8;
  const frames = Math.floor(dataSize / (bytesPerSample * channels));
  const read = (frame, channel) => {
    const offset = dataOffset + (frame * channels + channel) * bytesPerSample;
    if (format === 3 && bits === 32) return buffer.readFloatLE(offset);
    if (bits === 16) return buffer.readInt16LE(offset) / 32768;
    if (bits === 24) {
      const raw = buffer[offset] | (buffer[offset + 1] << 8) | (buffer[offset + 2] << 16);
      const signed = raw & 0x800000 ? raw - 0x1000000 : raw;
      return signed / 8388608;
    }
    return 0;
  };
  const threshold = 0.005;
  let onset = -1;
  let peak = 0;
  for (let frame = 0; frame < frames && onset < 0; frame += 1) {
    for (let channel = 0; channel < channels; channel += 1) {
      const value = Math.abs(read(frame, channel));
      if (value > threshold) { onset = frame; break; }
    }
  }
  let longestGap = 0;
  let gapStart = -1;
  let lastAudible = onset;
  let sumSquares = 0.0;
  let sumDiffSquares = 0.0;
  let previous = 0.0;
  const gapLimit = Math.round(sampleRate * 0.001);
  for (let frame = Math.max(0, onset); frame < frames; frame += 1) {
    let level = 0;
    for (let channel = 0; channel < channels; channel += 1) level = Math.max(level, Math.abs(read(frame, channel)));
    peak = Math.max(peak, level);
    if (level >= 0.001) lastAudible = frame;
  }
  // Buraco = sil?ncio entre o ataque e a ?ltima amostra aud?vel (a cauda n?o conta).
  for (let frame = Math.max(0, onset); frame <= lastAudible; frame += 1) {
    let level = 0;
    let mono = 0;
    for (let channel = 0; channel < channels; channel += 1) {
      const value = read(frame, channel);
      level = Math.max(level, Math.abs(value));
      mono += value;
    }
    mono /= channels;
    sumSquares += mono * mono;
    sumDiffSquares += (mono - previous) * (mono - previous);
    previous = mono;
    if (level < 0.001) {
      if (gapStart < 0) gapStart = frame;
    } else if (gapStart >= 0) {
      longestGap = Math.max(longestGap, frame - gapStart);
      gapStart = -1;
    }
  }
  if (gapStart >= 0 && lastAudible > onset) longestGap = Math.max(longestGap, lastAudible - gapStart);
  // Aspereza = RMS da derivada / RMS do sinal. Interpolação pior (linear em nota
  // aguda) deixa mais energia de alta frequência espúria.
  const roughness = sumSquares > 0 ? Math.sqrt (sumDiffSquares / sumSquares) : 0;
  return {
    sampleRate,
    durationMs: Math.round((frames / sampleRate) * 1000),
    onsetMs: onset < 0 ? null : Math.round((onset / sampleRate) * 1000),
    peak: Number(peak.toFixed(3)),
    longestGapMs: Math.round((longestGap / sampleRate) * 1000),
    roughness: Number(roughness.toFixed(4)),
    silent: onset < 0 || peak < 0.01,
    gapLimitMs: Math.round((gapLimit / sampleRate) * 1000),
  };
}

function resolveSample (file) {
  if (!file) return '';
  if (path.isAbsolute(file)) return file;
  return path.join(SOUNDS, file);
}

function buildPatches (data) {
  const patches = [...(data.patches ?? [])].sort((a, b) => (a.programNumber ?? 0) - (b.programNumber ?? 0));
  return patches.map((patch) => {
    const layers = [];
    (patch.plugins ?? []).forEach((assignment, index) => {
      if (assignment.externalMidi) return;
      const layerId = assignment.layerId ?? `${patch.id}:layer:${index}`;
      const isSampler = assignment.sourceKind === 'sampler' || assignment.pluginId === 'preseter.sampler';
      layers.push({
        layerId,
        name: assignment.name,
        plugin: isSampler ? 'preseter.sampler' : assignment.path,
        native: !isSampler && String(assignment.path).startsWith('preseter.'),
        samplePath: isSampler ? resolveSample(assignment.samplePath) : undefined,
        bank: assignment.bank ?? 0,
        programIndex: assignment.programIndex ?? 0,
        minNote: assignment.minNote ?? 0,
        maxNote: assignment.maxNote ?? 127,
        inserts: [...(assignment.inserts ?? [])].sort((a, b) => (a.slot ?? 0) - (b.slot ?? 0)),
      });
    });
    const masterInserts = [...(patch.master?.inserts ?? [])].sort((a, b) => (a.slot ?? 0) - (b.slot ?? 0));
    return { id: patch.id, name: patch.name, layers, masterInserts };
  }).filter((patch) => patch.layers.length > 0);
}

function buildBusInserts (data) {
  const buses = data.concert?.settings?.buses;
  const list = [];
  (buses?.aux ?? []).forEach((bus, index) => {
    for (const insert of bus.inserts ?? []) list.push({ owner: `aux${index + 1}`, insert });
  });
  (buses?.outputs ?? []).forEach((bus, index) => {
    for (const insert of bus.inserts ?? []) list.push({ owner: `output${index + 1}`, insert });
  });
  return list;
}

async function setInsert (owner, insert, staged) {
  const key = insert.path || insert.pluginId;
  if (!key) return { ok: false, ms: 0 };
  const started = Date.now();
  try {
    await request('setInsert', {
      layerId: owner,
      slot: insert.slot ?? 0,
      path: key,
      bypass: insert.bypass === true,
      ...(staged ? { stage: true } : {}),
    });
    return { ok: true, ms: Date.now() - started };
  } catch (error) {
    return { ok: false, ms: Date.now() - started, error: error.message };
  }
}

async function stageLoadLayer (layer, options = {}) {
  const started = Date.now();
  try {
    await request('stageLoad', {
      plugin: layer.plugin,
      layerId: layer.layerId,
      minNote: layer.minNote,
      maxNote: layer.maxNote,
      ...(layer.plugin === 'preseter.sampler'
        ? {
            samplePath: layer.samplePath,
            bank: layer.bank,
            programIndex: layer.programIndex,
            loop: true,
          }
        : layer.native
          ? {
              programIndex: layer.programIndex,
              zynBankDir: ZYN_BANKS,
              zynUserDir: ZYN_USER,
              factoryPatches: SYNTH2_PRESETS,
            }
          : {}),
    }, 120000);
    return { ok: true, ms: Date.now() - started };
  } catch (error) {
    return { ok: false, ms: Date.now() - started, error: error.message };
  }
}

async function switchTo (patch, options = {}) {
  await request('swapStats', { reset: true });
  const rssBefore = (await request('processStats')).rssBytes ?? 0;
  const started = Date.now();

  const loads = [];
  for (const layer of patch.layers) {
    loads.push(await stageLoadLayer(layer));
  }
  const stageMs = Date.now() - started;

  const stagedInserts = [];
  for (const layer of patch.layers) {
    for (const insert of layer.inserts) {
      stagedInserts.push(await setInsert(layer.layerId, insert, true));
    }
  }
  const insertStageMs = Date.now() - started - stageMs;

  const commitStarted = Date.now();
  await request('commitPatchSwap', { silence: true });
  const commitMs = Date.now() - commitStarted;

  let postMs = 0;
  let postInserts = 0;
  if (options.applyBusInserts) {
    const postStarted = Date.now();
    for (const entry of options.applyBusInserts) {
      const result = await setInsert(entry.owner, entry.insert, false);
      if (result.ok) postInserts += 1;
    }
    for (const insert of patch.masterInserts) {
      const result = await setInsert('patch', insert, false);
      if (result.ok) postInserts += 1;
    }
    postMs = Date.now() - postStarted;
  }

  const stats = await request('swapStats');
  const rssAfter = (await request('processStats')).rssBytes ?? 0;
  const totalMs = Date.now() - started;
  const ops = Object.fromEntries((stats.ops ?? []).map((op) => [op.name, op]));
  const worst = (stats.ops ?? []).reduce((acc, op) => {
    const cost = (op.holdMaxMs ?? 0) + (op.waitMaxMs ?? 0);
    return cost > acc.cost ? { name: op.name, cost } : acc;
  }, { name: '-', cost: 0 });

  return {
    patch: patch.name,
    totalMs,
    stageMs,
    insertStageMs,
    commitMs,
    postMs,
    postInserts,
    layers: patch.layers.length,
    inserts: stagedInserts.length,
    failedLoads: loads.filter((load) => !load.ok).map((load) => load.error ?? 'erro'),
    failedInserts: stagedInserts.filter((insert) => !insert.ok).length,
    gapMaxMs: round(stats.maxCallbackGapMs ?? 0),
    xruns: stats.xruns ?? 0,
    rebuildHoldMs: round(ops.rebuild?.holdMaxMs ?? 0),
    graphRebuildHoldMs: round(ops.graphRebuild?.holdMaxMs ?? 0),
    callbackWaitMs: round(ops.callback?.waitMaxMs ?? 0),
    worst: `${worst.name}:${round(worst.cost)}`,
    rssBefore,
    rssAfter,
  };
}

(async () => {
  await Promise.race([
    ready,
    sleep(15000).then(() => { throw new Error('O engine não ficou pronto em 15 s.'); }),
  ]);

  const data = JSON.parse(fs.readFileSync(CONCERT, 'utf8'));
  const patches = buildPatches(data);
  if (patches.length === 0) throw new Error('Nenhum patch carregável no concert.');

  const audio = await request('audioStart', {
    type: 'Null (virtual)', inputs: 0, outputs: 2, sampleRate: 48000, bufferSize: BLOCKS, midi: false,
  });
  console.log(`áudio: ${audio.current?.type} · ${audio.current?.sampleRate} Hz · buffer ${audio.current?.bufferSize}`);
  console.log(`patches: ${patches.length} · switches: ${SWITCHES}`);

  const empty = await request('processStats');

  if (flag('hermite')) {
    await request('samplerInterpolation', { hermite: true });
    console.log('interpolação: hermite (4 pontos)');
  }

  // P1/P2: preparar os instrumentos (como o app faz ao abrir o concert).
  const samplerItems = new Map();
  const nativeItems = new Set();
  for (const patch of patches) {
    for (const layer of patch.layers) {
      if (layer.plugin === 'preseter.sampler' && layer.samplePath) {
        samplerItems.set(`${layer.samplePath}|${layer.bank}|${layer.programIndex}`, layer);
      } else if (layer.native) {
        nativeItems.add(layer.plugin);
      }
    }
  }

  const prepareStarted = Date.now();
  const prepareRows = [];
  for (const layer of samplerItems.values()) {
    const started = Date.now();
    const result = await request('samplerPrepare', {
      path: layer.samplePath, bank: layer.bank, program: layer.programIndex,
    });
    prepareRows.push({ kind: 'sampler', name: layer.samplePath, ms: Date.now() - started, hit: result.cacheHit });
  }
  for (const plugin of nativeItems) {
    const started = Date.now();
    await request('nativePrepare', {
      plugin, zynBankDir: ZYN_BANKS, zynUserDir: ZYN_USER, factoryPatches: SYNTH2_PRESETS,
    });
    prepareRows.push({ kind: 'native', name: plugin, ms: Date.now() - started });
  }
  const prepareMs = Date.now() - prepareStarted;
  const prepared = await request('processStats');
  console.log(`prepare: ${prepareMs} ms · ${prepareRows.length} item(ns)`);

  const busInserts = buildBusInserts(data);
  const rows = [];

  // Aquecimento: monta todos os patches (staged) e depois s? promove cada um.
  if (flag('warm')) {
    console.log('aquecendo todos os patches (staged, sem commit)...');
    const staged = [];
    const stageStart = Date.now();
    for (const patch of patches) {
      const ids = [];
      for (const layer of patch.layers) {
        const result = await stageLoadLayer(layer, { noAdopt: true });
        if (result.ok) ids.push(layer.layerId);
        else console.log('  falhou', patch.name, layer.name ?? layer.layerId, result.error);
      }
      for (const layer of patch.layers) {
        for (const insert of layer.inserts) {
          const result = await setInsert(layer.layerId, insert, true);
          if (!result.ok) console.log('  insert falhou', patch.name, insert.pluginId, result.error);
        }
      }
      if (ids.length > 0) staged.push({ name: patch.name, ids });
    }
    const rssAfterStage = (await request('processStats')).rssBytes ?? 0;
    console.log(`  ${staged.length} patches montados em ${Date.now() - stageStart} ms, RSS ${Math.round(rssAfterStage / 1048576)} MB`);

    const commits = [];
    for (const entry of staged) {
      await request('swapStats', { reset: true });
      const started = Date.now();
      const result = await request('commitPatchSwap', { silence: false, layers: entry.ids, exclusive: true });
      const stats = await request('swapStats');
      commits.push({
        name: entry.name,
        ms: Date.now() - started,
        active: (result.active ?? []).length,
        staged: (result.staged ?? []).length,
        gap: Number((stats.maxCallbackGapMs ?? 0).toFixed(2)),
        xruns: stats.xruns ?? 0,
      });
    }
    const times = commits.map((item) => item.ms).sort((a, b) => a - b);
    const pick = (q) => times[Math.min(times.length - 1, Math.floor(q * times.length))];
    console.log(`commits: n=${times.length} p50=${pick(0.5)} p90=${pick(0.9)} max=${times[times.length - 1]} ms; ` +
      `gapMax=${Math.max(...commits.map((c) => c.gap))} ms; xruns=${commits.reduce((sum, c) => sum + c.xruns, 0)}`);
    console.log(`por commit: ativos=${commits[0].active}, ainda montados=${commits[0].staged}`);
    for (const item of [...commits].sort((a, b) => b.ms - a.ms).slice(0, 5))
      console.log(`  lento: ${item.name} ${item.ms} ms (gap ${item.gap}, xruns ${item.xruns})`);
    const finalRss = (await request('processStats')).rssBytes ?? 0;
    console.log(`RSS final: ${Math.round(finalRss / 1048576)} MB`);
    try { await request('quit', {}, 3000); } catch { /* */ }
    child.stdin.end();
    return;
  }

  // P7.1 (prova de conceito): todos os patches carregados, sem commit.
  let allPoC = null;
  if (flag('all')) {
    console.log('P7 PoC: carregando todos os patches (staged, sem commit)...');
    const loadStart = Date.now();
    let layers = 0;
    let inserts = 0;
    for (const patch of patches) {
      for (const layer of patch.layers) {
        await stageLoadLayer(layer);
        layers += 1;
      }
      for (const layer of patch.layers) {
        for (const insert of layer.inserts) {
          if ((await setInsert(layer.layerId, insert, true)).ok) inserts += 1;
        }
      }
    }
    const loadMs = Date.now() - loadStart;
    const afterLoad = await request('processStats');
    const graphStart = Date.now();
    await request('graphRebuild', {}, 900000);
    const graphMs = Date.now() - graphStart;
    await request('swapStats', { reset: true });
    const cpuStart = (await request('processStats')).cpuSeconds ?? 0;
    const wallStart = Date.now();
    await sleep(2000);
    const stats = await request('swapStats');
    const cpuEnd = (await request('processStats')).cpuSeconds ?? 0;
    const wall = (Date.now() - wallStart) / 1000;
    const ops = Object.fromEntries((stats.ops ?? []).map((op) => [op.name, op]));
    allPoC = {
      loadMs,
      layers,
      inserts,
      graphMs,
      rssMb: Math.round(afterLoad.rssBytes / 1048576),
      cpuBusyRatio: round((cpuEnd - cpuStart) / wall),
      callbackCount: ops.callback?.count ?? 0,
      callbackHoldRatio: round((ops.callback?.holdTotalMs ?? 0) / (wall * 1000)),
      gapMaxMs: round(stats.maxCallbackGapMs ?? 0),
      xruns: stats.xruns ?? 0,
    };
    console.log('P7 PoC:', JSON.stringify(allPoC));
    // Solta os layers staged para a medição normal começar limpa.
    await request('commitPatchSwap', { silence: true });
  }

  // 1ª troca: inclui os inserts de barramento/master (como o app).
  const patchArg = arg('patch', '');
  if (patchArg) {
    const found = patches.findIndex((patch) => patch.name.toLowerCase() === patchArg.toLowerCase());
    if (found > 0) patches.unshift(...patches.splice(found, 1));
    else if (found < 0) console.log(`patch "${patchArg}" não encontrado; usando ${patches[0].name}`);
  }
  rows.push({
    label: 'first',
    ...(await switchTo(patches[0], { applyBusInserts: busInserts })),
  });
  if (flag('verbose')) console.log('first', rows[0]);

  // P10: uma nota grave/aguda gravada, para comparar interpolação (linear x Hermite).
  let recordTest = null;
  const recordNote = Number(arg('record', '0'));
  if (recordNote > 0) {
    const wav = path.join(os.tmpdir(), `preseter-note-${recordNote}.wav`);
    await request('recordStart', { path: wav });
    await request('noteOn', { note: recordNote, velocity: 110 });
    await sleep(1500);
    await request('noteOff', { note: recordNote });
    await sleep(300);
    await request('recordStop', {});
    recordTest = { note: recordNote, ...analyzeWav(wav), wav };
    console.log(`nota ${recordNote}:`, JSON.stringify(recordTest));
  }

  // P10: carga de vozes para medir o CPU da interpolação (linear x Hermite).
  let loadTest = null;
  if (LOAD_SECONDS > 0) {
    const notes = [];
    for (let i = 0; i < LOAD_VOICES; i += 1) notes.push(48 + (i % 25));
    await request('swapStats', { reset: true });
    const cpuStart = (await request('processStats')).cpuSeconds ?? 0;
    for (const note of notes) await request('noteOn', { note, velocity: 100 });
    const wallStart = Date.now();
    await sleep(LOAD_SECONDS * 1000);
    const stats = await request('swapStats');
    const cpuEnd = (await request('processStats')).cpuSeconds ?? 0;
    let activeVoices = null;
    let engineHermite = null;
    try {
      const info = await request('samplerInfo', { layerId: patches[0].layers[0].layerId });
      activeVoices = info?.voices ?? null;
      const layersInfo = await request('layers');
      const list = Array.isArray(layersInfo) ? layersInfo : layersInfo?.layers ?? [];
      const first = list.find((item) => item.layerId === patches[0].layers[0].layerId);
      engineHermite = first?.hermite ?? null;
    } catch { /* instrumento não é sampler */ }
    const wall = (Date.now() - wallStart) / 1000;
    for (const note of notes) await request('noteOff', { note });
    const ops = Object.fromEntries((stats.ops ?? []).map((op) => [op.name, op]));
    loadTest = {
      patch: patches[0].name,
      voices: LOAD_VOICES,
      activeVoices,
      engineHermite,
      seconds: LOAD_SECONDS,
      cpuBusyRatio: round((cpuEnd - cpuStart) / wall),
      callbackHoldRatio: round((ops.callback?.holdTotalMs ?? 0) / (wall * 1000)),
      callbacks: ops.callback?.count ?? 0,
      gapMaxMs: round(stats.maxCallbackGapMs ?? 0),
      xruns: stats.xruns ?? 0,
    };
    console.log('carga:', JSON.stringify(loadTest));
    await sleep(300);
  }

  // P1.2: a nota que entra logo depois da troca soa? (WAV do proprio engine)
  let firstNote = null;
  if (flag('note')) {
    const wav = path.join(os.tmpdir(), 'preseter-first-note.wav');
    await request('recordStart', { path: wav });
    await request('noteOn', { note: 60, velocity: 100 });
    await sleep(1000);
    await request('noteOff', { note: 60 });
    await sleep(200);
    await request('recordStop', {});
    firstNote = analyzeWav(wav);
    console.log('1a nota:', JSON.stringify(firstNote));
  }

  // 5 patches, depois a sequência (carga de vozes ou nota única substitui as trocas).
  const quick = LOAD_SECONDS > 0 || Number(arg('record', '0')) > 0;
  const warm = quick ? [] : patches.slice(1, 6);
  for (const patch of warm) {
    rows.push({ label: 'warm', ...(await switchTo(patch)) });
  }

  const loop = [];
  for (let i = 0; i < (quick ? 0 : SWITCHES); i += 1) {
    loop.push({ label: 'loop', ...(await switchTo(patches[i % patches.length])) });
  }

  const finalStats = await request('processStats');
  const wallSeconds = (Date.now() - prepareStarted) / 1000;

  const summarize = (list) => list.length === 0 ? { count: 0 } : ({
    count: list.length,
    totalMs: round(list.reduce((sum, row) => sum + row.totalMs, 0)),
    p50TotalMs: round(pct(list.map((row) => row.totalMs), 0.5)),
    p90TotalMs: round(pct(list.map((row) => row.totalMs), 0.9)),
    maxTotalMs: round(Math.max(...list.map((row) => row.totalMs))),
    maxGapMs: round(Math.max(...list.map((row) => row.gapMaxMs))),
    maxRebuildHoldMs: round(Math.max(...list.map((row) => row.rebuildHoldMs))),
    maxGraphRebuildHoldMs: round(Math.max(...list.map((row) => row.graphRebuildHoldMs))),
    maxCallbackWaitMs: round(Math.max(...list.map((row) => row.callbackWaitMs))),
    xruns: list.reduce((sum, row) => sum + row.xruns, 0),
    failedLoads: list.reduce((sum, row) => sum + row.failedLoads.length, 0),
    failedInserts: list.reduce((sum, row) => sum + row.failedInserts, 0),
    rssAfterMax: Math.max(...list.map((row) => row.rssAfter)),
  });

  const report = {
    engine: { path: ENGINE },
    audio: {
      type: audio.current?.type,
      sampleRate: audio.current?.sampleRate,
      bufferSize: audio.current?.bufferSize,
      interpolation: flag('hermite') ? 'hermite' : 'linear',
    },
    concert: CONCERT,
    patches: patches.length,
    loadTest,
    recordTest,
    prepare: {
      ms: prepareMs,
      rows: prepareRows,
      rssBefore: empty.rssBytes,
      rssAfter: prepared.rssBytes,
    },
    first: rows[0],
    allPoC,
    firstNote,
    warm: summarize(rows.slice(1, 6)),
    loop: summarize(loop),
    process: {
      rssStart: empty.rssBytes,
      rssPrepared: prepared.rssBytes,
      rssEnd: finalStats.rssBytes,
      cpuSeconds: round((finalStats.cpuSeconds ?? 0) - (empty.cpuSeconds ?? 0)),
      wallSeconds: round(wallSeconds),
    },
    rows: rows.concat(loop),
  };

  fs.writeFileSync(JSON_PATH, `${JSON.stringify(report, null, 2)}\n`, 'utf8');

  const table = (label, summary) =>
    `${label}: n=${summary.count} p50=${summary.p50TotalMs} p90=${summary.p90TotalMs} ` +
    `max=${summary.maxTotalMs} gapMax=${summary.maxGapMs} rebuild=${summary.maxRebuildHoldMs} ` +
    `graphRebuild=${summary.maxGraphRebuildHoldMs} wait=${summary.maxCallbackWaitMs} ` +
    `xruns=${summary.xruns} falhas=${summary.failedLoads}/${summary.failedInserts}`;

  console.log(`\n1ª troca: total=${report.first.totalMs} stage=${report.first.stageMs} ` +
    `commit=${report.first.commitMs} post=${report.first.postMs} gapMax=${report.first.gapMaxMs} ` +
    `rebuild=${report.first.rebuildHoldMs} graphRebuild=${report.first.graphRebuildHoldMs} ` +
    `xruns=${report.first.xruns}`);
  console.log(table('5 patches', report.warm));
  console.log(table(`${report.loop.count > 0 ? report.loop.count : SWITCHES} trocas`, report.loop));
  console.log(`RSS: ${round(empty.rssBytes / 1048576)} → ${round(prepared.rssBytes / 1048576)} → ` +
    `${round(finalStats.rssBytes / 1048576)} MB · CPU ${report.process.cpuSeconds}s em ${report.process.wallSeconds}s`);
  console.log(`\nJSON: ${JSON_PATH}`);

  try { await request('audioStop', {}, 10000); } catch { /* já parado */ }
  try { await request('quit', {}, 3000); } catch { /* encerrando */ }
  child.stdin.end();
})().catch(async (error) => {
  console.error('FALHOU:', error.message);
  try { await request('quit', {}, 3000); } catch { /* */ }
  child.stdin.end();
  setTimeout(() => child.kill(), 1000).unref();
  process.exitCode = 1;
});
