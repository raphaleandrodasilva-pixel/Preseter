import * as fs from 'node:fs';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { app } from 'electron';
import { ConcertManager, MAX_CONCERT_BACKUPS, RECOVERY_DELAY_MS, writeFileAtomic } from './ConcertManager';
import { createPreset } from '../../test/fixtures';
import { makeTempDir, removeTempDir } from '../../test/helpers/temp';

let userData: string;
let tempRoot: string;

beforeEach(() => {
  tempRoot = makeTempDir();
  userData = path.join(tempRoot, 'userData');
  vi.mocked(app.getPath).mockImplementation((name) =>
    name === 'userData' ? userData : path.join(tempRoot, name)
  );
  vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
  vi.setSystemTime(new Date('2026-12-19T10:00:00.000Z'));
});

afterEach(() => {
  vi.useRealTimers();
  removeTempDir(tempRoot);
});

function edit(concert: ConcertManager, name: string): void {
  concert.upsertPatch(createPreset({ id: `p-${name}`, name }));
}

describe('gravação atômica', () => {
  it('grava o arquivo inteiro e não deixa temporários', () => {
    const target = path.join(tempRoot, 'show', 'Show.pst');
    writeFileAtomic(target, 'conteúdo');
    expect(fs.readFileSync(target, 'utf8')).toBe('conteúdo');
    expect(fs.readdirSync(path.dirname(target))).toEqual(['Show.pst']);
  });

  // Pasta sem permissão de escrita: a gravação falha e o arquivo anterior fica.
  it.skipIf(process.platform === 'win32' || process.getuid?.() === 0)(
    'mantém o arquivo anterior se a gravação falha',
    () => {
      const folder = path.join(tempRoot, 'travada');
      fs.mkdirSync(folder);
      const target = path.join(folder, 'Show.pst');
      fs.writeFileSync(target, 'versão boa');
      fs.chmodSync(folder, 0o500);
      try {
        expect(() => writeFileAtomic(target, 'versão nova')).toThrow();
        expect(fs.readFileSync(target, 'utf8')).toBe('versão boa');
        expect(fs.readdirSync(folder)).toEqual(['Show.pst']);
      } finally {
        fs.chmodSync(folder, 0o700);
      }
    }
  );

  it('salvar o concert não deixa temporários ao lado', () => {
    const concert = new ConcertManager();
    edit(concert, 'A');
    const target = path.join(tempRoot, 'Show.pst');
    concert.saveTo(target);
    expect(fs.readdirSync(tempRoot).filter((name) => name.includes('.tmp'))).toEqual([]);
  });
});

describe('cópias de segurança', () => {
  it('guarda a versão anterior ao sobrescrever, só quando mudou', () => {
    const concert = new ConcertManager();
    const target = path.join(tempRoot, 'Show.pst');
    edit(concert, 'A');
    concert.saveTo(target);
    const first = fs.readFileSync(target, 'utf8');
    const folder = concert.getBackupFolder(target);
    expect(fs.existsSync(folder)).toBe(false);

    vi.setSystemTime(new Date('2026-12-19T10:01:00.000Z'));
    edit(concert, 'B');
    concert.saveTo(target);
    const backups = fs.readdirSync(folder);
    expect(backups).toHaveLength(1);
    expect(fs.readFileSync(path.join(folder, backups[0]), 'utf8')).toBe(first);

    // Salvar de novo sem mudança não cria cópia.
    vi.setSystemTime(new Date('2026-12-19T10:02:00.000Z'));
    concert.saveTo(target);
    expect(fs.readdirSync(folder)).toHaveLength(1);
  });

  it(`guarda no máximo ${MAX_CONCERT_BACKUPS} cópias, as mais recentes`, () => {
    const concert = new ConcertManager();
    const target = path.join(tempRoot, 'Show.pst');
    for (let i = 0; i < MAX_CONCERT_BACKUPS + 5; i += 1) {
      vi.setSystemTime(new Date(Date.UTC(2026, 11, 19, 10, i)));
      edit(concert, `v${i}`);
      concert.saveTo(target);
    }
    const backups = fs.readdirSync(concert.getBackupFolder(target)).sort();
    expect(backups).toHaveLength(MAX_CONCERT_BACKUPS);
    // A mais nova guardada é a penúltima versão salva.
    const newest = fs.readFileSync(path.join(concert.getBackupFolder(target), backups[backups.length - 1]), 'utf8');
    expect(newest).toContain(`v${MAX_CONCERT_BACKUPS + 3}`);
    expect(newest).not.toContain(`v${MAX_CONCERT_BACKUPS + 4}"`);
  });
});

describe('recuperação depois de uma queda', () => {
  it('grava a cópia alguns segundos depois da alteração e oferece na próxima abertura', () => {
    const target = path.join(tempRoot, 'Show.pst');
    const crashed = new ConcertManager();
    edit(crashed, 'Salvo');
    crashed.saveTo(target);
    edit(crashed, 'Não salvo');
    vi.advanceTimersByTime(RECOVERY_DELAY_MS + 10);
    // "Queda": a instância some sem salvar nem descartar.

    const next = new ConcertManager();
    // O concert vazio do início não pode apagar a cópia.
    next.newConcert('vazio');
    const recovery = next.getRecovery();
    expect(recovery).toMatchObject({ originalPath: target, name: 'Meu Concert' });

    const state = next.restoreRecovery();
    expect(state.patches.map((patch) => patch.name)).toEqual(['Salvo', 'Não salvo']);
    expect(state.path).toBe(target);
    expect(state.dirty).toBe(true);
    expect(next.getRecovery()).toBeNull();
  });

  it('concert novo, nunca salvo, volta sem caminho e alterado', () => {
    const crashed = new ConcertManager();
    edit(crashed, 'Rascunho');
    vi.advanceTimersByTime(RECOVERY_DELAY_MS + 10);

    const next = new ConcertManager();
    expect(next.getRecovery()?.originalPath).toBeNull();
    const state = next.restoreRecovery();
    expect(state.path).toBeNull();
    expect(state.dirty).toBe(true);
    expect(state.patches.map((patch) => patch.name)).toEqual(['Rascunho']);
  });

  it('salvar apaga a cópia: nada a recuperar na próxima abertura', () => {
    const concert = new ConcertManager();
    edit(concert, 'A');
    vi.advanceTimersByTime(RECOVERY_DELAY_MS + 10);
    concert.saveTo(path.join(tempRoot, 'Show.pst'));
    expect(new ConcertManager().getRecovery()).toBeNull();
  });

  it('sair sem salvar de propósito (discardRecovery) não oferece recuperação', () => {
    const concert = new ConcertManager();
    edit(concert, 'A');
    vi.advanceTimersByTime(RECOVERY_DELAY_MS + 10);
    concert.discardRecovery();
    expect(new ConcertManager().getRecovery()).toBeNull();
  });

  it('alteração antes do prazo também é gravada se pedida na hora', () => {
    const concert = new ConcertManager();
    edit(concert, 'A');
    concert.writeRecoveryNow();
    expect(new ConcertManager().getRecovery()).not.toBeNull();
  });

  it('recusar a recuperação apaga a cópia', () => {
    const crashed = new ConcertManager();
    edit(crashed, 'A');
    vi.advanceTimersByTime(RECOVERY_DELAY_MS + 10);
    const next = new ConcertManager();
    next.dismissRecovery();
    expect(next.getRecovery()).toBeNull();
    expect(new ConcertManager().getRecovery()).toBeNull();
  });
});
