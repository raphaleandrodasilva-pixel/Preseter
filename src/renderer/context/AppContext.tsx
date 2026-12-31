import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import {
  Preset,
  PresetPluginAssignment,
  PresetSet,
  VstPluginInfo,
  VstScanReport,
  UiElement,
  LayoutConfig,
  AppStatus,
  AudioDeviceSnapshot,
  AudioInputSettings,
  AudioInputState,
  AudioSettingsSnapshot,
  AudioStartOptions,
  MidiThruBlock,
  PlaybackState,
  EngineMixState,
  BusMixUpdate,
  LayerMixUpdate,
  MasterMixUpdate,
  SavedAudioSettings,
  AppPreferences,
  AppLoadProgress,
  ConcertPrepareState,
  ConcertState,
  ConcertSyncPayload,
  ConcertSettings,
  ConcertStrip,
  ConcertMapping,
  ConcertTemplateSummary,
  MenuAction,
  MAX_AUX_BUSES,
  PatchMasterSettings,
  ArpSettings,
  RecordingResult,
  SEND_OFF_DB,
} from '@shared/types';
import type { EngineParameter } from '@shared/engine-protocol';
import type {
  CollectionDownloadResult,
  CollectionItemStatus,
  CollectionProgress,
} from '@shared/collection';
import type { ElectronAPI } from '../types/electron-api';
import { MidiDeviceInfo, RawMidiEvent, WebMidiService } from '../services/WebMidiService';
import { emitMidiActivity } from '../services/midi-activity';
import { ConcertHistory } from '@shared/concert-history';
import { materializeLayout, withoutLayoutGeometry } from '@shared/concert-layout';
import { suggestPatchIcon } from '@shared/patch-icons';
import { firstPlayablePreset } from '@shared/concert-navigation';

/**
 * Antes de trocar de concert (abrir, novo, fechar): o main pergunta se salva
 * as alterações pendentes. false = o usuário cancelou.
 */
const confirmDiscardChanges = async (): Promise<boolean> => {
  try {
    return (await window.electronAPI.concertConfirmDiscard?.()) !== false;
  } catch {
    return true;
  }
};

/** Foco num campo de texto: Desfazer/Refazer do menu agem na digitação. */
const isEditingText = (): boolean => {
  const active = document.activeElement;
  if (active instanceof HTMLTextAreaElement) return true;
  if (!(active instanceof HTMLInputElement)) return false;
  return ['text', 'search', 'number', 'url', 'email', ''].includes(active.type);
};
import {
  buildExternalCcMessage,
  buildExternalMidiLoadSteps,
  externalCcParameterName,
  type ExternalMidiConfig,
} from '@shared/external-midi';

/** Instantâneo do concert para o desfazer/refazer (Fase 2.5). */
interface ConcertSnapshot {
  name: string;
  tempo: number;
  sets: PresetSet[];
  settings: ConcertSettings;
  strips: ConcertStrip[];
  patches: Preset[];
  layout: LayoutConfig;
  mappings: ConcertMapping[];
}

export interface AppContextType {
  // Estado
  presets: Preset[];
  sets: PresetSet[];
  concertName: string;
  /** true depois que o concert inicial terminou de carregar. */
  concertLoaded: boolean;
  /** true quando existe um concert ativo (aberto ou criado por um template). */
  concertActive: boolean;
  /** Abre o seletor de templates (Arquivo → Novo concert). */
  openTemplatePicker: () => Promise<void>;
  /** Overlay global de carregamento de arquivo/patch. */
  loadProgress: AppLoadProgress | null;
  dismissLoadProgress: () => void;
  /** Preparação dos instrumentos do concert (bloqueia o palco até terminar). */
  concertPrepare: ConcertPrepareState | null;
  cancelConcertPrepare: () => void;
  /** Fecha o aviso de preparação concluída/cancelada. */
  dismissConcertPrepare: () => void;
  currentPreset: Preset | null;
  loadedPlugins: VstPluginInfo[];
  mixState: EngineMixState | null;
  scannedPlugins: VstPluginInfo[];
  /** Diagnóstico da última varredura de plugins. */
  vstScanReport: VstScanReport | null;
  refreshVstScanReport: () => Promise<void>;
  audioDevices: AudioDeviceSnapshot | null;
  audioSettings: SavedAudioSettings | null;
  preferences: AppPreferences | null;
  /** Mensagem quando o motor de áudio caiu (null = tudo certo). */
  engineError: string | null;
  /** Caminho do arquivo `.preseter` aberto (null = ainda não salvo). */
  concertPath: string | null;
  /** true quando há alterações não salvas no concert. */
  concertDirty: boolean;
  /** O mesmo que Arquivo › Salvar (Ctrl+S). */
  saveConcert: () => Promise<void>;
  /** O mesmo que Editar › Desfazer/Refazer (inclui o rascunho em edição). */
  undoAction: () => Promise<void>;
  redoAction: () => Promise<void>;
  /** Erro de Arquivo (abrir/salvar) do concert. */
  concertError: string | null;
  /** Configurações do concert (Concert Settings, Fase 2.4). */
  concertSettings: ConcertSettings | null;
  /** Atualiza uma seção das configurações do concert. */
  updateConcertSettings: (patch: Partial<ConcertSettings>) => void;
  /** Channel strips do concert, herdados por todos os patches (Fase 3.3). */
  concertStrips: ConcertStrip[];
  /** Substitui os channel strips do concert. */
  updateConcertStrips: (strips: ConcertStrip[]) => void;
  /** Aplica alterações a um set (channel strips do set e sobreposições). */
  updateSet: (setId: string, patch: Partial<PresetSet>) => void;
  /** Desfazer/Refazer edições do concert (Fase 2.5). */
  canUndo: boolean;
  canRedo: boolean;
  undo: () => void;
  redo: () => void;
  /** Incrementa a cada concert novo/aberto, para o shell descartar rascunhos. */
  concertRevision: number;
  /** Templates disponíveis ao criar um concert novo (Fase 2.3). */
  concertTemplates: ConcertTemplateSummary[];
  /** true quando o seletor de templates está aberto. */
  templatePickerOpen: boolean;
  /** Modal de ajuda/sobre aberto pelo menu Ajuda. */
  infoModal: 'help' | 'about' | null;
  closeInfoModal: () => void;
  /** true quando o template MIDI externo pediu para abrir o editor. */
  externalMidiSetupPending: boolean;
  clearExternalMidiSetup: () => void;
  /** Cria um concert novo a partir de um template. */
  chooseTemplate: (templateId: string) => Promise<void>;
  /** Fecha o seletor de templates sem criar nada. */
  cancelTemplatePicker: () => void;
  /** Abre um concert .preseter pela página de templates. */
  openConcertFile: () => Promise<void>;
  midiDevices: MidiDeviceInfo[];
  midiError: string | null;
  midiLastMessage: string | null;
  /** Últimas mensagens MIDI, de entrada e de saída. */
  midiMonitor: MidiMonitorEvent[];
  /** Incrementa a cada nota enviada; usado pelo LED de atividade. */
  midiOutPulse: number;
  clearMidiMonitor: () => void;
  /** Entradas MIDI que abertas com sucesso nesta sessão. */
  openMidiInputs: Set<string>;
  /** Saída MIDI atualmente selecionada para envio. */
  selectedMidiOutputId: string | null;
  /** Notas com note-on aberto vindas da entrada MIDI (Fase C) */
  activeNotes: Set<number>;
  layout: LayoutConfig | null;
  /** Atualiza o layout do concert (Fase 4.1); a persistência vai pelo concert-sync. */
  updateConcertLayout: (layout: LayoutConfig) => void;
  /** Mappings do concert/set/patch (Fase 4.6). */
  mappings: ConcertMapping[];
  updateMappings: (mappings: ConcertMapping[]) => void;
  appStatus: AppStatus;
  isPanelOpen: {
    midi: boolean;
    vst: boolean;
    presets: boolean;
  };

  // Ações de Preset
  savePreset: (preset: Preset) => Promise<boolean>;
  loadPreset: (presetId: string, options?: {
    preset?: Preset;
    layout?: LayoutConfig | null;
    mappings?: ConcertMapping[];
    sets?: PresetSet[];
    silent?: boolean;
  }) => Promise<boolean>;
  /** Atualiza o Master do Patch de um patch e mantém o patch atual em sincronia. */
  updatePatchMaster: (presetId: string, master: PatchMasterSettings) => void;
  deletePreset: (presetId: string) => Promise<boolean>;
  createPreset: (name: string, programNumber?: number, icon?: string) => Preset;
  exportPatch: (presetId: string) => Promise<boolean>;
  importPatch: () => Promise<Preset | null>;
  /** Assistente: cria um patch a partir de um modelo pronto. */
  createPatchFromModel: (category: string, name: string, setId?: string) => Promise<Preset>;
  /** Assistente: traz patches escolhidos de outro arquivo. */
  importPatchesFromFile: (filePath: string, ids: string[], setId?: string) => Promise<Preset[]>;
  exportSet: (setId: string) => Promise<boolean>;
  importSet: () => Promise<{ set: PresetSet; patches: Preset[] } | null>;

  // Ações de Concert / Sets (fase 1 visual — estado local + localStorage)
  setConcertName: (name: string) => void;
  createSet: (name?: string) => PresetSet;
  renameSet: (setId: string, name: string) => void;
  deleteSet: (setId: string) => void;
  toggleSetExpanded: (setId: string) => void;
  toggleSetSkipped: (setId: string) => void;
  reorderSets: (orderedIds: string[]) => void;
  movePresetToSet: (presetId: string, setId: string | undefined, order?: number) => Promise<boolean>;
  reorderPatchesInSet: (setId: string | undefined, orderedIds: string[]) => Promise<void>;
  togglePresetSkipped: (presetId: string) => Promise<boolean>;
  resetProgramNumbers: () => Promise<void>;

  // Ações MIDI
  listMidiDevices: () => Promise<any[]>;
  openMidiPort: (deviceId: string, type: 'input' | 'output') => Promise<boolean>;
  sendProgramChange: (program: number, channel?: number) => Promise<any>;
  sendMidiMessage: (message: number[]) => Promise<boolean>;
  /** Envia bytes para uma saída MIDI externa pelo nome da porta. */
  sendExternalMidi: (portName: string, message: number[]) => Promise<boolean>;
  /** Envia a cena completa de um timbre MIDI externo (programa + controles). */
  applyExternalMidiConfig: (config: ExternalMidiConfig) => Promise<void>;
  /**
   * Layers do patch em edição: timbres MIDI externos ainda não salvos também
   * respondem aos controles de tela e mapeamentos.
   */
  setExternalMidiDraftLayers: (plugins: PresetPluginAssignment[] | null | undefined) => void;
  /** Config do timbre MIDI externo de um layer (patch em edição ou atual). */
  findExternalMidiLayer: (layerId: string) => ExternalMidiConfig | undefined;
  /** Panic do motor: all notes off + all sound off em todos os canais. */
  enginePanic: () => Promise<boolean>;
  /** Assina mensagens MIDI brutas (MIDI Learn). Retorna unsubscribe. */
  subscribeMidiLearn: (listener: (event: RawMidiEvent) => void) => () => void;

