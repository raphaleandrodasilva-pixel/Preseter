import { withFreshLayerIds } from '../../../shared/layer-ids';
import { PEDAL_OUTPUT_CC, passesMidiThru } from '../../../shared/pedal-cc';
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type {
  ArpSettings,
  BusMixUpdate,
  BusSettings,
  ConcertStrip,
  EffectiveStrip,
  Insert,
  LayerMixUpdate,
  MasterMixUpdate,
  PatchMasterSettings,
  Preset,
  PresetPluginAssignment,
  StripAttribute,
  UiElement,
  VstPluginInfo,
  VstPreset,
  AudioInputSettings,
  AudioInputState,
  ConcertMapping,
  MappableAction,
  MidiBinding,
  PlaybackState,
} from '@shared/types';
import { MAX_AUX_BUSES, MAX_OUTPUT_BUSES, SEND_OFF_DB, isNativeSamplerAssignment } from '@shared/types';
import type { ExternalMidiConfig } from '@shared/external-midi';
import { defaultAudioInput } from '@shared/audio-input';
import { buildDuplicatedElements, moveElementsWithGroup, newElementId, newGroupId } from '@shared/element-groups';
import {
  alignElements, distributeElements, groupElements, matchSize, nudgeElements, ungroupElements,
  type AlignMode,
} from '@shared/layout-arrange';
import { ContextMenu, type ContextMenuEntry } from '../ui/ContextMenu';
import {
  clearOverride,
  isMasked,
  replaceStrip,
  stripLevelViews,
  viewAt,
  withOverride,
  withStripValue,
  type StripEditTarget,
  type StripValue,
} from '@shared/strip-levels';
import { defaultSends } from '@shared/concert-strips';
import { suggestPatchIcon } from '@shared/patch-icons';
import { buildPresetLayout } from '@shared/collection-layouts';
import { groupPatchesBySet } from '@shared/patch-groups';
import { useAppContext } from '../../context/AppContext';
import { ModeToolbar, type ConcertMode } from './ModeToolbar';
import { PatchList } from './PatchList';
import { ChannelStrips } from './ChannelStrips';
import { Inspector } from './Inspector';
import { ConcertSettingsPanel } from './ConcertSettingsPanel';
import type { ConcertSettingsTab } from './ConcertSettingsPanel';
import { ConcertSettingsModal } from './ConcertSettingsModal';
import { SettingsModal, type SettingsTab } from './SettingsModal';
import { SamplerWindow } from './SamplerWindow';
import { NativeInstrumentWindow, type NativeInstrumentKind } from './NativeInstrumentWindow';
import { PreseterEffectWindow } from './PreseterEffectWindow';
import { effectPresetValues, findEffect, type EffectDefinition } from '@shared/effects/catalog';
import { AssignmentsMappingsTable } from './AssignmentsMappingsTable';
import { PatchLibraryModal } from './PatchLibraryModal';
import { TunerModal } from './TunerModal';
import { externalCcParameterId } from '@shared/external-midi';
import { ExternalMidiEditor } from './ExternalMidiEditor';
import { ComposerCanvas } from '../composer/ComposerCanvas';
import { ControlPalette } from '../composer/ControlPalette';
import { buildScannedParams } from '../composer/MappingTable';
import { findPaletteItem, makeElement, snap8, type PaletteItem } from '../composer/elementFactory';
import { PatchLcd } from '../hardware/PatchLcd';
import { StageControl } from '../stage/StageControl';
import type { RawMidiEvent } from '../../services/WebMidiService';
import { setParameterLearnHandler } from '../../services/parameter-learn';
import { nativeInstrumentEntry } from '@shared/native-instruments';
import { shortcutFromKeyboardEvent } from '@shared/shortcuts';
import { useComputerKeyboardMidi } from '../../hooks/useComputerKeyboardMidi';
import { neighbourPatch } from './perform-nav';

/** Chave única da origem MIDI, para resolver overrides por nível. */
function mappingSourceKey(source: MidiBinding): string {
  const number = source.type === 'cc'
    ? source.controllerNumber ?? -1
    : source.type === 'note'
      ? source.controllerNumber ?? -1
      : source.type === 'pc'
        ? source.programNumber ?? -1
        : 0;
  return `${source.type}:${source.channel}:${number}`;
}

/** true quando a mensagem de hardware casa com a origem do mapping. */
function matchesMappingSource(source: MidiBinding, event: RawMidiEvent): boolean {
  if ((source.channel ?? 0) !== event.channel) return false;
  switch (source.type) {
    case 'cc':
      return event.kind === 'cc' && event.number === source.controllerNumber;
    case 'note':
      return event.kind === 'note' && event.number === source.controllerNumber;
    case 'pc':
      return event.kind === 'pc' && event.number === source.programNumber;
    case 'pitch':
      return event.kind === 'pitch';
    case 'aftertouch':
      return event.kind === 'aftertouch'
        && (!source.controllerNumber || source.controllerNumber === event.number);
    default:
      return false;
  }
}

interface ConcertShellProps {  mode: ConcertMode;
  onModeChange: (mode: ConcertMode) => void;
  draft: Preset | null;
  onDraftChange: (preset: Preset) => void;
  selectedId: string | null;
  onSelectedId: (id: string | null) => void;
  armedKey: string | null;
  onArmedKey: (key: string | null) => void;
  saving: boolean;
  toast: string;
  error: string | null;
  onSelectPreset: (preset: Preset) => void;
  onNewPatch: (setId?: string) => void;
  onEditPreset: (preset: Preset) => void;
  onSaveDraft: (preset?: Preset) => Promise<boolean> | boolean | void;
  onMidiMessage: (message: number[]) => void;
  onSetVstParameter: (pluginPath: string, parameterId: string, value: number, slot?: number) => void;
  onError: (message: string) => void;
}


/** Sends do Master do Patch sem valor salvo: todos desligados. */
const defaultPatchSends = (): number[] => Array.from({ length: MAX_AUX_BUSES }, () => SEND_OFF_DB);

/** Escala o workspace do Perform para preencher a tela. */
const FitToView: React.FC<{ elements: UiElement[]; topInset?: number; children: React.ReactNode }> = ({ elements, topInset = 0, children }) => {
  const ref = useRef<HTMLDivElement>(null);
  const width = Math.max(320, ...elements.map((e) => e.x + e.width)) + 32;
  const height = Math.max(200, ...elements.map((e) => e.y + e.height)) + 32;
  const [fit, setFit] = useState({ scale: 1, left: 0, top: 0 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const calc = () => {
      const availW = el.clientWidth;
      const availH = el.clientHeight - topInset;
      const scale = Math.max(0.4, Math.min(2.5, availW / width, availH / height));
      setFit({ scale, left: Math.max(0, (availW - width * scale) / 2), top: topInset + Math.max(0, (availH - height * scale) / 2) });
    };
    calc();
    const observer = new ResizeObserver(calc);
    observer.observe(el);
    return () => observer.disconnect();
  }, [width, height, topInset]);
  return (
    <div ref={ref} className="absolute inset-0 overflow-hidden">
      <div style={{ position: 'absolute', width, height, left: fit.left, top: fit.top, transform: `scale(${fit.scale})`, transformOrigin: 'top left' }}>
        {children}
      </div>
    </div>
  );
};

/** Canvas fixo: tamanho lógico constante, escalado para caber no workspace. */
const CANVAS_LOGICAL_W = 1000;
const CANVAS_LOGICAL_H = 625;
const EDIT_ZOOM_KEY = 'preseter.editZoom.v1';
const EDIT_ZOOM_MIN = 0.5;
const EDIT_ZOOM_MAX = 1.5;
const EDIT_ZOOM_STEP = 0.1;

type CanvasZoom = 'fit' | 'fit-width' | number;

const FixedCanvas: React.FC<{
  children: (scale: number, canvasW: number, canvasH: number) => React.ReactNode;
  zoom?: CanvasZoom;
  scrollable?: boolean;
  onScaleChange?: (scale: number) => void;
  /** Y lógico (no canvas) que deve ficar visível ao abrir. */
  focusY?: number;
  /** Muda quando o alvo muda (patch/elemento), para rolar de novo só nesse caso. */
  focusKey?: string;
  /** Roda do mouse no canvas: +1 aproxima, -1 afasta. */
  onWheelZoom?: (direction: 1 | -1, currentScale: number) => void;
}> = ({ children, zoom = 'fit', scrollable = false, onScaleChange, focusY, focusKey, onWheelZoom }) => {
  const ref = useRef<HTMLDivElement>(null);
  const onScaleChangeRef = useRef(onScaleChange);
  onScaleChangeRef.current = onScaleChange;
  const onWheelZoomRef = useRef(onWheelZoom);
  onWheelZoomRef.current = onWheelZoom;
  const lastFocus = useRef<string | null>(null);
  const [fit, setFit] = useState({ scale: 1, left: 8, top: 8, contentW: 0, contentH: 0 });
  const fitRef = useRef(fit);
  fitRef.current = fit;
  /** Ponto do layout que estava sob o mouse, para mantê-lo no lugar após o zoom. */
  const wheelAnchor = useRef<{ lx: number; ly: number; ox: number; oy: number } | null>(null);

  // Roda do mouse dá zoom. Sobre um controle a roda continua mudando o valor
  // dele (o controle chama preventDefault); com Ctrl dá zoom em qualquer lugar.
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const onWheel = (event: WheelEvent) => {
      const handler = onWheelZoomRef.current;
      if (!handler || event.deltaY === 0) return;
      if (event.defaultPrevented && !event.ctrlKey) return;
      event.preventDefault();
      const current = fitRef.current;
      const rect = el.getBoundingClientRect();
      const ox = event.clientX - rect.left;
      const oy = event.clientY - rect.top;
      wheelAnchor.current = {
        lx: (ox + el.scrollLeft - current.left) / current.scale,
        ly: (oy + el.scrollTop - current.top) / current.scale,
        ox,
        oy,
      };
      handler(event.deltaY < 0 ? 1 : -1, current.scale);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  useLayoutEffect(() => {
    const el = ref.current;
    const anchor = wheelAnchor.current;
    if (!el || !anchor) return;
    wheelAnchor.current = null;
    el.scrollLeft = Math.max(0, fit.left + anchor.lx * fit.scale - anchor.ox);
    el.scrollTop = Math.max(0, fit.top + anchor.ly * fit.scale - anchor.oy);
  }, [fit]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const calc = () => {
      const availW = Math.max(200, el.clientWidth - 16);
      const availH = Math.max(150, el.clientHeight - 16);
      const fitted = Math.max(0.3, Math.min(2.5, availW / CANVAS_LOGICAL_W, availH / CANVAS_LOGICAL_H));
      const scale = zoom === 'fit'
        ? fitted
        : zoom === 'fit-width'
          ? Math.max(0.3, Math.min(2.5, availW / CANVAS_LOGICAL_W))
          : Math.max(EDIT_ZOOM_MIN, Math.min(EDIT_ZOOM_MAX, zoom));
      const scaledW = CANVAS_LOGICAL_W * scale;
      const scaledH = CANVAS_LOGICAL_H * scale;
      setFit({
        scale,
        left: 8 + Math.max(0, (availW - scaledW) / 2),
        top: 8 + Math.max(0, (availH - scaledH) / 2),
        contentW: Math.max(availW + 16, scaledW + 16),
        contentH: Math.max(availH + 16, scaledH + 16),
      });
      onScaleChangeRef.current?.(scale);
    };
    calc();
    const ro = new ResizeObserver(calc);
    ro.observe(el);
    return () => ro.disconnect();
  }, [zoom]);

  // Botão do meio arrasta a vista (rola o workspace), em qualquer ponto: os
  // controles usam o botão esquerdo.
  const panRef = useRef<{ x: number; y: number; pointerId: number } | null>(null);
  const onPanDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 1 || !onWheelZoomRef.current) return;
    event.preventDefault();
    event.stopPropagation();
    panRef.current = { x: event.clientX, y: event.clientY, pointerId: event.pointerId };
    event.currentTarget.setPointerCapture?.(event.pointerId);
    event.currentTarget.style.cursor = 'grabbing';
  };
  const onPanMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const pan = panRef.current;
    const el = ref.current;
    if (!pan || !el || pan.pointerId !== event.pointerId) return;
    el.scrollLeft -= event.clientX - pan.x;
    el.scrollTop -= event.clientY - pan.y;
    panRef.current = { ...pan, x: event.clientX, y: event.clientY };
  };
  const onPanUp = (event: React.PointerEvent<HTMLDivElement>) => {
    if (panRef.current?.pointerId !== event.pointerId) return;
    panRef.current = null;
    event.currentTarget.releasePointerCapture?.(event.pointerId);
    event.currentTarget.style.cursor = '';
  };

  // Ao abrir o patch (ou trocar de patch), rola até o teclado. Só na primeira
  // vez para cada alvo, para não brigar com o scroll manual do usuário.
  useEffect(() => {
    const el = ref.current;
    if (!el || !scrollable || focusY === undefined || focusKey === undefined) return;
    if (lastFocus.current === focusKey) return;
    lastFocus.current = focusKey;

    const center = fit.top + focusY * fit.scale;
    const top = Math.max(0, Math.min(el.scrollHeight, center - el.clientHeight / 2));
    // scrollTop funciona no jsdom (testes) e mantém o comportamento previsível.
    el.scrollTop = top;
  }, [scrollable, focusKey, focusY, fit.scale, fit.top]);

  return (
    <div
      ref={ref}
      className="relative h-full w-full"
      style={{ overflow: scrollable ? 'auto' : 'hidden' }}
      onPointerDownCapture={onPanDown}
      onPointerMove={onPanMove}
      onPointerUp={onPanUp}
      onPointerCancel={onPanUp}
      onAuxClick={(event) => { if (event.button === 1) event.preventDefault(); }}
    >
      <div style={{ position: 'relative', width: fit.contentW, height: fit.contentH }}>
        <div
          style={{
            position: 'absolute',
            width: CANVAS_LOGICAL_W,
            height: CANVAS_LOGICAL_H,
            left: fit.left,
            top: fit.top,
            transform: `scale(${fit.scale})`,
            transformOrigin: 'top left',
          }}
        >
          {children(fit.scale, CANVAS_LOGICAL_W, CANVAS_LOGICAL_H)}
        </div>
      </div>
    </div>
  );
};

