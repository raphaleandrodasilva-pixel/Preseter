import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { ipcMain } from 'electron';

type Handler = (event: unknown, ...args: any[]) => any;

let handlers: Map<string, Handler>;

function call(channel: string, ...args: unknown[]): any {
  const handler = handlers.get(channel);
  if (!handler) throw new Error(`Handler not registered: ${channel}`);
  return handler({}, ...args);
}

beforeAll(async () => {
  // Evita que o bootstrap agende o engine e abra processos reais.
  vi.stubGlobal('setImmediate', vi.fn());
  await import('./index');
  await new Promise((resolve) => setTimeout(resolve, 0));

  handlers = new Map(
    (ipcMain.handle as unknown as { mock: { calls: Array<[string, Handler]> } }).mock.calls
  );
});

afterAll(() => {
  vi.unstubAllGlobals();
});

describe('main process IPC wiring', () => {
  it('registers the complete renderer contract', () => {
    expect(handlers.size).toBe(150);
    for (const channel of [
      'patch-models',
      'diagnostics-export',
      'patch-from-model',
      'patch-file-pick',
      'patch-file-import',
      'concert-confirm-discard',
      'concert-prepare-cancel',
      'get-app-version',
      'midi-program-change',
      'vst-scan',
      'vst-rescan',
      'vst-scan-report',
      'vst-unblacklist',
      'vst-hide-plugin',
      'vst-show-plugin',
      'vst-presets-list',
      'vst-presets-export',
      'vst-presets-import',
      'vst-presets-add-synth2-folder',
      'vst-presets-generate-fxp',
      'vst-presets-generate-fxp-cancel',
      'engine-midi',
      'drums-set',
      'drums-info',
      'drums-position',
      'drums-pick-file',
      'drums-load-kit',
      'drums-set-pad-source',
      'audio-settings-get',
      'audio-restart',
      'audio-open-log',
      'engine-diagnostics',
      'system-audio-get',
      'system-audio-set',
      'audio-control-panel',
      'preferences-get',
      'performance-mode-get',
      'performance-mode-set',
      'preset-list',
      'concert-get',
      'layout-change',
      'app-status-get',
      'ui-element-add',
      'open-plugin-dialog',
      'store-list',
      'store-sources-get',
      'store-sources-set',
      'store-address-set',
      'store-addresses-reset',
      'store-sources-open',
      'sampler-pick-file',
      'sampler-info',
      'sampler-reload',
      'vst-set-program',
      'dexed-import-cartridge',
      'zyn-import-preset',
      'piano-library',
      'vst-voices',
      'collection-readiness',
      'store-download',
      'store-cancel',
      'store-check-updates',
      'store-refresh-images',
      'store-open-folder',
      'store-open-installer',
      'store-open-url',
      'template-readiness',
    ]) {
      expect(handlers.has(channel), channel).toBe(true);
    }
  });

  it('serves safe read-only state before any concert is opened', async () => {
    expect(call('preset-list')).toEqual([]);
    expect(call('vst-list')).toEqual([]);
    expect(call('vst-loaded')).toEqual([]);
    expect(call('concert-recent')).toEqual([]);
    const presetList = call('vst-presets-list') as { presets: Array<{ source: string }>; status: unknown };
    expect(presetList.status).toMatchObject({ scanning: false, scanned: 0, total: 0 });
    // Sem VST escaneado, só aparecem os instrumentos nativos e os Preseter Sounds.
    expect(presetList.presets.every((preset) => preset.source === 'native' || preset.source === 'sound')).toBe(true);
    expect(call('concert-get')).toMatchObject({ name: expect.any(String) });
    expect(call('app-status-get')).toMatchObject({ tempo: 120 });
    expect(call('preferences-get')).toMatchObject({
      pluginFolders: expect.any(Array),
      recordingFormat: 'wav',
      recordingBitrate: 320,
    });
    expect(call('concert-templates').length).toBeGreaterThan(0);
  });

  it('creates a patch from a wizard model into the open concert', async () => {
    const models = call('patch-models') as Array<{ category: string; name: string }>;
    expect(models.length).toBeGreaterThan(10);
    let created: any = null;
    for (const model of models) {
      try {
        created = await call('patch-from-model', model.category, model.name);
        break;
      } catch (error) {
        expect(String(error)).toMatch(/Falta instalar|não encontrado/);
      }
    }
    expect(created).toMatchObject({ programNumber: expect.any(Number) });
    expect(created.layout.elements.length).toBeGreaterThan(0);
    const listed = call('preset-list') as Array<{ id: string }>;
    expect(listed.some((preset) => preset.id === created.id)).toBe(true);
    await expect(call('patch-from-model', 'Nada', 'Nada')).rejects.toThrow(/Modelo não encontrado/);
    // Limpa para não mudar o que o Program Change 0 encontra nos testes seguintes.
    await call('preset-delete', created.id);
  });

  it('blocks sleep and screen blanking only while Perform is open', async () => {
    const { powerSaveBlocker } = await import('electron');
    expect(call('perform-active', true)).toBe(true);
    expect(call('perform-active', true)).toBe(true);
    expect(powerSaveBlocker.start).toHaveBeenCalledTimes(1);
    expect(powerSaveBlocker.start).toHaveBeenCalledWith('prevent-display-sleep');
    vi.mocked(powerSaveBlocker.isStarted).mockReturnValue(true);
    expect(call('perform-active', false)).toBe(false);
    expect(powerSaveBlocker.stop).toHaveBeenCalledWith(1);
  });

  it('validates and acknowledges MIDI program changes', async () => {
    await expect(call('midi-program-change', 0, 0)).resolves.toMatchObject({
      program: 0,
      channel: 0,
      activated: false,
    });
    await expect(call('midi-input-program-change', 1, 15)).resolves.toBe(false);
    await expect(call('midi-program-change', 128, 0)).rejects.toThrow(/entre 0 e 127/);
    await expect(call('midi-program-change', 0, 16)).rejects.toThrow(/entre 0 e 15/);
  });

  it('persists hidden VST plugins in preferences', () => {
    expect(call('preferences-get')).toMatchObject({ hiddenPluginIds: [] });
    expect(call('preferences-set', { hiddenPluginIds: ['plugin-1'] })).toMatchObject({
      hiddenPluginIds: ['plugin-1'],
    });
    expect(call('vst-show-plugin', 'plugin-1')).toMatchObject({ hiddenPluginIds: [] });
  });

  it('merges app status changes and reports them back', () => {    expect(call('app-status-change', { tempo: 140, isMetronomeOn: true })).toMatchObject({
      tempo: 140,
      isMetronomeOn: true,
    });
    expect(call('app-status-get')).toMatchObject({
      tempo: 140,
      isMetronomeOn: true,
    });
  });
});