  // Ações VST
  scanVstPlugins: () => Promise<any[]>;
  rescanVstPlugins: () => Promise<any[]>;
  /** Tira um plugin da blacklist do motor para que o próximo scan o tente. */
  unblacklistVstPlugin: (path: string) => Promise<boolean>;
  hideVstPlugin: (idOrPath: string) => Promise<boolean>;
  showVstPlugin: (idOrPath: string) => Promise<boolean>;
  hiddenPluginIds: string[];
  addVstPluginFolder: () => Promise<{ canceled: boolean; folder?: string; folders?: string[]; plugins: VstPluginInfo[] }>;
  removeVstPluginFolder: (folder: string) => Promise<{ folders: string[]; plugins: VstPluginInfo[] }>;
  loadVstPlugin: (pluginPath: string, layerId?: string, minNote?: number, maxNote?: number, pinned?: boolean, extra?: Record<string, unknown>) => Promise<VstPluginInfo | null>;
  unloadVstPlugin: (pluginId: string) => Promise<boolean>;
  setVstParameter: (pluginId: string, paramId: string, value: number, slot?: number) => Promise<boolean>;
  /** Lista os parâmetros de um layer/barrramento ou de um insert. */
  getVstParameters: (ownerId: string, slot?: number) => Promise<EngineParameter[]>;
  /** Status dos plugins/bibliotecas da coleção. */
  collectionStatus: CollectionItemStatus[];
  collectionProgress: CollectionProgress | null;
  refreshCollectionStatus: () => Promise<CollectionItemStatus[]>;
  downloadCollection: (ids: string[], force?: boolean) => Promise<CollectionDownloadResult | null>;
  cancelCollectionDownload: () => Promise<boolean>;
  openCollectionFolder: (kind?: 'sounds' | 'plugins') => Promise<boolean>;
  openCollectionInstaller: (filePath: string) => Promise<boolean>;
  /** Abre um concert pelo caminho (usado pelo concert gerado da coleção). */
  openConcertPath: (filePath: string) => Promise<boolean>;
  openVstEditor: (pluginId: string) => Promise<boolean>;
  closeVstEditor: (pluginId: string) => Promise<boolean>;
  setVstLayerRange: (layerId: string, minNote: number, maxNote: number) => Promise<boolean>;
  setVstLayerVelocity: (layerId: string, minVelocity: number, maxVelocity: number) => Promise<boolean>;
  /** Arpejador MIDI do layer (Fase 7.2). */
  setVstArp: (layerId: string, settings: ArpSettings) => Promise<boolean>;
  setAudioInput: (settings: Partial<AudioInputSettings> & { resetFeedback?: boolean }) => Promise<AudioInputState | null>;
  getAudioInputState: () => Promise<AudioInputState | null>;
  setMidiThruBlocked: (blocked: MidiThruBlock[]) => Promise<boolean>;
  setHostClock: (bpm: number, numerator: number, denominator: number, playing: boolean) => Promise<boolean>;
  setMetronome: (enabled: boolean, volumeDb: number, accentFirstBeat: boolean) => Promise<boolean>;
  startRecording: () => Promise<RecordingResult>;
  stopRecording: () => Promise<RecordingResult>;
  loadPlayback: () => Promise<PlaybackState | null>;
  playPlayback: () => Promise<PlaybackState | null>;
  stopPlayback: () => Promise<PlaybackState | null>;
  getPlaybackState: () => Promise<PlaybackState | null>;
  setPanLaw: (db: number, compensated: boolean) => Promise<boolean>;
  setVstLayerMix: (layerId: string, update: LayerMixUpdate) => Promise<boolean>;
  setVstMasterMix: (update: MasterMixUpdate) => Promise<boolean>;
  /** Altera um barramento Aux/Output do concert (Fase 3.2). */
  setVstBusMix: (bus: string, update: BusMixUpdate) => Promise<boolean>;
  /** Nível (dB) do send de um layer para um Aux (Fase 3.2). */
  setVstSend: (layerId: string, aux: number, levelDb: number) => Promise<boolean>;
  /** Nível (dB) do send do bus do patch para um Aux (Master do Patch como bus). */
  setVstPatchSend: (aux: number, levelDb: number) => Promise<boolean>;
  /** Nível (dB) do send do layer para o bus do patch (Master do Patch como bus). */
  setVstLayerPatchSend: (layerId: string, levelDb: number) => Promise<boolean>;
  /** Saída (Output 1..4) do channel strip de um layer (Fase 3.2). */
  setVstLayerOutput: (layerId: string, output: number) => Promise<boolean>;
  /** `rescan` varre os drivers de áudio de novo (ao abrir as configurações). */
  refreshAudioSettings: (rescan?: boolean) => Promise<void>;
  startAudio: (options: AudioStartOptions) => Promise<AudioSettingsSnapshot | null>;
  stopAudio: () => Promise<boolean>;
  updatePreferences: (update: Partial<AppPreferences>) => Promise<AppPreferences | null>;

  // Ações de Layout/UI
  addUIElement: (element: UiElement) => void;
  updateUIElement: (element: UiElement) => void;
  removeUIElement: (id: string) => void;
  setLayout: (layout: LayoutConfig) => void;

  // Ações de App
  /**
   * Quando definido, o "Salvar" do menu nativo (Ctrl+S) salva o patch em vez
   * do concert. O handler retorna true se tratou o salvamento.
   */
  setPatchSaveHandler: (handler: (() => boolean) | null) => void;
  /**
   * Quando definido, Desfazer/Refazer do menu (Ctrl+Z / Ctrl+Shift+Z) agem no
   * patch em edição no Layout. Cada função retorna true se tratou a ação.
   */
  setDraftUndoHandler: (handler: { undo: () => boolean; redo: () => boolean } | null) => void;
  togglePanel: (panel: keyof AppContextType['isPanelOpen']) => void;
  setAppStatus: (status: Partial<AppStatus>) => Promise<AppStatus>;
  sendMidiNote: (note: number, velocity: number, channel: number) => void;
  sendControlChange: (cc: number, value: number, channel: number) => void;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

/** Igual ao `useAppContext`, mas devolve undefined fora do provider (componentes reaproveitáveis). */
export const useOptionalAppContext = (): AppContextType | undefined => useContext(AppContext);

export const useAppContext = (): AppContextType => {
  const context = useContext(AppContext);
  if (!context) throw new Error('useAppContext must be used within AppProvider');
  return context;
};

const MIDI_NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

function midiNoteLabel(note: number): string {
  return `${MIDI_NOTE_NAMES[note % 12]}${Math.floor(note / 12) - 1}`;
}

function formatMidiEvent(event: RawMidiEvent): string {
  const channel = event.channel + 1;
  switch (event.kind) {
    case 'note':
      return event.value === 0
        ? `Note Off ${midiNoteLabel(event.number)} · canal ${channel}`
        : `Note On ${midiNoteLabel(event.number)} · vel ${event.value} · canal ${channel}`;
    case 'cc':
      return `CC ${event.number} = ${event.value} · canal ${channel}`;
    case 'pitch':
      return `Pitch Bend ${event.value} · canal ${channel}`;
    case 'aftertouch':
      return `Aftertouch ${event.number} = ${event.value} · canal ${channel}`;
    case 'pc':
      return `Program Change ${event.number} · banco ${event.value} · canal ${channel}`;
    default:
      return 'Mensagem MIDI';
  }
}

/** Converte um evento do Web MIDI nos bytes crus que o motor entende. */
function rawMidiToBytes(event: RawMidiEvent): number[] | null {
  const channel = event.channel & 0x0f;
  switch (event.kind) {
    case 'note':
      return event.value === 0
        ? [0x80 | channel, event.number & 0x7f, 0]
        : [0x90 | channel, event.number & 0x7f, event.value & 0x7f];
    case 'cc':
      return [0xb0 | channel, event.number & 0x7f, event.value & 0x7f];
    case 'pitch': {
      const value = Math.max(0, Math.min(16383, event.value));
      return [0xe0 | channel, value & 0x7f, (value >> 7) & 0x7f];
    }
    case 'aftertouch':
      return event.poly
        ? [0xa0 | channel, event.number & 0x7f, event.value & 0x7f]
        : [0xd0 | channel, event.value & 0x7f];
    case 'pc':
      // Program Change já aciona a troca de patch; não reenvia ao plugin.
      return null;
    default:
      return null;
  }
}

/** Evento exibido no monitor MIDI (entrada ou saída). */
export interface MidiMonitorEvent {
  id: string;
  direction: 'in' | 'out';
  portName: string;
  summary: string;
  bytes: number[];
  at: number;
}

function formatMidiBytes(bytes: number[]): string {
  const hex = bytes.map((byte) => byte.toString(16).padStart(2, '0').toUpperCase()).join(' ');
  if (bytes.length === 0) return 'Mensagem MIDI';

  const status = bytes[0];
  const type = status & 0xf0;
  const channel = (status & 0x0f) + 1;

  if (type === 0x90 && bytes[2] > 0) {
    return `Note On ${midiNoteLabel(bytes[1])} · vel ${bytes[2]} · canal ${channel} · ${hex}`;
  }
  if (type === 0x80 || (type === 0x90 && bytes[2] === 0)) {
    return `Note Off ${midiNoteLabel(bytes[1])} · canal ${channel} · ${hex}`;
  }
  if (type === 0xb0) return `CC ${bytes[1]} = ${bytes[2]} · canal ${channel} · ${hex}`;
  if (type === 0xc0) return `Program Change ${bytes[1]} · canal ${channel} · ${hex}`;
  if (type === 0xe0) {
    return `Pitch Bend ${(bytes[2] << 7) | bytes[1]} · canal ${channel} · ${hex}`;
  }
  if (status === 0xf0) return `SysEx · ${hex}`;
  return hex;
}

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [midiError, setMidiError] = useState<string | null>(null);
  const [midiLastMessage, setMidiLastMessage] = useState<string | null>(null);
  const [midiMonitor, setMidiMonitor] = useState<MidiMonitorEvent[]>([]);
  const [midiOutPulse, setMidiOutPulse] = useState(0);

