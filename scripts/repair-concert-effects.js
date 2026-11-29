#!/usr/bin/env node
/**
 * Conserta os inserts de concerts salvos quando o app mudou de pasta (portátil
 * → instalado, update, outro PC). O patch guarda o caminho absoluto do plugin;
 * aqui ele é reescrito para a pasta atual e ganha a referência portátil
 * `bundled` (`calfnxt/arquivo`, `guitarix/arquivo`), que sobrevive a updates.
 *
 *   node scripts/repair-concert-effects.js                 # só relatório
 *   node scripts/repair-concert-effects.js --write         # grava (cria .bak)
 *   node scripts/repair-concert-effects.js --write "C:\...\Factory 64.pst"
 *
 * Sem arquivos, varre ~/Documents/Preseter (ou --folder=...).
 */
const fs = require('fs');
const os = require('os');
const path = require('path');

const args = process.argv.slice(2);
const WRITE = args.includes('--write');
const explicit = args.filter((arg) => !arg.startsWith('--'));
const folderArg = args.find((arg) => arg.startsWith('--folder='));
const root = folderArg
  ? folderArg.slice('--folder='.length)
  : path.join(os.homedir(), 'Documents', 'Preseter');

const normalize = (value) => String(value ?? '').replace(/\\/g, '/').replace(/\/+$/, '');

/** Pastas atuais dos efeitos empacotados (instalado e repositório). */
function bundledFolders() {
  const repo = path.resolve(__dirname, '..');
  const bases = [];
  const installed = path.join(process.env.LOCALAPPDATA ?? '', 'Programs', 'Preseter', 'resources', 'plugins');
  if (fs.existsSync(installed)) bases.push(installed);
  if (fs.existsSync(path.join(repo, 'vendor'))) bases.push(path.join(repo, 'vendor'));

  const folders = {};
  const candidates = (base, key) => [
    path.join(base, key),
    path.join(base, key, 'plugins'),
    path.join(base, key, 'plugins-win'),
    path.join(base, key, 'plugins-linux'),
  ];
  const looksLikeBundle = (dir, key) => {
    try {
      const entries = fs.readdirSync(dir);
      return key === 'calfnxt'
        ? entries.some((name) => name.toLowerCase().endsWith('.vst3'))
        : entries.some((name) => name.toLowerCase().endsWith('.lv2'));
    } catch {
      return false;
    }
  };

  for (const base of bases) {
    for (const key of ['calfnxt', 'guitarix']) {
      if (folders[key]) continue;
      const found = candidates(base, key).find(
        (dir) => fs.existsSync(dir) && fs.statSync(dir).isDirectory() && looksLikeBundle(dir, key)
      );
      if (found) folders[key] = found;
    }
  }
  return folders;
}

const effectKey = (text) =>
  String(text ?? '')
    .replace(/\\/g, '/')
    .split('#')[0]
    .split('/')
    .filter(Boolean)
    .pop()
    ?.replace(/\.(vst3|vst|dll|so|dylib|lv2)$/i, '')
    .replace(/^calfnxt/i, '')
    .replace(/^preseter/i, '')
    .replace(/[^a-z0-9]/gi, '')
    .toLowerCase() ?? '';

const isUri = (ref) => /^[a-z][a-z0-9+.-]*:\/\//i.test(ref) || ref.startsWith('preseter.');

function bundledRefFor(filePath, folders) {
  const target = normalize(filePath).toLowerCase();
  for (const [key, folder] of Object.entries(folders)) {
    const base = normalize(folder).toLowerCase();
    if (base && target.startsWith(`${base}/`)) {
      return `${key}/${normalize(filePath).slice(base.length + 1)}`;
    }
  }
  return null;
}

function bundledPathFor(bundled, folders) {
  const separator = bundled.indexOf('/');
  if (separator <= 0) return null;
  const folder = folders[bundled.slice(0, separator)];
  if (!folder) return null;
  return path.join(folder, ...bundled.slice(separator + 1).split('/'));
}

