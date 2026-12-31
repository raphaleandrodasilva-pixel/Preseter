/**
 * Protocolo entre o app (Electron main) e o motor nativo `preseter-engine`.
 *
 * Transporte: JSON, uma mensagem por linha, via stdin/stdout do processo filho.
 * Veja engine/README.md para a descrição completa.
 */
import type {
  AudioDeviceSnapshot,
  AudioInputSettings,
  AudioInputState,
  ArpSettings,
  BusMixUpdate,
  EngineArpState,
  EngineBusState,
  EngineDiagnostics,
  EngineDrumPattern,
  EngineDrumsState,
  EngineMixState,
  LayerMixUpdate,
  MasterMixUpdate,
  MidiThruBlock,
  PlaybackState,
  VstParameter,
} from './types';

// ---- Mensagens -------------------------------------------------------------

export interface EngineRequestBase {
  id: number;
  cmd: string;
}

export type EngineResponse<T = unknown> =
  | { id: number; ok: true; result: T }
  | { id: number; ok: false; error: string };

export type EngineEvent =
  | { event: 'ready'; version: string; os: string; formats: string }
  | { event: 'scan-progress'; plugin: string };

// ---- Dados -----------------------------------------------------------------

export interface EnginePluginInfo {
  /** Identificador estável (formato-nome-uid). Use em `load`. */
  id: string;
  name: string;
  manufacturer: string;
  version: string;
  category: string;
  format: string;
  path: string;
  isInstrument: boolean;
  inputs: number;
  outputs: number;
  /** Nomes dos programas internos (instrumentos nativos/MDA). */
  programNames?: string[];
  /** Preseter Synth2: nome do patch .sy1 carregado. */
  patchName?: string;
}

export interface EngineLoadedPlugin {
  layerId: string;
  id: string;
  name: string;
  manufacturer: string;
  version?: string;
  category?: string;
  format: string;
  path: string;
  isInstrument: boolean;
  inputs: number;
  outputs: number;
  minNote: number;
  maxNote: number;
  /** Strip do concert/set: fica carregado entre patches e não entra na troca (Fase 3.3). */
  pinned: boolean;
  /** Só parâmetros automatizáveis (o que `params` lista por padrão). */
  parameterCount: number;
  /** Inclui os ~2000 "MIDI CC" que o wrapper VST3 do JUCE cria. */
  parameterCountTotal: number;
  /** Programa interno atual (0-based). */
  program?: number;
  /** Quantidade de programas internos expostos pelo plugin. */
  programCount?: number;
  /** Nomes dos programas internos (instrumentos nativos/MDA). */
  programNames?: string[];
  /** Preseter Synth2: nome do patch .sy1 carregado. */
  patchName?: string;
  /** Preseter SGM: biblioteca carregada / caminho / erro. */
  sgmLoaded?: boolean;
  sgmPath?: string;
  sgmError?: string;
  /** Preseter Piano: Salamander carregado / caminho / erro. */
  pianoLoaded?: boolean;
  pianoPath?: string;
  pianoError?: string;
  /** Preseter Piano: carregando um modelo agora. */
  pianoLoading?: boolean;
  /** Preseter Piano: modelo carregado (índice de PIANO_MODELS; -1 = nenhum). */
  pianoModel?: number;
  /** Preseter Piano: quais modelos têm a biblioteca na pasta de sons. */
  pianoAvailable?: boolean[];
}

export interface EngineParameter {
  /** Posição do parâmetro no plugin; é o que `setParam` espera. */
  index: number;
  id: string;
  name: string;
  label: string;
  /** Normalizado 0..1 */
  value: number;
  defaultValue: number;
  /** Valor formatado pelo plugin, ex.: "-6.0 dB" */
  text: string;
  /** 0 = contínuo */
  stepCount: number;
  automatable: boolean;
  /**
   * `false` quando o motor dono do parâmetro não existe no preset atual
   * (hoje só o Zyn marca: AD/SUB/PAD ausentes). Ausente = disponível.
   */
  available?: boolean;
}

export interface EngineDevices extends AudioDeviceSnapshot {}

/** Resultado de preparar um instrumento de sampler (abrir concert). */
export interface EngineSamplerPrepare {
  ok: boolean;
  /** `true` quando o arquivo/programa já estava no cache. */
  cacheHit: boolean;
  ms: number;
  name: string;
  format: string;
  regions: number;
  samples: number;
  bytes: number;
  error: string;
}

