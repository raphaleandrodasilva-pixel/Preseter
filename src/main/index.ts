import { app, BrowserWindow, ipcMain, dialog, screen, session, Menu, MenuItemConstructorOptions, nativeImage, powerSaveBlocker, shell } from 'electron';
import { createHash } from 'crypto';
import * as fs from 'fs';
import * as os from 'node:os';
import * as path from 'path';
import { audioOptionsMatch, isAudioStalled, normalizeAudioSettings, resolveAudioSettings } from './audio-config';
import { VstManager } from './vst/VstManager';
import { CrashLoopGuard } from './vst/crash-loop';
import { resolveInsertPlugin } from './vst/insert-resolver';
import { VstPresetLibrary } from './vst/VstPresetLibrary';
import { PresetManager } from './preset/PresetManager';
import { LayoutManager } from './layout/LayoutManager';
import { ConcertManager, LegacyConcertPayload } from './concert/ConcertManager';
import { listTemplates } from './concert/templates';
import { templateRequirements, type TemplateReadiness } from '../shared/template-requirements';
import { checkForUpdates, scheduleStartupUpdateCheck, setupUpdater } from './updater';
import { serializeConcertFile } from './concert/ConcertFile';
import { COLLECTION_CATALOG, resolveCollectionItems, type CollectionItem } from '../shared/collection';
import { STORE_CHECK_INTERVAL_MS } from '../shared/store';
import { CollectionInstaller } from './collection/CollectionInstaller';
import { StoreService } from './store/StoreService';
import { analyzeCollectionConcert } from './collection/generateCollection';
import { buildLibraryFromConcert } from './library/exportLibrary';
import {
  describeMissing,
  installedPlugins,
  needsBundledEffectsScan,
  type LibraryEnvironment,
} from './library/LibraryService';
import {
  LIBRARY_FILE_NAME,
  safeFileName,
} from '../shared/library/format';
import { collectConcertPrepareItems, type SamplerPrepareItem } from './concert/prepare';
import { PatchLoadDebounce } from './concert/patch-load-queue';
import { findFactoryDrumPattern, toEngineDrumPattern } from '../shared/drum-patterns';
import { PerformanceMode } from './performance/PerformanceMode';
import { applyPipewireClock, readPipewireClock } from './system/pipewire';
import { readPowerProfile, setPowerProfile } from './system/power-profile';
import { buildDiagnosticsBundle, diagnosticsFileName, installConsoleCapture, readDistroName } from './system/diagnostics';

// Guarda o log recente desde o início para o pacote de diagnóstico.
installConsoleCapture();
import { sanitizeMidiInputFilter } from '../shared/midi-filter';
import {
  getPlatformPaths,
  bundledPluginFolder,
  bundledGuitarixFolder,
  presetWatchFolders as platformPresetWatchFolders,
  type SupportedPlatform,
} from './platform/paths';
import {
  convertRecording,
  recordingExtension,
  recordingFileName,
  recordingFilter,
} from './recording/RecordingManager';
import {
  Preset,
  PresetSet,
  VstPluginInfo,
  MidiBinding,
  MidiThruBlock,
  AppStatus,
  AudioInputSettings,
  ElectronChannels,
  AudioStartOptions,
  AudioDeviceSnapshot,
  AudioSettingsSnapshot,
  BusMixUpdate,
  BusSettings,
  EffectiveStrip,
  Insert,
  LayerMixUpdate,
  MasterMixUpdate,
  PatchMasterSettings,
  SavedAudioSettings,
  AppPreferences,
  ArpSettings,
  DEFAULT_ARP,
  drumsStartOnLoad,
  DrumPadSource,
  EngineDrumPattern,
  RecordingBitrate,
  RecordingFormat,
  RecordingResult,
  ConcertState,
  ConcertSyncPayload,
  MenuAction,
  SEND_OFF_DB,
  MAX_AUX_BUSES,
  MAX_OUTPUT_BUSES,
  isNativeSamplerAssignment,
  pickSamplerOptions,
} from '../shared/types';
import { DEFAULT_LANGUAGE, normalizeLanguage, translate } from '../shared/i18n';
import type { EngineInsertState } from '../shared/engine-protocol';
import { resolveStrips } from '../shared/concert-strips';
import { effectPresetValues } from '../shared/effects/catalog';
import { normalizeAudioInput } from '../shared/audio-input';
import { isNativeInstrumentId } from '../shared/native-instruments';
import { validateProgramNumber, DEFAULT_MIDI_CHANNEL, CONCERT_FILE_EXTENSION } from '../shared/constants';
import { defaultDrumKit } from './drum-kit';
import { SAMPLE_LIBRARY_FILES } from '../shared/collection-presets';
import { resolvePianoLibraries } from '../shared/piano-models';
import { buildModelPatch, listPatchModels, patchForConcert, readPatchesFromFile, summarizeFilePatches, type FilePatchSummary } from './concert/patch-wizard';

/**
 * Compara caminhos de plugin tolerando o caminho interno que o VST3 devolve:
 * o motor reporta `...\Foo.vst3\Contents\x86_64-win\Foo.vst3` para um plugin
 * carregado a partir do bundle `...\Foo.vst3`. Serve para saber se um efeito ou
 * instrumento já está carregado sem recarregá-lo a cada troca de patch.
 */
function samePluginPath(a: unknown, b: unknown): boolean {
  if (typeof a !== 'string' || typeof b !== 'string' || a === '' || b === '') return false;
  if (a === b) return true;
  const left = a.toLowerCase();
  const right = b.toLowerCase();
  return (
    left.startsWith(`${right}\\`) ||
    left.startsWith(`${right}/`) ||
    right.startsWith(`${left}\\`) ||
    right.startsWith(`${left}/`)
  );
}

/** Pastas LV2 padrão do JUCE no Windows/macOS/Linux. */
function standardLv2Folders(): string[] {
  return getPlatformPaths().lv2Folders;
}

/** Pastas de presets que devem disparar reindexação ao mudar. */
function presetWatchFolders(): string[] {
  return platformPresetWatchFolders(
    process.platform,
    process.env,
    app.getPath('documents')
  );
}

/** Pastas VST3 padrão do sistema, incluindo a pasta sem administrador da coleção. */
function standardVst3Folders(): string[] {
  return getPlatformPaths().vst3Folders;
}

/**
 * Plugins VST3 empacotados junto com o app (ex.: fork do calfnXT).
 * Em desenvolvimento ficam em `vendor/calfnxt/plugins`; no instalador, em
 * `resources/plugins/calfnxt` (extraResources). Pastas inexistentes são ignoradas.
 */
function bundledPluginFolders(): string[] {
  const folders = [
    bundledPluginFolder(app.getAppPath(), process.resourcesPath, app.isPackaged),
    bundledGuitarixFolder(app.getAppPath(), process.resourcesPath, app.isPackaged),
  ];
  return folders.filter((folder) => folder.length > 0 && fs.existsSync(folder));
}

/** Um patch montado pelo aquecimento (layers em `staged`, sem tocar). */
interface WarmPatchInfo {
  layerIds: string[];
  /** Impressão digital do patch: se mudar (layer, programa, estado), remonta. */
  signature: string;
  layerLoadMs: Array<{ name: string; ms: number }>;
  restoredStateKeys: Set<string>;
  restoredLayers: Set<string>;
  drumsFallback: Set<string>;
}

class MainWindow {
  private window: BrowserWindow | null = null;
  private splash: BrowserWindow | null = null;
  private splashShownAt = 0;
  private splashPercent = 0;
  /** Varredura de plugins do startup em andamento. */
  private startupScanActive = false;
  private startupScanDone = false;
  /** Interface terminou de carregar os dados iniciais. */
  private rendererLoaded = false;
  /** Interface já pintou o primeiro quadro (dois rAF no renderer). */
  private rendererPainted = false;
  /** Usuário pediu para continuar em segundo plano. */
  private backgroundScan = false;
  private vstManager: VstManager;
  private vstPresetLibrary: VstPresetLibrary;
  /** Os efeitos do app já foram procurados nesta sessão. */
  private bundledEffectsScanned = false;
  private vstWatchers: fs.FSWatcher[] = [];
  private vstWatchTimer: NodeJS.Timeout | null = null;
  private vstRefreshPending = false;
  private presetManager: PresetManager;
  private layoutManager: LayoutManager;
  private concertManager: ConcertManager;
  private collectionInstaller: CollectionInstaller;
  private storeService: StoreService;
  private storeUpdateTimer: NodeJS.Timeout | null = null;
  private performanceMode: PerformanceMode;
  private audioSettingsPath: string;
  private audioLogPath: string;
  private preferencesPath: string;
  /** Último patch carregado, para recarregar após uma queda do motor. */
  private lastLoadedPresetId: string | null = null;
  /** Fila para não carregar patches concorrentemente. */
  private patchLoadQueue: Promise<unknown> = Promise.resolve();
  /** Só a última troca pedida roda quando várias chegam em sequência. */
  private patchLoadDebounce = new PatchLoadDebounce();
  /** Preparação do concert (instrumentos prontos antes de liberar o palco). */
  private concertPreparePromise: Promise<void> | null = null;
  private concertPrepareToken = 0;
  private concertPrepareCancelled = false;
  /**
   * Patches montados pelo aquecimento do concert (layers em `staged`). A troca
   * para um deles só promove; não recarrega nada. Limpo ao fechar/trocar.
   */
  private warmPatches = new Map<string, WarmPatchInfo>();
  /** O aquecimento coube inteiro na RAM? Se sim, patches visitados também ficam montados. */
  private warmWholeConcert = false;
  /** Serializa start/stop/restart de áudio: uma abertura por vez. */
  private audioOperationQueue: Promise<unknown> = Promise.resolve();
  private patchLoadInFlight: { id: string; promise: Promise<boolean> } | null = null;
  private recovering: Promise<void> | null = null;
  /** Roteiro P3: patch que derruba o motor não é recarregado em loop. */
  private readonly crashLoopGuard = new CrashLoopGuard();
  /** true quando o usuário já confirmou o fechamento com alterações pendentes. */
  private closing = false;
  /** Bloqueio de suspensão/tela apagada enquanto o Perform está aberto. */
  private sleepBlockerId: number | null = null;
  /** Pedido de cancelamento da geração de .fxp em lote. */
  private fxpCancelRequested = false;
  /** Gravação em andamento; para MP3/FLAC guarda o WAV temporário a converter. */
  private pendingRecording: {
    format: RecordingFormat;
    bitrate: RecordingBitrate;
    finalPath: string;
    tempPath?: string;
  } | null = null;
  private appStatus: AppStatus = {
    isPlaying: false,
    currentPresetId: null,
    currentProgramNumber: 0,
    tempo: 120,
    isMetronomeOn: false,
  };

  constructor() {
    this.vstManager = new VstManager(
      undefined,
      bundledPluginFolders()[0] ?? null,
      () => this.ensureAudioForPlugins()
    );
    const synth2FactoryDir = app.isPackaged
      ? path.join(process.resourcesPath, 'synth2-presets')
      : path.join(app.getAppPath(), 'presets', 'synth2');
    this.vstManager.setSynth2FactoryDir(synth2FactoryDir);
    const zynBankDir = app.isPackaged
      ? path.join(process.resourcesPath, 'zyn', 'banks')
      : path.join(app.getAppPath(), 'vendor', 'zyn', 'banks');
    const zynUserDir = path.join(app.getPath('userData'), 'Zyn', 'Presets');
    this.vstManager.setZynBankDirs(zynBankDir, zynUserDir);
    this.vstPresetLibrary = new VstPresetLibrary(
      app.getPath('userData'),
      app.getPath('documents'),
      synth2FactoryDir
    );
    // Zyn, Dexed, JX10, DX10, Piano, órgão, Tines, Wurly e os Preseter Sounds
    // entram na aba Presets por categoria.
    this.vstPresetLibrary.setNativeSources(zynBankDir, zynUserDir);
    this.vstPresetLibrary.scanSynth2();
    this.presetManager = new PresetManager();
    this.layoutManager = new LayoutManager();
    this.concertManager = new ConcertManager();
    this.concertManager.setInsertNormalizer((insert) => this.normalizeInsertRef(insert));
    this.audioSettingsPath = path.join(app.getPath('userData'), 'audio-settings.json');
    this.audioLogPath = path.join(app.getPath('userData'), 'audio-session.log');
    this.preferencesPath = path.join(app.getPath('userData'), 'preferences.json');
    this.collectionInstaller = new CollectionInstaller({
      getSoundsFolder: () => this.soundsFolder(),
      platform: process.platform as SupportedPlatform,
      onProgress: (progress) => this.sendToRenderer('collection-progress', progress),
      onPluginsInstalled: async () => {
        await this.scanWithPreferences(true);
      },
    });
    this.performanceMode = new PerformanceMode({
      getEnginePid: () => this.vstManager.getEnginePid(),
      platform: process.platform,
    });
    this.storeService = new StoreService({
      appPath: app.getAppPath(),
      userData: app.getPath('userData'),
      platform: process.platform as SupportedPlatform,
      arch: process.arch,
      installer: this.collectionInstaller,
      onProgress: (progress) => this.sendToRenderer('store-progress', progress),
      onCatalogUpdated: (result) => this.sendToRenderer('store-catalog-updated', result),
      onImagesUpdated: (snapshot) => this.sendToRenderer('store-images-updated', snapshot),
    });
    this.concertManager.on('changed', () => this.updateTitle());
    this.concertManager.on('recent-changed', () => this.buildMenu());
    this.vstManager.on('plugin-loaded', (plugin) => this.sendToRenderer('plugin-loaded', plugin));
    this.vstManager.on('plugin-program', (update) => this.sendToRenderer('plugin-program', update));
    this.vstManager.on('plugin-unloaded', (pluginId) => this.sendToRenderer('plugin-unloaded', pluginId));
    this.vstManager.on('scanned', (plugins) => this.sendToRenderer('vst-scanned', plugins));
    this.vstManager.on('parameter-changed', (change) => this.sendToRenderer('parameter-changed', change));
    this.vstPresetLibrary.on('changed', (result) => this.sendToRenderer('vst-presets-updated', result));
    this.vstManager.on('engine-crashed', (error: unknown) => {
      const message = error instanceof Error ? error.message : 'O motor de áudio encerrou.';
      console.warn('[Preseter] O motor de áudio caiu:', message);
      this.sendToRenderer('engine-crashed', { message });
      void this.recoverEngine();
    });
  }