function resolveInsert(insert, folders) {
  if (insert.bundled) {
    const target = bundledPathFor(insert.bundled, folders);
    if (target && fs.existsSync(target)) return { path: target, bundled: insert.bundled, ok: true };
  }
  if (insert.path && (isUri(insert.path) || fs.existsSync(insert.path))) {
    return { path: insert.path, bundled: bundledRefFor(insert.path, folders) ?? insert.bundled, ok: true };
  }
  const fileName = normalize(insert.path).split('/').filter(Boolean).pop() ?? '';
  if (fileName) {
    for (const [key, folder] of Object.entries(folders)) {
      const target = path.join(folder, fileName);
      if (fs.existsSync(target)) return { path: target, bundled: `${key}/${fileName}`, ok: true };
    }
  }
  return { path: insert.path, bundled: insert.bundled, ok: false };
}

function walkInserts(data, visit) {
  for (const patch of data.patches ?? []) {
    for (const assignment of patch.plugins ?? []) {
      for (const insert of assignment.inserts ?? []) visit(insert);
    }
    for (const insert of patch.master?.inserts ?? []) visit(insert);
  }
  for (const set of data.sets ?? []) {
    for (const strip of set.strips ?? []) for (const insert of strip.inserts ?? []) visit(insert);
  }
  for (const strip of data.concert?.strips ?? []) for (const insert of strip.inserts ?? []) visit(insert);
  const buses = data.concert?.settings?.buses;
  for (const bus of [...(buses?.aux ?? []), ...(buses?.outputs ?? [])]) {
    for (const insert of bus.inserts ?? []) visit(insert);
  }
}

function listConcertFiles(target) {
  const stat = fs.statSync(target, { throwIfNoEntry: false });
  if (!stat) return [];
  if (stat.isFile()) return /\.(pst|preseter)$/i.test(target) ? [target] : [];
  const files = [];
  for (const entry of fs.readdirSync(target, { withFileTypes: true })) {
    const full = path.join(target, entry.name);
    if (entry.isDirectory()) files.push(...listConcertFiles(full));
    else if (/\.(pst|preseter)$/i.test(entry.name)) files.push(full);
  }
  return files;
}

const folders = bundledFolders();
console.log('Pastas dos efeitos do app:');
for (const [key, dir] of Object.entries(folders)) console.log(`  ${key}: ${dir}`);
if (Object.keys(folders).length === 0) {
  console.error('Nenhuma pasta de efeitos encontrada. Passe --folder ou instale o Preseter.');
  process.exit(2);
}

const targets = explicit.length > 0 ? explicit : listConcertFiles(root);
if (targets.length === 0) {
  console.log(`Nenhum concert encontrado em ${root}.`);
  process.exit(0);
}

for (const file of targets) {
  let data;
  try {
    data = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (error) {
    console.log(`\n${file}\n  ignorado: JSON inválido (${error.message})`);
    continue;
  }

  let total = 0;
  let fixed = 0;
  const missing = new Set();
  walkInserts(data, (insert) => {
    total += 1;
    const before = insert.path;
    const resolved = resolveInsert(insert, folders);
    if (!resolved.ok) {
      missing.add(`${insert.name} (${effectKey(before) || before})`);
      return;
    }
    if (resolved.path !== insert.path || resolved.bundled !== insert.bundled) {
      insert.path = resolved.path;
      if (resolved.bundled) insert.bundled = resolved.bundled;
      fixed += 1;
    }
  });

  console.log(`\n${file}`);
  console.log(`  inserts: ${total} · ajustados: ${fixed} · não encontrados: ${missing.size}`);
  for (const name of [...missing].slice(0, 6)) console.log(`    faltando: ${name}`);

  if (WRITE && fixed > 0) {
    const backup = `${file}.bak`;
    if (!fs.existsSync(backup)) fs.copyFileSync(file, backup);
    fs.writeFileSync(file, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
    console.log(`  gravado${fs.existsSync(backup) ? ` (backup: ${path.basename(backup)})` : ''}`);
  }
}

if (!WRITE) console.log('\nRelatório apenas. Use --write para gravar (com .bak).');