/** Resultado de aquecer um instrumento nativo (bancos/tabelas). */
export interface EngineNativePrepare {
  ok: boolean;
  ms: number;
  name: string;
  error: string;
}

export interface EngineSamplerCacheStats {
  files: number;
  entries: number;
  maxFiles: number;
  maxEntries: number;
  hits?: number;
  misses?: number;
  evictions?: number;
}

/** Progresso da pré-carga de samplers pedida na abertura do concert. */
export interface EngineSamplerPreloadStatus {
  total: number;
  done: number;
  running: boolean;
  current: string;
  errors: string[];
}

/** Estado completo de um plugin, serializado por `getStateInformation`. */
export interface EnginePluginStateChunk {
  layerId: string;
  /** Bytes do estado do plugin codificados em base64. */
  data: string;
}

/** Retorno ao aplicar um estado completo via `setStateInformation`. */
export interface EnginePluginStateApplied {
  layerId: string;
  /** Tamanho em bytes do estado aplicado. */
  bytes: number;
}

/** Estado da janela nativa de edição de um plugin. */
export interface EngineEditorState {
  layerId: string;
  open: boolean;
  /** Presente quando a janela é de um slot de insert (Fase 3.1). */
  slot?: number;
}

/** Estado de um slot de insert (efeito) de um channel strip (Fase 3.1). */
export interface EngineInsertState {
  /** Layer ou barramento (aux/output) dono do slot (Fase 3.2). */
  layerId: string;
  /** Slot do channel strip (0 a `MAX_INSERTS - 1`). */
  slot: number;
  loaded: boolean;
  bypass: boolean;
  id: string;
  name: string;
  manufacturer: string;
  format: string;
  path: string;
  inputs: number;
  outputs: number;
}

/** Resultado de efetivar uma troca de patch sem corte. */
export interface EnginePatchSwapCommitted {
  /** Layers do patch que passou a tocar. */
  active: string[];
  /** Layers do patch anterior que continuam soando as caudas. */
  lingering: string[];
  /** Layers de patches aquecidos que continuam montados e mudos. */
  staged?: string[];
}

export interface EngineScanResult {
  count: number;
  plugins: EnginePluginInfo[];
  failed: string[];
  blacklisted: string[];
}

// ---- Comandos (corpo além de id/cmd) ------------------------------------------

