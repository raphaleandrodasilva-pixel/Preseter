#!/usr/bin/env node
/**
 * Bancada dos controles do Preseter Zyn (U1).
 *
 * Roda o teste offline do engine (`--zyn-controls-test`), lê o JSON e falha
 * quando:
 *   - um controle que precisa fazer som não muda nada em nenhum preset;
 *   - mexer num controle e voltar ao neutro não devolve o estado do preset
 *     (com `--strict-restore`, que é o critério do D1).
 *
 * Uso:
 *   node scripts/zyn-controls-test.js [--presets=3] [--banks=vendor/zyn/banks]
 *        [--engine=caminho] [--out-dir=...] [--strict-restore]
 *        [--skip-full] [--skip-restore] [--skip-programs] [--skip-natives] [--fxstress] [--no-strict-restore] [--verbose]
 *
 * O engine precisa ter sido compilado com
 * `-DPRESETER_BUILD_ZYN_CONTROLS_TEST=ON`.
 */
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const args = process.argv.slice(2);
const arg = (name, fallback) => {
  const hit = args.find((value) => value.startsWith(`--${name}=`));
  return hit ? hit.slice(name.length + 3) : fallback;
};
const flag = (name) => args.includes(`--${name}`);

const ENGINE = path.resolve(
  arg('engine', path.join(ROOT, 'engine', 'build', 'PreseterEngine_artefacts', 'Release',
    process.platform === 'win32' ? 'PreseterEngine.exe' : 'PreseterEngine'))
);
const BANKS = path.resolve(arg('banks', path.join(ROOT, 'vendor', 'zyn', 'banks')));
const PRESETS = Math.max(1, Number(arg('presets', '3')));
const OUT_DIR = path.resolve(arg('out-dir', path.join(os.tmpdir(), 'preseter-zyn')));
const STRICT_RESTORE = !flag('no-strict-restore');
const SKIP_FULL = flag('skip-full');
const SKIP_RESTORE = flag('skip-restore');
const SKIP_PROGRAMS = flag('skip-programs');
const SKIP_NATIVES = flag('skip-natives');
const FX_STRESS = flag('fxstress');
const VERBOSE = flag('verbose');

/** Controles que o documento mediu como funcionais e não podem sumir. */
const REQUIRED_PARAMS = [
  'Volume', 'Pan', 'Key Shift', 'Vel Sensitivity', 'Vel Offset', 'Min Key', 'Max Key',
  'Cutoff', 'Resonance', 'Detune', 'Vibrato Depth', 'Tremolo Depth', 'Amp Sustain',
];

/** Casos de CC/MIDI que precisam continuar reagindo. */
const REQUIRED_CONTROLLERS = [
  'expressao CC11=20',
  'volume CC7=30',
  'cutoff CC74=10',
  'sustain CC64=127',
];

function fail(message) {
  console.error(`FALHOU: ${message}`);
  process.exit(2);
}

if (!fs.existsSync(ENGINE)) {
  fail(`engine não encontrado: ${ENGINE}\n` +
    'Compile com -DPRESETER_BUILD_ZYN_CONTROLS_TEST=ON (cmake -S engine -B engine/build ...).');
}
if (!fs.existsSync(BANKS)) fail(`pasta de bancos não encontrada: ${BANKS}`);
fs.mkdirSync(OUT_DIR, { recursive: true });

function runEngine(mode, jsonPath, extra = []) {
  return new Promise((resolve) => {
    const started = Date.now();
    const child = spawn(ENGINE, ['--zyn-controls-test', BANKS, jsonPath, String(PRESETS), mode, ...extra], {
      windowsHide: true,
    });

    let output = '';
    child.stdout.on('data', (chunk) => {
      output += chunk.toString();
      if (VERBOSE) process.stdout.write(chunk);
    });
    child.stderr.on('data', (chunk) => { output += chunk.toString(); });
    child.on('error', (error) => resolve({ code: -1, output: error.message, ms: 0 }));
    child.on('close', (code) => resolve({ code, output, ms: Date.now() - started }));
  });
}

function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (error) {
    fail(`não consegui ler ${file}: ${error.message}`);
  }
}