export const ConcertShell: React.FC<ConcertShellProps> = ({
  mode,
  onModeChange,
  draft,
  onDraftChange,
  selectedId,
  onSelectedId,
  armedKey,
  onArmedKey,
  saving,
  toast,
  error,
  onSelectPreset,
  onNewPatch,
  onEditPreset,
  onSaveDraft,
  onMidiMessage,
  onSetVstParameter,
  onError,
}) => {
  const ctx = useAppContext();
  const {
    presets, sets, concertName, setConcertName,
    currentPreset, scannedPlugins, midiLastMessage, midiOutPulse, appStatus, setAppStatus,
    createSet, renameSet, deleteSet, toggleSetExpanded, toggleSetSkipped,
    reorderSets, togglePresetSkipped, savePreset, createPreset, updatePatchMaster,
    resetProgramNumbers, deletePreset, activeNotes, enginePanic, subscribeMidiLearn,
    loadedPlugins, scanVstPlugins, loadVstPlugin, unloadVstPlugin, setVstLayerRange, setVstLayerVelocity, setVstParameter,
    getVstParameters,
    mixState, setVstLayerMix, setVstMasterMix, setVstBusMix, setVstSend, setVstLayerOutput,
    setVstPatchSend, setVstLayerPatchSend, setVstArp,
    openVstEditor, closeVstEditor, setAudioInput, getAudioInputState, setMidiThruBlocked,
    setHostClock, setMetronome, setPatchSaveHandler,
    startRecording, stopRecording, loadPlayback, playPlayback, stopPlayback, getPlaybackState,
    setPanLaw,
    concertSettings, updateConcertSettings, midiDevices, listMidiDevices, concertRevision,
    preferences, updatePreferences, sendExternalMidi, sendMidiMessage, applyExternalMidiConfig,
    externalMidiSetupPending, clearExternalMidiSetup, setExternalMidiDraftLayers,
    concertStrips, updateConcertStrips, updateSet, layout, mappings, updateMappings,
    exportPatch, importPatch, exportSet, importSet,
  } = ctx;
  const computerKeyboardMidi = preferences?.computerKeyboardMidi ?? false;
  const draftRef = useRef(draft);
  draftRef.current = draft;
  // Timbres MIDI externos do patch em edição respondem aos controles de tela.
  useEffect(() => {
    setExternalMidiDraftLayers(draft?.plugins);
  }, [draft?.plugins, setExternalMidiDraftLayers]);
  type PresetLoadResult = { ok: boolean; message: string };
  const pendingPresetRef = useRef<{
    preset: VstPreset;
    resolve: (result: PresetLoadResult) => void;
  } | null>(null);
  const currentPresetRef = useRef(currentPreset);
  currentPresetRef.current = currentPreset;
  const [liveValues, setLiveValues] = useState<Record<string, number>>({});
  const liveValuesRef = useRef(liveValues);
  liveValuesRef.current = liveValues;
  const hardwareStateRef = useRef<Map<string, { lastRaw?: number; picked?: boolean }>>(new Map());
  const executeActionRef = useRef<(action: MappableAction) => void>(() => undefined);
  const tapTimesRef = useRef<number[]>([]);
  const [actionNotice, setActionNotice] = useState('');

  /** MIDI learn das janelas de instrumento: um CC por parâmetro do layer. */
  const learnHandlersFor = (layerId: string, assignment: PresetPluginAssignment, legacySynth2: boolean) => ({
    mappings,
    onLearnMapping: (source: MidiBinding, parameterId: string) => {
      const current = draftRef.current;
      if (!current) return;
      const next: ConcertMapping = {
        id: `mapping_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        source,
        patchId: current.id,
        pluginPath: assignment.path,
        parameterId,
        paramOwner: layerId,
      };
      // Um CC por parâmetro: aprendeu de novo, troca o anterior.
      const remaining = mappings.filter((mapping) =>
        !(mapping.paramOwner === layerId && mapping.parameterId === parameterId)
      );
      updateMappings([...remaining, next]);
      setActionNotice(`MIDI mapeado em ${assignment.name}`);
    },
    onClearMapping: (parameterId: string) => {
      updateMappings(mappings.filter((mapping) =>
        !(mapping.parameterId === parameterId
          && (mapping.paramOwner === layerId
            || (legacySynth2 && !mapping.paramOwner && mapping.pluginPath === 'preseter.synth2')))
      ));
    },
  });
  const performQueryRef = useRef('');
  const performQueryTimer = useRef<number | undefined>(undefined);
  const [performQuery, setPerformQuery] = useState('');
  const [performListOpen, setPerformListOpen] = useState(true);
  const [performListQuery, setPerformListQuery] = useState('');
  /** Sets recolhidos só no Perform; não altera o estado salvo no concert. */
  const [performCollapsedSets, setPerformCollapsedSets] = useState<string[]>([]);
  const toastTimer = useRef<number | undefined>(undefined);
  const [settingsTab, setSettingsTab] = useState<SettingsTab | null>(null);
  const [concertSettingsTab, setConcertSettingsTab] = useState<ConcertSettingsTab | null>(null);
  const [mappingsOpen, setMappingsOpen] = useState(false);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [tunerOpen, setTunerOpen] = useState(false);
  const [externalMidiEditor, setExternalMidiEditor] = useState<{
    layerId: string | null;
    name: string;
    config: ExternalMidiConfig | null;
  } | null>(null);

  useComputerKeyboardMidi({
    enabled: preferences?.computerKeyboardMidi ?? false,
    resetKey: currentPreset?.id ?? '',
    onNoteOn: (note, velocity) => {
      const channel = currentPreset?.midiChannel ?? 0;
      void sendMidiMessage([0x90 | (channel & 0x0f), note, velocity]);
    },
    onNoteOff: (note) => {
      const channel = currentPreset?.midiChannel ?? 0;
      void sendMidiMessage([0x80 | (channel & 0x0f), note, 0]);
    },
  });
  const [recordingPath, setRecordingPath] = useState<string | null>(null);
  const [recordingStatus, setRecordingStatus] = useState<'idle' | 'recording' | 'converting'>('idle');
  const [multiSelectedIds, setMultiSelectedIds] = useState<string[]>([]);
  const multiSelectedRef = useRef<string[]>([]);
  const [playbackState, setPlaybackState] = useState<PlaybackState | null>(null);
  const [concertSelected, setConcertSelected] = useState(false);
  const [selectedLayerId, setSelectedLayerId] = useState<string | null>(null);
  const [focusLayerId, setFocusLayerId] = useState<string | null>(null);
  const [openEditors, setOpenEditors] = useState<Set<string>>(() => new Set());
  const [samplerWindowLayerId, setSamplerWindowLayerId] = useState<string | null>(null);
  const [nativeWindow, setNativeWindow] = useState<{ layerId: string; kind: NativeInstrumentKind } | null>(null);
  const [effectWindow, setEffectWindow] = useState<{
    ownerId: string;
    slot: number;
    effect: EffectDefinition;
  } | null>(null);
  const [audioInputState, setAudioInputState] = useState<AudioInputState | null>(null);
  const [editZoom, setEditZoom] = useState<CanvasZoom>(() => {
    try {
      const raw = localStorage.getItem(EDIT_ZOOM_KEY);
      // "Ajustar" mostra o layout inteiro (antes só a largura).
      if (raw === 'fit' || raw === 'fit-width') return 'fit';
      const parsed = raw ? Number(raw) : NaN;
      if (Number.isFinite(parsed)) return Math.max(EDIT_ZOOM_MIN, Math.min(EDIT_ZOOM_MAX, parsed));
    } catch { /* ignora */ }
    return 'fit';
  });
  const [editScale, setEditScale] = useState(0.9);

  useEffect(() => {
    try {
      localStorage.setItem(EDIT_ZOOM_KEY, typeof editZoom === 'number' ? String(editZoom) : editZoom);
    } catch { /* ignora */ }
  }, [editZoom]);

  const setManualEditZoom = (value: number) => {
    setEditZoom(Math.max(EDIT_ZOOM_MIN, Math.min(EDIT_ZOOM_MAX, Math.round(value * 100) / 100)));
  };
  const zoomEditOut = () => setManualEditZoom((typeof editZoom === 'number' ? editZoom : editScale) - EDIT_ZOOM_STEP);
  const zoomEditIn = () => setManualEditZoom((typeof editZoom === 'number' ? editZoom : editScale) + EDIT_ZOOM_STEP);

  useEffect(() => () => window.clearTimeout(toastTimer.current), []);

  /** Abre/fecha a janela nativa do plugin do layer (tecla V ou botão do channel strip). */
  const togglePluginEditor = (layerId: string) => {
    const activePreset = draft ?? currentPreset;
    const assignment = (activePreset?.plugins ?? []).find(
      (item, index) => (item.layerId ?? `${activePreset?.id}:layer:${index}`) === layerId
    );
    if (assignment && isNativeSamplerAssignment(assignment)) {
      // Patch salvo em modo de visualização: abre uma cópia editável para que
      // os controles do sampler possam ser salvos no .preseter.
      if (!draft && activePreset) onEditPreset(activePreset);
      setSamplerWindowLayerId((current) => (current === layerId ? null : layerId));
      return;
    }
    const nativeKind: NativeInstrumentKind | null = assignment?.pluginId === 'preseter.organ'
      ? 'organ'
      : assignment?.pluginId === 'preseter.tines'
        ? 'tines'
        : assignment?.pluginId === 'preseter.reeds'
          ? 'reeds'
          : assignment?.pluginId === 'preseter.piano'
            ? 'piano'
            : assignment?.pluginId === 'preseter.dx'
              ? 'dx'
              : assignment?.pluginId === 'preseter.jx'
                ? 'jx'
                : assignment?.pluginId === 'preseter.dexed'
                  ? 'dexed'
                  : assignment?.pluginId === 'preseter.zyn'
                    ? 'zyn'
                    : assignment?.pluginId === 'preseter.synth2'
                    ? 'synth2'
                    : assignment?.pluginId === 'preseter.drums'
                      ? 'drums'
                      : assignment?.pluginId === 'preseter.sgm'
                        ? 'sgm'
                        : null;
    if (nativeKind) {
      if (!draft && activePreset) onEditPreset(activePreset);
      setNativeWindow((current) => (current?.layerId === layerId ? null : { layerId, kind: nativeKind }));
      return;
    }
    if (openEditors.has(layerId)) {
      void closeVstEditor(layerId).then((closed) => {
        if (!closed) return;
        setOpenEditors((previous) => {
          const next = new Set(previous);
          next.delete(layerId);
          return next;
        });
      });
      return;
    }
    void openVstEditor(layerId).then((opened) => {
      if (!opened) return;
      setOpenEditors((previous) => new Set(previous).add(layerId));
    });
  };

  const activePreset = draft ?? currentPreset;
  const activeOutputChannels = ctx.audioDevices?.current?.outputChannels
    ?? ctx.audioSettings?.outputs
    ?? 2;
  const availableOutputPairs = Math.max(1, Math.min(MAX_OUTPUT_BUSES, Math.ceil(activeOutputChannels / 2)));
  const selectedLoadedPlugin = selectedLayerId
    ? loadedPlugins.find((plugin) => plugin.layerId === selectedLayerId) ?? null
    : null;
  /** Patches copiados na Patch List (Fase 5.1). */
  const patchClipboard = useRef<Preset[]>([]);

  const deepClonePreset = (preset: Preset): Preset =>
    typeof structuredClone === 'function'
      ? structuredClone(preset)
      : JSON.parse(JSON.stringify(preset));

  /** Cria a cópia de um patch com id novo, preservando plugins, layout e mappings. */
  const clonePatch = (
    source: Preset,
    setId: string | undefined,
    programNumber: number,
    name?: string
  ): Preset => ({
    // Layers com id próprio: a cópia não pode dividir o layer com o original.
    ...withFreshLayerIds(deepClonePreset(source)),
    id: `preset_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    name: name ?? source.name,
    setId,
    setOrder: 0,
    programNumber,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  });

  const patchesOfSet = (setId: string | undefined): Preset[] =>
    presets
      .filter((preset) => (preset.setId ?? undefined) === setId)
      .sort((a, b) => (a.setOrder ?? a.programNumber) - (b.setOrder ?? b.programNumber));

  const freeProgramNumbers = (): number[] => {
    const used = new Set(presets.map((preset) => preset.programNumber));
    const free: number[] = [];
    for (let program = 0; program < 128; program += 1) {
      if (!used.has(program)) free.push(program);
    }
    return free;
  };

  /** Grava a nova ordem de uma ou mais listas (sets), ajustando setOrder/setId. */
  const persistPatchLists = async (lists: Map<string | undefined, Preset[]>) => {
    for (const [setId, list] of lists) {
      for (let index = 0; index < list.length; index += 1) {
        const preset = list[index];
        const belongs = (preset.setId ?? undefined) === setId;
        if (belongs && preset.setOrder === index) continue;
        await savePreset({ ...preset, setId, setOrder: index, updatedAt: Date.now() });
      }
    }
  };

  /** Copia a seleção da Patch List para a área de transferência interna. */
  const copyPatches = (ids: string[]) => {
    const byId = new Map(presets.map((preset) => [preset.id, preset]));
    patchClipboard.current = ids
      .map((id) => byId.get(id))
      .filter((preset): preset is Preset => !!preset)
      .map(deepClonePreset);
  };

  /** Cola os patches copiados no set indicado, logo depois de `afterId`. */
  const pastePatches = async (
    setId: string | undefined,
    afterId: string | null
  ): Promise<string[]> => {
    const originals = patchClipboard.current;
    if (originals.length === 0) return [];
    const free = freeProgramNumbers();
    const list = patchesOfSet(setId);
    const afterIndex = afterId ? list.findIndex((preset) => preset.id === afterId) : -1;
    const insertAt = afterIndex === -1 ? list.length : afterIndex + 1;
    const copies = originals.map((source) =>
      clonePatch(source, setId, free.shift() ?? source.programNumber)
    );
    const next = [...list.slice(0, insertAt), ...copies, ...list.slice(insertAt)];
    await persistPatchLists(new Map([[setId, next]]));
    return copies.map((copy) => copy.id);
  };

  /** Duplica os patches selecionados, inserindo cada cópia logo abaixo do original. */
  const duplicatePatches = async (ids: string[]): Promise<string[]> => {
    const idSet = new Set(ids);
    const affected = new Set<string | undefined>();
    for (const preset of presets) {
      if (idSet.has(preset.id)) affected.add(preset.setId ?? undefined);
    }
    const free = freeProgramNumbers();
    const lists = new Map<string | undefined, Preset[]>();
    const created: string[] = [];
    for (const setId of affected) {
      const next: Preset[] = [];
      for (const preset of patchesOfSet(setId)) {
        next.push(preset);
        if (!idSet.has(preset.id)) continue;
        const copy = clonePatch(
          preset,
          setId,
          free.shift() ?? preset.programNumber,
          `${preset.name} (cópia)`
        );
        next.push(copy);
        created.push(copy.id);
      }
      lists.set(setId, next);
    }
    await persistPatchLists(lists);
    return created;
  };

  const deletePatches = async (ids: string[]): Promise<void> => {
    for (const id of ids) await deletePreset(id);
  };

  /**
   * P5.2: troca só o layout dos patches escolhidos pelo layout por instrumento.
   * Nome, plugins, inserts, valores e áudio continuam iguais; exige confirmação
   * porque substitui qualquer personalização feita no compositor.
   */
  const regenerateLayouts = async (ids: string[]): Promise<void> => {
    const selected = presets.filter((preset) => ids.includes(preset.id));
    if (selected.length === 0) return;
    const confirmed = window.confirm(
      `Regenerar o layout por instrumento de ${selected.length === 1 ? '1 patch' : `${selected.length} patches`}?\n\n`
      + 'Os controles personalizados no compositor serão substituídos. '
      + 'Nome, plugins, efeitos e valores salvos não mudam.'
    );
    if (!confirmed) return;
    for (const preset of selected) {
      const next = buildPresetLayout(preset, {
        setName: sets.find((set) => set.id === preset.setId)?.name,
        tempo: preset.layout?.tempo,
      });
      await savePreset({
        ...preset,
        layout: { ...next, background: preset.layout?.background ?? null },
        updatedAt: Date.now(),
      });
    }
  };

  /** 5.2: combina os patches selecionados num patch novo. */
  const newPatchFromSelection = async (ids: string[]): Promise<void> => {
    const selected = presets.filter((preset) => ids.includes(preset.id));
    if (selected.length === 0) return;
    const first = selected[0];
    const program = freeProgramNumbers()[0] ?? first.programNumber;
    const base = createPreset(
      selected.length === 1 ? `${first.name} (novo)` : `${first.name} + ${selected.length - 1}`,
      program,
      suggestPatchIcon(
        selected.length === 1 ? first.name : `${first.name} + ${selected.length - 1}`,
        sets.find((set) => set.id === first.setId)?.name
      )
    );
    const siblings = presets.filter((preset) => (preset.setId ?? undefined) === (first.setId ?? undefined));
    const setOrder = siblings.reduce((max, preset) => Math.max(max, preset.setOrder ?? 0), -1) + 1;
    const baseLayout = first.layout?.elements.length
      ? first.layout
      : layout ?? base.layout;
    const merged: Preset = {
      ...base,
      name: selected.length === 1 ? `${first.name} (novo)` : `${first.name} + ${selected.length - 1}`,
      setId: first.setId,
      setOrder,
      midiChannel: first.midiChannel,
      transpose: first.transpose,
      audioInput: first.audioInput,
      masterMix: first.masterMix,
      plugins: selected.flatMap((preset) => preset.plugins ?? []),
      vstStates: Object.assign({}, ...selected.map((preset) => preset.vstStates)),
      mappings: Object.assign({}, ...selected.map((preset) => preset.mappings ?? {})),
      stripOverrides: Object.assign({}, ...selected.map((preset) => preset.stripOverrides ?? {})),
      layout: { ...baseLayout, elements: baseLayout.elements.map((element) => ({ ...element })) },
    };
    const saved = await savePreset(merged);
    if (saved) onSelectPreset(merged);
  };

  /** 5.2: move os patches selecionados para um set novo. */
  const newSetFromSelection = async (ids: string[]): Promise<void> => {
    const selected = presets
      .filter((preset) => ids.includes(preset.id))
      .sort((a, b) => (a.setOrder ?? a.programNumber) - (b.setOrder ?? b.programNumber));
    if (selected.length === 0) return;
    const set = createSet();
    for (let index = 0; index < selected.length; index += 1) {
      await savePreset({ ...selected[index], setId: set.id, setOrder: index, updatedAt: Date.now() });
    }
  };

  /**
   * Move (ou copia, com Option) os patches para antes de `beforeId` no set de
   * destino. `beforeId` nulo significa fim do set.
   */
  const movePatches = async (
    ids: string[],
    setId: string | undefined,
    beforeId: string | null,
    copy: boolean
  ): Promise<string[]> => {
    const idSet = new Set(ids);
    const affected = new Set<string | undefined>();
    for (const preset of presets) {
      if (idSet.has(preset.id)) affected.add(preset.setId ?? undefined);
    }
    affected.add(setId);

    const lists = new Map<string | undefined, Preset[]>();
    for (const key of affected) lists.set(key, patchesOfSet(key));
    if (!copy) {
      for (const list of lists.values()) {
        for (let index = list.length - 1; index >= 0; index -= 1) {
          if (idSet.has(list[index].id)) list.splice(index, 1);
        }
      }
    }

    const targetList = lists.get(setId) ?? [];
    if (!lists.has(setId)) lists.set(setId, targetList);
    const targetIndex = beforeId
      ? targetList.findIndex((preset) => preset.id === beforeId)
      : -1;
    const insertAt = targetIndex === -1 ? targetList.length : targetIndex;
    const free = freeProgramNumbers();
    const moved: Preset[] = [];
    for (const id of ids) {
      const source = presets.find((preset) => preset.id === id);
      if (!source) continue;
      moved.push(
        copy ? clonePatch(source, setId, free.shift() ?? source.programNumber) : source
      );
    }
    targetList.splice(insertAt, 0, ...moved);
    await persistPatchLists(lists);
    return moved.map((preset) => preset.id);
  };

  const scannedParams = useMemo(
    () => buildScannedParams(scannedPlugins, loadedPlugins),
    [scannedPlugins, loadedPlugins]
  );
  const midiInputNames = useMemo(
    () => midiDevices.filter((device) => device.type === 'input').map((device) => device.name),
    [midiDevices]
  );
  useEffect(() => {
    if (concertSelected) void listMidiDevices();
  }, [concertSelected, listMidiDevices]);
  // Concert novo/aberto: volta a mostrar o patch, não as configurações.
  useEffect(() => {
    setConcertSelected(false);
  }, [concertRevision]);
  const selected = activePreset?.layout.elements.find((e) => e.id === selectedId) ?? null;

  const updateDraft = (update: Partial<Preset>) => {
    if (draft) onDraftChange({ ...draft, ...update, updatedAt: Date.now() });
  };

  // === Strip de entrada de áudio (Fase 3.5) ===

  const applyAudioInput = async (settings: AudioInputSettings, resetFeedback = false) => {
    const state = await setAudioInput({ ...settings, resetFeedback });
    if (state) setAudioInputState(state);
  };

  const changeAudioInput = (update: Partial<AudioInputSettings>) => {
    if (!draft) return;
    const next: AudioInputSettings = {
      ...defaultAudioInput(),
      ...(draft.audioInput ?? {}),
      ...update,
      enabled: true,
    };
    onDraftChange({ ...draft, audioInput: next, updatedAt: Date.now() });
    void applyAudioInput(next);
  };

  const addAudioInput = () => {
    if (!draft) return;
    const next = { ...defaultAudioInput(), enabled: true };
    onDraftChange({ ...draft, audioInput: next, updatedAt: Date.now() });
    void applyAudioInput(next, true);
  };

  const removeAudioInput = () => {
    if (!draft) return;
    const next = { ...(draft.audioInput ?? defaultAudioInput()), enabled: false };
    onDraftChange({ ...draft, audioInput: next, updatedAt: Date.now() });
    setAudioInputState(null);
    void applyAudioInput(next);
  };

  const resetAudioFeedback = () => {
    const current = { ...defaultAudioInput(), ...(draft?.audioInput ?? {}), enabled: true, muted: false };
    if (draft) onDraftChange({ ...draft, audioInput: current, updatedAt: Date.now() });
    void applyAudioInput(current, true);
  };

  const keepAudioInputMuted = () => {
    const current = { ...defaultAudioInput(), ...(draft?.audioInput ?? {}), enabled: true, muted: true };
    if (draft) onDraftChange({ ...draft, audioInput: current, updatedAt: Date.now() });
    void applyAudioInput(current, true);
  };

  const disableAudioFeedbackProtection = () => {
    const current = {
      ...defaultAudioInput(),
      ...(draft?.audioInput ?? {}),
      enabled: true,
      feedbackProtection: false,
      muted: false,
    };
    if (draft) onDraftChange({ ...draft, audioInput: current, updatedAt: Date.now() });
    void applyAudioInput(current, true);
  };

  useEffect(() => {
    if (!activePreset?.audioInput?.enabled) {
      setAudioInputState(null);
      return;
    }
    let cancelled = false;
    const tick = async () => {
      const state = await getAudioInputState();
      if (!cancelled) setAudioInputState(state);
    };
    void tick();
    const timer = window.setInterval(() => void tick(), 500);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [activePreset?.audioInput?.enabled, getAudioInputState]);

  // Assignments: MIDI de hardware move o controle de tela e o parâmetro mapeado (Fase 4.2).
  useEffect(() => {
    const unsubscribe = subscribeMidiLearn((event) => {
      // CC7/CC10 globais do Concert Settings (Fase 2.4).
      if (event.kind === 'cc' && event.number === 7 && concertSettings?.midi.cc7ControlsVolume) {
        const volumeDb = event.value <= 0 ? -60 : Math.max(-60, 20 * Math.log10(event.value / 127));
        for (const plugin of loadedPlugins) {
          if (plugin.layerId) void setVstLayerMix(plugin.layerId, { volumeDb });
        }
      }
      if (event.kind === 'cc' && event.number === 10 && concertSettings?.midi.cc10ControlsPan) {
        const pan = (event.value / 127) * 2 - 1;
        for (const plugin of loadedPlugins) {
          if (plugin.layerId) void setVstLayerMix(plugin.layerId, { pan });
        }
      }

      const preset = draftRef.current ?? currentPresetRef.current;
      for (const element of preset?.layout.elements ?? []) {
        const binding = element.midiCommand;
        if (!binding) continue;
        if (element.midiPort && event.deviceId && element.midiPort !== event.deviceId) continue;
        if ((binding.channel ?? 0) !== event.channel) continue;

        const min = element.minValue ?? 0;
        const max = element.maxValue ?? 1;
        const applyValue = (normalized: number) => {
          const norm = Math.max(0, Math.min(1, normalized));
          const value = min + norm * (max - min);
          setLiveValues((previous) => ({ ...previous, [element.id]: value }));
          // Mesmo destino do mouse (StageControl.sendValue): parâmetro por dono
          // (layer/Master do Patch/Aux), caminho antigo, send e volume master.
          hardwareRouteRef.current(element, value, norm);
        };

        if (binding.type === 'cc' && event.kind === 'cc' && binding.controllerNumber === event.number) {
          const hardwareNorm = event.value / 127;
          const mode = element.respondToHardwareMove ?? 'jump';
          const live = liveValuesRef.current[element.id];
          const currentNorm = live !== undefined
            ? (live - min) / Math.max(max - min, Number.EPSILON)
            : (element.value ?? 0.5);
          const state = hardwareStateRef.current.get(element.id) ?? {};

          if (mode === 'relative') {
            const last = state.lastRaw ?? event.value;
            applyValue(currentNorm + (event.value - last) / 127);
          } else if (mode === 'pickup') {
            let picked = state.picked === true;
            if (!picked) {
              const target = currentNorm * 127;
              const crossed = state.lastRaw !== undefined
                && ((state.lastRaw < target && event.value >= target)
                  || (state.lastRaw > target && event.value <= target));
              if (Math.abs(event.value - target) < 4 || crossed) {
                picked = true;
                applyValue(hardwareNorm);
              }
            } else {
              applyValue(hardwareNorm);
            }
            state.picked = picked;
          } else {
            applyValue(hardwareNorm);
          }

          state.lastRaw = event.value;
          hardwareStateRef.current.set(element.id, state);
        } else if (binding.type === 'note' && event.kind === 'note' && binding.controllerNumber === event.number) {
          applyValue(event.value > 0 ? 1 : 0);
        } else if (binding.type === 'pc' && event.kind === 'pc' && binding.programNumber === event.number) {
          applyValue(1);
        } else if (binding.type === 'pitch' && event.kind === 'pitch') {
          applyValue(event.value / 16383);
        } else if (binding.type === 'aftertouch' && event.kind === 'aftertouch') {
          if (!binding.controllerNumber || binding.controllerNumber === event.number) {
            applyValue(event.value / 127);
          }
        }
      }

      const set = preset?.setId ? sets.find((item) => item.id === preset.setId) : undefined;
      const inScope = (mapping: ConcertMapping) =>
        mapping.patchId
          ? mapping.patchId === preset?.id
          : mapping.setId
            ? mapping.setId === set?.id
            : true;

      // Ações mapeáveis (Fase 4.7): o nível mais específico vence a mesma origem.
      const actions = new Map<string, { mapping: ConcertMapping; specificity: number }>();
      for (const mapping of mappings) {
        if (!mapping.action || !inScope(mapping)) continue;
        const key = mappingSourceKey(mapping.source);
        const specificity = mapping.patchId ? 0 : mapping.setId ? 1 : 2;
        const current = actions.get(key);
        if (!current || specificity < current.specificity) actions.set(key, { mapping, specificity });
      }
      for (const { mapping } of actions.values()) {
        if (matchesMappingSource(mapping.source, event)) {
          executeActionRef.current(mapping.action as MappableAction);
        }
      }

      // Mappings direto para parâmetro, sem controle de tela (Fase 4.6).
      const eventNormalized =
        event.kind === 'cc' || event.kind === 'aftertouch'
          ? event.value / 127
          : event.kind === 'pitch'
            ? event.value / 16383
            : event.value > 0
              ? 1
              : 0;
      for (const mapping of mappings) {
        if (mapping.action || mapping.elementId || !inScope(mapping)) continue;
        if (!matchesMappingSource(mapping.source, event)) continue;
        const pluginPath = mapping.pluginPath
          ?? preset?.plugins?.find((assignment) => assignment.pluginId === mapping.pluginId)?.path;
        if ((!pluginPath && !mapping.paramOwner) || !mapping.parameterId) continue;
        const mappingMin = mapping.mappingMin ?? 0;
        const mappingMax = mapping.mappingMax ?? 1;
        // Inserts de efeito guardam o dono (layer/patch/aux) e o slot; o
        // instrumento do layer continua sendo endereçado pelo caminho.
        onSetVstParameter(
          mapping.paramOwner ?? pluginPath ?? '',
          mapping.parameterId,
          mappingMin + eventNormalized * (mappingMax - mappingMin),
          mapping.paramSlot
        );
      }
    });
    return unsubscribe;
  }, [subscribeMidiLearn, onSetVstParameter, mappings, sets, concertSettings?.midi.cc7ControlsVolume, concertSettings?.midi.cc10ControlsPan, loadedPlugins, setVstLayerMix]);

  // Learn de parâmetro por clique (Fase 4.3).
  useEffect(() => {
    setParameterLearnHandler((elementId, pluginPath, parameterId) => {
      const current = draftRef.current;
      if (!current) return;
      const next: Preset = {
        ...current,
        layout: {
          ...current.layout,
          elements: current.layout.elements.map((element) =>
            element.id === elementId
              ? { ...element, pluginPath, pluginId: undefined, parameterId }
              : element
          ),
        },
        updatedAt: Date.now(),
      };
      draftRef.current = next;
      onDraftChange(next);
      setActionNotice('Parâmetro mapeado');
    });
    return () => setParameterLearnHandler(null);
  }, [onDraftChange]);

  // Don't pass thru: bloqueia no motor as mensagens usadas só como assignment (Fase 4.5).
  useEffect(() => {
    const blocked = [];
    const preset = draft ?? currentPreset;
    const set = preset?.setId ? sets.find((item) => item.id === preset.setId) : undefined;
    for (const element of preset?.layout.elements ?? []) {
      const binding = element.midiCommand;
      if (!binding || passesMidiThru(element)) continue;
      const number = binding.type === 'cc'
        ? binding.controllerNumber ?? 0
        : binding.type === 'note'
          ? binding.controllerNumber ?? element.noteNumber ?? 60
          : binding.type === 'pc'
            ? binding.programNumber ?? 0
            : 0;
      blocked.push({ type: binding.type, channel: binding.channel ?? 0, number });
    }
    for (const mapping of mappings) {
      if (mapping.midiThru !== false) continue;
      const inScope = mapping.patchId
        ? mapping.patchId === preset?.id
        : mapping.setId
          ? mapping.setId === set?.id
          : true;
      if (!inScope) continue;
      const binding = mapping.source;
      const number = binding.type === 'cc'
        ? binding.controllerNumber ?? 0
        : binding.type === 'note'
          ? binding.controllerNumber ?? 60
          : binding.type === 'pc'
            ? binding.programNumber ?? 0
            : 0;
      blocked.push({ type: binding.type, channel: binding.channel ?? 0, number });
    }
    void setMidiThruBlocked(blocked);
  }, [draft, currentPreset, sets, mappings, setMidiThruBlocked]);

  useEffect(() => {
    setLiveValues({});
    hardwareStateRef.current.clear();
  }, [currentPreset?.id, draft?.id]);

  // Ao carregar um patch, posiciona os knobs mapeados no valor real do parâmetro.
  useEffect(() => {
    const preset = currentPreset;
    if (!preset) return;
    const mapped = preset.layout.elements.filter((element) => element.paramOwner && element.parameterId);
    if (mapped.length === 0) return;
    let cancelled = false;
    void (async () => {
      const updates: Record<string, number> = {};
      for (const element of mapped) {
        // CC de timbre MIDI externo: o aparelho não informa o valor; o knob fica onde está.
        if (element.paramSlot === undefined && ctx.findExternalMidiLayer(element.paramOwner as string)) continue;
        const parameters = await getVstParameters(element.paramOwner as string, element.paramSlot);
        if (cancelled) return;
        const parameter = parameters.find((item) => String(item.index) === element.parameterId);
        if (!parameter) continue;
        const mappingMin = element.mappingMin ?? 0;
        const mappingMax = element.mappingMax ?? 1;
        const span = Math.max(mappingMax - mappingMin, Number.EPSILON);
        const norm = Math.max(0, Math.min(1, (parameter.value - mappingMin) / span));
        const min = element.minValue ?? 0;
        const max = element.maxValue ?? 1;
        updates[element.id] = min + norm * (max - min);
      }
      if (!cancelled && Object.keys(updates).length > 0) {
        setLiveValues((previous) => ({ ...previous, ...updates }));
      }
    })();
    return () => { cancelled = true; };
  }, [currentPreset?.id, currentPreset?.updatedAt, getVstParameters]);

  useEffect(() => {
    if (!actionNotice) return;
    const timer = window.setTimeout(() => setActionNotice(''), 2500);
    return () => window.clearTimeout(timer);
  }, [actionNotice]);

  // Relógio do host e metrônomo (Fase 6.2).
  useEffect(() => {
    const signature = concertSettings?.timeSignature ?? { numerator: 4, denominator: 4 };
    void setHostClock(appStatus.tempo, signature.numerator, signature.denominator, appStatus.isPlaying);
  }, [appStatus.tempo, appStatus.isPlaying, concertSettings?.timeSignature, setHostClock]);

  useEffect(() => {
    if (!concertSettings) return;
    void setMetronome(
      concertSettings.metronome.enabled,
      concertSettings.metronome.volumeDb,
      concertSettings.metronome.accentFirstBeat
    );
  }, [concertSettings?.metronome, setMetronome]);

  // Volume do master do concert (fader Volume do Layout).
  useEffect(() => {
    if (!concertSettings) return;
    void setVstMasterMix({ volumeDb: concertSettings.masterVolumeDb ?? 0 });
  }, [concertSettings?.masterVolumeDb, setVstMasterMix]);

  // No Layout, o "Salvar" do menu (Ctrl+S) salva o patch em edição.
  const hasDraft = draft !== null;
  useEffect(() => {
    if (mode !== 'layout' || !hasDraft) {
      setPatchSaveHandler(null);
      return;
    }
    setPatchSaveHandler(() => {
      onSaveDraft();
      return true;
    });
    return () => setPatchSaveHandler(null);
  }, [mode, hasDraft, onSaveDraft, setPatchSaveHandler]);

  useEffect(() => {
    if (!concertSettings) return;
    void setPanLaw(concertSettings.channelStrips.panLaw, concertSettings.channelStrips.panLawCompensated);
  }, [concertSettings?.channelStrips, setPanLaw]);

  useEffect(() => {
    void getPlaybackState().then((state) => { if (state) setPlaybackState(state); });
  }, [getPlaybackState]);

  useEffect(() => {
    if (!playbackState?.playing) return;
    const timer = window.setInterval(() => {
      void getPlaybackState().then((state) => { if (state) setPlaybackState(state); });
    }, 500);
    return () => window.clearInterval(timer);
  }, [playbackState?.playing, getPlaybackState]);

  const baseElements = useMemo(() => (draft ?? currentPreset)?.layout.elements ?? [], [draft, currentPreset]);
  const draftPatchSends = useMemo(
    () => (draft ?? currentPreset)?.master?.sends ?? defaultPatchSends(),
    [draft, currentPreset]
  );
  const displayElements = useMemo(
    () =>
      baseElements.map((element) => {
        const live = liveValues[element.id];
        const value = element.patchSendAux
          ? draftPatchSends[element.patchSendAux - 1] ?? SEND_OFF_DB
          : live;
        return value !== undefined ? { ...element, value } : element;
      }),
    [baseElements, draftPatchSends, liveValues]
  );

  /**
   * No Edit, o canvas abre rolado até o teclado. Usa o teclado mais abaixo do
   * layout (o principal costuma ficar na parte inferior da tela).
   */
  const editFocusElement = useMemo(() => {
    if (mode !== 'edit') return null;
    const keyboards = displayElements.filter((element) => element.type === 'keyboard');
    if (keyboards.length === 0) return null;
    return keyboards.reduce((lowest, element) => (element.y > lowest.y ? element : lowest));
  }, [displayElements, mode]);
  const performElements = useMemo(() => {
    const sends = currentPreset?.master?.sends ?? defaultPatchSends();
    return (currentPreset?.layout.elements ?? []).map((element) => {
      const live = liveValues[element.id];
      const value = element.patchSendAux ? sends[element.patchSendAux - 1] ?? SEND_OFF_DB : live;
      return value !== undefined ? { ...element, value } : element;
    });
  }, [currentPreset, liveValues]);
  const performResetValues = useMemo(() => {
    const values = new Map<string, number>();
    const sends = currentPreset?.master?.sends ?? defaultPatchSends();
    for (const element of currentPreset?.layout.elements ?? []) {
      values.set(
        element.id,
        element.patchSendAux ? sends[element.patchSendAux - 1] ?? SEND_OFF_DB : element.value ?? 0.5
      );
    }
    return values;
  }, [currentPreset]);
  const selectedElement = useMemo(
    () => (draft ?? currentPreset)?.layout.elements.find((element) => element.id === selectedId) ?? null,
    [draft, currentPreset, selectedId]
  );

  // Mantém a seleção múltipla coerente com o elemento principal escolhido pelo app.
  useEffect(() => {
    const validIds = new Set((draft ?? currentPreset)?.layout.elements.map((element) => element.id) ?? []);
    const current = multiSelectedRef.current;
    if (!selectedId) {
      if (current.length > 0) {
        multiSelectedRef.current = [];
        setMultiSelectedIds([]);
      }
      return;
    }
    const valid = current.filter((id) => validIds.has(id));
    if (valid.length === 0) {
      multiSelectedRef.current = [selectedId];
      setMultiSelectedIds([selectedId]);
      return;
    }
    if (!valid.includes(selectedId)) {
      const next = [selectedId, ...valid];
      multiSelectedRef.current = next;
      setMultiSelectedIds(next);
      return;
    }
    if (valid.length !== current.length) {
      multiSelectedRef.current = valid;
      setMultiSelectedIds(valid);
    }
  }, [selectedId, draft, currentPreset]);
  /** Aux ligado ao knob de send selecionado (abre a aba Aux do painel). */
  const selectedSendAux = selectedElement?.patchSendAux ?? null;

  const addLayer = async (plugin: VstPluginInfo) => {
    if (!draft) return false;
    if (plugin.id === 'preseter.sampler') return createEmptySamplerLayer();
    const layerId = `layer_${typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`}`;
    const loaded = await loadVstPlugin(plugin.path, layerId, 0, 127);
    if (!loaded) {
      onError(`Não foi possível carregar o instrumento "${plugin.name}".`);
      return false;
    }
    const assignment: PresetPluginAssignment = {
      pluginId: plugin.id,
      layerId,
      name: plugin.name,
      path: plugin.path,
      role: 'instrument',
      minNote: 0,
      maxNote: 127,
      patchSendDb: 0,
    };
    onDraftChange({ ...draft, plugins: [...(draft.plugins ?? []), assignment], updatedAt: Date.now() });
    setFocusLayerId(layerId);
    onError('');
    return true;
  };

  /** Cria um layer de sampler vazio e abre a janela, sem pedir arquivo. */
  const createEmptySamplerLayer = async (): Promise<boolean> => {
    const base = draft ?? currentPreset;
    if (!base) return false;
    const layerId = `layer_${typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`}`;
    const assignment: PresetPluginAssignment = {
      pluginId: 'preseter.sampler',
      layerId,
      name: 'Preseter Sampler',
      path: 'preseter.sampler',
      role: 'instrument',
      sourceKind: 'sampler',
      samplePath: '',
      sampler: { loop: true, polyphony: 64 },
      minNote: 0,
      maxNote: 127,
      patchSendDb: 0,
    };
    // O layer precisa existir no engine mesmo sem sample: inserts e o próprio
    // samplerReload dependem dele.
    const loaded = await loadVstPlugin('preseter.sampler', layerId, 0, 127, false, {
      samplePath: '',
      loop: true,
      polyphony: 64,
    });
    if (!loaded) {
      onError('Não foi possível criar o layer de sampler.');
      return false;
    }
    onDraftChange({
      ...base,
      plugins: [...(base.plugins ?? []), assignment],
      updatedAt: Date.now(),
    });
    setFocusLayerId(layerId);
    setSamplerWindowLayerId(layerId);
    onError('');
    return true;
  };

  /** Carrega um SF2/SFZ no sampler nativo e cria o layer no patch. */
  const addSamplerLayer = async (filePath: string) => {
    if (!draft) return false;
    const layerId = `layer_${typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`}`;
    const loaded = await loadVstPlugin('preseter.sampler', layerId, 0, 127, false, {
      samplePath: filePath,
      loop: true,
      polyphony: 64,
    });
    if (!loaded) {
      onError('Não foi possível carregar o sample. Veja se o arquivo e os samples existem.');
      return false;
    }
    const assignment: PresetPluginAssignment = {
      pluginId: 'preseter.sampler',
      layerId,
      name: loaded.name || 'Preseter Sampler',
      path: 'preseter.sampler',
      role: 'instrument',
      sourceKind: 'sampler',
      samplePath: filePath,
      sampler: { loop: true, polyphony: 64 },
      minNote: 0,
      maxNote: 127,
      patchSendDb: 0,
    };
    onDraftChange({ ...draft, plugins: [...(draft.plugins ?? []), assignment], updatedAt: Date.now() });
    setFocusLayerId(layerId);
    onError('');
    return true;
  };

  /** Abre o editor para criar um timbre MIDI externo no patch. */
  const openNewExternalMidi = () => {
    if (!draft) {
      onError('Edite ou crie um patch para adicionar um timbre MIDI externo.');
      return;
    }
    setExternalMidiEditor({ layerId: null, name: 'MIDI externo', config: null });
  };

  /** Abre o editor de um timbre MIDI externo já existente. */
  const openEditExternalMidi = (layerId: string) => {
    if (!draft) return;
    const assignment = (draft.plugins ?? []).find(
      (item, index) => (item.layerId ?? `${draft.id}:layer:${index}`) === layerId
    );
    if (!assignment?.externalMidi) return;
    setExternalMidiEditor({
      layerId,
      name: assignment.name,
      config: assignment.externalMidi,
    });
  };

  /** Atualiza os valores dos controles de um timbre MIDI externo. */
  const updateExternalMidi = (layerId: string, config: ExternalMidiConfig) => {
    if (!draft) return;
    onDraftChange({
      ...draft,
      plugins: (draft.plugins ?? []).map((item, index) =>
        (item.layerId ?? `${draft.id}:layer:${index}`) === layerId
          ? { ...item, externalMidi: config }
          : item
      ),
      updatedAt: Date.now(),
    });
  };

  /** Salva o timbre MIDI externo (novo ou existente) no patch. */
  const saveExternalMidi = (name: string, config: ExternalMidiConfig) => {
    if (!draft || !externalMidiEditor) return;

    if (externalMidiEditor.layerId) {
      const layerId = externalMidiEditor.layerId;
      onDraftChange({
        ...draft,
        plugins: (draft.plugins ?? []).map((item, index) =>
          (item.layerId ?? `${draft.id}:layer:${index}`) === layerId
            ? { ...item, name, externalMidi: config }
            : item
        ),
        updatedAt: Date.now(),
      });
    } else {
      const layerId = `layer_${typeof crypto !== 'undefined' && 'randomUUID' in crypto
        ? crypto.randomUUID()
        : `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`}`;
      const assignment: PresetPluginAssignment = {
        pluginId: `external-midi:${layerId}`,
        layerId,
        name,
        path: '',
        role: 'instrument',
        minNote: 0,
        maxNote: 127,
        patchSendDb: 0,
        externalMidi: config,
      };
      onDraftChange({
        ...draft,
        plugins: [...(draft.plugins ?? []), assignment],
        updatedAt: Date.now(),
      });
      setFocusLayerId(layerId);
    }

    setExternalMidiEditor(null);
    onError('');
    // Feedback imediato: envia o programa e os valores escolhidos.
    void applyExternalMidiConfig(config);
  };

  // Template "MIDI externo": entra no patch e abre o editor uma única vez.
  useEffect(() => {
    if (!externalMidiSetupPending) return;
    if (!draft) {
      const patch = currentPreset ?? presets[0];
      if (!patch) return;
      onEditPreset(patch);
      return;
    }
    clearExternalMidiSetup();
    openNewExternalMidi();
  }, [externalMidiSetupPending, draft, currentPreset, presets, onEditPreset, clearExternalMidiSetup]);

  /** Cria um layer novo dividindo o range do layer base em grave/agudo. */
  const addSplitLayer = async (
    plugin: VstPluginInfo,
    options: { baseLayerId: string; splitNote: number; keep: 'low' | 'high' }
  ): Promise<boolean> => {
    if (!draft) return false;
    const plugins = draft.plugins ?? [];
    const baseIndex = plugins.findIndex(
      (item, index) => (item.layerId ?? `${draft.id}:layer:${index}`) === options.baseLayerId
    );
    if (baseIndex < 0) {
      onError('Layer base não encontrado para o split.');
      return false;
    }
    const base = plugins[baseIndex];
    const baseMin = base.minNote ?? 0;
    const baseMax = base.maxNote ?? 127;
    if (baseMax - baseMin < 1) {
      onError('O layer base precisa ter pelo menos duas notas para criar um split.');
      return false;
    }
    const cut = Math.max(baseMin + 1, Math.min(baseMax, Math.round(options.splitNote)));
    const nextBaseMin = options.keep === 'low' ? baseMin : cut;
    const nextBaseMax = options.keep === 'low' ? cut - 1 : baseMax;
    const newMin = options.keep === 'low' ? cut : baseMin;
    const newMax = options.keep === 'low' ? baseMax : cut - 1;

    const layerId = `layer_${typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`}`;
    const loaded = await loadVstPlugin(plugin.path, layerId, newMin, newMax);
    if (!loaded) {
      onError(`Não foi possível carregar o instrumento "${plugin.name}" para o split.`);
      return false;
    }

    const rangeChanged = await setVstLayerRange(options.baseLayerId, nextBaseMin, nextBaseMax);
    if (!rangeChanged) {
      await unloadVstPlugin(layerId);
      onError(`Não foi possível ajustar o range do layer "${base.name}".`);
      return false;
    }

    const assignment: PresetPluginAssignment = {
      pluginId: plugin.id,
      layerId,
      name: plugin.name,
      path: plugin.path,
      role: 'instrument',
      minNote: newMin,
      maxNote: newMax,
      patchSendDb: 0,
    };
    onDraftChange({
      ...draft,
      plugins: plugins.map((item, index) =>
        index === baseIndex ? { ...item, minNote: nextBaseMin, maxNote: nextBaseMax } : item
      ).concat(assignment),
      updatedAt: Date.now(),
    });
    setFocusLayerId(layerId);
    onError('');
    return true;
  };

  /** Learn da nota de corte do split: repassa a próxima nota MIDI pressionada. */
  const learnSplitNote = useCallback((listener: (note: number) => void) => {
    return subscribeMidiLearn((event) => {
      if (event.kind === 'note' && event.value > 0) listener(event.number);
    });
  }, [subscribeMidiLearn]);

  /** Localiza o plugin escaneado que originou um preset da biblioteca. */
  const findPresetPlugin = (preset: VstPreset): VstPluginInfo | null =>
    scannedPlugins.find(
      (item) =>
        item.id === preset.pluginId ||
        item.path === preset.pluginPath ||
        item.name === preset.pluginName
    ) ?? (nativeInstrumentEntry(preset.pluginId) as VstPluginInfo | null);

  /**
   * Preseter Sound: troca a cadeia de efeitos do strip pela do som (com os
   * presets do catálogo) e aplica os envios de Reverb/Delay quando o Aux do
   * concert tem efeito. Devolve o que deve ser gravado no layer do patch.
   */
  const loadSoundChain = async (
    layerId: string,
    preset: VstPreset,
    previous: Insert[] = []
  ): Promise<Pick<PresetPluginAssignment, 'inserts' | 'sends' | 'programIndex'>> => {
    const result: Pick<PresetPluginAssignment, 'inserts' | 'sends' | 'programIndex'> = {};
    if (preset.source !== 'native' && preset.source !== 'sound') return result;
    if (preset.programIndex !== undefined) result.programIndex = preset.programIndex;
    if (preset.source !== 'sound') return result;

    for (const insert of previous) {
      await window.electronAPI.vstInsertRemove(layerId, insert.slot).catch(() => undefined);
    }
    const inserts: Insert[] = [];
    for (const ref of preset.effects ?? []) {
      if (inserts.length >= 4) break;
      const wanted = findEffect(ref.effect);
      const plugin = wanted
        ? scannedPlugins.find((item) => !item.isInstrument && findEffect(item.path || item.name)?.id === wanted.id)
        : undefined;
      if (!plugin) continue;
      const slot = inserts.length;
      try {
        await window.electronAPI.vstInsertSet(layerId, slot, plugin.path, false);
      } catch {
        continue;
      }
      for (const { index, value } of effectPresetValues(plugin.path, ref.preset)) {
        await window.electronAPI.vstSetParam(layerId, String(index), value, slot).catch(() => false);
      }
      inserts.push({
        slot,
        pluginId: plugin.id,
        name: plugin.name,
        path: plugin.path,
        bypass: false,
        ...(ref.preset ? { presetId: ref.preset } : {}),
      });
    }
    result.inserts = inserts;

    // Send para Aux vazio somaria sinal seco: só envia se o Aux tem efeito.
    const auxBuses = concertSettings?.buses.aux ?? [];
    const levels = [preset.sends?.reverb, preset.sends?.delay];
    if (levels.some((level, index) => level !== undefined && (auxBuses[index]?.inserts?.length ?? 0) > 0)) {
      const sends = Array.from({ length: MAX_AUX_BUSES }, () => SEND_OFF_DB);
      for (const [index, level] of levels.entries()) {
        if (level === undefined || (auxBuses[index]?.inserts?.length ?? 0) === 0) continue;
        sends[index] = level;
        await setVstSend(layerId, index + 1, level);
      }
      result.sends = sends;
    }
    return result;
  };

  /** Mensagem extra quando o som pronto não achou algum efeito. */
  const soundNotice = (preset: VstPreset, chain: Pick<PresetPluginAssignment, 'inserts'>): string => {
    if (preset.source !== 'sound') return '';
    const missing = (preset.effects?.length ?? 0) - (chain.inserts?.length ?? 0);
    return missing > 0 ? ` ${missing} efeito(s) não encontrado(s): reescaneie os plugins.` : '';
  };

  /** Carrega um preset criando um timbre novo. */
  const performPresetLoad = async (
    preset: VstPreset,
    patch: Preset
  ): Promise<PresetLoadResult> => {
    const plugin = findPresetPlugin(preset);
    if (!plugin) {
      return { ok: false, message: `Plugin "${preset.pluginName}" não encontrado. Reescaneie os VSTs.` };
    }

    const layerId = `layer_${typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`}`;
    const loaded = await loadVstPlugin(plugin.path, layerId, 0, 127);
    if (!loaded) {
      return { ok: false, message: `Não foi possível carregar "${plugin.name}".` };
    }

    try {
      const applied = await window.electronAPI.vstPresetApply(preset.id, layerId);
      if (!applied) throw new Error('O plugin não confirmou a aplicação do preset.');
    } catch (error) {
      await unloadVstPlugin(layerId);
      return {
        ok: false,
        message: error instanceof Error ? error.message : 'Falha ao aplicar o preset.',
      };
    }
    const chain = await loadSoundChain(layerId, preset);

    const assignment: PresetPluginAssignment = {
      pluginId: plugin.id,
      layerId,
      name: plugin.name,
      path: plugin.path,
      role: 'instrument',
      minNote: 0,
      maxNote: 127,
      patchSendDb: 0,
      ...chain,
    };
    const next: Preset = {
      ...patch,
      plugins: [...(patch.plugins ?? []), assignment],
      updatedAt: Date.now(),
    };
    draftRef.current = next;
    onDraftChange(next);
    setFocusLayerId(layerId);
    if (mode !== 'edit') onModeChange('edit');
    return { ok: true, message: `Preset "${preset.name}" carregado.${soundNotice(preset, chain)}` };
  };

  const loadPresetAsNewStrip = (preset: VstPreset): Promise<PresetLoadResult> => {
    if (draft) return performPresetLoad(preset, draft);
    return new Promise((resolve) => {
      pendingPresetRef.current = { preset, resolve };
      onNewPatch();
    });
  };

  const applyPresetToSelected = async (
    preset: VstPreset,
    options: { replacePlugin?: boolean } = {}
  ): Promise<PresetLoadResult> => {
    if (!selectedLayerId) {
      return { ok: false, message: 'Selecione um timbre para aplicar o preset.' };
    }
    if (!draft) {
      return { ok: false, message: 'Abra um patch antes de aplicar o preset.' };
    }
    if (!selectedLoadedPlugin) {
      return { ok: false, message: 'Aguarde o plugin do timbre terminar de carregar.' };
    }

    const samePlugin =
      preset.pluginId === selectedLoadedPlugin.id ||
      (!!preset.pluginPath && preset.pluginPath === selectedLoadedPlugin.path);

    if (!samePlugin) {
      if (!options.replacePlugin) {
        return {
          ok: false,
          message: `O preset "${preset.name}" usa outro VST. Confirme a substituição do instrumento do strip.`,
        };
      }
      const plugin = findPresetPlugin(preset);
      if (!plugin) {
        return {
          ok: false,
          message: `Plugin "${preset.pluginName}" não encontrado. Reescaneie os VSTs.`,
        };
      }
      const assignment = (draft.plugins ?? []).find(
        (item, index) => (item.layerId ?? `${draft.id}:layer:${index}`) === selectedLayerId
      );
      if (!assignment) {
        return { ok: false, message: 'Timbre não encontrado no patch.' };
      }
      const replaced = await replaceLayer(assignment, selectedLayerId, plugin);
      if (!replaced) {
        return { ok: false, message: 'Não foi possível substituir o VST do timbre.' };
      }
    }

    try {
      const applied = await window.electronAPI.vstPresetApply(preset.id, selectedLayerId);
      if (!applied) {
        return { ok: false, message: 'O preset não pôde ser aplicado.' };
      }
      // Nativos guardam o programa no patch; o Preseter Sound troca também os
      // efeitos e os envios do strip.
      const current = draftRef.current;
      const currentAssignment = current?.plugins?.find(
        (item, index) => (item.layerId ?? `${current.id}:layer:${index}`) === selectedLayerId
      );
      const chain = await loadSoundChain(selectedLayerId, preset, currentAssignment?.inserts ?? []);
      if (current && Object.keys(chain).length > 0) {
        const next: Preset = {
          ...current,
          plugins: (current.plugins ?? []).map((item, index) =>
            (item.layerId ?? `${current.id}:layer:${index}`) === selectedLayerId ? { ...item, ...chain } : item
          ),
          updatedAt: Date.now(),
        };
        draftRef.current = next;
        onDraftChange(next);
      }
      return {
        ok: true,
        message: (samePlugin
          ? `Preset "${preset.name}" aplicado.`
          : `VST substituído e preset "${preset.name}" aplicado.`) + soundNotice(preset, chain),
      };
    } catch (error) {
      return {
        ok: false,
        message: error instanceof Error ? error.message : 'Falha ao aplicar o preset.',
      };
    }
  };

  useEffect(() => {
    if (!draft || !pendingPresetRef.current) return;
    const pending = pendingPresetRef.current;
    pendingPresetRef.current = null;
    void performPresetLoad(pending.preset, draft).then((result) => pending.resolve(result));
  }, [draft]);

  const removeLayer = async (assignment: PresetPluginAssignment, layerId: string) => {
    if (!draft) return;
    // Timbre MIDI externo não tem plugin no motor: remove só do patch.
    if (!assignment.externalMidi) {
      const removed = await unloadVstPlugin(layerId);
      if (!removed) {
        onError(`Não foi possível remover o layer "${assignment.name}".`);
        return;
      }
    }
    onDraftChange({
      ...draft,
      plugins: (draft.plugins ?? []).filter((plugin) => plugin.layerId !== layerId),
      vstStates: Object.fromEntries(
        Object.entries(draft.vstStates).filter(
          ([key]) => key !== layerId && key !== `loaded_${layerId}` && !key.startsWith(`insert_${layerId}_`)
        )
      ),
      updatedAt: Date.now(),
    });
    onError('');
  };
  const copyLayer = async (assignment: PresetPluginAssignment, sourceLayerId: string) => {
    if (!draft) return false;
    const layerId = `layer_${typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`}`;
    const loaded = await loadVstPlugin(
      assignment.path,
      layerId,
      assignment.minNote ?? 0,
      assignment.maxNote ?? 127
    );
    if (!loaded) {
      onError(`Não foi possível copiar o instrumento "${assignment.name}".`);
      return false;
    }
    try {
      const state = await readLoadedState(sourceLayerId);
      if (state) {
        const stateApplied = await window.electronAPI.vstSetState(layerId, state);
        if (!stateApplied) throw new Error('O engine não confirmou a cópia dos parâmetros.');
      }
      const mixApplied = await setVstLayerMix(layerId, assignment.mix ?? {});
      if (!mixApplied) throw new Error('O engine não confirmou a cópia dos controles de mixagem.');
      await setVstLayerOutput(layerId, assignment.output ?? 1);
      await setVstLayerPatchSend(layerId, assignment.patchSendDb ?? 0);
      await window.electronAPI.vstSetLayerVelocity(
        layerId,
        assignment.velocityMin ?? 1,
        assignment.velocityMax ?? 127
      );
      for (let aux = 1; aux <= MAX_AUX_BUSES; aux += 1) {
        await setVstSend(layerId, aux, assignment.sends?.[aux - 1] ?? SEND_OFF_DB);
      }
      const inserts = [...(assignment.inserts ?? [])].sort((a, b) => a.slot - b.slot);
      for (const insert of inserts) {
        await window.electronAPI.vstInsertSet(layerId, insert.slot, insert.path, insert.bypass);
        const insertState = await window.electronAPI.vstInsertStateGet(sourceLayerId, insert.slot);
        if (insertState) await window.electronAPI.vstInsertStateSet(layerId, insert.slot, insertState.data);
      }
      const copy: PresetPluginAssignment = { ...assignment, layerId, inserts };
      onDraftChange({ ...draft, plugins: [...(draft.plugins ?? []), copy], updatedAt: Date.now() });
      onError('');
      return true;
    } catch (cause) {
      await unloadVstPlugin(layerId);
      onError(`Falha ao copiar "${assignment.name}": ${cause instanceof Error ? cause.message : String(cause)}`);
      return false;
    }
  };
  /** Lê o estado sem travar em plugins LV2 (setBfree) ou demorados. */
  const readLoadedState = async (layerId: string) => {
    const current = loadedPlugins.find((item) => item.layerId === layerId);
    if (current?.format === 'LV2') return null;
    try {
      return await Promise.race([
        window.electronAPI.vstGetState(layerId),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 2000)),
      ]);
    } catch {
      return null;
    }
  };

  /** Troca o VST de um layer mantendo o mesmo strip, mixagem, key range e inserts. */
  const replaceLayer = async (
    assignment: PresetPluginAssignment,
    layerId: string,
    plugin: VstPluginInfo
  ): Promise<boolean> => {
    if (!draft) return false;
    const minNote = assignment.minNote ?? 0;
    const maxNote = assignment.maxNote ?? 127;
    const oldPluginId = assignment.pluginId;
    const oldState = await readLoadedState(layerId);
    const insertStates: { slot: number; data: string }[] = [];
    for (const insert of assignment.inserts ?? []) {
      const state = await window.electronAPI.vstInsertStateGet(layerId, insert.slot);
      if (state?.data) insertStates.push({ slot: insert.slot, data: state.data });
    }

    /** Devolve ao layer novo a mixagem, as saídas, os envios e os inserts do antigo. */
    const restoreStrip = async () => {
      await setVstLayerMix(layerId, assignment.mix ?? {});
      await setVstLayerOutput(layerId, assignment.output ?? 1);
      await setVstLayerPatchSend(layerId, assignment.patchSendDb ?? 0);
      await window.electronAPI.vstSetLayerVelocity(
        layerId,
        assignment.velocityMin ?? 1,
        assignment.velocityMax ?? 127
      );
      for (let aux = 1; aux <= MAX_AUX_BUSES; aux += 1) {
        await setVstSend(layerId, aux, assignment.sends?.[aux - 1] ?? SEND_OFF_DB);
      }
      for (const insert of [...(assignment.inserts ?? [])].sort((a, b) => a.slot - b.slot)) {
        await window.electronAPI.vstInsertSet(layerId, insert.slot, insert.path, insert.bypass);
        const saved = insertStates.find((item) => item.slot === insert.slot);
        if (saved) await window.electronAPI.vstInsertStateSet(layerId, insert.slot, saved.data);
      }
    };

    const isSamplerTarget = plugin.id === 'preseter.sampler' || plugin.path === 'preseter.sampler';

    // Layer que nem chegou a ser carregado no motor: não há o que descarregar.
    const wasLoaded = loadedPlugins.some((item) => item.layerId === layerId);
    let unloaded = !wasLoaded || await unloadVstPlugin(layerId);
    if (!unloaded) {
      // O motor pode ter reiniciado (o layer já saiu): confere antes de desistir.
      const stillLoaded = await window.electronAPI.vstLoaded()
        .then((list) => list.some((item) => item.layerId === layerId))
        .catch(() => true);
      unloaded = !stillLoaded;
    }
    if (!unloaded) {
      onError(`Não foi possível descarregar "${assignment.name}" para trocar o VST.`);
      return false;
    }

    if (isSamplerTarget) {
      // Troca para o sampler nativo sem pedir arquivo: a janela abre vazia e o
      // usuário escolhe o SF2/SFZ lá dentro. O layer já entra no motor (vazio),
      // como no "Adicionar layer": a janela lê os parâmetros reais dele.
      const samplerLoaded = await loadVstPlugin('preseter.sampler', layerId, minNote, maxNote, false, {
        samplePath: '',
        loop: true,
        polyphony: assignment.sampler?.polyphony ?? 64,
      });
      if (samplerLoaded) {
        try {
          await restoreStrip();
        } catch {
          // A mixagem volta ao padrão; o sampler continua utilizável.
        }
      }
      const mappings = { ...(draft.mappings ?? {}) };
      for (const [id, mapping] of Object.entries(mappings)) {
        if (mapping.pluginId === oldPluginId || mapping.pluginPath === assignment.path) {
          delete mappings[id];
        }
      }
      onDraftChange({
        ...draft,
        plugins: (draft.plugins ?? []).map((item) =>
          item.layerId === layerId
            ? {
                ...item,
                pluginId: 'preseter.sampler',
                name: 'Preseter Sampler',
                path: 'preseter.sampler',
                sourceKind: 'sampler' as const,
                samplePath: '',
                sampler: { loop: true, polyphony: 64, ...(item.sampler ?? {}) },
                programIndex: 0,
                bank: 0,
                samplerKind: undefined,
              }
            : item
        ),
        mappings,
        vstStates: Object.fromEntries(
          Object.entries(draft.vstStates).filter(
            ([key]) => key !== `loaded_${layerId}` && !key.startsWith(`insert_${layerId}_`)
          )
        ),
        updatedAt: Date.now(),
      });
      setSamplerWindowLayerId(layerId);
      onError('');
      return true;
    }

    try {
      const loaded = await loadVstPlugin(plugin.path, layerId, minNote, maxNote);
      if (!loaded) throw new Error('O engine não confirmou o carregamento do novo plugin.');

      await restoreStrip();

      const mappings = { ...(draft.mappings ?? {}) };
      let removedMappings = 0;
      for (const [id, mapping] of Object.entries(mappings)) {
        if (mapping.pluginId === oldPluginId || mapping.pluginPath === assignment.path) {
          delete mappings[id];
          removedMappings += 1;
        }
      }

      onDraftChange({
        ...draft,
        plugins: (draft.plugins ?? []).map((item) =>
          item.layerId === layerId
            ? {
                ...item,
                pluginId: plugin.id,
                name: plugin.name,
                path: plugin.path,
                sourceKind: 'vst3' as const,
                samplePath: undefined,
                sampler: undefined,
                programIndex: undefined,
                bank: undefined,
                samplerKind: undefined,
              }
            : item
        ),
        mappings,
        vstStates: Object.fromEntries(
          Object.entries(draft.vstStates).filter(
            ([key]) => key !== `loaded_${layerId}` && !key.startsWith(`insert_${layerId}_`)
          )
        ),
        updatedAt: Date.now(),
      });

      if (removedMappings > 0) {
        onError(`${removedMappings} mapping(s) do plugin antigo foram removidos.`);
      } else {
        onError('');
      }
      return true;
    } catch (cause) {
      // Tenta voltar ao plugin anterior para não deixar o strip sem som.
      try {
        await loadVstPlugin(assignment.path, layerId, minNote, maxNote);
        if (oldState) await window.electronAPI.vstSetState(layerId, oldState);
        await setVstLayerMix(layerId, assignment.mix ?? {});
        await setVstLayerOutput(layerId, assignment.output ?? 1);
      } catch {
        // O erro principal abaixo já explica a falha.
      }
      const motivo = cause instanceof Error ? cause.message : String(cause);
      const motorCaiu = /engine JUCE encerrou|não confirmou o carregamento/i.test(motivo);
      onError(
        motorCaiu
          ? `O motor de áudio caiu ao carregar "${plugin.name}" (o JACK/PipeWire mata o thread de tempo real em plugins pesados). O instrumento anterior foi mantido. Troque o backend para ALSA em Configurações → Áudio ou tente de novo.`
          : `Falha ao trocar "${assignment.name}" por "${plugin.name}": ${motivo}`
      );
      return false;
    }
  };

  const changeLayerRange = async (
    assignment: PresetPluginAssignment,
    layerId: string,
    minNote: number,
    maxNote: number
  ) => {
    if (!draft) return;
    const updated = await setVstLayerRange(layerId, minNote, maxNote);
    if (!updated) {
      onError(`Não foi possível atualizar a região MIDI de "${assignment.name}".`);
      return;
    }
    onDraftChange({
      ...draft,
      plugins: (draft.plugins ?? []).map((plugin) =>
        plugin.layerId === layerId ? { ...plugin, minNote, maxNote } : plugin
      ),
      updatedAt: Date.now(),
    });
  };
  const changeLayerVelocity = async (
    assignment: PresetPluginAssignment,
    layerId: string,
    velocityMin: number,
    velocityMax: number
  ) => {
    if (!draft) return;
    if (!await setVstLayerVelocity(layerId, velocityMin, velocityMax)) {
      onError(`Não foi possível atualizar a faixa de velocity de "${assignment.name}".`);
      return;
    }
    onDraftChange({
      ...draft,
      plugins: (draft.plugins ?? []).map((plugin) =>
        plugin.layerId === layerId ? { ...plugin, velocityMin, velocityMax } : plugin
      ),
      updatedAt: Date.now(),
    });
  };
  const changeLayerMix = async (layerId: string, update: LayerMixUpdate) => {
    if (!await setVstLayerMix(layerId, update)) return;
    const current = draftRef.current;
    if (!current) return;
    const next: Preset = {
      ...current,
      plugins: (current.plugins ?? []).map((assignment, index) =>
        (assignment.layerId ?? `${current.id}:layer:${index}`) === layerId
        ? {
            ...assignment,
            mix: {
              volumeDb: assignment.mix?.volumeDb ?? 0,
              pan: assignment.mix?.pan ?? 0,
              muted: assignment.mix?.muted ?? false,
              solo: assignment.mix?.solo ?? false,
              ...update,
            },
          }
        : assignment),
      updatedAt: Date.now(),
    };
    draftRef.current = next;
    onDraftChange(next);
  };
  const changeMasterMix = async (update: MasterMixUpdate) => {
    if (!await setVstMasterMix(update)) return;
    const current = draftRef.current;
    if (!current) return;
    const next: Preset = {
      ...current,
      masterMix: {
        volumeDb: current.masterMix?.volumeDb ?? 0,
        muted: current.masterMix?.muted ?? false,
        ...update,
      },
      updatedAt: Date.now(),
    };
    draftRef.current = next;
    onDraftChange(next);
  };

  // === Inserts (efeitos do channel strip, Fase 3.1) ===

  const mutateInserts = (layerId: string, update: (inserts: Insert[]) => Insert[]) => {
    const current = draftRef.current;
    if (!current) return;
    const next: Preset = {
      ...current,
      plugins: (current.plugins ?? []).map((assignment, index) => {
        const id = assignment.layerId ?? `${current.id}:layer:${index}`;
        if (id !== layerId) return assignment;
        const inserts = [...(assignment.inserts ?? [])].sort((a, b) => a.slot - b.slot);
        return { ...assignment, inserts: update(inserts).sort((a, b) => a.slot - b.slot) };
      }),
      updatedAt: Date.now(),
    };
    draftRef.current = next;
    onDraftChange(next);
  };

  /**
   * Garante que o layer existe no engine antes de carregar um insert.
   * O strip pode existir só na interface (patch novo ainda não carregado) —
   * nesse caso o engine responderia "Channel strip não encontrado".
   */
  const ensureLayerLoadedForInsert = async (layerId: string): Promise<boolean> => {
    if (loadedPlugins.some((item) => item.layerId === layerId)) return true;

    const base = draft ?? currentPreset;
    const assignment = base?.plugins?.find(
      (item, index) => (item.layerId ?? `${base.id}:layer:${index}`) === layerId
    );
    if (!assignment) {
      onError('Crie um patch com um instrumento carregado antes de adicionar efeitos neste strip.');
      return false;
    }

    if (assignment.path === 'preseter.sampler') {
      const loaded = await loadVstPlugin(
        'preseter.sampler',
        layerId,
        assignment.minNote ?? 0,
        assignment.maxNote ?? 127,
        false,
        {
          // Vazio é válido: cria o layer de sampler silencioso no engine.
          samplePath: assignment.samplePath ?? '',
          loop: assignment.sampler?.loop ?? true,
          polyphony: assignment.sampler?.polyphony ?? 64,
        }
      );
      if (!loaded) {
        onError('Não foi possível carregar o sampler deste layer antes de adicionar o efeito.');
        return false;
      }
      return true;
    }

    const loaded = await loadVstPlugin(
      assignment.path,
      layerId,
      assignment.minNote ?? 0,
      assignment.maxNote ?? 127
    );
    if (!loaded) {
      onError(`Não foi possível carregar "${assignment.name}" antes de adicionar o efeito.`);
      return false;
    }
    return true;
  };

  const addInsert = async (layerId: string, slot: number, plugin: VstPluginInfo) => {
    if (!draft) return false;
    if (!await ensureLayerLoadedForInsert(layerId)) return false;
    try {
      await window.electronAPI.vstInsertSet(layerId, slot, plugin.path, false);
    } catch (cause) {
      onError(`Não foi possível carregar o efeito "${plugin.name}": ${cause instanceof Error ? cause.message : String(cause)}`);
      return false;
    }
    const insert: Insert = { slot, pluginId: plugin.id, name: plugin.name, path: plugin.path, bypass: false };
    mutateInserts(layerId, (inserts) => [...inserts.filter((item) => item.slot !== slot), insert]);
    onError('');
    return true;
  };

  const removeInsertFromStrip = async (layerId: string, slot: number) => {
    if (!draft) return;
    try {
      await window.electronAPI.vstInsertRemove(layerId, slot);
    } catch (cause) {
      onError(`Não foi possível remover o efeito: ${cause instanceof Error ? cause.message : String(cause)}`);
      return;
    }
    mutateInserts(layerId, (inserts) => inserts.filter((item) => item.slot !== slot));
    onError('');
  };

  const toggleInsertBypass = async (layerId: string, slot: number, bypass: boolean) => {
    if (!await window.electronAPI.vstInsertBypass(layerId, slot, bypass)) return;
    mutateInserts(layerId, (inserts) =>
      inserts.map((item) => (item.slot === slot ? { ...item, bypass } : item))
    );
  };

  /** Inserts dos efeitos Preseter abrem o painel próprio em vez da UI do plugin. */
  const findInsertByOwner = (ownerId: string, slot: number): Insert | undefined => {
    const current = draftRef.current;
    if (!current) return undefined;
    if (ownerId === 'patch' || ownerId === 'output1') {
      return (current.master?.inserts ?? []).find((insert) => insert.slot === slot);
    }
    const assignment = (current.plugins ?? []).find(
      (item, index) => (item.layerId ?? `${current.id}:layer:${index}`) === ownerId
    );
    if (assignment) return (assignment.inserts ?? []).find((insert) => insert.slot === slot);
    if (!concertSettings) return undefined;
    const index = busIndexOf(ownerId);
    if (!Number.isInteger(index) || index < 0) return undefined;
    const buses = concertSettings.buses;
    const bus = ownerId.startsWith('aux') ? buses.aux?.[index] : buses.outputs?.[index];
    return (bus?.inserts ?? []).find((insert) => insert.slot === slot);
  };

  const openPreseterInsert = (ownerId: string, slot: number): boolean => {
    const insert = findInsertByOwner(ownerId, slot);
    const effect = insert ? findEffect(insert.path) ?? findEffect(insert.name) : undefined;
    if (!effect?.nativePanel) return false;
    setEffectWindow({ ownerId, slot, effect });
    return true;
  };

  const openInsertEditor = (layerId: string, slot: number) => {
    if (openPreseterInsert(layerId, slot)) return;
    void window.electronAPI.vstInsertOpenEditor(layerId, slot);
  };

  // === Sends e barramentos Aux/Output (Fase 3.2) ===

  /** Nível do send post-fader de um layer para um Aux. */
  const changeLayerSend = async (layerId: string, aux: number, levelDb: number) => {
    if (!await setVstSend(layerId, aux, levelDb)) return;
    const current = draftRef.current;
    if (!current) return;
    const next: Preset = {
      ...current,
      plugins: (current.plugins ?? []).map((assignment, index) => {
        const id = assignment.layerId ?? `${current.id}:layer:${index}`;
        if (id !== layerId) return assignment;
        const sends = [...(assignment.sends ?? Array.from({ length: MAX_AUX_BUSES }, () => SEND_OFF_DB))];
        sends[aux - 1] = levelDb;
        return { ...assignment, sends };
      }),
      updatedAt: Date.now(),
    };
    draftRef.current = next;
    onDraftChange(next);
  };

  /** Nível do send do Master do Patch (bus do patch) para um Aux. */
  const changePatchSend = async (aux: number, levelDb: number) => {
    if (!await setVstPatchSend(aux, levelDb)) return;
    const base = (draftRef.current ?? currentPreset)?.master ?? fallbackPatchMaster();
    const sends = [...(base.sends ?? Array.from({ length: MAX_AUX_BUSES }, () => SEND_OFF_DB))];
    sends[aux - 1] = levelDb;
    const master: PatchMasterSettings = { ...base, sends };
    const current = draftRef.current;
    if (!current) {
      // Perform: grava no patch atual; o concert salva o valor junto.
      if (currentPreset) updatePatchMaster(currentPreset.id, master);
      return;
    }
    const next: Preset = {
      ...current,
      master,
      updatedAt: Date.now(),
    };
    draftRef.current = next;
    onDraftChange(next);
  };

  /** Nível do send de um layer para o bus do patch. */
  const changeLayerPatchSend = async (layerId: string, levelDb: number) => {
    if (!await setVstLayerPatchSend(layerId, levelDb)) return;
    const current = draftRef.current;
    if (!current) return;
    const next: Preset = {
      ...current,
      plugins: (current.plugins ?? []).map((assignment, index) =>
        (assignment.layerId ?? `${current.id}:layer:${index}`) === layerId
          ? { ...assignment, patchSendDb: levelDb }
          : assignment
      ),
      updatedAt: Date.now(),
    };
    draftRef.current = next;
    onDraftChange(next);
  };

  /** Configuração do arpejador MIDI de um layer (Fase 7.2). */
  const changeLayerArp = async (layerId: string, arp: ArpSettings) => {
    if (!await setVstArp(layerId, arp)) return;
    const current = draftRef.current;
    if (!current) return;
    const next: Preset = {
      ...current,
      plugins: (current.plugins ?? []).map((assignment, index) =>
        (assignment.layerId ?? `${current.id}:layer:${index}`) === layerId
          ? { ...assignment, arp }
          : assignment
      ),
      updatedAt: Date.now(),
    };
    draftRef.current = next;
    onDraftChange(next);
  };

  /**
   * Controle da tela mexido pelo controlador MIDI: manda o valor para o mesmo
   * lugar que o mouse manda. Antes só o mapeamento antigo (`pluginPath`) era
   * atendido, e um knob mapeado por dono (o padrão atual) só se mexia na tela.
   * Fica numa ref porque o listener MIDI é registrado uma vez.
   */
  const hardwareRouteRef = useRef<(element: UiElement, value: number, norm: number) => void>(() => undefined);
  hardwareRouteRef.current = (element, value, norm) => {
    if (element.target === 'master-volume') {
      const volumeDb = value <= 0 ? -60 : Math.max(-60, Math.min(12, 40 * Math.log10(value / 0.5)));
      void setVstMasterMix({ volumeDb });
    }
    if (element.patchSendAux) void changePatchSend(element.patchSendAux, value);
    // Pedal (sustain/expression/volume) aprendido num controle com outro CC:
    // o instrumento precisa receber o CC do pedal (64/11/7).
    const pedalCc = element.pedalKind ? PEDAL_OUTPUT_CC[element.pedalKind] : undefined;
    const binding = element.midiCommand;
    if (pedalCc !== undefined && !(binding?.type === 'cc' && binding.controllerNumber === pedalCc)) {
      onMidiMessage([0xb0 | (binding?.channel ?? 0), pedalCc, Math.round(norm * 127)]);
    }
    if (!element.parameterId) return;
    const mappingMin = element.mappingMin ?? 0;
    const mappingMax = element.mappingMax ?? 1;
    const mapped = mappingMin + norm * (mappingMax - mappingMin);
    if (element.paramOwner) {
      void setVstParameter(element.paramOwner, externalCcParameterId(element.parameterId, element.externalChannel), mapped, element.paramSlot);
    } else if (element.pluginPath) {
      onSetVstParameter(element.pluginPath, element.parameterId, mapped);
    }
  };

  /** Aplica um parâmetro mapeado por owner/slot (layer, Master do Patch ou Aux). */
  const setMappedParameter = (element: UiElement, value: number) => {
    if (!element.parameterId) return;
    if (element.paramOwner) {
      void setVstParameter(element.paramOwner, externalCcParameterId(element.parameterId, element.externalChannel), value, element.paramSlot);
      return;
    }
    if (element.pluginPath) {
      onSetVstParameter(element.pluginPath, element.parameterId, value);
    }
  };

  /** Saída (Output 1..4) do channel strip de um layer. */
  const changeLayerOutput = async (layerId: string, output: number) => {
    if (!await setVstLayerOutput(layerId, output)) return;
    const current = draftRef.current;
    if (!current) return;
    const next: Preset = {
      ...current,
      plugins: (current.plugins ?? []).map((assignment, index) =>
        (assignment.layerId ?? `${current.id}:layer:${index}`) === layerId
          ? { ...assignment, output }
          : assignment
      ),
      updatedAt: Date.now(),
    };
    draftRef.current = next;
    onDraftChange(next);
  };

  const busIndexOf = (busId: string) => Number(busId.replace(/\D/g, '')) - 1;

  /** Master do patch atual; patches antigos usam o Output 1 do concert. */
  const fallbackPatchMaster = (): PatchMasterSettings => {
    const output1 = concertSettings?.buses.outputs[0];
    return {
      volumeDb: output1?.volumeDb ?? 0,
      pan: output1?.pan ?? 0,
      muted: output1?.muted ?? false,
      inserts: output1?.inserts ?? [],
      sends: Array.from({ length: MAX_AUX_BUSES }, () => SEND_OFF_DB),
    };
  };

  /** Aplica uma alteração à lista de inserts de um barramento do concert. */
  const mutateBusInserts = (busId: string, update: (inserts: Insert[]) => Insert[]) => {
    // O bus do patch é o Master do Patch: os inserts moram no patch, não no concert.
    if (busId === 'patch' || busId === 'output1') {
      const current = draftRef.current;
      if (!current) return;
      const base = current.master ?? fallbackPatchMaster();
      const inserts = update([...(base.inserts ?? [])].sort((a, b) => a.slot - b.slot))
        .sort((a, b) => a.slot - b.slot);
      const next: Preset = {
        ...current,
        master: { ...base, inserts },
        updatedAt: Date.now(),
      };
      draftRef.current = next;
      onDraftChange(next);
      return;
    }
    if (!concertSettings) return;
    const index = busIndexOf(busId);
    if (!Number.isInteger(index) || index < 0) return;
    const buses = concertSettings.buses;
    const apply = (list: BusSettings[]) =>
      list.map((bus, position) => {
        if (position !== index) return bus;
        const inserts = update([...(bus.inserts ?? [])].sort((a, b) => a.slot - b.slot));
        return { ...bus, inserts: inserts.sort((a, b) => a.slot - b.slot) };
      });
    if (busId.startsWith('aux')) {
      updateConcertSettings({ buses: { ...buses, aux: apply(buses.aux ?? []) } });
    } else {
      updateConcertSettings({ buses: { ...buses, outputs: apply(buses.outputs ?? []) } });
    }
  };

  const changeBusMix = async (busId: string, update: BusMixUpdate) => {
    if (!await setVstBusMix(busId, update)) return;
    if (busId === 'patch' || busId === 'output1') {
      const current = draftRef.current;
      if (!current) return;
      const base = current.master ?? fallbackPatchMaster();
      const masterUpdate: Partial<Pick<PatchMasterSettings, 'volumeDb' | 'pan' | 'muted'>> = {};
      if (update.volumeDb !== undefined) masterUpdate.volumeDb = update.volumeDb;
      if (update.pan !== undefined) masterUpdate.pan = update.pan;
      if (update.muted !== undefined) masterUpdate.muted = update.muted;
      const next: Preset = {
        ...current,
        master: { ...base, ...masterUpdate },
        updatedAt: Date.now(),
      };
      draftRef.current = next;
      onDraftChange(next);
      return;
    }
    if (!concertSettings) return;
    const index = busIndexOf(busId);
    if (!Number.isInteger(index) || index < 0) return;
    const buses = concertSettings.buses;
    const apply = (list: BusSettings[]) =>
      list.map((bus, position) => (position === index ? { ...bus, ...update } : bus));
    if (busId.startsWith('aux')) {
      updateConcertSettings({ buses: { ...buses, aux: apply(buses.aux ?? []) } });
    } else {
      updateConcertSettings({ buses: { ...buses, outputs: apply(buses.outputs ?? []) } });
    }
  };

  const addBusInsert = async (busId: string, slot: number, plugin: VstPluginInfo) => {
    try {
      await window.electronAPI.vstInsertSet(busId, slot, plugin.path, false);
    } catch (cause) {
      onError(`Não foi possível carregar o efeito "${plugin.name}" no barramento: ${cause instanceof Error ? cause.message : String(cause)}`);
      return false;
    }
    const insert: Insert = { slot, pluginId: plugin.id, name: plugin.name, path: plugin.path, bypass: false };
    mutateBusInserts(busId, (inserts) => [...inserts.filter((item) => item.slot !== slot), insert]);
    onError('');
    return true;
  };

  const removeBusInsert = async (busId: string, slot: number) => {
    try {
      await window.electronAPI.vstInsertRemove(busId, slot);
    } catch (cause) {
      onError(`Não foi possível remover o efeito do barramento: ${cause instanceof Error ? cause.message : String(cause)}`);
      return;
    }
    mutateBusInserts(busId, (inserts) => inserts.filter((item) => item.slot !== slot));
    onError('');
  };

  const toggleBusInsertBypass = async (busId: string, slot: number, bypass: boolean) => {
    if (!await window.electronAPI.vstInsertBypass(busId, slot, bypass)) return;
    mutateBusInserts(busId, (inserts) =>
      inserts.map((item) => (item.slot === slot ? { ...item, bypass } : item))
    );
  };

  const openBusInsertEditor = (busId: string, slot: number) => {
    if (openPreseterInsert(busId, slot)) return;
    void window.electronAPI.vstInsertOpenEditor(busId, slot);
  };

  // === Channel strips do concert/set (Fase 3.3) ===

  /** Set do patch atual: guarda os strips do set e as sobreposições dele. */
  const currentSet = useMemo(
    () => (activePreset?.setId ? sets.find((set) => set.id === activePreset.setId) : undefined),
    [sets, activePreset?.setId]
  );

  /** Strips herdados resolvidos por nível — a mesma conta que o main aplica. */
  const stripViews = useMemo(
    () => stripLevelViews({
      concertStrips,
      setStrips: currentSet?.strips,
      setOverrides: currentSet?.stripOverrides,
      patch: activePreset,
    }),
    [concertStrips, currentSet, activePreset]
  );

  /** Nível que define um strip herdado (o concert tem prioridade). */
  const keyboardZoneColors = ['#FF9F0A', '#30D158', '#0A84FF', '#BF5AF2', '#FF453A', '#5E5CE6'];
  const keyboardZones = useMemo(
    () => stripViews.patch
      .filter((strip) => strip.role === 'instrument' && strip.level === 'patch')
      .map((strip, index) => ({
        id: strip.id,
        label: strip.name,
        low: strip.minNote ?? 0,
        high: strip.maxNote ?? 127,
        color: keyboardZoneColors[index % keyboardZoneColors.length],
      })),
    [stripViews]
  );
  const selectZone = (zoneId: string) => {
    setSelectedLayerId(zoneId);
    setFocusLayerId(zoneId);
  };

  /** Nível que define um strip herdado (o concert tem prioridade). */
  const stripOwnerLevel = (stripId: string): 'concert' | 'set' =>
    concertStrips.some((strip) => strip.id === stripId) ? 'concert' : 'set';

  /** Grava um atributo de um strip herdado no nível pedido (patch, set ou concert). */
  const writeStripValue = (
    target: StripEditTarget,
    stripId: string,
    attr: StripAttribute,
    value: StripValue
  ) => {
    if (target === 'patch') {
      const current = draftRef.current;
      if (!current) return;
      const next: Preset = {
        ...current,
        stripOverrides: withOverride(current.stripOverrides, stripId, attr, value),
        updatedAt: Date.now(),
      };
      draftRef.current = next;
      onDraftChange(next);
      return;
    }
    if (target === 'set') {
      if (!currentSet) return;
      if (stripOwnerLevel(stripId) === 'set') {
        const strip = (currentSet.strips ?? []).find((item) => item.id === stripId);
        if (!strip) return;
        updateSet(currentSet.id, {
          strips: replaceStrip(currentSet.strips ?? [], withStripValue(strip, attr, value)),
        });
      } else {
        updateSet(currentSet.id, {
          stripOverrides: withOverride(currentSet.stripOverrides, stripId, attr, value),
        });
      }
      return;
    }
    const strip = concertStrips.find((item) => item.id === stripId);
    if (!strip) return;
    updateConcertStrips(replaceStrip(concertStrips, withStripValue(strip, attr, value)));
  };

  /** Aplica um atributo de um strip herdado no motor. */
  const applyStripValue = async (strip: EffectiveStrip, attr: StripAttribute, value: StripValue) => {
    try {
      switch (attr) {
        case 'volumeDb':
        case 'pan':
        case 'muted':
        case 'solo':
          await setVstLayerMix(strip.id, { [attr]: value } as LayerMixUpdate);
          break;
        case 'minNote':
          await setVstLayerRange(strip.id, value as number, strip.maxNote);
          break;
        case 'maxNote':
          await setVstLayerRange(strip.id, strip.minNote, value as number);
          break;
        case 'velocityMin':
          await setVstLayerVelocity(strip.id, value as number, strip.velocityMax);
          break;
        case 'velocityMax':
          await setVstLayerVelocity(strip.id, strip.velocityMin, value as number);
          break;
        case 'output':
          await setVstLayerOutput(strip.id, value as number);
          break;
        case 'sends': {
          const sends = value as number[];
          for (let aux = 1; aux <= MAX_AUX_BUSES; aux += 1) {
            await setVstSend(strip.id, aux, sends[aux - 1] ?? SEND_OFF_DB);
          }
          break;
        }
        default:
          break;
      }
    } catch (cause) {
      onError(`Não foi possível ajustar "${strip.name}": ${cause instanceof Error ? cause.message : String(cause)}`);
    }
  };

  /**
   * Edita um atributo de um strip herdado. Grava no nível escolhido e só mexe no
   * motor quando o valor gravado é o que está valendo (se um nível mais
   * específico manda, o som não muda).
   */
  const changeStripValue = (
    target: StripEditTarget,
    stripId: string,
    attr: StripAttribute,
    value: StripValue
  ) => {
    if (!draft) return;
    const full = stripViews.patch.find((strip) => strip.id === stripId);
    writeStripValue(target, stripId, attr, value);
    if (full && !isMasked(full, target, attr)) void applyStripValue(full, attr, value);
  };

  /** Carrega, remove e atualiza no motor a diferença entre duas cadeias de inserts. */
  const applyInsertChain = async (
    stripId: string,
    label: string,
    current: Insert[],
    wanted: Insert[]
  ): Promise<boolean> => {
    try {
      const before = [...current].sort((a, b) => a.slot - b.slot);
      const after = [...wanted].sort((a, b) => a.slot - b.slot);
      for (const existing of before) {
        const want = after.find((item) => item.slot === existing.slot);
        if (!want || want.path !== existing.path) {
          await window.electronAPI.vstInsertRemove(stripId, existing.slot);
        }
      }
      for (const want of after) {
        const existing = before.find((item) => item.slot === want.slot);
        if (!existing || existing.path !== want.path) {
          await window.electronAPI.vstInsertSet(stripId, want.slot, want.path, want.bypass);
        } else if (existing.bypass !== want.bypass) {
          await window.electronAPI.vstInsertBypass(stripId, want.slot, want.bypass);
        }
      }
      return true;
    } catch (cause) {
      onError(`Não foi possível alterar os inserts de "${label}": ${cause instanceof Error ? cause.message : String(cause)}`);
      return false;
    }
  };

  /** Ajusta a cadeia de inserts de um strip herdado no nível pedido. */
  const changeStripInserts = async (
    target: StripEditTarget,
    stripId: string,
    inserts: Insert[]
  ): Promise<boolean> => {
    if (!draft) return false;
    const full = stripViews.patch.find((strip) => strip.id === stripId);
    const view = viewAt(stripViews, target, stripId);
    if (!full || !view) return false;
    const wanted = [...inserts].sort((a, b) => a.slot - b.slot);
    if (!isMasked(full, target, 'inserts')) {
      if (!await applyInsertChain(stripId, full.name, view.inserts, wanted)) return false;
    }
    writeStripValue(target, stripId, 'inserts', wanted);
    onError('');
    return true;
  };

  /** Tira o atributo dos níveis que o sobrepõem e volta ao valor herdado. */
  const revertStripAttribute = (target: StripEditTarget, stripId: string, attr: StripAttribute) => {
    if (!draft) return;
    const current = draftRef.current;
    if (current) {
      const next: Preset = {
        ...current,
        stripOverrides: clearOverride(current.stripOverrides, stripId, attr),
        updatedAt: Date.now(),
      };
      draftRef.current = next;
      onDraftChange(next);
    }
    if (target !== 'patch' && stripOwnerLevel(stripId) === 'concert' && currentSet) {
      updateSet(currentSet.id, { stripOverrides: clearOverride(currentSet.stripOverrides, stripId, attr) });
    }
    const inherited = stripViews.set.find((strip) => strip.id === stripId);
    if (!inherited) return;
    if (attr === 'inserts') {
      void applyInsertChain(stripId, inherited.name, stripViews.patch.find((s) => s.id === stripId)?.inserts ?? [], inherited.inserts);
      return;
    }
    void applyStripValue(inherited, attr, inherited[attr]);
  };

  /** Cria um channel strip do concert ou do set a partir de um plugin escaneado. */
  const addStrip = async (level: 'concert' | 'set', plugin: VstPluginInfo): Promise<boolean> => {
    if (!draft) return false;
    if (level === 'set' && !currentSet) {
      onError('Este patch não está num set. Mova-o para um set antes de criar channel strips do set.');
      return false;
    }
    const stripId = `strip_${typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`}`;
    // Strip herdado nasce pinado: sobrevive à troca de patch e toca em todos.
    const loaded = await loadVstPlugin(plugin.path, stripId, 0, 127, true);
    if (!loaded) {
      onError(`Não foi possível carregar o plugin "${plugin.name}".`);
      return false;
    }
    const strip: ConcertStrip = {
      id: stripId,
      pluginId: plugin.id,
      name: plugin.name,
      path: plugin.path,
      role: plugin.isInstrument ? 'instrument' : 'effect',
      minNote: 0,
      maxNote: 127,
      mix: { volumeDb: 0, pan: 0, muted: false, solo: false },
      inserts: [],
      output: 1,
      sends: defaultSends(),
    };
    if (level === 'concert') updateConcertStrips([...concertStrips, strip]);
    else if (currentSet) updateSet(currentSet.id, { strips: [...(currentSet.strips ?? []), strip] });
    onError('');
    return true;
  };

  /** Remove um channel strip herdado e tira o plugin do motor. */
  const removeStrip = async (level: 'concert' | 'set', stripId: string) => {
    if (!draft) return;
    await unloadVstPlugin(stripId);
    if (level === 'concert') {
      updateConcertStrips(concertStrips.filter((strip) => strip.id !== stripId));
    } else if (currentSet) {
      const overrides = { ...(currentSet.stripOverrides ?? {}) };
      delete overrides[stripId];
      updateSet(currentSet.id, {
        strips: (currentSet.strips ?? []).filter((strip) => strip.id !== stripId),
        stripOverrides: overrides,
      });
    }
    onError('');
  };

  /** Renomeia um channel strip herdado no nível que o define. */
  const renameStrip = (level: 'concert' | 'set', stripId: string, name: string) => {
    if (level === 'concert') {
      updateConcertStrips(concertStrips.map((strip) => (strip.id === stripId ? { ...strip, name } : strip)));
    } else if (currentSet) {
      updateSet(currentSet.id, {
        strips: (currentSet.strips ?? []).map((strip) => (strip.id === stripId ? { ...strip, name } : strip)),
      });
    }
  };

  const updateElement = (id: string, update: Partial<UiElement>) => {
    if (!draft) return;
    const nextUpdate: Partial<UiElement> = update.label !== undefined
      && update.labelBinding === undefined
      ? { ...update, labelBinding: undefined }
      : update;
    onDraftChange({
      ...draft,
      layout: {
        ...draft.layout,
        elements: draft.layout.elements.map((el) => (el.id === id ? { ...el, ...nextUpdate } : el)),
      },
      updatedAt: Date.now(),
    });
  };
  const selectElement = (id: string | null, additive = false) => {
    if (!id) {
      multiSelectedRef.current = [];
      setMultiSelectedIds([]);
      onSelectedId(null);
      return;
    }
    const current = multiSelectedRef.current;
    let next: string[];
    if (additive) {
      next = current.includes(id)
        ? current.filter((selected) => selected !== id)
        : [...current, id];
      if (next.length === 0) onSelectedId(null);
      else onSelectedId(next.includes(id) ? id : next[next.length - 1]);
    } else {
      next = current.includes(id) ? current : [id];
      onSelectedId(id);
    }
    multiSelectedRef.current = next;
    setMultiSelectedIds(next);
  };
  const moveElement = (id: string, x: number, y: number) => {
    if (!draft) return;
    const ids = multiSelectedRef.current.includes(id) ? multiSelectedRef.current : [id];
    onDraftChange({
      ...draft,
      layout: {
        ...draft.layout,
        elements: moveElementsWithGroup(draft.layout.elements, ids, id, x, y),
      },
      updatedAt: Date.now(),
    });
  };
  const removeElements = (ids: string[]) => {
    if (!draft || ids.length === 0) return;
    const idsSet = new Set(ids);
    const removed = draft.layout.elements.filter((el) => idsSet.has(el.id));
    if (removed.length === 0) return;
    const elements = draft.layout.elements.filter((el) => !idsSet.has(el.id));
    const stillHasAudioInput = elements.some((el) => el.type === 'audio-input');
    const nextAudioInput =
      removed.some((el) => el.type === 'audio-input') &&
      !stillHasAudioInput &&
      draft.audioInput?.enabled
        ? { ...draft.audioInput, enabled: false }
        : draft.audioInput;
    onDraftChange({
      ...draft,
      layout: { ...draft.layout, elements },
      ...(nextAudioInput !== draft.audioInput ? { audioInput: nextAudioInput } : {}),
      updatedAt: Date.now(),
    });
    if (nextAudioInput !== draft.audioInput && nextAudioInput) {
      setAudioInputState(null);
      void applyAudioInput(nextAudioInput);
    }
    const nextSelection = multiSelectedRef.current.filter((selected) => !idsSet.has(selected));
    multiSelectedRef.current = nextSelection;
    setMultiSelectedIds(nextSelection);
    if (selectedId && !elements.some((el) => el.id === selectedId)) {
      onSelectedId(nextSelection[nextSelection.length - 1] ?? null);
    }
  };
  const removeElement = (id: string) => removeElements([id]);
  const removeGroup = (groupId: string) => {
    if (!draft) return;
    removeElements(draft.layout.elements.filter((el) => el.groupId === groupId).map((el) => el.id));
  };
  // ── Ferramentas de arranjo do Layout (seleção por área, alinhar, agrupar…) ──
  const layoutClipboard = useRef<UiElement[]>([]);
  const [layoutMenu, setLayoutMenu] = useState<{ x: number; y: number; id: string | null } | null>(null);
  const currentSelection = (): string[] =>
    multiSelectedRef.current.length > 0 ? multiSelectedRef.current : selectedId ? [selectedId] : [];
  const setSelection = (ids: string[]) => {
    multiSelectedRef.current = ids;
    setMultiSelectedIds(ids);
    onSelectedId(ids[ids.length - 1] ?? null);
  };
  const selectMany = (ids: string[], additive: boolean) => {
    setSelection(additive ? Array.from(new Set([...multiSelectedRef.current, ...ids])) : ids);
  };
  const arrangeElements = (change: (elements: UiElement[]) => UiElement[]) => {
    if (!draft) return;
    const elements = change(draft.layout.elements);
    if (elements === draft.layout.elements) return;
    onDraftChange({ ...draft, layout: { ...draft.layout, elements }, updatedAt: Date.now() });
  };
  /** Selecionados e os membros dos grupos deles, na ordem do layout. */
  const selectionWithGroups = (): UiElement[] => {
    if (!draft) return [];
    const ids = new Set(currentSelection());
    const groups = new Set(draft.layout.elements.filter((el) => ids.has(el.id) && el.groupId).map((el) => el.groupId));
    return draft.layout.elements.filter((el) => ids.has(el.id) || (el.groupId !== undefined && groups.has(el.groupId)));
  };
  const copyElements = () => {
    const picked = selectionWithGroups().filter((el) => el.type !== 'audio-input');
    if (picked.length === 0) return;
    layoutClipboard.current = picked.map((el) => ({ ...el }));
    setActionNotice(picked.length === 1 ? 'Controle copiado' : `${picked.length} controles copiados`);
  };
  const pasteElements = (source: UiElement[] = layoutClipboard.current) => {
    if (!draft || source.length === 0) return;
    const groupMap = new Map<string, string>();
    const copies = source.map((el) => {
      const groupId = el.groupId
        ? groupMap.get(el.groupId) ?? (groupMap.set(el.groupId, newGroupId()), groupMap.get(el.groupId)!)
        : undefined;
      const copy: UiElement = { ...el, id: newElementId(), x: el.x + 16, y: el.y + 16 };
      if (groupId) copy.groupId = groupId; else delete copy.groupId;
      return copy;
    });
    onDraftChange({
      ...draft,
      layout: { ...draft.layout, elements: [...draft.layout.elements, ...copies] },
      updatedAt: Date.now(),
    });
    // Colar de novo desloca mais um passo, como num editor de formulários.
    if (source === layoutClipboard.current) layoutClipboard.current = copies.map((el) => ({ ...el }));
    setSelection(copies.map((el) => el.id));
  };
  const duplicateSelection = () => {
    const picked = selectionWithGroups().filter((el) => el.type !== 'audio-input');
    if (picked.length > 1) pasteElements(picked);
    else if (selectedId) duplicateElement(selectedId);
  };
  const alignSelection = (mode: AlignMode) => arrangeElements((els) => alignElements(els, currentSelection(), mode));
  const learnSelected = () => {
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'l', ctrlKey: true, bubbles: true }));
  };
  const layoutMenuItems = (id: string | null): ContextMenuEntry[] => {
    const ids = currentSelection();
    const count = id ? ids.length : 0;
    const element = id ? draft?.layout.elements.find((el) => el.id === id) : undefined;
    const grouped = id ? selectionWithGroups().some((el) => el.groupId) : false;
    const paste: ContextMenuEntry = {
      label: 'Colar', shortcut: 'Ctrl+V', disabled: layoutClipboard.current.length === 0, onSelect: () => pasteElements(),
    };
    const selectAll: ContextMenuEntry = {
      label: 'Selecionar tudo', shortcut: 'Ctrl+A', onSelect: () => setSelection(draft?.layout.elements.map((el) => el.id) ?? []),
    };
    if (!id) return [paste, '-', selectAll];
    return [
      { label: 'Copiar', shortcut: 'Ctrl+C', onSelect: copyElements },
      paste,
      { label: 'Duplicar', shortcut: 'Ctrl+D', onSelect: duplicateSelection },
      { label: count > 1 ? `Excluir ${count} controles` : 'Excluir', shortcut: 'Delete', danger: true, onSelect: () => removeElements(ids) },
      '-',
      { label: 'Agrupar', shortcut: 'Ctrl+G', disabled: count < 2, onSelect: () => arrangeElements((els) => groupElements(els, ids)) },
      { label: 'Desagrupar', shortcut: 'Ctrl+Shift+G', disabled: !grouped, onSelect: () => arrangeElements((els) => ungroupElements(els, ids)) },
      '-',
      { label: 'Alinhar à esquerda', disabled: count < 2, onSelect: () => alignSelection('left') },
      { label: 'Alinhar à direita', disabled: count < 2, onSelect: () => alignSelection('right') },
      { label: 'Alinhar no topo', disabled: count < 2, onSelect: () => alignSelection('top') },
      { label: 'Alinhar na base', disabled: count < 2, onSelect: () => alignSelection('bottom') },
      { label: 'Centralizar na horizontal', disabled: count < 2, onSelect: () => alignSelection('center-h') },
      { label: 'Centralizar na vertical', disabled: count < 2, onSelect: () => alignSelection('center-v') },
      { label: 'Distribuir na horizontal', disabled: count < 3, onSelect: () => arrangeElements((els) => distributeElements(els, ids, 'horizontal')) },
      { label: 'Distribuir na vertical', disabled: count < 3, onSelect: () => arrangeElements((els) => distributeElements(els, ids, 'vertical')) },
      { label: 'Mesma largura e altura', disabled: count < 2, onSelect: () => arrangeElements((els) => matchSize(els, ids, id, 'both')) },
      '-',
      { label: 'Trazer para a frente', onSelect: () => bringFront(id) },
      { label: 'Enviar para trás', onSelect: () => sendBack(id) },
      ...(element && element.type !== 'label' && count === 1
        ? [{ label: 'Assign MIDI (Learn)', shortcut: 'Ctrl+L', onSelect: learnSelected } as ContextMenuEntry]
        : []),
      '-',
      selectAll,
    ];
  };
  const duplicateElement = (id: string) => {
    if (!draft) return;
    const src = draft.layout.elements.find((el) => el.id === id);
    if (!src) return;
    if (src.type === 'audio-input') {
      onError('Já existe uma Entrada de áudio no layout.');
      return;
    }
    const result = buildDuplicatedElements(draft.layout.elements, id);
    if (!result) return;
    onDraftChange({
      ...draft,
      layout: { ...draft.layout, elements: [...draft.layout.elements, ...result.copies] },
      updatedAt: Date.now(),
    });
    onSelectedId(result.selectedId);
    multiSelectedRef.current = [result.selectedId];
    setMultiSelectedIds([result.selectedId]);
  };
  const bringFront = (id: string) => {
    if (!draft) return;
    const els = draft.layout.elements.filter((el) => el.id !== id);
    const t = draft.layout.elements.find((el) => el.id === id);
    if (t) onDraftChange({ ...draft, layout: { ...draft.layout, elements: [...els, t] }, updatedAt: Date.now() });
  };
  const sendBack = (id: string) => {
    if (!draft) return;
    const els = draft.layout.elements.filter((el) => el.id !== id);
    const t = draft.layout.elements.find((el) => el.id === id);
    if (t) onDraftChange({ ...draft, layout: { ...draft.layout, elements: [t, ...els] }, updatedAt: Date.now() });
  };
  const placeItems = (item: PaletteItem, x: number, y: number) => {
    if (!draft) return;
    if (item.type === 'audio-input') {
      const existing = draft.layout.elements.find((el) => el.type === 'audio-input');
      if (existing) {
        onSelectedId(existing.id);
        onArmedKey(null);
        onError('Já existe uma Entrada de áudio no layout.');
        return;
      }
    }
    const created: UiElement[] = [];
    if (item.group) {
      const groupId = newGroupId();
      for (const m of item.group) {
        created.push({
          ...makeElement(m.type, snap8(x + m.dx), snap8(y + m.dy), m.label),
          groupId,
        });
      }
    } else {
      const el = makeElement(item.type, 0, 0, item.label, item.orientation, item);
      el.x = snap8(Math.max(0, x - el.width / 2));
      el.y = snap8(Math.max(0, y - el.height / 2));
      created.push(el);
    }
    const enablesAudio = created.some((el) => el.type === 'audio-input') && !draft.audioInput?.enabled;
    const nextAudioInput = enablesAudio
      ? { ...defaultAudioInput(), ...(draft.audioInput ?? {}), enabled: true }
      : draft.audioInput;
    onDraftChange({
      ...draft,
      layout: { ...draft.layout, elements: [...draft.layout.elements, ...created] },
      ...(enablesAudio ? { audioInput: nextAudioInput } : {}),
      updatedAt: Date.now(),
    });
    if (enablesAudio && nextAudioInput) void applyAudioInput(nextAudioInput);
    onSelectedId(created[0]?.id ?? null);
    multiSelectedRef.current = created[0]?.id ? [created[0].id] : [];
    setMultiSelectedIds(created[0]?.id ? [created[0].id] : []);
    onArmedKey(null);
  };
  const armItem = (item: PaletteItem) => {
    if (!draft) return;
    onArmedKey(armedKey === item.key ? null : item.key);
  };

  const masterMuted = mixState?.master?.muted ?? false;
  const panic = () => { void enginePanic(); };
  const toggleMasterMute = () => { void setVstMasterMix({ muted: !masterMuted }); };
  const metronomeOn = concertSettings?.metronome.enabled ?? appStatus.isMetronomeOn;
  const toggleMetronome = () => {
    const enabled = !metronomeOn;
    if (concertSettings) {
      updateConcertSettings({ metronome: { ...concertSettings.metronome, enabled } });
    } else {
      void setAppStatus({ isMetronomeOn: enabled });
    }
    setActionNotice(enabled ? 'Metrônomo ligado' : 'Metrônomo desligado');
  };

  /** Gravação da saída (Fase 6.4). */
  const toggleRecording = async () => {
    if (recordingStatus === 'converting') return;
    if (recordingStatus === 'recording') {
      setRecordingStatus('converting');
      setActionNotice('Convertendo gravação…');
      const result = await stopRecording();
      setRecordingStatus('idle');
      setRecordingPath(null);
      setActionNotice(result.ok ? 'Gravação salva' : result.error ?? 'Falha ao salvar a gravação');
      return;
    }
    const result = await startRecording();
    if (result.ok && result.path) {
      setRecordingPath(result.path);
      setRecordingStatus('recording');
      setActionNotice('Gravando…');
    } else if (result.error) {
      setRecordingStatus('idle');
      setActionNotice(result.error);
    }
  };

  const handleLoadPlayback = async () => {
    const state = await loadPlayback();
    if (state) setPlaybackState(state);
  };

  const handlePlayPlayback = async () => {
    const state = await playPlayback();
    if (state) setPlaybackState(state);
  };

  const handleStopPlayback = async () => {
    const state = await stopPlayback();
    if (state) setPlaybackState(state);
  };

  // BPM editado no patch que está tocando: vale na hora (relógio dos plugins e
  // metrônomo), sem precisar selecionar o patch de novo.
  const lastDraftTempoRef = useRef<{ id: string; tempo: number } | null>(null);
  useEffect(() => {
    if (!draft) return;
    const previous = lastDraftTempoRef.current;
    lastDraftTempoRef.current = { id: draft.id, tempo: draft.layout.tempo };
    if (!previous || previous.id !== draft.id || previous.tempo === draft.layout.tempo) return;
    // O patch tocando é o do visor (`currentPreset`); `appStatus.currentPresetId`
    // pode ficar para trás (ex.: visor "001 synth" com o synth no programa 6),
    // e aí o BPM digitado não valia.
    const playing = draft.id === currentPreset?.id || draft.id === appStatus.currentPresetId;
    if (draft.changeTempoOnSelect && playing) {
      void setAppStatus({ tempo: draft.layout.tempo });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft?.id, draft?.layout.tempo, draft?.changeTempoOnSelect]);

  /** Tap Tempo compartilhado pelo atalho Ctrl+T e pela ação mapeável (6.2/4.7). */
  const tapTempo = () => {    const now = Date.now();
    tapTimesRef.current = [...tapTimesRef.current.filter((time) => now - time < 3000), now];
    if (tapTimesRef.current.length >= 2) {
      const taps = tapTimesRef.current;
      const intervals = taps.slice(1).map((time, index) => time - taps[index]);
      const average = intervals.reduce((sum, value) => sum + value, 0) / intervals.length;
      const tempo = Math.max(20, Math.min(300, Math.round(60000 / average)));
      void setAppStatus({ tempo });
      setActionNotice(`Tap Tempo: ${tempo} BPM`);
    } else {
      setActionNotice('Tap Tempo…');
    }
  };

  /** Executa as ações mapeáveis do 4.7 (chamado pelo listener de hardware). */
  executeActionRef.current = (action: MappableAction) => {
    switch (action) {
      case 'panic':
        panic();
        setActionNotice('Panic');
        break;
      case 'master-mute':
        toggleMasterMute();
        setActionNotice(masterMuted ? 'Master desmutado' : 'Master mudo');
        break;
      case 'tap-tempo':
        tapTempo();
        break;
      case 'next-patch':
      case 'previous-patch': {
        const ordered = [...presets]
          .sort((a, b) => a.programNumber - b.programNumber)
          .filter((patch) => !patch.skipped);
        const index = ordered.findIndex((patch) => patch.id === currentPreset?.id);
        const next = action === 'next-patch' ? ordered[index + 1] : ordered[index - 1];
        if (next) onSelectPreset(next);
        break;
      }
      case 'next-set': {
        const orderedSets = [...sets].sort((a, b) => a.order - b.order).filter((set) => !set.skipped);
        const index = orderedSets.findIndex((set) => set.id === currentSet?.id);
        const nextSet = orderedSets[index + 1];
        const next = nextSet
          ? presets
              .filter((patch) => patch.setId === nextSet.id && !patch.skipped)
              .sort((a, b) => (a.setOrder ?? 0) - (b.setOrder ?? 0))[0]
          : undefined;
        if (next) onSelectPreset(next);
        break;
      }
      case 'play-stop':
        void setAppStatus({ isPlaying: !appStatus.isPlaying });
        setActionNotice(appStatus.isPlaying ? 'Stop' : 'Play');
        break;
      case 'metronome':
        toggleMetronome();
        break;
      case 'current-notes':
        setActionNotice(
          activeNotes.size > 0
            ? `Notas atuais: ${[...activeNotes].sort((a, b) => a - b).join(', ')}`
            : 'Nenhuma nota ativa'
        );
        break;
      default:
        break;
    }
  };

  // Modos: 1/2 = Layout/Edit (em janela), 3 = Perform (em janela), 4 = Perform em tela cheia.
  const changeMode = (next: ConcertMode) => {
    void window.electronAPI.windowSetFullscreen(false);
    if (next === 'layout') setConcertSelected(false);
    onModeChange(next);
  };
  const enterPerformFullscreen = () => {
    void window.electronAPI.windowSetFullscreen(true);
    onModeChange('perform');
  };

  // Atalhos globais: Cmd+1/2/3/4 modos, Ctrl+P panic, Ctrl+M mute, Del remove, Ctrl+D duplica, F foca busca
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target instanceof Element ? e.target : null;
      if ((e.metaKey || e.ctrlKey) && e.key === '1') { e.preventDefault(); changeMode('layout'); return; }
      if ((e.metaKey || e.ctrlKey) && e.key === '2') { e.preventDefault(); changeMode('edit'); return; }
      if ((e.metaKey || e.ctrlKey) && e.key === '3') { e.preventDefault(); changeMode('perform'); return; }
      if ((e.metaKey || e.ctrlKey) && e.key === '4') { e.preventDefault(); enterPerformFullscreen(); return; }
      if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === 'm') {
        e.preventDefault();
        setMappingsOpen((open) => !open);
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'p') { e.preventDefault(); panic(); return; }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'm') { e.preventDefault(); toggleMasterMute(); return; }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        setLibraryOpen((open) => !open);
        return;
      }
      if ((e.metaKey && !e.ctrlKey && e.key.toLowerCase() === 't') || (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 't')) {
        e.preventDefault();
        setTunerOpen((open) => !open);
        return;
      }
      if (e.ctrlKey && !e.metaKey && e.key.toLowerCase() === 't') {
        e.preventDefault();
        tapTempo();
        return;
      }
      if (e.ctrlKey && !e.metaKey && e.key.toLowerCase() === 'r') {
        e.preventDefault();
        void toggleRecording();
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key === ',') {
        e.preventDefault();
        setSettingsTab('general');
        return;
      }
      if (target?.closest('input,select,textarea')) return;

      // Barra de espaço = panic em qualquer modo. Fica reservada: atalhos de
      // patch com "Space" são ignorados.
      if (!e.ctrlKey && !e.metaKey && !e.altKey && (e.code === 'Space' || e.key === ' ')) {
        e.preventDefault();
        if (!e.repeat) {
          panic();
          setActionNotice('Panic');
        }
        return;
      }
      // Atalhos da Patch List (copiar, colar, duplicar, deletar patches) são
      // tratados pelo próprio componente quando ele tem o foco.
      if (target?.closest('[data-patch-list]')) return;
      // Modo teclado-instrumento: letras viram notas. 0–9, V e M continuam
      // como atalhos do app.
      if (
        computerKeyboardMidi &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        /^[a-z]$/.test(e.key.toLowerCase()) &&
        !['v', 'm'].includes(e.key.toLowerCase())
      ) {
        return;
      }
      if (e.key.toLowerCase() === 'f') {
        const input = document.querySelector('aside input[placeholder*="Buscar"]') as HTMLInputElement | null;
        if (input) { e.preventDefault(); input.focus(); }
        return;
      }
      if (mode === 'perform') {
        if (e.key === 'Escape') {
          e.preventDefault();
          void window.electronAPI.windowSetFullscreen(false);
          performQueryRef.current = '';
          setPerformQuery('');
          return;
        }
        const shortcut = shortcutFromKeyboardEvent(e);
        const shortcutPatch = shortcut
          ? presets.find((patch) => (patch.shortcut ?? '') === shortcut)
          : undefined;
        if (shortcutPatch) {
          e.preventDefault();
          onSelectPreset(shortcutPatch);
          return;
        }
        const shortcutSet = shortcut
          ? sets.find((set) => !set.skipped && set.shortcut === shortcut)
          : undefined;
        if (shortcutSet) {
          const first = presets
            .filter((patch) => patch.setId === shortcutSet.id && !patch.skipped)
            .sort((a, b) => (a.setOrder ?? 0) - (b.setOrder ?? 0))[0];
          if (first) {
            e.preventDefault();
            onSelectPreset(first);
            return;
          }
        }
        if (!e.ctrlKey && !e.metaKey && !e.altKey && e.key.toLowerCase() === 'p') { e.preventDefault(); panic(); return; }
        if (!e.ctrlKey && !e.metaKey && !e.altKey && e.key.toLowerCase() === 'm') { e.preventDefault(); toggleMasterMute(); return; }
        const skip = e.ctrlKey || e.metaKey;
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          const next = neighbourPatch(presets, currentPreset?.id, e.key === 'ArrowDown' ? 1 : -1, skip);
          if (next) { e.preventDefault(); onSelectPreset(next); }
          return;
        }
        if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
          const orderedSets = [...sets].sort((a, b) => a.order - b.order).filter((set) => !skip || !set.skipped);
          const index = orderedSets.findIndex((set) => set.id === currentPreset?.setId);
          const nextSet = e.key === 'ArrowRight' ? orderedSets[index + 1] : orderedSets[index - 1];
          if (nextSet) {
            const first = presets
              .filter((patch) => patch.setId === nextSet.id && !patch.skipped)
              .sort((a, b) => (a.setOrder ?? 0) - (b.setOrder ?? 0))[0];
            if (first) { e.preventDefault(); onSelectPreset(first); }
          }
          return;
        }
        if (!e.ctrlKey && !e.metaKey && !e.altKey && e.key.length === 1 && /[a-z0-9]/i.test(e.key)) {
          e.preventDefault();
          const next = performQueryRef.current + e.key;
          performQueryRef.current = next;
          setPerformQuery(next);
          window.clearTimeout(performQueryTimer.current);
          performQueryTimer.current = window.setTimeout(() => {
            const term = next.trim().toLowerCase();
            const match = /^\d+$/.test(term)
              ? [...presets]
                  .sort((a, b) => a.programNumber - b.programNumber)
                  .find((patch) => String(patch.programNumber + 1).startsWith(term))
              : [...presets].find((patch) => patch.name.toLowerCase().startsWith(term));
            if (match) onSelectPreset(match);
            performQueryRef.current = '';
            setPerformQuery('');
          }, 600);
          return;
        }
        return;
      }
      // Edit: ↑ ↓ trocam de patch, como no Perform (Ctrl/Cmd pula os marcados com Skip).
      if (mode === 'edit' && !e.altKey && !e.shiftKey && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
        const next = neighbourPatch(presets, currentPreset?.id, e.key === 'ArrowDown' ? 1 : -1, e.ctrlKey || e.metaKey);
        if (next) { e.preventDefault(); onSelectPreset(next); }
        return;
      }
      if (mode === 'layout' && draft) {
        const mod = e.ctrlKey || e.metaKey;
        const key = e.key.toLowerCase();
        const selection = currentSelection();
        if (mod && !e.shiftKey && key === 'a') {
          e.preventDefault();
          setSelection(draft.layout.elements.map((el) => el.id));
          return;
        }
        if (mod && key === 'g' && selection.length > 0) {
          e.preventDefault();
          arrangeElements((els) => (e.shiftKey ? ungroupElements(els, selection) : groupElements(els, selection)));
          setActionNotice(e.shiftKey ? 'Grupo desfeito' : 'Controles agrupados');
          return;
        }
        if (mod && !e.shiftKey && key === 'c' && selection.length > 0) { e.preventDefault(); copyElements(); return; }
        if (mod && !e.shiftKey && key === 'v' && layoutClipboard.current.length > 0) { e.preventDefault(); pasteElements(); return; }
        if (mod && key === 'd' && selection.length > 1) { e.preventDefault(); duplicateSelection(); return; }
        if (!mod && !e.altKey && e.key.startsWith('Arrow') && selection.length > 0) {
          e.preventDefault();
          const step = e.shiftKey ? 8 : 1;
          const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
          const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
          arrangeElements((els) => nudgeElements(els, selection, dx, dy));
          return;
        }
        if (e.key === 'Escape' && selection.length > 0) { e.preventDefault(); selectElement(null); return; }
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && selectedId) {
        e.preventDefault();
        const current = draft?.layout.elements.find((el) => el.id === selectedId);
        if (multiSelectedRef.current.length > 1) removeElements(multiSelectedRef.current);
        else if (e.shiftKey && current?.groupId) removeGroup(current.groupId);
        else removeElement(selectedId);
      }
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd' && selectedId) { e.preventDefault(); duplicateElement(selectedId); }
      else if (!e.ctrlKey && !e.metaKey && !e.altKey && e.key.toLowerCase() === 'v' && selectedLayerId) {
        e.preventDefault();
        togglePluginEditor(selectedLayerId);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, selectedId, draft, presets, sets, currentPreset, selectedLayerId, openEditors, masterMuted, computerKeyboardMidi]);

  if (mode === 'perform') {
    const elements = performElements;
    // O mesmo patch que ↓ seleciona (roteiro P4: "próximo patch" na tela de performance).
    const performNext = neighbourPatch(presets, currentPreset?.id, 1);
    const performListTerm = performListQuery.trim().toLowerCase();
    const performAllGroups = groupPatchesBySet(presets, sets);
    const performListRows = presets.filter((patch) => {
      if (!performListTerm) return true;
      const setName = sets.find((set) => set.id === patch.setId)?.name ?? '';
      return `${patch.name} ${String(patch.programNumber + 1)} ${patch.shortcut ?? ''} ${setName}`
        .toLowerCase()
        .includes(performListTerm);
    });
    const performGroups = groupPatchesBySet(performListRows, sets);
    const togglePerformSet = (key: string) => {
      setPerformCollapsedSets((current) =>
        current.includes(key) ? current.filter((item) => item !== key) : [...current, key]
      );
    };
    return (
      <div className="flex h-full flex-col text-slate-200" style={{ background: '#1C1C1E' }}>
        <div
          className="flex h-14 shrink-0 items-center gap-3 border-b px-4 text-xs"
          style={{ background: 'linear-gradient(to bottom, #4A4A4D, #333335)', borderColor: '#0E0E10' }}
        >
          <PatchLcd
            programNumber={currentPreset?.programNumber ?? appStatus.currentProgramNumber}
            patchName={currentPreset?.name ?? null}
            tempo={appStatus.tempo}
          />
          <span className="font-semibold" style={{ color: '#EDEDEF' }}>{concertName}</span>
          {performNext && (
            <span
              className="max-w-[16rem] truncate rounded px-2 py-1"
              style={{ background: '#2A2A2D', color: '#9A9AA0' }}
              title="↓ toca este patch"
              data-testid="perform-next-patch"
            >
              <span>Próximo:</span>{' '}
              <span style={{ color: '#EDEDEF' }}>
                {String(performNext.programNumber + 1).padStart(3, '0')} — {performNext.name}
                {performNext.skipped ? ' (skip)' : ''}
              </span>
            </span>
          )}
          <span style={{ color: '#9A9AA0' }}>Perform — Esc sai da tela cheia · ↑/↓ troca patch</span>
          {performQuery && (
            <span className="rounded px-2 py-1 text-[11px] font-bold" style={{ background: '#0A84FF', color: '#fff' }}>
              {performQuery}
            </span>
          )}
          {masterMuted && (
            <span className="rounded px-2 py-1 text-[11px] font-bold" style={{ background: '#FF554D', color: '#1A1A1A' }}>
              MASTER MUDO
            </span>
          )}
          {recordingStatus === 'converting' ? (
            <span className="rounded px-2 py-1 text-[11px] font-bold" style={{ background: '#FF9F0A', color: '#1A1A1A' }}>
              CONVERTENDO
            </span>
          ) : recordingStatus === 'recording' ? (
            <span className="rounded px-2 py-1 text-[11px] font-bold" style={{ background: '#FF453A', color: '#fff' }} title={recordingPath ?? undefined}>
              ● GRAVANDO
            </span>
          ) : null}
          <select
            className="ml-2 rounded-lg px-2 py-1 text-xs outline-none"
            style={{ border: '1px solid #3A3A3C', background: '#1F1F21', color: '#EDEDEF' }}
            value={currentPreset?.id ?? ''}
            onChange={(e) => {
              const p = presets.find((x) => x.id === e.target.value);
              if (p) onSelectPreset(p);
            }}
          >
            <option value="">Selecionar patch…</option>
            {performAllGroups.map((group) => {
              const groupShortcut = group.setId
                ? sets.find((set) => set.id === group.setId)?.shortcut
                : undefined;
              return (
                <optgroup
                  key={group.key}
                  label={groupShortcut ? `${group.name} [${groupShortcut}]` : group.name}
                >
                  {group.patches.map((p) => (
                    <option key={p.id} value={p.id}>
                      {String(p.programNumber + 1).padStart(3, '0')} — {p.name}{p.skipped ? ' (skip)' : ''}
                    </option>
                  ))}
                </optgroup>
              );
            })}
          </select>
          <button
            className="hw-squarebtn px-3 py-1.5 text-xs disabled:opacity-50"
            onClick={() => void toggleRecording()}
            disabled={recordingStatus === 'converting'}
            title={recordingPath
              ? `Parar e salvar em ${recordingPath}`
              : 'Gravar saída do concert com o formato escolhido nas preferências (Ctrl+R)'}
            style={recordingStatus !== 'idle' ? { color: '#FF8A80', borderColor: '#FF554D' } : undefined}
          >
            {recordingStatus === 'converting'
              ? 'Convertendo…'
              : recordingStatus === 'recording'
                ? 'Parar gravação'
                : 'Gravar'}
          </button>
          <button
            className="hw-squarebtn px-3 py-1.5 text-xs"
            onClick={() => setTunerOpen(true)}
            title="Afinador (Ctrl+Shift+T)"
          >
            Afinador
          </button>
          <button
            className={`hw-squarebtn px-3 py-1.5 text-xs${metronomeOn ? ' on' : ''}`}
            onClick={toggleMetronome}
            title={metronomeOn ? 'Metrônomo ligado — clique para parar' : 'Metrônomo desligado — clique para começar'}
            style={metronomeOn ? { color: '#30D158', borderColor: '#30D158' } : undefined}
          >
            Metrônomo
          </button>
          <button
            className="hw-squarebtn px-2 py-1.5 text-xs"
            onClick={() => setConcertSettingsTab('metronome')}
            title="Ajustes do metrônomo — compasso e volume"
            aria-label="Ajustes do metrônomo"
            style={{ color: '#9A9AA0' }}
          >
            ⚙
          </button>
          <button
            className="hw-squarebtn px-3 py-1.5 text-xs"
            onClick={() => setSettingsTab('general')}
            title="Configurações"
          >
            Configurações
          </button>
          <button
            className="hw-squarebtn px-3 py-1.5 text-xs"
            onClick={() => setPerformListOpen((open) => !open)}
            title="Mostrar/ocultar lista de patches"
          >
            {performListOpen ? 'Ocultar lista' : 'Patch List'}
          </button>
          <button
            className="hw-squarebtn ml-auto px-3 py-1.5"
            onClick={() => changeMode('edit')}
          >
            Sair do Perform
          </button>
        </div>
        <div className="flex min-h-0 flex-1">
          {performListOpen && (
            <aside
              className="flex w-[240px] shrink-0 flex-col border-r"
              style={{ borderColor: '#303032', background: '#1A1A1C' }}
            >
              <div className="border-b px-3 py-2" style={{ borderColor: '#303032' }}>
                <div className="hw-label">Patch List</div>
                <input
                  value={performListQuery}
                  onChange={(event) => setPerformListQuery(event.target.value)}
                  placeholder="Buscar patch…"
                  className="mt-2 w-full rounded-lg border px-2 py-1.5 text-[11px] text-slate-100 outline-none focus:border-[#0A84FF]"
                  style={{ borderColor: '#3A3A3C', background: '#242426' }}
                />
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto p-1.5">
                {performGroups.length === 0 && (
                  <div className="p-3 text-center text-[11px]" style={{ color: '#8E8E93' }}>
                    Nenhum patch.
                  </div>
                )}
                {performGroups.map((group) => {
                  // Durante a busca, abre todos os grupos para mostrar o resultado.
                  const collapsed = !performListTerm && performCollapsedSets.includes(group.key);
                  const groupShortcut = group.setId
                    ? sets.find((set) => set.id === group.setId)?.shortcut
                    : undefined;
                  return (
                    <section key={group.key} className="mb-1">
                      <button
                        onClick={() => togglePerformSet(group.key)}
                        className="flex w-full items-center gap-1 rounded px-1.5 py-1 text-left text-[10px] font-semibold"
                        style={{ background: 'rgba(255,255,255,0.05)', color: '#D1D1D6' }}
                        title={collapsed ? `Expandir ${group.name}` : `Recolher ${group.name}`}
                      >
                        <span className="w-3 shrink-0 text-center" style={{ color: '#8E8E93' }}>
                          {collapsed ? '▸' : '▾'}
                        </span>
                        <span className="shrink-0">📁</span>
                        <span className="min-w-0 flex-1 truncate">{group.name}</span>
                        {groupShortcut && (
                          <span className="shrink-0 rounded px-1 py-0.5 text-[8px] font-semibold" style={{ background: '#2C2C2E', color: '#9AD1FF', border: '1px solid #3A3A3C' }}>
                            {groupShortcut}
                          </span>
                        )}
                        <span style={{ color: '#8E8E93' }}>{group.patches.length}</span>
                      </button>
                      {!collapsed && group.patches.map((patch) => {
                        const active = patch.id === currentPreset?.id;
                        return (
                          <button
                            key={patch.id}
                            onClick={() => onSelectPreset(patch)}
                            className="mb-1 flex w-full items-center gap-1.5 rounded-lg px-2 py-1.5 text-left text-[11px]"
                            style={active
                              ? { background: 'rgba(10,132,255,0.26)', color: '#FFFFFF' }
                              : { color: '#D1D1D6' }}
                          >
                            <span className="w-8 shrink-0 text-right tabular-nums" style={{ color: active ? '#CFE5FF' : '#8E8E93' }}>
                              {String(patch.programNumber + 1).padStart(3, '0')}
                            </span>
                            <span className="min-w-0 flex-1 truncate">
                              <span className="block truncate font-medium">{patch.name}</span>
                              {patch.skipped && (
                                <span className="block truncate text-[9px]" style={{ color: '#8E8E93' }}>skip</span>
                              )}
                            </span>
                            {patch.shortcut && (
                              <span className="shrink-0 rounded px-1 py-0.5 text-[9px] font-semibold" style={{ background: '#2C2C2E', color: '#9AD1FF', border: '1px solid #3A3A3C' }}>
                                {patch.shortcut}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </section>
                  );
                })}
              </div>
            </aside>
          )}
          <div className="relative min-h-0 flex-1" style={{ background: 'radial-gradient(circle at 50% 0%, #2A2A2D, #1C1C1E 70%)' }}>
          {currentPreset ? (
            <>
              <div className="pointer-events-none absolute left-0 right-0 top-3 z-10 text-center">
                <div className="text-2xl font-semibold text-white" style={{ textShadow: '0 2px 8px rgba(0,0,0,0.6)' }}>{currentPreset.name}</div>
                <div className="text-[11px]" style={{ color: '#8E8E93' }}>Programa {currentPreset.programNumber + 1} · Canal {currentPreset.midiChannel + 1}</div>
              </div>
              <FitToView elements={elements} topInset={64}>
                {elements.map((el) => (
                  <StageControl
                    key={el.id}
                    element={el}
                    channel={currentPreset.midiChannel}
                    layoutMode="absolute"
                    activeNotes={activeNotes}
                    onMidiMessage={onMidiMessage}
                    onSetVstParameter={onSetVstParameter}
                    onSetPatchSend={changePatchSend}
                    onSetMappedParameter={setMappedParameter}
                    onSetInsertBypass={(owner, slot, bypass) => {
                      void window.electronAPI.vstInsertBypass(owner, slot, bypass);
                    }}
                    onSetStompParameter={(owner, slot, parameterId, value) => {
                      void setVstParameter(owner, parameterId, value, slot);
                    }}
                    keyboardZones={keyboardZones}
                    selectedZoneId={selectedLayerId}
                    onZoneClick={selectZone}
                    resetValue={performResetValues.get(el.id)}
                    playbackState={playbackState}
                    onLoadPlayback={() => void handleLoadPlayback()}
                    onPlayPlayback={() => void handlePlayPlayback()}
                    onStopPlayback={() => void handleStopPlayback()}
                    audioInput={currentPreset.audioInput}
                    audioInputState={audioInputState}
                    audioInputChannels={ctx.audioDevices?.current?.inputChannels ?? 0}
                    audioInputEditable={!!draft}
                    onAudioInputChange={changeAudioInput}
                    onEnableAudioInput={addAudioInput}
                    onDisableAudioInput={removeAudioInput}
                    onResetAudioFeedback={resetAudioFeedback}
                    onKeepAudioInputMuted={keepAudioInputMuted}
                    onDisableAudioFeedbackProtection={disableAudioFeedbackProtection}
                  />
                ))}
              </FitToView>
              {elements.length === 0 && (
                <div className="absolute inset-0 flex items-center justify-center text-sm" style={{ color: '#636366' }}>
                  Patch sem controles — volte ao Layout para adicionar.
                </div>
              )}
            </>
          ) : (
            <div className="flex h-full items-center justify-center text-sm" style={{ color: '#8E8E93' }}>
              Nenhum patch selecionado — escolha na lista ou com ↑/↓.
            </div>
          )}
        </div>
        </div>
        {settingsTab && (
          <SettingsModal initialTab={settingsTab} onClose={() => setSettingsTab(null)} />
        )}
        {concertSettingsTab && concertSettings && (
          <ConcertSettingsModal
            settings={concertSettings}
            tempo={appStatus.tempo}
            onChange={updateConcertSettings}
            onTempoChange={(tempo) => void setAppStatus({ tempo })}
            midiInputNames={midiInputNames}
            initialTab={concertSettingsTab}
            onClose={() => setConcertSettingsTab(null)}
          />
        )}
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col text-slate-200" style={{ background: '#1C1C1E' }}>
      <ModeToolbar
        mode={mode}
        onModeChange={changeMode}
        concertName={concertName}
        onConcertNameChange={setConcertName}
        tempo={appStatus.tempo}
        onTempoChange={(tempo) => void setAppStatus({ tempo })}
        programNumber={appStatus.currentProgramNumber}
        presetCount={presets.length}
        currentPresetName={currentPreset?.name ?? null}
        midiLastMessage={midiLastMessage}
        midiOutPulse={midiOutPulse}
        computerKeyboardMidi={computerKeyboardMidi}
        onToggleComputerKeyboardMidi={() => void updatePreferences({
          computerKeyboardMidi: !computerKeyboardMidi,
        })}
        isMetronomeOn={metronomeOn}
        onToggleMetronome={toggleMetronome}
        onOpenConcertSettings={() => setConcertSettingsTab('metronome')}
        onPanic={panic}
        onOpenSettings={(tab) => setSettingsTab(tab)}
        onSave={() => void ctx.saveConcert()}
        onUndo={() => void ctx.undoAction()}
        onRedo={() => void ctx.redoAction()}
        dirty={ctx.concertDirty}
      />
      <div className="flex min-h-0 flex-1">
        {mode === 'layout' ? (
          <Inspector
            orientation="left"
            mode="layout"
            draft={draft}
            presets={presets}
            sets={sets}
            scannedPlugins={scannedPlugins}
            scannedParams={scannedParams}
            selectedElement={selected}
            selectedLayerId={selectedLayerId}
            selectedPlugin={selectedLoadedPlugin}
            onLoadPresetAsNewStrip={loadPresetAsNewStrip}
            onApplyPresetToSelected={applyPresetToSelected}
            onLayerRangeChange={(assignment, layerId, minNote, maxNote) => void changeLayerRange(assignment, layerId, minNote, maxNote)}
            onLayerVelocityChange={(assignment, layerId, velocityMin, velocityMax) => void changeLayerVelocity(assignment, layerId, velocityMin, velocityMax)}
            transposeTotal={(activePreset?.transpose ?? 0) + (currentSet?.transpose ?? 0) + (concertSettings?.midi.transpose ?? 0)}
            onPatchChange={updateDraft}
            onUpdateElement={updateElement}
            onRemoveElement={removeElement}
            onRemoveGroup={removeGroup}
            onDuplicateElement={duplicateElement}
            onBringFront={bringFront}
            onSendBack={sendBack}
            patchSends={(draft ?? currentPreset)?.master?.sends ?? defaultPatchSends()}
            onSetPatchSend={(aux, levelDb) => void changePatchSend(aux, levelDb)}
            auxBuses={concertSettings?.buses.aux ?? []}
            onSelectElement={(id) => onSelectedId(id)}
            onSave={onSaveDraft}
            saving={saving}
          />
        ) : (
          <PatchList
          presets={presets}
          sets={sets}
          currentPresetId={currentPreset?.id ?? null}
          concertName={concertName}
          concertSelected={concertSelected}
          onSelectConcert={() => {
            setConcertSelected(true);
            onSelectedId(null);
          }}
          onSelectPreset={(preset) => { setConcertSelected(false); onSelectPreset(preset); }}
          onEditPreset={onEditPreset}
          onNewPatch={onNewPatch}
          onNewSet={() => createSet()}
          onRenameSet={renameSet}
          onDeleteSet={deleteSet}
          onSetTranspose={(setId, semitones) => updateSet(setId, { transpose: semitones })}
          onSetShortcut={(setId, shortcut) => updateSet(setId, { shortcut })}
          onToggleSetExpanded={toggleSetExpanded}
          onToggleSetSkipped={toggleSetSkipped}
          onTogglePresetSkipped={(id) => void togglePresetSkipped(id)}
          onReorderSets={reorderSets}
          onResetProgramNumbers={() => void resetProgramNumbers()}
          onCopyPatches={copyPatches}
          onPastePatches={pastePatches}
          onDuplicatePatches={duplicatePatches}
          onDeletePatches={deletePatches}
          onNewPatchFromSelection={newPatchFromSelection}
          onNewSetFromSelection={newSetFromSelection}
          onRegenerateLayouts={regenerateLayouts}
          concertActive={ctx.concertActive}
          onExportPatch={(id) => void exportPatch(id)}
          onImportPatch={() => void importPatch().then((imported) => { if (imported) onSelectPreset(imported); })}
          onExportSet={(id) => void exportSet(id)}
          onImportSet={() => void importSet()}
          onMovePatches={movePatches}
          />
        )}
        <main className="flex min-h-0 min-w-0 flex-1 flex-col">
          <div className="flex items-center justify-between gap-3 border-b px-4 py-1.5 text-xs" style={{ borderColor: '#303032' }}>
            <span className="shrink-0 font-medium text-white">
              {mode === 'layout' ? 'Layout' : 'Workspace — Edit + Mapping'}
            </span>
            <div className="ml-auto flex min-w-0 items-center gap-3">
              {mode === 'edit' && (draft ?? currentPreset) && (
                <div className="flex shrink-0 items-center gap-1" aria-label="Zoom do workspace">
                  <button
                    type="button"
                    className="rounded px-2 py-0.5 text-[10px] font-semibold"
                    style={editZoom === 'fit'
                      ? { background: '#0A84FF', color: '#FFFFFF' }
                      : { background: '#3A3A3C', color: '#E5E5EA' }}
                    aria-pressed={editZoom === 'fit'}
                    title="Mostrar o layout inteiro na janela"
                    onClick={() => setEditZoom('fit')}
                  >
                    Ajustar
                  </button>
                  <button
                    type="button"
                    className="hw-squarebtn px-2 py-0.5 text-[10px]"
                    title="Diminuir zoom"
                    onClick={zoomEditOut}
                  >
                    −
                  </button>
                  <span className="w-10 text-center text-[10px] tabular-nums" style={{ color: '#C6C6CB' }}>
                    {Math.round(editScale * 100)}%
                  </span>
                  <button
                    type="button"
                    className="hw-squarebtn px-2 py-0.5 text-[10px]"
                    title="Aumentar zoom"
                    onClick={zoomEditIn}
                  >
                    +
                  </button>
                </div>
              )}
              <span className="truncate" style={{ color: '#9A9AA0' }}>
                {(draft ?? currentPreset) ? `${(draft ?? currentPreset)?.name} · ${(draft ?? currentPreset)?.layout.elements.length ?? 0} controle(s)${draft ? ' · editando (não salvo)' : ''}` : 'Nenhum patch'}
              </span>
              {mode === 'layout' && concertSettings && (
                <button
                  type="button"
                  className="hw-squarebtn shrink-0 px-2.5 py-1 text-[11px]"
                  onClick={() => setConcertSettingsTab('metronome')}
                  title="Ajustes do metrônomo — BPM, compasso e volume"
                >
                  Metrônomo…
                </button>
              )}
              {mode === 'layout' && (
                <button
                  type="button"
                  className="shrink-0 rounded-lg px-3 py-1 text-[11px] font-semibold hover:brightness-110 disabled:opacity-50"
                  style={{ background: '#0A84FF', color: '#FFFFFF' }}
                  onClick={() => void onSaveDraft()}
                  disabled={!draft || saving}
                  title={draft ? 'Salvar o patch em edição (Ctrl+S)' : 'Nenhum patch em edição'}
                >
                  {saving ? 'Salvando…' : 'Salvar patch'}
                </button>
              )}
              {masterMuted && (
                <span className="shrink-0 rounded px-2 py-0.5 text-[10px] font-bold" style={{ background: '#FF554D', color: '#1A1A1A' }}>
                  MASTER MUDO
                </span>
              )}
            </div>
          </div>
          {error && <div className="border-b border-red-900 bg-red-950/40 px-4 py-1 text-[11px] text-red-300">{error}</div>}
          <div data-workspace-region className="min-h-0 flex-1 overflow-hidden p-2">
            <div className="flex h-full">
              {mode === 'layout' && (
                <div className="w-[200px] shrink-0 overflow-y-auto border-r" style={{ borderColor: '#0E0E10', background: '#262628' }}>
                  <PatchList
                    compact
                    presets={presets}
                    sets={sets}
                    currentPresetId={currentPreset?.id ?? null}
                    concertName={concertName}
                    concertSelected={concertSelected}
                    onSelectConcert={() => { setConcertSelected(true); onSelectedId(null); }}
                    onSelectPreset={(preset) => { setConcertSelected(false); onSelectPreset(preset); }}
                    onEditPreset={onEditPreset}
                    onNewPatch={onNewPatch}
                    onNewSet={() => createSet()}
                    onRenameSet={renameSet}
                    onDeleteSet={deleteSet}
                    onSetTranspose={(setId, semitones) => updateSet(setId, { transpose: semitones })}
                    onSetShortcut={(setId, shortcut) => updateSet(setId, { shortcut })}
                    onToggleSetExpanded={toggleSetExpanded}
                    onToggleSetSkipped={toggleSetSkipped}
                    onTogglePresetSkipped={(id) => void togglePresetSkipped(id)}
                    onReorderSets={reorderSets}
                    onResetProgramNumbers={() => void resetProgramNumbers()}
                    onCopyPatches={copyPatches}
                    onPastePatches={pastePatches}
                    onDuplicatePatches={duplicatePatches}
                    onDeletePatches={deletePatches}
                    onNewPatchFromSelection={newPatchFromSelection}
                    onNewSetFromSelection={newSetFromSelection}
                    onRegenerateLayouts={regenerateLayouts}
                    concertActive={ctx.concertActive}
                    onExportPatch={(id) => void exportPatch(id)}
                    onImportPatch={() => void importPatch().then((imported) => { if (imported) onSelectPreset(imported); })}
                    onExportSet={(id) => void exportSet(id)}
                    onImportSet={() => void importSet()}
                    onMovePatches={movePatches}
                  />
                </div>
              )}
              <div className="min-h-0 flex-1 overflow-hidden p-2">
            {(draft ?? currentPreset) ? (
              <FixedCanvas
                zoom={mode === 'edit' ? editZoom : 'fit'}
                scrollable={mode === 'edit'}
                onScaleChange={mode === 'edit' ? setEditScale : undefined}
                onWheelZoom={mode === 'edit'
                  ? (direction, currentScale) => setEditZoom((previous) => {
                    const base = typeof previous === 'number' ? previous : currentScale;
                    const next = Math.round((base + direction * EDIT_ZOOM_STEP) * 100) / 100;
                    return Math.max(EDIT_ZOOM_MIN, Math.min(EDIT_ZOOM_MAX, next));
                  })
                  : undefined}
                focusY={editFocusElement ? editFocusElement.y + editFocusElement.height / 2 : undefined}
                focusKey={editFocusElement
                  ? `${(draft ?? currentPreset)?.id ?? 'patch'}:${editFocusElement.id}`
                  : undefined}
                children={(scale, canvasW, canvasH) => (
                  <>
                    <ComposerCanvas
                      elements={displayElements}
                      selectedId={selectedId}
                      selectedIds={multiSelectedIds}
                      armed={mode === 'layout' && armedKey !== null && !!draft}
                      locked={!draft}
                      movable={mode === 'layout'}
                      previewKeyboard={mode === 'edit'}
                      interactivePreview={false}
                      channel={(draft ?? currentPreset)?.midiChannel ?? 0}
                      onCanvasClick={(x, y) => {
                        const item = findPaletteItem(armedKey);
                        if (item) placeItems(item, x, y);
                      }}
                      onDropKey={(key, x, y) => {
                        const item = findPaletteItem(key);
                        if (item) placeItems(item, x, y);
                      }}
                      onSelect={selectElement}
                      onSelectMany={mode === 'layout' && draft ? selectMany : undefined}
                      onContextMenu={mode === 'layout' && draft
                        ? (id, x, y) => setLayoutMenu({ id, x, y })
                        : undefined}
                      onMove={moveElement}
                      onResize={(id, width, height) => updateElement(id, { width, height })}
                      onMidiMessage={onMidiMessage}
                      onSetVstParameter={onSetVstParameter}
                      onSetPatchSend={changePatchSend}
                      onSetMappedParameter={setMappedParameter}
                      onSetMasterVolume={(volumeDb) => {
                        void setVstMasterMix({ volumeDb });
                        if (concertSettings) updateConcertSettings({ masterVolumeDb: volumeDb });
                      }}
                      keyboardZones={keyboardZones}
                      selectedZoneId={selectedLayerId}
                      onZoneClick={selectZone}
                      playbackState={playbackState}
                      onLoadPlayback={() => void handleLoadPlayback()}
                      onPlayPlayback={() => void handlePlayPlayback()}
                      onStopPlayback={() => void handleStopPlayback()}
                      audioInput={(draft ?? currentPreset)?.audioInput}
                      audioInputState={audioInputState}
                      audioInputChannels={ctx.audioDevices?.current?.inputChannels ?? 0}
                      audioInputEditable={!!draft}
                      onAudioInputChange={changeAudioInput}
                      onEnableAudioInput={addAudioInput}
                      onDisableAudioInput={removeAudioInput}
                      onResetAudioFeedback={resetAudioFeedback}
                      onKeepAudioInputMuted={keepAudioInputMuted}
                      onDisableAudioFeedbackProtection={disableAudioFeedbackProtection}
                      scale={scale}
                      canvasWidth={canvasW}
                      canvasHeight={canvasH}
                    />
                    {!draft && (
                      <div className="mt-2 rounded-lg px-3 py-1.5 text-[11px]" style={{ border: '1px solid rgba(10,132,255,0.4)', background: 'rgba(10,132,255,0.08)', color: '#EDEDEF' }}>
                        Visualizando patch salvo. Clique em um patch → Editar (✎) ou crie um novo para desenhar o layout.
                      </div>
                    )}
                    {draft && mode === 'layout' && multiSelectedIds.length > 1 && (
                      <div className="mt-2 flex flex-wrap items-center gap-1 rounded-lg px-2 py-1 text-[11px]" style={{ border: '1px solid #3A3A3C', background: 'rgba(36,36,38,0.9)', color: '#C6C6CB' }} data-arrange-toolbar>
                        <span className="mr-1">{multiSelectedIds.length} selecionados</span>
                        {([
                          ['⇤', 'Alinhar à esquerda', () => alignSelection('left')],
                          ['⇥', 'Alinhar à direita', () => alignSelection('right')],
                          ['⤒', 'Alinhar no topo', () => alignSelection('top')],
                          ['⤓', 'Alinhar na base', () => alignSelection('bottom')],
                          ['↔', 'Centralizar na horizontal', () => alignSelection('center-h')],
                          ['↕', 'Centralizar na vertical', () => alignSelection('center-v')],
                          ['⋯', 'Distribuir na horizontal', () => arrangeElements((els) => distributeElements(els, currentSelection(), 'horizontal'))],
                          ['⋮', 'Distribuir na vertical', () => arrangeElements((els) => distributeElements(els, currentSelection(), 'vertical'))],
                          ['▣', 'Mesmo tamanho', () => selectedId && arrangeElements((els) => matchSize(els, currentSelection(), selectedId, 'both'))],
                          ['⧉', 'Agrupar (Ctrl+G)', () => arrangeElements((els) => groupElements(els, currentSelection()))],
                          ['⧈', 'Desagrupar (Ctrl+Shift+G)', () => arrangeElements((els) => ungroupElements(els, currentSelection()))],
                        ] as Array<[string, string, () => void]>).map(([icon, title, run]) => (
                          <button key={title} type="button" title={title} aria-label={title} className="h-6 min-w-6 rounded px-1.5 hover:bg-[#3A3A3C]" onClick={run}>
                            {icon}
                          </button>
                        ))}
                      </div>
                    )}
                    {draft && mode === 'layout' && multiSelectedIds.length <= 1 && (
                      <div className="mt-2 rounded-lg px-3 py-1.5 text-[11px]" style={{ border: '1px solid #3A3A3C', background: 'rgba(36,36,38,0.9)', color: '#9A9AA0' }}>
                        Arraste no fundo para selecionar vários (ou Shift+clique, Ctrl+A). Botão direito: alinhar, agrupar, copiar. Setas movem (Shift = 8 px).
                      </div>
                    )}
                    {layoutMenu && draft && mode === 'layout' && (
                      <ContextMenu
                        x={layoutMenu.x}
                        y={layoutMenu.y}
                        items={layoutMenuItems(layoutMenu.id)}
                        onClose={() => setLayoutMenu(null)}
                      />
                    )}
                  </>
                )}
              />
            ) : !ctx.concertActive ? (
              <div className="flex h-full items-center justify-center">
                <div className="text-center">
                  <div className="mb-2 text-4xl" style={{ color: '#0A84FF' }}>♫</div>
                  <div className="font-semibold text-white">Nenhum concert aberto</div>
                  <p className="my-2 text-xs" style={{ color: '#9A9AA0' }}>
                    Abra um arquivo .preseter ou crie um concert a partir de um template.
                  </p>
                  <div className="mt-3 flex items-center justify-center gap-2">
                    <button
                      className="rounded-lg px-4 py-2 text-sm font-semibold"
                      style={{ background: '#0A84FF', color: '#FFFFFF' }}
                      onClick={() => void ctx.openTemplatePicker()}
                    >
                      Novo concert
                    </button>
                    <button
                      className="rounded-lg px-4 py-2 text-sm font-semibold"
                      style={{ border: '1px solid #3A3A3C', background: '#2C2C2E', color: '#EDEDEF' }}
                      onClick={() => void ctx.openConcertFile()}
                    >
                      Abrir concert…
                    </button>
                  </div>
                </div>
              </div>
            ) : presets.length === 0 ? (
              <div className="flex h-full items-center justify-center">
                <div className="text-center">
                  <div className="mb-2 text-4xl" style={{ color: '#0A84FF' }}>♫</div>
                  <div className="font-semibold text-white">Concert vazio</div>
                  <p className="my-2 text-xs" style={{ color: '#9A9AA0' }}>Crie um Set e o primeiro Patch na Patch List.</p>
                  <button className="rounded-lg px-4 py-2 text-sm font-semibold" style={{ background: '#0A84FF', color: '#FFFFFF' }} onClick={() => onNewPatch(undefined)}>
                    Criar primeiro patch
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex h-full items-center justify-center">
                <div className="text-center">
                  <div className="mb-2 text-4xl" style={{ color: '#0A84FF' }}>♫</div>
                  <div className="font-semibold text-white">
                    {ctx.loadProgress?.active ? 'Carregando patch…' : 'Selecione um patch'}
                  </div>
                  <p className="my-2 text-xs" style={{ color: '#9A9AA0' }}>
                    Escolha um patch na Patch List para abrir o palco.
                  </p>
                </div>
              </div>
            )}
              </div>
            </div>
          </div>

          {concertSelected && concertSettings && mode !== 'layout' ? (
            <ConcertSettingsPanel
              settings={concertSettings}
              tempo={appStatus.tempo}
              onChange={updateConcertSettings}
              onTempoChange={(tempo) => void setAppStatus({ tempo })}
              midiInputNames={midiInputNames}
            />
          ) : mode !== 'layout' && draft ? (
            <Inspector
              mode="edit"
              draft={draft}
              presets={presets}
              sets={sets}
              scannedPlugins={scannedPlugins}
              scannedParams={scannedParams}
              selectedElement={selected}
              selectedLayerId={selectedLayerId}
              selectedPlugin={selectedLoadedPlugin}
              onLoadPresetAsNewStrip={loadPresetAsNewStrip}
              onApplyPresetToSelected={applyPresetToSelected}
              onLayerRangeChange={(assignment, layerId, minNote, maxNote) => void changeLayerRange(assignment, layerId, minNote, maxNote)}
              onLayerVelocityChange={(assignment, layerId, velocityMin, velocityMax) => void changeLayerVelocity(assignment, layerId, velocityMin, velocityMax)}
              transposeTotal={(activePreset?.transpose ?? 0) + (currentSet?.transpose ?? 0) + (concertSettings?.midi.transpose ?? 0)}
              onPatchChange={updateDraft}
              onUpdateElement={updateElement}
              onRemoveElement={removeElement}
              onRemoveGroup={removeGroup}
              onDuplicateElement={duplicateElement}
              onBringFront={bringFront}
              onSendBack={sendBack}
              patchSends={(draft ?? currentPreset)?.master?.sends ?? defaultPatchSends()}
              onSetPatchSend={(aux, levelDb) => void changePatchSend(aux, levelDb)}
              auxBuses={concertSettings?.buses.aux ?? []}
              onSelectElement={(id) => onSelectedId(id)}
              onSave={onSaveDraft}
              saving={saving}
            />
          ) : null}
          {mode === 'layout' && (
            <ControlPalette armedKey={armedKey} onArm={armItem} />
          )}
        </main>
        {mode === 'edit' && (
          <ChannelStrips
            preset={draft ?? currentPreset}
            editable={!!draft}
            scannedPlugins={scannedPlugins}
            loadedPlugins={loadedPlugins}
            mixState={mixState}
            masterSettings={{
              ...((draft ?? currentPreset)?.master ?? fallbackPatchMaster()),
              output: 1,
              enabled: true,
            }}
            auxBuses={concertSettings?.buses.aux ?? []}
            focusedSendAux={selectedSendAux}
            concertStrips={concertStrips}
            setStrips={currentSet?.strips ?? []}
            setName={currentSet?.name ?? null}
            setOverrides={currentSet?.stripOverrides}
            availableOutputPairs={availableOutputPairs}
            onRequestScan={scanVstPlugins}
            onAdd={addLayer}
            onDropSampleFile={addSamplerLayer}
            onAddSampler={createEmptySamplerLayer}
            onAddSplit={addSplitLayer}
            onLearnSplitNote={learnSplitNote}
            onRemove={removeLayer}
            onCopy={copyLayer}
            onReplace={replaceLayer}
            focusLayerId={focusLayerId}
            onAddInsert={addInsert}
            onRemoveInsert={removeInsertFromStrip}
            onToggleInsertBypass={toggleInsertBypass}
            onOpenInsertEditor={openInsertEditor}
            onSetSend={(layerId, aux, levelDb) => void changeLayerSend(layerId, aux, levelDb)}
            onSetLayerPatchSend={(layerId, levelDb) => void changeLayerPatchSend(layerId, levelDb)}
            onSetArp={(layerId, arp) => void changeLayerArp(layerId, arp)}
            onSetLayerOutput={(layerId, output) => void changeLayerOutput(layerId, output)}
            onSetBusMix={(bus, update) => void changeBusMix(bus, update)}
            onAddBusInsert={addBusInsert}
            onRemoveBusInsert={removeBusInsert}
            onToggleBusInsertBypass={toggleBusInsertBypass}
            onOpenBusInsertEditor={openBusInsertEditor}
            onAddStrip={addStrip}
            onRemoveStrip={removeStrip}
            onRenameStrip={renameStrip}
            onSetStripValue={changeStripValue}
            onSetStripInserts={changeStripInserts}
            onRevertStripAttribute={revertStripAttribute}
            onSelectedLayerChange={setSelectedLayerId}
            onOpenEditor={togglePluginEditor}
            editorOpenLayerIds={openEditors}
            onSetParameter={(layerId, parameterId, value) => void setVstParameter(layerId, parameterId, value)}
            onSetLayerMix={(layerId, update) => void changeLayerMix(layerId, update)}
            onSetMasterMix={(update) => void changeMasterMix(update)}
            externalMidiEnabled={preferences?.externalMidiEnabled ?? false}
            onAddExternalMidi={openNewExternalMidi}
            onEditExternalMidi={openEditExternalMidi}
            onUpdateExternalMidi={updateExternalMidi}
            onSendExternalMidi={(portName, message) => void sendExternalMidi(portName, message)}
          />
        )}
      </div>
      <div className="flex h-6 shrink-0 items-center gap-4 border-t px-4 text-[10px]" style={{ borderColor: '#3A3A3C', background: '#1F1F21', color: '#9A9AA0' }}>
        <span>Programa {appStatus.currentProgramNumber + 1}</span>
        <span>Patches: {presets.length} · Sets: {sets.length}</span>
        {midiLastMessage && <span className="truncate" style={{ color: '#30D158' }}>{midiLastMessage}</span>}
        {toast && <span className="truncate" style={{ color: '#EDEDEF' }}>{toast}</span>}
        {actionNotice && <span className="truncate" style={{ color: '#FFD60A' }}>{actionNotice}</span>}
        <span className="ml-auto" style={{ color: ctx.audioDevices?.running ? '#30D158' : '#9A9AA0' }}>
          {ctx.audioDevices?.running ? 'Áudio ativo' : 'Áudio parado — configure em Configurações'}
        </span>
      </div>
      {settingsTab && (
        <SettingsModal initialTab={settingsTab} onClose={() => setSettingsTab(null)} />
      )}
      {nativeWindow && (() => {
        const targetPreset = draft ?? currentPreset;
        const assignment = (targetPreset?.plugins ?? []).find(
          (item, index) => (item.layerId ?? `${targetPreset?.id}:layer:${index}`) === nativeWindow.layerId
        );
        if (!assignment || !targetPreset) return null;
        return (
          <NativeInstrumentWindow
            kind={nativeWindow.kind}
            layerId={nativeWindow.layerId}
            onOpenStore={() => {
              setNativeWindow(null);
              setSettingsTab('store');
            }}
            assignment={assignment}
            {...learnHandlersFor(nativeWindow.layerId, assignment, true)}
            transportPlaying={appStatus.isPlaying}
            onToggleTransport={() => {
              void setAppStatus({ isPlaying: !appStatus.isPlaying });
              setActionNotice(appStatus.isPlaying ? 'Stop' : 'Play');
            }}
            onClose={() => setNativeWindow(null)}
            onSave={async () => {
              const next = { ...targetPreset, updatedAt: Date.now() };
              onDraftChange(next);
              const saved = await onSaveDraft(next);
              setActionNotice(saved === false ? 'Não foi possível salvar o patch' : 'Instrumento salvo no patch');
            }}
          />
        );
      })()}
      {effectWindow && (
        <PreseterEffectWindow
          ownerId={effectWindow.ownerId}
          slot={effectWindow.slot}
          effect={effectWindow.effect}
          mappings={mappings}
          onLearnMapping={(source, parameterId) => {
            const current = draftRef.current;
            const insert = findInsertByOwner(effectWindow.ownerId, effectWindow.slot);
            if (!current || !insert) return;
            const next: ConcertMapping = {
              id: `mapping_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
              source,
              patchId: current.id,
              pluginPath: insert.path,
              parameterId,
              paramOwner: effectWindow.ownerId,
              paramSlot: effectWindow.slot,
            };
            // Um CC por parâmetro: aprendeu de novo, troca o anterior.
            const remaining = mappings.filter((mapping) =>
              !(mapping.parameterId === parameterId
                && mapping.paramOwner === effectWindow.ownerId
                && mapping.paramSlot === effectWindow.slot)
            );
            updateMappings([...remaining, next]);
            setActionNotice(`CC ${source.controllerNumber ?? '?'} mapeado em ${effectWindow.effect.displayName}`);
          }}
          onClearMapping={(parameterId) => {
            updateMappings(mappings.filter((mapping) =>
              !(mapping.parameterId === parameterId
                && mapping.paramOwner === effectWindow.ownerId
                && mapping.paramSlot === effectWindow.slot)
            ));
            setActionNotice('Mapeamento removido');
          }}
          onClose={() => setEffectWindow(null)}
          onSave={async () => {
            const targetPreset = draft ?? currentPreset;
            if (!targetPreset) return;
            const next = { ...targetPreset, updatedAt: Date.now() };
            onDraftChange(next);
            const saved = await onSaveDraft(next);
            setActionNotice(saved === false ? 'Não foi possível salvar o patch' : 'Efeito salvo no patch');
          }}
          onOpenOriginal={() => {
            void window.electronAPI.vstInsertOpenEditor(effectWindow.ownerId, effectWindow.slot);
          }}
        />
      )}
      {samplerWindowLayerId && (() => {
        const targetPreset = draft ?? currentPreset;
        const assignment = (targetPreset?.plugins ?? []).find(
          (item, index) => (item.layerId ?? `${targetPreset?.id}:layer:${index}`) === samplerWindowLayerId
        );
        if (!assignment || !targetPreset) return null;
        return (
          <SamplerWindow
            assignment={assignment}
            layerId={samplerWindowLayerId}
            {...learnHandlersFor(samplerWindowLayerId, assignment, false)}
            activeNotes={activeNotes}
            onClose={() => setSamplerWindowLayerId(null)}
            onOpenStore={() => {
              setSamplerWindowLayerId(null);
              setSettingsTab('store');
            }}
            onUseInPatch={async () => {
              const next = { ...targetPreset, updatedAt: Date.now() };
              onDraftChange(next);
              const saved = await onSaveDraft(next);
              setActionNotice(saved === false ? 'Não foi possível salvar o patch' : 'Som salvo no patch');
            }}
            onLoadFile={async (path) => {
              const loaded = await loadVstPlugin(
                'preseter.sampler',
                samplerWindowLayerId,
                assignment.minNote ?? 0,
                assignment.maxNote ?? 127,
                false,
                {
                  samplePath: path,
                  loop: assignment.sampler?.loop ?? true,
                  polyphony: assignment.sampler?.polyphony ?? 64,
                  ...(assignment.sampler ?? {}),
                }
              );
              return Boolean(loaded);
            }}
            onUpdate={(patch) => {
              onDraftChange({
                ...targetPreset,
                plugins: (targetPreset.plugins ?? []).map((item, index) =>
                  (item.layerId ?? `${targetPreset.id}:layer:${index}`) === samplerWindowLayerId
                    ? { ...item, ...patch }
                    : item
                ),
                updatedAt: Date.now(),
              });
            }}
          />
        );
      })()}
      {concertSettingsTab && concertSettings && (
        <ConcertSettingsModal
          settings={concertSettings}
          tempo={appStatus.tempo}
          onChange={updateConcertSettings}
          onTempoChange={(tempo) => void setAppStatus({ tempo })}
          midiInputNames={midiInputNames}
          initialTab={concertSettingsTab}
          onClose={() => setConcertSettingsTab(null)}
        />
      )}
      {libraryOpen && (
        <PatchLibraryModal
          presets={presets}
          sets={sets}
          currentPresetId={currentPreset?.id ?? null}
          onSelect={(preset) => { setConcertSelected(false); onSelectPreset(preset); }}
          onClose={() => setLibraryOpen(false)}
        />
      )}
      {tunerOpen && (
        <TunerModal
          state={audioInputState}
          referenceHz={activePreset?.tuningReferenceHz ?? 440}
          onClose={() => setTunerOpen(false)}
        />
      )}
      {externalMidiEditor && (
        <ExternalMidiEditor
          title={externalMidiEditor.layerId ? 'Editar timbre MIDI externo' : 'Novo timbre MIDI externo'}
          initialName={externalMidiEditor.name}
          initialConfig={externalMidiEditor.config}
          ports={midiDevices
            .filter((device) => device.type === 'output')
            .map((device) => device.name)}
          onSave={saveExternalMidi}
          onRefreshPorts={() => listMidiDevices()}
          onClose={() => setExternalMidiEditor(null)}
        />
      )}
      {mappingsOpen && (
        <AssignmentsMappingsTable
          mappings={mappings}
          presets={presets}
          sets={sets}
          currentPatch={currentPreset}
          currentSet={currentSet ?? null}
          layout={layout}
          scannedPlugins={scannedPlugins}
          loadedPlugins={loadedPlugins}
          buses={concertSettings?.buses}
          onChange={updateMappings}
          onClose={() => setMappingsOpen(false)}
        />
      )}
    </div>
  );
};