export interface EngineCommands {
  ping: { args: {}; result: { pong: true } };
  quit: { args: {}; result: null };
  devices: { args: {}; result: EngineDevices };
  swapStats: { args: { reset?: boolean }; result: Record<string, unknown> };
  /** Diagnóstico: RSS e CPU do processo do engine (usado pelo aquecimento). */
  processStats: {
    args: {};
    result: { rssBytes?: number; cpuSeconds?: number; [key: string]: unknown };
  };
  /** Painel de diagnóstico: áudio, memória, vozes e cache numa leitura (zera o pico de carga). */
  diagnostics: { args: {}; result: EngineDiagnostics };
  /** Prende diálogos soltos do processo `pid` à janela X11 `parent`. */
  attachDialogs: { args: { pid: number; parent: number }; result: { attached: number } };
  /** Marca um layer como "patch aquecido": continua montado (staged) após as caudas. */
  keepLayerMounted: { args: { layerId: string; on?: boolean }; result: { ok: boolean } };
  /** P10: interpolação dos samplers nativos (linear = padrão). */
  samplerInterpolation: { args: { hermite?: boolean }; result: { hermite: boolean } };
  /** T0/abertura do concert: prepara um instrumento de sampler e mede. */
  samplerPrepare: {
    args: { path: string; bank?: number; program?: number };
    result: EngineSamplerPrepare;
  };
  /** Aquece os bancos de um instrumento nativo, sem entrar no grafo. */
  nativePrepare: {
    args: {
      plugin: string;
      factoryPatches?: string;
      zynBankDir?: string;
      zynUserDir?: string;
    };
    result: EngineNativePrepare;
  };
  /** Dimensiona o cache de samplers para o concert que está abrindo. */
  samplerCacheReserve: {
    args: { files: number; programs: number };
    result: EngineSamplerCacheStats;
  };
  samplerCacheStats: { args: {}; result: EngineSamplerCacheStats };
  audioConfiguration: { args: { rescan?: boolean }; result: EngineDevices };
  /** Abre o painel do driver (modal no motor) e devolve o estado depois de fechado. */
  audioControlPanel: { args: {}; result: EngineDevices };
  audioStart: {
    args: {
      inputs?: number;
      outputs?: number;
      type?: string;
      input?: string;
      output?: string;
      sampleRate?: number;
      bufferSize?: number;
      /** Padrão true: habilita todas as entradas MIDI. */
      midi?: boolean;
    };
    result: EngineDevices;
  };
  audioStop: { args: {}; result: null };
  mix: { args: {}; result: EngineMixState };
  setLayerMix: { args: LayerMixUpdate & { layerId: string }; result: EngineMixState };
  setMasterMix: { args: MasterMixUpdate; result: EngineMixState };
  midiEnable: { args: { identifier?: string; enabled?: boolean }; result: EngineDevices };
  plugins: { args: {}; result: { formats: string; plugins: EnginePluginInfo[]; blacklisted?: string[] } };
  scan: { args: { paths?: string[]; rescan?: boolean }; result: EngineScanResult };
  /** Carrega já os bundles LV2 das pastas no mundo do formato (boot do app). */
  warmLv2: { args: { paths?: string[] }; result: { bundles: number } };
  /** Remove um plugin da blacklist para que o próximo scan o tente de novo. */
  unblacklist: { args: { path: string }; result: { removed: boolean } };
  load: {
    args: {
      plugin?: string;
      path?: string;
      layerId?: string;
      minNote?: number;
      maxNote?: number;
      /** Strip do concert/set (Fase 3.3): fica carregado entre patches. */
      pinned?: boolean;
    };
    result: EngineLoadedPlugin;
  };
  /** Carrega um instrumento em modo encadeado (troca de patch sem corte). */
  stageLoad: {
    args: { plugin?: string; path?: string; layerId?: string; minNote?: number; maxNote?: number };
    result: EngineLoadedPlugin;
  };
  /** Efetiva a troca: ativa o patch encadeado e silencia ou drena o anterior. */
  commitPatchSwap: {
    args: { silence?: boolean; layers?: string[]; exclusive?: boolean };
    result: EnginePatchSwapCommitted;
  };
  unload: { args: { layerId?: string }; result: { unloaded: boolean } };
  setLayerRange: {
    args: { layerId: string; minNote: number; maxNote: number };
    result: EngineLoadedPlugin;
  };
  /** Liga/desliga o MIDI de um layer (geração em lote de presets). */
  setLayerMidiEnabled: {
    args: { layerId: string; enabled: boolean };
    result: EngineLoadedPlugin;
  };
  /** Faixa de velocity (1..127) aceita por um layer (Fase 3.4). */
  setLayerVelocityRange: {
    args: { layerId: string; minVelocity: number; maxVelocity: number };
    result: EngineLoadedPlugin;
  };
  /** Arpejador MIDI do layer (Fase 7.2). */
  setArp: { args: ArpSettings & { layerId: string }; result: EngineArpState };
  arp: { args: { layerId?: string }; result: EngineArpState };
  /** Preseter Drums: liga/desliga e publica o padrão (D4/D5). */
  setDrums: {
    args: { layerId: string; enabled?: boolean; pattern?: EngineDrumPattern; gainDb?: number; soloPad?: number };
    result: EngineDrumsState;
  };
  drums: { args: { layerId?: string }; result: EngineDrumsState };
  /** Posição leve para o indicador da janela (D7). */
  drumsPosition: { args: { layerId?: string }; result: { enabled: boolean; currentStep: number } };
  /** Preseter Drums: troca o kit (SF2/SFZ) do layer (v1.1). */
  loadDrumKit: {
    args: { layerId: string; path: string; bank?: number; program?: number };
    result: EngineDrumsState;
  };
  /** Preseter Drums: SF2/SFZ próprio de um pad; caminho vazio volta ao kit (v1.1). */
  setDrumPadSource: {
    args: {
      layerId: string;
      pad: number;
      path: string;
      bank?: number;
      program?: number;
      note?: number;
    };
    result: EngineDrumsState;
  };
  /** Transpose global em semitons (patch + set + concert), aplicado a todas as notas. */
  setTranspose: { args: { semitones: number }; result: null };
  /** Configura o strip de entrada de áudio (Fase 3.5). */
  setAudioInput: { args: Partial<AudioInputSettings> & { resetFeedback?: boolean }; result: AudioInputState };
  /** Estado do strip de entrada de áudio (configuração + peak/feedback). */
  audioInput: { args: {}; result: AudioInputState };
  /** Bloqueia no motor as mensagens marcadas como "Don't pass thru" (Fase 4.5). */
  setMidiThru: { args: { blocked: MidiThruBlock[] }; result: null };
  /** Filtro de entrada por dispositivo (CCs/tipos ignorados antes dos layers). */
  setMidiFilter: { args: { filters: unknown[] }; result: null };
  /** Relógio do host para os plugins (Fase 6.2). */
  setHostClock: { args: { bpm: number; numerator: number; denominator: number; playing: boolean }; result: null };
  /** Metrônomo do motor (Fase 6.2). */
  setMetronome: { args: { enabled: boolean; volumeDb: number; accentFirstBeat: boolean }; result: null };
  /** Gravação da saída (Fase 6.4). */
  recordStart: { args: { path: string }; result: { recording: boolean } };
  recordStop: { args: {}; result: { recording: boolean } };
  recordState: { args: {}; result: { recording: boolean } };
  /** Plugin Playback (Fase 6.4). */
  playbackLoad: { args: { path: string }; result: PlaybackState };
  playbackPlay: { args: {}; result: PlaybackState };
  playbackStop: { args: {}; result: PlaybackState };
  playbackState: { args: {}; result: PlaybackState };
  /** Pan law do concert (Fase 2.4). */
  setPanLaw: { args: { db: number; compensated: boolean }; result: null };
  layers: { args: {}; result: EngineLoadedPlugin[] };
  plugin: { args: {}; result: EngineLoadedPlugin | null };
  /** `all: true` inclui também os não automatizáveis. */
  params: { args: { all?: boolean; layerId?: string; slot?: number }; result: EngineParameter[] };
  /** Vozes ativas do instrumento nativo do layer (rodapé do painel). */
  voices: { args: { layerId?: string }; result: { activeVoices: number } };
  getParam: { args: { index: number; layerId?: string; slot?: number }; result: EngineParameter };
  setParam: { args: { index: number; value: number; layerId?: string; slot?: number }; result: EngineParameter };
  /** Estado completo do plugin (chunk) em base64. `slot` busca um insert; sem ele, o instrumento. */
  getState: { args: { layerId?: string; slot?: number }; result: EnginePluginStateChunk };
  /** Aplica um estado completo (chunk) em base64. */
  setState: { args: { layerId?: string; data: string; slot?: number }; result: EnginePluginStateApplied };
  /** Lista os programas internos de um plugin (instancia temporariamente). */
  pluginPrograms: {
    args: { plugin?: string; path?: string };
    result: { programs: { index: number; name: string }[]; current: number; count: number };
  };
  /** Troca o programa interno de um layer carregado. */
  setProgram: { args: { layerId?: string; index: number }; result: EngineLoadedPlugin };
  /** Preseter Dexed: relê os cartuchos .syx e devolve o layer atualizado. */
  dexedReload: { args: { layerId?: string }; result: EngineLoadedPlugin };
  /** Preseter Zyn: relê os presets .xiz e devolve o layer atualizado. */
  zynReload: { args: { layerId?: string }; result: EngineLoadedPlugin };
  /** Preseter Piano: caminhos dos modelos (opcional) e espera da carga; devolve o layer. */
  pianoLibrary: { args: { layerId?: string; libraries?: string[]; waitMs?: number }; result: EngineLoadedPlugin };
  /** Preseter Synth2: aplica um patch .sy1 (texto) no layer. */
  synth2LoadPatch: { args: { layerId?: string; data: string; name?: string }; result: EngineLoadedPlugin };
  /** Preseter Synth2: exporta os valores atuais como .sy1 (texto). */
  synth2SavePatch: { args: { layerId?: string; name: string }; result: { data: string } };
  /** Metadados do sampler nativo (regiões, presets, arquivo). */
  samplerInfo: {
    args: { layerId: string };
    result: Record<string, unknown>;
  };
  /** Pré-carrega instrumentos do sampler em segundo plano. */
  samplerPreload: {
    args: { paths: Array<{ path: string; bank?: number; program?: number }> };
    result: { queued: number };
  };
  /** Progresso da pré-carga: quantos programas já ficaram prontos. */
  samplerPreloadStatus: {
    args: Record<string, never>;
    result: {
      total: number;
      done: number;
      running: boolean;
      current: string;
      errors: string[];
    };
  };
  /** Troca o arquivo de um layer de sampler já carregado. */
  samplerReload: {
    args: {
      layerId: string;
      samplePath: string;
      bank?: number;
      programIndex?: number;
      loop?: boolean;
      polyphony?: number;
      attack?: number;
      decay?: number;
      sustain?: number;
      release?: number;
      cutoff?: number;
      resonance?: number;
      velocity?: number;
      transpose?: number;
      fineTune?: number;
      gain?: number;
    };
    result: EngineLoadedPlugin;
  };
  /** Carrega um SF2 num juicysfplugin e opcionalmente seleciona o programa. */
  loadSoundFont: {
    args: { layerId: string; path: string; programIndex?: number };
    result: EngineLoadedPlugin;
  };
  /** Aplica um arquivo `.vstpreset` num layer VST3 carregado. */
  setPresetFile: { args: { layerId?: string; path: string }; result: EngineLoadedPlugin };
  /** Exporta o som atual de um layer VST3 como arquivo `.vstpreset`. */
  getPresetFile: {
    args: { layerId?: string; path: string };
    result: { layerId: string; bytes: number; path: string };
  };
  /** Exporta o som atual de um plugin VST2 como `.fxp`. */
  saveVst2Fxp: {
    args: { layerId?: string; path: string };
    result: { layerId: string; bytes: number; path: string };
  };
  /** Aplica um `.fxp` num plugin VST2 carregado. */
  setVst2FxpFile: { args: { layerId?: string; path: string }; result: EngineLoadedPlugin };
  /** Abre (ou traz para a frente) a janela de edição do plugin. */
  openEditor: { args: { layerId?: string; slot?: number }; result: EngineEditorState };
  /** Fecha a janela de edição do plugin. */
  closeEditor: { args: { layerId?: string; slot?: number }; result: EngineEditorState };
  /** Slots de insert de um channel strip (Fase 3.1). */
  inserts: { args: { layerId?: string }; result: EngineInsertState[] };
  /** Carrega (substituindo) um efeito num slot de insert do channel strip. */
  setInsert: {
    args: { layerId?: string; slot: number; plugin?: string; path?: string; bypass?: boolean };
    result: EngineInsertState;
  };
  /** Remove o efeito de um slot de insert. */
  removeInsert: { args: { layerId?: string; slot: number }; result: EngineInsertState };
  /** Liga/desliga (bypass) o efeito de um slot, sem descarregá-lo. */
  setInsertBypass: { args: { layerId?: string; slot: number; bypass: boolean }; result: EngineInsertState };
  /** Estado dos barramentos Aux/Output do concert (Fase 3.2). */
  buses: { args: {}; result: EngineBusState[] };
  /** Altera um barramento: `bus` = "aux1".."aux4" / "output1".."output4". */
  setBusMix: { args: { bus: string } & BusMixUpdate; result: EngineBusState[] };
  /** Nível (dB) do send post-fader de um layer para o Aux `aux` (1..4). */
  setSend: { args: { layerId: string; aux: number; levelDb: number }; result: EngineMixState };
  /** Nível (dB) do send do bus do patch (Master do Patch) para o Aux `aux` (1..4). */
  setPatchSend: { args: { aux: number; levelDb: number }; result: EngineMixState };
  /** Nível (dB) do send do layer para o bus do patch; 0 dB é o padrão. */
  setLayerPatchSend: { args: { layerId: string; levelDb: number }; result: EngineMixState };
  /** Saída (Output 1..4) para onde o channel strip do layer manda o áudio. */
  setLayerOutput: { args: { layerId: string; output: number }; result: EngineMixState };
  noteOn: { args: { note: number; velocity?: number; channel?: number }; result: null };
  noteOff: { args: { note: number; velocity?: number; channel?: number }; result: null };
  midi: { args: { bytes: number[] }; result: null };
  panic: { args: {}; result: null };
}

export type EngineCommandName = keyof EngineCommands;

// ---- Conversões ----------------------------------------------------------------

/** Adapta um parâmetro do motor ao formato que a UI já usa (`VstParameter`). */
export function toVstParameter(p: EngineParameter): VstParameter {
  return {
    id: String(p.index),
    name: p.name,
    label: p.label,
    value: p.value,
    defaultValue: p.defaultValue,
    minValue: 0,
    maxValue: 1,
    stepCount: p.stepCount,
  };
}
