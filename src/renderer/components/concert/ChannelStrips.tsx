import { NumberField } from '../ui/NumberField';
import { EditableValue } from '../ui/EditableValue';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { meterColor } from './meter';
import type {
  ArpSettings,
  BusMixUpdate,
  BusSettings,
  ConcertStrip,
  EffectiveStrip,
  EngineMixState,
  Insert,
  LayerMixUpdate,
  MasterMixUpdate,
  Preset,
  PresetPluginAssignment,
  StripAttribute,
  StripLevel,
  StripOverride,
  VstParameter,
  VstPluginInfo,
  VstPreset,
} from '@shared/types';
import { DEFAULT_ARP, MAX_AUX_BUSES, MAX_INSERTS, MAX_OUTPUT_BUSES, SEND_OFF_DB, STRIP_ATTRIBUTES } from '@shared/types';
import { effectDisplayName, findEffect } from '@shared/effects/catalog';
import { NATIVE_INSTRUMENTS, nativeInstrumentEntry } from '@shared/native-instruments';
import type { ExternalMidiConfig } from '@shared/external-midi';
import { noteName } from '../composer/elementFactory';
import { ArpeggiatorModal } from './ArpeggiatorModal';
import { ExternalMidiStrip } from './ExternalMidiStrip';
import {
  maskedAttributes,
  stripLevelViews,
  stripTargets,
  viewAt,
  type StripEditTarget,
  type StripValue,
} from '@shared/strip-levels';
import { learnParameter, subscribeParameterLearn } from '../../services/parameter-learn';
import { InlineNumber, parseNumericText } from '../ui/InlineNumber';

/** Texto do pan ("C", "L 25", "R 100"). */
function formatPan (pan: number): string {
  if (Math.abs(pan) < 0.005) return 'C';
  return pan < 0 ? `L ${Math.round(-pan * 100)}` : `R ${Math.round(pan * 100)}`;
}

/** Aceita "-25", "25", "25%" ou "L25"/"R25" e devolve -1..1. */
function parsePan (text: string): number | null {
  const match = text.trim().match(/^([lrLR])?\s*(-?\d+(?:[.,]\d+)?)\s*%?$/);
  if (!match) return null;
  const number = Number(match[2].replace(',', '.'));
  if (!Number.isFinite(number)) return null;
  const letter = match[1]?.toLowerCase();
  const sign = letter === 'l' ? -1 : letter === 'r' ? 1 : Math.sign(number);
  return (sign * Math.min(100, Math.abs(number))) / 100;
}

/** Texto de nível em dB, com −∞ para o mínimo do send. */
function formatLevel (level: number): string {
  return level <= SEND_OFF_DB ? '−∞' : `${level.toFixed(1)} dB`;
}

/** Nível de send digitado: "-60" desliga (vira −∞). */
function parseLevel (text: string): number | null {
  const parsed = parseNumericText(text);
  if (parsed === null) return null;
  return Math.max(SEND_OFF_DB, Math.min(6, parsed));
}


/**
 * Efeitos embutidos do Preseter (calfnXT e a cadeia de guitarra do Guitarix).
 * Os bundles calfNXT mantêm o fabricante original do upstream ("calfNXT"), por
 * isso não bastam `manufacturer === 'Preseter'` nem o `source` do catálogo.
 */
function isPreseterPlugin (plugin: VstPluginInfo): boolean {
  if (plugin.manufacturer === 'Preseter' || plugin.manufacturer === 'calfNXT') return true;
  return findEffect(plugin.path)?.source === 'guitarix';
}

interface ChannelStripsProps {
  preset: Preset | null;
  editable: boolean;
  scannedPlugins: VstPluginInfo[];
  loadedPlugins: VstPluginInfo[];
  mixState: EngineMixState | null;
  /** Master do patch (bus interno do patch, antes da Output 1). */
  masterSettings: BusSettings;
  /** Aux 1..4 do concert (aba Aux/FX). */
  auxBuses?: BusSettings[];
  /** Aux ligado ao knob de send selecionado; abre a aba Aux automaticamente. */
  focusedSendAux?: number | null;
  /** Channel strips do concert e do set do patch atual (Fase 3.3). */
  concertStrips: ConcertStrip[];
  setStrips: ConcertStrip[];
  setName: string | null;
  setOverrides: Record<string, StripOverride> | undefined;
  /** Pares estéreo de saída disponíveis na interface de áudio (1 a 4). */
  availableOutputPairs: number;
  onRequestScan: () => Promise<unknown>;
  onAdd: (plugin: VstPluginInfo) => Promise<boolean>;
  /** Cria um layer novo dividindo o range do layer base (split). */
  onAddSplit: (
    plugin: VstPluginInfo,
    options: { baseLayerId: string; splitNote: number; keep: 'low' | 'high' }
  ) => Promise<boolean>;
  /** Escuta a próxima nota MIDI para definir a nota de corte do split. */
  onLearnSplitNote: (listener: (note: number) => void) => () => void;
  onRemove: (assignment: PresetPluginAssignment, layerId: string) => Promise<void>;
  onCopy: (assignment: PresetPluginAssignment, layerId: string) => Promise<boolean>;
  /** Troca o instrumento de um channel strip existente, preservando o strip. */
  onReplace: (assignment: PresetPluginAssignment, layerId: string, plugin: VstPluginInfo) => Promise<boolean>;
  /** Layer que deve ser selecionado após criar/carregar um instrumento. */
  focusLayerId?: string | null;
  onAddInsert: (layerId: string, slot: number, plugin: VstPluginInfo) => Promise<boolean>;
  onRemoveInsert: (layerId: string, slot: number) => Promise<void>;
  onToggleInsertBypass: (layerId: string, slot: number, bypass: boolean) => Promise<void>;
  onOpenInsertEditor: (layerId: string, slot: number) => void;
  /** Sends e saída dos channel strips (Fase 3.2). */
  onSetSend: (layerId: string, aux: number, levelDb: number) => void;
  /** Nível do send do layer para o bus do patch (Master do Patch como bus). */
  onSetLayerPatchSend: (layerId: string, levelDb: number) => void;
  /** Arpejador MIDI do layer (Fase 7.2). */
  onSetArp: (layerId: string, settings: ArpSettings) => void;
  onSetLayerOutput: (layerId: string, output: number) => void;
  /** Master do patch (Fase 3.2). */
  onSetBusMix: (bus: string, update: BusMixUpdate) => void;
  onAddBusInsert: (bus: string, slot: number, plugin: VstPluginInfo) => Promise<boolean>;
  onRemoveBusInsert: (bus: string, slot: number) => Promise<void>;
  onToggleBusInsertBypass: (bus: string, slot: number, bypass: boolean) => Promise<void>;
  onOpenBusInsertEditor: (bus: string, slot: number) => void;
  /** Channel strips do concert/set: edição por nível e sobreposições (Fase 3.3). */
  onAddStrip: (level: 'concert' | 'set', plugin: VstPluginInfo) => Promise<boolean>;
  onRemoveStrip: (level: 'concert' | 'set', stripId: string) => Promise<void>;
  onRenameStrip: (level: 'concert' | 'set', stripId: string, name: string) => void;
  onSetStripValue: (
    target: StripEditTarget,
    stripId: string,
    attr: StripAttribute,
    value: StripValue
  ) => void;
  onSetStripInserts: (target: StripEditTarget, stripId: string, inserts: Insert[]) => Promise<boolean>;
  /** Tira o atributo do nível em que ele está sobreposto (volta ao herdado). */
  onRevertStripAttribute: (target: StripEditTarget, stripId: string, attr: StripAttribute) => void;
  onSelectedLayerChange?: (layerId: string | null) => void;
  onOpenEditor?: (layerId: string) => void;
  /** Layers cuja janela nativa do plugin está aberta. */
  editorOpenLayerIds: Set<string>;
  onSetParameter: (layerId: string, parameterId: string, value: number) => void;
  onSetLayerMix: (layerId: string, update: LayerMixUpdate) => void;
  onSetMasterMix: (update: MasterMixUpdate) => void;
  /** Timbre MIDI externo: criar, editar, atualizar e enviar ao vivo. */
  externalMidiEnabled: boolean;
  onAddExternalMidi: () => void;
  /** Carrega um SF2/SFZ arrastado para a área de layers. */
  onDropSampleFile: (filePath: string) => Promise<boolean>;
  /** Abre o diálogo de arquivo do sampler e cria um layer. */
  onAddSampler: () => Promise<boolean>;
  onEditExternalMidi: (layerId: string) => void;
  onUpdateExternalMidi: (layerId: string, config: ExternalMidiConfig) => void;
  onSendExternalMidi: (portName: string, message: number[]) => void;
}

/** Onde o seletor de plugins está carregando: num layer do patch, num strip herdado ou trocando um instrumento. */
type PickerTarget =
  | { kind: 'layer' }
  | { kind: 'split'; baseLayerId: string; splitNote: number; keep: 'low' | 'high' }
  | { kind: 'strip'; level: 'concert' | 'set' }
  | { kind: 'replace'; assignment: PresetPluginAssignment; layerId: string };

const layerIdFor = (preset: Preset, assignment: PresetPluginAssignment, index: number) =>
  assignment.layerId ?? `${preset.id}:layer:${index}`;

/** Número do Aux a partir do id do barramento (`aux2` → 2). */
const auxNumber = (busId: string): number | null => {
  const match = /^aux(\d+)$/.exec(busId);
  return match ? Number(match[1]) : null;
};

const meterHeight = (peakDb: number) => Math.max(0, Math.min(100, ((peakDb + 60) / 60) * 100));

/** Nota MIDI válida (0 a 127). */
const clampNote = (value: number) => (Number.isFinite(value) ? Math.max(0, Math.min(127, Math.round(value))) : 0);

/** Velocity MIDI válida (1 a 127). */
const clampVelocity = (value: number) => (Number.isFinite(value) ? Math.max(1, Math.min(127, Math.round(value))) : 1);

/** Executa o reset sem deixar o duplo clique disparar outras ações do strip. */
const resetOnDoubleClick = (reset: () => void) => (event: React.MouseEvent<HTMLInputElement>) => {
  event.preventDefault();
  event.stopPropagation();
  reset();
};

/** Valor padrão do parâmetro; se o plugin não informar, usa o meio da faixa. */
const resetParameterValue = (parameter: VstParameter) => {
  const fallback = (parameter.minValue + parameter.maxValue) / 2;
  const value = Number.isFinite(parameter.defaultValue) ? parameter.defaultValue : fallback;
  return Math.max(parameter.minValue, Math.min(parameter.maxValue, value));
};

/** Nome do atributo na UI (Fase 3.3). */
const STRIP_ATTRIBUTE_LABELS: Record<StripAttribute, string> = {
  volumeDb: 'Volume',
  pan: 'Pan',
  muted: 'Mute',
  solo: 'Solo',
  minNote: 'Low Key',
  maxNote: 'High Key',
  velocityMin: 'Velocity mín.',
  velocityMax: 'Velocity máx.',
  output: 'Saída',
  sends: 'Sends',
  inserts: 'Inserts',
};

/** Níveis que a UI pode editar. */
const STRIP_TARGET_LABELS: Record<StripEditTarget, string> = {
  patch: 'Patch',
  set: 'Set',
  concert: 'Concert',
};

/** Valor de um atributo em texto curto, para avisar o que está sobreposto. */
const formatStripValue = (strip: EffectiveStrip | undefined, attr: StripAttribute): string => {
  if (!strip) return '—';
  switch (attr) {
    case 'volumeDb':
      return `${strip.volumeDb.toFixed(1)} dB`;
    case 'pan':
      return strip.pan === 0
        ? 'C'
        : strip.pan < 0
          ? `L ${Math.round(-strip.pan * 100)}`
          : `R ${Math.round(strip.pan * 100)}`;
    case 'muted':
      return strip.muted ? 'ligado' : 'desligado';
    case 'solo':
      return strip.solo ? 'ligado' : 'desligado';
    case 'minNote':
      return `nota ${strip.minNote}`;
    case 'maxNote':
      return `nota ${strip.maxNote}`;
    case 'velocityMin':
      return `velocity ${strip.velocityMin}`;
    case 'velocityMax':
      return `velocity ${strip.velocityMax}`;
    case 'output':
      return `Output ${strip.output}`;
    case 'sends':
      return strip.sends.map((level, index) => `A${index + 1} ${level > SEND_OFF_DB ? level.toFixed(0) : '−∞'}`).join(' · ');
    case 'inserts':
      return strip.inserts.length === 0
      ? 'nenhum'
      : strip.inserts.map((insert) => effectDisplayName(insert.path, insert.name)).join(' · ');
    default:
      return '—';
  }
};

