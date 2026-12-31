const { contextBridge, ipcRenderer } = require('electron');

/**
 * Preload script - expõe APIs seguras para o renderer
 * usando contextIsolation
 */

contextBridge.exposeInMainWorld('electronAPI', {
  // === App Info ===
  getAppVersion: () => ipcRenderer.invoke('get-app-version'),
  /** Sistema operacional detectado no processo principal. */
  platform: process.platform,

  // === MIDI ===
  midiProgramChange: (program: number, channel: number) =>
    ipcRenderer.invoke('midi-program-change', program, channel),
  midiInputProgramChange: (program: number, channel: number, bank?: number, deviceName?: string) =>
    ipcRenderer.invoke('midi-input-program-change', program, channel, bank, deviceName),

  // === MIDI Events (recebidos) ===
  onMidiProgramChange: (callback: (data: any) => void) =>
    ipcRenderer.on('midi-program-change', (_event: Electron.IpcRendererEvent, data: unknown) => callback(data as any)),
  onMidiControlChange: (callback: (data: any) => void) =>
    ipcRenderer.on('midi-control-change', (_event: Electron.IpcRendererEvent, data: unknown) => callback(data as any)),
  onNoteOn: (callback: (data: any) => void) =>
    ipcRenderer.on('midi-note-on', (_event: Electron.IpcRendererEvent, data: unknown) => callback(data as any)),
  onNoteOff: (callback: (data: any) => void) =>
    ipcRenderer.on('midi-note-off', (_event: Electron.IpcRendererEvent, data: unknown) => callback(data as any)),

  // === VST ===
  vstScan: () => ipcRenderer.invoke('vst-scan'),
  vstRescan: () => ipcRenderer.invoke('vst-rescan'),
  vstScanReport: () => ipcRenderer.invoke('vst-scan-report'),
  vstUnblacklist: (path: string) => ipcRenderer.invoke('vst-unblacklist', path),
  startupProgress: (percent: number, message?: string) =>
    ipcRenderer.send('startup-progress', { percent, message }),
  startupReady: () => ipcRenderer.send('startup-ready'),
  /** A interface já pintou: só então a janela principal pode aparecer. */
  startupPainted: () => ipcRenderer.send('startup-painted'),
  vstHidePlugin: (idOrPath: string) => ipcRenderer.invoke('vst-hide-plugin', idOrPath),
  vstShowPlugin: (idOrPath: string) => ipcRenderer.invoke('vst-show-plugin', idOrPath),
  vstAddPluginFolder: () => ipcRenderer.invoke('vst-add-plugin-folder'),
  vstRemovePluginFolder: (folder: string) => ipcRenderer.invoke('vst-remove-plugin-folder', folder),
  vstLoad: (pluginPath: string, layerId?: string, minNote?: number, maxNote?: number, pinned?: boolean, extra?: Record<string, unknown>) =>
    ipcRenderer.invoke('vst-load', pluginPath, layerId, minNote, maxNote, pinned, extra),
  samplerPickFile: () => ipcRenderer.invoke('sampler-pick-file'),
  samplerInfo: (layerId: string) => ipcRenderer.invoke('sampler-info', layerId),
  samplerReload: (layerId: string, samplePath: string, options?: Record<string, unknown>) =>
    ipcRenderer.invoke('sampler-reload', layerId, samplePath, options),
  vstSetProgram: (layerId: string, index: number) => ipcRenderer.invoke('vst-set-program', layerId, index),
  dexedImportCartridge: (layerId: string) => ipcRenderer.invoke('dexed-import-cartridge', layerId),
  zynImportPreset: (layerId: string) => ipcRenderer.invoke('zyn-import-preset', layerId),
  pianoLibrary: (layerId: string) => ipcRenderer.invoke('piano-library', layerId),
  vstVoices: (layerId: string) => ipcRenderer.invoke('vst-voices', layerId),
  vstUnload: (pluginId: string) => ipcRenderer.invoke('vst-unload', pluginId),
  vstSetParam: (pluginId: string, paramId: string, value: number, slot?: number) =>
    ipcRenderer.invoke('vst-set-param', pluginId, paramId, value, slot),
  vstParams: (ownerId: string, slot?: number) =>
    ipcRenderer.invoke('vst-params', ownerId, slot),
  collectionStatus: () => ipcRenderer.invoke('collection-status'),
  collectionReadiness: () => ipcRenderer.invoke('collection-readiness'),
  collectionDownload: (ids: string[], force?: boolean) =>
    ipcRenderer.invoke('collection-download', ids, force),
  collectionCancel: () => ipcRenderer.invoke('collection-cancel'),
  collectionOpenFolder: (kind?: 'sounds' | 'plugins') =>
    ipcRenderer.invoke('collection-open-folder', kind),
  collectionOpenInstaller: (filePath: string) =>
    ipcRenderer.invoke('collection-open-installer', filePath),
  storeList: () => ipcRenderer.invoke('store-list'),
  storeSourcesGet: () => ipcRenderer.invoke('store-sources-get'),
  storeSourcesSet: (text: string) => ipcRenderer.invoke('store-sources-set', text),
  storeAddressSet: (input: { itemId: string; os?: string; page?: string; url?: string }) =>
    ipcRenderer.invoke('store-address-set', input),
  storeAddressesReset: () => ipcRenderer.invoke('store-addresses-reset'),
  storeSourcesOpen: () => ipcRenderer.invoke('store-sources-open'),
  storeDownload: (ids: string[], force?: boolean) =>
    ipcRenderer.invoke('store-download', ids, force),
  storeCancel: () => ipcRenderer.invoke('store-cancel'),
  storeCheckUpdates: (force?: boolean) =>
    ipcRenderer.invoke('store-check-updates', force),
  storeRefreshImages: (force?: boolean) =>
    ipcRenderer.invoke('store-refresh-images', force),
  storeOpenFolder: (kind?: 'sounds' | 'plugins' | 'downloads') =>
    ipcRenderer.invoke('store-open-folder', kind),
  storeOpenInstaller: (filePath: string) =>
    ipcRenderer.invoke('store-open-installer', filePath),
  storeOpenUrl: (url: string) => ipcRenderer.invoke('store-open-url', url),
  vstGetState: (pluginId: string) => ipcRenderer.invoke('vst-get-state', pluginId),
  vstSetState: (pluginId: string, state: any) =>
    ipcRenderer.invoke('vst-set-state', pluginId, state),
  vstOpenEditor: (pluginId: string) => ipcRenderer.invoke('vst-open-editor', pluginId),
  vstCloseEditor: (pluginId: string) => ipcRenderer.invoke('vst-close-editor', pluginId),
  vstList: () => ipcRenderer.invoke('vst-list'),
  vstLoaded: () => ipcRenderer.invoke('vst-loaded'),
  vstPresetsList: () => ipcRenderer.invoke('vst-presets-list'),
  vstPresetsRescan: () => ipcRenderer.invoke('vst-presets-rescan'),
  vstPresetApply: (presetId: string, layerId: string) =>
    ipcRenderer.invoke('vst-presets-apply', presetId, layerId),
  vstPresetSaveSnapshot: (payload: { layerId: string; name: string; category?: string }) =>
    ipcRenderer.invoke('vst-presets-snapshot', payload),
  vstPresetUpdate: (presetId: string, patch: { category?: string; favorite?: boolean }) =>
    ipcRenderer.invoke('vst-presets-update', presetId, patch),
  vstPresetDelete: (presetId: string) => ipcRenderer.invoke('vst-presets-delete', presetId),
  vstPresetsAddSynth2Folder: () => ipcRenderer.invoke('vst-presets-add-synth2-folder'),
  vstPresetExport: (payload: { layerId: string; name?: string }) =>
    ipcRenderer.invoke('vst-presets-export', payload),
  vstPresetImport: (payload: { layerId: string }) =>
    ipcRenderer.invoke('vst-presets-import', payload),
  vstPresetsGenerateFxp: (payload: { layerId: string; mode: 'current' | 'all'; name?: string; bank?: 'all' | 'A' | 'B' | 'C' }) =>
    ipcRenderer.invoke('vst-presets-generate-fxp', payload),
  vstPresetsGenerateFxpCancel: () => ipcRenderer.invoke('vst-presets-generate-fxp-cancel'),
  onVstFxpProgress: (callback: (payload: { current: number; total: number; name: string }) => void) =>
    ipcRenderer.on('vst-presets-fxp-progress', (_event: Electron.IpcRendererEvent, payload: unknown) => callback(payload as any)),
  engineMidi: (bytes: number[]) => ipcRenderer.invoke('engine-midi', bytes),
  enginePanic: () => ipcRenderer.invoke('engine-panic'),
  vstSetLayerRange: (layerId: string, minNote: number, maxNote: number) =>
    ipcRenderer.invoke('vst-set-layer-range', layerId, minNote, maxNote),
  vstSetLayerVelocity: (layerId: string, minVelocity: number, maxVelocity: number) =>
    ipcRenderer.invoke('vst-set-layer-velocity', layerId, minVelocity, maxVelocity),
  vstSetArp: (layerId: string, settings: unknown) =>
    ipcRenderer.invoke('vst-set-arp', layerId, settings),
  drumsSet: (layerId: string, options: unknown) =>
    ipcRenderer.invoke('drums-set', layerId, options),
  drumsInfo: (layerId: string) => ipcRenderer.invoke('drums-info', layerId),
  drumsPosition: (layerId: string) => ipcRenderer.invoke('drums-position', layerId),
  drumsPickFile: () => ipcRenderer.invoke('drums-pick-file'),
  drumsLoadKit: (layerId: string, path: string, bank: number, program: number) =>
    ipcRenderer.invoke('drums-load-kit', layerId, path, bank, program),
  drumsSetPadSource: (layerId: string, pad: number, source: unknown) =>
    ipcRenderer.invoke('drums-set-pad-source', layerId, pad, source),
  audioInputSet: (settings: unknown) => ipcRenderer.invoke('audio-input-set', settings),
  audioInputState: () => ipcRenderer.invoke('audio-input-state'),
  midiThruSet: (blocked: unknown) => ipcRenderer.invoke('midi-thru-set', blocked),
  hostClockSet: (bpm: number, numerator: number, denominator: number, playing: boolean) =>
    ipcRenderer.invoke('host-clock-set', bpm, numerator, denominator, playing),
  metronomeSet: (enabled: boolean, volumeDb: number, accentFirstBeat: boolean) =>
    ipcRenderer.invoke('metronome-set', enabled, volumeDb, accentFirstBeat),
  recordStart: () => ipcRenderer.invoke('record-start'),
  recordStop: () => ipcRenderer.invoke('record-stop'),
  playbackLoad: () => ipcRenderer.invoke('playback-load'),
  playbackPlay: () => ipcRenderer.invoke('playback-play'),
  playbackStop: () => ipcRenderer.invoke('playback-stop'),
  playbackState: () => ipcRenderer.invoke('playback-state'),
  panLawSet: (db: number, compensated: boolean) => ipcRenderer.invoke('pan-law-set', db, compensated),
  vstMixGet: () => ipcRenderer.invoke('vst-mix-get'),
  vstSetLayerMix: (layerId: string, update: unknown) =>
    ipcRenderer.invoke('vst-set-layer-mix', layerId, update),
  vstSetMasterMix: (update: unknown) => ipcRenderer.invoke('vst-set-master-mix', update),
  vstInsertSet: (layerId: string, slot: number, pluginPath: string, bypass?: boolean) =>
    ipcRenderer.invoke('vst-insert-set', layerId, slot, pluginPath, bypass),
  vstInsertRemove: (layerId: string, slot: number) =>
    ipcRenderer.invoke('vst-insert-remove', layerId, slot),
  vstInsertBypass: (layerId: string, slot: number, bypass: boolean) =>
    ipcRenderer.invoke('vst-insert-bypass', layerId, slot, bypass),
  vstInserts: (layerId: string) => ipcRenderer.invoke('vst-inserts', layerId),
  vstInsertStateGet: (layerId: string, slot: number) =>
    ipcRenderer.invoke('vst-insert-state-get', layerId, slot),
  vstInsertStateSet: (layerId: string, slot: number, data: string) =>
    ipcRenderer.invoke('vst-insert-state-set', layerId, slot, data),
  vstInsertOpenEditor: (layerId: string, slot: number) =>
    ipcRenderer.invoke('vst-insert-open-editor', layerId, slot),
  vstInsertCloseEditor: (layerId: string, slot: number) =>
    ipcRenderer.invoke('vst-insert-close-editor', layerId, slot),
  vstBuses: () => ipcRenderer.invoke('vst-buses'),
  vstSetBusMix: (bus: string, update: unknown) => ipcRenderer.invoke('vst-set-bus-mix', bus, update),
  vstSetSend: (layerId: string, aux: number, levelDb: number) =>
    ipcRenderer.invoke('vst-set-send', layerId, aux, levelDb),
  vstSetPatchSend: (aux: number, levelDb: number) =>
    ipcRenderer.invoke('vst-set-patch-send', aux, levelDb),
  vstSetLayerPatchSend: (layerId: string, levelDb: number) =>
    ipcRenderer.invoke('vst-set-layer-patch-send', layerId, levelDb),
  vstSetLayerOutput: (layerId: string, output: number) =>
    ipcRenderer.invoke('vst-set-layer-output', layerId, output),
  audioSettingsGet: (rescan?: boolean) => ipcRenderer.invoke('audio-settings-get', rescan === true),
  audioControlPanel: () => ipcRenderer.invoke('audio-control-panel'),
  preferencesGet: () => ipcRenderer.invoke('preferences-get'),
  preferencesSet: (update: unknown) => ipcRenderer.invoke('preferences-set', update),
  performanceModeGet: () => ipcRenderer.invoke('performance-mode-get'),
  performanceModeSet: (enabled: boolean) => ipcRenderer.invoke('performance-mode-set', enabled),
  windowSetFullscreen: (value: boolean) => ipcRenderer.invoke('window-set-fullscreen', value),
  audioStart: (options: unknown) => ipcRenderer.invoke('audio-start', options),
  audioStop: () => ipcRenderer.invoke('audio-stop'),
  audioRestart: () => ipcRenderer.invoke('audio-restart'),
  audioOpenLog: () => ipcRenderer.invoke('audio-open-log'),
  engineDiagnostics: () => ipcRenderer.invoke('engine-diagnostics'),
  /** Grava o pacote de diagnóstico (versão, sistema, áudio, motor, plugins, log). */
  diagnosticsExport: () => ipcRenderer.invoke('diagnostics-export'),
  powerProfileGet: () => ipcRenderer.invoke('power-profile-get'),
  setPerformActive: (active: boolean) => ipcRenderer.invoke('perform-active', active),
  powerProfileSet: (profile: string) => ipcRenderer.invoke('power-profile-set', profile),
  systemAudioGet: () => ipcRenderer.invoke('system-audio-get'),
  systemAudioSet: (patch: unknown) => ipcRenderer.invoke('system-audio-set', patch),
  openPluginDialog: () => ipcRenderer.invoke('open-plugin-dialog'),

  // === Preset ===
  presetSave: (preset: any) => ipcRenderer.invoke('preset-save', preset),
  presetLoad: (presetId: string) => ipcRenderer.invoke('preset-load', presetId),
  presetList: () => ipcRenderer.invoke('preset-list'),
  presetDelete: (presetId: string) => ipcRenderer.invoke('preset-delete', presetId),
  patchExport: (presetId: string) => ipcRenderer.invoke('patch-export', presetId),
  patchImport: () => ipcRenderer.invoke('patch-import'),
  patchModels: () => ipcRenderer.invoke('patch-models'),
  patchFromModel: (category: string, name: string, setId?: string) =>
    ipcRenderer.invoke('patch-from-model', category, name, setId),
  patchFilePick: () => ipcRenderer.invoke('patch-file-pick'),
  patchFileImport: (filePath: string, ids: string[], setId?: string) =>
    ipcRenderer.invoke('patch-file-import', filePath, ids, setId),
  setExport: (setId: string) => ipcRenderer.invoke('set-export', setId),
  setImport: () => ipcRenderer.invoke('set-import'),
  presetFindByProgram: (programNumber: number) =>
    ipcRenderer.invoke('preset-by-program', programNumber),

  // === Concert (Arquivo) ===
  concertInit: (legacy: unknown) => ipcRenderer.invoke('concert-init', legacy),
  concertGet: () => ipcRenderer.invoke('concert-get'),
  concertNew: (templateId?: string) => ipcRenderer.invoke('concert-new', templateId),
  concertTemplates: () => ipcRenderer.invoke('concert-templates'),
  templateReadiness: (templateId: string) => ipcRenderer.invoke('template-readiness', templateId),
  concertOpen: () => ipcRenderer.invoke('concert-open'),
  concertOpenRecent: (filePath: string) => ipcRenderer.invoke('concert-open-recent', filePath),
  concertSave: (asNew?: boolean) => ipcRenderer.invoke('concert-save', asNew),
  concertSync: (payload: unknown) => ipcRenderer.invoke('concert-sync', payload),
  concertStripsRealign: () => ipcRenderer.invoke('concert-strips-realign'),
  concertRecent: () => ipcRenderer.invoke('concert-recent'),
  concertPrepareCancel: () => ipcRenderer.invoke('concert-prepare-cancel'),
  /** Pergunta se salva as alterações antes de trocar de concert; false = cancelado. */
  concertConfirmDiscard: () => ipcRenderer.invoke('concert-confirm-discard'),
  /** O main pergunta se há um patch em edição com alterações (antes de fechar/trocar). */
  onUnsavedQuery: (callback: () => Promise<{ draftDirty: boolean; draftName?: string }>) => {
    const listener = (_event: Electron.IpcRendererEvent, data: { token: number }) => {
      void Promise.resolve()
        .then(callback)
        .catch(() => ({ draftDirty: false }))
        .then((answer) => ipcRenderer.send('unsaved-query-reply', { token: data.token, ...answer }));
    };
    ipcRenderer.on('unsaved-query', listener);
    return () => { ipcRenderer.removeListener('unsaved-query', listener); };
  },
  /** O main pede para salvar o patch em edição no concert (opção "Salvar"). */
  onSaveDraftRequest: (callback: () => Promise<boolean>) => {
    const listener = (_event: Electron.IpcRendererEvent, data: { token: number }) => {
      void Promise.resolve()
        .then(callback)
        .catch(() => false)
        .then((saved) => ipcRenderer.send('save-draft-reply', { token: data.token, saved }));
    };
    ipcRenderer.on('save-draft-request', listener);
    return () => { ipcRenderer.removeListener('save-draft-request', listener); };
  },

  // === Layout ===
  layoutChange: (layout: any) => ipcRenderer.invoke('layout-change', layout),
  uiElementAdd: (element: any) => ipcRenderer.invoke('ui-element-add', element),
  uiElementUpdate: (element: any) => ipcRenderer.invoke('ui-element-update', element),
  uiElementRemove: (id: string) => ipcRenderer.invoke('ui-element-remove', id),

  // === App Status ===
  appStatusChange: (status: any) => ipcRenderer.invoke('app-status-change', status),
  appStatusGet: () => ipcRenderer.invoke('app-status-get'),

  // === Events from main ===
  onAppStatusChange: (callback: (status: any) => void) =>
    ipcRenderer.on('app-status-change', (_event: Electron.IpcRendererEvent, status: unknown) => callback(status as any)),
  onPresetList: (callback: (presets: any[]) => void) =>
    ipcRenderer.on('preset-list', (_event: Electron.IpcRendererEvent, presets: unknown) => callback(presets as any[])),
  onPresetLoaded: (callback: (data: any) => void) =>
    ipcRenderer.on('preset-loaded', (_event: Electron.IpcRendererEvent, data: unknown) => callback(data as any)),
  onLayoutChange: (callback: (layout: any) => void) =>
    ipcRenderer.on('layout-change', (_event: Electron.IpcRendererEvent, layout: unknown) => callback(layout as any)),
  onVstScanned: (callback: (plugins: any[]) => void) =>
    ipcRenderer.on('vst-scanned', (_event: Electron.IpcRendererEvent, plugins: unknown) => callback(plugins as any[])),
  onPresetLoadProgress: (callback: (progress: any) => void) =>
    ipcRenderer.on('preset-load-progress', (_event: Electron.IpcRendererEvent, progress: unknown) => callback(progress)),
  onConcertPrepareStart: (callback: (data: any) => void) =>
    ipcRenderer.on('concert-prepare-start', (_event: Electron.IpcRendererEvent, data: unknown) => callback(data)),
  onConcertPrepareProgress: (callback: (data: any) => void) =>
    ipcRenderer.on('concert-prepare-progress', (_event: Electron.IpcRendererEvent, data: unknown) => callback(data)),
  onConcertPrepareDone: (callback: (data: any) => void) =>
    ipcRenderer.on('concert-prepare-done', (_event: Electron.IpcRendererEvent, data: unknown) => callback(data)),
  onConcertPrepareCancelled: (callback: (data: any) => void) =>
    ipcRenderer.on('concert-prepare-cancelled', (_event: Electron.IpcRendererEvent, data: unknown) => callback(data)),
  onVstPresetsUpdated: (callback: (result: any) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, result: unknown) => callback(result);
    ipcRenderer.on('vst-presets-updated', listener);
    return () => {
      ipcRenderer.removeListener('vst-presets-updated', listener);
    };
  },
  onPluginLoaded: (callback: (plugin: any) => void) =>
    ipcRenderer.on('plugin-loaded', (_event: Electron.IpcRendererEvent, plugin: unknown) => callback(plugin as any)),
  onPluginProgram: (callback: (update: { layerId: string; program: number }) => void) =>
    ipcRenderer.on('plugin-program', (_event: Electron.IpcRendererEvent, update: unknown) =>
      callback(update as { layerId: string; program: number })),
  onPluginUnloaded: (callback: (pluginId: string) => void) =>
    ipcRenderer.on('plugin-unloaded', (_event: Electron.IpcRendererEvent, pluginId: unknown) => callback(String(pluginId))),
  onParameterChanged: (callback: (data: any) => void) =>
    ipcRenderer.on('parameter-changed', (_event: Electron.IpcRendererEvent, data: unknown) => callback(data as any)),
  onEngineCrashed: (callback: (data: { message: string }) => void) =>
    ipcRenderer.on('engine-crashed', (_event: Electron.IpcRendererEvent, data: unknown) => callback(data as { message: string })),
  onEngineRecovered: (callback: (data: { presetId: string | null }) => void) =>
    ipcRenderer.on('engine-recovered', (_event: Electron.IpcRendererEvent, data: unknown) => callback(data as { presetId: string | null })),
  onCollectionProgress: (callback: (progress: any) => void) =>
    ipcRenderer.on('collection-progress', (_event: Electron.IpcRendererEvent, progress: unknown) => callback(progress)),
  onStoreProgress: (callback: (progress: any) => void) =>
    ipcRenderer.on('store-progress', (_event: Electron.IpcRendererEvent, progress: unknown) => callback(progress)),
  onStoreCatalogUpdated: (callback: (result: any) => void) =>
    ipcRenderer.on('store-catalog-updated', (_event: Electron.IpcRendererEvent, result: unknown) => callback(result)),
  onStoreImagesUpdated: (callback: (snapshot: any) => void) =>
    ipcRenderer.on('store-images-updated', (_event: Electron.IpcRendererEvent, snapshot: unknown) => callback(snapshot)),

  // === Menu nativo (Arquivo) ===
  onMenuAction: (callback: (action: unknown) => void) =>
    ipcRenderer.on('menu-action', (_event: Electron.IpcRendererEvent, action: unknown) => callback(action)),
});