  const pushMidiMonitor = useCallback((entry: Omit<MidiMonitorEvent, 'id' | 'at'>) => {
    const event: MidiMonitorEvent = {
      ...entry,
      id: `midi_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      at: Date.now(),
    };
    setMidiMonitor((previous) => [...previous.slice(-49), event]);
    setMidiLastMessage(event.summary);
    emitMidiActivity({
      direction: event.direction,
      portName: event.portName,
      summary: event.summary,
      bytes: event.bytes,
      at: event.at,
    });
    if (event.direction === 'out') {
      setMidiOutPulse((value) => value + 1);
    }
  }, []);

  const clearMidiMonitor = useCallback(() => {
    setMidiMonitor([]);
    setMidiLastMessage(null);
  }, []);

  const webMidi = useRef<WebMidiService | null>(null);
  if (!webMidi.current) {
    webMidi.current = new WebMidiService(
      (program, channel, bank, deviceName) => {
        const portName = deviceName || 'MIDI In';
        pushMidiMonitor({
          direction: 'in',
          portName,
          summary: `Program Change ${program}${bank ? ` · banco ${bank}` : ''} · canal ${channel + 1}`,
          bytes: [0xc0 | (channel & 0x0f), program & 0x7f],
        });
        void window.electronAPI.midiInputProgramChange(program, channel, bank, deviceName)
          .then(() => setMidiError(null))
          .catch((error: unknown) => {
            setMidiError(error instanceof Error ? error.message : 'Falha ao ativar o preset MIDI.');
          });
      },
      setMidiError
    );
  }
  const [presets, setPresets] = useState<Preset[]>([]);
  const presetsRef = useRef(presets);
  /** Patch cujo carregamento pedimos agora; usado para a cena MIDI externa. */
  const pendingExternalPresetRef = useRef<Preset | null>(null);
  const [sets, setSets] = useState<PresetSet[]>([]);
  const [concertName, setConcertNameState] = useState<string>('Meu Concert');
  const [concertLoaded, setConcertLoaded] = useState(false);
  /** Falso depois de fechar o arquivo, até abrir ou criar um concert. */
  const [concertActive, setConcertActive] = useState(false);
  const [loadProgress, setLoadProgress] = useState<AppLoadProgress | null>(null);
  const [concertPrepare, setConcertPrepare] = useState<ConcertPrepareState | null>(null);
  const [concertPath, setConcertPath] = useState<string | null>(null);
  const [concertDirty, setConcertDirty] = useState(false);
  const [concertError, setConcertError] = useState<string | null>(null);
  const [concertSettings, setConcertSettings] = useState<ConcertSettings | null>(null);
  const [concertStrips, setConcertStrips] = useState<ConcertStrip[]>([]);
  const [concertMappings, setConcertMappings] = useState<ConcertMapping[]>([]);
  const [concertRevision, setConcertRevision] = useState(0);
  const [concertTemplates, setConcertTemplates] = useState<ConcertTemplateSummary[]>([]);
  const [templatePickerOpen, setTemplatePickerOpen] = useState(false);
  const [infoModal, setInfoModal] = useState<'help' | 'about' | null>(null);
  const [externalMidiSetupPending, setExternalMidiSetupPending] = useState(false);
  /** true depois que o estado do concert foi carregado do main (libera o sync). */
  const concertReady = useRef(false);
  /** Garante que o concert inicial seja carregado uma única vez. */
  const concertInitialized = useRef(false);
  /** Última ação do menu nativo, lida pelo listener (sem closure velha). */
  const menuHandlerRef = useRef<(action: MenuAction) => void>(() => undefined);
  /** Sobrescreve o "Salvar" do menu (Ctrl+S) para salvar o patch no Layout. */
  const patchSaveHandlerRef = useRef<(() => boolean) | null>(null);
  const setPatchSaveHandler = useCallback((handler: (() => boolean) | null) => {
    patchSaveHandlerRef.current = handler;
  }, []);
  const draftUndoHandlerRef = useRef<{ undo: () => boolean; redo: () => boolean } | null>(null);
  const setDraftUndoHandler = useCallback((handler: { undo: () => boolean; redo: () => boolean } | null) => {
    draftUndoHandlerRef.current = handler;
  }, []);
  const [activeNotes, setActiveNotes] = useState<Set<number>>(new Set());
  const [currentPreset, setCurrentPreset] = useState<Preset | null>(null);
  const currentPresetRef = useRef(currentPreset);
  currentPresetRef.current = currentPreset;
  const [loadedPlugins, setLoadedPlugins] = useState<VstPluginInfo[]>([]);
  const [mixState, setMixState] = useState<EngineMixState | null>(null);
  const [scannedPlugins, setScannedPlugins] = useState<VstPluginInfo[]>([]);
  const [vstScanReport, setVstScanReport] = useState<VstScanReport | null>(null);
  const [collectionStatus, setCollectionStatus] = useState<CollectionItemStatus[]>([]);
  const [collectionProgress, setCollectionProgress] = useState<CollectionProgress | null>(null);
  const [audioDevices, setAudioDevices] = useState<AudioDeviceSnapshot | null>(null);
  const [audioSettings, setAudioSettings] = useState<SavedAudioSettings | null>(null);
  const [preferences, setPreferences] = useState<AppPreferences | null>(null);
  // Filtros de entrada MIDI por dispositivo: valem também no Web MIDI
  // (MIDI learn, mapeamentos e timbres externos) — o motor recebe via IPC.
  useEffect(() => {
    webMidi.current?.setInputFilters(preferences?.midiInputFilters ?? []);
  }, [preferences?.midiInputFilters]);
  const [engineError, setEngineError] = useState<string | null>(null);
  const [midiDevices, setMidiDevices] = useState<MidiDeviceInfo[]>([]);
  const [openMidiInputs, setOpenMidiInputs] = useState<Set<string>>(() => new Set());
  const [selectedMidiOutputId, setSelectedMidiOutputId] = useState<string | null>(null);
  const [layout, setLayoutState] = useState<LayoutConfig | null>(null);
  const [appStatus, setAppStatus] = useState<AppStatus>({
    isPlaying: false,
    currentPresetId: null,
    currentProgramNumber: 0,
    tempo: 120,
    isMetronomeOn: false,
  });
  const [openPanels, setOpenPanels] = useState({
    midi: false,
    vst: false,
    presets: false,
  });

  /** Envia bytes para uma porta MIDI externa; só age com o recurso ligado. */
  const sendExternalMidi = useCallback(async (portName: string, message: number[]): Promise<boolean> => {
    if (!preferences?.externalMidiEnabled) return false;
    const service = webMidi.current;
    if (!service || !portName.trim()) return false;
    try {
      const sent = await service.sendToPortName(portName, message);
      if (sent) {
        pushMidiMonitor({
          direction: 'out',
          portName,
          summary: formatMidiBytes(message),
          bytes: message,
        });
      }
      return sent;
    } catch (error) {
      console.warn('[Preseter] Falha ao enviar MIDI externo:', error);
      return false;
    }
  }, [preferences?.externalMidiEnabled, pushMidiMonitor]);

  /**
   * Roteia notas e performance do teclado para os timbres MIDI externos do
   * patch atual. Só envia para timbres com `receiveNotes` ligado.
   */
  const sendToExternalTimbres = useCallback(async (
    message: number[],
    /** true quando a mensagem já foi para a saída MIDI selecionada. */
    alreadySentToSelected = false
  ): Promise<void> => {
    if (!preferences?.externalMidiEnabled || message.length === 0) return;
    const preset = currentPresetRef.current;
    if (!preset) return;

    const status = message[0];
    const type = status & 0xf0;
    const sourceChannel = status & 0x0f;
    const isNoteOn = type === 0x90 && message.length >= 3 && message[2] > 0;
    const isNoteOff = type === 0x80 || (type === 0x90 && message.length >= 3 && message[2] === 0);
    const isPitch = type === 0xe0 && message.length >= 3;
    const isAftertouch = (type === 0xd0 || type === 0xa0) && message.length >= 2;
    const isSustain = type === 0xb0 && message.length >= 3 && message[1] === 64;
    if (!isNoteOn && !isNoteOff && !isPitch && !isAftertouch && !isSustain) return;

    const selectedName = webMidi.current?.selectedOutputName();
    for (const assignment of preset.plugins ?? []) {
      const config = assignment.externalMidi;
      if (!config || config.enabled === false || config.receiveNotes === false) continue;
      if (
        alreadySentToSelected &&
        selectedName &&
        config.portName === selectedName &&
        config.channel === sourceChannel
      ) {
        continue;
      }

      const channel = config.channel & 0x0f;
      let outgoing: number[] | null = null;

      if (isNoteOn || isNoteOff) {
        const note = message[1] & 0x7f;
        const velocity = message[2] & 0x7f;
        if (note < (assignment.minNote ?? 0) || note > (assignment.maxNote ?? 127)) continue;
        if (isNoteOn) {
          const minVelocity = assignment.velocityMin ?? 1;
          const maxVelocity = assignment.velocityMax ?? 127;
          if (velocity < minVelocity || velocity > maxVelocity) continue;
        }
        outgoing = [
          (isNoteOn ? 0x90 : 0x80) | channel,
          note,
          isNoteOn ? velocity : 0,
        ];
      } else if (isPitch) {
        outgoing = [0xe0 | channel, message[1] & 0x7f, message[2] & 0x7f];
      } else if (isAftertouch) {
        outgoing = [type | channel, ...message.slice(1)];
      } else if (isSustain) {
        outgoing = [0xb0 | channel, 64, message[2] & 0x7f];
      }

      if (outgoing) await sendExternalMidi(config.portName, outgoing);
    }
  }, [preferences?.externalMidiEnabled, sendExternalMidi]);

  /** Envia programa + controles de um timbre MIDI externo. */
  const applyExternalMidiConfig = useCallback(async (config: ExternalMidiConfig): Promise<void> => {
    if (!preferences?.externalMidiEnabled) return;
    const steps = buildExternalMidiLoadSteps(config);
    for (const step of steps) {
      await sendExternalMidi(config.portName, step.bytes);
      if (step.delayMs) {
        await new Promise<void>((resolve) => {
          window.setTimeout(resolve, step.delayMs);
        });
      }
    }
  }, [preferences?.externalMidiEnabled, sendExternalMidi]);

  /** Aplica a cena MIDI de um patch sem bloquear o carregamento. */
  const applyExternalMidiForPreset = useCallback(async (preset: Preset | null | undefined): Promise<void> => {
    if (!preset || !preferences?.externalMidiEnabled) return;
    for (const assignment of preset.plugins ?? []) {
      const config = assignment.externalMidi;
      if (config) await applyExternalMidiConfig(config);
    }
  }, [preferences?.externalMidiEnabled, applyExternalMidiConfig]);

  const externalDraftLayersRef = useRef<PresetPluginAssignment[]>([]);
  const setExternalMidiDraftLayers = useCallback((plugins: PresetPluginAssignment[] | null | undefined) => {
    externalDraftLayersRef.current = plugins ?? [];
  }, []);
  const findExternalMidiLayer = useCallback((layerId: string): ExternalMidiConfig | undefined => {
    for (const list of [externalDraftLayersRef.current, currentPresetRef.current?.plugins ?? []]) {
      const found = list.find((assignment) => assignment.layerId === layerId && assignment.externalMidi);
      if (found) return found.externalMidi;
    }
    return undefined;
  }, []);

  const applyExternalMidiRef = useRef(applyExternalMidiForPreset);
  useEffect(() => {
    applyExternalMidiRef.current = applyExternalMidiForPreset;
  }, [applyExternalMidiForPreset]);

  /** Materializa o layout de um patch com o layout/mappings/set atuais. */
  const materializePatchLayout = useCallback((
    patch: Preset,
    layoutOverride?: LayoutConfig | null,
    mappingsOverride?: ConcertMapping[],
    setsOverride?: PresetSet[]
  ) => {
    const setList = setsOverride ?? sets;
    const set = patch.setId ? setList.find((item) => item.id === patch.setId) : undefined;
    return materializeLayout(
      layoutOverride ?? layout,
      patch,
      mappingsOverride ?? concertMappings,
      set
    );
  }, [layout, concertMappings, sets]);

  /** Aplica no renderer o estado do concert vindo do main. */
  const applyConcertState = useCallback((
    state: ConcertState,
    options: { active?: boolean } = {}
  ) => {
    setConcertActive(
      options.active ?? (Boolean(state.path) || state.patches.length > 0 || state.sets.length > 0)
    );
    // Outro concert: não deixa o patch do concert anterior selecionado.
    setCurrentPreset(null);
    setPresets(state.patches.map((preset) => ({
      ...preset,
      layout: materializePatchLayout(preset, state.layout, state.mappings, state.sets),
    })));
    setSets(state.sets);
    setConcertNameState(state.name);
    setConcertPath(state.path);
    setConcertDirty(state.dirty);
    setLayoutState(state.layout);
    setConcertSettings(state.settings);
    setConcertStrips(state.strips ?? []);
    setConcertMappings(state.mappings ?? []);
    setAppStatus((prev) => ({ ...prev, tempo: state.tempo, currentPresetId: null, currentProgramNumber: 0 }));
    setConcertRevision((revision) => revision + 1);
    setConcertLoaded(true);
  }, [materializePatchLayout]);

  /** Lê os dados do modelo antigo (localStorage) para a migração da Fase 2. */
  const readLegacyConcert = (): { sets?: PresetSet[]; name?: string } => {
    try {
      const rawSets = localStorage.getItem('preseter.sets.v1');
      const name = localStorage.getItem('preseter.concertName.v1') ?? undefined;
      return { sets: rawSets ? (JSON.parse(rawSets) as PresetSet[]) : undefined, name };
    } catch {
      return {};
    }
  };

  // Carregar dados iniciais (concert + estado do motor)
  useEffect(() => {
    if (concertInitialized.current) return;
    concertInitialized.current = true;
    const withTimeout = <T,>(promise: Promise<T>, fallback: T, ms: number): Promise<T> =>
      Promise.race([
        promise.catch(() => fallback),
        new Promise<T>((resolve) => setTimeout(() => resolve(fallback), ms)),
      ]);

    const loadData = async () => {
      try {
        window.electronAPI.startupProgress(25, 'Lendo preferências…');
        const prefs = await withTimeout(window.electronAPI.preferencesGet(), null, 3000);
        window.electronAPI.startupProgress(35, 'Carregando concert…');
        const concert = await window.electronAPI.concertInit(readLegacyConcert());
        window.electronAPI.startupProgress(45, 'Carregando instrumentos…');
        const loaded = await withTimeout(window.electronAPI.vstLoaded(), [], 3000);
        window.electronAPI.startupProgress(55, 'Aplicando concert…');
        applyConcertState(concert);
        setLoadedPlugins(loaded ?? []);
        if (prefs) setPreferences(prefs);
        try {
          window.electronAPI.startupProgress(70, 'Preparando página inicial…');
          const templates = await withTimeout(window.electronAPI.concertTemplates(), [], 3000);
          setConcertTemplates(templates ?? []);
        } catch (error) {
          console.warn('[Preseter] Não foi possível listar os templates:', error);
        }
        // A opção em Configurações decide se o app entra pelos templates.
        if (prefs?.showTemplatesOnStartup !== false) {
          setTemplatePickerOpen(true);
        }
        concertReady.current = true;
        window.electronAPI.startupProgress(95, 'Finalizando…');
        // Áudio não bloqueia o boot: a interface abre e o estado chega depois.
        void withTimeout(window.electronAPI.audioSettingsGet(), null, 6000).then((audio) => {
          if (!audio) return;
          setAudioDevices(audio.devices);
          setAudioSettings(audio.settings);
        });
      } catch (error) {
        setMidiError(error instanceof Error ? error.message : 'Falha ao iniciar os serviços do Preseter.');
      } finally {
        window.electronAPI.startupReady();
        // Só avisa que pode mostrar a janela depois de dois frames: o primeiro
        // garante que o React já desenhou, o segundo que o compositor pintou.
        requestAnimationFrame(() => {
          requestAnimationFrame(() => window.electronAPI.startupPainted());
        });
      }
    };
    void loadData();
  }, [applyConcertState]);

  useEffect(() => {
    presetsRef.current = presets;
  }, [presets]);

  // Notas ativas da entrada MIDI (acende o teclado na tela)
  useEffect(() => {
    const service = webMidi.current;
    if (!service) return;
    return service.onRawMessage((event) => {
      if (event.kind !== 'note') return;
      setActiveNotes((prev) => {
        const next = new Set(prev);
        if (event.value > 0) next.add(event.number);
        else next.delete(event.number);
        return next;
      });
    });
  }, []);

  // Escutar eventos do main process
  useEffect(() => {
    window.electronAPI.onPresetList((list) => {
      setPresets(list);
    });

    window.electronAPI.onPresetLoaded((data) => {
      const pending = pendingExternalPresetRef.current;
      const preset = pending?.id === data.presetId
        ? pending
        : presetsRef.current.find((item) => item.id === data.presetId) || null;
      pendingExternalPresetRef.current = null;
      setCurrentPreset(preset);
      setAppStatus((prev) => ({
        ...prev,
        currentPresetId: data.presetId,
        currentProgramNumber: data.programNumber,
      }));
      void applyExternalMidiRef.current(preset);
    });

    window.electronAPI.onAppStatusChange((status) => {
      setAppStatus(status);
    });

    window.electronAPI.onLayoutChange((newLayout) => {
      setLayoutState(newLayout);
    });

    window.electronAPI.onPluginLoaded((plugin) => {
      setLoadedPlugins((prev) => {
        const layerId = plugin.layerId ?? plugin.id;
        const next = prev.filter((item) => (item.layerId ?? item.id) !== layerId);
        return [...next, plugin];
      });
    });

    // Troca de programa nativa: evento pequeno, sem os 1318 nomes do Zyn.
    window.electronAPI.onPluginProgram((update) => {
      setLoadedPlugins((prev) => prev.map((plugin) =>
        (plugin.layerId ?? plugin.id) === update.layerId
          ? { ...plugin, program: update.program }
          : plugin
      ));
    });

    window.electronAPI.onPluginUnloaded((pluginId) => {
      setLoadedPlugins((prev) => prev.filter((p) => (p.layerId ?? p.id) !== pluginId));
    });

    // O main já escaneia os VSTs no startup; aqui sincronizamos a lista
    // inicial e acompanhamos o resultado do scan em andamento.
    window.electronAPI.onVstScanned((plugins) => {
      if (Array.isArray(plugins)) setScannedPlugins(plugins);
      void window.electronAPI.vstScanReport().then(setVstScanReport).catch(() => undefined);
    });
    window.electronAPI.onPresetLoadProgress((data) => {
      setLoadProgress((previous) => {
        if (!previous?.active) return previous;
        const total = data.total || previous.total || 1;
        const current = data.current || previous.current || 0;
        const percent = Math.min(92, 10 + Math.round((current / Math.max(1, total)) * 80));
        const layer = data.name ? ` — ${data.name}` : '';
        return {
          ...previous,
          current,
          total,
          percent,
          detail: `Carregando layer ${current}/${total}${layer}`,
        };
      });
    });

    // Preparação do concert: barra bloqueante até todos os instrumentos estarem
    // prontos. O main só libera o palco depois disso (ou do cancelamento).
    window.electronAPI.onConcertPrepareStart((data) => {
      setLoadProgress(null);
      setConcertPrepare({
        total: data.total,
        done: 0,
        patches: data.patches,
        samplers: data.samplers,
        natives: data.natives,
        currentName: '',
        phase: 'loading',
        startedAt: Date.now(),
        finished: false,
        cancelled: false,
        elapsedMs: 0,
        cacheHits: 0,
        errors: [],
      });
    });
    window.electronAPI.onConcertPrepareProgress((data) => {
      setConcertPrepare((previous) => previous
        ? {
            ...previous,
            done: data.done,
            total: data.total,
            currentName: data.name,
            phase: data.phase,
            elapsedMs: Date.now() - previous.startedAt,
            ...(data.warmup
              ? { warmupDone: data.warmup.done, warmupTotal: data.warmup.total }
              : {}),
          }
        : previous);
    });
    window.electronAPI.onConcertPrepareDone((data) => {
      setConcertPrepare((previous) => previous
        ? {
            ...previous,
            done: data.done,
            total: data.total,
            currentName: '',
            phase: 'done',
            finished: true,
            cancelled: false,
            elapsedMs: data.elapsedMs,
            cacheHits: data.cacheHits,
            errors: data.errors ?? [],
            ...(data.warmup
              ? {
                  warmupDone: data.warmup.done,
                  warmupTotal: data.warmup.total,
                  warmupSkipped: data.warmup.skipped,
                  warmupRssMb: data.warmup.rssMb,
                }
              : {}),
          }
        : previous);
    });
    window.electronAPI.onConcertPrepareCancelled((data) => {
      setConcertPrepare((previous) => previous
        ? {
            ...previous,
            done: data.done,
            total: data.total,
            currentName: '',
            phase: 'done',
            finished: true,
            cancelled: true,
            elapsedMs: Date.now() - previous.startedAt,
          }
        : previous);
    });
    void window.electronAPI.vstList()
      .then((plugins) => {
        if (Array.isArray(plugins) && plugins.length > 0) setScannedPlugins(plugins);
      })
      .catch(() => {
        // O evento vst-scanned continua sendo a fonte quando o scan terminar.
      });
    void window.electronAPI.vstScanReport().then(setVstScanReport).catch(() => undefined);

    window.electronAPI.onParameterChanged((data) => {
      // Atualizar parâmetro visual
      setLoadedPlugins((prev) =>
        prev.map((plugin) => {
          if ((plugin.layerId ?? plugin.id) !== (data.layerId ?? data.pluginId)) return plugin;
          return {
            ...plugin,
            parameters: plugin.parameters.map((p) =>
              p.id === data.paramId
                ? { ...p, value: data.value }
                : p
            ),
          };
        })
      );
    });

    window.electronAPI.onCollectionProgress((progress) => {
      if (!progress?.item?.id) return;
      setCollectionProgress(progress);
      setCollectionStatus((previous) => {
        const exists = previous.some((item) => item.id === progress.item.id);
        return exists
          ? previous.map((item) => (item.id === progress.item.id ? progress.item : item))
          : [...previous, progress.item];
      });
    });

    window.electronAPI.onEngineCrashed((data) => {
      setEngineError(data?.message ?? 'O motor de áudio encerrou.');
    });

    window.electronAPI.onEngineRecovered(() => {
      setEngineError(null);
      void (async () => {
        try {
          const [loaded, mix] = await Promise.all([
            window.electronAPI.vstLoaded(),
            window.electronAPI.vstMixGet(),
          ]);
          setLoadedPlugins(loaded);
          setMixState(mix);
        } catch {
          /* a UI também se atualiza pelos eventos plugin-loaded/plugin-unloaded */
        }
      })();
    });
  }, []);

  // Layout/mappings do concert mudaram (edição, undo ou abertura): reaplica nos patches.
  useEffect(() => {
    if (!layout) return;
    setPresets((previous) => previous.map((preset) => ({
      ...preset,
      layout: materializePatchLayout(preset),
    })));
    setCurrentPreset((previous) => (previous
      ? { ...previous, layout: materializePatchLayout(previous) }
      : previous));
  }, [layout, concertMappings, sets, materializePatchLayout]);

  // === Preset Actions ===
  const savePreset = useCallback(async (preset: Preset): Promise<boolean> => {
    const stored = withoutLayoutGeometry(preset);
    const result = await window.electronAPI.presetSave(stored);
    if (result) {
      const savedPatch: Preset = { ...stored, layout: materializePatchLayout(stored) };
      setPresets((prev) => {
        const existing = prev.findIndex((p) => p.id === savedPatch.id);
        if (existing !== -1) {
          const newPresets = [...prev];
          newPresets[existing] = savedPatch;
          return newPresets;
        }
        return [...prev, savedPatch];
      });
      setCurrentPreset((current) => (current?.id === savedPatch.id ? savedPatch : current));
    }
    return result;
  }, [materializePatchLayout]);

  const loadPreset = useCallback(async (
    presetId: string,
    options: {
      preset?: Preset;
      layout?: LayoutConfig | null;
      mappings?: ConcertMapping[];
      sets?: PresetSet[];
      /** Em performance, troca o patch sem mostrar o cartão de carregamento. */
      silent?: boolean;
    } = {}
  ): Promise<boolean> => {
    const targetPreset = options.preset ?? presets.find((p) => p.id === presetId);
    // Seleciona o patch na interface antes de carregar os plugins: se um plugin
    // faltar, o patch continua visível/editável em vez de parecer "concert vazio".
    if (targetPreset) {
      const selected = {
        ...targetPreset,
        layout: materializePatchLayout(
          targetPreset,
          options.layout,
          options.mappings,
          options.sets
        ),
      };
      setCurrentPreset(selected);
      setLayoutState((previous) => previous ?? selected.layout);
      setAppStatus((prev) => ({
        ...prev,
        currentPresetId: presetId,
        currentProgramNumber: targetPreset.programNumber,
      }));
      void window.electronAPI.appStatusChange({
        currentPresetId: presetId,
        currentProgramNumber: targetPreset.programNumber,
      });
    }
    if (!options.silent) {
      setLoadProgress({
        active: true,
        title: 'Carregando patch',
        detail: targetPreset?.name ?? 'Lendo instrumentos…',
        current: 0,
        total: targetPreset?.plugins?.length ?? 0,
        percent: 3,
      });
    }
    pendingExternalPresetRef.current = targetPreset ?? null;
    let result: boolean;
    try {
      result = await window.electronAPI.presetLoad(presetId);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Falha ao carregar o preset.';
      setMidiError(message);
      if (!options.silent) {
        setLoadProgress({
          active: true,
          title: 'Falha ao carregar o patch',
          detail: targetPreset?.name,
          error: message,
          percent: 0,
        });
      }
      // Repassa a mensagem real para a tela em vez de só "não foi possível carregar".
      throw error;
    }
    if (result) {
      setLoadProgress((previous) => previous ? { ...previous, percent: 92, detail: 'Finalizando patch…' } : previous);
      setLoadedPlugins(await window.electronAPI.vstLoaded());
      try {
        setMixState(await window.electronAPI.vstMixGet());
      } catch (error) {
        setMidiError(error instanceof Error ? error.message : 'Falha ao carregar a mixagem do patch.');
      }
      try {
        const audio = await window.electronAPI.audioSettingsGet();
        setAudioDevices(audio.devices);
        setAudioSettings(audio.settings);
      } catch (error) {
        setMidiError(error instanceof Error ? error.message : 'Falha ao atualizar o estado de áudio.');
      }
      if (targetPreset) {
        const materialized = {
          ...targetPreset,
          layout: materializePatchLayout(
            targetPreset,
            options.layout,
            options.mappings,
            options.sets
          ),
        };
        setCurrentPreset(materialized);
        setLayoutState((previous) => previous ?? materialized.layout);
        // O processo principal devolve o status inteiro a cada mudança (ex.: o
        // tempo). Sem o patch atual lá, a resposta voltava com o patch velho e
        // o visor mostrava "001" e o BPM do patch deixava de valer.
        const status: Partial<AppStatus> = {
          currentPresetId: presetId,
          currentProgramNumber: targetPreset.programNumber,
          ...(targetPreset.changeTempoOnSelect ? { tempo: targetPreset.layout.tempo } : {}),
        };
        setAppStatus((prev) => ({ ...prev, ...status }));
        void window.electronAPI.appStatusChange(status);
      }
    }
    setLoadProgress(null);
    return result;
  }, [presets, materializePatchLayout]);

  const dismissLoadProgress = useCallback(() => setLoadProgress(null), []);

  const cancelConcertPrepare = useCallback(() => {
    void window.electronAPI.concertPrepareCancel();
  }, []);

  const dismissConcertPrepare = useCallback(() => setConcertPrepare(null), []);

  // Preparação concluída sem avisos: some sozinha depois de mostrar 100%.
  useEffect(() => {
    if (!concertPrepare?.finished || concertPrepare.cancelled || concertPrepare.errors.length > 0) {
      return undefined;
    }
    const timer = setTimeout(() => setConcertPrepare(null), 900);
    return () => clearTimeout(timer);
  }, [concertPrepare]);

  const openConcertState = useCallback(async (state: ConcertState): Promise<void> => {
    // Concert aberto (menu Arquivo, recentes, template): a tela de templates sai.
    setTemplatePickerOpen(false);
    setLoadProgress({
      active: true,
      title: 'Abrindo concert',
      detail: state.name,
      percent: 20,
      current: 0,
      total: Math.max(1, state.patches.length),
    });
    applyConcertState(state);
    if (state.patches.length === 0) {
      setCurrentPreset(null);
      setLoadedPlugins([]);
      try {
        setMixState(await window.electronAPI.vstMixGet());
      } catch {
        /* sem mixer disponível */
      }
    }
    setLoadProgress((previous) => previous ? { ...previous, percent: 45, detail: 'Carregando patch inicial…' } : previous);
    const first = firstPlayablePreset(state.patches);
    if (first) {
      try {
        await loadPreset(first.id, {
          preset: first,
          layout: state.layout,
          mappings: state.mappings,
          sets: state.sets,
        });
      } catch {
        /* o overlay de erro do loadPreset já mostra a causa */
      }
    }
    setLoadProgress((previous) => previous?.error ? previous : null);
  }, [applyConcertState, loadPreset]);

  /** Atualiza o Master do Patch de um patch (mix, inserts e sends) sem salvar o arquivo. */
  const updatePatchMaster = useCallback((presetId: string, master: PatchMasterSettings) => {
    const updatedAt = Date.now();
    setPresets((previous) => previous.map((preset) =>
      preset.id === presetId ? { ...preset, master, updatedAt } : preset
    ));
    setCurrentPreset((previous) => (
      previous && previous.id === presetId ? { ...previous, master, updatedAt } : previous
    ));
  }, []);

  const deletePreset = useCallback(async (presetId: string): Promise<boolean> => {
    const result = await window.electronAPI.presetDelete(presetId);
    if (result) {
      setPresets((prev) => prev.filter((p) => p.id !== presetId));
    }
    return result;
  }, []);

  const exportPatch = useCallback(async (presetId: string): Promise<boolean> => {
    return window.electronAPI.patchExport(presetId);
  }, []);

  /** Coloca na lista patches que o main acabou de criar, com o layout materializado. */
  const addCreatedPatches = useCallback((created: Preset[]): Preset[] => {
    const materialized = created.map((patch) => ({ ...patch, layout: materializePatchLayout(patch) }));
    const ids = new Set(materialized.map((patch) => patch.id));
    setPresets((prev) => [...prev.filter((preset) => !ids.has(preset.id)), ...materialized]);
    return materialized;
  }, [materializePatchLayout]);

  const createPatchFromModel = useCallback(async (category: string, name: string, setId?: string): Promise<Preset> => {
    if (!window.electronAPI.patchFromModel) throw new Error('Assistente indisponível.');
    const created = await window.electronAPI.patchFromModel(category, name, setId);
    return addCreatedPatches([created])[0];
  }, [addCreatedPatches]);

  const importPatchesFromFile = useCallback(async (filePath: string, ids: string[], setId?: string): Promise<Preset[]> => {
    if (!window.electronAPI.patchFileImport) throw new Error('Assistente indisponível.');
    const created = await window.electronAPI.patchFileImport(filePath, ids, setId);
    return addCreatedPatches(created);
  }, [addCreatedPatches]);

  const importPatch = useCallback(async (): Promise<Preset | null> => {
    setLoadProgress({ active: true, title: 'Importando patch', detail: 'Lendo arquivo…', percent: 10 });
    try {
      const imported = await window.electronAPI.patchImport();
      if (!imported) {
        setLoadProgress(null);
        return null;
      }
      setLoadProgress({ active: true, title: 'Importando patch', detail: imported.name, percent: 70 });
      const materialized: Preset = { ...imported, layout: materializePatchLayout(imported) };
      setPresets((prev) => [...prev.filter((preset) => preset.id !== materialized.id), materialized]);
      setLoadProgress(null);
      return materialized;
    } catch (error) {
      setLoadProgress({
        active: true,
        title: 'Falha ao importar patch',
        error: error instanceof Error ? error.message : 'Arquivo inválido.',
        percent: 0,
      });
      return null;
    }
  }, [materializePatchLayout]);

  const exportSet = useCallback(async (setId: string): Promise<boolean> => {
    return window.electronAPI.setExport(setId);
  }, []);

  const importSet = useCallback(async (): Promise<{ set: PresetSet; patches: Preset[] } | null> => {
    setLoadProgress({ active: true, title: 'Importando set', detail: 'Lendo arquivo…', percent: 10 });
    try {
      const imported = await window.electronAPI.setImport();
      if (!imported) {
        setLoadProgress(null);
        return null;
      }
      setLoadProgress({ active: true, title: 'Importando set', detail: imported.set.name, percent: 70 });
      setSets((prev) => [...prev.filter((set) => set.id !== imported.set.id), imported.set]);
      setPresets((prev) => {
        const importedIds = new Set(imported.patches.map((patch) => patch.id));
        return [
          ...prev.filter((preset) => !importedIds.has(preset.id)),
          ...imported.patches.map((patch) => ({ ...patch, layout: materializePatchLayout(patch) })),
        ];
      });
      setLoadProgress(null);
      return imported;
    } catch (error) {
      setLoadProgress({
        active: true,
        title: 'Falha ao importar set',
        error: error instanceof Error ? error.message : 'Arquivo inválido.',
        percent: 0,
      });
      return null;
    }
  }, [materializePatchLayout]);

  const createPreset = useCallback(
    (name: string, programNumber: number = 0, icon?: string): Preset => {
      const newPreset: Preset = {
        id: `preset_${Date.now()}`,
        name,
        icon: icon ?? suggestPatchIcon(name),
        programNumber,
        midiChannel: 0,
        plugins: [],
        master: {
          volumeDb: 0,
          pan: 0,
          muted: false,
          inserts: [],
          sends: Array.from({ length: MAX_AUX_BUSES }, () => SEND_OFF_DB),
        },
        vstStates: {},
        layout: { elements: [], background: null, tempo: 120 },
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      return newPreset;
    },
    []
  );

  // === Concert / Sets (arquivo .preseter) ===

  // Reenvia nome, tempo e sets ao main, que mantém o arquivo do concert.
  // A lista de patches é sincronizada por preset-save/preset-delete.
  useEffect(() => {
    if (!concertReady.current || !concertSettings) return;
    const handle = window.setTimeout(() => {
      const payload: ConcertSyncPayload = {
        name: concertName,
        tempo: appStatus.tempo,
        sets,
        settings: concertSettings,
        strips: concertStrips,
        mappings: concertMappings,
        patches: presets.map(withoutLayoutGeometry),
        ...(layout ? { layout } : {}),
      };
      window.electronAPI
        .concertSync(payload)
        .then((result) => setConcertDirty(result.dirty))
        .catch((error: unknown) =>
          setConcertError(error instanceof Error ? error.message : 'Falha ao sincronizar o concert.')
        );
    }, 300);
    return () => window.clearTimeout(handle);
  }, [concertName, appStatus.tempo, sets, concertSettings, concertStrips, presets, layout, concertMappings]);

  const updateConcertSettings = useCallback((patch: Partial<ConcertSettings>) => {
    setConcertSettings((prev) => (prev ? { ...prev, ...patch } : prev));
  }, []);

  const updateConcertStrips = useCallback((strips: ConcertStrip[]) => {
    setConcertStrips(strips);
  }, []);

  // === Desfazer / Refazer (Fase 2.5) ===
  const historyRef = useRef<ConcertHistory<ConcertSnapshot> | null>(null);
  if (!historyRef.current) historyRef.current = new ConcertHistory<ConcertSnapshot>();
  const history = historyRef.current;
  const [historyVersion, setHistoryVersion] = useState(0);

  const applySnapshot = useCallback((snapshot: ConcertSnapshot) => {
    setConcertNameState(snapshot.name);
    setAppStatus((prev) => ({ ...prev, tempo: snapshot.tempo }));
    setSets(snapshot.sets);
    setConcertSettings(snapshot.settings);
    setConcertStrips(snapshot.strips);
    setConcertMappings(snapshot.mappings);
    setLayoutState(snapshot.layout);
    setPresets(snapshot.patches.map((preset) => {
      const set = preset.setId ? snapshot.sets.find((item) => item.id === preset.setId) : undefined;
      return {
        ...preset,
        layout: materializeLayout(snapshot.layout, preset, snapshot.mappings, set),
      };
    }));
  }, []);

  // Concert novo/aberto: recomeça o histórico.
  useEffect(() => {
    history.reset();
    setHistoryVersion((version) => version + 1);
  }, [concertRevision, history]);

  // Guarda o estado anterior a cada edição (agrupada) do concert.
  useEffect(() => {
    if (!concertReady.current || !concertSettings) return;
    const handle = window.setTimeout(() => {
      const snapshot: ConcertSnapshot = {
        name: concertName,
        tempo: appStatus.tempo,
        sets,
        settings: concertSettings,
        strips: concertStrips,
        patches: presets,
        layout: layout ?? { elements: [], background: null, tempo: appStatus.tempo },
        mappings: concertMappings,
      };
      if (history.commit(snapshot)) setHistoryVersion((version) => version + 1);
    }, 400);
    return () => window.clearTimeout(handle);
  }, [concertName, appStatus.tempo, sets, concertSettings, concertStrips, presets, layout, concertMappings, history]);

  const undo = useCallback(() => {
    const previous = history.undo();
    if (!previous) return;
    applySnapshot(previous);
    void window.electronAPI.concertStripsRealign();
    setHistoryVersion((version) => version + 1);
  }, [applySnapshot, history]);

  const redo = useCallback(() => {
    const next = history.redo();
    if (!next) return;
    applySnapshot(next);
    void window.electronAPI.concertStripsRealign();
    setHistoryVersion((version) => version + 1);
  }, [applySnapshot, history]);

  const openTemplatePicker = useCallback(async () => {
    try {
      const templates = await window.electronAPI.concertTemplates();
      setConcertTemplates(templates);
      setTemplatePickerOpen(true);
    } catch (error) {
      setConcertError(error instanceof Error ? error.message : 'Falha ao listar os templates.');
    }
  }, []);

  // === Arquivo (menu nativo) ===
  const handleMenuAction = useCallback(
    async (action: MenuAction) => {
      setConcertError(null);
      try {
        if (action.action === 'new') {
          await openTemplatePicker();
        } else if (action.action === 'open') {
          if (!(await confirmDiscardChanges())) return;
          const state = await window.electronAPI.concertOpen();
          if (state) await openConcertState(state);
        } else if (action.action === 'open-recent') {
          if (!(await confirmDiscardChanges())) return;
          await openConcertState(await window.electronAPI.concertOpenRecent(action.path));
        } else if (action.action === 'save') {
          // No Layout, Ctrl+S salva o patch em edição; senão salva o concert.
          if (patchSaveHandlerRef.current?.()) return;
          const state = await window.electronAPI.concertSave(false);
          if (state) {
            setConcertPath(state.path);
            setConcertDirty(state.dirty);
          }
        } else if (action.action === 'save-as') {
          const state = await window.electronAPI.concertSave(true);
          if (state) {
            setConcertPath(state.path);
            setConcertDirty(state.dirty);
          }
        } else if (action.action === 'close') {
          if (!(await confirmDiscardChanges())) return;
          const state = await window.electronAPI.concertNew('vazio');
          await openConcertState(state);
          setConcertPath(null);
          setConcertDirty(false);
          setConcertActive(false);
        } else if (action.action === 'undo') {
          // Num campo de texto, Ctrl+Z desfaz a digitação, não o concert.
          if (isEditingText()) { document.execCommand('undo'); return; }
          if (draftUndoHandlerRef.current?.undo()) return;
          undo();
        } else if (action.action === 'redo') {
          if (isEditingText()) { document.execCommand('redo'); return; }
          if (draftUndoHandlerRef.current?.redo()) return;
          redo();
        } else if (action.action === 'help') {
          setInfoModal('help');
        } else if (action.action === 'about') {
          setInfoModal('about');
        }
      } catch (error) {
        setConcertError(error instanceof Error ? error.message : 'Falha na operação de arquivo.');
      }
    },
    [applyConcertState, openConcertState, openTemplatePicker, undo, redo]
  );
  menuHandlerRef.current = handleMenuAction;
  const saveConcert = useCallback(() => handleMenuAction({ action: 'save' }), [handleMenuAction]);
  const undoAction = useCallback(() => handleMenuAction({ action: 'undo' }), [handleMenuAction]);
  const redoAction = useCallback(() => handleMenuAction({ action: 'redo' }), [handleMenuAction]);

  const chooseTemplate = useCallback(
    async (templateId: string) => {
      if (!(await confirmDiscardChanges())) return;
      setTemplatePickerOpen(false);
      setConcertError(null);
      try {
        const state = await window.electronAPI.concertNew(templateId);
        applyConcertState(state, { active: true });
        if (templateId === 'midi-externo') {
          const first = state.patches[0];
          if (first) {
            try {
              await loadPreset(first.id, {
                preset: first,
                layout: state.layout,
                mappings: state.mappings,
                sets: state.sets,
              });
            } catch {
              // O concert já foi criado; o editor ainda pode ser aberto.
            }
          }
          setExternalMidiSetupPending(true);
        }
      } catch (error) {
        setConcertError(error instanceof Error ? error.message : 'Falha ao criar o concert.');
      }
    },
    [applyConcertState, loadPreset]
  );

  const cancelTemplatePicker = useCallback(() => setTemplatePickerOpen(false), []);
  const closeInfoModal = useCallback(() => setInfoModal(null), []);
  const clearExternalMidiSetup = useCallback(() => setExternalMidiSetupPending(false), []);

  const openConcertFile = useCallback(async () => {
    setConcertError(null);
    try {
      if (!(await confirmDiscardChanges())) return;
      const state = await window.electronAPI.concertOpen();
      if (!state) return;
      setTemplatePickerOpen(false);
      await openConcertState(state);
    } catch (error) {
      setConcertError(error instanceof Error ? error.message : 'Falha ao abrir o concert.');
    }
  }, [openConcertState]);

  useEffect(() => {
    window.electronAPI.onMenuAction((action) => void menuHandlerRef.current(action));
  }, []);

  const setConcertName = useCallback((name: string) => setConcertNameState(name), []);

  const createSet = useCallback((name?: string): PresetSet => {
    const next: PresetSet = {
      id: `set_${Date.now()}`,
      name: name?.trim() || `Set ${sets.length + 1}`,
      order: sets.length,
      expanded: true,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    setSets((prev) => [...prev, next]);
    return next;
  }, [sets.length]);

  const renameSet = useCallback((setId: string, name: string) => {
    setSets((prev) => prev.map((s) => (s.id === setId ? { ...s, name, updatedAt: Date.now() } : s)));
  }, []);

  /** Aplica alterações a um set (channel strips do set, sobreposições, etc.). */
  const updateSet = useCallback((setId: string, patch: Partial<PresetSet>) => {
    setSets((prev) => prev.map((s) => (s.id === setId ? { ...s, ...patch, updatedAt: Date.now() } : s)));
  }, []);

  const deleteSet = useCallback((setId: string) => {
    // Patches do set voltam para "sem set" (setId undefined) — sem deletar sons
    setPresets((prev) => prev.map((p) => (p.setId === setId ? { ...p, setId: undefined } : p)));
    setSets((prev) => prev.filter((s) => s.id !== setId));
  }, []);

  const toggleSetExpanded = useCallback((setId: string) => {
    setSets((prev) => prev.map((s) => (s.id === setId ? { ...s, expanded: s.expanded === false ? true : false } : s)));
  }, []);

  const toggleSetSkipped = useCallback((setId: string) => {
    setSets((prev) => prev.map((s) => (s.id === setId ? { ...s, skipped: !s.skipped } : s)));
  }, []);

  const reorderSets = useCallback((orderedIds: string[]) => {
    setSets((prev) => {
      const map = new Map(prev.map((s) => [s.id, s]));
      return orderedIds
        .map((id) => map.get(id))
        .filter((s): s is PresetSet => !!s)
        .map((s, i) => ({ ...s, order: i, updatedAt: Date.now() }));
    });
  }, []);

  const persistPreset = useCallback(async (preset: Preset): Promise<boolean> => {
    const stored = withoutLayoutGeometry({ ...preset, updatedAt: Date.now() });
    const ok = await window.electronAPI.presetSave(stored);
    if (ok) {
      const savedPatch: Preset = { ...stored, layout: materializePatchLayout(stored) };
      setPresets((prev) => {
        const i = prev.findIndex((p) => p.id === savedPatch.id);
        if (i === -1) return [...prev, savedPatch];
        const next = [...prev];
        next[i] = savedPatch;
        return next;
      });
      setCurrentPreset((cur) => (cur?.id === savedPatch.id ? savedPatch : cur));
    }
    return ok;
  }, [materializePatchLayout]);

  const movePresetToSet = useCallback(async (presetId: string, setId: string | undefined, order?: number): Promise<boolean> => {
    const target = presetsRef.current.find((p) => p.id === presetId);
    if (!target) return false;
    return persistPreset({ ...target, setId, setOrder: order ?? Date.now(), updatedAt: Date.now() });
  }, [persistPreset]);

  const reorderPatchesInSet = useCallback(async (setId: string | undefined, orderedIds: string[]): Promise<void> => {
    const updates: Preset[] = [];
    orderedIds.forEach((id, i) => {
      const p = presetsRef.current.find((x) => x.id === id);
      if (p) updates.push({ ...p, setId: setId ?? undefined, setOrder: i, updatedAt: Date.now() });
    });
    for (const u of updates) {
      await window.electronAPI.presetSave(withoutLayoutGeometry(u));
    }
    setPresets((prev) => {
      const map = new Map(
        updates.map((u) => [u.id, { ...u, layout: materializePatchLayout(u) }])
      );
      return prev.map((p) => map.get(p.id) ?? p);
    });
  }, [materializePatchLayout]);

  const togglePresetSkipped = useCallback(async (presetId: string): Promise<boolean> => {
    const target = presetsRef.current.find((p) => p.id === presetId);
    if (!target) return false;
    return persistPreset({ ...target, skipped: !target.skipped });
  }, [persistPreset]);

  const resetProgramNumbers = useCallback(async (): Promise<void> => {
    // Atribui program numbers sequenciais pela ordem visual (sets + patches não-skip)
    const orderedSets = [...sets].sort((a, b) => a.order - b.order);
    let program = 0;
    const updates: Preset[] = [];
    const pushSet = (setId: string | undefined) => {
      const list = presetsRef.current
        .filter((p) => (p.setId ?? undefined) === setId)
        .sort((a, b) => (a.setOrder ?? a.programNumber) - (b.setOrder ?? b.programNumber));
      for (const p of list) {
        if (p.skipped) continue;
        if (program > 127) break;
        updates.push({ ...p, programNumber: program++, updatedAt: Date.now() });
      }
    };
    if (orderedSets.length === 0) {
      presetsRef.current.slice().sort((a, b) => a.programNumber - b.programNumber).forEach((p) => {
        if (p.skipped || program > 127) return;
        updates.push({ ...p, programNumber: program++, updatedAt: Date.now() });
      });
    } else {
      for (const s of orderedSets) {
        if (s.skipped) continue;
        pushSet(s.id);
      }
      pushSet(undefined);
    }
    for (const u of updates) {
      await window.electronAPI.presetSave(withoutLayoutGeometry(u));
    }
    setPresets((prev) => {
      const map = new Map(
        updates.map((u) => [u.id, { ...u, layout: materializePatchLayout(u) }])
      );
      return prev.map((p) => map.get(p.id) ?? p);
    });
  }, [sets, materializePatchLayout]);

  // === MIDI Actions ===
  const midiListInFlight = useRef<Promise<any[]> | null>(null);

  const listMidiDevices = useCallback(async (): Promise<any[]> => {
    if (midiListInFlight.current) return midiListInFlight.current;
    const task = (async () => {
      try {
        const service = webMidi.current!;
        const devices = await service.listDevices();
        // As entradas ficam abertas para tocar, o MIDI Learn e os assignments (Fase 4.2).
        await Promise.all(
          devices
            .filter((device) => device.type === 'input')
            .map((device) => service.openPort(device.id, 'input').catch(() => false))
        );
        setOpenMidiInputs(new Set(service.openedInputIds()));
        setSelectedMidiOutputId((previous) =>
          previous && devices.some((device) => device.type === 'output' && device.id === previous)
            ? previous
            : null
        );
        setMidiDevices(devices);
        setMidiError(null);
        return devices;
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Falha ao acessar MIDI.';
        setMidiError(message);
        setOpenMidiInputs(new Set());
        setSelectedMidiOutputId(null);
        return [];
      }
    })();
    midiListInFlight.current = task;
    try {
      return await task;
    } finally {
      midiListInFlight.current = null;
    }
  }, []);

  // Verificação de boot + hotplug: tenta abrir o MIDI agora, repete algumas
  // vezes se o controlador ainda não estiver pronto e mantém um watchdog.
  useEffect(() => {
    const service = webMidi.current;
    if (!service) return;
    let cancelled = false;

    const refresh = () => {
      if (cancelled) return;
      void listMidiDevices();
    };

    refresh();
    const retryTimers = [800, 2000, 5000, 10000].map((delay) =>
      window.setTimeout(() => {
        if (!cancelled && service.openedInputIds().length === 0) refresh();
      }, delay)
    );
    const watchdog = window.setInterval(() => {
      if (document.visibilityState === 'visible') refresh();
    }, 3000);
    const unsubscribe = service.onDevicesChanged(refresh);
    window.addEventListener('focus', refresh);

    return () => {
      cancelled = true;
      retryTimers.forEach((timer) => window.clearTimeout(timer));
      window.clearInterval(watchdog);
      unsubscribe();
      window.removeEventListener('focus', refresh);
    };
  }, [listMidiDevices]);

  // Monitor MIDI: mostra notas/CC/pitch/aftertouch no rodapé e na aba MIDI.
  useEffect(() => {
    const service = webMidi.current;
    if (!service) return;
    let lastUpdate = 0;
    return service.onRawMessage((event) => {
      if (event.kind === 'pc') return; // Program Change já é formatado pelo callback principal.
      const now = performance.now();
      if (now - lastUpdate < 30) return;
      lastUpdate = now;
      const bytes = rawMidiToBytes(event) ?? [];
      pushMidiMonitor({
        direction: 'in',
        portName: event.deviceId ? service.deviceName(event.deviceId) : 'MIDI In',
        summary: formatMidiEvent(event),
        bytes,
      });
    });
  }, [pushMidiMonitor]);

  const openMidiPort = useCallback(async (deviceId: string, type: 'input' | 'output'): Promise<boolean> => {
    try {
      const connected = await webMidi.current!.openPort(deviceId, type);
      if (connected) {
        if (type === 'input') {
          setOpenMidiInputs((previous) => {
            const next = new Set(previous);
            next.add(deviceId);
            return next;
          });
          setMidiLastMessage('Entrada MIDI conectada.');
        } else {
          setSelectedMidiOutputId(deviceId);
          setMidiLastMessage('Saída MIDI selecionada.');
        }
      }
      setMidiError(null);
      return connected;
    } catch (error) {
      setMidiError(error instanceof Error ? error.message : 'Falha ao conectar dispositivo MIDI.');
      return false;
    }
  }, []);

  /** Envia MIDI externo somente ao motor (sem devolver para a saída MIDI). */
  const sendMidiToEngine = useCallback(async (message: number[]): Promise<boolean> => {
    try {
      return await window.electronAPI.engineMidi(message);
    } catch (error) {
      setMidiError(error instanceof Error ? error.message : 'Falha ao enviar MIDI ao motor.');
      return false;
    }
  }, []);

  // Hardware MIDI → motor: notas, CC, pitch e aftertouch tocam os instrumentos.
  useEffect(() => {
    const service = webMidi.current;
    if (!service) return;
    return service.onRawMessage((event) => {
      const bytes = rawMidiToBytes(event);
      if (!bytes) return;
      void sendMidiToEngine(bytes);
      void sendToExternalTimbres(bytes);
    });
  }, [sendMidiToEngine, sendToExternalTimbres]);

  const sendProgramChange = useCallback(
    async (program: number, channel: number = 0) => {
      const sent = await webMidi.current!.sendProgramChange(program, channel);
      if (!sent) return { sent: false };
      pushMidiMonitor({
        direction: 'out',
        portName: webMidi.current!.selectedOutputName() ?? 'MIDI Out',
        summary: `Program Change ${program} · canal ${channel + 1}`,
        bytes: [0xc0 | (channel & 0x0f), program & 0x7f],
      });
      const result = await window.electronAPI.midiProgramChange(program, channel);
      setMidiError(null);
      return { ...result, sent: true };
    },
    [pushMidiMonitor]
  );

  const sendMidiMessage = useCallback(async (message: number[]) => {
    // Notas enviadas pelo teclado da tela/teclado do PC também acendem as
    // teclas nos teclados desenhados (e nas janelas dos nativos).
    if (message.length >= 3) {
      const status = message[0] & 0xf0;
      const note = message[1] & 0x7f;
      const velocity = message[2] & 0x7f;
      if (status === 0x90 && velocity > 0) {
        setActiveNotes((prev) => {
          if (prev.has(note)) return prev;
          const next = new Set(prev);
          next.add(note);
          return next;
        });
      } else if (status === 0x80 || (status === 0x90 && velocity === 0)) {
        setActiveNotes((prev) => {
          if (!prev.has(note)) return prev;
          const next = new Set(prev);
          next.delete(note);
          return next;
        });
      }
    }
    let externalSent = false;
    let externalError: string | null = null;
    // A saída MIDI externa é opcional: o teclado da tela toca o engine
    // interno mesmo sem nenhum dispositivo MIDI conectado.
    if (webMidi.current?.hasSelectedOutput()) {
      try {
        externalSent = await webMidi.current.send(message);
        if (externalSent) {
          pushMidiMonitor({
            direction: 'out',
            portName: webMidi.current.selectedOutputName() ?? 'MIDI Out',
            summary: formatMidiBytes(message),
            bytes: message,
          });
        }
      } catch (error) {
        externalError = error instanceof Error ? error.message : 'Falha ao enviar MIDI para a saída externa.';
      }
    }

    try {
      const engineSent = await window.electronAPI.engineMidi(message);
      if (engineSent) setMidiError(externalError);
      else if (externalError) setMidiError(externalError);
      void sendToExternalTimbres(message, true);
      return externalSent || engineSent;
    } catch (error) {
      if (!externalSent) {
        setMidiError(
          externalError
            ?? (error instanceof Error ? error.message : 'Falha ao enviar MIDI ao engine.')
        );
      }
      void sendToExternalTimbres(message, true);
      return externalSent;
    }
  }, [pushMidiMonitor, sendToExternalTimbres]);

  const subscribeMidiLearn = useCallback((listener: (event: RawMidiEvent) => void) => {
    if (!webMidi.current) return () => undefined;
    return webMidi.current.onRawMessage(listener);
  }, []);

  const enginePanic = useCallback(async (): Promise<boolean> => {
    // Limpa o teclado na tela mesmo que o motor esteja parado.
    setActiveNotes(new Set());
    try {
      return await window.electronAPI.enginePanic();
    } catch (error) {
      setMidiError(error instanceof Error ? error.message : 'Falha ao enviar o panic ao motor.');
      return false;
    }
  }, []);

  // === VST Actions ===
  const refreshVstScanReport = useCallback(async (): Promise<void> => {
    try {
      setVstScanReport(await window.electronAPI.vstScanReport());
    } catch {
      /* o relatório é opcional; a lista de plugins continua funcionando */
    }
  }, []);

  const scanVstPlugins = useCallback(async () => {
    try {
      const plugins = await window.electronAPI.vstScan();
      setScannedPlugins(plugins);
      await refreshVstScanReport();
      setMidiError(null);
      return plugins;
    } catch (error) {
      setMidiError(error instanceof Error ? error.message : 'Falha ao escanear plugins VST3.');
      return [];
    }
  }, [refreshVstScanReport]);

  const rescanVstPlugins = useCallback(async () => {
    try {
      const plugins = await window.electronAPI.vstRescan();
      setScannedPlugins(plugins);
      await refreshVstScanReport();
      setMidiError(null);
      return plugins;
    } catch (error) {
      setMidiError(error instanceof Error ? error.message : 'Falha ao reescanear plugins VST.');
      return [];
    }
  }, [refreshVstScanReport]);

  const unblacklistVstPlugin = useCallback(async (path: string) => {
    try {
      const report = await window.electronAPI.vstUnblacklist(path);
      setVstScanReport(report);
      setMidiError(null);
      return true;
    } catch (error) {
      setMidiError(error instanceof Error ? error.message : 'Falha ao desbloquear o plugin.');
      return false;
    }
  }, []);

  const showVstPlugin = useCallback(async (idOrPath: string) => {
    try {
      const result = await window.electronAPI.vstShowPlugin(idOrPath);
      setScannedPlugins(result.plugins);
      setPreferences(await window.electronAPI.preferencesGet());
      setMidiError(null);
      return true;
    } catch (error) {
      setMidiError(error instanceof Error ? error.message : 'Falha ao mostrar o plugin.');
      return false;
    }
  }, []);

  const hideVstPlugin = useCallback(async (idOrPath: string) => {
    try {
      const result = await window.electronAPI.vstHidePlugin(idOrPath);
      setScannedPlugins(result.plugins);
      setPreferences(await window.electronAPI.preferencesGet());
      setMidiError(null);
      return true;
    } catch (error) {
      setMidiError(error instanceof Error ? error.message : 'Falha ao ocultar o plugin.');
      return false;
    }
  }, []);

  const addVstPluginFolder = useCallback(async () => {
    try {
      const result = await window.electronAPI.vstAddPluginFolder();
      setScannedPlugins(result.plugins);
      setPreferences(await window.electronAPI.preferencesGet());
      setMidiError(null);
      return result;
    } catch (error) {
      setMidiError(error instanceof Error ? error.message : 'Falha ao adicionar pasta de plugins.');
      return { canceled: true, plugins: [] as VstPluginInfo[] };
    }
  }, []);

  const removeVstPluginFolder = useCallback(async (folder: string) => {
    try {
      const result = await window.electronAPI.vstRemovePluginFolder(folder);
      setScannedPlugins(result.plugins);
      setPreferences(await window.electronAPI.preferencesGet());
      setMidiError(null);
      return result;
    } catch (error) {
      setMidiError(error instanceof Error ? error.message : 'Falha ao remover pasta de plugins.');
      return { folders: [], plugins: [] as VstPluginInfo[] };
    }
  }, []);

  const loadVstPlugin = useCallback(async (pluginPath: string, layerId?: string, minNote = 0, maxNote = 127, pinned = false, extra?: Record<string, unknown>) => {
    try {
      const plugin = await window.electronAPI.vstLoad(pluginPath, layerId, minNote, maxNote, pinned, extra);
      if (plugin) {
        setLoadedPlugins((previous) => [
          ...previous.filter((current) => current.layerId !== plugin.layerId),
          plugin,
        ]);
        void window.electronAPI.audioSettingsGet()
          .then((snapshot) => {
            setAudioDevices(snapshot.devices);
            setAudioSettings(snapshot.settings);
          })
          .catch((error: unknown) => {
            setMidiError(error instanceof Error ? error.message : 'Falha ao atualizar o estado de áudio.');
          });
      }
      setMidiError(null);
      return plugin;
    } catch (error) {
      setMidiError(error instanceof Error ? error.message : 'Falha ao carregar plugin VST3.');
      return null;
    }
  }, []);

  const unloadVstPlugin = useCallback(async (pluginId: string): Promise<boolean> => {
    try {
      const result = await window.electronAPI.vstUnload(pluginId);
      if (result) {
        setLoadedPlugins((prev) => prev.filter((p) => p.layerId !== pluginId && p.id !== pluginId));
      }
      setMidiError(null);
      return result;
    } catch (error) {
      setMidiError(error instanceof Error ? error.message : 'Falha ao descarregar plugin VST3.');
      return false;
    }
  }, []);

  const setVstParameter = useCallback(
    async (pluginId: string, paramId: string, value: number, slot?: number): Promise<boolean> => {
      // Timbre MIDI externo: o "parâmetro" é um CC enviado à porta/canal dele.
      const external = slot === undefined ? findExternalMidiLayer(pluginId) : undefined;
      if (external) {
        const message = buildExternalCcMessage(external, paramId, value);
        return message ? sendExternalMidi(external.portName, message) : false;
      }
      try {
        const result = slot === undefined
          ? await window.electronAPI.vstSetParam(pluginId, paramId, value)
          : await window.electronAPI.vstSetParam(pluginId, paramId, value, slot);
        if (result && slot === undefined) {
          setLoadedPlugins((previous) =>
            previous.map((plugin) =>
              plugin.layerId === pluginId
                ? {
                    ...plugin,
                    parameters: plugin.parameters.map((parameter) =>
                      parameter.id === paramId ? { ...parameter, value } : parameter
                    ),
                  }
                : plugin
            )
          );
        }
        setMidiError(result ? null : 'Não foi possível aplicar o parâmetro ao plugin carregado.');
        return result;
      } catch (error) {
        setMidiError(error instanceof Error ? error.message : 'Falha ao alterar parâmetro VST.');
        return false;
      }
    },
    [findExternalMidiLayer, sendExternalMidi]
  );

  const getVstParameters = useCallback(async (ownerId: string, slot?: number): Promise<EngineParameter[]> => {
    if (slot === undefined && findExternalMidiLayer(ownerId)) {
      // Timbre MIDI externo: os parâmetros são os 128 CCs do aparelho.
      return Array.from({ length: 128 }, (_, cc) => ({
        index: cc,
        id: String(cc),
        name: externalCcParameterName(cc),
        label: '',
        value: 0,
        defaultValue: 0,
        text: '',
        stepCount: 0,
        automatable: true,
      }) as EngineParameter);
    }
    try {
      return await window.electronAPI.vstParams(ownerId, slot);
    } catch (error) {
      setMidiError(error instanceof Error ? error.message : 'Falha ao listar os parâmetros do plugin.');
      return [];
    }
  }, [findExternalMidiLayer]);

  const refreshCollectionStatus = useCallback(async (): Promise<CollectionItemStatus[]> => {
    try {
      const status = await window.electronAPI.collectionStatus();
      setCollectionStatus(status);
      return status;
    } catch (error) {
      setMidiError(error instanceof Error ? error.message : 'Falha ao verificar a coleção.');
      return [];
    }
  }, []);

  const downloadCollection = useCallback(async (ids: string[], force = false): Promise<CollectionDownloadResult | null> => {
    try {
      setMidiError(null);
      const result = await window.electronAPI.collectionDownload(ids, force);
      setCollectionStatus(result.statuses);
      return result;
    } catch (error) {
      setMidiError(error instanceof Error ? error.message : 'Falha ao baixar a coleção.');
      return null;
    }
  }, []);

  const cancelCollectionDownload = useCallback(async (): Promise<boolean> => {
    try {
      return await window.electronAPI.collectionCancel();
    } catch {
      return false;
    }
  }, []);

  const openCollectionFolder = useCallback(async (kind?: 'sounds' | 'plugins'): Promise<boolean> => {
    try {
      return await window.electronAPI.collectionOpenFolder(kind);
    } catch {
      return false;
    }
  }, []);

  const openCollectionInstaller = useCallback(async (filePath: string): Promise<boolean> => {
    try {
      return await window.electronAPI.collectionOpenInstaller(filePath);
    } catch {
      return false;
    }
  }, []);

  const openConcertPath = useCallback(async (filePath: string): Promise<boolean> => {
    if (!(await confirmDiscardChanges())) return false;
    try {
      setLoadProgress({
        active: true,
        title: 'Abrindo concert',
        detail: filePath.split(/[\\/]/).pop() ?? filePath,
        percent: 5,
      });
      await openConcertState(await window.electronAPI.concertOpenRecent(filePath));
      return true;
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Falha ao abrir o concert.';
      setConcertError(message);
      setLoadProgress({
        active: true,
        title: 'Falha ao abrir o concert',
        detail: filePath,
        error: message,
        percent: 0,
      });
      return false;
    }
  }, [openConcertState]);

  const openVstEditor = useCallback(async (pluginId: string): Promise<boolean> => {
    try {
      const opened = await window.electronAPI.vstOpenEditor(pluginId);
      setMidiError(opened ? null : 'Este plugin não tem janela de edição.');
      return opened;
    } catch (error) {
      setMidiError(error instanceof Error ? error.message : 'Falha ao abrir a janela do plugin.');
      return false;
    }
  }, []);

  const closeVstEditor = useCallback(async (pluginId: string): Promise<boolean> => {
    try {
      return await window.electronAPI.vstCloseEditor(pluginId);
    } catch (error) {
      setMidiError(error instanceof Error ? error.message : 'Falha ao fechar a janela do plugin.');
      return false;
    }
  }, []);

  const setVstLayerRange = useCallback(async (layerId: string, minNote: number, maxNote: number) => {
    try {
      const updated = await window.electronAPI.vstSetLayerRange(layerId, minNote, maxNote);
      setLoadedPlugins((previous) =>
        previous.map((plugin) => (plugin.layerId === layerId ? { ...plugin, ...updated } : plugin))
      );
      setMidiError(null);
      return true;
    } catch (error) {
      setMidiError(error instanceof Error ? error.message : 'Falha ao alterar a região MIDI do layer.');
      return false;
    }
  }, []);

  const setVstLayerVelocity = useCallback(async (layerId: string, minVelocity: number, maxVelocity: number) => {
    try {
      const updated = await window.electronAPI.vstSetLayerVelocity(layerId, minVelocity, maxVelocity);
      setLoadedPlugins((previous) =>
        previous.map((plugin) => (plugin.layerId === layerId ? { ...plugin, ...updated } : plugin))
      );
      setMidiError(null);
      return true;
    } catch (error) {
      setMidiError(error instanceof Error ? error.message : 'Falha ao alterar a faixa de velocity do layer.');
      return false;
    }
  }, []);

  const setVstArp = useCallback(async (layerId: string, settings: ArpSettings) => {
    try {
      await window.electronAPI.vstSetArp(layerId, settings);
      setMidiError(null);
      return true;
    } catch (error) {
      setMidiError(error instanceof Error ? error.message : 'Falha ao alterar o arpejador do layer.');
      return false;
    }
  }, []);

  const setAudioInput = useCallback(async (
    settings: Partial<AudioInputSettings> & { resetFeedback?: boolean }
  ): Promise<AudioInputState | null> => {
    try {
      const state = await window.electronAPI.audioInputSet(settings);
      setMidiError(null);
      return state;
    } catch (error) {
      setMidiError(error instanceof Error ? error.message : 'Falha ao configurar a entrada de áudio.');
      return null;
    }
  }, []);

  const getAudioInputState = useCallback(async (): Promise<AudioInputState | null> => {
    try {
      return await window.electronAPI.audioInputState();
    } catch {
      return null;
    }
  }, []);

  const setMidiThruBlocked = useCallback(async (blocked: MidiThruBlock[]): Promise<boolean> => {
    try {
      const ok = await window.electronAPI.midiThruSet(blocked);
      if (ok) setMidiError(null);
      return ok;
    } catch (error) {
      setMidiError(error instanceof Error ? error.message : 'Falha ao aplicar o MIDI Thru.');
      return false;
    }
  }, []);

  const setHostClock = useCallback(async (
    bpm: number,
    numerator: number,
    denominator: number,
    playing: boolean
  ): Promise<boolean> => {
    try {
      return await window.electronAPI.hostClockSet(bpm, numerator, denominator, playing);
    } catch (error) {
      setMidiError(error instanceof Error ? error.message : 'Falha ao enviar o relógio do host.');
      return false;
    }
  }, []);

  const setMetronome = useCallback(async (
    enabled: boolean,
    volumeDb: number,
    accentFirstBeat: boolean
  ): Promise<boolean> => {
    try {
      return await window.electronAPI.metronomeSet(enabled, volumeDb, accentFirstBeat);
    } catch (error) {
      setMidiError(error instanceof Error ? error.message : 'Falha ao configurar o metrônomo.');
      return false;
    }
  }, []);

  const startRecording = useCallback(async (): Promise<RecordingResult> => {
    try {
      return await window.electronAPI.recordStart();
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Falha ao iniciar a gravação.';
      setMidiError(message);
      return { ok: false, error: message };
    }
  }, []);

  const stopRecording = useCallback(async (): Promise<RecordingResult> => {
    try {
      return await window.electronAPI.recordStop();
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Falha ao parar a gravação.';
      setMidiError(message);
      return { ok: false, error: message };
    }
  }, []);

  const loadPlayback = useCallback(async (): Promise<PlaybackState | null> => {
    try {
      return await window.electronAPI.playbackLoad();
    } catch (error) {
      setMidiError(error instanceof Error ? error.message : 'Falha ao carregar o Playback.');
      return null;
    }
  }, []);

  const playPlayback = useCallback(async (): Promise<PlaybackState | null> => {
    try {
      return await window.electronAPI.playbackPlay();
    } catch (error) {
      setMidiError(error instanceof Error ? error.message : 'Falha ao tocar o Playback.');
      return null;
    }
  }, []);

  const stopPlayback = useCallback(async (): Promise<PlaybackState | null> => {
    try {
      return await window.electronAPI.playbackStop();
    } catch (error) {
      setMidiError(error instanceof Error ? error.message : 'Falha ao parar o Playback.');
      return null;
    }
  }, []);

  const getPlaybackState = useCallback(async (): Promise<PlaybackState | null> => {
    try {
      return await window.electronAPI.playbackState();
    } catch {
      return null;
    }
  }, []);

  const setPanLaw = useCallback(async (db: number, compensated: boolean): Promise<boolean> => {
    try {
      return await window.electronAPI.panLawSet(db, compensated);
    } catch (error) {
      setMidiError(error instanceof Error ? error.message : 'Falha ao aplicar o pan law.');
      return false;
    }
  }, []);

  const setVstLayerMix = useCallback(async (layerId: string, update: LayerMixUpdate) => {
    try {
      setMixState(await window.electronAPI.vstSetLayerMix(layerId, update));
      setMidiError(null);
      return true;
    } catch (error) {
      setMidiError(error instanceof Error ? error.message : 'Falha ao alterar o channel strip.');
      return false;
    }
  }, []);

  const setVstMasterMix = useCallback(async (update: MasterMixUpdate) => {
    try {
      setMixState(await window.electronAPI.vstSetMasterMix(update));
      setMidiError(null);
      return true;
    } catch (error) {
      setMidiError(error instanceof Error ? error.message : 'Falha ao alterar o channel strip Master.');
      return false;
    }
  }, []);

  const setVstBusMix = useCallback(async (bus: string, update: BusMixUpdate) => {
    try {
      const changed = await window.electronAPI.vstSetBusMix(bus, update);
      setMixState((current) => {
        if (!current) return current;
        const merge = (list: EngineMixState['aux']) =>
          list.map((item) => changed.find((next) => next.bus === item.bus) ?? item);
        return { ...current, aux: merge(current.aux), outputs: merge(current.outputs) };
      });
      setMidiError(null);
      return true;
    } catch (error) {
      setMidiError(error instanceof Error ? error.message : 'Falha ao alterar o barramento.');
      return false;
    }
  }, []);

  const setVstSend = useCallback(async (layerId: string, aux: number, levelDb: number) => {
    try {
      setMixState(await window.electronAPI.vstSetSend(layerId, aux, levelDb));
      setMidiError(null);
      return true;
    } catch (error) {
      setMidiError(error instanceof Error ? error.message : 'Falha ao alterar o send.');
      return false;
    }
  }, []);

  const setVstPatchSend = useCallback(async (aux: number, levelDb: number) => {
    try {
      setMixState(await window.electronAPI.vstSetPatchSend(aux, levelDb));
      setMidiError(null);
      return true;
    } catch (error) {
      setMidiError(error instanceof Error ? error.message : 'Falha ao alterar o send do Master do Patch.');
      return false;
    }
  }, []);

  const setVstLayerPatchSend = useCallback(async (layerId: string, levelDb: number) => {
    try {
      setMixState(await window.electronAPI.vstSetLayerPatchSend(layerId, levelDb));
      setMidiError(null);
      return true;
    } catch (error) {
      setMidiError(error instanceof Error ? error.message : 'Falha ao alterar o send do layer para o patch.');
      return false;
    }
  }, []);

  const setVstLayerOutput = useCallback(async (layerId: string, output: number) => {
    try {
      setMixState(await window.electronAPI.vstSetLayerOutput(layerId, output));
      setMidiError(null);
      return true;
    } catch (error) {
      setMidiError(error instanceof Error ? error.message : 'Falha ao alterar a saída do channel strip.');
      return false;
    }
  }, []);

  const refreshAudioSettings = useCallback(async (rescan = false) => {
    try {
      const snapshot = await window.electronAPI.audioSettingsGet(rescan);
      setAudioDevices(snapshot.devices);
      setAudioSettings(snapshot.settings);
      setMidiError(null);
    } catch (error) {
      setMidiError(error instanceof Error ? error.message : 'Falha ao consultar dispositivos de áudio.');
    }
  }, []);

  useEffect(() => {
    if (!audioDevices?.running || loadedPlugins.length === 0) {
      setMixState(null);
      return;
    }

    let active = true;
    let pending = false;
    const poll = async () => {
      if (pending) return;
      pending = true;
      try {
        const snapshot = await window.electronAPI.vstMixGet();
        if (active) setMixState(snapshot);
      } catch (error) {
        if (active) setMidiError(error instanceof Error ? error.message : 'Falha ao atualizar os medidores.');
      } finally {
        pending = false;
      }
    };
    void poll();
    const timer = window.setInterval(() => void poll(), 100);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [audioDevices?.running, loadedPlugins.length]);

  const startAudio = useCallback(async (options: AudioStartOptions) => {
    try {
      const snapshot = await window.electronAPI.audioStart(options);
      setAudioDevices(snapshot.devices);
      setAudioSettings(snapshot.settings);
      setMidiError(null);
      return snapshot;
    } catch (error) {
      setMidiError(error instanceof Error ? error.message : 'Falha ao iniciar o áudio.');
      return null;
    }
  }, []);

  const stopAudio = useCallback(async () => {
    try {
      const snapshot = await window.electronAPI.audioStop();
      setAudioDevices(snapshot.devices);
      setAudioSettings(snapshot.settings);
      setMidiError(null);
      return true;
    } catch (error) {
      setMidiError(error instanceof Error ? error.message : 'Falha ao parar o áudio.');
      return false;
    }
  }, []);

  const updatePreferences = useCallback(async (update: Partial<AppPreferences>) => {
    try {
      const next = await window.electronAPI.preferencesSet(update);
      setPreferences(next);
      setMidiError(null);
      return next;
    } catch (error) {
      setMidiError(error instanceof Error ? error.message : 'Falha ao salvar as preferências.');
      return null;
    }
  }, []);

  // === Layout Actions ===
  const addUIElement = useCallback((element: UiElement) => {
    window.electronAPI.uiElementAdd(element);
    setLayoutState((prev: LayoutConfig | null) =>
      prev ? { ...prev, elements: [...prev.elements, element] } : { elements: [element], background: null, tempo: 120 }
    );
  }, []);

  const updateUIElement = useCallback((element: UiElement) => {
    window.electronAPI.uiElementUpdate(element);
    setLayoutState((prev: LayoutConfig | null) => {
      if (!prev) return null;
      return {
        ...prev,
        elements: prev.elements.map((e) => (e.id === element.id ? element : e)),
      };
    });
  }, []);

  const removeUIElement = useCallback((id: string) => {
    window.electronAPI.uiElementRemove(id);
    setLayoutState((prev: LayoutConfig | null) =>
      prev ? { ...prev, elements: prev.elements.filter((e) => e.id !== id) } : null
    );
  }, []);

  const setLayout = useCallback((newLayout: LayoutConfig) => {
    window.electronAPI.layoutChange(newLayout);
    setLayoutState(newLayout);
  }, []);

  /** Edita o layout do concert (Fase 4.1). A persistência vai pelo concert-sync. */
  const updateConcertLayout = useCallback((newLayout: LayoutConfig) => {
    setLayoutState(newLayout);
    setCurrentPreset((prev) => (prev ? { ...prev, layout: materializePatchLayout(prev, newLayout) } : prev));
  }, [materializePatchLayout]);

  const updateMappings = useCallback((next: ConcertMapping[]) => {
    setConcertMappings(next);
  }, []);

  // === App Actions ===
  const togglePanel = useCallback((panel: keyof typeof openPanels) => {
    setOpenPanels((prev) => ({ ...prev, [panel]: !prev[panel] }));
  }, []);

  const setAppStatusAction = useCallback(
    async (status: Partial<AppStatus>) => {
      const newStatus = await window.electronAPI.appStatusChange(status);
      setAppStatus(newStatus);
      return newStatus;
    },
    []
  );

  const sendMidiNote = useCallback((note: number, velocity: number, channel: number) => {
    void sendMidiMessage([0x90 | channel, note & 0x7f, velocity & 0x7f]);
  }, [sendMidiMessage]);

  const sendControlChange = useCallback((cc: number, value: number, channel: number) => {
    void sendMidiMessage([0xb0 | channel, cc & 0x7f, value & 0x7f]);
  }, [sendMidiMessage]);

  const contextValue: AppContextType = {
    presets,
    sets,
    concertName,
    concertLoaded,
    concertActive,
    loadProgress,
    dismissLoadProgress,
    concertPrepare,
    cancelConcertPrepare,
    dismissConcertPrepare,
    currentPreset,
    loadedPlugins,
    mixState,
    scannedPlugins,
    vstScanReport,
    refreshVstScanReport,
    hiddenPluginIds: preferences?.hiddenPluginIds ?? [],
    audioDevices,
    audioSettings,
    preferences,
    engineError,
    concertPath,
    concertDirty,
    saveConcert,
    undoAction,
    redoAction,
    concertError,
    concertSettings,
    updateConcertSettings,
    concertStrips,
    updateConcertStrips,
    updateSet,
    canUndo: history.canUndo,
    canRedo: history.canRedo,
    undo,
    redo,
    concertRevision,
    concertTemplates,
    templatePickerOpen,
    infoModal,
    closeInfoModal,
    externalMidiSetupPending,
    clearExternalMidiSetup,
    chooseTemplate,
    cancelTemplatePicker,
    openTemplatePicker,
    openConcertFile,
    midiDevices,
    midiError,
    midiLastMessage,
    midiMonitor,
    midiOutPulse,
    clearMidiMonitor,
    openMidiInputs,
    selectedMidiOutputId,
    activeNotes,
    layout,
    updateConcertLayout,
    mappings: concertMappings,
    updateMappings,
    appStatus,
    isPanelOpen: openPanels,
    savePreset,
    loadPreset,
    updatePatchMaster,
    deletePreset,
    createPreset,
    exportPatch,
    importPatch,
    createPatchFromModel,
    importPatchesFromFile,
    exportSet,
    importSet,
    setConcertName,
    createSet,
    renameSet,
    deleteSet,
    toggleSetExpanded,
    toggleSetSkipped,
    reorderSets,
    movePresetToSet,
    reorderPatchesInSet,
    togglePresetSkipped,
    resetProgramNumbers,
    listMidiDevices,
    openMidiPort,
    sendProgramChange,
    sendMidiMessage,
    sendExternalMidi,
    applyExternalMidiConfig,
    enginePanic,
    subscribeMidiLearn,
    scanVstPlugins,
    rescanVstPlugins,
    unblacklistVstPlugin,
    hideVstPlugin,
    showVstPlugin,
    addVstPluginFolder,
    removeVstPluginFolder,
    loadVstPlugin,
    unloadVstPlugin,
    setVstParameter,
    getVstParameters,
    setExternalMidiDraftLayers,
    findExternalMidiLayer,
    collectionStatus,
    collectionProgress,
    refreshCollectionStatus,
    downloadCollection,
    cancelCollectionDownload,
    openCollectionFolder,
    openCollectionInstaller,
    openConcertPath,
    openVstEditor,
    closeVstEditor,
    setVstLayerRange,
    setVstLayerVelocity,
    setVstArp,
    setAudioInput,
    getAudioInputState,
    setMidiThruBlocked,
    setHostClock,
    setMetronome,
    startRecording,
    stopRecording,
    loadPlayback,
    playPlayback,
    stopPlayback,
    getPlaybackState,
    setPanLaw,
    setVstLayerMix,
    setVstMasterMix,
    setVstBusMix,
    setVstSend,
    setVstPatchSend,
    setVstLayerPatchSend,
    setVstLayerOutput,
    refreshAudioSettings,
    startAudio,
    stopAudio,
    updatePreferences,
    addUIElement,
    updateUIElement,
    removeUIElement,
    setLayout,
    setPatchSaveHandler,
    setDraftUndoHandler,
    togglePanel,
    setAppStatus: setAppStatusAction,
    sendMidiNote,
    sendControlChange,
  };

  return <AppContext.Provider value={contextValue}>{children}</AppContext.Provider>;
};
