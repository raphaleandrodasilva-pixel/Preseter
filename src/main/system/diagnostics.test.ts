import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { describe, expect, it } from 'vitest';
import {
  buildDiagnosticsBundle,
  diagnosticsFileName,
  readDistroName,
  recordLogLine,
  recentLogLines,
  tailFile,
  withTimeout,
} from './diagnostics';

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'preseter-diag-'));

describe('diagnóstico', () => {
  it('monta o pacote mesmo com o motor sem resposta ou com erro', async () => {
    recordLogLine('log', 'linha de teste');
    const bundle = await buildDiagnosticsBundle({
      app: { version: '9.9.9' },
      system: { platform: 'linux' },
      audio: () => Promise.reject(new Error('sem áudio')),
      engine: () => new Promise(() => undefined),
      plugins: () => { throw new Error('quebrou'); },
      concert: () => ({ name: 'Show' }),
    }, 50);
    expect(bundle.format).toBe('preseter.diagnostics');
    expect(bundle.app).toEqual({ version: '9.9.9' });
    expect(bundle.audio).toEqual({ error: 'sem áudio' });
    expect(bundle.engine).toEqual({ error: 'sem resposta em 50 ms' });
    expect(bundle.plugins).toEqual({ error: 'quebrou' });
    expect(bundle.concert).toEqual({ name: 'Show' });
    expect(bundle.log.some((line) => line.endsWith('linha de teste'))).toBe(true);
  });

  it('guarda só as últimas linhas do log e corta linhas longas', () => {
    for (let i = 0; i < 1600; i += 1) recordLogLine('log', `n${i}`);
    recordLogLine('error', 'x'.repeat(2000));
    const lines = recentLogLines();
    expect(lines.length).toBe(1500);
    expect(lines[lines.length - 1].length).toBeLessThanOrEqual(601);
    expect(lines.some((line) => line.endsWith(' n0'))).toBe(false);
  });

  it('withTimeout devolve o valor quando chega a tempo', async () => {
    await expect(withTimeout(Promise.resolve(42), 100)).resolves.toBe(42);
  });

  it('lê a distribuição e o fim de um arquivo', () => {
    const dir = tmp();
    const release = path.join(dir, 'os-release');
    fs.writeFileSync(release, 'NAME="Ubuntu"\nPRETTY_NAME="Ubuntu 26.04 LTS"\n');
    expect(readDistroName(release)).toBe('Ubuntu 26.04 LTS');
    expect(readDistroName(path.join(dir, 'nada'))).toBeNull();
    const log = path.join(dir, 'audio.log');
    fs.writeFileSync(log, Array.from({ length: 500 }, (_, i) => `linha ${i}`).join('\n'));
    const tail = tailFile(log, 3);
    expect(tail).toEqual(['linha 497', 'linha 498', 'linha 499']);
    expect(tailFile(path.join(dir, 'nada'))).toEqual([]);
  });

  it('sugere um nome de arquivo com data e hora', () => {
    expect(diagnosticsFileName(new Date(2026, 11, 30, 9, 5))).toBe('preseter-diagnostico-20261230-0905.json');
  });
});
