import { describe, expect, it } from 'vitest';
import * as path from 'node:path';
import { bundledPathFor, bundledRefFor, resolveInsertPlugin } from './insert-resolver';

const folders = {
  calfnxt: 'C:/app/resources/plugins/calfnxt',
  guitarix: 'C:/app/resources/plugins/guitarix',
};

const pluginPath = (...parts: string[]): string =>
  path.join('C:/app/resources/plugins', ...parts);

const existing = (paths: string[]) => (file: string) => paths.includes(file.replace(/\\/g, '/'));

const insert = (overrides: Record<string, unknown> = {}) => ({
  slot: 0,
  pluginId: 'VST3-calfNXT Phaser-abb7eb69-35315268',
  name: 'calfNXT Phaser',
  path: 'C:\\Users\\old\\release\\win-unpacked\\resources\\plugins\\calfnxt\\calfNXTPhaser.vst3',
  bundled: undefined as string | undefined,
  ...overrides,
});

describe('insert resolver', () => {
  it('deriva e resolve a referência portátil', () => {
    expect(bundledRefFor('C:/app/resources/plugins/calfnxt/calfNXTPhaser.vst3', folders))
      .toBe('calfnxt/calfNXTPhaser.vst3');
    expect(bundledRefFor('C:/app/resources/plugins/guitarix/gx_amp.lv2', folders))
      .toBe('guitarix/gx_amp.lv2');
    expect(bundledRefFor('C:/outro/lugar/plugin.vst3', folders)).toBeNull();
    expect(bundledPathFor('calfnxt/calfNXTPhaser.vst3', folders))
      .toBe(pluginPath('calfnxt', 'calfNXTPhaser.vst3'));
    expect(bundledPathFor('desconhecido/x.vst3', folders)).toBeNull();
  });

  it('prefere o bundled quando o caminho salvo morreu', () => {
    const result = resolveInsertPlugin(insert({ bundled: 'calfnxt/calfNXTPhaser.vst3' }), {
      bundledFolders: folders,
      exists: existing(['C:/app/resources/plugins/calfnxt/calfNXTPhaser.vst3']),
    });
    expect(result).toEqual({
      ref: pluginPath('calfnxt', 'calfNXTPhaser.vst3'),
      bundled: 'calfnxt/calfNXTPhaser.vst3',
      ok: true,
    });
  });

  it('acha pelo nome do arquivo quando só o caminho absoluto antigo existe', () => {
    const result = resolveInsertPlugin(insert(), {
      bundledFolders: folders,
      exists: existing(['C:/app/resources/plugins/calfnxt/calfNXTPhaser.vst3']),
    });
    expect(result.ok).toBe(true);
    expect(result.ref).toBe(pluginPath('calfnxt', 'calfNXTPhaser.vst3'));
    expect(result.bundled).toBe('calfnxt/calfNXTPhaser.vst3');
  });

  it('mantém um caminho válido (plugin de terceiro) sem inventar bundled', () => {
    const result = resolveInsertPlugin(
      insert({ path: 'C:/Program Files/Common Files/VST3/Surge.vst3', name: 'Surge XT' }),
      {
        bundledFolders: folders,
        exists: existing(['C:/Program Files/Common Files/VST3/Surge.vst3']),
      }
    );
    expect(result).toEqual({
      ref: 'C:/Program Files/Common Files/VST3/Surge.vst3',
      bundled: undefined,
      ok: true,
    });
  });

  it('aceita URI de LV2 e id nativo como estão', () => {
    expect(resolveInsertPlugin(
      insert({ path: 'http://guitarix.sourceforge.net/plugins/gx_amp#GUITARIX' }),
      { bundledFolders: folders, exists: () => false }
    )).toMatchObject({ ok: true, ref: 'http://guitarix.sourceforge.net/plugins/gx_amp#GUITARIX' });
    expect(resolveInsertPlugin(
      insert({ path: 'preseter.reverb', name: 'Preseter Reverb' }),
      { bundledFolders: folders, exists: () => false }
    )).toMatchObject({ ok: true, ref: 'preseter.reverb' });
  });

  it('acha pelo pluginId no scan quando não há arquivo com o nome', () => {
    const result = resolveInsertPlugin(
      insert({ path: 'C:/morto/qualquer.vst3' }),
      {
        bundledFolders: folders,
        exists: () => false,
        scanned: [{
          id: 'VST3-calfNXT Phaser-abb7eb69-35315268',
          path: 'C:/app/resources/plugins/calfnxt/calfNXTPhaser.vst3',
          name: 'calfNXT Phaser',
        }],
      }
    );
    expect(result).toMatchObject({
      ok: true,
      ref: 'C:/app/resources/plugins/calfnxt/calfNXTPhaser.vst3',
      bundled: 'calfnxt/calfNXTPhaser.vst3',
    });
  });

  it('devolve o caminho original e ok=false quando não encontra', () => {
    const missing = insert({ path: 'C:/morto/sumiu.vst3', name: 'Sumiu' });
    const result = resolveInsertPlugin(missing, {
      bundledFolders: folders,
      exists: () => false,
    });
    expect(result).toEqual({ ref: 'C:/morto/sumiu.vst3', bundled: undefined, ok: false });
  });

  it('não troca um plugin de terceiro por um homônimo empacotado', () => {
    const result = resolveInsertPlugin(
      insert({
        path: 'C:/morto/calfNXTPhaser.vst3',
        name: 'Outro efeito',
        pluginId: 'VST3-Outro-1',
        bundled: undefined,
      }),
      {
        bundledFolders: folders,
        exists: existing([pluginPath('calfnxt', 'calfNXTPhaser.vst3')]),
      }
    );
    expect(result.ok).toBe(false);
    expect(result.ref).toBe('C:/morto/calfNXTPhaser.vst3');
  });
});