(async () => {
  const failures = [];
  const notes = [];

  // ---- Modo completo: cada controle muda o som? ----
  let full = null;
  if (!SKIP_FULL) {
    const file = path.join(OUT_DIR, 'full.json');
    if (fs.existsSync(file)) fs.unlinkSync(file);

    console.log(`engine: ${ENGINE}`);
    console.log(`bancos: ${BANKS}`);
    console.log(`presets: ${PRESETS}`);
    console.log('rodando modo completo…');

    const result = await runEngine('', file);
    if (result.code !== 0) fail(`o modo completo saiu com código ${result.code}.\n${result.output.slice(-2000)}`);
    full = readJson(file);
    console.log(`  ${full.presets.length} preset(s) em ${Math.round(result.ms / 1000)} s`);

    const effectCount = new Map();
    for (const preset of full.presets) {
      for (const param of preset.params ?? []) {
        const hasEffect = Boolean(param.lo) || Boolean(param.hi);
        effectCount.set(param.name, (effectCount.get(param.name) ?? 0) + (hasEffect ? 1 : 0));
      }
    }

    console.log('\ncontrole                          presets com efeito');
    for (const name of REQUIRED_PARAMS) {
      const count = effectCount.get(name) ?? 0;
      const mark = count > 0 ? 'ok ' : '-- ';
      console.log(`${mark}${name.padEnd(32)} ${count}/${full.presets.length}`);
      if (count === 0) failures.push(`"${name}" não mudou o som em nenhum preset`);
    }

    const controllerHits = new Map();
    for (const preset of full.presets) {
      const seen = new Set();
      for (const entry of preset.controllers ?? []) {
        const label = entry.case ?? '';
        if (!entry.changed) continue;
        for (const wanted of REQUIRED_CONTROLLERS) {
          if (!seen.has(wanted) && label.includes(wanted)) {
            seen.add(wanted);
            controllerHits.set(wanted, (controllerHits.get(wanted) ?? 0) + 1);
          }
        }
      }
    }
    for (const wanted of REQUIRED_CONTROLLERS) {
      const count = controllerHits.get(wanted) ?? 0;
      console.log(`${count > 0 ? 'ok ' : '-- '}CC/MIDI ${wanted.padEnd(24)} ${count}/${full.presets.length}`);
      if (count === 0) failures.push(`CC/MIDI "${wanted}" não mudou o som em nenhum preset`);
    }
  }

  // ---- Restore: mexer e voltar ao neutro devolve o preset? ----
  let restore = null;
  if (!SKIP_RESTORE) {
    const file = path.join(OUT_DIR, 'restore.json');
    if (fs.existsSync(file)) fs.unlinkSync(file);

    console.log('\nrodando modo restore…');
    const result = await runEngine('restore', file);
    if (result.code !== 0) fail(`o modo restore saiu com código ${result.code}.\n${result.output.slice(-2000)}`);
    restore = readJson(file);

    let checks = 0;
    let stateFailures = 0;
    let audioDiffs = 0;

    for (const preset of restore.presets ?? []) {
      for (const check of preset.checks ?? []) {
        if (!check.stateChanged) continue;
        checks += 1;
        if (!check.stateRestored) {
          stateFailures += 1;
          failures.push(`D1: ${preset.name} · ${check.control} (${check.side}) não volta ao estado do preset`);
        }
        if (!check.audioRestored) audioDiffs += 1;
      }
    }

    console.log(`  ${checks} verificação(ões): estado ${checks - stateFailures} ok, ` +
      `${stateFailures} falha(s); áudio difere em ${audioDiffs} (informativo)`);

    if (stateFailures > 0 && !STRICT_RESTORE) {
      notes.push(`${stateFailures} falha(s) de restauração de estado (D1) — rode com --strict-restore para reprovar`);
    }
    if (STRICT_RESTORE && stateFailures > 0) {
      // já entraram em `failures`
    }
    if (checks === 0) notes.push('nenhum controle agiu nos presets escolhidos: verifique os bancos');
  }

  // ---- FX stress: trocar tipo com o pool no pior caso ----
  if (FX_STRESS) {
    const file = path.join(OUT_DIR, 'fxstress.json');
    console.log('\nrodando fxstress (300 trocas de tipo, P3 no m?ximo)?');
    const result = await runEngine('fxstress', file);
    if (result.code !== 0) fail(`o fxstress saiu com c?digo ${result.code}.
${result.output.slice(-2000)}`);

    const badAlloc = /bad_alloc/i.test(result.output);
    const silent = /(\d+) silencios em 300/.exec(result.output);
    const allocFailures = /falhas de alocacao: (\d+)/.exec(result.output);
    console.log(`  silenciosos: ${silent ? silent[1] : '?'} ? falhas de aloca??o: ${allocFailures ? allocFailures[1] : '?'}`);

    if (badAlloc) failures.push('fxstress: std::bad_alloc no pool do Zyn');
    if (silent && Number(silent[1]) > 0) failures.push(`fxstress: ${silent[1]} troca(s) de tipo ficaram mudas`);
    if (allocFailures && Number(allocFailures[1]) > 0) failures.push(`fxstress: ${allocFailures[1]} falha(s) de aloca??o no pool`);
  }

  // ---- Troca de programa: controles voltam ao programado ----
  if (!SKIP_PROGRAMS) {
    const file = path.join(OUT_DIR, 'program.json');
    console.log('\nrodando troca de programa (Zyn)?');
    const result = await runEngine('program', file);
    const tail = result.output.split('\n').filter((line) => /programas do Zyn|\[\d+ ->/.test(line));
    for (const line of tail) console.log(`  ${line.trim()}`);
    if (result.code !== 0) failures.push('troca de programa do Zyn n?o devolveu os controles ao neutro');
  }

  // ---- Instrumentos internos: o programa define os controles ----
  if (!SKIP_NATIVES) {
    const file = path.join(OUT_DIR, 'natives.json');
    console.log('\nrodando programas dos instrumentos nativos?');
    const result = await runEngine('natives', file, [path.join(ROOT, 'presets', 'synth2')]);
    const tail = result.output.split('\n').filter((line) => /^  preseter\.|programas dos nativos|^        /.test(line));
    for (const line of tail) console.log(line.replace(/\s+$/, ''));
    if (result.code !== 0) failures.push('troca de programa de um instrumento nativo deixou controle fora do programado');
  }

  // ---- Resultado ----
  if (failures.length > 0) {
    console.log('\nFALHAS:');
    for (const line of failures) console.log(`  - ${line}`);
  }
  if (notes.length > 0) {
    console.log('\nOBSERVAÇÕES:');
    for (const line of notes) console.log(`  - ${line}`);
  }
  if (notes.length > 0 && failures.length === 0) console.log('  (informativo: não reprova)');

  console.log(`\nJSON: ${OUT_DIR}`);
  process.exit(failures.length > 0 ? 1 : 0);
})().catch((error) => fail(error instanceof Error ? error.message : String(error)));