  init(): void {
    // Carregar presets (rápido, JSON local)
    this.presetManager.loadPresets();
    // Registrar handlers IPC antes da janela existir
    this.registerIpcHandlers();

    // Configurar eventos do app
    app.whenReady().then(() => {
      app.setAppUserModelId('com.preseter.app');
      this.configureMidiPermissions();
      this.createSplash();
      this.createWindow();
      this.buildMenu();
      setupUpdater(() => this.performanceMode.getStatus().enabled);
      scheduleStartupUpdateCheck();
      // Inicializa o engine, restaura áudio salvo e escaneia VSTs em segundo plano.
      setImmediate(() => {
        this.performanceMode.initialize(this.readPreferences().performanceMode);
        void this.initializeEngine();
      });
      // A Loja usa o catálogo embutido imediatamente e tenta atualizar os links
      // sem bloquear a abertura do app.
      void this.storeService.initialize();
      setTimeout(() => {
        void this.storeService.checkUpdates().then((result) => {
          if (result.ok && result.updated) {
            this.sendToRenderer('store-catalog-updated', result);
          }
        });
      }, 8000);
      // Imagens oficiais em segundo plano; itens sem imagem caem na miniatura gerada.
      setTimeout(() => {
        void this.storeService.refreshImages();
      }, 12000);
      this.storeUpdateTimer = setInterval(() => {
        void this.storeService.checkUpdates();
      }, STORE_CHECK_INTERVAL_MS);
      this.storeUpdateTimer.unref?.();
    });

    app.on('window-all-closed', () => {
      if (process.platform !== 'darwin') {
        app.quit();
      }
    });

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        this.createWindow();
      }
    });

    let shuttingDown = false;
    app.on('before-quit', (event) => {
      if (shuttingDown) return;
      event.preventDefault();
      shuttingDown = true;
      for (const watcher of this.vstWatchers) {
        try { watcher.close(); } catch { /* ignora */ }
      }
      this.vstWatchers = [];
      if (this.splash && !this.splash.isDestroyed()) this.splash.close();
      this.splash = null;
      if (this.storeUpdateTimer) {
        clearInterval(this.storeUpdateTimer);
        this.storeUpdateTimer = null;
      }
      this.storeService.dispose();
      this.performanceMode.dispose();
      this.setPerformActive(false);
      void this.vstManager.shutdown().finally(() => app.quit());
    });
  }

  private iconPath(): string {
    return app.isPackaged
      ? path.join(process.resourcesPath, 'icon.png')
      : path.join(app.getAppPath(), 'build', 'icon.png');
  }

  /** Traz a janela já aberta para frente (segunda instância do app). */
  focusExistingWindow(): void {
    const window = this.window;
    if (!window || window.isDestroyed()) return;
    if (window.isMinimized()) window.restore();
    window.show();
    window.focus();
  }

  private createSplash(): void {
    const icon = nativeImage.createFromPath(this.iconPath());
    if (icon.isEmpty()) return;
    const dataUrl = icon.toDataURL();
    const splash = new BrowserWindow({
      width: 540,
      height: 440,
      frame: false,
      transparent: true,
      resizable: false,
      alwaysOnTop: true,
      skipTaskbar: true,
      show: false,
      webPreferences: {
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: false,
        preload: path.join(__dirname, 'splash-preload.js'),
      },
    });
    const html = `<!doctype html><html><head><meta charset="utf-8"><style>
      html,body{margin:0;height:100%;background:transparent;overflow:hidden;font-family:system-ui,sans-serif}
      .wrap{height:100%;display:flex;align-items:center;justify-content:center}
      .card{width:100%;height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;
        background:linear-gradient(to bottom,#232326,#1A1A1C);border-radius:20px;border:1px solid #3A3A3C;
        box-shadow:0 24px 70px rgba(0,0,0,.7)}
      img{width:220px;height:220px;object-fit:contain;border-radius:18px}
      .name{margin-top:12px;color:#EDEDEF;font-size:20px;font-weight:700;letter-spacing:.08em}
      .hint{margin-top:5px;color:#8E8E93;font-size:12px;min-height:16px}
      .bar{margin-top:16px;width:320px;height:7px;border-radius:999px;background:#303032;overflow:hidden}
      .fill{height:100%;width:0;border-radius:999px;background:linear-gradient(90deg,#0A6FE0,#5AA9FF);transition:width .25s ease-out}
      .pct{margin-top:6px;color:#9A9AA0;font-size:11px;font-variant-numeric:tabular-nums}
      .continue{margin-top:14px;display:none;border:1px solid #3A3A3C;border-radius:8px;
        background:#2C2C2E;color:#E5E5EA;font-size:12px;padding:7px 14px;cursor:pointer}
      .continue:hover{background:#3A3A3C}
    </style></head><body><div class="wrap"><div class="card">
      <img src="${dataUrl}" alt="Preseter"><div class="name">PRESETER</div>
      <div class="hint" id="hint">Abrindo Preseter…</div>
      <div class="bar"><div class="fill" id="fill"></div></div>
      <div class="pct" id="pct">0%</div>
      <button class="continue" id="continue">Continuar em segundo plano</button>
    </div></div>
    <script>
      window.setSplashProgress = function (percent, message) {
        var p = Math.max(0, Math.min(100, Number(percent) || 0));
        var fill = document.getElementById('fill');
        var hint = document.getElementById('hint');
        var pct = document.getElementById('pct');
        if (fill) fill.style.width = p + '%';
        if (pct) pct.textContent = Math.round(p) + '%';
        if (hint && message) hint.textContent = message;
      };
      window.setSplashScanning = function (active) {
        var btn = document.getElementById('continue');
        if (!btn) return;
        if (!active) {
          btn.style.display = 'none';
          if (window.__scanTimer) { clearTimeout(window.__scanTimer); window.__scanTimer = null; }
          return;
        }
        if (window.__scanTimer) return;
        window.__scanTimer = setTimeout(function () {
          if (window.splashContinue) btn.style.display = 'inline-block';
        }, 30000);
      };
      document.getElementById('continue').onclick = function () {
        var btn = document.getElementById('continue');
        if (btn) btn.style.display = 'none';
        if (window.splashContinue) window.splashContinue();
      };
    </script></body></html>`;
    void splash.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
    this.splashShownAt = Date.now();
    this.splashPercent = 0;
    splash.showInactive();
    splash.webContents.on('did-finish-load', () => {
      this.setSplashProgress(8, 'Abrindo Preseter…');
      if (this.startupScanActive) this.setSplashScanning(true);
    });
    splash.once('ready-to-show', () => {
      if (!splash.isDestroyed()) splash.showInactive();
    });
    splash.on('closed', () => {
      if (this.splash === splash) this.splash = null;
    });
    this.splash = splash;
    // Segurança: se algo travar, a splash não fica presa para sempre.
    setTimeout(() => {
      if (this.splash === splash) {
        this.backgroundScan = true;
        this.showMainWindow();
        this.closeSplash();
      }
    }, 5 * 60 * 1000).unref();
  }

  private setSplashScanning(active: boolean): void {
    const splash = this.splash;
    if (!splash || splash.isDestroyed()) return;
    const script = `window.setSplashScanning && window.setSplashScanning(${active ? 'true' : 'false'})`;
    void splash.webContents.executeJavaScript(script).catch(() => undefined);
  }

  private maybeCloseSplash(): void {
    if (!this.rendererLoaded || !this.rendererPainted) return;
    if (!this.startupScanDone && !this.backgroundScan) return;
    this.showMainWindow();
    this.setSplashProgress(100, 'Pronto');
    this.closeSplash();
  }

  /** Mostra a janela principal (só quando o carregamento terminou). */
  private showMainWindow(): void {
    const win = this.window;
    if (!win || win.isDestroyed()) return;
    if (!win.isVisible()) {
      // No Windows, maximize() já exibe a janela. Por isso ele nunca é chamado
      // na criação: só aqui, depois que a interface está pronta.
      win.show();
      win.maximize();
    }
    win.focus();
  }

  private setSplashProgress(percent: number, message?: string): void {
    const splash = this.splash;
    if (!splash || splash.isDestroyed()) return;
    this.splashPercent = Math.max(
      this.splashPercent,
      Math.max(0, Math.min(100, percent))
    );
    const script = `window.setSplashProgress && window.setSplashProgress(${this.splashPercent}, ${JSON.stringify(message ?? '')})`;
    void splash.webContents.executeJavaScript(script).catch(() => undefined);
  }

  private closeSplash(): void {
    const splash = this.splash;
    if (!splash) return;
    const elapsed = Date.now() - this.splashShownAt;
    const delay = Math.max(0, 1500 - elapsed);
    setTimeout(() => {
      if (this.splash === splash && !splash.isDestroyed()) splash.close();
      if (this.splash === splash) this.splash = null;
    }, delay);
  }

  private windowBoundsPath(): string {
    return path.join(app.getPath('userData'), 'window-bounds.json');
  }

  /** Lê a última posição/tamanho da janela principal. */
  private loadWindowBounds(): Electron.Rectangle | undefined {
    try {
      const file = this.windowBoundsPath();
      if (!fs.existsSync(file)) return undefined;
      const data = JSON.parse(fs.readFileSync(file, 'utf8')) as Electron.Rectangle;
      if (
        typeof data?.x === 'number' && typeof data?.y === 'number' &&
        typeof data?.width === 'number' && typeof data?.height === 'number'
      ) {
        // Reaproveita se a janela ainda tiver área visível numa tela conectada
        // (janelas maximizadas podem ter x/y negativos por causa da borda do SO).
        const width = Math.max(1200, Math.round(data.width));
        const height = Math.max(700, Math.round(data.height));
        const visible = screen.getAllDisplays().some((display) => {
          const area = display.workArea;
          const overlapX = Math.min(data.x + width, area.x + area.width) - Math.max(data.x, area.x);
          const overlapY = Math.min(data.y + height, area.y + area.height) - Math.max(data.y, area.y);
          return overlapX > 80 && overlapY > 80;
        });
        if (visible) return { x: Math.round(data.x), y: Math.round(data.y), width, height };
      }
    } catch { /* ignora */ }
    return undefined;
  }

  /** Salva a posição/tamanho da janela principal (arrastar/redimensionar). */
  private saveWindowBounds(bounds: Electron.Rectangle): void {
    try {
      const file = this.windowBoundsPath();
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, JSON.stringify({
        x: Math.round(bounds.x),
        y: Math.round(bounds.y),
        width: Math.round(bounds.width),
        height: Math.round(bounds.height),
      }), 'utf8');
    } catch { /* ignora */ }
  }

  private createWindow(): void {
    const saved = this.loadWindowBounds();
    this.window = new BrowserWindow({
      x: saved?.x,
      y: saved?.y,
      width: saved?.width ?? 1400,
      height: saved?.height ?? 900,
      minWidth: 1200,
      minHeight: 700,
      backgroundColor: '#111827',
      show: false,
      icon: this.iconPath(),
      webPreferences: {
        preload: path.join(__dirname, 'preload.js'),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: false,
        // A janela fica oculta durante o boot; sem isso o Chromium estrangula
        // timers e a interface demora a pintar.
        backgroundThrottling: false,
      },
      title: 'Preseter - Live Performance',
    });
    // O app abre sempre maximizado, mas só em showMainWindow(): chamar
    // maximize() aqui faz a janela aparecer antes de a interface carregar.
    // Os bounds salvos valem para quando o usuário restaurar a janela.

    // Carregar a interface
    const startUrl =
      process.env.ELECTRON_START_URL ||
      `file://${path.join(__dirname, '../renderer/index.html')}`;

    // Persistir posição e tamanho quando arrastado/redimensionado
    const saveOnMoveResize = () => {
      if (!this.window || this.window.isDestroyed()) return;
      const bounds = this.window.getBounds();
      this.saveWindowBounds(bounds);
    };
    this.window.on('resize', saveOnMoveResize);
    this.window.on('move', saveOnMoveResize);
    this.window.on('leave-full-screen', () => this.ensureMenuBarVisible());
    this.window.on('focus', () => this.ensureMenuBarVisible());

    this.window.loadURL(startUrl);

    this.window.once('ready-to-show', () => {
      // A janela só aparece quando o carregamento terminar (maybeCloseSplash).
      this.setSplashProgress(20, 'Carregando interface…');
    });
    this.window.webContents.on('did-fail-load', () => {
      this.showMainWindow();
      this.closeSplash();
    });

    // A interface (renderer) caiu: sem ela não há MIDI do teclado nem tela.
    // Recarrega sozinha; o concert e o motor vivem no processo principal.
    // Mais de 3 quedas em 1 minuto: para, para não entrar em laço.
    this.window.webContents.on('render-process-gone', (_event, details) => {
      if (details.reason === 'clean-exit' || this.closing) return;
      console.error('[Preseter] A interface caiu:', details.reason, details.exitCode);
      const now = Date.now();
      this.rendererCrashTimes = this.rendererCrashTimes.filter((time) => now - time < 60_000);
      this.rendererCrashTimes.push(now);
      if (this.rendererCrashTimes.length > 3) return;
      setTimeout(() => {
        if (this.window && !this.window.isDestroyed()) this.window.webContents.reload();
      }, 300);
    });

    // Enviar status inicial
    this.window.webContents.on('did-finish-load', () => {
      this.sendToRenderer('app-status-change', this.appStatus);
    });

    // Perguntar se quer salvar antes de fechar com alterações pendentes
    // (concert ou patch em edição no Layout).
    // O Electron abre os diálogos do sistema sem dono no X11/XWayland: um clique
    // no app jogava o seletor de arquivos para trás e parecia que não abriu.
    // Quando a janela perde o foco (um diálogo abriu), o motor prende os
    // diálogos soltos a ela.
    if (process.platform === 'linux') {
      this.window.on('blur', () => this.attachDialogsSoon());
    }
    this.window.on('close', (event) => {
      if (this.closing) return;
      event.preventDefault();
      void this.confirmClose();
    });
  }

  /** O renderer já pediu o concert inicial (um segundo pedido é recarga). */
  private concertInitDone = false;
  /** Quedas recentes da interface (para não recarregar em laço). */
  private rendererCrashTimes: number[] = [];

  private sendToRenderer(channel: string, data: any): void {
    this.window?.webContents.send(channel, data);
  }

  private registerIpcHandlers(): void {
    ipcMain.on('startup-progress', (_event, data?: { percent?: number; message?: string }) => {
      // Durante a varredura, a splash pertence ao scan de plugins.
      if (this.startupScanActive) return;
      this.setSplashProgress(Number(data?.percent ?? 0), data?.message);
    });
    ipcMain.on('startup-ready', () => {
      this.rendererLoaded = true;
      this.setSplashProgress(95, 'Finalizando…');
      this.maybeCloseSplash();
    });
    ipcMain.on('startup-painted', () => {
      this.rendererPainted = true;
      this.maybeCloseSplash();
    });
    ipcMain.on('splash-continue', () => {
      this.backgroundScan = true;
      this.setSplashProgress(100, 'Continuando em segundo plano…');
      this.showMainWindow();
      this.closeSplash();
    });

    // === MIDI Handlers ===

    // === MIDI Program Change (pgm send) ===

    ipcMain.handle('midi-program-change', async (_event, program: number, channel: number) => {
      const validProgram = this.validateMidiProgramChange(program, channel);
      const activated = await this.activateProgramNumber(validProgram.program, validProgram.channel, 0, undefined, false);
      if (!activated && this.concertManager.getState().settings.midi.sendUnusedProgramChangeToStrips) {
        await this.vstManager
          .sendMidi([0xc0 | (validProgram.channel & 0x0f), validProgram.program & 0x7f])
          .catch(() => undefined);
      }
      return { ...validProgram, activated };
    });

    ipcMain.handle('midi-input-program-change', async (_event, program: number, channel: number, bank?: number, deviceName?: string) => {
      const validProgram = this.validateMidiProgramChange(program, channel);
      const activated = await this.activateProgramNumber(
        validProgram.program,
        validProgram.channel,
        Number.isInteger(bank) ? bank : 0,
        typeof deviceName === 'string' ? deviceName : undefined,
        true
      );
      if (!activated && this.concertManager.getState().settings.midi.sendUnusedProgramChangeToStrips) {
        await this.vstManager
          .sendMidi([0xc0 | (validProgram.channel & 0x0f), validProgram.program & 0x7f])
          .catch(() => undefined);
      }
      return activated;
    });

    // === VST Handlers ===

    ipcMain.handle('vst-scan', async () => {
      const plugins = await this.scanWithPreferences();
      void this.vstPresetLibrary.scan(plugins, this.vstManager);
      return this.visiblePlugins(plugins);
    });

    ipcMain.handle('vst-scan-report', () => this.vstManager.getScanReport());

    // Tira um plugin da blacklist para que o próximo scan tente carregá-lo.
    ipcMain.handle('vst-unblacklist', async (_event, path: string) => {
      await this.vstManager.unblacklistPlugin(String(path));
      return this.vstManager.getScanReport();
    });

    // Descarta a lista acumulada no motor e escaneia tudo de novo.
    ipcMain.handle('vst-rescan', async () => {
      const plugins = await this.scanWithPreferences(true);
      void this.vstPresetLibrary.scan(plugins, this.vstManager);
      return this.visiblePlugins(plugins);
    });

    ipcMain.handle('vst-hide-plugin', (_event, idOrPath: string) => {
      const preferences = this.readPreferences();
      const hiddenPluginIds = Array.from(new Set([...preferences.hiddenPluginIds, String(idOrPath)]));
      this.writePreferences({ ...preferences, hiddenPluginIds });
      return { hiddenPluginIds, plugins: this.visiblePlugins(this.vstManager.getScannedPlugins()) };
    });

    ipcMain.handle('vst-show-plugin', (_event, idOrPath: string) => {
      const preferences = this.readPreferences();
      const hiddenPluginIds = preferences.hiddenPluginIds.filter((item) => item !== idOrPath);
      this.writePreferences({ ...preferences, hiddenPluginIds });
      return { hiddenPluginIds, plugins: this.visiblePlugins(this.vstManager.getScannedPlugins()) };
    });

    ipcMain.handle('vst-add-plugin-folder', async () => {
      if (!this.window) return { canceled: true, plugins: this.visiblePlugins(this.vstManager.getScannedPlugins()) };
      const result = await dialog.showOpenDialog(this.window, {
        title: this.t('Adicionar pasta de plugins (VST2/VST3)'),
        properties: ['openDirectory'],
      });
      if (result.canceled || !result.filePaths[0]) {
        return { canceled: true, plugins: this.visiblePlugins(this.vstManager.getScannedPlugins()) };
      }
      const folder = result.filePaths[0];
      const preferences = this.readPreferences();
      const folders = Array.from(new Set([...preferences.pluginFolders, folder]));
      this.writePreferences({ ...preferences, pluginFolders: folders });
      this.watchVstFolders();
      const plugins = await this.vstManager.scanDirectories(folders);
      void this.vstPresetLibrary.scan(plugins, this.vstManager);
      return { canceled: false, folder, folders, plugins: this.visiblePlugins(plugins) };
    });

    ipcMain.handle('vst-remove-plugin-folder', async (_event, folder: string) => {
      const preferences = this.readPreferences();
      const folders = preferences.pluginFolders.filter((item) => item !== folder);
      this.writePreferences({ ...preferences, pluginFolders: folders });
      this.watchVstFolders();
      const plugins = await this.scanWithPreferences();
      void this.vstPresetLibrary.scan(plugins, this.vstManager);
      return { folders, plugins: this.visiblePlugins(plugins) };
    });


    ipcMain.handle('vst-presets-list', () => {
      return this.vstPresetLibrary.listResult();
    });

    ipcMain.handle('vst-presets-rescan', async () => {
      const plugins = await this.scanWithPreferences();
      await this.vstPresetLibrary.scan(plugins, this.vstManager, true);
      return this.vstPresetLibrary.listResult();
    });

    ipcMain.handle('vst-presets-apply', async (_event, presetId: string, layerId: string) => {
      return this.vstPresetLibrary.applyPreset(presetId, layerId, this.vstManager);
    });

    ipcMain.handle('vst-presets-snapshot', async (_event, payload: { layerId: string; name: string; category?: string }) => {
      const plugin = this.vstManager.getLoadedPlugins().find((item) => item.layerId === payload.layerId);
      if (!plugin) throw new Error('O layer selecionado não está carregado.');
      return this.vstPresetLibrary.saveSnapshot({
        layerId: payload.layerId,
        plugin,
        name: payload.name,
        category: payload.category,
        vst: this.vstManager,
      });
    });

    ipcMain.handle('vst-presets-update', (_event, presetId: string, patch: { category?: string; favorite?: boolean }) => {
      return this.vstPresetLibrary.updatePreset(presetId, patch);
    });

    ipcMain.handle('vst-presets-delete', (_event, presetId: string) => {
      return this.vstPresetLibrary.deletePreset(presetId);
    });

    ipcMain.handle('vst-presets-add-synth2-folder', async () => {
      const result = await dialog.showOpenDialog(this.window!, {
        title: this.t('Adicionar pasta de patches .sy1'),
        properties: ['openDirectory'],
      });
      if (result.canceled || result.filePaths.length === 0) {
        return { canceled: true, presets: null, folder: null };
      }
      const folder = result.filePaths[0];
      const presets = this.vstPresetLibrary.addSynth2Folder(folder);
      return { canceled: false, presets, folder };
    });

    ipcMain.handle(
      'vst-presets-export',
      async (_event, payload: { layerId: string; name?: string }) => {
        const plugin = this.vstManager
          .getLoadedPlugins()
          .find((item) => item.layerId === payload.layerId);
        if (!plugin) throw new Error('O timbre selecionado não está carregado.');

        if (plugin.id === 'preseter.synth2' || plugin.path === 'preseter.synth2') {
          const root = path.join(app.getPath('documents'), 'Preseter', 'Synth2');
          fs.mkdirSync(root, { recursive: true });
          const baseName =
            (payload.name ?? 'Patch').replace(/[<>:"/\\|?*]/g, '_').trim() || 'Patch';
          const result = await dialog.showSaveDialog(this.window!, {
            title: this.t('Exportar patch do Synth2'),
            defaultPath: path.join(root, `${baseName}.sy1`),
            filters: [{ name: 'Patch Synth1 (.sy1)', extensions: ['sy1'] }],
            properties: ['createDirectory', 'showOverwriteConfirmation'],
          });
          if (result.canceled || !result.filePath) return { canceled: true, path: null };

          const filePath = result.filePath.toLowerCase().endsWith('.sy1')
            ? result.filePath
            : `${result.filePath}.sy1`;
          const data = await this.vstManager.exportSynth2Patch(payload.layerId, payload.name ?? baseName);
          fs.writeFileSync(filePath, data, 'utf8');
          this.vstPresetLibrary.scanSynth2();
          return { canceled: false, path: filePath };
        }

        if (plugin.format !== 'VST3') {
          throw new Error('Exportar .vstpreset só funciona em plugins VST3.');
        }

        const root = path.join(app.getPath('documents'), 'VST3 Presets');
        fs.mkdirSync(root, { recursive: true });
        const baseName =
          (payload.name ?? plugin.name).replace(/[<>:"/\\|?*]/g, '_').trim() || 'Preset';
        const result = await dialog.showSaveDialog(this.window!, {
          title: this.t('Exportar preset VST3'),
          defaultPath: path.join(root, `${baseName}.vstpreset`),
          filters: [{ name: 'Preset VST3', extensions: ['vstpreset'] }],
          properties: ['createDirectory', 'showOverwriteConfirmation'],
        });
        if (result.canceled || !result.filePath) return { canceled: true, path: null };

        const filePath = result.filePath.toLowerCase().endsWith('.vstpreset')
          ? result.filePath
          : `${result.filePath}.vstpreset`;
        await this.vstManager.savePresetFile(payload.layerId, filePath);
        return { canceled: false, path: filePath };
      }
    );

    ipcMain.handle('vst-presets-import', async (_event, payload: { layerId: string }) => {
      const plugin = this.vstManager
        .getLoadedPlugins()
        .find((item) => item.layerId === payload.layerId);
      if (!plugin) throw new Error('O timbre selecionado não está carregado.');

      if (plugin.id === 'preseter.synth2' || plugin.path === 'preseter.synth2') {
        const result = await dialog.showOpenDialog(this.window!, {
          title: this.t('Importar patch do Synth2'),
          properties: ['openFile'],
          filters: [{ name: 'Patch Synth1 (.sy1)', extensions: ['sy1'] }],
        });
        if (result.canceled || result.filePaths.length === 0) {
          return { canceled: true, preset: null };
        }
        const preset = this.vstPresetLibrary.importPresetFile(result.filePaths[0], plugin);
        return { canceled: false, preset };
      }

      if (plugin.format !== 'VST3') {
        throw new Error('Importar .vstpreset só funciona em plugins VST3.');
      }

      const result = await dialog.showOpenDialog(this.window!, {
        title: this.t('Importar preset VST3'),
        properties: ['openFile'],
        filters: [{ name: 'Preset VST3', extensions: ['vstpreset'] }],
      });
      if (result.canceled || result.filePaths.length === 0) {
        return { canceled: true, preset: null };
      }

      const preset = this.vstPresetLibrary.importPresetFile(result.filePaths[0], plugin);
      return { canceled: false, preset };
    });

    ipcMain.handle(
      'vst-presets-generate-fxp',
      async (
        _event,
        payload: { layerId: string; mode: 'current' | 'all'; name?: string; bank?: 'all' | 'A' | 'B' | 'C' }
      ) => {
        const plugin = this.vstManager
          .getLoadedPlugins()
          .find((item) => item.layerId === payload.layerId);
        if (!plugin) throw new Error('O timbre selecionado não está carregado.');
        if (plugin.format !== 'VST') {
          throw new Error('Gerar .fxp só funciona em plugins VST2.');
        }

        if (payload.mode === 'all' && /fsvr/i.test(plugin.name)) {
          return this.generateFsvrBanks(plugin, payload.bank ?? 'all');
        }

        const safe = (value: string) =>
          value.replace(/[<>:"/\\|?*]/g, '_').replace(/\s+/g, ' ').trim() || 'Preset';
        const root = path.join(
          app.getPath('documents'),
          'Preseter',
          'Presets',
          safe(plugin.name)
        );
        fs.mkdirSync(root, { recursive: true });

        const files: string[] = [];
        const originalProgram = plugin.program ?? 0;
        const writeCurrent = async (name: string) => {
          const filePath = path.join(root, `${safe(name)}.fxp`);
          await this.vstManager.saveVst2FxpFile(payload.layerId, filePath);
          files.push(filePath);
        };

        if (payload.mode === 'all' && (plugin.programCount ?? 1) > 1) {
          const list = await this.vstManager
            .scanPluginPrograms(plugin.id)
            .catch(() => ({ programs: [] as { index: number; name: string }[] }));
          const count = Math.max(plugin.programCount ?? 0, list.programs.length);
          for (let index = 0; index < count; index += 1) {
            await this.vstManager.setPluginProgram(payload.layerId, index);
            await new Promise((resolve) => setTimeout(resolve, 80));
            const name =
              list.programs.find((program) => program.index === index)?.name ??
              `Program ${index + 1}`;
            await writeCurrent(`${String(index + 1).padStart(3, '0')} - ${name}`);
          }
          await this.vstManager.setPluginProgram(payload.layerId, originalProgram);
        } else {
          await writeCurrent(payload.name?.trim() || plugin.name);
        }

        this.vstPresetLibrary.refreshPresetFiles(this.vstManager.getScannedPlugins());
        return { folder: root, files, count: files.length, canceled: false };
      }
    );

    ipcMain.handle('vst-presets-generate-fxp-cancel', () => {
      this.fxpCancelRequested = true;
      return true;
    });

    ipcMain.handle('vst-load', async (_event, pluginPath: string, layerId?: string, minNote?: number, maxNote?: number, pinned?: boolean, extra?: Record<string, unknown>) => {
      const options = { ...(extra ?? {}) };
      // D3: o Drums usa o kit do SGM (requisito da bateria).
      // O caminho é resolvido aqui, que é quem conhece a pasta de sons.
      if (pluginPath === 'preseter.drums' && !options.samplePath) {
        options.samplePath = path.join(this.soundsFolder(), defaultDrumKit(this.soundsFolder()).path);
        options.kitBank = 128;
        options.kitProgram = 0;
      }
      if (pluginPath === 'preseter.sgm' && !options.samplePath) {
        options.samplePath = path.join(this.soundsFolder(), SAMPLE_LIBRARY_FILES.sgm.path);
      }
      // O Preseter Piano toca o Salamander Grand Piano da pasta de sons.
      if (pluginPath === 'preseter.piano' && !options.samplePath) {
        options.samplePath = path.join(this.soundsFolder(), SAMPLE_LIBRARY_FILES.salamander.path);
      }
      if (pluginPath === 'preseter.piano' && !options.pianoLibraries) {
        options.pianoLibraries = this.pianoLibraryPaths();
      }
      // Todo layer novo entra direto no Master do Patch (Output 1 interno).
      const loaded = await this.vstManager.loadPlugin(pluginPath, layerId, minNote, maxNote, pinned === true, options);
      if (loaded.layerId) {
        try {
          await this.vstManager.setLayerOutput(loaded.layerId, 1);
        } catch (error) {
          console.warn('[Preseter] Não foi possível rotear o layer para o Master do Patch:', error);
        }
      }
      return loaded;
    });

    ipcMain.handle('sampler-pick-file', async (event) => {
      const result = await this.showOpenDialogFor(event, {
        title: this.t('Carregar sample (SF2 ou SFZ)'),
        // Abre na pasta onde a Loja instala as bibliotecas: os samples novos
        // aparecem direto, sem o usuário procurar o caminho.
        defaultPath: this.soundsFolder(),
        properties: ['openFile'],
        filters: [
          { name: 'Sampler', extensions: ['sf2', 'sfz'] },
          { name: 'Todos os arquivos', extensions: ['*'] },
        ],
      });
      if (result.canceled || result.filePaths.length === 0) return null;
      return result.filePaths[0];
    });

    ipcMain.handle('sampler-info', (_event, layerId: string) => {
      return this.vstManager.getSamplerInfo(layerId);
    });

    ipcMain.handle('sampler-reload', (_event, layerId: string, samplePath: string, options?: Record<string, unknown>) => {
      return this.vstManager.reloadSampler(layerId, samplePath, options ?? {});
    });

    ipcMain.handle('vst-set-program', async (_event, layerId: string, index: number) => {
      await this.vstManager.setPluginProgram(layerId, index);
      // A interface recebe o programa pelo evento plugin-program. Devolver o
      // objeto carregado aqui reenviaria os 1318 nomes do Zyn a cada troca.
      return null;
    });

    ipcMain.handle('dexed-import-cartridge', async (event, layerId: string) => {
      const picked = await this.showOpenDialogFor(event, {
        title: this.t('Importar cartucho do Dexed'),
        filters: [{ name: 'Cartucho DX7 (.syx)', extensions: ['syx'] }],
        properties: ['openFile'],
      });
      const source = picked.filePaths[0];
      if (picked.canceled || !source) return { ok: false as const };
      if (path.extname(source).toLowerCase() !== '.syx') {
        return { ok: false as const, error: 'Escolha um arquivo .syx.' };
      }
      try {
        const cartDir = path.join(app.getPath('userData'), 'Dexed', 'Cartridges');
        fs.mkdirSync(cartDir, { recursive: true });
        const destination = path.join(cartDir, path.basename(source));
        if (path.resolve(source) !== path.resolve(destination)) {
          fs.copyFileSync(source, destination);
        }
        const plugin = await this.vstManager.reloadDexedBank(layerId);
        if (!plugin) return { ok: false as const, error: 'O Preseter Dexed não está carregado neste layer.' };
        return { ok: true as const, plugin };
      } catch (error) {
        return {
          ok: false as const,
          error: error instanceof Error ? error.message : 'Falha ao importar o cartucho.',
        };
      }
    });

    // Preseter Piano: estado dos modelos (e caminhos de novo, caso a Loja tenha
    // baixado uma biblioteca depois que o piano carregou).
    ipcMain.handle('piano-library', async (_event, layerId: string) => {
      try {
        const plugin = await this.vstManager.configurePiano(layerId, { libraries: this.pianoLibraryPaths() });
        return plugin ? { ok: true as const, plugin } : { ok: false as const, error: 'O Preseter Piano não está carregado neste layer.' };
      } catch (error) {
        return { ok: false as const, error: error instanceof Error ? error.message : 'Falha ao consultar o piano.' };
      }
    });


    ipcMain.handle('zyn-import-preset', async (event, layerId: string) => {
      const picked = await this.showOpenDialogFor(event, {
        title: this.t('Importar preset do Zyn'),
        filters: [{ name: 'Preset ZynAddSubFX (.xiz)', extensions: ['xiz'] }],
        properties: ['openFile'],
      });
      const source = picked.filePaths[0];
      if (picked.canceled || !source) return { ok: false as const };
      if (path.extname(source).toLowerCase() !== '.xiz') {
        return { ok: false as const, error: 'Escolha um arquivo .xiz.' };
      }
      try {
        const presetDir = path.join(app.getPath('userData'), 'Zyn', 'Presets');
        fs.mkdirSync(presetDir, { recursive: true });
        const destination = path.join(presetDir, path.basename(source));
        if (path.resolve(source) !== path.resolve(destination)) {
          fs.copyFileSync(source, destination);
        }
        const plugin = await this.vstManager.reloadZynBank(layerId);
        if (!plugin) return { ok: false as const, error: 'O Preseter Zyn não está carregado neste layer.' };
        return { ok: true as const, plugin };
      } catch (error) {
        return {
          ok: false as const,
          error: error instanceof Error ? error.message : 'Falha ao importar o preset.',
        };
      }
    });

    ipcMain.handle('vst-voices', async (_event, layerId: string) => {
      return this.vstManager.getActiveVoices(layerId);
    });

    ipcMain.handle('vst-unload', async (_event, pluginId: string) => {
      const plugin = this.vstManager
        .getLoadedPlugins()
        .find((item) => item.layerId === pluginId || item.id === pluginId);
      const isLv2 = plugin?.format === 'LV2';
      let restartAudio = false;
      if (isLv2) {
        try {
          const devices = await this.vstManager.getAudioDevices();
          restartAudio = devices.running;
          if (restartAudio) await this.stopAudioLogged('lv2-unload');
        } catch (error) {
          console.warn('[Preseter] Não foi possível parar o áudio antes de descarregar o LV2:', error);
          restartAudio = false;
        }
      }
      try {
        return await this.vstManager.unloadPlugin(pluginId);
      } finally {
        if (restartAudio) {
          try {
            await this.startAudioLogged(this.readAudioSettings(), 'lv2-unload');
          } catch (error) {
            console.warn('[Preseter] Não foi possível reiniciar o áudio após descarregar o LV2:', error);
          }
        }
      }
    });

    ipcMain.handle('vst-set-param', (_event, pluginId: string, paramId: string, value: number, slot?: number) => {
      return this.vstManager.setParameter(pluginId, paramId, value, slot);
    });
    ipcMain.handle('vst-params', (_event, ownerId: string, slot?: number) => {
      return this.vstManager.getParameters(ownerId, slot);
    });

    ipcMain.handle('collection-status', () => this.collectionInstaller.status(this.collectionItems()));

    ipcMain.handle('collection-readiness', async () => {
      const { plugins, soundsFolder } = await this.libraryEnvironment();
      const readiness = analyzeCollectionConcert(plugins, { soundsFolder });
      const { missing, downloadable } = describeMissing(readiness.missing);
      return { ...readiness, missing, missingIds: this.collectionIdsFor(downloadable) };
    });

    ipcMain.handle('collection-download', async (_event, ids: string[], force?: boolean) => {
      const items = this.collectionItems();
      const selected = Array.isArray(ids) ? ids.filter((id): id is string => typeof id === 'string') : [];
      const result = await this.collectionInstaller.install(items, selected, force === true);
      const byId = new Map(result.statuses.map((item) => [item.id, item]));
      const statuses = this.collectionInstaller
        .status(items)
        .map((item) => byId.get(item.id) ?? item);
      return {
        ok: result.summary.failed === 0 && result.summary.cancelled === 0,
        statuses,
        summary: result.summary,
      };
    });

    ipcMain.handle('collection-cancel', () => {
      this.collectionInstaller.cancel();
      return true;
    });

    ipcMain.handle('collection-open-folder', async (_event, kind?: 'sounds' | 'plugins') => {
      const folder = kind === 'plugins'
        ? getPlatformPaths().userVst3
        : this.soundsFolder();
      fs.mkdirSync(folder, { recursive: true });
      const error = await shell.openPath(folder);
      return error === '';
    });

    ipcMain.handle('collection-open-installer', async (_event, filePath: string) => {
      if (typeof filePath !== 'string' || !fs.existsSync(filePath)) return false;
      const error = await shell.openPath(filePath);
      return error === '';
    });


    // === Loja ===

    ipcMain.handle('store-list', () => this.storeService.snapshot());

    ipcMain.handle('store-sources-get', () => this.storeService.getSources());

    ipcMain.handle('store-sources-set', (_event, text: string) =>
      this.storeService.saveSources(String(text ?? ''))
    );

    ipcMain.handle(
      'store-address-set',
      (
        _event,
        input: { itemId: string; os?: string; page?: string; url?: string }
      ) => this.storeService.setAddress(input)
    );

    ipcMain.handle('store-addresses-reset', () => this.storeService.resetAddresses());

    ipcMain.handle('store-sources-open', async () => {
      const result = await shell.openPath(this.storeService.getConfigPath());
      return result === '';
    });

    ipcMain.handle('store-download', async (_event, ids: string[], force?: boolean) => {
      const selected = Array.isArray(ids)
        ? ids.filter((id): id is string => typeof id === 'string')
        : [];
      return this.storeService.download(selected, force === true);
    });

    ipcMain.handle('store-cancel', () => {
      this.storeService.cancel();
      return true;
    });

    ipcMain.handle('store-check-updates', (_event, force?: boolean) =>
      this.storeService.checkUpdates(force !== false)
    );

    ipcMain.handle('store-refresh-images', (_event, force?: boolean) =>
      this.storeService.refreshImages(force === true)
    );

    ipcMain.handle('store-open-folder', async (_event, kind?: 'sounds' | 'plugins' | 'downloads') => {
      const folder = kind === 'plugins'
        ? getPlatformPaths().userVst3
        : kind === 'downloads'
          ? getPlatformPaths().downloads
          : this.soundsFolder();
      fs.mkdirSync(folder, { recursive: true });
      const error = await shell.openPath(folder);
      return error === '';
    });

    ipcMain.handle('store-open-installer', async (_event, filePath: string) => {
      if (typeof filePath !== 'string' || !fs.existsSync(filePath)) return false;
      const error = await shell.openPath(filePath);
      return error === '';
    });

    ipcMain.handle('store-open-url', async (_event, url: string) => {
      if (typeof url !== 'string') return false;
      try {
        const parsed = new URL(url);
        if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
      } catch {
        return false;
      }
      await shell.openExternal(url);
      return true;
    });


    ipcMain.handle('vst-get-state', (_event, pluginId: string) => {
      return this.vstManager.getPluginState(pluginId);
    });

    ipcMain.handle('vst-set-state', (_event, pluginId: string, state: any) => {
      return this.vstManager.setPluginState(pluginId, state);
    });

    ipcMain.handle('vst-open-editor', async (_event, pluginId: string) => {
      try {
        return await this.vstManager.openPluginEditor(pluginId);
      } catch {
        // Plugins sem interface gráfica não têm editor; o renderer mostra o aviso.
        return false;
      }
    });

    ipcMain.handle('vst-close-editor', (_event, pluginId: string) => {
      return this.vstManager.closePluginEditor(pluginId);
    });

    ipcMain.handle('vst-list', () => {
      return this.visiblePlugins(this.vstManager.getScannedPlugins());
    });

    ipcMain.handle('vst-loaded', () => {
      return this.vstManager.getLoadedPlugins();
    });

    ipcMain.handle('engine-midi', (_event, bytes: number[]) => {
      return this.vstManager.sendMidi(bytes);
    });

    ipcMain.handle('engine-panic', () => {
      return this.vstManager.panic();
    });

    ipcMain.handle('drums-set', (_event, layerId: string, options: {
      enabled?: boolean;
      pattern?: EngineDrumPattern;
      gainDb?: number;
      soloPad?: number;
    }) => this.vstManager.setDrums(layerId, options ?? {}));

    ipcMain.handle('drums-info', (_event, layerId: string) => {
      return this.vstManager.getDrumsInfo(layerId);
    });

    ipcMain.handle('drums-position', (_event, layerId: string) => {
      return this.vstManager.getDrumsPosition(layerId);
    });

    ipcMain.handle('drums-pick-file', async (event) => {
      const result = await this.showOpenDialogFor(event, {
        title: this.t('Escolher sample (WAV, FLAC…) ou kit SF2/SFZ'),
        defaultPath: this.soundsFolder(),
        properties: ['openFile'],
        filters: [
          { name: 'Sample ou kit (WAV, FLAC, AIFF, OGG, SF2, SFZ)', extensions: ['wav', 'flac', 'aif', 'aiff', 'ogg', 'mp3', 'sf2', 'sfz'] },
          { name: 'Todos os arquivos', extensions: ['*'] },
        ],
      });
      if (result.canceled || result.filePaths.length === 0) return null;
      return result.filePaths[0];
    });

    ipcMain.handle('drums-load-kit', (_event, layerId: string, path: string, bank: number, program: number) => {
      return this.vstManager.loadDrumKit(layerId, path, bank, program);
    });

    ipcMain.handle('drums-set-pad-source', (
      _event,
      layerId: string,
      pad: number,
      source: DrumPadSource | null
    ) => {
      return this.vstManager.setDrumPadSource(layerId, pad, source);
    });

    ipcMain.handle('vst-set-layer-range', (_event, layerId: string, minNote: number, maxNote: number) => {
      return this.vstManager.setLayerRange(layerId, minNote, maxNote);
    });

    ipcMain.handle('vst-set-layer-velocity', (_event, layerId: string, minVelocity: number, maxVelocity: number) => {
      return this.vstManager.setLayerVelocityRange(layerId, minVelocity, maxVelocity);
    });
    ipcMain.handle('vst-set-arp', (_event, layerId: string, settings: ArpSettings) => {
      return this.vstManager.setArp(layerId, settings);
    });

    ipcMain.handle('audio-input-set', (_event, settings: unknown) => {
      return this.vstManager.setAudioInput(settings as Partial<AudioInputSettings> & { resetFeedback?: boolean });
    });

    ipcMain.handle('audio-input-state', () => {
      return this.vstManager.getAudioInputState();
    });

    ipcMain.handle('midi-thru-set', (_event, blocked: MidiThruBlock[]) => {
      return this.vstManager.setMidiThru(Array.isArray(blocked) ? blocked : []);
    });

    ipcMain.handle('host-clock-set', (_event, bpm: number, numerator: number, denominator: number, playing: boolean) => {
      return this.vstManager.setHostClock(bpm, numerator, denominator, playing);
    });

    ipcMain.handle('metronome-set', (_event, enabled: boolean, volumeDb: number, accentFirstBeat: boolean) => {
      return this.vstManager.setMetronome(enabled, volumeDb, accentFirstBeat);
    });

    ipcMain.handle('record-start', async (): Promise<RecordingResult> => {
      if (this.pendingRecording) {
        return { ok: false, error: 'Já existe uma gravação em andamento.' };
      }
      const preferences = this.readPreferences();
      const format = preferences.recordingFormat;
      const extension = recordingExtension(format);
      const folder = this.defaultRecordingFolder();
      try {
        fs.mkdirSync(folder, { recursive: true });
      } catch {
        /* a pasta configurada pode ser inválida; o diálogo ainda permite escolher outra */
      }
      const result = await dialog.showSaveDialog(this.window!, {
        title: this.t('Gravar saída do concert'),
        defaultPath: path.join(folder, recordingFileName(format)),
        filters: [recordingFilter(format)],
        properties: ['createDirectory', 'showOverwriteConfirmation'],
      });
      if (result.canceled || !result.filePath) return { ok: false };

      const chosen = result.filePath;
      const finalPath = chosen.toLowerCase().endsWith(`.${extension}`) ? chosen : `${chosen}.${extension}`;
      try {
        fs.mkdirSync(path.dirname(finalPath), { recursive: true });
      } catch {
        return { ok: false, error: 'Não foi possível criar a pasta da gravação.' };
      }

      const tempPath = format === 'wav'
        ? undefined
        : path.join(app.getPath('temp'), `preseter-recording-${Date.now()}.wav`);
      const started = await this.vstManager.startRecording(tempPath ?? finalPath);
      if (!started) return { ok: false, error: 'O motor não iniciou a gravação.' };

      this.pendingRecording = {
        format,
        bitrate: preferences.recordingBitrate,
        finalPath,
        tempPath,
      };
      return { ok: true, path: finalPath };
    });

    ipcMain.handle('record-stop', async (): Promise<RecordingResult> => {
      const pending = this.pendingRecording;
      this.pendingRecording = null;
      if (!pending) {
        return { ok: false, error: 'Nenhuma gravação em andamento.' };
      }

      let stopped = false;
      try {
        stopped = await this.vstManager.stopRecording();
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Falha ao parar a gravação.';
        return { ok: false, error: message, path: pending.tempPath ?? pending.finalPath };
      }
      if (!stopped) {
        return { ok: false, error: 'O motor não finalizou a gravação.' };
      }

      // WAV: o motor já gravou direto no caminho final.
      if (!pending.tempPath) return { ok: true, path: pending.finalPath };

      const conversion = await convertRecording(
        pending.tempPath,
        pending.finalPath,
        pending.format as Exclude<RecordingFormat, 'wav'>,
        pending.bitrate
      );
      if (!conversion.ok) {
        return {
          ok: false,
          error: `${conversion.error ?? 'Falha ao converter a gravação.'} O WAV temporário foi mantido em ${pending.tempPath}.`,
          path: pending.tempPath,
        };
      }
      try {
        fs.rmSync(pending.tempPath, { force: true });
      } catch {
        /* o arquivo temporário pode já ter sido removido */
      }
      return { ok: true, path: pending.finalPath };
    });

    ipcMain.handle('playback-load', async () => {
      const result = await dialog.showOpenDialog(this.window!, {
        title: this.t('Carregar áudio no Playback'),
        properties: ['openFile'],
        filters: [{ name: 'Áudio', extensions: ['wav', 'aif', 'aiff', 'flac', 'mp3'] }],
      });
      if (result.canceled || result.filePaths.length === 0) return null;
      return this.vstManager.loadPlayback(result.filePaths[0]);
    });

    ipcMain.handle('playback-play', () => this.vstManager.playPlayback());
    ipcMain.handle('playback-stop', () => this.vstManager.stopPlayback());
    ipcMain.handle('playback-state', () => this.vstManager.getPlaybackState());

    ipcMain.handle('pan-law-set', (_event, db: number, compensated: boolean) => {
      return this.vstManager.setPanLaw(db, compensated);
    });

    ipcMain.handle('vst-mix-get', () => this.vstManager.getMixState());
    ipcMain.handle('vst-set-layer-mix', (_event, layerId: string, update: LayerMixUpdate) => {
      return this.vstManager.setLayerMix(layerId, update);
    });
    ipcMain.handle('vst-set-master-mix', (_event, update: MasterMixUpdate) => {
      return this.vstManager.setMasterMix(update);
    });

    ipcMain.handle('vst-insert-set', (_event, layerId: string, slot: number, pluginPath: string, bypass?: boolean) => {
      return this.vstManager.setInsert(layerId, slot, pluginPath, bypass === true);
    });
    ipcMain.handle('vst-insert-remove', (_event, layerId: string, slot: number) => {
      return this.vstManager.removeInsert(layerId, slot);
    });
    ipcMain.handle('vst-insert-bypass', (_event, layerId: string, slot: number, bypass: boolean) => {
      return this.vstManager.setInsertBypass(layerId, slot, bypass === true);
    });
    ipcMain.handle('vst-inserts', (_event, layerId: string) => {
      return this.vstManager.getInserts(layerId);
    });
    ipcMain.handle('vst-insert-state-get', (_event, layerId: string, slot: number) => {
      return this.vstManager.getInsertState(layerId, slot);
    });
    ipcMain.handle('vst-insert-state-set', (_event, layerId: string, slot: number, data: string) => {
      return this.vstManager.setInsertState(layerId, slot, data);
    });
    ipcMain.handle('vst-insert-open-editor', async (_event, layerId: string, slot: number) => {
      try {
        return await this.vstManager.openInsertEditor(layerId, slot);
      } catch {
        // Efeitos sem editor gráfico: não deixa o erro virar stack trace no Electron.
        return false;
      }
    });
    ipcMain.handle('vst-insert-close-editor', (_event, layerId: string, slot: number) => {
      return this.vstManager.closeInsertEditor(layerId, slot);
    });

    ipcMain.handle('vst-buses', () => this.vstManager.getBuses());
    ipcMain.handle('vst-set-bus-mix', (_event, bus: string, update: BusMixUpdate) => {
      return this.vstManager.setBusMix(bus, update);
    });
    ipcMain.handle('vst-set-send', (_event, layerId: string, aux: number, levelDb: number) => {
      return this.vstManager.setSend(layerId, aux, levelDb);
    });
    ipcMain.handle('vst-set-patch-send', (_event, aux: number, levelDb: number) => {
      return this.vstManager.setPatchSend(aux, levelDb);
    });
    ipcMain.handle('vst-set-layer-patch-send', (_event, layerId: string, levelDb: number) => {
      return this.vstManager.setLayerPatchSend(layerId, levelDb);
    });
    ipcMain.handle('vst-set-layer-output', (_event, layerId: string, output: number) => {
      return this.vstManager.setLayerOutput(layerId, output);
    });

    ipcMain.handle('audio-settings-get', async (_event, rescan?: boolean) => ({
      devices: await this.vstManager.getAudioDevices(rescan === true),
      settings: this.readAudioSettings(),
    }));

    ipcMain.handle('audio-control-panel', () =>
      this.enqueueAudioOperation(async () => {
        this.audioLog('control-panel-open');
        const devices = await this.vstManager.showAudioControlPanel();
        this.audioLog('control-panel-closed', { current: devices.current });
        return { devices, settings: this.readAudioSettings() };
      })
    );

    ipcMain.handle('audio-start', async (_event, options: AudioStartOptions) => {
      const request = { ...options, useDefaultChannels: options.useDefaultChannels ?? false };
      const devices = await this.startAudioLogged(request, 'settings', true);
      this.writeAudioSettings(resolveAudioSettings(request, devices).settings);
      return { devices, settings: this.readAudioSettings() };
    });

    ipcMain.handle('audio-stop', async () => {
      await this.stopAudioLogged('settings');
      const saved = this.readAudioSettings();
      this.writeAudioSettings({ ...saved, enabled: false });
      return { devices: await this.vstManager.getAudioDevices(), settings: this.readAudioSettings() };
    });

    ipcMain.handle('audio-restart', () => this.restartAudioLogged());
    ipcMain.handle('audio-open-log', () => this.openAudioLog());
    ipcMain.handle('engine-diagnostics', () => this.vstManager.diagnostics());
    ipcMain.handle('diagnostics-export', () => this.exportDiagnostics());

    // Relógio do servidor JACK/PipeWire (taxa e buffer são do servidor, não do app).
    ipcMain.handle('system-audio-get', () => readPipewireClock());
    // Perfil de energia da CPU (performance evita picos de latência ao vivo).
    ipcMain.handle('power-profile-get', () => readPowerProfile());
    // No palco o sistema não pode suspender nem apagar a tela no meio da música.
    ipcMain.handle('perform-active', (_event, active: boolean) => this.setPerformActive(active === true));
    ipcMain.handle('power-profile-set', (_event, profile: string) => setPowerProfile(String(profile)));
    ipcMain.handle('system-audio-set', async (_event, patch: { quantum?: number; rate?: number }) => {
      const clock = await applyPipewireClock(patch ?? {});
      if (!clock.error) {
        // Com JACK os valores efetivos são os do servidor: grava o que está
        // valendo para a próxima abertura já mostrar taxa/buffer corretos.
        const saved = this.readAudioSettings();
        if (/jack/i.test(saved.type ?? '')) {
          this.writeAudioSettings({
            ...saved,
            sampleRate: clock.rate ?? saved.sampleRate,
            bufferSize: clock.quantum ?? saved.bufferSize,
          });
        }
      }
      return clock;
    });

    // === Preferências gerais ===
    ipcMain.handle('preferences-get', () => this.readPreferences());

    ipcMain.handle('preferences-set', (_event, update: Partial<AppPreferences>) => {
      const previous = this.readPreferences();
      const preferences = { ...previous, ...update };
      preferences.samplerInterpolation = preferences.samplerInterpolation === 'hermite' ? 'hermite' : 'linear';
      preferences.language = normalizeLanguage(preferences.language);
      this.writePreferences(preferences);
      if (preferences.language !== previous.language) this.buildMenu();
      if (update && 'samplerInterpolation' in update) {
        void this.vstManager
          .setSamplerInterpolation(preferences.samplerInterpolation === 'hermite')
          .catch((error) => console.warn('[Preseter] Interpolação do sampler não aplicada:', error));
      }
      if (update && 'midiInputFilters' in update) {
        void this.applyMidiFilters();
      }
      return preferences;
    });

    ipcMain.handle('performance-mode-get', () => {
      this.performanceMode.refresh();
      return this.performanceMode.getStatus();
    });

    ipcMain.handle('performance-mode-set', (_event, enabled: unknown) => {
      const value = enabled === true;
      const status = this.performanceMode.setEnabled(value);
      const preferences = { ...this.readPreferences(), performanceMode: status.enabled };
      this.writePreferences(preferences);
      return status;
    });

    ipcMain.handle('window-set-fullscreen', (_event, value: unknown) => {
      const fullscreen = value === true;
      const window = this.window;
      if (!window || window.isDestroyed()) return false;
      // No Linux, setFullScreen(false) com a janela fora da tela cheia esconde
      // a barra de menu (o Electron restaura um estado "antes do fullscreen"
      // que nunca foi gravado). Toda troca de modo pede false, então só mexe
      // quando o estado muda de verdade.
      if (window.isFullScreen() !== fullscreen) window.setFullScreen(fullscreen);
      if (!fullscreen) this.ensureMenuBarVisible();
      return window.isFullScreen();
    });

    // === Preset Handlers (patches do concert aberto) ===

    ipcMain.handle('preset-save', (_event, preset: Preset) => {
      this.concertManager.upsertPatch(preset);
      if (preset.id === this.lastLoadedPresetId) {
        void this.applyCurrentTranspose(preset);
        void this.applyCurrentAudioInput(preset);
      }
      return true;
    });

    ipcMain.handle('preset-load', (_event, presetId: string) => {
      return this.loadPreset(presetId);
    });

    ipcMain.handle('preset-list', () => {
      return this.concertManager.getPresets();
    });

    ipcMain.handle('preset-delete', (_event, presetId: string) => {
      return this.concertManager.deletePatch(presetId);
    });

    ipcMain.handle('patch-export', (_event, presetId: string) => this.exportPatch(presetId));
    ipcMain.handle('patch-import', () => this.importPatch());
    // Assistente de novo patch: modelos prontos e patches de outro arquivo.
    ipcMain.handle('patch-models', () => listPatchModels());
    ipcMain.handle('patch-from-model', (_event, category: string, name: string, setId?: string) =>
      this.addModelPatch(String(category), String(name), typeof setId === 'string' ? setId : undefined));
    ipcMain.handle('patch-file-pick', () => this.pickPatchFile());
    ipcMain.handle('patch-file-import', (_event, filePath: string, ids: string[], setId?: string) =>
      this.importPatchesFromFile(String(filePath), Array.isArray(ids) ? ids.map(String) : [],
        typeof setId === 'string' ? setId : undefined));
    ipcMain.handle('set-export', (_event, setId: string) => this.exportSet(setId));
    ipcMain.handle('set-import', () => this.importSet());

    ipcMain.handle('preset-by-program', (_event, programNumber: number) => {
      return this.concertManager.findByProgramNumber(programNumber);
    });

    // === Concert Handlers (Arquivo > Novo/Abrir/Salvar...) ===

    ipcMain.handle('concert-init', (_event, legacy: LegacyConcertPayload) => this.initConcert(legacy));

    ipcMain.handle('concert-get', () => this.concertManager.getState());

    ipcMain.handle('concert-new', async (_event, templateId?: string) => {
      // Um template só abre com o que ele exige já no computador: evita
      // concert com patches mudos (a UI já bloqueia, isto protege menu/atalho).
      const readiness = this.templateReadiness(templateId ?? 'vazio');
      if (readiness.missing.length > 0) {
        const names = readiness.missing.map((item) => item.name).join(', ');
        throw new Error(
          `Falta instalar para abrir este template: ${names}. Use a Loja para baixar antes de criar o concert.`
        );
      }

      let plugins = this.vstManager.getScannedPlugins();
      if (templateId === 'fullset' && plugins.length === 0) {
        try {
          plugins = await this.scanWithPreferences();
        } catch (error) {
          console.warn('[Preseter] Não foi possível escanear os plugins do Full Set:', error);
        }
      }
      // Os efeitos Preseter da pedaleira acompanham o app; garante que estão no scan.
      const templatePlugins = templateId === 'guitarra'
        ? (await this.libraryEnvironment()).plugins
        : plugins;
      try {
        await this.patchLoadQueue;
        await this.vstManager.unloadAll();
      } catch (error) {
        console.warn('[Preseter] Não foi possível descarregar o concert anterior:', error);
      }
      this.lastLoadedPresetId = null;
      const state = this.concertManager.newConcert(templateId, {
        plugins: templatePlugins,
        soundsFolder: this.soundsFolder(),
      });
      await this.beginConcertPrepare();
      return this.concertManager.getState();
    });

    ipcMain.handle('concert-prepare-cancel', () => {
      this.concertPrepareCancelled = true;
      return { cancelled: true };
    });

    ipcMain.handle('concert-templates', () => listTemplates());
    ipcMain.handle('template-readiness', (_event, templateId: string) => this.templateReadiness(templateId));

    ipcMain.handle('concert-open', () => this.openConcertDialog());
    ipcMain.handle('concert-confirm-discard', () => this.confirmDiscard('switch'));

    ipcMain.handle('concert-open-recent', (_event, filePath: string) => this.openConcertPath(filePath));

    ipcMain.handle('concert-save', (_event, asNew?: boolean) => this.saveConcert(asNew === true));

    ipcMain.handle('concert-sync', (_event, payload: ConcertSyncPayload) => {
      this.concertManager.applyEditors(payload);
      void this.applyCurrentTranspose();
      return { dirty: this.concertManager.isDirty() };
    });

    /**
     * Realinha os channel strips do concert/set no motor com o concert atual.
     * Usado depois de desfazer/refazer, que só mexem no estado do renderer.
     */
    ipcMain.handle('concert-strips-realign', async () => {
      if (!this.lastLoadedPresetId) return false;
      const preset = this.concertManager.getPreset(this.lastLoadedPresetId) ?? null;
      await this.syncInheritedStrips(preset);
      return true;
    });

    ipcMain.handle('concert-recent', () => this.concertManager.getRecent());

    // === Layout Handlers ===

    ipcMain.handle('layout-change', (_event, layout: any) => {
      this.layoutManager.setLayout(layout);
      this.sendToRenderer('layout-change', layout);
      return true;
    });

    // === App Status Handlers ===

    ipcMain.handle('app-status-change', (_event, status: Partial<AppStatus>) => {
      this.appStatus = { ...this.appStatus, ...status };
      this.updateAppStatus();
      return this.appStatus;
    });

    ipcMain.handle('app-status-get', () => {
      return this.appStatus;
    });

    // === UI Element Handlers ===

    ipcMain.handle('ui-element-add', (_event, element: any) => {
      this.layoutManager.addElement(element);
      const layout = this.layoutManager.getLayout();
      this.sendToRenderer('layout-change', layout);
      return layout;
    });

    ipcMain.handle('ui-element-update', (_event, element: any) => {
      this.layoutManager.updateElement(element);
      const layout = this.layoutManager.getLayout();
      this.sendToRenderer('layout-change', layout);
      return layout;
    });

    ipcMain.handle('ui-element-remove', (_event, id: string) => {
      this.layoutManager.removeElement(id);
      const layout = this.layoutManager.getLayout();
      this.sendToRenderer('layout-change', layout);
      return layout;
    });

    // === Menu/Dialog Handlers ===

    ipcMain.handle('open-plugin-dialog', async () => {
      if (!this.window) return { canceled: true, filePaths: [] };
      const result = await dialog.showOpenDialog(this.window, {
        title: this.t('Selecione um plugin VST'),
        properties: ['openFile', 'openDirectory'],
        filters: [{ name: 'Plugins VST', extensions: ['vst3', 'dll', 'vst', 'so'] }],
      });
      return result;
    });

    ipcMain.handle('get-app-version', () => {
      return app.getVersion();
    });
  }

  /** Caminhos dos modelos do Preseter Piano na pasta de sons (ver shared/piano-models). */
  private pianoLibraryPaths(): string[] {
    return resolvePianoLibraries(this.soundsFolder(), (file) => fs.existsSync(file), path.join);
  }

  /** Soma dos transposes do patch, do set e do concert (Fase 3.4). */
  private patchTranspose(preset: Preset): number {
    const concert = this.concertManager.getState().settings.midi.transpose ?? 0;
    const set = preset.setId ? this.concertManager.getSet(preset.setId) : undefined;
    return concert + (set?.transpose ?? 0) + (preset.transpose ?? 0);
  }

  /** Envia ao motor o transpose do patch atual (ou do patch indicado). */
  private async applyCurrentTranspose(preset?: Preset | null): Promise<void> {
    const current = preset ?? (this.lastLoadedPresetId
      ? this.concertManager.getPreset(this.lastLoadedPresetId) ?? null
      : null);
    if (!current) return;
    try {
      await this.vstManager.setTranspose(this.patchTranspose(current));
    } catch (error) {
      console.warn('[Preseter] Não foi possível aplicar o transpose:', error);
    }
  }

  /** Envia ao motor o strip de entrada de áudio do patch (Fase 3.5). */
  private async applyCurrentAudioInput(preset?: Preset | null): Promise<void> {
    const current = preset ?? (this.lastLoadedPresetId
      ? this.concertManager.getPreset(this.lastLoadedPresetId) ?? null
      : null);
    const settings = { ...normalizeAudioInput(current?.audioInput), output: 1 };
    try {
      await this.vstManager.setAudioInput(settings);
    } catch (error) {
      console.warn('[Preseter] Não foi possível aplicar a entrada de áudio:', error);
    }
  }

  private safeFileName(name: string): string {
    return name.replace(/[<>:"/\\|?*\u0000-\u001F]/g, '_').trim() || 'patch';
  }

  private nextFreeProgramNumber(): number {
    const used = new Set(this.concertManager.getPresets().map((preset) => preset.programNumber));
    for (let program = 0; program < 128; program += 1) {
      if (!used.has(program)) return program;
    }
    return 0;
  }

  private uniquePatchId(base: string): string {
    const used = new Set(this.concertManager.getPresets().map((preset) => preset.id));
    return used.has(base) ? `${base}_import_${Date.now()}` : base;
  }

  /** Exporta um patch para um arquivo `.patch` (Fase 5.3). */
  private async exportPatch(presetId: string): Promise<boolean> {
    const preset = this.concertManager.getPreset(presetId);
    if (!preset) return false;
    const result = await dialog.showSaveDialog(this.window!, {
      title: this.t('Exportar patch'),
      defaultPath: `${this.safeFileName(preset.name)}.patch`,
      filters: [{ name: 'Preseter Patch', extensions: ['patch'] }],
    });
    if (result.canceled || !result.filePath) return false;
    fs.writeFileSync(result.filePath, `${JSON.stringify({
      format: 'preseter.patch',
      version: 1,
      kind: 'patch',
      patch: preset,
    }, null, 2)}\n`, 'utf8');
    return true;
  }

  private attachDialogsSoon(): void {
    const window = this.window;
    if (!window || window.isDestroyed()) return;
    const handle = window.getNativeWindowHandle();
    const parent = handle.length >= 8 ? Number(handle.readBigUInt64LE()) : handle.length >= 4 ? handle.readUInt32LE() : 0;
    if (!parent) return;
    // O diálogo do GTK aparece alguns instantes depois do blur.
    for (const delay of [150, 500, 1200]) {
      setTimeout(() => {
        if (!this.vstManager.isEngineRunning()) return;
        void this.vstManager.attachDialogs(process.pid, parent).catch(() => 0);
      }, delay);
    }
  }

  /** Liga/desliga o bloqueio de suspensão e de tela apagada (modo Perform). */
  private setPerformActive(active: boolean): boolean {
    if (active && this.sleepBlockerId === null) {
      this.sleepBlockerId = powerSaveBlocker.start('prevent-display-sleep');
    } else if (!active && this.sleepBlockerId !== null) {
      if (powerSaveBlocker.isStarted(this.sleepBlockerId)) powerSaveBlocker.stop(this.sleepBlockerId);
      this.sleepBlockerId = null;
    }
    return this.sleepBlockerId !== null;
  }

  /** Posição do patch novo: fim do set escolhido (ou da lista sem set). */
  private nextSetOrder(setId?: string): number {
    const inSet = this.concertManager.getPresets().filter((preset) => preset.setId === setId);
    return inSet.reduce((max, preset) => Math.max(max, (preset.setOrder ?? 0) + 1), 0);
  }

  /** Assistente: cria um patch a partir de um modelo do Full Set. */
  private async addModelPatch(category: string, name: string, setId?: string): Promise<Preset> {
    const state = this.concertManager.getState();
    const { patch, missing } = buildModelPatch(this.vstManager.getScannedPlugins(), category, name, {
      soundsFolder: this.soundsFolder(),
      tempo: state.tempo,
    });
    if (!patch) {
      throw new Error(missing.length > 0
        ? `Falta instalar para este modelo: ${missing.join(', ')}. Use a Loja para baixar.`
        : `Modelo não encontrado: ${name}.`);
    }
    const created = patchForConcert(patch, {
      id: this.uniquePatchId(`preset_${Date.now()}`),
      programNumber: this.nextFreeProgramNumber(),
      setId,
      setOrder: this.nextSetOrder(setId),
    });
    this.concertManager.upsertPatch(created);
    this.sendToRenderer('preset-list', this.concertManager.getPresets());
    return created;
  }

  /** Assistente: escolhe um concert (.pst) ou .patch e lista os patches dele. */
  private async pickPatchFile(): Promise<{ filePath: string; patches: FilePatchSummary[] } | null> {
    const result = await dialog.showOpenDialog(this.window!, {
      title: this.t('Importar patch de um arquivo'),
      properties: ['openFile'],
      filters: [{ name: 'Concert ou patch do Preseter', extensions: ['pst', 'preseter', 'patch', 'json'] }],
    });
    if (result.canceled || result.filePaths.length === 0) return null;
    const filePath = result.filePaths[0];
    const patches = summarizeFilePatches(fs.readFileSync(filePath, 'utf8'));
    if (patches.length === 0) throw new Error('Este arquivo não tem patches.');
    return { filePath, patches };
  }

  /** Assistente: traz os patches escolhidos de outro arquivo para o concert aberto. */
  private async importPatchesFromFile(filePath: string, ids: string[], setId?: string): Promise<Preset[]> {
    const wanted = new Set(ids);
    const sources = readPatchesFromFile(fs.readFileSync(filePath, 'utf8'))
      .filter((patch) => wanted.has(patch.id));
    const imported: Preset[] = [];
    for (const source of sources) {
      const created = patchForConcert(source, {
        id: this.uniquePatchId(source.id || `preset_import_${Date.now()}`),
        programNumber: this.nextFreeProgramNumber(),
        setId,
        setOrder: this.nextSetOrder(setId),
      });
      this.concertManager.upsertPatch(created);
      imported.push(created);
    }
    if (imported.length > 0) this.sendToRenderer('preset-list', this.concertManager.getPresets());
    return imported;
  }

  /** Importa um patch `.patch` para o concert aberto (Fase 5.3). */
  private async importPatch(): Promise<Preset | null> {
    const result = await dialog.showOpenDialog(this.window!, {
      title: this.t('Importar patch'),
      properties: ['openFile'],
      filters: [{ name: 'Preseter Patch', extensions: ['patch', 'json'] }],
    });
    if (result.canceled || result.filePaths.length === 0) return null;
    const raw: unknown = JSON.parse(fs.readFileSync(result.filePaths[0], 'utf8'));
    const record = raw as { patch?: Preset; kind?: string };
    if (record.kind && record.kind !== 'patch') {
      throw new Error('Este arquivo não contém um patch.');
    }
    const source = record.patch ?? (raw as Preset);
    if (!source || typeof source.name !== 'string' || !Array.isArray(source.layout?.elements)) {
      throw new Error('O arquivo .patch está inválido.');
    }
    const imported: Preset = {
      ...source,
      id: this.uniquePatchId(source.id || `preset_import_${Date.now()}`),
      programNumber: this.nextFreeProgramNumber(),
      setId: undefined,
      setOrder: undefined,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      mappings: source.mappings ?? {},
      layout: { elements: [], background: null, tempo: source.layout.tempo ?? 120 },
    };
    this.concertManager.upsertPatch(imported);
    this.sendToRenderer('preset-list', this.concertManager.getPresets());
    return imported;
  }

  /** Exporta um set e seus patches (Fase 5.3). */
  private async exportSet(setId: string): Promise<boolean> {
    const set = this.concertManager.getSet(setId);
    if (!set) return false;
    const patches = this.concertManager.getPresets().filter((preset) => preset.setId === setId);
    const result = await dialog.showSaveDialog(this.window!, {
      title: this.t('Exportar set'),
      defaultPath: `${this.safeFileName(set.name)}.patch`,
      filters: [{ name: 'Preseter Set', extensions: ['patch'] }],
    });
    if (result.canceled || !result.filePath) return false;
    fs.writeFileSync(result.filePath, `${JSON.stringify({
      format: 'preseter.patch',
      version: 1,
      kind: 'set',
      set,
      patches,
    }, null, 2)}\n`, 'utf8');
    return true;
  }

  /** Importa um set e seus patches para o concert aberto (Fase 5.3). */
  private async importSet(): Promise<{ set: PresetSet; patches: Preset[] } | null> {
    const result = await dialog.showOpenDialog(this.window!, {
      title: this.t('Importar set'),
      properties: ['openFile'],
      filters: [{ name: 'Preseter Set', extensions: ['patch', 'json'] }],
    });
    if (result.canceled || result.filePaths.length === 0) return null;
    const raw: unknown = JSON.parse(fs.readFileSync(result.filePaths[0], 'utf8'));
    const record = raw as { kind?: string; set?: PresetSet; patches?: Preset[] };
    if (record.kind !== 'set' || !record.set || !Array.isArray(record.patches)) {
      throw new Error('Este arquivo não contém um set.');
    }
    const set: PresetSet = {
      ...record.set,
      id: `set_import_${Date.now()}`,
      order: Math.max(-1, ...this.concertManager.getState().sets.map((item) => item.order)) + 1,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    let program = this.nextFreeProgramNumber();
    const patches = record.patches.map((patch, index) => {
      const programNumber = Math.min(127, program);
      program += 1;
      return {
        ...patch,
        id: this.uniquePatchId(`${patch.id}_import_${Date.now()}_${index}`),
        setId: set.id,
        setOrder: index,
        programNumber,
        mappings: patch.mappings ?? {},
        layout: { elements: [], background: null, tempo: patch.layout?.tempo ?? 120 },
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
    });
    this.concertManager.addSet(set);
    for (const patch of patches) this.concertManager.upsertPatch(patch);
    return { set, patches };
  }

  private loadPreset(presetId: string): Promise<boolean> {
    // Duas chamadas para o mesmo patch (ex.: auto-seleção + clique) compartilham
    // a mesma carga em vez de tentarem carregar os mesmos layerIds em paralelo.
    if (this.patchLoadInFlight?.id === presetId) {
      return this.patchLoadInFlight.promise;
    }

    // Troca rápida 1→2→3: só o último pedido da fila roda. A carga que já
    // começou termina (o engine não cancela no meio), mas as intermediárias
    // são puladas — sem layer órfão e sem pagar o custo de cada uma.
    this.patchLoadDebounce.request(presetId);
    const runPatch = () => this.patchLoadDebounce.shouldRun(presetId)
      ? this.loadPresetNow(presetId)
      : Promise.resolve(false);

    const run = this.patchLoadQueue.then(runPatch, runPatch);
    this.patchLoadInFlight = { id: presetId, promise: run };
    this.patchLoadQueue = run.then(() => undefined, () => undefined);
    void run.finally(() => {
      if (this.patchLoadInFlight?.promise === run) this.patchLoadInFlight = null;
    }).catch(() => undefined);
    return run;
  }

  /**
   * Monta os layers e inserts de um patch, sem efetivar a troca. ? o mesmo
   * caminho da troca normal: serve para carregar o patch pedido e tamb?m para
   * aquecer os patches do concert antes de liberar o palco.
   */
  private async stagePatchForLoad(
    preset: Preset,
    options: { reportProgress?: boolean; allowAdopt?: boolean } = {}
  ): Promise<{
    activeLayerIds: Set<string>;
    layerLoadMs: Array<{ name: string; ms: number }>;
    restoredStateKeys: Set<string>;
    restoredLayers: Set<string>;
    drumsFallback: Set<string>;
  }> {
    const assignments = preset.plugins ?? [];
    const activeLayerIds = new Set<string>();


    // Carrega o patch novo em modo encadeado, reaproveitando instâncias iguais, e só
    // depois troca o grafo de uma vez. O patch anterior segue soando até as caudas acabarem.
    const restoredStateKeys = new Set<string>();
    /** Medição (T0): quanto cada `stageLoad` levou nesta troca. */
    const layerLoadMs: Array<{ name: string; ms: number }> = [];
    /** Layers cujo estado do instrumento foi restaurado (não recebem o padrão de fábrica). */
    const restoredLayers = new Set<string>();
    /** Layers de Drums que caíram no sampler (motor antigo sem o nativo). */
    const drumsFallback = new Set<string>();
    for (const [index, assignment] of assignments.entries()) {
      const layerId = assignment.layerId ?? `${preset.id}:layer:${index}`;
      // Timbre MIDI externo: não carrega plugin nem entra no grafo de áudio.
      if (assignment.externalMidi) continue;
      if (options.reportProgress !== false) this.sendToRenderer('preset-load-progress', {
        presetId: preset.id,
        current: index + 1,
        total: assignments.length,
        name: assignment.name,
        phase: 'loading',
      });
      const nativeSampler = isNativeSamplerAssignment(assignment);
      const nativeInstrument = isNativeInstrumentId(assignment.pluginId);
      const nativeDrums = assignment.pluginId === 'preseter.drums';
      const nativeSgm = assignment.pluginId === 'preseter.sgm';
      const nativePiano = assignment.pluginId === 'preseter.piano';
      const drumSettings = assignment.drums;
      const samplePath = assignment.samplePath
        ? (path.isAbsolute(assignment.samplePath)
            ? assignment.samplePath
            : path.join(this.soundsFolder(), assignment.samplePath))
        : '';
      if (nativeSampler && !samplePath) {
        // Sampler criado vazio: a janela permite escolher o arquivo depois.
        continue;
      }
      const drumKitPath = nativeDrums
        ? (samplePath || path.join(this.soundsFolder(), defaultDrumKit(this.soundsFolder()).path))
        : samplePath;

      let plugin: VstPluginInfo;
      const stageStartedAt = Date.now();
      try {
        plugin = await this.vstManager.stageLoad(
          nativeSampler ? 'preseter.sampler' : assignment.path,
          layerId,
          assignment.minNote ?? 0,
          assignment.maxNote ?? 127,
          nativeSampler
            ? {
                loop: true,
                ...pickSamplerOptions(assignment.sampler),
                samplePath,
                programIndex: assignment.programIndex ?? 0,
                bank: assignment.bank ?? 0,
              }
            : nativeInstrument
              ? {
                  programIndex: assignment.programIndex ?? 0,
                  ...(nativeDrums
                    ? {
                        samplePath: drumKitPath,
                        kitBank: 128,
                        kitProgram: drumSettings?.kitProgram ?? 0,
                      }
                    : {}),
                  ...(nativeSgm
                    ? { samplePath: path.join(this.soundsFolder(), SAMPLE_LIBRARY_FILES.sgm.path) }
                    : {}),
                  ...(nativePiano
                    ? {
                        samplePath: path.join(this.soundsFolder(), SAMPLE_LIBRARY_FILES.salamander.path),
                        pianoLibraries: this.pianoLibraryPaths(),
                      }
                    : {}),
                }
              : (options.allowAdopt === false ? { noAdopt: true } : {})
        );
      } catch (error) {
        if (!nativeDrums) throw error;
        // D9: motor antigo sem o instrumento nativo — cai no sampler com o
        // mesmo SF2. O sequenciador não existe nesse caminho, mas o patch soa.
        console.warn('[Preseter] Preseter Drums indisponível; usando o sampler:', error);
        plugin = await this.vstManager.stageLoad(
          'preseter.sampler',
          layerId,
          assignment.minNote ?? 0,
          assignment.maxNote ?? 127,
          {
            samplePath: drumKitPath,
            bank: 128,
            programIndex: drumSettings?.kitProgram ?? 0,
            loop: false,
            release: 0.05,
            velocity: 1,
            polyphony: 32,
          }
        );
        drumsFallback.add(layerId);
      }
      layerLoadMs.push({ name: assignment.name, ms: Date.now() - stageStartedAt });
      activeLayerIds.add(layerId);
      await this.vstManager.setLayerMix(layerId, assignment.mix ?? {});
      // Antes da troca: camadas por velocity não podem soar juntas na primeira nota.
      try {
        await this.vstManager.setLayerVelocityRange(
          layerId,
          assignment.velocityMin ?? 1,
          assignment.velocityMax ?? 127
        );
      } catch (error) {
        console.warn(`[Preseter] Não foi possível aplicar a velocity do layer "${layerId}":`, error);
      }
      const savedStateKeys = [
        `loaded_${layerId}`,
        layerId,
        `loaded_${plugin.id}`,
        plugin.id,
        `loaded_${assignment.pluginId}`,
        assignment.pluginId,
      ];
      const savedStateKey = savedStateKeys.find((key) => preset.vstStates[key] !== undefined);
      if (savedStateKey && !drumsFallback.has(layerId)) {
        // LV2 não guarda estado pelo motor (um estado que sobrou de outro
        // plugin não pode derrubar o patch inteiro).
        if (!this.isLv2Layer(layerId)) {
          try {
            await this.vstManager.setPluginState(layerId, preset.vstStates[savedStateKey]);
            restoredLayers.add(layerId);
          } catch (error) {
            console.warn(`[Preseter] Estado do layer "${layerId}" não aplicado:`, error);
          }
        }
        restoredStateKeys.add(savedStateKey);
      } else if (!drumsFallback.has(layerId)) {
        // Sonoplastia inicial de layers antigos (juicysfplugin). O sampler
        // nativo já recebe o arquivo em `stageLoad`, então não repete aqui.
        const legacySample = !nativeSampler;
        const autoLoadSample =
          legacySample && assignment.samplePath && assignment.samplerKind !== 'sforzando';
        if (autoLoadSample) {
          try {
            const samplePath = path.isAbsolute(assignment.samplePath!)
              ? assignment.samplePath!
              : path.join(this.soundsFolder(), assignment.samplePath!);
            await this.vstManager.loadSoundFont(layerId, samplePath, assignment.programIndex);
          } catch (error) {
            console.warn(`[Preseter] Não foi possível carregar o SoundFont do layer "${layerId}":`, error);
          }
        }
        if (!autoLoadSample && legacySample && assignment.programIndex !== undefined
            && assignment.samplerKind !== 'sforzando') {
          try {
            await this.vstManager.setPluginProgram(layerId, assignment.programIndex);
          } catch (error) {
            console.warn(`[Preseter] Não foi possível aplicar o programa do layer "${layerId}":`, error);
          }
        }
      }
    }

    // Inserts (efeitos) por channel strip do patch novo: entram em modo staged,
    // antes do commit. Sem reconstruir o grafo a cada slot; o commit faz uma
    // única reconstrução e o patch já fica completo.
    const stageStarted = Date.now();
    for (const [index, assignment] of assignments.entries()) {
      const layerId = assignment.layerId ?? `${preset.id}:layer:${index}`;
      if (assignment.externalMidi || !activeLayerIds.has(layerId)) continue;
      const inserts = [...(assignment.inserts ?? [])].sort((a, b) => a.slot - b.slot);
      for (const insert of inserts) {
        try {
          await this.vstManager.stageInsert(
            layerId,
            insert.slot,
            this.insertRef(insert),
            insert.bypass ?? false
          );
        } catch (error) {
          console.warn(`[Preseter] Não foi possível carregar o efeito "${insert.name}":`, error);
          continue;
        }
        const savedInsertState = preset.vstStates[`insert_${layerId}_${insert.slot}`];
        if (typeof savedInsertState?.data === 'string') {
          await this.vstManager.setInsertState(layerId, insert.slot, savedInsertState.data);
        } else {
          // Sem estado salvo: aplica o preset do catálogo (se o insert tiver um).
          await this.applyInsertPreset(layerId, insert, insert.presetId);
        }
      }
    }

    return { activeLayerIds, layerLoadMs, restoredStateKeys, restoredLayers, drumsFallback };
  }

  private async loadPresetNow(presetId: string): Promise<boolean> {
    const preset = this.concertManager.getPreset(presetId);
    if (!preset) return false;

    // Abrir um concert prepara todos os instrumentos. Se um patch for pedido
    // durante essa preparação (atalho, clique, restauração), espera terminar:
    // o palco só toca com os instrumentos prontos.
    if (this.concertPreparePromise) {
      try {
        await this.concertPreparePromise;
      } catch {
        /* a preparação já registra os próprios erros */
      }
    }

    // T0: zera os contadores do engine para medir esta troca.
    const swapStartedAt = Date.now();
    try {
      await this.vstManager.swapStats(true);
    } catch {
      /* diagnóstico não pode impedir a troca */
    }

    // Outro patch escolhido: as quedas do patch anterior não contam mais.
    if (this.lastLoadedPresetId !== preset.id) this.crashLoopGuard.reset();
    this.lastLoadedPresetId = preset.id;
    this.concertManager.setLastPatchId(preset.id);

    const assignments = preset.plugins ?? [];

    const stageStarted = Date.now();

    const silencePrevious = this.readPreferences().silencePreviousPatch;

    // Patch aquecido na abertura do concert: os layers j? est?o montados em
    // `staged`, ent?o a troca s? promove ? n?o carrega nada de novo.
    const warmEntry = this.warmPatches.get(preset.id);
    const warm = warmEntry !== undefined && warmEntry.signature === this.patchSignature(preset)
      ? warmEntry
      : undefined;
    if (warmEntry !== undefined && warm === undefined)
      await this.dropWarmPatch(preset.id);
    let activeLayerIds: Set<string>;
    let layerLoadMs: Array<{ name: string; ms: number }>;
    let restoredStateKeys: Set<string>;
    let restoredLayers: Set<string>;
    let drumsFallback: Set<string>;

    if (warm !== undefined) {
      activeLayerIds = new Set(warm.layerIds);
      layerLoadMs = warm.layerLoadMs;
      restoredStateKeys = warm.restoredStateKeys;
      restoredLayers = warm.restoredLayers;
      drumsFallback = warm.drumsFallback;
    } else {
      const staged = await this.stagePatchForLoad(preset);
      activeLayerIds = staged.activeLayerIds;
      layerLoadMs = staged.layerLoadMs;
      restoredStateKeys = staged.restoredStateKeys;
      restoredLayers = staged.restoredLayers;
      drumsFallback = staged.drumsFallback;
    }
    const commitStartedAt = Date.now();
    await this.vstManager.commitPatchSwap(silencePrevious, [...activeLayerIds], true);

    // Patch que veio do aquecimento continua montado: quando as caudas acabam
    // ele vira `staged` (mudo) em vez de ser descarregado.
    if (warm !== undefined) {
      for (const layerId of activeLayerIds) {
        void this.vstManager.keepLayerMounted(layerId, true).catch(() => undefined);
      }
    } else if (this.warmWholeConcert) {
      for (const layerId of activeLayerIds) {
        void this.vstManager.keepLayerMounted(layerId, true).catch(() => undefined);
      }
      this.warmPatches.set(preset.id, {
        layerIds: [...activeLayerIds],
        signature: this.patchSignature(preset),
        layerLoadMs,
        restoredStateKeys,
        restoredLayers,
        drumsFallback,
      });
    }
    const commitMs = Date.now() - commitStartedAt;

    // T0: onde o tempo foi gasto depois do commit (o commit em si fica em
    // `commitMs`). Serve para achar o que ainda atrasa a primeira troca.
    const phases: Record<string, number> = { stage: commitStartedAt - stageStarted };
    const mark = (name: string, started: number): void => {
      phases[name] = Date.now() - started;
    };
    let phaseStarted = Date.now();

    // Depois da troca de áudio, o restante é configuração independente. Rodar em
    // paralelo evita segurar a interface em 90% enquanto cada CC é aplicado.
    await Promise.all([
      this.applyCurrentTranspose(preset),
      this.applyCurrentAudioInput(preset),
      this.vstManager.setMasterMix(preset.masterMix ?? { volumeDb: 0, muted: false }),
    ]);
    mark('mix', phaseStarted);
    phaseStarted = Date.now();

    // Sends (Aux) e saída (Output) de cada channel strip (Fase 3.2).
    await Promise.all(
      assignments.map(async (assignment, index) => {
        const layerId = assignment.layerId ?? `${preset.id}:layer:${index}`;
        if (assignment.externalMidi || !activeLayerIds.has(layerId)) return;
        try {
          // Todos os layers vão para o Master do Patch (bus interno do patch).
          await this.vstManager.setLayerOutput(layerId, 1);
          await this.vstManager.setLayerPatchSend(layerId, assignment.patchSendDb ?? 0);
          await this.vstManager.setArp(layerId, { ...DEFAULT_ARP, ...assignment.arp });
          // D5/D9: liga o sequenciador e, quando o patch não tem estado salvo,
          // aplica o padrão de fábrica (senão as edições do usuário vencem).
          if (assignment.pluginId === 'preseter.drums' && !drumsFallback.has(layerId)) {
            const factoryId = assignment.drums?.patternId;
            const factory = factoryId && !restoredLayers.has(layerId)
              ? findFactoryDrumPattern(factoryId)
              : undefined;
            await this.vstManager.setDrums(layerId, {
              enabled: drumsStartOnLoad(assignment.drums),
              ...(factory ? { pattern: toEngineDrumPattern(factory) } : {}),
            });
          }
          // Aux desativado: nenhum layer manda send.
          for (let aux = 1; aux <= MAX_AUX_BUSES; aux += 1) {
            await this.vstManager.setSend(layerId, aux, SEND_OFF_DB);
          }
        } catch (error) {
          console.warn(`[Preseter] Não foi possível aplicar sends/saída do layer "${layerId}":`, error);
        }
      })
    );
    mark('layers', phaseStarted);
    phaseStarted = Date.now();

    // Channel strips do concert/set (Fase 3.3): ficam carregados fora da troca de
    // patch e recebem os overrides deste patch; o estado dos inserts volta abaixo.
    const inheritedStrips = await this.syncInheritedStrips(preset);
    for (const strip of inheritedStrips) {
      for (const insert of strip.inserts) {
        const saved = preset.vstStates[`insert_${strip.id}_${insert.slot}`];
        if (typeof saved?.data !== 'string') continue;
        try {
          await this.vstManager.setInsertState(strip.id, insert.slot, saved.data);
        } catch (error) {
          console.warn(`[Preseter] Não foi possível restaurar o efeito do strip ${strip.id}:`, error);
        }
      }
    }
    mark('strips', phaseStarted);
    phaseStarted = Date.now();

    // Barramentos Aux/Output do concert: alinha o motor com o concert e restaura
    // o estado dos efeitos guardado neste patch (Fase 3.2). Em patches antigos,
    // o Output 1 era o Master do Patch: os inserts dele migram para o bus do
    // patch e o Output 1 fica em unidade para não processar o efeito duas vezes.
    await this.applyConcertBuses(preset.master === undefined ? ['output1'] : []);
    mark('buses', phaseStarted);
    phaseStarted = Date.now();
    for (const { id, bus } of this.concertBusList()) {
      for (const insert of bus.inserts ?? []) {
        const saved = preset.vstStates[`insert_${id}_${insert.slot}`];
        if (typeof saved?.data === 'string') {
          try {
            await this.vstManager.setInsertState(id, insert.slot, saved.data);
          } catch (error) {
            console.warn(`[Preseter] Não foi possível restaurar o efeito do barramento ${id}:`, error);
          }
          continue;
        }
        // Aux: o preset é do patch (`auxPresets`), não do concert; assim o
        // mesmo Reverb/Delay troca de caráter junto com o patch.
        const auxNumber = /^aux([1-4])$/.exec(id)?.[1];
        const auxPreset = auxNumber
          ? preset.auxPresets?.[Number(auxNumber) as 1 | 2 | 3 | 4]
          : undefined;
        await this.applyInsertPreset(id, insert, auxPreset ?? insert.presetId);
      }
    }
    mark('busFx', phaseStarted);
    phaseStarted = Date.now();

    // O bus do patch é o Master do Patch: sobrepõe o barramento do concert com
    // a cadeia e o mix salvos neste patch (Master do Patch como bus).
    await this.applyPatchMaster(preset);
    mark('master', phaseStarted);
    phaseStarted = Date.now();

    // Restaurar também estados de plugins carregados fora da lista de assignments.
    const pluginStates = preset.vstStates;
    for (const [pluginId, state] of Object.entries(pluginStates)) {
      if (restoredStateKeys.has(pluginId)) continue;
      const actualPluginId = pluginId.replace(/^loaded_/, '');
      const loaded = this.vstManager.getLoadedPlugins().find(
        (plugin) => plugin.layerId === actualPluginId || plugin.id === actualPluginId
      );
      if (!loaded || loaded.format === 'LV2') continue;
      try {
        await this.vstManager.setPluginState(loaded.layerId ?? loaded.id, state);
      } catch (error) {
        console.warn(`[Preseter] Estado de "${loaded.name}" não aplicado:`, error);
      }
    }
    mark('states', phaseStarted);
    phaseStarted = Date.now();

    // Atualizar layout do concert (Fase 4.1): o layout é compartilhado pelos patches.
    const concertLayout = this.concertManager.getState().layout;
    this.layoutManager.setLayout(concertLayout);
    this.sendToRenderer('layout-change', concertLayout);

    // Enviar notificação de preset carregado
    this.sendToRenderer('preset-loaded', {
      presetId,
      name: preset.name,
      programNumber: preset.programNumber,
    });
    mark('layout', phaseStarted);

    // T0: uma linha por troca no audio-session.log.
    try {
      const stats = await this.vstManager.swapStats(false);
      const ops = Array.isArray(stats.ops) ? stats.ops : [];
      const worst = ops.reduce<{ name?: string; holdMaxMs?: number; waitMaxMs?: number }>(
        (acc, item) => {
          const entry = item as { name?: string; holdMaxMs?: number; waitMaxMs?: number };
          const total = (entry.holdMaxMs ?? 0) + (entry.waitMaxMs ?? 0);
          const current = (acc.holdMaxMs ?? 0) + (acc.waitMaxMs ?? 0);
          return total > current ? entry : acc;
        },
        {}
      );
      this.audioLog('patch-switch', {
        presetId,
        presetName: preset.name,
        layers: assignments.length,
        inserts: assignments.reduce((sum, item) => sum + (item.inserts?.length ?? 0), 0),
        silencePrevious,
        // Patch aquecido: `stageLoad` é o tempo da carga no aquecimento, não desta troca.
        warm: warm !== undefined,
        stageLoad: layerLoadMs,
        commitMs,
        phases,
        totalMs: Date.now() - swapStartedAt,
        worst,
        stats,
      });
    } catch {
      /* diagnóstico nunca atrapalha a troca */
    }

    return true;
  }

  // === Sends e Aux/Output do concert (Fase 3.2) ===

  /** Barramentos do concert com o id usado no motor (`aux1`..`output4`). */
  private concertBusList(): Array<{ id: string; bus: BusSettings }> {
    const { settings } = this.concertManager.getState();
    const aux = (settings.buses?.aux ?? []).slice(0, MAX_AUX_BUSES);
    const outputs = (settings.buses?.outputs ?? []).slice(0, MAX_OUTPUT_BUSES);
    return [
      ...aux.map((bus, index) => ({ id: `aux${index + 1}`, bus })),
      ...outputs.map((bus, index) => ({ id: `output${index + 1}`, bus })),
    ];
  }

  private clampOutput(output: unknown): number {
    const value = typeof output === 'number' && Number.isFinite(output) ? Math.round(output) : 1;
    return Math.max(1, Math.min(MAX_OUTPUT_BUSES, value));
  }

  /** Master do patch; patches antigos usam o Output 1 do concert como fallback. */
  private patchMaster(preset: Preset): PatchMasterSettings {
    if (preset.master) return preset.master;
    const output1 = this.concertManager.getState().settings.buses?.outputs?.[0];
    return {
      volumeDb: output1?.volumeDb ?? 0,
      pan: output1?.pan ?? 0,
      muted: output1?.muted ?? false,
      inserts: output1?.inserts ?? [],
      sends: Array.from({ length: MAX_AUX_BUSES }, () => SEND_OFF_DB),
    };
  }

  /** Aplica no motor o Master do Patch, sempre no bus próprio do patch. */
  private async applyPatchMaster(preset: Preset): Promise<void> {
    const master = this.patchMaster(preset);
    const inserts = [...(master.inserts ?? [])].sort((a, b) => a.slot - b.slot);
    await this.alignInserts('patch', inserts);
    try {
      await this.vstManager.setBusMix('patch', {
        volumeDb: master.volumeDb,
        pan: master.pan,
        muted: master.muted,
        output: 1,
      });
    } catch (error) {
      console.warn('[Preseter] Não foi possível ajustar o Master do Patch:', error);
    }
    for (let aux = 1; aux <= MAX_AUX_BUSES; aux += 1) {
      try {
        await this.vstManager.setPatchSend(aux, master.sends?.[aux - 1] ?? SEND_OFF_DB);
      } catch (error) {
        console.warn(`[Preseter] Não foi possível ajustar o send do Master do Patch para o Aux ${aux}:`, error);
      }
    }
    for (const insert of inserts) {
      // Patches antigos guardavam o estado do Master como `insert_output1_*`.
      const saved = preset.vstStates[`insert_patch_${insert.slot}`]
        ?? preset.vstStates[`insert_output1_${insert.slot}`];
      if (typeof saved?.data === 'string') {
        try {
          await this.vstManager.setInsertState('patch', insert.slot, saved.data);
        } catch (error) {
          console.warn(`[Preseter] Não foi possível restaurar o efeito do Master do Patch:`, error);
        }
        continue;
      }
      await this.applyInsertPreset('patch', insert, insert.presetId);
    }
  }

  /**
   * Resolve o plugin de um insert: `bundled` (pasta atual do app) → caminho →
   * nome do arquivo nas pastas empacotadas → pluginId/catálogo. Sem isso, um
   * update que muda a pasta do app deixava todos os efeitos sem carregar.
   */
  private resolveInsert (insert: Insert): { ref: string; bundled?: string; ok: boolean } {
    const folders: Record<string, string> = {};
    const calfnxt = bundledPluginFolder(app.getAppPath(), process.resourcesPath, app.isPackaged);
    const guitarix = bundledGuitarixFolder(app.getAppPath(), process.resourcesPath, app.isPackaged);
    if (calfnxt) folders.calfnxt = calfnxt;
    if (guitarix) folders.guitarix = guitarix;
    return resolveInsertPlugin(insert, {
      bundledFolders: folders,
      scanned: this.vstManager.getScannedPlugins(),
    });
  }

  /** Caminho para o motor + referência portátil gravada no patch. */
  private insertRef (insert: Insert): string {
    const resolved = this.resolveInsert(insert);
    if (resolved.bundled && insert.bundled !== resolved.bundled) insert.bundled = resolved.bundled;
    if (resolved.ref && insert.path !== resolved.ref) insert.path = resolved.ref;
    if (!resolved.ok) {
      console.warn('[Preseter] Efeito não encontrado:', insert.name, insert.path ?? '');
      this.audioLog('insert-missing', { name: insert.name, path: insert.path ?? null });
    }
    return resolved.ref;
  }

  /** Normaliza um insert para gravar: caminho atual + `bundled` quando aplicável. */
  private normalizeInsertRef (insert: Insert): Insert {
    const resolved = this.resolveInsert(insert);
    return {
      ...insert,
      path: resolved.ok ? resolved.ref : insert.path,
      ...(resolved.bundled ? { bundled: resolved.bundled } : {}),
    };
  }

  /**
   * Aplica um preset do catálogo num insert (índice → valor 0..1). Só roda
   * quando o patch não tem estado salvo para aquele slot, para não sobrescrever
   * o ajuste do usuário.
   */
  private async applyInsertPreset (
    ownerId: string,
    insert: Insert,
    presetId: string | undefined
  ): Promise<void> {
    const values = effectPresetValues(insert.bundled ?? insert.path, presetId, {
      aux: /^aux[1-4]$/.test(ownerId),
    });
    if (values.length === 0) return;
    for (const { index, value } of values) {
      try {
        await this.vstManager.setParameter(ownerId, String(index), value, insert.slot);
      } catch (error) {
        console.warn(
          `[Preseter] Não foi possível aplicar o preset "${presetId}" em "${insert.name}":`,
          error
        );
        return;
      }
    }
  }

  /**
   * Alinha a cadeia de inserts de um channel strip (layer ou barramento) com o
   * desejado. Idempotente: só recarrega um insert quando o efeito (caminho) muda,
   * para não cortar as caudas dos efeitos a cada troca de patch.
   */
  private async alignInserts(ownerId: string, inserts: Insert[] | undefined): Promise<void> {
    let current: EngineInsertState[] = [];
    try {
      current = await this.vstManager.getInserts(ownerId);
    } catch (error) {
      console.warn(`[Preseter] Não foi possível ler os inserts de "${ownerId}":`, error);
    }

    const wanted = [...(inserts ?? [])].sort((a, b) => a.slot - b.slot);
    // Resolve antes de comparar: o caminho salvo pode ser de outra instalação.
    for (const insert of wanted) this.insertRef(insert);
    for (const slotState of current) {
      const want = wanted.find((item) => item.slot === slotState.slot);
      if (slotState.loaded && (!want || !samePluginPath(want.path, slotState.path))) {
        try {
          await this.vstManager.removeInsert(ownerId, slotState.slot);
        } catch (error) {
          console.warn(`[Preseter] Não foi possível remover o efeito de "${ownerId}":`, error);
        }
      }
    }

    for (const insert of wanted) {
      const loaded = current.find((item) => item.slot === insert.slot);
      const bypass = insert.bypass ?? false;
      if (loaded?.loaded === true && samePluginPath(loaded.path, insert.path)) {
        if (loaded.bypass !== bypass) {
          await this.vstManager.setInsertBypass(ownerId, insert.slot, bypass);
        }
        continue;
      }
      try {
        await this.vstManager.setInsert(ownerId, insert.slot, insert.path, bypass);
      } catch (error) {
        console.warn(`[Preseter] Não foi possível carregar o efeito "${insert.name}" em "${ownerId}":`, error);
      }
    }
  }

  /** Alinha os barramentos Aux/Output do concert com o motor (Fase 3.2). */
  private async applyConcertBuses(legacyMasterOutputs: string[] = []): Promise<void> {
    for (const { id, bus } of this.concertBusList()) {
      const isLegacyMaster = legacyMasterOutputs.includes(id);
      await this.alignInserts(id, isLegacyMaster ? [] : bus.inserts);
      try {
        await this.vstManager.setBusMix(id, isLegacyMaster
          ? { volumeDb: 0, pan: 0, muted: false, output: 1 }
          : {
              volumeDb: bus.volumeDb,
              pan: bus.pan,
              muted: bus.muted,
              output: this.clampOutput(bus.output),
            });
      } catch (error) {
        console.warn(`[Preseter] Não foi possível ajustar o barramento ${id}:`, error);
      }
    }
  }

  // === Channel strips do concert/set (Fase 3.3) ===

  /** Strips visíveis no patch, já resolvidos (patch > set > concert). */
  private resolvedStrips(preset: Preset | null): EffectiveStrip[] {
    const state = this.concertManager.getState();
    const set = preset?.setId ? this.concertManager.getSet(preset.setId) : undefined;
    return resolveStrips({
      concertStrips: state.strips,
      setStrips: set?.strips,
      patchStrips: preset?.plugins,
      patchId: preset?.id ?? '',
      setOverrides: set?.stripOverrides,
      patchOverrides: preset?.stripOverrides,
    });
  }

  /**
   * Carrega e ajusta no motor os strips herdados do concert e do set (Fase 3.3).
   * Eles entram como layers `pinned`: sobrevivem à troca de patch e recebem MIDI
   * em todos os patches. Idempotente e sem estado próprio — o motor é a fonte da
   * verdade (`pinned`) — para não cortar as caudas a cada troca de patch.
   */
  private async syncInheritedStrips(preset: Preset | null): Promise<EffectiveStrip[]> {
    const desired = this.resolvedStrips(preset).filter((strip) => strip.level !== 'patch');
    const desiredIds = new Set(desired.map((strip) => strip.id));

    // Layers `pinned` são os strips do concert/set (de agora ou de um concert anterior).
    const loaded = new Map<string, VstPluginInfo>();
    for (const plugin of this.vstManager.getLoadedPlugins()) {
      if (plugin.layerId && (plugin.pinned === true || desiredIds.has(plugin.layerId))) {
        loaded.set(plugin.layerId, plugin);
      }
    }

    // Strips que não valem mais neste concert/set saem do motor.
    for (const id of [...loaded.keys()]) {
      if (desiredIds.has(id)) continue;
      await this.unloadLayerQuietly(id);
      loaded.delete(id);
    }

    for (const strip of desired) {
      let current = loaded.get(strip.id);
      if (current && !samePluginPath(current.path, strip.path)) {
        await this.unloadLayerQuietly(strip.id);
        current = undefined;
      }
      if (!current) {
        try {
          current = await this.vstManager.loadPlugin(strip.path, strip.id, strip.minNote, strip.maxNote, true);
        } catch (error) {
          console.warn(`[Preseter] Não foi possível carregar o channel strip "${strip.name}":`, error);
          continue;
        }
      }

      try {
        await this.vstManager.setLayerMix(strip.id, {
          volumeDb: strip.volumeDb,
          pan: strip.pan,
          muted: strip.muted,
          solo: strip.solo,
        });
        if (current.minNote !== strip.minNote || current.maxNote !== strip.maxNote) {
          await this.vstManager.setLayerRange(strip.id, strip.minNote, strip.maxNote);
        }
        await this.vstManager.setLayerVelocityRange(strip.id, strip.velocityMin, strip.velocityMax);
        // Strips herdados também entram no Master do Patch.
        await this.vstManager.setLayerOutput(strip.id, 1);
        await this.vstManager.setLayerPatchSend(strip.id, 0);
        await this.vstManager.setArp(strip.id, DEFAULT_ARP);
        for (let aux = 1; aux <= MAX_AUX_BUSES; aux += 1) {
          await this.vstManager.setSend(strip.id, aux, SEND_OFF_DB);
        }
      } catch (error) {
        console.warn(`[Preseter] Não foi possível ajustar o channel strip "${strip.name}":`, error);
      }

      // A cadeia de inserts pode vir sobreposta pelo set/patch.
      await this.alignInserts(strip.id, strip.inserts);
    }

    return desired;
  }

  private isLv2Layer(layerId: string): boolean {
    return this.vstManager.getLoadedPlugins()
      .some((plugin) => (plugin.layerId === layerId || plugin.id === layerId) && plugin.format === 'LV2');
  }

  private async unloadLayerQuietly(layerId: string): Promise<void> {
    try {
      await this.vstManager.unloadPlugin(layerId);
    } catch (error) {
      console.warn(`[Preseter] Não foi possível descarregar o layer "${layerId}":`, error);
    }
  }

  // === Concert (Arquivo) ===

  /**
   * Roteiro P2: se a última sessão caiu com alterações não salvas, pergunta se
   * recupera (a cópia é gravada pelo ConcertManager alguns segundos depois de
   * cada alteração). Recuperado, o concert volta marcado como alterado.
   */
  private offerConcertRecovery(): ConcertState | null {
    const recovery = this.concertManager.getRecovery();
    if (!recovery) return null;
    const when = recovery.savedAt > 0 ? new Date(recovery.savedAt).toLocaleString() : '?';
    const options: Electron.MessageBoxSyncOptions = {
      type: 'warning',
      title: this.t('Recuperar concert'),
      message: this.t('O Preseter fechou sem salvar "{name}". Recuperar as alterações?', { name: recovery.name }),
      detail: [this.t('Cópia de recuperação de {when}.', { when }), recovery.originalPath ?? '']
        .filter(Boolean)
        .join('\n'),
      buttons: [this.t('Recuperar'), this.t('Descartar')],
      defaultId: 0,
      cancelId: 1,
      noLink: true,
    };
    const response = this.window ? dialog.showMessageBoxSync(this.window, options) : dialog.showMessageBoxSync(options);
    if (response !== 0) {
      this.concertManager.dismissRecovery();
      return null;
    }
    try {
      return this.concertManager.restoreRecovery();
    } catch (error) {
      console.warn('[Preseter] Não foi possível recuperar o concert:', error);
      this.concertManager.dismissRecovery();
      return null;
    }
  }

  /**
   * Prepara o concert inicial: migra os dados do modelo antigo na primeira
   * execução da Fase 2, ou começa vazio.
   * Não reabre o último concert para oferecer o seletor de templates.
   */
  private initConcert(legacy: LegacyConcertPayload): ConcertState {
    // Interface recarregada (caiu e voltou): devolve o concert aberto, sem
    // criar outro, e avisa qual patch está tocando.
    if (this.concertInitDone) {
      const state = this.concertManager.getState();
      const presetId = this.lastLoadedPresetId;
      if (presetId) {
        setTimeout(() => {
          const preset = this.concertManager.getPreset(presetId);
          if (!preset || this.lastLoadedPresetId !== presetId) return;
          this.sendToRenderer('preset-loaded', {
            presetId,
            name: preset.name,
            programNumber: preset.programNumber,
          });
        }, 1500);
      }
      return state;
    }
    this.concertInitDone = true;

    // Concert com alterações não salvas de uma sessão que caiu: oferece recuperar.
    const recovered = this.offerConcertRecovery();
    if (recovered) {
      void this.beginConcertPrepare();
      return recovered;
    }

    const legacyPresets = this.presetManager.loadPresets();
    const hasLegacyData = legacyPresets.length > 0 || (legacy?.sets?.length ?? 0) > 0;
    if (hasLegacyData) {
      const state = this.concertManager.migrateLegacy(legacyPresets, legacy);
      // Grava a migração para não repeti-la na próxima abertura.
      try {
        const saved = this.concertManager.saveTo(this.defaultConcertPath(state.name));
        void this.beginConcertPrepare();
        return saved;
      } catch (error) {
        console.warn('[Preseter] Não foi possível gravar o concert migrado:', error);
        void this.beginConcertPrepare();
        return state;
      }
    }

    // Usa o template vazio como padrão inicial. O usuário pode escolher outro
    // ao criar um novo concert pelo seletor de templates.
    const state = this.concertManager.newConcert('vazio');
    void this.beginConcertPrepare();
    return state;
  }

  private defaultConcertPath(name: string): string {
    const safeName = name.replace(/[\\/:*?"<>|]/g, '').trim() || 'Meu Concert';
    return path.join(app.getPath('userData'), `${safeName}${CONCERT_FILE_EXTENSION}`);
  }

  private async openConcertDialog(): Promise<ConcertState | null> {
    if (!this.window) return null;
    const result = await dialog.showOpenDialog(this.window, {
      title: this.t('Abrir Concert'),
      filters: [{ name: 'Concert do Preseter', extensions: ['pst', 'preseter'] }],
      properties: ['openFile'],
    });
    if (result.canceled || result.filePaths.length === 0) return null;
    return this.openConcertPath(result.filePaths[0]);
  }

  private async openConcertPath(filePath: string): Promise<ConcertState> {
    this.concertManager.openFromPath(filePath);
    // Espera um patch que já estava carregando terminar; depois prepara o novo
    // concert com o palco antigo ainda no ar.
    await this.patchLoadQueue.catch(() => undefined);
    await this.beginConcertPrepare();
    // Se outro concert foi aberto no meio, devolve o estado atual (o mais novo).
    return this.concertManager.getState();
  }

  /** Salva o concert (pedindo o caminho quando necessário). null = cancelado. */
  private async saveConcert(asNew: boolean): Promise<ConcertState | null> {
    const current = this.concertManager.getState();
    let target = asNew ? null : current.path;

    if (!target) {
      if (!this.window) return null;
      const result = await dialog.showSaveDialog(this.window, {
        title: this.t('Salvar Concert'),
        defaultPath: path.join(app.getPath('documents'), `${current.name}${CONCERT_FILE_EXTENSION}`),
        filters: [{ name: 'Concert do Preseter', extensions: ['pst', 'preseter'] }],
      });
      if (result.canceled || !result.filePath) return null;
      target = result.filePath;
    }

    const lowerTarget = target.toLowerCase();
    const finalPath =
      lowerTarget.endsWith(CONCERT_FILE_EXTENSION) || lowerTarget.endsWith('.preseter')
        ? target
        : `${target}${CONCERT_FILE_EXTENSION}`;
    return this.concertManager.saveTo(finalPath);
  }

  private rendererRequestToken = 0;

  /** Pede algo ao renderer e espera a resposta (com prazo; sem resposta = `fallback`). */
  private askRenderer<T>(channel: string, replyChannel: string, fallback: T, timeoutMs: number): Promise<T> {
    const window = this.window;
    if (!window || window.isDestroyed()) return Promise.resolve(fallback);
    const token = ++this.rendererRequestToken;
    return new Promise<T>((resolve) => {
      const onReply = (_event: Electron.IpcMainEvent, data: { token?: number } & Record<string, unknown>) => {
        if (data?.token !== token) return;
        clearTimeout(timer);
        ipcMain.removeListener(replyChannel, onReply);
        resolve(data as unknown as T);
      };
      const timer = setTimeout(() => {
        ipcMain.removeListener(replyChannel, onReply);
        resolve(fallback);
      }, timeoutMs);
      ipcMain.on(replyChannel, onReply);
      window.webContents.send(channel, { token });
    });
  }

  /**
   * Alterações pendentes antes de fechar ou trocar de concert: pergunta se
   * salva. Conta o concert e o patch em edição no Layout. Devolve false se o
   * usuário cancelou (ou se salvar falhou).
   */
  private async confirmDiscard(kind: 'quit' | 'switch'): Promise<boolean> {
    if (!this.window) return true;
    const pending = await this.askRenderer<{ draftDirty?: boolean; draftName?: string }>(
      'unsaved-query', 'unsaved-query-reply', { draftDirty: false }, 3000
    );
    const draftDirty = pending.draftDirty === true;
    if (!draftDirty && !this.concertManager.isDirty()) return true;

    const { name } = this.concertManager.getState();
    const { response } = await dialog.showMessageBox(this.window, {
      type: 'warning',
      title: kind === 'quit' ? this.t('Sair do Preseter') : this.t('Alterações não salvas'),
      message: kind === 'quit'
        ? this.t('Salvar as alterações de "{name}" antes de sair?', { name })
        : this.t('Salvar as alterações de "{name}" antes de continuar?', { name }),
      detail: draftDirty
        ? this.t('O patch "{patch}" tem alterações que ainda não foram salvas. As alterações não salvas serão perdidas.', { patch: pending.draftName ?? '' })
        : this.t('As alterações não salvas serão perdidas.'),
      buttons: [this.t('Salvar'), this.t('Não salvar'), this.t('Cancelar')],
      defaultId: 0,
      cancelId: 2,
      noLink: true,
    });

    if (response === 2) return false;
    // "Não salvar" é decisão do usuário: a cópia de recuperação não volta a ser oferecida.
    if (response === 1) {
      this.concertManager.discardRecovery();
      return true;
    }
    try {
      if (draftDirty) {
        const reply = await this.askRenderer<{ saved?: boolean }>(
          'save-draft-request', 'save-draft-reply', { saved: false }, 20000
        );
        if (reply.saved !== true) return false;
        // O patch salvo chega ao main pela sincronização do concert (300 ms).
        await new Promise((resolve) => setTimeout(resolve, 600));
      }
      const saved = await this.saveConcert(false);
      return Boolean(saved);
    } catch (error) {
      console.warn('[Preseter] Falha ao salvar antes de continuar:', error);
      return false;
    }
  }

  private async confirmClose(): Promise<void> {
    if (!this.window) return;
    if (!(await this.confirmDiscard('quit'))) return;
    this.closing = true;
    this.window.close();
  }

  /** Texto de diálogo do sistema no idioma escolhido (português é a chave). */
  /**
   * Abre o diálogo de arquivo preso à janela que pediu. Sem janela dona, no
   * Linux o diálogo pode abrir atrás do app e parecer que não abriu.
   */
  private async showOpenDialogFor(
    event: Electron.IpcMainInvokeEvent,
    options: Electron.OpenDialogOptions
  ): Promise<Electron.OpenDialogReturnValue> {
    const owner = BrowserWindow.fromWebContents(event.sender) ?? this.window;
    if (!owner || owner.isDestroyed()) return dialog.showOpenDialog(options);
    if (owner.isMinimized()) owner.restore();
    owner.focus();
    return dialog.showOpenDialog(owner, options);
  }

  private t(text: string, params?: Record<string, string | number>): string {
    return translate(this.readPreferences().language ?? DEFAULT_LANGUAGE, text, params);
  }

  private buildMenu(): void {
    const language = this.readPreferences().language ?? DEFAULT_LANGUAGE;
    const t = (text: string) => translate(language, text);
    const recent = this.concertManager.getRecent();
    // Salvar o concert dispara 'recent-changed' a cada vez; reconstruir o menu
    // sem necessidade faz a barra sumir no Linux (GTK). Só refaz se mudou.
    const menuSignature = JSON.stringify([language, recent.map((entry) => entry.path)]);
    if (menuSignature === this.menuSignature && Menu.getApplicationMenu()) {
      this.ensureMenuBarVisible();
      return;
    }
    this.menuSignature = menuSignature;
    const recentNameCounts = new Map<string, number>();
    for (const entry of recent) {
      const name = path.basename(entry.path);
      recentNameCounts.set(name, (recentNameCounts.get(name) ?? 0) + 1);
    }
    const recentSubmenu: MenuItemConstructorOptions[] = recent.length
      ? [
          ...recent.map((entry) => {
            const name = path.basename(entry.path);
            const duplicate = (recentNameCounts.get(name) ?? 0) > 1;
            return {
              label: duplicate ? `${name} — ${path.basename(path.dirname(entry.path))}` : name,
              toolTip: entry.path,
              click: () => this.sendMenuAction({ action: 'open-recent', path: entry.path }),
            };
          }),
          { type: 'separator' },
          {
            label: t('Limpar lista de recentes'),
            click: () => {
              this.concertManager.clearRecent();
              this.buildMenu();
            },
          },
        ]
      : [{ label: t('Nenhum concert recente'), enabled: false }];

    const template: MenuItemConstructorOptions[] = [
      {
        label: t('Arquivo'),
        submenu: [
          { label: t('Novo Concert'), accelerator: 'CmdOrCtrl+N', click: () => this.sendMenuAction({ action: 'new' }) },
          { label: t('Abrir…'), accelerator: 'CmdOrCtrl+O', click: () => this.sendMenuAction({ action: 'open' }) },
          { label: t('Abrir Recente'), submenu: recentSubmenu },
          { label: t('Exportar como Biblioteca…'), click: () => void this.exportConcertAsLibrary() },
          { type: 'separator' },
          { label: t('Salvar'), accelerator: 'CmdOrCtrl+S', click: () => this.sendMenuAction({ action: 'save' }) },
          { label: t('Salvar Como…'), accelerator: 'CmdOrCtrl+Shift+S', click: () => this.sendMenuAction({ action: 'save-as' }) },
          { type: 'separator' },
          { label: t('Fechar Concert'), accelerator: 'CmdOrCtrl+W', click: () => this.sendMenuAction({ action: 'close' }) },
          { type: 'separator' },
          { role: 'quit', label: t('Sair') },
        ],
      },
      {
        label: t('Editar'),
        submenu: [
          { label: t('Desfazer'), accelerator: 'CmdOrCtrl+Z', click: () => this.sendMenuAction({ action: 'undo' }) },
          { label: t('Refazer'), accelerator: 'CmdOrCtrl+Shift+Z', click: () => this.sendMenuAction({ action: 'redo' }) },
          { type: 'separator' },
          { role: 'cut', label: t('Recortar') },
          { role: 'copy', label: t('Copiar') },
          { role: 'paste', label: t('Colar') },
          { role: 'selectAll', label: t('Selecionar tudo') },
        ],
      },
      {
        label: t('Ver'),
        submenu: [
          { role: 'reload', label: t('Recarregar') },
          { role: 'toggleDevTools', label: t('Ferramentas de desenvolvedor') },
          { type: 'separator' },
          { role: 'resetZoom', label: t('Tamanho normal') },
          { role: 'zoomIn', label: t('Aumentar') },
          { role: 'zoomOut', label: t('Diminuir') },
          { type: 'separator' },
          { role: 'togglefullscreen', label: t('Tela cheia') },
        ],
      },
      {
        label: t('Ajuda'),
        submenu: [
          {
            label: t('Ajuda'),
            accelerator: 'F1',
            click: () => this.sendMenuAction({ action: 'help' }),
          },
          {
            label: t('Verificar atualizações…'),
            click: () => { void checkForUpdates(true); },
          },
          {
            label: t('Sobre o Preseter'),
            click: () => this.sendMenuAction({ action: 'about' }),
          },
        ],
      },
    ];

    Menu.setApplicationMenu(Menu.buildFromTemplate(template));
    this.ensureMenuBarVisible();
  }

  private menuSignature = '';

  /** Garante a barra de menu visível fora da tela cheia (no Linux ela some após trocar o menu ou sair do fullscreen). */
  private ensureMenuBarVisible(): void {
    const window = this.window;
    if (!window || window.isDestroyed() || window.isFullScreen()) return;
    window.setAutoHideMenuBar(false);
    window.setMenuBarVisibility(true);
  }

  private sendMenuAction(action: MenuAction): void {
    this.sendToRenderer('menu-action', action);
  }

  private updateTitle(): void {
    const state = this.concertManager.getState();
    const marker = state.dirty ? ' •' : '';
    this.window?.setTitle(`${state.name}${marker} — Preseter`);
  }

  /** Catálogo da coleção já resolvido para o sistema atual. */
  /** Bibliotecas que acompanham o app (`libraries/<id>/biblioteca.json`). */
  private librariesFolder(): string {
    return path.join(app.getAppPath(), 'libraries');
  }

  /** Arquivo → Exportar como Biblioteca…: grava o concert aberto em um arquivo portátil. */
  private async exportConcertAsLibrary(): Promise<void> {
    const showMessage = (options: Electron.MessageBoxOptions) => (this.window
      ? dialog.showMessageBox(this.window, options)
      : dialog.showMessageBox(options));
    try {
      const environment = await this.libraryEnvironment();
      const { library, patches, warnings } = buildLibraryFromConcert(this.concertManager.buildDocument(), {
        ...environment,
        homeDir: app.getPath('home'),
      });

      const folder = path.join(app.getPath('documents'), 'Preseter', 'Bibliotecas', safeFileName(library.name));
      fs.mkdirSync(folder, { recursive: true });
      const saveOptions: Electron.SaveDialogOptions = {
        title: this.t('Exportar como Biblioteca'),
        defaultPath: path.join(folder, LIBRARY_FILE_NAME),
        filters: [{ name: 'Biblioteca do Preseter', extensions: ['json'] }],
      };
      const target = this.window
        ? await dialog.showSaveDialog(this.window, saveOptions)
        : await dialog.showSaveDialog(saveOptions);
      if (target.canceled || !target.filePath) return;

      const temporary = `${target.filePath}.tmp`;
      try {
        fs.writeFileSync(temporary, `${JSON.stringify(library, null, 1)}\n`, 'utf8');
        fs.renameSync(temporary, target.filePath);
      } catch (error) {
        fs.rmSync(temporary, { force: true });
        throw error;
      }

      const shown = warnings.slice(0, 8);
      const remaining = warnings.length - shown.length;
      await showMessage({
        type: warnings.length > 0 ? 'warning' : 'info',
        title: 'Biblioteca exportada',
        message: `${patches} ${patches === 1 ? 'patch exportado' : 'patches exportados'}.`,
        detail: [
          target.filePath,
          'Só entram os ajustes de knobs já salvos no patch.',
          ...shown,
          ...(remaining > 0 ? [`E mais ${remaining} avisos.`] : []),
        ].join('\n\n'),
      });
    } catch (error) {
      await showMessage({
        type: 'error',
        title: this.t('Exportar como Biblioteca'),
        message: 'Não foi possível exportar o concert.',
        detail: error instanceof Error ? error.message : String(error),
      });
    }
  }

  private async libraryEnvironment(): Promise<LibraryEnvironment> {
    let plugins = installedPlugins(this.vstManager.getScannedPlugins());
    // O scan no boot vem desligado: o cache pode não ter os efeitos do próprio app.
    const bundled = bundledPluginFolders();
    if (!this.bundledEffectsScanned && bundled.length > 0 && needsBundledEffectsScan(plugins)) {
      try {
        plugins = installedPlugins(await this.vstManager.scanDirectories(bundled));
        this.bundledEffectsScanned = true;
      } catch (error) {
        console.warn('[Preseter] Não foi possível escanear os efeitos do app:', error);
      }
    }
    if (plugins.length === 0) {
      try {
        plugins = installedPlugins(await this.vstManager.scanDefaultDirectories());
      } catch (error) {
        console.warn('[Preseter] Não foi possível escanear os plugins da biblioteca:', error);
      }
    }
    return { plugins, soundsFolder: this.soundsFolder() };
  }

  /** Itens da Loja que resolvem as dependências ausentes. */
  private collectionIdsFor(labels: string[]): string[] {
    const catalog = this.collectionItems();
    const ids = new Set<string>();
    for (const label of labels) {
      const needle = label.toLowerCase();
      const match = catalog.find((item) => {
        const name = item.name.toLowerCase();
        return name.includes(needle)
          || needle.includes(name.split(/\s+/)[0] ?? '')
          || name.split(/\s+/)[0] === needle;
      });
      if (match) ids.add(match.id);
    }
    return [...ids];
  }

  private collectionItems(): CollectionItem[] {
    return resolveCollectionItems(
      COLLECTION_CATALOG.items,
      process.platform as SupportedPlatform
    );
  }

  /** O que falta instalar para um template (plugins/samples da Loja). */
  private templateReadiness (templateId: string): TemplateReadiness {
    const requirements = templateRequirements(templateId);
    const items = this.collectionItems();
    const statuses = this.collectionInstaller.status(items);
    const statusOf = (id: string) => statuses.find((status) => status.id === id)?.status ?? 'missing';
    const wanted = requirements.storeIds
      .map((id) => items.find((item) => item.id === id))
      .filter((item): item is CollectionItem => Boolean(item));
    const missing = wanted.filter((item) => statusOf(item.id) !== 'installed');
    return {
      templateId,
      total: wanted.length,
      ready: wanted.length - missing.length,
      missing: missing.map((item) => ({
        id: item.id,
        name: item.name,
        kind: item.kind,
        approxBytes: item.approxBytes ?? 0,
        status: statusOf(item.id),
      })),
      missingIds: missing.map((item) => item.id),
      approxBytes: missing.reduce((sum, item) => sum + (item.approxBytes ?? 0), 0),
    };
  }

  /** Pastas que o app sempre varre: padrões do sistema + extras do usuário. */
  private pluginScanFolders(): string[] {
    const seen = new Set<string>();
    return [...standardVst3Folders(), ...bundledPluginFolders(), ...this.readPreferences().pluginFolders]
      .map((folder) => folder.trim())
      .filter((folder) => {
        if (!folder) return false;
        const key = folder.toLowerCase().replace(/[\\/]+$/, '');
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
  }

  private async scanWithPreferences(rescan = false): Promise<VstPluginInfo[]> {
    const folders = this.pluginScanFolders();
    if (rescan) return this.vstManager.rescan(folders);
    return this.vstManager.scanDirectories(folders);
  }

  /** Remove da lista os plugins ocultados pelo usuário (id ou caminho). */
  private visiblePlugins(plugins: VstPluginInfo[]): VstPluginInfo[] {
    const hidden = new Set(this.readPreferences().hiddenPluginIds);
    if (hidden.size === 0) return plugins;
    return plugins.filter((plugin) => !hidden.has(plugin.id) && !hidden.has(plugin.path));
  }

  /**
   * FSVR: percorre os bancos internos via MIDI (CC0=63, CC32=65..67 e PC 0..127)
   * e captura um .fxp de cada performance.
   */
  private async generateFsvrBanks(
    plugin: VstPluginInfo,
    bank: 'all' | 'A' | 'B' | 'C'
  ): Promise<{
    folder: string;
    files: string[];
    count: number;
    canceled: boolean;
    warning?: string;
  }> {
    const safe = (value: string) =>
      value.replace(/[<>:"/\\|?*]/g, '_').replace(/\s+/g, ' ').trim() || 'Performance';
    const root = path.join(
      app.getPath('documents'),
      'Preseter',
      'Presets',
      safe(plugin.name)
    );
    fs.mkdirSync(root, { recursive: true });
    const layerId = plugin.layerId;
    if (!layerId) throw new Error('O timbre do FSVR não está carregado.');

    const bankMap = { A: 65, B: 66, C: 67 } as const;
    const banks = bank === 'all'
      ? ([['A', bankMap.A], ['B', bankMap.B], ['C', bankMap.C]] as const)
      : ([[bank, bankMap[bank]]] as const);
    const total = banks.length * 128;
    const files: string[] = [];
    const hashes = new Set<string>();
    let canceled = false;

    const devices = await this.vstManager.getAudioDevices();
    if (!devices.running) {
      try {
        const { enabled: _enabled, ...audioOptions } = this.readAudioSettings();
        await this.startAudioLogged(audioOptions, 'fxp-generation');
      } catch {
        throw new Error('Inicie o áudio antes de gerar os bancos do FSVR.');
      }
    }

    const disabledMidi: string[] = [];
    const originalTargetState = await this.vstManager.getPluginState(layerId).catch(() => null);
    for (const loaded of this.vstManager.getLoadedPlugins()) {
      if (!loaded.layerId || loaded.layerId === layerId) continue;
      try {
        await this.vstManager.setLayerMidiEnabled(loaded.layerId, false);
        disabledMidi.push(loaded.layerId);
      } catch {
        // Se um layer não aceitar o controle, segue sem ele.
      }
    }

    this.fxpCancelRequested = false;
    let current = 0;

    try {
      outer: for (const [label, lsb] of banks) {
        await this.vstManager.sendMidi([0xb0, 0, 63]);
        await this.vstManager.sendMidi([0xb0, 32, lsb]);
        await new Promise((resolve) => setTimeout(resolve, 150));

        for (let program = 0; program < 128; program += 1) {
          if (this.fxpCancelRequested) {
            canceled = true;
            break outer;
          }

          await this.vstManager.sendMidi([0xc0, program]);
          await new Promise((resolve) => setTimeout(resolve, 220));

          const stub = `${label}${String(program + 1).padStart(3, '0')}`;
          const tempPath = path.join(root, `_tmp_${stub}.fxp`);
          await this.vstManager.saveVst2FxpFile(layerId, tempPath);

          const data = fs.readFileSync(tempPath);
          hashes.add(createHash('md5').update(data).digest('hex'));
          const headerName = data
            .toString('utf8', 28, 56)
            .replace(/\0.*$/, '')
            .trim();
          const name =
            headerName && !/^default$/i.test(headerName)
              ? headerName
              : `Performance ${program + 1}`;
          const finalPath = path.join(root, `${stub} - ${safe(name)}.fxp`);
          fs.renameSync(tempPath, finalPath);
          files.push(finalPath);
          current += 1;
          this.sendToRenderer('vst-presets-fxp-progress', {
            current,
            total,
            name: `${stub} - ${name}`,
          });
        }
      }
    } finally {
      // Devolve o FSVR ao som original e reativa o MIDI dos outros layers.
      if (originalTargetState?.data) {
        try {
          await this.vstManager.applyRawState(layerId, originalTargetState.data);
        } catch (error) {
          console.warn('[Preseter] Não foi possível restaurar o FSVR após gerar .fxp:', error);
        }
      }
      for (const disabledId of disabledMidi) {
        try {
          await this.vstManager.setLayerMidiEnabled(disabledId, true);
        } catch {
          // Ignora: o layer pode ter sido removido durante a geração.
        }
      }
      this.vstPresetLibrary.refreshPresetFiles(this.vstManager.getScannedPlugins());
    }

    return {
      folder: root,
      files,
      count: files.length,
      canceled,
      warning:
        files.length > 0 && hashes.size === 1
          ? 'O FSVR não respondeu aos Program Changes: todos os arquivos ficaram iguais.'
          : undefined,
    };
  }

  private async initializeEngine(): Promise<void> {
    this.setSplashProgress(25, 'Iniciando motor de áudio…');
    // P10: a opção precisa estar no motor antes de o primeiro patch carregar.
    try {
      await this.vstManager.setSamplerInterpolation(
        this.readPreferences().samplerInterpolation === 'hermite'
      );
    } catch (error) {
      console.warn('[Preseter] Interpolação do sampler não aplicada:', error);
    }
    const saved = this.readAudioSettings();
    if (saved.enabled) {
      try {
        await this.startAudioLogged(saved, 'startup');
      } catch (error) {
        console.warn('[Preseter] Não foi possível restaurar a configuração de áudio:', error);
      }
    }

    // Os bundles LV2 não vêm junto do cache de plugins: carrega já as pastas
    // conhecidas para que um insert de LV2 funcione sem um scan no boot.
    try {
      let bundles = 0;
      for (let attempt = 0; attempt < 2; attempt += 1) {
        try {
          bundles = await this.vstManager.warmLv2Bundles(this.pluginScanFolders());
          break;
        } catch (error) {
          if (attempt === 1) throw error;
          // O motor pode estar subindo junto com o áudio; uma nova tentativa
          // evita perder o aquecimento por causa da primeira resposta.
          await new Promise((resolve) => setTimeout(resolve, 800));
        }
      }
      if (bundles > 0) console.log(`[Preseter] ${bundles} bundle(s) LV2 prontos`);
    } catch (error) {
      console.warn('[Preseter] Não foi possível preparar os bundles LV2:', error);
    }

    const shouldScan = this.readPreferences().scanPluginsOnStartup;
    this.startupScanActive = shouldScan;
    this.startupScanDone = false;
    this.backgroundScan = false;
    if (shouldScan) this.setSplashScanning(true);

    let scanned = 0;
    let lastProgressAt = 0;
    const onScanProgress = (plugin: string) => {
      scanned += 1;
      const now = Date.now();
      if (now - lastProgressAt < 80) return;
      lastProgressAt = now;
      const percent = 40 + Math.round(45 * (1 - Math.exp(-scanned / 40)));
      this.setSplashProgress(percent, `Escaneando: ${plugin || 'plugin'} (${scanned})`);
    };
    this.vstManager.on('scan-progress', onScanProgress);

    let known: VstPluginInfo[] = [];
    try {
      this.setSplashProgress(32, 'Lendo plugins em cache…');
      try {
        known = await this.vstManager.loadKnownPlugins();
        if (known.length > 0) {
          this.setSplashProgress(38, `Plugins em cache (${known.length})`);
        }
      } catch (error) {
        console.warn('[Preseter] Não foi possível ler o cache de plugins:', error);
      }

      if (shouldScan) {
        this.setSplashProgress(40, 'Escaneando plugins…');
        const plugins = await this.scanWithPreferences();
        this.setSplashProgress(88, `${plugins.length} plugin(s) encontrado(s).`);
        void this.vstPresetLibrary.scan(plugins, this.vstManager);
      } else {
        // Sem scan no boot: usa o cache. O usuário pode escanear manualmente
        // em Configurações → Plugins VST. Isso evita carregar DLLs de plugins
        // (e abrir áudio/threads) dentro do processo do motor ao iniciar.
        this.setSplashProgress(88, `${known.length} plugin(s) em cache.`);
      }
    } catch (error) {
      console.warn('[Preseter] Falha no scan inicial de VSTs:', error);
      this.setSplashProgress(88, 'Falha ao escanear plugins. Continuando…');
    } finally {
      this.vstManager.off('scan-progress', onScanProgress);
      this.startupScanActive = false;
      this.startupScanDone = true;
      this.setSplashScanning(false);
      this.watchVstFolders();
      this.performanceMode.refresh();
      this.maybeCloseSplash();
    }
  }

  /** Observa as pastas de VST3/LV2/presets para indexar plugins instalados com o app aberto. */
  private watchVstFolders(): void {
    this.closeVstWatchers();
    const candidates = [
      ...standardVst3Folders(),
      ...standardLv2Folders(),
      ...bundledPluginFolders(),
      ...presetWatchFolders(),
      ...this.readPreferences().pluginFolders,
    ];
    for (const dir of new Set(candidates)) {
      if (!fs.existsSync(dir)) continue;
      try {
        const watcher = fs.watch(dir, { recursive: true }, () => this.scheduleVstRefresh());
        watcher.on('error', (error) => console.warn(`[Preseter] Watcher de VST falhou em ${dir}:`, error));
        this.vstWatchers.push(watcher);
      } catch (error) {
        // Linux não suporta watch recursivo: observa a pasta raiz (não recursivo)
        // para pegar instalações feitas direto nela. O botão "Reescanear" cobre o resto.
        try {
          const watcher = fs.watch(dir, () => this.scheduleVstRefresh());
          watcher.on('error', (failure) => console.warn(`[Preseter] Watcher de VST falhou em ${dir}:`, failure));
          this.vstWatchers.push(watcher);
        } catch {
          console.warn(
            `[Preseter] Não foi possível observar ${dir}:`,
            error instanceof Error ? error.message : error
          );
        }
      }
    }
  }

  private closeVstWatchers(): void {
    for (const watcher of this.vstWatchers) {
      try { watcher.close(); } catch { /* ignora */ }
    }
    this.vstWatchers = [];
  }

  private scheduleVstRefresh(): void {
    this.vstRefreshPending = true;
    if (this.vstWatchTimer) clearTimeout(this.vstWatchTimer);
    this.vstWatchTimer = setTimeout(() => {
      this.vstWatchTimer = null;
      this.vstRefreshPending = false;
      void (async () => {
        try {
          const plugins = await this.scanWithPreferences();
          await this.vstPresetLibrary.scan(plugins, this.vstManager);
        } catch (error) {
          console.warn('[Preseter] Falha ao reindexar VSTs após mudança nas pastas:', error);
        } finally {
          if (this.vstRefreshPending) this.scheduleVstRefresh();
        }
      })();
    }, 2500);
  }

  /** Recupera o motor após uma queda: reinicia, reabre o áudio e recarrega o patch atual. */
  private async recoverEngine(): Promise<void> {
    if (this.recovering) return this.recovering;

    this.recovering = (async () => {
      try {
        // Dá um instante para o processo antigo terminar de sair antes de recriá-lo.
        await new Promise((resolve) => setTimeout(resolve, 500));

        const saved = this.readAudioSettings();
        if (saved.enabled) {
          try {
            await this.startAudioLogged(saved, 'engine-recovery');
          } catch (error) {
            console.warn('[Preseter] Não foi possível reabrir o áudio após a queda do motor:', error);
          }
        }

        let presetId = this.lastLoadedPresetId;
        // Quedas seguidas com o mesmo patch: provavelmente um plugin dele derruba o
        // motor. Volta sem recarregar, em vez de cair de novo em loop.
        if (presetId && !this.crashLoopGuard.recordCrash()) {
          const name = this.concertManager.getPreset(presetId)?.name ?? presetId;
          console.warn(`[Preseter] O motor caiu ${this.crashLoopGuard.recentCrashes} vezes em 1 minuto; o patch "${name}" não foi recarregado.`);
          presetId = null;
          if (this.window) {
            void dialog.showMessageBox(this.window, {
              type: 'warning',
              title: this.t('Motor de áudio'),
              message: this.t('O motor de áudio caiu várias vezes com o patch "{name}".', { name }),
              detail: this.t('O patch não foi recarregado para não cair de novo. Confira os plugins dele ou escolha outro patch.'),
              buttons: ['OK'],
              noLink: true,
            });
          }
        }
        if (presetId) {
          try {
            await this.loadPreset(presetId);
          } catch (error) {
            console.warn('[Preseter] Não foi possível recarregar o patch após a queda do motor:', error);
          }
        }

        this.sendToRenderer('engine-recovered', { presetId });
      } finally {
        this.recovering = null;
      }
    })();

    return this.recovering;
  }

  private readAudioSettings(): SavedAudioSettings {
    try {
      if (!fs.existsSync(this.audioSettingsPath)) return normalizeAudioSettings();
      const data: unknown = JSON.parse(fs.readFileSync(this.audioSettingsPath, 'utf8'));
      if (!data || typeof data !== 'object') throw new TypeError('O arquivo de áudio precisa conter um objeto.');
      const saved = data as Partial<SavedAudioSettings>;
      return normalizeAudioSettings(saved);
    } catch (error) {
      console.warn('[Preseter] Configuração de áudio salva inválida; usando padrões:', error);
      return normalizeAudioSettings();
    }
  }

  private writeAudioSettings(settings: SavedAudioSettings): void {
    fs.mkdirSync(path.dirname(this.audioSettingsPath), { recursive: true });
    fs.writeFileSync(this.audioSettingsPath, JSON.stringify(settings, null, 2), 'utf8');
  }

  /**
   * Registra cada abertura/fechamento de áudio com os valores solicitados e os
   * realmente aplicados. É o dado que diferencia chiado do motor, do driver e de
   * uma taxa/buffer incompatível.
   */
  private audioLog(event: string, data: Record<string, unknown> = {}): void {
    try {
      fs.mkdirSync(path.dirname(this.audioLogPath), { recursive: true });
      try {
        if (fs.statSync(this.audioLogPath).size > 1_000_000) {
          fs.rmSync(this.audioLogPath, { force: true });
        }
      } catch {
        /* arquivo ainda não existe */
      }
      const entry = {
        at: new Date().toISOString(),
        event,
        appPid: process.pid,
        enginePid: this.vstManager.getEnginePid(),
        ...data,
      };
      fs.appendFileSync(this.audioLogPath, `${JSON.stringify(entry)}\n`, 'utf8');
    } catch {
      /* o log nunca deve atrapalhar o áudio */
    }
  }

  /** Executa uma operação de áudio por vez. */
  private enqueueAudioOperation<T>(operation: () => Promise<T>): Promise<T> {
    const next = this.audioOperationQueue.then(operation, operation);
    this.audioOperationQueue = next.then(
      () => undefined,
      () => undefined
    );
    return next;
  }

  private startAudioLogged(
    options: AudioStartOptions,
    reason: string,
    force = false
  ): Promise<AudioDeviceSnapshot> {
    return this.enqueueAudioOperation(() => this.startAudioNow(options, reason, force));
  }

  /** Envia ao motor os filtros de entrada MIDI salvos nas preferências. */
  private async applyMidiFilters(): Promise<void> {
    try {
      const filters = this.readPreferences().midiInputFilters ?? [];
      await this.vstManager.setMidiFilter(filters);
    } catch (error) {
      console.warn('[Preseter] Filtro MIDI de entrada não aplicado:', error);
    }
  }

  private ensureAudioForPlugins(): Promise<AudioDeviceSnapshot> {
    const { enabled: _enabled, ...options } = this.readAudioSettings();
    return this.startAudioLogged(options, 'plugin-audio');
  }

  private async startAudioNow(
    options: AudioStartOptions,
    reason: string,
    force = false
  ): Promise<AudioDeviceSnapshot> {
    this.audioLog('start-request', { reason, options, force });
    try {
      const current = await this.vstManager.getAudioDevices().catch(() => null);
      if (!force && current && audioOptionsMatch(current, options)) {
        this.audioLog('start-skip', { reason, current: current.current });
        return current;
      }

      let devices = await this.vstManager.startAudio(options);
      // Buffer 0: o JACK/PipeWire abriu sem driver ativo e o motor ficaria mudo.
      // Tenta de novo algumas vezes, com uma pausa para o servidor de áudio subir.
      // Na abertura do app (e na recuperação) não segura a splash: tenta em
      // segundo plano depois que a janela aparece.
      const deferRetry = reason === 'startup' || reason === 'engine-recovery';
      if (deferRetry && isAudioStalled(devices) && this.stalledAudioRetries < 2) {
        this.stalledAudioRetries += 1;
        this.audioLog('start-retry-deferred', { reason, current: devices.current });
        setTimeout(() => {
          void this.retryStalledAudio(options).catch(() => undefined);
        }, 4000).unref();
      }
      for (let attempt = 1; !deferRetry && attempt <= 4 && isAudioStalled(devices); attempt += 1) {
        this.audioLog('start-retry', { reason, attempt, current: devices.current });
        devices = await this.reopenAudioOrKill(options, reason, attempt);
      }
      if (isAudioStalled(devices)) {
        this.audioLog('start-stalled', { reason, current: devices.current });
      }
      // O motor pode ter acabado de (re)iniciar: reenvia os filtros de entrada.
      void this.applyMidiFilters();
      const resolved = resolveAudioSettings(options, devices);
      this.audioLog('start-ok', {
        reason,
        running: devices.running,
        current: devices.current,
        asioDriverAvailable: devices.asioDriverAvailable,
      });
      if (resolved.fellBack) {
        this.writeAudioSettings(resolved.settings);
        this.audioLog('device-fallback', {
          reason,
          requestedType: options.type ?? null,
          activeDevice: devices.current,
        });
      }
      return devices;
    } catch (error) {
      this.audioLog('start-error', {
        reason,
        error: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  }

  /**
   * Fecha e reabre o áudio. Se o motor não responder (o JACK pode travar ao
   * reabrir logo após o boot), derruba o processo: a recuperação de queda
   * sobe um motor novo em vez de o app ficar preso.
   */
  private async reopenAudioOrKill(
    options: AudioStartOptions,
    reason: string,
    attempt: number
  ): Promise<AudioDeviceSnapshot> {
    try {
      // Fecha antes de abrir de novo: reabrir com as mesmas opções pode não
      // recriar o cliente JACK.
      await this.vstManager.stopAudio().catch(() => undefined);
      await new Promise((resolve) => setTimeout(resolve, 1500));
      return await this.vstManager.startAudio(options);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.audioLog('start-retry-hung', { reason, attempt, error: message });
      if (message.includes('Tempo esgotado')) this.vstManager.killHungEngine();
      throw error;
    }
  }

  /** Limite de rodadas em segundo plano: evita reiniciar o motor em loop. */
  private stalledAudioRetries = 0;

  /** Nova tentativa, em segundo plano, quando o áudio abriu com buffer 0. */
  private retryStalledAudio(options: AudioStartOptions): Promise<void> {
    return this.enqueueAudioOperation(async () => {
      let devices = await this.vstManager.getAudioDevices();
      for (let attempt = 1; attempt <= 3 && isAudioStalled(devices); attempt += 1) {
        this.audioLog('start-retry', { reason: 'background', attempt, current: devices.current });
        devices = await this.reopenAudioOrKill(options, 'background', attempt);
      }
      this.audioLog(isAudioStalled(devices) ? 'start-stalled' : 'start-retry-ok', {
        reason: 'background',
        current: devices.current,
      });
    });
  }

  private stopAudioLogged(reason: string): Promise<void> {
    return this.enqueueAudioOperation(() => this.stopAudioNow(reason));
  }

  private async stopAudioNow(reason: string): Promise<void> {
    let before: AudioDeviceSnapshot | null = null;
    try {
      before = await this.vstManager.getAudioDevices();
    } catch {
      /* o log segue com o que tiver */
    }
    this.audioLog('stop-request', { reason, current: before?.current ?? null });
    try {
      await this.vstManager.stopAudio();
      this.audioLog('stop-ok', { reason, previous: before?.current ?? null });
    } catch (error) {
      this.audioLog('stop-error', {
        reason,
        error: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  }

  /** Fecha e reabre o dispositivo sem reiniciar o app nem recarregar plugins. */
  private restartAudioLogged(): Promise<AudioSettingsSnapshot> {
    return this.enqueueAudioOperation(async () => {
      const saved = this.readAudioSettings();
      this.audioLog('restart-begin', { saved });
      await this.stopAudioNow('manual-restart');
      await new Promise((resolve) => setTimeout(resolve, 500));
      const { enabled: _enabled, ...startOptions } = saved;
      const devices = await this.startAudioNow(startOptions, 'manual-restart');
      this.writeAudioSettings(resolveAudioSettings(startOptions, devices).settings);
      this.audioLog('restart-end', { current: devices.current });
      return { devices, settings: this.readAudioSettings() };
    });
  }

  /** Grava o pacote de diagnóstico (JSON) onde o usuário escolher. */
  private async exportDiagnostics(): Promise<{ ok: boolean; path?: string; canceled?: boolean; error?: string }> {
    try {
      const bundle = await buildDiagnosticsBundle({
        app: {
          version: app.getVersion(),
          electron: process.versions.electron,
          chrome: process.versions.chrome,
          node: process.versions.node,
          packaged: app.isPackaged,
          uptimeSeconds: Math.round(process.uptime()),
        },
        system: {
          platform: process.platform,
          arch: process.arch,
          kernel: os.release(),
          distro: readDistroName(),
          cpus: os.cpus().length,
          cpuModel: os.cpus()[0]?.model ?? null,
          memoryGb: Math.round((os.totalmem() / 1024 ** 3) * 10) / 10,
          freeMemoryGb: Math.round((os.freemem() / 1024 ** 3) * 10) / 10,
          sessionType: process.env.XDG_SESSION_TYPE ?? null,
        },
        audio: async () => ({ settings: this.readAudioSettings(), devices: await this.vstManager.getAudioDevices() }),
        engine: () => this.vstManager.diagnostics(),
        plugins: () => {
          const report = this.vstManager.getScanReport();
          return {
            loaded: this.vstManager.getLoadedPlugins().map((plugin) => ({
              name: plugin.name, path: plugin.path, layerId: plugin.layerId, isInstrument: plugin.isInstrument,
            })),
            scanned: this.vstManager.getScannedPlugins().length,
            scan: report,
          };
        },
        concert: () => {
          const state = this.concertManager.getState();
          return {
            name: state.name,
            path: state.path,
            dirty: state.dirty,
            sets: state.sets.length,
            patches: state.patches.map((patch) => ({
              program: patch.programNumber,
              name: patch.name,
              plugins: (patch.plugins ?? []).map((plugin) => plugin.name),
            })),
            mappings: state.mappings?.length ?? 0,
          };
        },
        audioLogPath: this.audioLogPath,
      });
      const result = await dialog.showSaveDialog(this.window!, {
        title: 'Exportar diagnóstico',
        defaultPath: path.join(app.getPath('documents'), diagnosticsFileName()),
        filters: [{ name: 'Diagnóstico do Preseter', extensions: ['json'] }],
      });
      if (result.canceled || !result.filePath) return { ok: false, canceled: true };
      fs.writeFileSync(result.filePath, `${JSON.stringify(bundle, null, 2)}\n`, 'utf8');
      return { ok: true, path: result.filePath };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : String(error) };
    }
  }

  private async openAudioLog(): Promise<boolean> {
    try {
      fs.mkdirSync(path.dirname(this.audioLogPath), { recursive: true });
      if (!fs.existsSync(this.audioLogPath)) {
        fs.writeFileSync(this.audioLogPath, '', 'utf8');
      }
      return (await shell.openPath(this.audioLogPath)) === '';
    } catch {
      return false;
    }
  }

  private soundsFolder(): string {
    const preferences = this.readPreferences();
    return preferences.soundsFolder?.trim() || path.join(app.getPath('home'), 'PreseterSons');
  }

  /** Impressão digital do patch: layers, programas/arquivos, inserts e estado salvo. */
  private patchSignature(preset: Preset): string {
    const layers = (preset.plugins ?? []).map((assignment) => [
      assignment.layerId,
      assignment.pluginId,
      assignment.path,
      assignment.programIndex,
      assignment.bank,
      assignment.samplePath,
      assignment.minNote,
      assignment.maxNote,
      (assignment.inserts ?? []).map((insert) => [insert.slot, insert.pluginId, insert.path, insert.bypass]),
    ]);
    return createHash('sha1')
      .update(JSON.stringify({ layers, states: preset.vstStates, master: preset.master, masterMix: preset.masterMix }))
      .digest('hex');
  }

  /** Descarta um patch aquecido (patch editado, removido ou que não cabe mais). */
  private async dropWarmPatch(presetId: string): Promise<void> {
    const info = this.warmPatches.get(presetId);
    if (info === undefined) return;
    this.warmPatches.delete(presetId);
    for (const layerId of info.layerIds) {
      try {
        await this.vstManager.keepLayerMounted(layerId, false);
        await this.vstManager.unloadPlugin(layerId);
      } catch {
        /* o layer já pode ter saído */
      }
    }
  }

  /**
   * Descarrega o aquecimento anterior (menos o patch que está tocando). Chamado
   * ao abrir/trocar de concert: nada vaza de um concert para o outro.
   */
  private async clearWarmPatches(): Promise<void> {
    const activePrefix = this.lastLoadedPresetId ? `${this.lastLoadedPresetId}:` : null;
    const layerIds: string[] = [];
    for (const info of this.warmPatches.values())
      for (const layerId of info.layerIds)
        if (activePrefix === null || !layerId.startsWith(activePrefix))
          layerIds.push(layerId);

    this.warmPatches.clear();
    this.warmWholeConcert = false;

    for (const layerId of layerIds) {
      try {
        await this.vstManager.keepLayerMounted(layerId, false);
        await this.vstManager.unloadPlugin(layerId);
      } catch {
        /* o layer já pode ter saído */
      }
    }
  }

  /**
   * Aquecimento do concert: monta cada patch (layers + inserts + estado salvo)
   * em `staged`, mudo e sem CPU. A troca para um patch aquecido vira só um
   * commit — vale para qualquer instrumento (sampler, nativo ou VST).
   *
   * Teto: 60 % da RAM livre no início. Se não couber, aquece os primeiros e
   * devolve `skipped` para a interface avisar quantos ficaram de fora.
   */
  private async warmConcertPatches(
    token: number,
    onProgress: (done: number, total: number, name: string) => void
  ): Promise<{
    done: number;
    total: number;
    skipped: number;
    rssMb: number;
    failed: Array<{ name: string; error: string }>;
  }> {
    const queue = [...this.concertManager.getPresets()]
      .sort((a, b) => (a.programNumber ?? 0) - (b.programNumber ?? 0))
      .filter((preset) => preset.id !== this.lastLoadedPresetId
        && (preset.plugins ?? []).some((item) => !item.externalMidi));

    const total = queue.length;
    const failed: Array<{ name: string; error: string }> = [];
    let done = 0;
    let skipped = 0;
    if (total === 0) return { done, total, skipped, rssMb: 0, failed };

    const cap = Math.max(256 * 1024 * 1024, os.freemem() * 0.6);
    let averageBytes = 0;

    const rss = async (): Promise<number> => {
      try {
        return (await this.vstManager.processStats()).rssBytes ?? 0;
      } catch {
        return 0;
      }
    };

    for (const [index, preset] of queue.entries()) {
      if (token !== this.concertPrepareToken || this.concertPrepareCancelled) {
        skipped = total - index;
        break;
      }
      if (this.warmPatches.has(preset.id)) {
        done += 1;
        continue;
      }

      const before = await rss();
      if (averageBytes > 0 && before + averageBytes > cap) {
        skipped = total - index;
        break;
      }

      onProgress (index, total, preset.name);
      try {
        const staged = await this.stagePatchForLoad(preset, { reportProgress: false, allowAdopt: false });
        if (staged.activeLayerIds.size === 0)
          continue; // patch sem layer de áudio: nada para montar

        this.warmPatches.set(preset.id, {
          layerIds: [...staged.activeLayerIds],
          signature: this.patchSignature(preset),
          layerLoadMs: staged.layerLoadMs,
          restoredStateKeys: staged.restoredStateKeys,
          restoredLayers: staged.restoredLayers,
          drumsFallback: staged.drumsFallback,
        });
        for (const layerId of staged.activeLayerIds)
          void this.vstManager.keepLayerMounted(layerId, true).catch(() => undefined);
        done += 1;
        onProgress (done, total, preset.name);
      } catch (error) {
        failed.push({
          name: preset.name,
          error: error instanceof Error ? error.message : String(error),
        });
      }

      const after = await rss();
      const delta = Math.max(0, after - before);
      if (done === 1) averageBytes = delta;
      else if (done > 1) averageBytes = (averageBytes * (done - 1) + delta) / done;

      if (after > cap) {
        skipped = total - index - 1;
        break;
      }
    }

    return {
      done,
      total,
      skipped: Math.max(0, skipped),
      rssMb: Math.round((await rss()) / 1048576),
      failed,
    };
  }

  /**
   * Prepara o concert inteiro antes de liberar o palco: todo instrumento de
   * sampler (o que pesa na troca) e os bancos dos nativos, um por vez.
   *
   * A interface recebe o progresso por eventos e só libera a troca de patch no
   * fim (ou no cancelamento). A promise é aguardada por `loadPresetNow`, então
   * mesmo um carregamento pedido no meio espera os instrumentos ficarem prontos.
   */
  private beginConcertPrepare(): Promise<void> {
    const token = ++this.concertPrepareToken;
    this.concertPrepareCancelled = false;
    const run = this.runConcertPrepare(token).catch((error) => {
      // A preparação nunca pode impedir o concert de abrir: registra e segue.
      const message = error instanceof Error ? error.message : String(error);
      console.warn('[Preseter] Falha ao preparar o concert:', error);
      this.sendToRenderer('concert-prepare-done', {
        total: 0,
        done: 0,
        elapsedMs: 0,
        cacheHits: 0,
        errors: [{ name: 'Preparação do concert', error: message }],
        cache: null,
      });
      this.audioLog('concert-prepare-error', { message });
    });
    this.concertPreparePromise = run;
    void run
      .finally(() => {
        if (this.concertPrepareToken === token) this.concertPreparePromise = null;
      })
      .catch(() => undefined);
    return run;
  }

  private async runConcertPrepare(token: number): Promise<void> {
    // Concert novo: o aquecimento do anterior não serve mais.
    await this.clearWarmPatches();
    const plan = collectConcertPrepareItems(this.concertManager.getPresets(), this.soundsFolder());
    // Mesmo sem instrumentos para preparar (concert só de VST), o aquecimento
    // dos patches abaixo continua valendo.
    const total = plan.items.length;
    const startedAt = Date.now();
    const errors: Array<{ name: string; error: string }> = [];
    let done = 0;
    let cacheHits = 0;

    this.sendToRenderer('concert-prepare-start', {
      total,
      patches: plan.patchCount,
      samplers: plan.samplerPrograms,
      natives: total - plan.samplerPrograms,
    });

    try {
      await this.vstManager.reserveSamplerCache(plan.samplerFiles, plan.samplerPrograms);
    } catch (error) {
      console.warn('[Preseter] Não foi possível dimensionar o cache de samplers:', error);
    }

    // Os samplers carregam na thread de pré-carga do motor, não na thread de
    // comandos: a interface continua respondendo (e a troca de patch não fica
    // presa atrás de um piano de 1,3 s). O primeiro carregamento do Salamander
    // converte ~640 FLACs para o cache WAV; isso agora roda em paralelo dentro
    // do motor (ver `Instrument::load`).
    let cacheStatsBefore: Awaited<ReturnType<typeof this.vstManager.samplerCacheStats>> | null = null;
    try {
      cacheStatsBefore = await this.vstManager.samplerCacheStats();
    } catch {
      /* diagnóstico opcional */
    }

    if (plan.samplerPrograms > 0) {
      try {
        await this.vstManager.preloadSamplers(
          plan.items
            .filter((item): item is SamplerPrepareItem => item.kind === 'sampler')
            .map((item) => ({ path: item.path, bank: item.bank, program: item.program }))
        );
        done = await this.waitForSamplerPreload(token, total, plan.samplerPrograms);
      } catch (error) {
        console.warn('[Preseter] Falha na pré-carga dos samplers:', error);
      }
    }

    if (token !== this.concertPrepareToken || this.concertPrepareCancelled) {
      this.sendToRenderer('concert-prepare-cancelled', { done, total });
      this.audioLog('concert-prepare-cancelled', { done, total });
      return;
    }

    for (const item of plan.items) {
      if (token !== this.concertPrepareToken || this.concertPrepareCancelled) {
        this.sendToRenderer('concert-prepare-cancelled', { done, total });
        this.audioLog('concert-prepare-cancelled', { done, total });
        return;
      }

      this.sendToRenderer('concert-prepare-progress', {
        done,
        total,
        name: item.label,
        kind: item.kind,
        phase: 'loading',
      });

      try {
        if (item.kind === 'sampler') {
          // Já carregado pela pré-carga: serve para confirmar e colher o erro
          // exato de um instrumento (cache hit, ~2 ms).
          const result = await this.vstManager.prepareSampler({
            path: item.path,
            bank: item.bank,
            program: item.program,
          });
          if (!result.ok) {
            errors.push({
              name: item.label,
              error: result.error?.trim() || 'Não foi possível carregar o instrumento.',
            });
          }
        } else {
          const result = await this.vstManager.prepareNative(item.plugin);
          if (!result.ok) {
            errors.push({
              name: item.label,
              error: result.error?.trim() || 'Não foi possível preparar o instrumento.',
            });
          }
        }
      } catch (error) {
        errors.push({
          name: item.label,
          error: error instanceof Error ? error.message : String(error),
        });
      }

      // Os samplers já entraram no contador durante a pré-carga.
      if (item.kind === 'native') done += 1;
      this.sendToRenderer('concert-prepare-progress', {
        done,
        total,
        name: item.label,
        kind: item.kind,
        phase: 'done',
      });
    }

    // Aquecimento: monta os patches do concert (layers + inserts + estado) em
    // `staged` para a troca ser só um commit. É o que evita a "primeira visita"
    // lenta em cada patch — vale para qualquer instrumento.
    let warmup: {
      done: number;
      total: number;
      skipped: number;
      rssMb: number;
      failed: Array<{ name: string; error: string }>;
    } = { done: 0, total: 0, skipped: 0, rssMb: 0, failed: [] };
    try {
      warmup = await this.warmConcertPatches(token, (warmDone, warmTotal, name) => {
        this.sendToRenderer('concert-prepare-progress', {
          done,
          total,
          name,
          kind: 'patch',
          phase: 'loading',
          warmup: { done: warmDone, total: warmTotal },
        });
      });
      this.warmWholeConcert = warmup.total > 0 && warmup.skipped === 0 && warmup.done === warmup.total;
      for (const failure of warmup.failed) errors.push(failure);
    } catch (error) {
      console.warn('[Preseter] Falha no aquecimento dos patches:', error);
      errors.push({
        name: 'Aquecimento do concert',
        error: error instanceof Error ? error.message : String(error),
      });
    }

    if (token !== this.concertPrepareToken || this.concertPrepareCancelled) {
      this.sendToRenderer('concert-prepare-cancelled', { done, total });
      this.audioLog('concert-prepare-cancelled', { done, total });
      return;
    }

    let cache: Awaited<ReturnType<typeof this.vstManager.samplerCacheStats>> | null = null;
    try {
      cache = await this.vstManager.samplerCacheStats();
    } catch {
      /* diagnóstico opcional */
    }

    // Hits de cache reais: os programas que não precisaram ser lidos do zero.
    if (cache && cacheStatsBefore) {
      const misses = Math.max(0, (cache.misses ?? 0) - (cacheStatsBefore.misses ?? 0));
      cacheHits = Math.max(0, plan.samplerPrograms - misses);
    }

    if (token !== this.concertPrepareToken) return;

    const elapsedMs = Date.now() - startedAt;
    this.sendToRenderer('concert-prepare-done', {
      total,
      done,
      elapsedMs,
      cacheHits,
      errors,
      cache,
      warmup,
    });
    this.audioLog('concert-prepare', {
      total,
      done,
      elapsedMs,
      cacheHits,
      errors: errors.length,
      patches: plan.patchCount,
      warmup,
    });
  }

  /**
   * Espera a pré-carga de samplers do motor, reportando o progresso. Como ela
   * roda numa thread do próprio motor, cancelar aqui só para de esperar — o
   * instrumento continua carregando em segundo plano e a troca de patch não
   * fica presa atrás dele.
   */
  private async waitForSamplerPreload(
    token: number,
    total: number,
    expected: number
  ): Promise<number> {
    let done = 0;
    let lastProgressAt = Date.now();
    const deadline = Date.now() + 15 * 60_000;

    for (;;) {
      const status = await this.vstManager.samplerPreloadStatus().catch(() => null);
      if (status) {
        const current = Math.min(expected, status.done);
        if (current !== done) {
          done = current;
          lastProgressAt = Date.now();
          this.sendToRenderer('concert-prepare-progress', {
            done,
            total,
            name: status.current ?? '',
            kind: 'sampler',
            phase: 'loading',
          });
        }
        if (!status.running) return done;
      }

      if (token !== this.concertPrepareToken || this.concertPrepareCancelled) return done;
      if (Date.now() > deadline || Date.now() - lastProgressAt > 5 * 60_000) return done;

      await new Promise((resolve) => setTimeout(resolve, 120));
    }
  }

  /** Pasta das gravações: preferência do usuário ou Música (fallback Documentos). */
  private defaultRecordingFolder(): string {
    const configured = this.readPreferences().recordingFolder?.trim();
    if (configured) return configured;
    try {
      return app.getPath('music');
    } catch {
      return app.getPath('documents');
    }
  }

  private readPreferences(): AppPreferences {
    const defaults: AppPreferences = {
      silencePreviousPatch: false,
      pluginFolders: [],
      hiddenPluginIds: [],
      scrollSpeed: 'slow',
      soundsFolder: path.join(app.getPath('home'), 'PreseterSons'),
      recordingFormat: 'wav',
      recordingBitrate: 320,
      recordingFolder: '',
      midiInputFilters: [],
      externalMidiEnabled: false,
      computerKeyboardMidi: false,
      performanceMode: false,
      showTemplatesOnStartup: true,
      instrumentTheme: 'modern',
      scanPluginsOnStartup: false,
      samplerInterpolation: 'linear',
      language: DEFAULT_LANGUAGE,
    };
    try {
      if (!fs.existsSync(this.preferencesPath)) return defaults;
      const data: unknown = JSON.parse(fs.readFileSync(this.preferencesPath, 'utf8'));
      if (!data || typeof data !== 'object') throw new TypeError('O arquivo de preferências precisa conter um objeto.');
      const saved = data as Partial<AppPreferences>;
      return {
        ...defaults,
        ...saved,
        silencePreviousPatch: saved.silencePreviousPatch === true,
        pluginFolders: Array.isArray(saved.pluginFolders)
          ? saved.pluginFolders.filter((folder): folder is string => typeof folder === 'string' && folder.trim() !== '')
          : [],
        hiddenPluginIds: Array.isArray(saved.hiddenPluginIds)
          ? saved.hiddenPluginIds.filter((id): id is string => typeof id === 'string' && id.trim() !== '')
          : [],
        scrollSpeed: saved.scrollSpeed === 'normal' || saved.scrollSpeed === 'slower'
          ? saved.scrollSpeed
          : 'slow',
        soundsFolder: typeof saved.soundsFolder === 'string' && saved.soundsFolder.trim() !== ''
          ? saved.soundsFolder
          : defaults.soundsFolder,
        recordingFormat: saved.recordingFormat === 'mp3' || saved.recordingFormat === 'flac'
          ? saved.recordingFormat
          : 'wav',
        recordingBitrate: saved.recordingBitrate === 128
          || saved.recordingBitrate === 192
          || saved.recordingBitrate === 320
          ? saved.recordingBitrate
          : 320,
        recordingFolder: typeof saved.recordingFolder === 'string' && saved.recordingFolder.trim() !== ''
          ? saved.recordingFolder
          : '',
        midiInputFilters: Array.isArray(saved.midiInputFilters)
          ? saved.midiInputFilters
              .map((item) => sanitizeMidiInputFilter(item))
              .filter((item): item is NonNullable<typeof item> => item !== null)
          : [],
        externalMidiEnabled: saved.externalMidiEnabled === true,
        computerKeyboardMidi: saved.computerKeyboardMidi === true,
        performanceMode: saved.performanceMode === true,
        showTemplatesOnStartup: saved.showTemplatesOnStartup !== false,
        instrumentTheme: saved.instrumentTheme === 'classic' ? 'classic' : 'modern',
        scanPluginsOnStartup: saved.scanPluginsOnStartup === true,
        samplerInterpolation: saved.samplerInterpolation === 'hermite' ? 'hermite' : 'linear',
        language: normalizeLanguage(saved.language),
      };
    } catch (error) {
      console.warn('[Preseter] Preferências inválidas; usando padrões:', error);
      return defaults;
    }
  }

  private writePreferences(preferences: AppPreferences): void {
    fs.mkdirSync(path.dirname(this.preferencesPath), { recursive: true });
    fs.writeFileSync(this.preferencesPath, JSON.stringify(preferences, null, 2), 'utf8');
  }

  private updateAppStatus(): void {
    this.sendToRenderer('app-status-change', this.appStatus);
  }

  private configureMidiPermissions(): void {
    const appSession = session.defaultSession;
    const midiPermission = (permission: string) => permission === 'midi' || permission === 'midiSysex';
    appSession.setPermissionCheckHandler((webContents, permission) => {
      return midiPermission(permission) && webContents === this.window?.webContents;
    });
    appSession.setPermissionRequestHandler((webContents, permission, callback) => {
      callback(midiPermission(permission) && webContents === this.window?.webContents);
    });
  }

  private validateMidiProgramChange(program: number, channel: number): { program: number; channel: number } {
    if (!Number.isInteger(program) || program < 0 || program > 127) {
      throw new RangeError('O número do programa MIDI deve estar entre 0 e 127.');
    }
    if (!Number.isInteger(channel) || channel < 0 || channel > 15) {
      throw new RangeError('O canal MIDI deve estar entre 0 e 15.');
    }
    return { program: validateProgramNumber(program), channel };
  }

  private async activateProgramNumber(
    program: number,
    channel: number,
    bank = 0,
    deviceName?: string,
    respectSource = false
  ): Promise<boolean> {
    if (respectSource) {
      const source = this.concertManager.getState().settings.midi.programChange;
      if (source.channel !== null && source.channel !== channel) return false;
      if (source.device && source.device !== (deviceName ?? '')) return false;
    }

    const preset = this.concertManager.getPresets().find((item) => {
      if (item.programNumber !== program) return false;
      if ((item.bankNumber ?? 0) !== bank) return false;
      if (item.skipped) return false;
      if (item.setId && this.concertManager.getSet(item.setId)?.skipped) return false;
      return true;
    });

    this.appStatus.currentProgramNumber = program;
    this.appStatus.currentPresetId = preset?.id ?? null;
    if (preset) {
      await this.loadPreset(preset.id);
    }

    this.updateAppStatus();
    this.sendToRenderer('midi-program-change', { program, bank, channel, preset: preset ?? null });
    return Boolean(preset);
  }
}

// Inicializar aplicação
// Em Linux o processo de GPU do Chromium pode falhar (i915 antigo, VM, sessão
// remota, AppArmor/snap) e o app inteiro morre com "GPU process isn't usable".
// A interface do Preseter não precisa de GPU: renderiza em software por padrão.
// PRESETER_ENABLE_GPU=1 reativa a aceleração de hardware.
if (process.platform === 'linux' && process.env.PRESETER_ENABLE_GPU !== '1') {
  app.disableHardwareAcceleration();
}

// Uma segunda instância disputaria o mesmo perfil do Chromium (cache, Local
// Storage) e podia ficar sem responder; aqui só focamos a janela que já existe.
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  const mainWindow = new MainWindow();
  app.on('second-instance', () => mainWindow.focusExistingWindow());
  mainWindow.init();
}