export const ChannelStrips: React.FC<ChannelStripsProps> = ({
  preset,
  editable,
  scannedPlugins,
  loadedPlugins,
  mixState,
  masterSettings,
  auxBuses = [],
  focusedSendAux = null,
  concertStrips,
  setStrips,
  setName,
  setOverrides,
  availableOutputPairs,
  onRequestScan,
  onAdd,
  onAddSplit,
  onLearnSplitNote,
  onRemove,
  onCopy,
  onReplace,
  focusLayerId,
  onAddInsert,
  onRemoveInsert,
  onToggleInsertBypass,
  onOpenInsertEditor,
  onSetSend,
  onSetLayerPatchSend,
  onSetArp,
  onSetLayerOutput,
  onSetBusMix,
  onAddBusInsert,
  onRemoveBusInsert,
  onToggleBusInsertBypass,
  onOpenBusInsertEditor,
  onAddStrip,
  onRemoveStrip,
  onRenameStrip,
  onSetStripValue,
  onSetStripInserts,
  onRevertStripAttribute,
  onSelectedLayerChange,
  onOpenEditor,
  editorOpenLayerIds,
  onSetParameter,
  onSetLayerMix,
  onSetMasterMix,
  externalMidiEnabled,
  onAddExternalMidi,
  onDropSampleFile,
  onAddSampler,
  onEditExternalMidi,
  onUpdateExternalMidi,
  onSendExternalMidi,
}) => {
  const plugins = preset?.plugins ?? [];
  const outputPairLimit = Math.max(1, Math.min(MAX_OUTPUT_BUSES, availableOutputPairs || 1));
  const outputOptions = (current: number) => {
    const values = new Set<number>();
    for (let index = 1; index <= outputPairLimit; index += 1) values.add(index);
    if (current > outputPairLimit) values.add(current);
    return [...values]
      .sort((a, b) => a - b)
      .map((value) => ({
        value,
        label: value > outputPairLimit ? `Output ${value} (indisponível)` : `Output ${value}`,
        unavailable: value > outputPairLimit,
      }));
  };
  const samplerEntry: VstPluginInfo = {
    id: 'preseter.sampler',
    name: 'Preseter Sampler (SF2/SFZ)',
    path: 'preseter.sampler',
    isLoaded: false,
    isInstrument: true,
    parameters: [],
    manufacturer: 'Preseter',
    version: '1.0',
    category: 'Sampler',
    format: 'Native',
    arch: 'x64',
  };
  const nativeEntries: VstPluginInfo[] = NATIVE_INSTRUMENTS
    .filter((instrument) => !instrument.legacy)
    .map((instrument) => nativeInstrumentEntry(instrument.id))
    .filter((entry): entry is VstPluginInfo => entry !== null);
  const instruments = [...nativeEntries, samplerEntry, ...scannedPlugins.filter((plugin) => plugin.isInstrument)];
  const effects = scannedPlugins.filter((plugin) => !plugin.isInstrument);
  const [selectedLayerId, setSelectedLayerId] = useState<string | null>(null);
  /** Último layer recebido por `focusLayerId`; evita reaplicar o foco a cada render. */
  const focusedLayerRef = useRef<string | null>(null);
  const [view, setView] = useState<'layers' | 'aux'>('layers');
  const [highlightedAux, setHighlightedAux] = useState<number | null>(null);
  const [arpLayer, setArpLayer] = useState<{ layerId: string; name: string; settings: ArpSettings } | null>(null);
  const [picker, setPicker] = useState<PickerTarget | null>(null);
  /** Busca do seletor de instrumento/plugin (nome ou fabricante). */
  const [pickerQuery, setPickerQuery] = useState('');
  /** Busca do seletor de efeito do insert (nome Preseter, plugin ou fabricante). */
  const [insertQuery, setInsertQuery] = useState('');
  const [addMenuOpen, setAddMenuOpen] = useState(false);
  const [splitDraft, setSplitDraft] = useState<{
    baseLayerId: string;
    splitNote: number;
    keep: 'low' | 'high';
    learning: boolean;
  } | null>(null);
  const [insertPicker, setInsertPicker] = useState<{
    title: string;
    slot: number;
    pick: (plugin: VstPluginInfo) => Promise<boolean>;
  } | null>(null);
  const [scanning, setScanning] = useState(false);
  const [busy, setBusy] = useState(false);
  const [stripEditTargets, setStripEditTargets] = useState<Record<string, StripEditTarget>>({});
  const [loadingMessage, setLoadingMessage] = useState<string | null>(null);
  const [learningParameter, setLearningParameter] = useState(false);
  const [vstPresets, setVstPresets] = useState<VstPreset[]>([]);
  const [presetChoices, setPresetChoices] = useState<Record<string, string>>({});
  const [presetBusy, setPresetBusy] = useState<string | null>(null);
  const [presetMenu, setPresetMenu] = useState<string | null>(null);
  const [presetDialog, setPresetDialog] = useState<{
    layerId: string;
    layerName: string;
    name: string;
  } | null>(null);
  const [fxpDialog, setFxpDialog] = useState<{
    layerId: string;
    layerName: string;
    pluginName: string;
    fsvr: boolean;
    programCount: number;
    mode: 'current' | 'all';
    bank: 'all' | 'A' | 'B' | 'C';
    name: string;
  } | null>(null);
  const [fxpBusy, setFxpBusy] = useState(false);
  const [fxpProgress, setFxpProgress] = useState<{
    current: number;
    total: number;
    name: string;
  } | null>(null);
  const [presetNotice, setPresetNotice] = useState<string | null>(null);
  const [savingPreset, setSavingPreset] = useState(false);
  const [width, setWidth] = useState<number>(() => {
    try {
      const raw = localStorage.getItem('preseter.channelStripsWidth.v1');
      const parsed = raw ? Number(raw) : NaN;
      if (Number.isFinite(parsed)) return Math.max(280, Math.min(640, parsed));
    } catch { /* ignora */ }
    return 480;
  });
  const resizing = useRef<{ startX: number; originW: number } | null>(null);
  const widthRef = useRef(width);
  widthRef.current = width;
  const layers = preset
    ? plugins.map((assignment, index) => ({ assignment, layerId: layerIdFor(preset, assignment, index), index }))
    : [];
  const selectedLayer = layers.find((layer) => layer.layerId === selectedLayerId) ?? layers[0] ?? null;
  const canAdd = editable;
  /** O Preseter agora usa somente strips do patch; níveis herdados ficam desativados. */
  const showInheritedLevels = false;
  /** Valores dos strips herdados em cada nível (concert/set/patch) — Fase 3.3. */
  const stripViews = useMemo(
    () => stripLevelViews({ concertStrips, setStrips, setOverrides, patch: preset }),
    [concertStrips, setStrips, setOverrides, preset]
  );
  /** Nível em que este strip está sendo editado (Patch por padrão). */
  const editTargetFor = (stripId: string, level: StripLevel): StripEditTarget => {
    const allowed = stripTargets(level);
    const chosen = stripEditTargets[stripId];
    return chosen && allowed.includes(chosen) ? chosen : allowed[0];
  };
  const selectedKey = selectedLayer?.layerId ?? null;
  useEffect(() => { onSelectedLayerChange?.(selectedKey); }, [selectedKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // Cada abertura do seletor começa com a busca vazia.
  useEffect(() => { setPickerQuery(''); }, [picker]);

  useEffect(() => subscribeParameterLearn(setLearningParameter), []);

  useEffect(() => {
    let active = true;
    const apply = (result: { presets?: VstPreset[] } | null) => {
      if (active) setVstPresets(result?.presets ?? []);
    };
    void window.electronAPI.vstPresetsList().then(apply).catch(() => undefined);
    window.electronAPI.onVstPresetsUpdated(apply);
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!presetNotice) return;
    const timer = window.setTimeout(() => setPresetNotice(null), 4000);
    return () => window.clearTimeout(timer);
  }, [presetNotice]);

  useEffect(() => {
    if (!presetMenu) return;
    const close = () => setPresetMenu(null);
    window.addEventListener('mousedown', close);
    return () => window.removeEventListener('mousedown', close);
  }, [presetMenu]);

  useEffect(() => {
    window.electronAPI.onVstFxpProgress((payload) => setFxpProgress(payload));
  }, []);

  // Selecionar um knob de send na área gráfica abre a aba Aux e destaca o destino.
  useEffect(() => {
    if (!focusedSendAux) return;
    setView('aux');
    setHighlightedAux(focusedSendAux);
  }, [focusedSendAux]);

  useEffect(() => {
    if (selectedLayerId && !layers.some((layer) => layer.layerId === selectedLayerId)) {
      setSelectedLayerId(layers[0]?.layerId ?? null);
    }
  }, [selectedLayerId, layers]);

  useEffect(() => {
    if (!focusLayerId) {
      focusedLayerRef.current = null;
      return;
    }
    if (focusedLayerRef.current === focusLayerId) return;
    if (layers.some((layer) => layer.layerId === focusLayerId)) {
      focusedLayerRef.current = focusLayerId;
      setSelectedLayerId(focusLayerId);
    }
  }, [focusLayerId, layers]);

  // Learn da nota de corte do split: pega a próxima nota MIDI pressionada.
  useEffect(() => {
    if (!splitDraft?.learning) return;
    const unsubscribe = onLearnSplitNote((note) => {
      setSplitDraft((previous) => (previous ? { ...previous, splitNote: note, learning: false } : previous));
    });
    const timer = window.setTimeout(() => {
      setSplitDraft((previous) => (previous ? { ...previous, learning: false } : previous));
    }, 15000);
    return () => {
      unsubscribe();
      window.clearTimeout(timer);
    };
  }, [splitDraft?.learning, onLearnSplitNote]);

  const withLoadingMessage = async (action: () => Promise<boolean>) => {
    setBusy(true);
    setLoadingMessage('Carregando instrumento VST… isso pode levar cerca de 10 segundos.');
    const messageTimer = window.setTimeout(() => {
      setLoadingMessage('Ainda carregando… instrumentos maiores podem demorar mais de 10 segundos.');
    }, 10_000);
    try {
      return await action();
    } finally {
      window.clearTimeout(messageTimer);
      setLoadingMessage(null);
      setBusy(false);
    }
  };

  const requestScanIfEmpty = (empty: boolean) => {
    if (empty && !scanning) {
      setScanning(true);
      void onRequestScan().finally(() => setScanning(false));
    }
  };

  /** Seletor de plugin: um layer novo no patch ou um channel strip do concert/set. */
  const openPicker = (target: PickerTarget) => {
    setPicker(target);
    const picksInstrument = target.kind === 'layer' || target.kind === 'split';
    requestScanIfEmpty(picksInstrument ? instruments.length === 0 : scannedPlugins.length === 0);
  };

  /** Inicia o assistente de split usando o layer selecionado como base. */
  const startSplit = () => {
    const base = selectedLayer;
    if (!base) return;
    const min = base.assignment.minNote ?? 0;
    const max = base.assignment.maxNote ?? 127;
    if (max - min < 1) return;
    const preferred = 60 >= min + 1 && 60 <= max ? 60 : Math.round((min + max) / 2);
    setSplitDraft({
      baseLayerId: base.layerId,
      splitNote: Math.max(min + 1, Math.min(max, preferred)),
      keep: 'low',
      learning: false,
    });
    setAddMenuOpen(false);
  };

  /** Seletor de efeito para um slot de insert, com o dono resolvido pelo chamador. */
  const openInsertPicker = (
    title: string,
    slot: number,
    pick: (plugin: VstPluginInfo) => Promise<boolean>
  ) => {
    setInsertQuery('');
    setInsertPicker({ title, slot, pick });
    requestScanIfEmpty(effects.length === 0);
  };

  const renderInsertSlot = (options: {
    ownerId: string;
    slot: number;
    insert?: Insert;
    onToggleBypass: (ownerId: string, slot: number, bypass: boolean) => void;
    onRemove: (ownerId: string, slot: number) => void;
    onOpenEditor: (ownerId: string, slot: number) => void;
    onRequestInsert: () => void;
  }) => {
    const { ownerId, slot, insert } = options;
    const insertName = insert ? effectDisplayName(insert.path, insert.name) : '';
    return (
      <div
        key={slot}
        className="hw-inset flex items-center gap-1 px-1 py-0.5 text-[8px]"
        style={{ color: insert ? '#E5E5EA' : '#8E8E93' }}
      >
        <span className="w-2 shrink-0" style={{ color: '#6E6E73' }}>{slot + 1}</span>
        {insert ? (
          <>
            <span
              className="min-w-0 flex-1 truncate"
              title={`${insertName} — ${insert.bypass ? 'em bypass' : 'ativo'}`}
              style={insert.bypass ? { color: '#8E8E93', textDecoration: 'line-through' } : undefined}
            >
              {insertName}
            </span>
            <button
              className="hw-squarebtn shrink-0 px-1 disabled:opacity-40"
              aria-pressed={insert.bypass}
              aria-label={`Bypass de ${insertName}`}
              title="Bypass do efeito"
              disabled={!editable || busy}
              onClick={(event) => { event.stopPropagation(); options.onToggleBypass(ownerId, slot, !insert.bypass); }}
              style={insert.bypass ? { color: '#FFB74D', borderColor: '#FFB74D' } : undefined}
            >
              B
            </button>
            <button
              className="hw-squarebtn shrink-0 px-1"
              aria-label={`Abrir a janela de ${insertName}`}
              title="Abrir a janela do efeito"
              onClick={(event) => { event.stopPropagation(); options.onOpenEditor(ownerId, slot); }}
            >
              E
            </button>
            <button
              className="hw-squarebtn shrink-0 px-1 disabled:opacity-40"
              aria-label={`Remover ${insertName}`}
              title="Remover o efeito"
              disabled={!editable || busy}
              onClick={(event) => { event.stopPropagation(); options.onRemove(ownerId, slot); }}
            >
              ✕
            </button>
          </>
        ) : (
          <button
            className="min-w-0 flex-1 truncate rounded text-left disabled:opacity-40"
            disabled={!editable || busy}
            title={editable ? 'Carregar um efeito VST3 neste slot' : 'Edite o patch para alterar os inserts'}
            onClick={(event) => { event.stopPropagation(); options.onRequestInsert(); }}
          >
            ＋ vazio
          </button>
        )}
      </div>
    );
  };

  /** Medidor, volume, pan, mute e solo de um channel strip (layer ou herdado). */
  const renderFader = (options: {
    label: string;
    peakDb: number;
    volumeDb: number;
    pan: number;
    muted: boolean;
    solo: boolean;
    disabled: boolean;
    /** Strip de entrada de áudio não tem solo (Fase 3.5). */
    showSolo?: boolean;
    onMix: (update: LayerMixUpdate) => void;
  }) => {
    const { label, disabled } = options;
    const percent = meterHeight(options.peakDb);
    return (
      <>
        <div className="mt-2 flex items-center justify-center gap-2">
          <div className="relative h-28 w-2 overflow-hidden rounded-sm bg-black/70" role="meter" aria-label={`${label} peak`} aria-valuemin={-60} aria-valuemax={0} aria-valuenow={Math.max(-60, options.peakDb)}>
            <div className="absolute bottom-0 w-full" style={{ height: `${percent}%`, background: meterColor(options.peakDb) }} />
          </div>
          <div className="flex h-28 flex-col items-center justify-between">
            <InlineNumber
              value={options.volumeDb}
              min={-60}
              max={24}
              format={(level) => `${level.toFixed(1)} dB`}
              onCommit={(level) => options.onMix({ volumeDb: level })}
              onReset={() => options.onMix({ volumeDb: 0 })}
              disabled={disabled}
              ariaLabel={`Volume de ${label} (valor)`}
              className="w-11 text-[8px]"
              style={{ color: '#C6C6CB' }}
            />
            <input
              aria-label={`Volume de ${label}`}
              type="range"
              min={-60}
              max={24}
              step={0.1}
              value={options.volumeDb}
              disabled={disabled}
              onClick={(event) => event.stopPropagation()}
              onDoubleClick={resetOnDoubleClick(() => options.onMix({ volumeDb: 0 }))}
              onChange={(event) => options.onMix({ volumeDb: Number(event.target.value) })}
              title="Duplo clique para voltar a 0 dB"
              className="h-20 w-4"
              style={{ writingMode: 'vertical-lr', direction: 'rtl', accentColor: '#0A84FF' }}
            />
            <span className="text-[8px]" style={{ color: '#8E8E93' }}>−60</span>
          </div>
        </div>
        <label className="mt-2 block text-[8px]" style={{ color: '#9A9AA0' }}>
          PAN{' '}
          <span className="float-right" style={{ color: '#C6C6CB' }}>
            <InlineNumber
              value={options.pan}
              min={-1}
              max={1}
              format={formatPan}
              editText={(pan) => String(Math.round(pan * 100))}
              parse={parsePan}
              onCommit={(pan) => options.onMix({ pan })}
              onReset={() => options.onMix({ pan: 0 })}
              disabled={disabled}
              ariaLabel={`Pan de ${label} (valor)`}
              className="w-10 text-[8px]"
            />
          </span>
          <input
            aria-label={`Pan de ${label}`}
            type="range"
            min={-1}
            max={1}
            step={0.01}
            value={options.pan}
            disabled={disabled}
            onClick={(event) => event.stopPropagation()}
            onDoubleClick={resetOnDoubleClick(() => options.onMix({ pan: 0 }))}
            onChange={(event) => options.onMix({ pan: Number(event.target.value) })}
            title="Duplo clique para voltar ao centro"
            className="w-full"
            style={{ accentColor: '#0A84FF' }}
          />
        </label>
        <div className="mt-1 flex gap-1">
          <button
            className="hw-squarebtn flex-1 px-1 py-1 text-[9px]"
            aria-pressed={options.muted}
            disabled={disabled}
            onClick={(event) => { event.stopPropagation(); options.onMix({ muted: !options.muted }); }}
            style={options.muted ? { color: '#FF8A80', borderColor: '#FF554D' } : undefined}
          >MUTE</button>
          {options.showSolo !== false && (
            <button
              className="hw-squarebtn flex-1 px-1 py-1 text-[9px]"
              aria-pressed={options.solo}
              disabled={disabled}
              onClick={(event) => { event.stopPropagation(); options.onMix({ solo: !options.solo }); }}
              style={options.solo ? { color: '#FFFFFF', background: '#0A84FF' } : undefined}
            >SOLO</button>
          )}
        </div>
      </>
    );
  };

  /** Os slots de insert de um channel strip (layer, barramento ou herdado). */
  const renderInserts = (options: {
    ownerId: string;
    inserts: Insert[];
    onToggleBypass: (ownerId: string, slot: number, bypass: boolean) => void;
    onRemove: (ownerId: string, slot: number) => void;
    onOpenEditor: (ownerId: string, slot: number) => void;
    onRequestInsert: (slot: number) => void;
    /** Modo compacto: mostra só os efeitos carregados e um botão de adicionar. */
    compact?: boolean;
    title?: string;
  }) => {
    const loaded = [...options.inserts].sort((a, b) => a.slot - b.slot);
    const firstFree = Array.from({ length: MAX_INSERTS }, (_, slot) => slot)
      .find((slot) => !loaded.some((insert) => insert.slot === slot));
    if (options.compact) {
      return (
        <div className="mt-2">
          <span className="hw-label" style={{ fontSize: 8 }}>{options.title ?? 'EFEITOS'}</span>
          <div className="mt-1 space-y-0.5">
            {loaded.map((insert) => (
              <span key={insert.slot}>
                {renderInsertSlot({
                  ownerId: options.ownerId,
                  slot: insert.slot,
                  insert,
                  onToggleBypass: options.onToggleBypass,
                  onRemove: options.onRemove,
                  onOpenEditor: options.onOpenEditor,
                  onRequestInsert: () => options.onRequestInsert(insert.slot),
                })}
              </span>
            ))}
            {firstFree !== undefined && (
              <button
                type="button"
                className="w-full rounded px-1 py-1 text-left text-[8px] text-slate-300 hover:bg-white/10 disabled:opacity-40"
                disabled={!editable || busy}
                onClick={(event) => { event.stopPropagation(); options.onRequestInsert(firstFree); }}
                title={editable ? 'Carregar um efeito VST3 neste channel strip' : 'Edite o patch para alterar os efeitos'}
              >
                ＋ {loaded.length > 0 ? 'outro efeito' : 'Adicionar efeito'}
              </button>
            )}
          </div>
        </div>
      );
    }
    return (
      <div className="mt-2">
        <span className="hw-label" style={{ fontSize: 8 }}>{options.title ?? 'INSERTS'}</span>
        <div className="mt-1 space-y-0.5">
          {Array.from({ length: MAX_INSERTS }, (_, slot) => (
            <span key={slot}>
              {renderInsertSlot({
                ownerId: options.ownerId,
                slot,
                insert: options.inserts.find((item) => item.slot === slot),
                onToggleBypass: options.onToggleBypass,
                onRemove: options.onRemove,
                onOpenEditor: options.onOpenEditor,
                onRequestInsert: () => options.onRequestInsert(slot),
              })}
            </span>
          ))}
        </div>
      </div>
    );
  };

  /** Strip do Master do Patch (bus interno do patch, antes da Output 1). */
  const renderBusStrip = (
    ownerId: string,
    label: string,
    kind: 'aux' | 'output' | 'master',
    settings: BusSettings & { sends?: number[] },
    highlighted = false
  ) => {
    const live = kind === 'master'
      ? mixState?.patch
      : mixState?.aux.find((bus) => bus.bus === ownerId)
        ?? mixState?.outputs.find((bus) => bus.bus === ownerId);
    // O Master do Patch pertence ao patch, então o valor salvo manda no
    // controle; o medidor continua vindo do motor. Isso evita que um
    // mixState antigo (sem layers carregados) mostre o volume de outro patch.
    const mix = {
      volumeDb: kind === 'master' ? settings.volumeDb : live?.volumeDb ?? settings.volumeDb,
      pan: kind === 'master' ? settings.pan : live?.pan ?? settings.pan,
      muted: kind === 'master' ? settings.muted : live?.muted ?? settings.muted,
      peakDb: live?.peakDb ?? -100,
      output: live?.output ?? settings.output ?? 1,
    };
    const percent = meterHeight(mix.peakDb);
    const inserts = [...(settings.inserts ?? [])].sort((a, b) => a.slot - b.slot);
    return (
      <section
        key={ownerId}
        data-testid={`bus-strip-${ownerId}`}
        className={`flex ${kind === 'master' ? 'w-[152px]' : 'w-[124px]'} shrink-0 flex-col rounded-xl p-2`}
        style={{
          border: `1px solid ${highlighted ? '#FF9F0A' : kind === 'master' ? '#30D158' : '#3A3A3C'}`,
          background: 'linear-gradient(to bottom, #1F1F21, #26262A)',
          ...(highlighted ? { boxShadow: '0 0 0 1px #FF9F0A' } : {}),
        }}
        onClick={() => { if (kind === 'aux') setHighlightedAux(auxNumber(ownerId)); }}
      >
        <div className="flex items-center gap-1.5 border-b pb-1.5" style={{ borderColor: '#3A3A3C' }}>
          <span
            className="rounded px-1 py-0.5 text-[9px] font-bold"
            style={{ background: kind === 'aux' ? '#FF9F0A' : kind === 'master' ? '#30D158' : '#5E5CE6', color: kind === 'master' ? '#0B1A10' : '#FFFFFF' }}
          >
            {kind === 'aux' ? 'AUX' : kind === 'master' ? 'MST' : 'OUT'}
          </span>
          <span className="min-w-0 flex-1 truncate text-[10px] font-semibold text-white" title={label}>{label}</span>
        </div>
        <div className="mt-2 flex items-center justify-center gap-2">
          <div
            className="relative h-24 w-2 overflow-hidden rounded-sm bg-black/70"
            role="meter"
            aria-label={`${label} peak`}
            aria-valuemin={-60}
            aria-valuemax={0}
            aria-valuenow={Math.max(-60, mix.peakDb)}
          >
            <div className="absolute bottom-0 w-full" style={{ height: `${percent}%`, background: meterColor(mix.peakDb) }} />
          </div>
          <div className="flex h-24 flex-col items-center justify-between">
            <EditableValue
              className="text-[8px]"
              style={{ color: '#C6C6CB' }}
              ariaLabel={`Volume de ${label}`}
              display={`${mix.volumeDb.toFixed(1)} dB`}
              onCommit={(typed) => onSetBusMix(ownerId, { volumeDb: Math.max(-60, Math.min(24, typed)) })}
            />
            <input
              aria-label={`Volume de ${label}`}
              type="range"
              min={-60}
              max={24}
              step={0.1}
              value={mix.volumeDb}
              onClick={(event) => event.stopPropagation()}
              onDoubleClick={resetOnDoubleClick(() => onSetBusMix(ownerId, { volumeDb: 0 }))}
              onChange={(event) => onSetBusMix(ownerId, { volumeDb: Number(event.target.value) })}
              title="Duplo clique para voltar a 0 dB"
              className="h-16 w-4"
              style={{ writingMode: 'vertical-lr', direction: 'rtl', accentColor: '#0A84FF' }}
            />
            <span className="text-[8px]" style={{ color: '#8E8E93' }}>−60</span>
          </div>
        </div>
        <label className="mt-2 block text-[8px]" style={{ color: '#9A9AA0' }}>
          PAN <EditableValue
            className="float-right"
            ariaLabel={`Pan de ${label} (-100 esquerda, 100 direita)`}
            display={mix.pan === 0 ? 'C' : mix.pan < 0 ? `L ${Math.round(-mix.pan * 100)}` : `R ${Math.round(mix.pan * 100)}`}
            editText={String(Math.round(mix.pan * 100))}
            toRange={(typed) => typed / 100}
          />
          <input
            aria-label={`Pan de ${label}`}
            type="range"
            min={-1}
            max={1}
            step={0.01}
            value={mix.pan}
            onClick={(event) => event.stopPropagation()}
            onDoubleClick={resetOnDoubleClick(() => onSetBusMix(ownerId, { pan: 0 }))}
            onChange={(event) => onSetBusMix(ownerId, { pan: Number(event.target.value) })}
            title="Duplo clique para voltar ao centro"
            className="w-full"
            style={{ accentColor: '#0A84FF' }}
          />
        </label>
        {kind === 'master' && (
          <div className="mt-1 space-y-0.5 text-[8px]" style={{ color: '#9A9AA0' }}>
            <span className="hw-label" style={{ fontSize: 8 }}>SENDS DO PATCH</span>
            {Array.from({ length: MAX_AUX_BUSES }, (_, index) => {
              const level = settings.sends?.[index] ?? SEND_OFF_DB;
              const destaque = highlightedAux === index + 1;
              return (
                <div key={index} className="flex justify-between" style={destaque ? { color: '#FF9F0A' } : undefined}>
                  <span>Aux {index + 1}</span>
                  <span style={{ color: destaque ? '#FF9F0A' : '#C6C6CB' }}>
                    {level <= SEND_OFF_DB ? '−∞' : `${level.toFixed(1)} dB`}
                  </span>
                </div>
              );
            })}
          </div>
        )}
        <button
          className="hw-squarebtn mt-1 w-full px-1 py-1 text-[9px]"
          aria-pressed={mix.muted}
          onClick={(event) => { event.stopPropagation(); onSetBusMix(ownerId, { muted: !mix.muted }); }}
          style={mix.muted ? { color: '#FF8A80', borderColor: '#FF554D' } : undefined}
        >
          MUTE
        </button>
        {kind === 'aux' && (
          <label className="mt-1 flex items-center gap-1 text-[8px]" style={{ color: '#9A9AA0' }}>
            OUT
            <select
              aria-label={`Saída de ${label}`}
              className="min-w-0 flex-1 rounded px-1 py-0.5 text-[8px] outline-none"
              style={{ border: '1px solid #3A3A3C', background: '#1F1F21', color: '#E5E5EA' }}
              value={mix.output}
              onClick={(event) => event.stopPropagation()}
              onChange={(event) => onSetBusMix(ownerId, { output: Number(event.target.value) })}
            >
              {outputOptions(mix.output).map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
            {mix.output > outputPairLimit && (
              <span
                title={`Output ${mix.output} indisponível: a interface tem ${outputPairLimit} par(es) de saída.`}
                style={{ color: '#FFB74D' }}
              >
                ⚠
              </span>
            )}
          </label>
        )}
        {renderInserts({
          ownerId,
          inserts,
          compact: true,
          title: kind === 'master' ? 'EFEITOS DO MASTER' : kind === 'aux' ? 'EFEITOS DO SEND' : 'EFEITOS',
          onToggleBypass: (id, targetSlot, bypass) => void onToggleBusInsertBypass(id, targetSlot, bypass),
          onRemove: (id, targetSlot) => void onRemoveBusInsert(id, targetSlot),
          onOpenEditor: onOpenBusInsertEditor,
          onRequestInsert: (slot) => openInsertPicker(
            `Carregar efeito no ${label}`,
            slot,
            (plugin) => onAddBusInsert(ownerId, slot, plugin)
          ),
        })}
      </section>
    );
  };

  /**
   * Channel strip herdado do concert ou do set (Fase 3.3). Os controles mostram
   * o valor do nível escolhido em "NÍVEL"; os avisos listam o que um nível mais
   * específico está sobrepondo, com o botão de voltar ao herdado.
   */
  const renderInheritedStrip = (level: 'concert' | 'set', strip: ConcertStrip) => {
    const targets = stripTargets(level);
    const target = editTargetFor(strip.id, level);
    const view = viewAt(stripViews, target, strip.id);
    if (!view) return null;
    const full = stripViews.patch.find((item) => item.id === strip.id);
    const loaded = loadedPlugins.find((plugin) => plugin.layerId === strip.id);
    const liveMix = mixState?.layers.find((state) => state.layerId === strip.id);
    const masked = maskedAttributes(full, target, STRIP_ATTRIBUTES);
    const isInstrument = strip.role === 'instrument';
    return (
      <section
        key={strip.id}
        className="flex w-[152px] shrink-0 flex-col rounded-xl p-2"
        style={{ border: '1px solid #3A3A3C', background: 'linear-gradient(to bottom, #202024, #26262B)' }}
        data-testid={`inherited-strip-${strip.id}`}
      >
        <div className="flex items-center gap-1 border-b pb-1.5" style={{ borderColor: '#3A3A3C' }}>
          <span
            className="rounded px-1 py-0.5 text-[9px] font-bold"
            style={{ background: isInstrument ? '#0A84FF' : '#30D158', color: '#FFFFFF' }}
          >
            {isInstrument ? 'INST' : 'FX'}
          </span>
          <span
            className="rounded px-1 py-0.5 text-[8px] font-bold"
            style={{ background: '#3A3A3C', color: '#C6C6CB' }}
            title={`Channel strip do ${level === 'concert' ? 'concert' : 'set'}`}
          >
            {level === 'concert' ? 'CONCERT' : 'SET'}
          </span>
        </div>
        <input
          className="mt-1 min-w-0 rounded px-1 py-0.5 text-[10px] font-semibold text-white outline-none disabled:opacity-60"
          style={{ border: '1px solid transparent', background: 'transparent' }}
          aria-label={`Nome do channel strip ${strip.name}`}
          value={strip.name}
          disabled={!editable}
          onClick={(event) => event.stopPropagation()}
          onChange={(event) => onRenameStrip(level, strip.id, event.target.value)}
        />
        <button
          className="mt-1 w-full rounded px-1 py-1 text-[9px] font-semibold disabled:opacity-40"
          style={editorOpenLayerIds.has(strip.id)
            ? { background: '#0A84FF', color: '#FFFFFF', boxShadow: '0 0 10px rgba(10,132,255,0.35)' }
            : { background: '#3A3A3C', color: '#E5E5EA' }}
          disabled={!loaded}
          aria-pressed={editorOpenLayerIds.has(strip.id)}
          title={editorOpenLayerIds.has(strip.id) ? 'Fechar a janela do plugin (V)' : 'Abrir a janela do plugin (V)'}
          onClick={(event) => { event.stopPropagation(); onOpenEditor?.(strip.id); }}
        >
          {editorOpenLayerIds.has(strip.id) ? 'Fechar editor (V)' : 'Editor (V)'}
        </button>
        <label className="mt-1.5 flex items-center gap-1 text-[8px]" style={{ color: '#9A9AA0' }}>
          NÍVEL
          <select
            aria-label={`Nível de edição de ${strip.name}`}
            className="min-w-0 flex-1 rounded px-1 py-0.5 text-[8px] outline-none disabled:opacity-60"
            style={{ border: '1px solid #3A3A3C', background: '#1F1F21', color: '#E5E5EA' }}
            value={target}
            disabled={!editable || targets.length === 1}
            onClick={(event) => event.stopPropagation()}
            onChange={(event) => setStripEditTargets((prev) => ({ ...prev, [strip.id]: event.target.value as StripEditTarget }))}
            title="Nível em que este strip é editado (o mais específico vence)"
          >
            {targets.map((item) => (
              <option key={item} value={item}>Editar no {STRIP_TARGET_LABELS[item]}</option>
            ))}
          </select>
        </label>
        {masked.length > 0 && (
          <div
            className="hw-inset mt-1 space-y-0.5 px-1 py-1 text-[8px]"
            style={{ color: '#CFE5FF' }}
            data-testid={`inherited-masked-${strip.id}`}
          >
            {masked.map((attr) => {
              const source = full?.sources[attr] ?? 'patch';
              return (
                <div key={attr} className="flex items-center gap-1">
                  <span
                    className="min-w-0 flex-1 truncate"
                    title={`${STRIP_ATTRIBUTE_LABELS[attr]} vem do ${STRIP_TARGET_LABELS[source]}`}
                  >
                    {STRIP_ATTRIBUTE_LABELS[attr]}: {formatStripValue(full, attr)} ({STRIP_TARGET_LABELS[source]})
                  </span>
                  <button
                    className="hw-squarebtn shrink-0 px-1 disabled:opacity-40"
                    aria-label={`Voltar ao herdado: ${STRIP_ATTRIBUTE_LABELS[attr]} de ${strip.name}`}
                    title="Voltar ao valor herdado"
                    disabled={!editable}
                    onClick={(event) => { event.stopPropagation(); onRevertStripAttribute(target, strip.id, attr); }}
                  >
                    ↩
                  </button>
                </div>
              );
            })}
          </div>
        )}
        <div className="mt-1.5 flex items-center gap-1 text-[8px]" style={{ color: '#9A9AA0' }}>
          <span className="shrink-0">KEY</span>
          <NumberField
            aria-label={`Low Key de ${strip.name}`}
            min={0}
            max={127}
            value={view.minNote}
            disabled={!editable}
            onClick={(event) => event.stopPropagation()}
            onCommit={(value) => onSetStripValue(target, strip.id, 'minNote', clampNote(value))}
            className="w-9 rounded px-1 py-0.5 text-[8px] outline-none"
            style={{ border: '1px solid #3A3A3C', background: '#1F1F21', color: '#E5E5EA' }}
          />
          <span className="shrink-0">–</span>
          <NumberField
            aria-label={`High Key de ${strip.name}`}
            min={0}
            max={127}
            value={view.maxNote}
            disabled={!editable}
            onClick={(event) => event.stopPropagation()}
            onCommit={(value) => onSetStripValue(target, strip.id, 'maxNote', clampNote(value))}
            className="w-9 rounded px-1 py-0.5 text-[8px] outline-none"
            style={{ border: '1px solid #3A3A3C', background: '#1F1F21', color: '#E5E5EA' }}
          />
        </div>
        <div className="mt-1 flex items-center gap-1 text-[8px]" style={{ color: '#9A9AA0' }}>
          <span className="shrink-0">VEL</span>
          <NumberField
            aria-label={`Velocity mínima de ${strip.name}`}
            min={1}
            max={127}
            value={view.velocityMin}
            disabled={!editable}
            onClick={(event) => event.stopPropagation()}
            onCommit={(value) => onSetStripValue(target, strip.id, 'velocityMin', clampVelocity(value))}
            className="w-9 rounded px-1 py-0.5 text-[8px] outline-none"
            style={{ border: '1px solid #3A3A3C', background: '#1F1F21', color: '#E5E5EA' }}
          />
          <span className="shrink-0">–</span>
          <NumberField
            aria-label={`Velocity máxima de ${strip.name}`}
            min={1}
            max={127}
            value={view.velocityMax}
            disabled={!editable}
            onClick={(event) => event.stopPropagation()}
            onCommit={(value) => onSetStripValue(target, strip.id, 'velocityMax', clampVelocity(value))}
            className="w-9 rounded px-1 py-0.5 text-[8px] outline-none"
            style={{ border: '1px solid #3A3A3C', background: '#1F1F21', color: '#E5E5EA' }}
          />
          <svg
            viewBox="0 0 64 18"
            className="h-4 min-w-0 flex-1"
            role="img"
            aria-label={`Faixa de velocity ${view.velocityMin} a ${view.velocityMax}`}
          >
            <rect x="0" y="0" width="64" height="18" fill="#1F1F21" stroke="#3A3A3C" strokeWidth="1" />
            <rect
              x={(view.velocityMin / 127) * 64}
              y="0"
              width={Math.max(1, ((view.velocityMax - view.velocityMin) / 127) * 64)}
              height="18"
              fill="#0A84FF"
              opacity="0.22"
            />
            <line
              x1={(view.velocityMin / 127) * 64}
              y1={18 - (view.velocityMin / 127) * 18}
              x2={(view.velocityMax / 127) * 64}
              y2={18 - (view.velocityMax / 127) * 18}
              stroke="#0A84FF"
              strokeWidth="1.5"
            />
          </svg>
        </div>
        {renderFader({
          label: strip.name,
          peakDb: liveMix?.peakDb ?? -100,
          volumeDb: view.volumeDb,
          pan: view.pan,
          muted: view.muted,
          solo: view.solo,
          disabled: !editable || !loaded,
          onMix: (update) => {
            if (update.volumeDb !== undefined) onSetStripValue(target, strip.id, 'volumeDb', update.volumeDb);
            if (update.pan !== undefined) onSetStripValue(target, strip.id, 'pan', update.pan);
            if (update.muted !== undefined) onSetStripValue(target, strip.id, 'muted', update.muted);
            if (update.solo !== undefined) onSetStripValue(target, strip.id, 'solo', update.solo);
          },
        })}
        {renderInserts({
          ownerId: strip.id,
          inserts: view.inserts,
          compact: true,
          title: 'EFEITOS',
          onToggleBypass: (ownerId, slot, bypass) => void onSetStripInserts(
            target,
            ownerId,
            view.inserts.map((item) => (item.slot === slot ? { ...item, bypass } : item))
          ),
          onRemove: (ownerId, slot) => void onSetStripInserts(target, ownerId, view.inserts.filter((item) => item.slot !== slot)),
          onOpenEditor: onOpenInsertEditor,
          onRequestInsert: (slot) => openInsertPicker(
            `Carregar efeito em ${strip.name}`,
            slot,
            (plugin) => onSetStripInserts(target, strip.id, [
              ...view.inserts.filter((item) => item.slot !== slot),
              { slot, pluginId: plugin.id, name: plugin.name, path: plugin.path, bypass: false },
            ])
          ),
        })}
        <div className="mt-1 flex gap-1 border-t pt-1.5" style={{ borderColor: '#3A3A3C' }}>
          <button
            className="hw-squarebtn flex-1 px-1 py-1 text-[9px] disabled:opacity-40"
            disabled={!editable || busy}
            onClick={(event) => { event.stopPropagation(); void onRemoveStrip(level, strip.id); }}
            title="Remover este channel strip do concert/set"
          >
            Remover
          </button>
        </div>
      </section>
    );
  };

  /** Grupo de channel strips de um nível, com o botão de adicionar (Fase 3.3). */
  const renderInheritedGroup = (level: 'concert' | 'set', strips: ConcertStrip[]) => (
    <div
      key={level}
      className="flex shrink-0 items-stretch gap-1.5 self-stretch rounded-xl p-1.5"
      style={{ border: '1px dashed #3A3A3C', background: 'rgba(22,22,24,0.6)' }}
      data-testid={`inherited-group-${level}`}
    >
      <div className="flex w-[24px] shrink-0 flex-col items-center justify-between">
        <span
          className="hw-label text-center"
          style={{ fontSize: 8, writingMode: 'vertical-rl' }}
          title={level === 'concert' ? 'Channel strips do concert: valem em todos os patches' : 'Channel strips deste set'}
        >
          {level === 'concert' ? 'CONCERT' : 'SET'}
        </span>
        <button
          className="hw-squarebtn px-1 py-0.5 text-[10px] disabled:opacity-40"
          aria-label={`Adicionar channel strip ao ${level === 'concert' ? 'concert' : 'set'}`}
          title={`Adicionar channel strip ao ${level === 'concert' ? 'concert' : 'set'}`}
          disabled={!editable || busy}
          onClick={(event) => { event.stopPropagation(); openPicker({ kind: 'strip', level }); }}
        >
          ＋
        </button>
      </div>
      {strips.map((strip) => renderInheritedStrip(level, strip))}
    </div>
  );

  const splitBase = splitDraft
    ? layers.find((layer) => layer.layerId === splitDraft.baseLayerId) ?? null
    : null;
  const splitMin = splitBase?.assignment.minNote ?? 0;
  const splitMax = splitBase?.assignment.maxNote ?? 127;
  const splitCut = splitDraft
    ? Math.max(splitMin + 1, Math.min(splitMax, clampNote(splitDraft.splitNote)))
    : 60;

  /** Presets do plugin carregado neste timbre (programas, snapshots e .vstpreset). */
  const presetsForPlugin = (plugin: VstPluginInfo | undefined): VstPreset[] => {
    if (!plugin) return [];
    return vstPresets.filter(
      (item) =>
        item.pluginId === plugin.id ||
        (!!item.pluginPath && item.pluginPath === plugin.path) ||
        (!!item.pluginName && item.pluginName === plugin.name)
    );
  };

  const presetGroupsFor = (plugin: VstPluginInfo | undefined) => {
    const byName = (a: VstPreset, b: VstPreset) => a.name.localeCompare(b.name, 'pt-BR');
    const items = presetsForPlugin(plugin);
    return [
      { label: 'Do plugin', items: items.filter((item) => item.source === 'program').sort(byName) },
      { label: 'Meus presets', items: items.filter((item) => item.source === 'snapshot'
        || (item.source === 'sy1' && item.collection === 'Meus presets')).sort(byName) },
      { label: 'Patches .sy1', items: items.filter((item) => item.source === 'sy1').sort(byName) },
      { label: 'Presets .fxp', items: items.filter((item) => item.source === 'fxp').sort(byName) },
      { label: 'Presets VST3', items: items.filter((item) => item.source === 'vstpreset').sort(byName) },
    ].filter((group) => group.items.length > 0);
  };

  const applyTimbrePreset = async (layerId: string, presetId: string) => {
    setSelectedLayerId(layerId);
    setPresetChoices((previous) => ({ ...previous, [layerId]: presetId }));
    if (!presetId) return;
    setPresetBusy(layerId);
    try {
      const applied = await window.electronAPI.vstPresetApply(presetId, layerId);
      if (!applied) throw new Error('O preset não pôde ser aplicado.');
      setPresetNotice('Preset aplicado.');
    } catch (error) {
      setPresetChoices((previous) => ({ ...previous, [layerId]: '' }));
      setPresetNotice(error instanceof Error ? error.message : 'Falha ao aplicar o preset.');
    } finally {
      setPresetBusy(null);
    }
  };

  const openSavePresetDialog = (layerId: string, layerName: string) => {
    const patchName = preset?.name?.trim() || 'Patch';
    setPresetDialog({ layerId, layerName, name: `${patchName} · ${layerName}` });
  };

  const confirmSavePreset = async () => {
    if (!presetDialog) return;
    const name = presetDialog.name.trim();
    if (!name) return;
    setSavingPreset(true);
    try {
      const saved = await window.electronAPI.vstPresetSaveSnapshot({
        layerId: presetDialog.layerId,
        name,
      });
      if (!saved) throw new Error('Não foi possível capturar o som atual.');
      setPresetChoices((previous) => ({ ...previous, [presetDialog.layerId]: saved.id }));
      setPresetNotice(`Preset "${saved.name}" salvo.`);
      setPresetDialog(null);
    } catch (error) {
      setPresetNotice(error instanceof Error ? error.message : 'Falha ao salvar o preset.');
    } finally {
      setSavingPreset(false);
    }
  };

  const openFxpDialog = (layerId: string, layerName: string, plugin: VstPluginInfo | undefined) => {
    const patchName = preset?.name?.trim() || 'Patch';
    const fsvr = /fsvr/i.test(plugin?.name ?? '');
    setFxpDialog({
      layerId,
      layerName,
      pluginName: plugin?.name ?? '',
      fsvr,
      programCount: fsvr ? 384 : plugin?.programCount ?? 1,
      mode: 'current',
      bank: 'all',
      name: `${patchName} · ${layerName}`,
    });
  };

  const confirmGenerateFxp = async () => {
    if (!fxpDialog) return;
    setFxpBusy(true);
    setFxpProgress(null);
    try {
      const result = await window.electronAPI.vstPresetsGenerateFxp({
        layerId: fxpDialog.layerId,
        mode: fxpDialog.mode,
        ...(fxpDialog.fsvr && fxpDialog.mode === 'all' ? { bank: fxpDialog.bank } : {}),
        ...(fxpDialog.mode === 'current' ? { name: fxpDialog.name.trim() } : {}),
      });
      if (result.canceled) {
        setPresetNotice('Geração de .fxp cancelada.');
      } else if (result.warning) {
        setPresetNotice(result.warning);
      } else {
        setPresetNotice(
          result.count === 1
            ? `1 .fxp gerado em ${result.folder}`
            : `${result.count} .fxp gerados em ${result.folder}`
        );
      }
      setFxpDialog(null);
    } catch (error) {
      setPresetNotice(error instanceof Error ? error.message : 'Falha ao gerar o .fxp.');
    } finally {
      setFxpBusy(false);
      setFxpProgress(null);
    }
  };

  const cancelFxpGeneration = () => {
    void window.electronAPI.vstPresetsGenerateFxpCancel();
  };

  const exportTimbrePreset = async (layerId: string, name: string) => {
    setPresetMenu(null);
    setPresetBusy(layerId);
    try {
      const result = await window.electronAPI.vstPresetExport({ layerId, name });
      if (!result.canceled && result.path) {
        setPresetNotice(`Preset exportado: ${result.path}`);
      }
    } catch (error) {
      setPresetNotice(error instanceof Error ? error.message : 'Falha ao exportar o preset.');
    } finally {
      setPresetBusy(null);
    }
  };

  const importTimbrePreset = async (layerId: string) => {
    setPresetMenu(null);
    setPresetBusy(layerId);
    try {
      const result = await window.electronAPI.vstPresetImport({ layerId });
      if (result.canceled || !result.preset) return;
      setPresetChoices((previous) => ({ ...previous, [layerId]: result.preset!.id }));
      const applied = await window.electronAPI.vstPresetApply(result.preset.id, layerId);
      if (!applied) throw new Error('Preset importado, mas não pôde ser aplicado.');
      setPresetNotice(`Preset "${result.preset.name}" importado e aplicado.`);
    } catch (error) {
      setPresetNotice(error instanceof Error ? error.message : 'Falha ao importar o preset.');
    } finally {
      setPresetBusy(null);
    }
  };

  return (
    <aside className="relative flex shrink-0 flex-col border-l" style={{ borderColor: '#303032', background: '#242426', width }}
      onDragOver={(event) => {
        if (event.dataTransfer.types.includes('Files')) {
          event.preventDefault();
          event.dataTransfer.dropEffect = 'copy';
        }
      }}
      onDrop={(event) => {
        const files = Array.from(event.dataTransfer.files ?? []) as Array<File & { path?: string }>;
        const sample = files.find((file) => /\.(sf2|sfz)$/i.test(file.name));
        if (!sample?.path) return;
        event.preventDefault();
        event.stopPropagation();
        void onDropSampleFile(sample.path);
      }}
    >
      <div
        className="absolute bottom-0 left-[-4px] top-0 w-[7px] cursor-ew-resize"
        title="Arrastar para redimensionar"
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          resizing.current = { startX: event.clientX, originW: widthRef.current };
        }}
        onPointerMove={(event) => {
          const origin = resizing.current;
          if (origin) setWidth(Math.max(280, Math.min(640, origin.originW - (event.clientX - origin.startX))));
        }}
        onPointerUp={() => {
          resizing.current = null;
          try { localStorage.setItem('preseter.channelStripsWidth.v1', String(widthRef.current)); } catch { /* ignora */ }
        }}
        onPointerCancel={() => { resizing.current = null; }}
      />
      <div className="relative flex flex-wrap items-center gap-1.5 px-3 py-2.5" style={{ borderBottom: '1px solid #3A3A3C' }}>
        <span className="hw-label mr-auto">Layers {preset ? `— ${preset.name}` : ''}</span>
        {view === 'layers' && (
          <span className="text-[9px]" style={{ color: '#8E8E93' }}>
            {layers.length} {layers.length === 1 ? 'instrumento' : 'instrumentos'}
          </span>
        )}
        {view === 'layers' && layers.length > 3 && (
          <span
            className="text-[9px] font-semibold"
            style={{ color: '#FFB74D' }}
            title="Cada timbre usa processamento; acima de três o patch pode pesar ao vivo."
          >
            ⚠ acima de 3 pode pesar
          </span>
        )}
        <div className="relative">
          {view === 'layers' && (
          <button
            type="button"
            className="rounded-lg px-2 py-1 text-[10px] font-semibold disabled:opacity-40"
            style={{ background: canAdd ? '#0A84FF' : '#3A3A3C', color: '#FFFFFF' }}
            disabled={!canAdd || busy}
            onClick={() => setAddMenuOpen((open) => !open)}
            title={canAdd ? 'Adicionar layer ou criar split' : 'Edite ou crie um patch para adicionar layers'}
          >
            {busy ? 'Carregando…' : '＋ Adicionar layer ▾'}
          </button>
          )}
          {addMenuOpen && (
            <>
              <div className="fixed inset-0 z-40" onClick={() => setAddMenuOpen(false)} />
              <div
                className="absolute right-0 top-full z-50 mt-1 w-44 overflow-hidden rounded-lg border shadow-2xl"
                style={{ background: '#2C2C2E', borderColor: '#36363D' }}
              >
                <button
                  type="button"
                  className="block w-full px-3 py-2 text-left text-[11px] text-slate-100 hover:bg-white/10"
                  onClick={() => {
                    setAddMenuOpen(false);
                    openPicker({ kind: 'layer' });
                  }}
                >
                  Novo layer
                </button>
                <button
                  type="button"
                  className="block w-full px-3 py-2 text-left text-[11px] text-slate-100 hover:bg-white/10"
                  onClick={() => {
                    setAddMenuOpen(false);
                    void withLoadingMessage(() => onAddSampler());
                  }}
                  title="Abrir um arquivo SF2 ou SFZ no sampler nativo"
                >
                  🎹 Sampler (SF2/SFZ)…
                </button>
                <button
                  type="button"
                  className="block w-full px-3 py-2 text-left text-[11px] text-slate-100 hover:bg-white/10"
                  onClick={() => {
                    setAddMenuOpen(false);
                    onAddExternalMidi();
                  }}
                >
                  MIDI externo…
                </button>
                <button
                  type="button"
                  className="block w-full px-3 py-2 text-left text-[11px] text-slate-100 hover:bg-white/10 disabled:opacity-40"
                  disabled={
                    !selectedLayer ||
                    (selectedLayer.assignment.maxNote ?? 127) - (selectedLayer.assignment.minNote ?? 0) < 1
                  }
                  onClick={startSplit}
                  title="Divide o range do layer selecionado e cria outro layer"
                >
                  Split…
                </button>
              </div>
            </>
          )}
        </div>
        <div className="flex items-center gap-1 px-3 py-1.5" style={{ borderBottom: '1px solid #3A3A3C' }}>
          <button
            type="button"
            aria-pressed={view === 'layers'}
            onClick={() => setView('layers')}
            className="rounded px-2 py-1 text-[10px] font-semibold"
            style={view === 'layers'
              ? { background: '#0A84FF', color: '#FFFFFF' }
              : { background: '#2C2C2E', color: '#C6C6CB', border: '1px solid #3A3A3C' }}
          >
            Layers
          </button>
          <button
            type="button"
            aria-pressed={view === 'aux'}
            onClick={() => setView('aux')}
            className="rounded px-2 py-1 text-[10px] font-semibold"
            style={view === 'aux'
              ? { background: '#FF9F0A', color: '#1A1A1A' }
              : { background: '#2C2C2E', color: '#C6C6CB', border: '1px solid #3A3A3C' }}
          >
            Aux 1–4
          </button>
          {view === 'aux' && (
            <span className="ml-auto text-[9px]" style={{ color: '#8E8E93' }}>
              Efeitos de send do concert
            </span>
          )}
        </div>
        {picker && (() => {
          const isLayerPicker = picker.kind === 'layer' || picker.kind === 'replace' || picker.kind === 'split';
          const list = isLayerPicker ? instruments : scannedPlugins;
          const title = picker.kind === 'replace'
            ? `Trocar VST de ${picker.assignment.name}`
            : picker.kind === 'split'
              ? 'Escolher instrumento para o split'
              : isLayerPicker
                ? 'Adicionar layer — escolha o instrumento'
                : `Channel strip do ${picker.level === 'concert' ? 'concert' : 'set'}`;
          const term = pickerQuery.trim().toLowerCase();
          const filtered = term.length === 0
            ? list
            : list.filter((plugin) => plugin.name.toLowerCase().includes(term)
                || (plugin.manufacturer ?? '').toLowerCase().includes(term));
          const byName = (a: VstPluginInfo, b: VstPluginInfo) =>
            a.name.localeCompare(b.name, 'pt-BR', { sensitivity: 'base' });
          const preseterPlugins = filtered.filter(isPreseterPlugin).sort(byName);
          const externalPlugins = filtered.filter((plugin) => !isPreseterPlugin(plugin)).sort(byName);
          const renderPlugin = (plugin: VstPluginInfo) => (
            <button
              key={plugin.id}
              disabled={busy || plugin.arch === 'x86'}
              className="block w-full rounded px-2 py-1.5 text-left text-xs text-slate-100 hover:bg-white/10 disabled:opacity-50"
              onClick={() => void withLoadingMessage(async () => {
                const target = picker;
                const added = target.kind === 'replace'
                  ? await onReplace(target.assignment, target.layerId, plugin)
                  : target.kind === 'layer'
                    ? await onAdd(plugin)
                    : target.kind === 'split'
                      ? await onAddSplit(plugin, {
                          baseLayerId: target.baseLayerId,
                          splitNote: target.splitNote,
                          keep: target.keep,
                        })
                      : await onAddStrip(target.level, plugin);
                if (added) {
                  setPicker(null);
                  if (target.kind === 'split') setSplitDraft(null);
                }
                return added;
              })}
              title={plugin.arch === 'x86' ? 'Plugin 32-bit: precisa de uma bridge 32-bit' : `${effectDisplayName(plugin.path, plugin.name)} — ${plugin.path}`}
            >
              <span className="block truncate">
                {plugin.isInstrument ? '♪ ' : 'FX '}{effectDisplayName(plugin.path, plugin.name)}
              </span>
              <span className="text-[9px]" style={{ color: plugin.arch === 'x86' ? '#FF9F0A' : '#8E8E93' }}>
                {plugin.format ?? 'VST'}{plugin.arch === 'x86' ? ' · 32-bit' : ''}
              </span>
            </button>
          );
          return (
            <div className="absolute left-2 right-2 top-full z-50 mt-1 max-h-[60vh] overflow-y-auto rounded-xl border p-2 shadow-2xl" style={{ background: '#2C2C2E', borderColor: '#36363D' }}>
              <div className="mb-1 flex items-center justify-between px-1">
                <span className="hw-label">{title}</span>
                <button className="px-1 text-xs text-slate-400" onClick={() => setPicker(null)}>✕</button>
              </div>
              <input
                autoFocus
                type="text"
                value={pickerQuery}
                onChange={(event) => setPickerQuery(event.target.value)}
                placeholder="Buscar por nome ou fabricante"
                aria-label="Buscar plugin"
                className="hw-inset mb-1 w-full px-2 py-1.5 text-xs text-slate-100"
              />
              {filtered.length === 0 ? (
                <div className="p-2 text-[11px]" style={{ color: '#9A9AA0' }}>
                  {term.length > 0
                    ? `Nenhum plugin corresponde a "${pickerQuery.trim()}".`
                    : scanning ? 'Escaneando VST3…' : isLayerPicker ? 'Nenhum instrumento encontrado.' : 'Nenhum plugin encontrado.'}
                  {!scanning && term.length === 0 && <button className="ml-1 underline" onClick={() => { setScanning(true); void onRequestScan().finally(() => setScanning(false)); }}>Escanear</button>}
                </div>
              ) : (
                <>
                  {preseterPlugins.length > 0 && (
                    <div className="mt-1 px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wide" style={{ color: '#6E6E73' }}>
                      Preseter ({preseterPlugins.length})
                    </div>
                  )}
                  {preseterPlugins.map(renderPlugin)}
                  {externalPlugins.length > 0 && (
                    <div className="mt-1 px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wide" style={{ color: '#6E6E73' }}>
                      {isLayerPicker ? 'Plugins VST3' : 'Plugins'} ({externalPlugins.length})
                    </div>
                  )}
                  {externalPlugins.map(renderPlugin)}
                </>
              )}
            </div>
          );
        })()}
      </div>
      {splitDraft && splitBase && (
        <div className="shrink-0 border-b px-3 py-2" style={{ borderColor: '#3A3A3C', background: '#1F1F21' }}>
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-white">Split de {splitBase.assignment.name}</span>
            <button
              type="button"
              className="text-[11px]"
              style={{ color: '#8E8E93' }}
              onClick={() => setSplitDraft(null)}
              title="Cancelar split"
            >
              ✕
            </button>
          </div>
          <div className="mt-2 flex flex-wrap items-end gap-2 text-[10px]" style={{ color: '#9A9AA0' }}>
            <label>
              Nota de corte
              <NumberField
                min={splitMin + 1}
                max={splitMax}
                value={splitCut}
                onCommit={(value) => {
                  if (!Number.isFinite(value)) return;
                  setSplitDraft((previous) => previous
                    ? { ...previous, splitNote: Math.max(splitMin + 1, Math.min(splitMax, Math.round(value))) }
                    : previous);
                }}
                className="hw-inset mt-1 w-20 px-2 py-1 text-[11px] text-slate-100"
              />
            </label>
            <button
              type="button"
              className="hw-squarebtn px-2 py-1 text-[10px]"
              onClick={() => setSplitDraft((previous) => previous ? { ...previous, learning: !previous.learning } : previous)}
              title="Toque uma nota no teclado MIDI para definir a nota de corte"
            >
              {splitDraft.learning ? 'Aprender…' : 'Aprender'}
            </button>
            <label>
              Layer base fica com
              <select
                value={splitDraft.keep}
                onChange={(event) => setSplitDraft((previous) => previous
                  ? { ...previous, keep: event.target.value as 'low' | 'high' }
                  : previous)}
                className="hw-inset mt-1 px-2 py-1 text-[11px] text-slate-100"
              >
                <option value="low">Grave</option>
                <option value="high">Agudo</option>
              </select>
            </label>
            <button
              type="button"
              className="rounded-lg px-2 py-1 text-[10px] font-semibold text-white"
              style={{ background: '#0A84FF' }}
              onClick={() => openPicker({
                kind: 'split',
                baseLayerId: splitDraft.baseLayerId,
                splitNote: splitCut,
                keep: splitDraft.keep,
              })}
            >
              Escolher instrumento
            </button>
            <button
              type="button"
              className="rounded-lg border px-2 py-1 text-[10px]"
              style={{ borderColor: '#3A3A3C', color: '#E5E5EA' }}
              onClick={() => setSplitDraft(null)}
            >
              Cancelar
            </button>
          </div>
          <p className="mt-1 text-[10px]" style={{ color: '#8E8E93' }}>
            {splitDraft.keep === 'low'
              ? `Base (grave): ${noteName(splitMin)}–${noteName(splitCut - 1)} · Novo (agudo): ${noteName(splitCut)}–${noteName(splitMax)}`
              : `Base (agudo): ${noteName(splitCut)}–${noteName(splitMax)} · Novo (grave): ${noteName(splitMin)}–${noteName(splitCut - 1)}`}
          </p>
        </div>
      )}
      <div className="min-h-0 flex-1 overflow-auto p-2">
        {loadingMessage && (
          <div className="mb-2 flex items-center gap-2 rounded-lg border px-3 py-2 text-[11px]" style={{ borderColor: '#2F5E99', background: '#14243A', color: '#CFE5FF' }}>
            <span className="h-2 w-2 animate-pulse rounded-full" style={{ background: '#0A84FF' }} />
            {loadingMessage}
          </div>
        )}
        <div className="flex min-h-full items-stretch gap-2">
          {view === 'aux' ? (
            <>
              {renderBusStrip('patch', 'Master do Patch', 'master', masterSettings)}
              {Array.from({ length: MAX_AUX_BUSES }, (_, index) => {
                const bus = auxBuses[index] ?? {
                  volumeDb: 0,
                  pan: 0,
                  muted: false,
                  output: 1,
                  inserts: [],
                  enabled: false,
                };
                return renderBusStrip(
                  `aux${index + 1}`,
                  `Aux ${index + 1}`,
                  'aux',
                  bus,
                  highlightedAux === index + 1
                );
              })}
            </>
          ) : (
            <>
          {renderBusStrip('patch', 'Master do Patch', 'master', masterSettings)}
          {showInheritedLevels && renderInheritedGroup('concert', concertStrips)}
          {showInheritedLevels && setName !== null && renderInheritedGroup('set', setStrips)}
          {layers.map(({ assignment, layerId, index }) => {
            if (assignment.externalMidi) {
              return (
                <ExternalMidiStrip
                  key={layerId}
                  assignment={assignment}
                  editable={editable}
                  enabled={externalMidiEnabled}
                  selected={selectedLayer?.layerId === layerId}
                  onSelect={() => setSelectedLayerId(layerId)}
                  onRemove={() => void onRemove(assignment, layerId)}
                  onEdit={() => onEditExternalMidi(layerId)}
                  onChange={(config) => onUpdateExternalMidi(layerId, config)}
                  onSend={onSendExternalMidi}
                />
              );
            }
            const loaded = loadedPlugins.find((plugin) => plugin.layerId === layerId);
            const liveMix = mixState?.layers.find((state) => state.layerId === layerId);
            const mix = liveMix ?? {
              volumeDb: assignment.mix?.volumeDb ?? 0,
              pan: assignment.mix?.pan ?? 0,
              muted: assignment.mix?.muted ?? false,
              solo: assignment.mix?.solo ?? false,
              peakDb: -100,
              output: assignment.output ?? 1,
              sends: assignment.sends ?? Array.from({ length: MAX_AUX_BUSES }, () => SEND_OFF_DB),
              patchSendDb: assignment.patchSendDb ?? 0,
            };
            const meterPercent = Math.max(0, Math.min(100, ((mix.peakDb + 60) / 60) * 100));
            const isSelected = selectedLayer?.layerId === layerId;
            const arp = assignment.arp ?? DEFAULT_ARP;
            const arpModeLabel = arp.mode === 'up' ? '↑' : arp.mode === 'down' ? '↓' : arp.mode === 'updown' ? '↕' : arp.mode === 'random' ? '⚄' : '♪';
            return (
              <section
                key={layerId}
                className="flex w-[172px] shrink-0 flex-col rounded-xl p-2"
                style={{
                  border: `1px solid ${isSelected ? '#0A84FF' : '#3A3A3C'}`,
                  background: 'linear-gradient(to bottom, #232326, #2C2C2E)',
                }}
                onClick={() => setSelectedLayerId(layerId)}
                onMouseDownCapture={() => setSelectedLayerId(layerId)}
                onFocusCapture={() => setSelectedLayerId(layerId)}
              >
                <button
                  type="button"
                  className="flex w-full items-center gap-1.5 border-b pb-1.5 text-left"
                  style={{ borderColor: '#3A3A3C', cursor: editable ? 'pointer' : 'default' }}
                  title={editable ? 'Trocar VST deste timbre' : assignment.name}
                  onClick={(event) => {
                    event.stopPropagation();
                    setSelectedLayerId(layerId);
                    if (editable) openPicker({ kind: 'replace', assignment, layerId });
                  }}
                >
                  <span className="rounded px-1 py-0.5 text-[9px] font-bold" style={{ background: '#0A84FF', color: '#FFFFFF' }}>INST</span>
                  <span className="min-w-0 flex-1 truncate text-[10px] font-semibold text-white">{assignment.name}</span>
                  {editable && <span style={{ color: '#9A9AA0' }}>▾</span>}
                </button>
                <select
                  className="mt-1 w-full rounded px-1 py-1 text-[9px] outline-none disabled:opacity-40"
                  style={{ border: '1px solid #3A3A3C', background: '#1F1F21', color: '#E5E5EA' }}
                  aria-label={`Preset de ${assignment.name}`}
                  value={presetChoices[layerId] ?? ''}
                  disabled={!editable || !loaded || presetBusy === layerId}
                  onClick={(event) => event.stopPropagation()}
                  onChange={(event) => {
                    event.stopPropagation();
                    void applyTimbrePreset(layerId, event.target.value);
                  }}
                  title={
                    loaded
                      ? 'Preset do plugin, snapshots do Preseter e arquivos .vstpreset'
                      : 'Carregue um instrumento para escolher presets'
                  }
                >
                  <option value="">{presetBusy === layerId ? 'Aplicando…' : '— Preset —'}</option>
                  {presetGroupsFor(loaded).map((group) => (
                    <optgroup key={group.label} label={group.label}>
                      {group.items.map((item) => (
                        <option key={item.id} value={item.id}>{item.name}</option>
                      ))}
                    </optgroup>
                  ))}
                </select>
                <div className="relative mt-1 flex gap-1">
                  <button
                    className="hw-squarebtn flex-1 px-1 py-1 text-[9px] font-semibold disabled:opacity-40"
                    style={{ background: '#3A3A3C', color: '#E5E5EA' }}
                    disabled={!editable || !loaded || presetBusy === layerId}
                    onClick={(event) => {
                      event.stopPropagation();
                      openSavePresetDialog(layerId, assignment.name);
                    }}
                    title="Salvar o som atual como preset do Preseter"
                  >
                    💾 Salvar
                  </button>
                  <button
                    className="hw-squarebtn px-1.5 py-1 text-[11px] disabled:opacity-40"
                    aria-label={`Mais ações de preset de ${assignment.name}`}
                    aria-expanded={presetMenu === layerId}
                    disabled={!editable || !loaded || presetBusy === layerId}
                    onMouseDown={(event) => event.stopPropagation()}
                    onClick={(event) => {
                      event.stopPropagation();
                      setPresetMenu((current) => (current === layerId ? null : layerId));
                    }}
                    title="Exportar ou importar preset .vstpreset"
                  >
                    ⋯
                  </button>
                  {presetMenu === layerId && (
                    <div
                      className="absolute right-0 top-full z-30 mt-1 w-[152px] rounded-lg p-1 shadow-xl"
                      style={{ background: '#1F1F21', border: '1px solid #3A3A3C' }}
                      onMouseDown={(event) => event.stopPropagation()}
                    >
                      <button
                        className="block w-full rounded px-2 py-1.5 text-left text-[10px] text-slate-100 hover:bg-white/10"
                        onClick={(event) => {
                          event.stopPropagation();
                          void exportTimbrePreset(layerId, presetChoices[layerId]
                            ? vstPresets.find((item) => item.id === presetChoices[layerId])?.name ?? assignment.name
                            : assignment.name);
                        }}
                      >
                        Exportar .vstpreset
                      </button>
                      <button
                        className="block w-full rounded px-2 py-1.5 text-left text-[10px] text-slate-100 hover:bg-white/10"
                        onClick={(event) => {
                          event.stopPropagation();
                          void importTimbrePreset(layerId);
                        }}
                      >
                        Importar .vstpreset
                      </button>
                      <div className="my-1 border-t" style={{ borderColor: '#3A3A3C' }} />
                      <button
                        className="block w-full rounded px-2 py-1.5 text-left text-[10px] text-slate-100 hover:bg-white/10 disabled:opacity-40"
                        disabled={loaded?.format !== 'VST'}
                        title={
                          loaded?.format === 'VST'
                            ? 'Gerar um ou mais arquivos .fxp a partir deste plugin'
                            : 'Gerar .fxp só funciona em plugins VST2'
                        }
                        onClick={(event) => {
                          event.stopPropagation();
                          openFxpDialog(layerId, assignment.name, loaded);
                        }}
                      >
                        Gerar .fxp…
                      </button>
                    </div>
                  )}
                </div>
                <button
                  className="mt-1 w-full rounded px-1 py-1 text-[9px] font-semibold disabled:opacity-40"
                  style={editorOpenLayerIds.has(layerId)
                    ? { background: '#0A84FF', color: '#FFFFFF', boxShadow: '0 0 10px rgba(10,132,255,0.35)' }
                    : { background: '#3A3A3C', color: '#E5E5EA' }}
                  disabled={!loaded}
                  aria-pressed={editorOpenLayerIds.has(layerId)}
                  title={editorOpenLayerIds.has(layerId) ? 'Fechar a janela do plugin (V)' : 'Abrir a janela do plugin (V)'}
                  onClick={(event) => {
                    event.stopPropagation();
                    setSelectedLayerId(layerId);
                    onOpenEditor?.(layerId);
                  }}
                >
                  {editorOpenLayerIds.has(layerId) ? 'Fechar editor (V)' : 'Editor (V)'}
                </button>
                {renderFader({
                  label: assignment.name,
                  peakDb: mix.peakDb,
                  volumeDb: mix.volumeDb,
                  pan: mix.pan,
                  muted: mix.muted,
                  solo: mix.solo,
                  disabled: !loaded,
                  onMix: (update) => onSetLayerMix(layerId, update),
                })}
                <label className="mt-1.5 block text-[8px]" style={{ color: '#9A9AA0' }}>
                  PATCH{' '}
                  <span className="float-right" style={{ color: '#C6C6CB' }}>
                    <InlineNumber
                      value={mix.patchSendDb ?? 0}
                      min={SEND_OFF_DB}
                      max={6}
                      format={formatLevel}
                      parse={parseLevel}
                      onCommit={(level) => onSetLayerPatchSend(layerId, level)}
                      onReset={() => onSetLayerPatchSend(layerId, 0)}
                      disabled={!editable || !loaded}
                      ariaLabel={`Send de ${assignment.name} para o Master do Patch (valor)`}
                      className="w-12 text-[8px]"
                    />
                  </span>
                  <input
                    aria-label={`Send de ${assignment.name} para o Master do Patch`}
                    type="range"
                    min={SEND_OFF_DB}
                    max={6}
                    step={0.5}
                    value={mix.patchSendDb ?? 0}
                    disabled={!editable || !loaded}
                    onClick={(event) => event.stopPropagation()}
                    onDoubleClick={resetOnDoubleClick(() => onSetLayerPatchSend(layerId, 0))}
                    onChange={(event) => onSetLayerPatchSend(layerId, Number(event.target.value))}
                    title="Send do layer para o Master do Patch (duplo clique volta a 0 dB)"
                    className="w-full"
                    style={{ accentColor: '#FF9F0A' }}
                  />
                </label>
                <button
                  type="button"
                  className="hw-squarebtn mt-1.5 w-full px-1 py-1 text-[9px] font-semibold disabled:opacity-40"
                  disabled={!editable}
                  onClick={(event) => {
                    event.stopPropagation();
                    setArpLayer({ layerId, name: assignment.name, settings: arp });
                  }}
                  title="Abrir o arpejador MIDI deste layer"
                  style={arp.enabled ? { color: '#FF9F0A', borderColor: '#FF9F0A' } : undefined}
                >
                  ARP {arp.enabled ? `· ${arp.rate} · ${arpModeLabel}` : 'off'}
                </button>
                {renderInserts({
                  ownerId: layerId,
                  inserts: assignment.inserts ?? [],
                  compact: true,
                  title: 'EFEITOS',
                  onToggleBypass: (id, targetSlot, bypass) => void onToggleInsertBypass(id, targetSlot, bypass),
                  onRemove: (id, targetSlot) => void onRemoveInsert(id, targetSlot),
                  onOpenEditor: onOpenInsertEditor,
                  onRequestInsert: (slot) => openInsertPicker(
                    `Carregar efeito em ${assignment.name}`,
                    slot,
                    (plugin) => onAddInsert(layerId, slot, plugin)
                  ),
                })}
                <div className="min-h-0 flex-1 space-y-2 overflow-auto py-1">
                  {loaded?.parameters.slice(0, 4).map((parameter) => (
                    <label key={parameter.id} className="block text-[9px]" style={{ color: '#9A9AA0' }}>
                      <span className="flex justify-between">
                        <span className="truncate">{parameter.name}</span>
                        <InlineNumber
                          value={parameter.value}
                          min={parameter.minValue}
                          max={parameter.maxValue}
                          format={(value) => value.toFixed(2)}
                          onCommit={(value) => onSetParameter(layerId, parameter.id, value)}
                          onReset={() => onSetParameter(layerId, parameter.id, resetParameterValue(parameter))}
                          ariaLabel={`${parameter.name} de ${assignment.name} (valor)`}
                          className="w-12 text-[9px]"
                          style={{ color: '#C6C6CB' }}
                        />
                      </span>
                      <input
                        type="range"
                        aria-label={`${parameter.name} de ${assignment.name} (slider)`}
                        min={parameter.minValue}
                        max={parameter.maxValue}
                        step={(parameter.maxValue - parameter.minValue) / 100}
                        value={parameter.value}
                        onClick={(event) => event.stopPropagation()}
                        onDoubleClick={resetOnDoubleClick(() => onSetParameter(layerId, parameter.id, resetParameterValue(parameter)))}
                        onChange={(event) => onSetParameter(layerId, parameter.id, Number(event.target.value))}
                        title="Duplo clique para voltar ao padrão do plugin"
                        className="w-full"
                        style={{ accentColor: '#0A84FF' }}
                      />
                      {learningParameter && loaded && (
                        <button
                          className="mt-0.5 w-full rounded px-1 py-0.5 text-[8px] font-semibold"
                          style={{ background: '#FF9F0A', color: '#1A1A1A' }}
                          onClick={(event) => {
                            event.stopPropagation();
                            learnParameter(loaded.path, parameter.id);
                          }}
                        >
                          Mapear este parâmetro
                        </button>
                      )}
                    </label>
                  ))}
                </div>
                <div className="mt-1 flex gap-1 border-t pt-1.5" style={{ borderColor: '#3A3A3C' }}>
                  <button
                    className="hw-squarebtn flex-1 px-1 py-1 text-[9px] disabled:opacity-40"
                    disabled={!editable || busy}
                    onClick={(event) => {
                      event.stopPropagation();
                      void withLoadingMessage(() => onCopy(assignment, layerId));
                    }}
                    title="Copiar channel strip"
                  >
                    Copiar
                  </button>
                  <button
                    className="hw-squarebtn flex-1 px-1 py-1 text-[9px] disabled:opacity-40"
                    disabled={!editable || busy}
                    onClick={(event) => {
                      event.stopPropagation();
                      void onRemove(assignment, layerId);
                    }}
                    title="Remover channel strip"
                  >
                    Remover
                  </button>
                </div>
              </section>
            );
          })}
            </>
          )}
        </div>
      </div>
      {insertPicker && (() => {
        const term = insertQuery.trim().toLowerCase();
        const displayOf = (plugin: VstPluginInfo) => effectDisplayName(plugin.path, plugin.name);
        const matches = (plugin: VstPluginInfo) =>
          displayOf(plugin).toLowerCase().includes(term)
          || plugin.name.toLowerCase().includes(term)
          || (plugin.manufacturer ?? '').toLowerCase().includes(term);
        const filtered = term.length === 0 ? effects : effects.filter(matches);
        const byName = (a: VstPluginInfo, b: VstPluginInfo) =>
          displayOf(a).localeCompare(displayOf(b), 'pt-BR', { sensitivity: 'base' });
        const preseterPlugins = filtered.filter(isPreseterPlugin).sort(byName);
        const externalPlugins = filtered.filter((plugin) => !isPreseterPlugin(plugin)).sort(byName);
        const renderOption = (plugin: VstPluginInfo) => (
          <button
            key={plugin.id}
            disabled={busy}
            className="block w-full truncate rounded px-2 py-1.5 text-left text-xs text-slate-100 hover:bg-white/10 disabled:opacity-50"
            title={plugin.path}
            onClick={() => {
              const current = insertPicker;
              setInsertPicker(null);
              void (async () => {
                setBusy(true);
                try {
                  const added = await current.pick(plugin);
                  if (!added) setInsertPicker(current);
                } finally {
                  setBusy(false);
                }
              })();
            }}
          >
            {displayOf(plugin)}
          </button>
        );
        return (
          <div className="absolute bottom-2 left-2 right-2 z-40 max-h-64 overflow-y-auto rounded-xl border p-2 shadow-2xl" style={{ background: '#2C2C2E', borderColor: '#36363D' }}>
            <div className="mb-1 flex items-center justify-between px-1">
              <span className="hw-label">{insertPicker.title} — slot {insertPicker.slot + 1}</span>
              <button className="px-1 text-xs text-slate-400" onClick={() => { setInsertPicker(null); setInsertQuery(''); }}>✕</button>
            </div>
            <input
              autoFocus
              type="text"
              value={insertQuery}
              onChange={(event) => setInsertQuery(event.target.value)}
              placeholder="Buscar por nome ou fabricante"
              aria-label="Buscar efeito"
              className="hw-inset mb-1 w-full px-2 py-1.5 text-xs text-slate-100"
            />
            {effects.length === 0 ? (
              <div className="p-2 text-[11px]" style={{ color: '#9A9AA0' }}>
                {scanning ? 'Escaneando VST3…' : 'Nenhum efeito encontrado.'}
                {!scanning && <button className="ml-1 underline" onClick={() => { setScanning(true); void onRequestScan().finally(() => setScanning(false)); }}>Escanear</button>}
              </div>
            ) : filtered.length === 0 ? (
              <div className="p-2 text-[11px]" style={{ color: '#9A9AA0' }}>
                Nenhum efeito corresponde a "{insertQuery.trim()}".
              </div>
            ) : (
              <>
                {preseterPlugins.length > 0 && (
                  <div className="mt-1 px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wide" style={{ color: '#6E6E73' }}>
                    Preseter ({preseterPlugins.length})
                  </div>
                )}
                {preseterPlugins.map(renderOption)}
                {externalPlugins.length > 0 && (
                  <div className="mt-1 px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wide" style={{ color: '#6E6E73' }}>
                    Plugins ({externalPlugins.length})
                  </div>
                )}
                {externalPlugins.map(renderOption)}
              </>
            )}
          </div>
        );
      })()}
      {arpLayer && (
        <ArpeggiatorModal
          layerName={arpLayer.name}
          settings={arpLayer.settings}
          onChange={(next) => {
            setArpLayer((previous) => previous ? { ...previous, settings: next } : previous);
            onSetArp(arpLayer.layerId, next);
          }}
          onClose={() => setArpLayer(null)}
        />
      )}
      <div className="px-2 py-1 text-[9px]" style={{ borderTop: '1px solid #3A3A3C', color: '#9A9AA0' }}>
        Nos timbres do patch, use a aba Timbre do Inspector para as teclas (Low/High Key).
      </div>
      {presetDialog && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          role="presentation"
          onMouseDown={() => setPresetDialog(null)}
        >
          <form
            role="dialog"
            aria-label={`Salvar preset de ${presetDialog.layerName}`}
            className="w-full max-w-[340px] rounded-xl p-4 shadow-2xl"
            style={{ background: '#2C2C2E', border: '1px solid #3A3A3C' }}
            onMouseDown={(event) => event.stopPropagation()}
            onSubmit={(event) => {
              event.preventDefault();
              void confirmSavePreset();
            }}
          >
            <h3 className="text-[13px] font-semibold text-white">Salvar preset</h3>
            <p className="mt-1 text-[11px]" style={{ color: '#9A9AA0' }}>
              Timbre: <span className="text-slate-200">{presetDialog.layerName}</span>
            </p>
            <input
              autoFocus
              value={presetDialog.name}
              onChange={(event) =>
                setPresetDialog((previous) =>
                  previous ? { ...previous, name: event.target.value } : previous
                )
              }
              aria-label="Nome do preset"
              className="mt-3 w-full rounded-lg px-2 py-1.5 text-[12px] text-white outline-none"
              style={{ background: '#1F1F21', border: '1px solid #3A3A3C' }}
              placeholder="Nome do preset"
            />
            <div className="mt-3 flex justify-end gap-2">
              <button
                type="button"
                className="hw-squarebtn px-3 py-1 text-[11px]"
                onClick={() => setPresetDialog(null)}
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="rounded px-3 py-1 text-[11px] font-semibold text-white disabled:opacity-40"
                style={{ background: '#0A84FF' }}
                disabled={savingPreset || !presetDialog.name.trim()}
              >
                {savingPreset ? 'Salvando…' : 'Salvar'}
              </button>
            </div>
          </form>
        </div>
      )}
      {fxpDialog && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          role="presentation"
          onMouseDown={() => !fxpBusy && setFxpDialog(null)}
        >
          <form
            role="dialog"
            aria-label={`Gerar .fxp de ${fxpDialog.layerName}`}
            className="w-full max-w-[360px] rounded-xl p-4 shadow-2xl"
            style={{ background: '#2C2C2E', border: '1px solid #3A3A3C' }}
            onMouseDown={(event) => event.stopPropagation()}
            onSubmit={(event) => {
              event.preventDefault();
              void confirmGenerateFxp();
            }}
          >
            <h3 className="text-[13px] font-semibold text-white">Gerar .fxp</h3>
            <p className="mt-1 text-[11px]" style={{ color: '#9A9AA0' }}>
              Plugin: <span className="text-slate-200">{fxpDialog.pluginName}</span>
            </p>

            <label className="mt-3 flex items-center gap-2 text-[11px] text-slate-200">
              <input
                type="radio"
                name="fxp-mode"
                checked={fxpDialog.mode === 'current'}
                onChange={() =>
                  setFxpDialog((previous) =>
                    previous ? { ...previous, mode: 'current' } : previous
                  )
                }
              />
              Som atual
            </label>
            <label
              className={`mt-1 flex items-center gap-2 text-[11px] ${
                fxpDialog.programCount > 1 ? 'text-slate-200' : 'text-slate-500'
              }`}
            >
              <input
                type="radio"
                name="fxp-mode"
                disabled={fxpDialog.programCount <= 1}
                checked={fxpDialog.mode === 'all'}
                onChange={() =>
                  setFxpDialog((previous) =>
                    previous ? { ...previous, mode: 'all' } : previous
                  )
                }
              />
              {fxpDialog.fsvr
                ? `Todos os programas (${fxpDialog.bank === 'all' ? '3 bancos × 128' : '128'})`
                : `Todos os programas (${fxpDialog.programCount})`}
            </label>

            {fxpDialog.fsvr && fxpDialog.mode === 'all' && (
              <label className="mt-2 flex items-center gap-2 text-[11px] text-slate-200">
                Banco
                <select
                  value={fxpDialog.bank}
                  onChange={(event) =>
                    setFxpDialog((previous) =>
                      previous
                        ? {
                            ...previous,
                            bank: event.target.value as 'all' | 'A' | 'B' | 'C',
                          }
                        : previous
                    )
                  }
                  aria-label="Banco do FSVR"
                  className="rounded px-2 py-1 text-[11px] outline-none"
                  style={{ background: '#1F1F21', border: '1px solid #3A3A3C', color: '#E5E5EA' }}
                >
                  <option value="all">Todos os bancos (384)</option>
                  <option value="A">Banco A (128)</option>
                  <option value="B">Banco B (128)</option>
                  <option value="C">Banco C (128)</option>
                </select>
              </label>
            )}

            {fxpDialog.mode === 'current' && (
              <input
                autoFocus
                value={fxpDialog.name}
                onChange={(event) =>
                  setFxpDialog((previous) =>
                    previous ? { ...previous, name: event.target.value } : previous
                  )
                }
                aria-label="Nome do arquivo .fxp"
                className="mt-3 w-full rounded-lg px-2 py-1.5 text-[12px] text-white outline-none"
                style={{ background: '#1F1F21', border: '1px solid #3A3A3C' }}
                placeholder="Nome do arquivo"
              />
            )}

            <p className="mt-3 text-[10px]" style={{ color: '#9A9AA0' }}>
              Os arquivos vão para Documentos\Preseter\Presets\{fxpDialog.pluginName}\ e
              aparecem na biblioteca.
            </p>

            {fxpProgress && (
              <div className="mt-2 rounded-lg px-2 py-1.5 text-[10px]" style={{ background: '#1F1F21', color: '#CFE5FF' }}>
                Gerando {fxpProgress.current}/{fxpProgress.total}…
                <div className="truncate" style={{ color: '#9A9AA0' }}>{fxpProgress.name}</div>
                <div className="mt-1 h-1 overflow-hidden rounded" style={{ background: '#3A3A3C' }}>
                  <div
                    className="h-full rounded"
                    style={{
                      width: `${Math.min(100, (fxpProgress.current / Math.max(1, fxpProgress.total)) * 100)}%`,
                      background: '#0A84FF',
                    }}
                  />
                </div>
              </div>
            )}

            <div className="mt-3 flex justify-end gap-2">
              <button
                type="button"
                className="hw-squarebtn px-3 py-1 text-[11px]"
                onClick={() => {
                  if (fxpBusy) cancelFxpGeneration();
                  else setFxpDialog(null);
                }}
              >
                {fxpBusy ? 'Cancelar geração' : 'Cancelar'}
              </button>
              <button
                type="submit"
                className="rounded px-3 py-1 text-[11px] font-semibold text-white disabled:opacity-40"
                style={{ background: '#0A84FF' }}
                disabled={
                  fxpBusy ||
                  (fxpDialog.mode === 'current' && !fxpDialog.name.trim())
                }
              >
                {fxpBusy ? 'Gerando…' : 'Gerar'}
              </button>
            </div>
          </form>
        </div>
      )}
      {presetNotice && (
        <div
          className="fixed bottom-4 left-1/2 z-50 -translate-x-1/2 rounded-lg px-3 py-2 text-[11px] text-white shadow-xl"
          style={{ background: '#2C2C2E', border: '1px solid #3A3A3C' }}
          role="status"
        >
          {presetNotice}
        </div>
      )}
    </aside>
  );
};
