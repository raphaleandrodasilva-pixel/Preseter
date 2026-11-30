#!/usr/bin/env node
/**
 * Gera docs/ZYN-PRESETS-VALIDACAO.md a partir do JSON do modo `scan` do engine.
 *
 *   PreseterEngine --zyn-controls-test vendor/zyn/banks docs/zyn-scan.json 0 scan
 *   node scripts/zyn-presets-validacao.js [docs/zyn-scan.json] [saida.md]
 *
 * O scan carrega cada preset do banco, toca uma nota e um acorde e mede nível,
 * pico e se o áudio ficou finito. Aqui só listamos o que precisa de atenção:
 * silenciosos, pico acima de 0 dBFS e NaN/Inf.
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const input = path.resolve(process.argv[2] || path.join(ROOT, 'docs', 'zyn-scan.json'));
const output = path.resolve(process.argv[3] || path.join(ROOT, 'docs', 'ZYN-PRESETS-VALIDACAO.md'));

if (!fs.existsSync(input)) {
  console.error(`JSON não encontrado: ${input}`);
  console.error('Rode o modo scan do engine primeiro (veja o cabeçalho deste script).');
  process.exit(2);
}

const raw = fs.readFileSync(input, 'utf8').replace(/^\uFEFF/, '');
const data = JSON.parse(raw);
const presets = data.presets ?? [];
const silent = presets.filter((item) => item.silent);
const clipped = presets.filter((item) => item.clipped);
const broken = presets.filter((item) => item.finite === false);

const cell = (value) => String(value ?? '').replace(/\|/g, '\\|');
const table = (rows) => [
  '| # | Preset | Nota (dB) | Acorde (dB) | Pico |',
  '|---:|---|---:|---:|---:|',
  ...rows.map((item) =>
    `| ${item.index} | ${cell(item.name)} | ${item.noteDb} | ${item.chordDb} | ${item.peak} |`
  ),
].join('\n');

const lines = [
  '# Presets do Zyn — validação ao abrir',
  '',
  'Gerado por `scripts/zyn-presets-validacao.js` a partir da varredura do engine',
  '(`--zyn-controls-test ... scan`). Cada preset é carregado, toca uma nota (Dó 3) e um',
  'acorde de 6 notas; o pico é o maior entre os dois. Não houve escuta.',
  '',
  `- Presets varridos: **${presets.length}**`,
  `- Silenciosos (nota e acorde abaixo de −60 dB): **${silent.length}**`,
  `- Estourando (pico > 1,0): **${clipped.length}**`,
  `- Áudio não finito (NaN/Inf): **${broken.length}**`,
  '',
];

if (silent.length > 0) {
  lines.push('## Silenciosos', '', table(silent), '');
}
if (clipped.length > 0) {
  lines.push('## Estourando (pico > 0 dBFS)', '', table(clipped), '');
}
if (broken.length > 0) {
  lines.push('## Áudio não finito', '', table(broken), '');
}
if (silent.length === 0 && clipped.length === 0 && broken.length === 0) {
  lines.push('Nenhum problema encontrado nesta varredura.', '');
}

lines.push('## Decisão', '',
  'O documento (`docs/ZYN-USABILIDADE.md`, seção 6) deixa a remoção/correção desses presets para o',
  'Rafael. Aqui só listamos; nada foi alterado nos arquivos do banco.', '');

fs.writeFileSync(output, lines.join('\n'), 'utf8');
console.log(`ok: ${presets.length} presets | ${silent.length} silenciosos | ${clipped.length} estourando | ${broken.length} NaN`);
console.log(`relatório: ${output}`);
