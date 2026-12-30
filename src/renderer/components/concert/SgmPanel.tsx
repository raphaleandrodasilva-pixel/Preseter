import React, { useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { PresetPluginAssignment, VstPluginInfo } from '@shared/types';
import type { EngineParameter } from '@shared/engine-protocol';
import {
  SGM_CONTROLS,
  SGM_CURATED_COUNT,
  SGM_EXTRA_EFFECTS,
  SGM_FAMILIES,
  SGM_FAMILY_LIST,
  SGM_NEUTRAL_DEFAULTS,
  SGM_PROGRAMS,
  SGM_VARIATION_COUNT,
  sgmProgramDefaults,
  type SgmControlDef,
  type SgmFamilyId,
} from '@shared/sgm-programs';
import {
  SGM_PERFORMANCES,
  SGM_ARP_MODES,
  SGM_ARP_RATES,
  SGM_PERFORMANCE_CATEGORIES,
  type SgmPerformance,
} from '@shared/sgm-performances';
import { Wheel } from '../stage/KeyboardControl';
import { useMidiWheels } from '../../hooks/useMidiWheels';
import { InlineNumber, parseNumericText } from '../ui/InlineNumber';
import { ChoiceButton, InstrumentSkinContext, Knob } from './native-controls';
import { PiHSlider, PiPanel, PiShell, type PiPage } from './instrument-ui';
import { MidiLearnContext } from './midi-learn';

interface SgmPanelProps {
  layerId: string;
  assignment?: PresetPluginAssignment;
  plugin?: VstPluginInfo;
  params: EngineParameter[];
  program: number;
  valueOf: (name: string, fallback?: number) => number;
  setNamed: (name: string, value: number) => void | Promise<void>;
  onProgramChange: (index: number) => void | Promise<void>;
  onRefresh?: () => void | Promise<void>;
  onOpenStore?: () => void;
  midiChannel?: number;
  onMidiMessage?: (message: number[]) => void | Promise<boolean>;
  externalActiveNotes?: Set<number>;
  computerKeyboardEnabled?: boolean;
}

const PROGRAM_COUNT = SGM_PROGRAMS.length;
const PERFORMANCE_COUNT = SGM_PERFORMANCES.length;
const PART_LETTERS = ['A', 'B', 'C', 'D'] as const;

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const isBlackKey = (note: number) => [1, 3, 6, 8, 10].includes(((note % 12) + 12) % 12);
const noteLabel = (note: number) => `${NOTE_NAMES[((note % 12) + 12) % 12]}${Math.floor(note / 12) - 1}`;

/** Teclado na tela: 4 oitavas (C2–C6), teclas altas na proporção do app. */
const KEY_LOW = 36;
const KEY_HIGH = 84;
const WHITE_NOTES: number[] = [];
for (let note = KEY_LOW; note <= KEY_HIGH; note += 1) {
  if (!isBlackKey(note)) WHITE_NOTES.push(note);
}
const WHITE_WIDTH = 100 / WHITE_NOTES.length;
const BLACK_WIDTH = WHITE_WIDTH * 0.62;
const KEY_NOTES: number[] = [];
for (let note = KEY_LOW; note <= KEY_HIGH; note += 1) KEY_NOTES.push(note);

/** Teclado do PC no mesmo layout do Concerto (A S D F… e W E T Y…). */
const PC_NOTE_KEYS: Record<string, number> = {
  a: 0, w: 1, s: 2, e: 3, d: 4, f: 5, t: 6, g: 7, y: 8, h: 9, u: 10,
  j: 11, k: 12, o: 13, l: 14, p: 15, ';': 16, "'": 17,
};
const PC_RESERVED_KEYS = new Set(['v', 'm']);

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  return Boolean(target.closest('input, textarea, select, [contenteditable="true"], [contenteditable=""]'));
}

function familyColor(family: SgmFamilyId): string {
  return SGM_FAMILIES[family]?.color ?? '#0A84FF';
}

/** Destino do mod wheel (CC1) em cada família, igual ao motor. */
function modDestination(family: SgmFamilyId): string {
  if (family === 'organ') return 'Leslie';
  if (family === 'leads' || family === 'pads' || family === 'bass' || family === 'fx') return 'Cutoff';
  if (family === 'ep') return 'Tremolo';
  if (family === 'strings' || family === 'brass' || family === 'winds') return 'Vibrato';
  return '—';
}

const partSoundParam = (part: number, key: string): string =>
  `${PART_LETTERS[part]} ${key}`;
const partLayerParam = (part: number, suffix: string): string =>
  `${PART_LETTERS[part]} ${suffix}`;

function programOfPart(valueOf: (name: string, fallback?: number) => number, part: number): number {
  const normalized = valueOf(partLayerParam(part, 'Program'), 0);
  return Math.max(0, Math.min(PROGRAM_COUNT - 1, Math.round(normalized * (PROGRAM_COUNT - 1))));
}

const clamp01 = (n: number) => Math.max(0, Math.min(1, n));
const clampRange = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));

function linearControl(
  param: string, label: string, min: number, max: number, step: number,
  decimals: number, display: (real: number) => string,
  toNormalizedOverride?: (real: number) => number,
): SgmControlDef {
  const toReal = (n: number) => min + clamp01(n) * (max - min);
  return {
    param, label, kind: 'knob', min, max, step, decimals,
    toReal,
    toNormalized: toNormalizedOverride ?? ((r) => max > min ? clamp01((r - min) / (max - min)) : 0),
    display: (n) => display(toReal(n)),
  };
}

function choiceControl(param: string, label: string, choices: string[]): SgmControlDef {
  const last = Math.max(1, choices.length - 1);
  return {
    param, label, kind: 'choice', choices, min: 0, max: last, step: 1, decimals: 0,
    toReal: (n) => Math.round(clamp01(n) * last),
    toNormalized: (r) => clamp01(Math.round(r) / last),
    display: (n) => choices[Math.round(clamp01(n) * last)] ?? '',
  };
}

const formatDb = (db: number) => `${db >= 0 ? '+' : ''}${db.toFixed(1)} dB`;
const formatPercent = (value: number) => `${Math.round(value)}%`;

function partLayerControls(part: number): {
  volume: SgmControlDef;
  pan: SgmControlDef;
  transpose: SgmControlDef;
  keyLow: SgmControlDef;
  keyHigh: SgmControlDef;
  velLow: SgmControlDef;
  velHigh: SgmControlDef;
} {
  const letter = PART_LETTERS[part];
  return {
    volume: linearControl(`${letter} Volume`, 'Volume', -60, 12, 0.5, 1, formatDb),
    pan: linearControl(`${letter} Pan`, 'Pan', -100, 100, 1, 0, (v) => `${Math.round(v)}%`),
    transpose: linearControl(`${letter} Transpose`, 'Transpose', -24, 24, 1, 0,
      (v) => `${v >= 0 ? '+' : ''}${Math.round(v)} st`),
    keyLow: linearControl(`${letter} Key Low`, 'Tecla mín.', 0, 127, 1, 0,
      (v) => `${Math.round(v)} ${noteLabel(Math.round(v))}`),
    keyHigh: linearControl(`${letter} Key High`, 'Tecla máx.', 0, 127, 1, 0,
      (v) => `${Math.round(v)} ${noteLabel(Math.round(v))}`),
    velLow: linearControl(`${letter} Vel Low`, 'Veloc. mín.', 1, 127, 1, 0,
      (v) => `${Math.round(v)}`),
    velHigh: linearControl(`${letter} Vel High`, 'Veloc. máx.', 1, 127, 1, 0,
      (v) => `${Math.round(v)}`),
  };
}

const GLOBAL_CONTROLS: Record<string, SgmControlDef> = {
  volume: linearControl('Master Volume', 'Volume geral', -60, 12, 0.5, 1, formatDb),
  pan: linearControl('Master Pan', 'Pan geral', -100, 100, 1, 0, (v) => `${Math.round(v)}%`),
  width: linearControl('Master Width', 'Largura', 0, 200, 1, 0, formatPercent, (r) => clamp01(r / 200)),
  transpose: linearControl('Master Transpose', 'Transpose geral', -24, 24, 1, 0,
    (v) => `${v >= 0 ? '+' : ''}${Math.round(v)} st`),
  fine: linearControl('Master Fine', 'Fine geral', -100, 100, 1, 0,
    (v) => `${v >= 0 ? '+' : ''}${Math.round(v)} ct`),
  reverb: linearControl('Master Reverb', 'Reverb', 0, 100, 1, 0, formatPercent),
  delay: linearControl('Master Delay', 'Delay', 0, 100, 1, 0, formatPercent),
  delayTime: linearControl('Master Delay Time', 'Tempo do delay', 60, 800, 1, 0,
    (v) => `${Math.round(v)} ms`),
  delayFeedback: linearControl('Master Delay Feedback', 'Feedback', 0, 100, 1, 0, formatPercent),
};
const GLOBAL_REVERB_TYPE = choiceControl('Master Reverb Type', 'Tipo de reverb', ['Room', 'Plate', 'Hall']);

const SgmKnob: React.FC<{
  def: SgmControlDef;
  normalized: number;
  defaultNormalized: number;
  onChange: (value: number) => void;
}> = ({ def, normalized, defaultNormalized, onChange }) => {
  const skin = useContext(InstrumentSkinContext);
  const real = def.toReal(normalized);
  const display = def.display(normalized);
  if (skin) {
    return (
      <Knob
        label={def.label}
        learnKey={def.param}
        value={normalized}
        display={display}
        format={def.display}
        onChange={onChange}
        onReset={() => onChange(defaultNormalized)}
        step={def.kind === 'choice' ? 0.5 : 0.005}
      />
    );
  }
  return (
    <div className="flex min-w-[82px] flex-col items-center gap-1">
      <Knob
        label={def.label}
        learnKey={def.param}
        value={normalized}
        display={display}
        format={def.display}
        onChange={onChange}
        onReset={() => onChange(defaultNormalized)}
        step={def.kind === 'choice' ? 0.5 : 0.005}
      />
      <InlineNumber
        value={real}
        min={def.min}
        max={def.max}
        format={(value) => def.display(def.toNormalized(value))}
        editText={(value) => String(Number(value.toFixed(def.decimals))).replace('.', ',')}
        parse={parseNumericText}
        onCommit={(value) => onChange(def.toNormalized(value))}
        onReset={() => onChange(defaultNormalized)}
        ariaLabel={`${def.label} valor`}
        className="w-[66px] rounded px-1 py-0.5 text-center text-[10px] tabular-nums text-white"
        style={{ background: '#141416', border: '1px solid #3A3A3C', borderRadius: 6, padding: '2px 4px', textAlign: 'center' }}
      />
    </div>
  );
};

/** Botão/segmento com MIDI learn no mesmo padrão dos knobs. */
const LearnBadge: React.FC<{ label: string; engineParam: string }> = ({ label, engineParam }) => {
  const learnLookup = useContext(MidiLearnContext);
  const learn = learnLookup?.(engineParam) ?? null;
  if (!learn) return null;
  return (
    <button
      type="button"
      aria-label={`MIDI de ${label}`}
      className="rounded px-1.5 py-0.5 text-[8px] font-semibold"
      style={learn.armed
        ? { background: '#FF9F0A', color: '#1C1C1E' }
        : learn.mapping
          ? { background: 'rgba(10,132,255,0.18)', color: '#64B5FF', border: '1px solid rgba(10,132,255,0.45)' }
          : { background: 'rgba(255,255,255,0.04)', color: '#8E8E93', border: '1px solid #3A3A3C' }}
      title={learn.armed
        ? 'Aprender: toque um CC · Esc cancela'
        : learn.mapping
          ? `CC ${learn.mapping.source.controllerNumber} · clique para remover`
          : 'Aprender MIDI (próximo CC)'}
      onClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        if (learn.armed) learn.cancel();
        else if (learn.mapping) learn.clear();
        else learn.arm();
      }}
      onContextMenu={(event) => {
        event.preventDefault();
        event.stopPropagation();
        if (learn.mapping) learn.clear();
        else if (learn.armed) learn.cancel();
        else learn.arm();
      }}
    >
      {learn.armed ? 'Aprender…' : learn.mapping ? `CC ${learn.mapping.source.controllerNumber}` : 'MIDI'}
    </button>
  );
};

const LearnableChoice: React.FC<{
  label: string;
  engineParam: string;
  choices: string[];
  activeIndex: number;
  onSelect: (index: number) => void;
}> = ({ label, engineParam, choices, activeIndex, onSelect }) => {
  return (
    <div className="flex min-w-[128px] flex-col items-center gap-1">
      <span className="text-[10px] font-semibold text-[#C6C6CB]">{label}</span>
      <div className="flex flex-wrap justify-center gap-1">
        {choices.map((choice, index) => (
          <ChoiceButton key={choice} active={activeIndex === index} onClick={() => onSelect(index)}>
            {choice}
          </ChoiceButton>
        ))}
      </div>
      <LearnBadge label={label} engineParam={engineParam} />
    </div>
  );
};

export const SgmPanel: React.FC<SgmPanelProps> = ({
  layerId,
  plugin,
  params,
  program,
  valueOf,
  setNamed,
  onProgramChange,
  onRefresh,
  onOpenStore,
  midiChannel: midiChannelProp = 0,
  onMidiMessage,
  externalActiveNotes,
  computerKeyboardEnabled = false,
}) => {
  const skin = useContext(InstrumentSkinContext);
  const performanceMode = valueOf('Mode', 0) >= 0.5;
  const [browserTab, setBrowserTab] = useState<'programs' | 'performances'>(
    () => (program >= PROGRAM_COUNT ? 'performances' : 'programs'),
  );
  const [familyFilter, setFamilyFilter] = useState<SgmFamilyId | 'all'>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [showVariations, setShowVariations] = useState(false);
  const [showExtraEffects, setShowExtraEffects] = useState(false);
  const [selectedPart, setSelectedPart] = useState(0);
  const [generalView, setGeneralView] = useState(false);
  const [modernPage, setModernPage] = useState('main');
  const [rowTabs, setRowTabs] = useState<Record<number, 'play' | 'arp' | 'mod'>>({});

  const effectivePart = performanceMode ? selectedPart : 0;
  const partLetter = PART_LETTERS[effectivePart];
  const partProgramIndex = programOfPart(valueOf, effectivePart);
  const partProgram = SGM_PROGRAMS[partProgramIndex] ?? SGM_PROGRAMS[0];
  const partFamily = SGM_FAMILIES[partProgram.family];
  // Padrões do programa: neutro + família + receita GM (o mesmo que o motor aplica).
  const familyDefaults = useMemo(() => sgmProgramDefaults(partProgramIndex), [partProgramIndex]);

  const currentPerformanceIndex = program >= PROGRAM_COUNT ? program - PROGRAM_COUNT : -1;
  const currentPerformance: SgmPerformance | undefined =
    currentPerformanceIndex >= 0 && currentPerformanceIndex < PERFORMANCE_COUNT
      ? SGM_PERFORMANCES[currentPerformanceIndex]
      : undefined;
  const currentProgramInfo = program >= 0 && program < PROGRAM_COUNT ? SGM_PROGRAMS[program] : undefined;

  // Programas (aba Programas)
  const searchablePrograms = useMemo(() => {
    const query = search.trim().toLowerCase();
    return SGM_PROGRAMS.map((item, index) => ({ item, index }))
      .filter(({ item }) => familyFilter === 'all' || item.family === familyFilter)
      .filter(({ item, index }) => {
        if (!query) return true;
        return item.name.toLowerCase().includes(query)
          || String(index + 1).includes(query)
          || `b${item.bank} p${item.program}`.includes(query);
      });
  }, [familyFilter, search]);
  const groupVariationCount = useMemo(
    () => searchablePrograms.filter(({ item }) => item.variation).length,
    [searchablePrograms],
  );
  const filteredPrograms = useMemo(
    () => searchablePrograms.filter(({ item }) => showVariations || !item.variation),
    [searchablePrograms, showVariations],
  );

  // Performances (aba Performances)
  const filteredPerformances = useMemo(() => {
    const query = search.trim().toLowerCase();
    return SGM_PERFORMANCES.map((item, index) => ({ item, index }))
      .filter(({ item }) => categoryFilter === 'all' || item.category === categoryFilter)
      .filter(({ item, index }) => {
        if (!query) return true;
        return item.name.toLowerCase().includes(query)
          || item.category.toLowerCase().includes(query)
          || String(index + 1).includes(query);
      });
  }, [categoryFilter, search]);

  const listRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const container = listRef.current;
    if (!container) return;
    const selected = container.querySelector<HTMLElement>('[data-selected="true"]');
    selected?.scrollIntoView?.({ block: 'nearest' });
  }, [program, browserTab, familyFilter, categoryFilter, search, showVariations, selectedPart]);

  const midiChannel = midiChannelProp & 0x0f;
  const channelRef = useRef(midiChannel);
  const sendRef = useRef<(message: number[]) => void | Promise<boolean>>(
    (message) => { void window.electronAPI.engineMidi(message); },
  );
  channelRef.current = midiChannel;
  if (onMidiMessage) sendRef.current = onMidiMessage;

  const sendNote = (note: number, on: boolean) => {
    const channel = channelRef.current & 0x0f;
    void sendRef.current([on ? 0x90 | channel : 0x80 | channel, note & 0x7f, on ? 100 : 0]);
  };

  const [pressedNotes, setPressedNotes] = useState<Set<number>>(() => new Set());
  const pressedRef = useRef<Set<number>>(new Set());
  const pressKey = (note: number, event: React.PointerEvent<HTMLButtonElement>) => {
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.setPointerCapture?.(event.pointerId);
    if (pressedRef.current.has(note)) return;
    const next = new Set(pressedRef.current);
    next.add(note);
    pressedRef.current = next;
    setPressedNotes(next);
    sendNote(note, true);
  };
  const releaseKey = (note: number, event?: React.PointerEvent<HTMLButtonElement>) => {
    if (event) {
      event.preventDefault();
      event.stopPropagation();
    }
    if (!pressedRef.current.has(note)) return;
    const next = new Set(pressedRef.current);
    next.delete(note);
    pressedRef.current = next;
    setPressedNotes(next);
    sendNote(note, false);
  };
  useEffect(() => () => {
    for (const note of pressedRef.current) sendNote(note, false);
    pressedRef.current = new Set();
  }, []);

  useEffect(() => {
    if (computerKeyboardEnabled) return undefined;
    const pressedByKey = new Map<string, number>();
    let octave = 4;
    const releaseAll = () => {
      for (const note of pressedByKey.values()) {
        const next = new Set(pressedRef.current);
        next.delete(note);
        pressedRef.current = next;
        setPressedNotes(next);
        sendNote(note, false);
      }
      pressedByKey.clear();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
      if (isEditableTarget(event.target)) return;
      const key = event.key.toLowerCase();
      if (key === 'z' || key === 'x') {
        event.preventDefault();
        octave = Math.max(0, Math.min(8, octave + (key === 'x' ? 1 : -1)));
        return;
      }
      if (PC_RESERVED_KEYS.has(key)) return;
      const offset = PC_NOTE_KEYS[key];
      if (offset === undefined) return;
      event.preventDefault();
      if (pressedByKey.has(key)) return;
      const note = Math.max(0, Math.min(127, (octave + 1) * 12 + offset));
      if (note < KEY_LOW || note > KEY_HIGH) return;
      pressedByKey.set(key, note);
      const next = new Set(pressedRef.current);
      next.add(note);
      pressedRef.current = next;
      setPressedNotes(next);
      sendNote(note, true);
    };
    const onKeyUp = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase();
      const note = pressedByKey.get(key);
      if (note === undefined) return;
      event.preventDefault();
      pressedByKey.delete(key);
      const next = new Set(pressedRef.current);
      next.delete(note);
      pressedRef.current = next;
      setPressedNotes(next);
      sendNote(note, false);
    };
    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('keyup', onKeyUp, true);
    window.addEventListener('blur', releaseAll);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('keyup', onKeyUp, true);
      window.removeEventListener('blur', releaseAll);
      releaseAll();
    };
  }, [computerKeyboardEnabled]);

  const [pitchBend, setPitchBend] = useState(0);
  const [modulation, setModulation] = useState(0);
  const sendPitchBend = (value: number) => {
    setPitchBend(value);
    const channel = channelRef.current & 0x0f;
    const raw = Math.max(0, Math.min(16383, Math.round(8192 + value * 8191)));
    void sendRef.current([0xe0 | channel, raw & 0x7f, (raw >> 7) & 0x7f]);
  };
  const sendModulation = (value: number) => {
    setModulation(value);
    const channel = channelRef.current & 0x0f;
    void sendRef.current([0xb0 | channel, 1, Math.round(value * 127)]);
  };
  useMidiWheels(setPitchBend, setModulation);

  const bendRange = Math.round(valueOf(partSoundParam(effectivePart, 'Bend Range'), 2 / 12) * 12);
  const sgmMissing = plugin ? plugin.sgmLoaded === false || Boolean(plugin.sgmError) : false;

  const changeSoundParam = (key: string, value: number) => {
    void setNamed(partSoundParam(effectivePart, key), value);
  };

  const renderControl = (key: string, extraClass = '') => {
    const def = SGM_CONTROLS[key];
    if (!def) return null;
    const engineParam = partSoundParam(effectivePart, def.param);
    if (def.kind === 'choice') {
      const normalized = valueOf(engineParam, familyDefaults[def.param] ?? SGM_NEUTRAL_DEFAULTS[def.param] ?? 0);
      const choices = def.choices ?? [];
      const count = Math.max(1, choices.length - 1);
      const activeIndex = Math.round(clamp01(normalized) * count);
      return (
        <div key={key} className={extraClass}>
          <LearnableChoice
            label={def.label}
            engineParam={engineParam}
            choices={choices}
            activeIndex={activeIndex}
            onSelect={(index) => changeSoundParam(def.param, index / count)}
          />
        </div>
      );
    }
    const normalized = valueOf(engineParam, familyDefaults[def.param] ?? SGM_NEUTRAL_DEFAULTS[def.param] ?? 0);
    const defaultNormalized = familyDefaults[def.param] ?? SGM_NEUTRAL_DEFAULTS[def.param] ?? 0;
    return (
      <SgmKnob
        key={key}
        def={{ ...def, param: engineParam }}
        normalized={clamp01(normalized)}
        defaultNormalized={defaultNormalized}
        onChange={(value) => changeSoundParam(def.param, value)}
      />
    );
  };

  const extraEffects = SGM_EXTRA_EFFECTS.filter(
    (key) => !partFamily.effects.includes(key) && !partFamily.timbre.includes(key),
  );

  const selectProgram = async (index: number) => {
    if (performanceMode) {
      await setNamed(partLayerParam(selectedPart, 'Program'), index / Math.max(1, PROGRAM_COUNT - 1));
      if (valueOf(partLayerParam(selectedPart, 'Enabled'), 0) < 0.5) {
        await setNamed(partLayerParam(selectedPart, 'Enabled'), 1);
      }
      await onRefresh?.();
    } else {
      await onProgramChange(index);
    }
  };

  const selectPerformance = async (index: number) => {
    setBrowserTab('performances');
    await onProgramChange(PROGRAM_COUNT + index);
    await onRefresh?.();
  };

  const layer = partLayerControls(effectivePart);
  const renderLayerControl = (def: SgmControlDef, defaultReal: number) => {
    const normalized = valueOf(def.param, def.toNormalized(defaultReal));
    return (
      <SgmKnob
        key={def.param}
        def={def}
        normalized={clamp01(normalized)}
        defaultNormalized={def.toNormalized(defaultReal)}
        onChange={(value) => void setNamed(def.param, value)}
      />
    );
  };

  const renderGlobalControl = (key: keyof typeof GLOBAL_CONTROLS, defaultReal: number) => {
    const def = GLOBAL_CONTROLS[key];
    const normalized = valueOf(def.param, def.toNormalized(defaultReal));
    return (
      <SgmKnob
        key={def.param}
        def={def}
        normalized={clamp01(normalized)}
        defaultNormalized={def.toNormalized(defaultReal)}
        onChange={(value) => void setNamed(def.param, value)}
      />
    );
  };

  const enabledValue = valueOf(partLayerParam(effectivePart, 'Enabled'), effectivePart === 0 ? 1 : 0);
  const soloValue = valueOf(partLayerParam(effectivePart, 'Solo'), 0);

  const browserAside = (
    <aside
      className="flex w-[300px] shrink-0 flex-col rounded-lg"
      style={{ background: '#1B1B1E', border: '1px solid #3A3A3C' }}
    >
      <div className="space-y-2 border-b p-2" style={{ borderColor: '#3A3A3C' }}>
        <div className="flex gap-1">
          <ChoiceButton active={browserTab === 'programs'} onClick={() => setBrowserTab('programs')}>
            Programas ({PROGRAM_COUNT})
          </ChoiceButton>
          <ChoiceButton active={browserTab === 'performances'} onClick={() => setBrowserTab('performances')}>
            Performances ({PERFORMANCE_COUNT})
          </ChoiceButton>
        </div>
        {browserTab === 'programs' ? (
          <div className="flex flex-wrap gap-1">
            <ChoiceButton active={familyFilter === 'all'} onClick={() => setFamilyFilter('all')}>
              Todas
            </ChoiceButton>
            {SGM_FAMILY_LIST.map((item) => (
              <ChoiceButton key={item.id} active={familyFilter === item.id} onClick={() => setFamilyFilter(item.id)}>
                {item.label}
              </ChoiceButton>
            ))}
          </div>
        ) : (
          <div className="flex flex-wrap gap-1">
            <ChoiceButton active={categoryFilter === 'all'} onClick={() => setCategoryFilter('all')}>
              Todas
            </ChoiceButton>
            {SGM_PERFORMANCE_CATEGORIES.map((category) => (
              <ChoiceButton key={category} active={categoryFilter === category} onClick={() => setCategoryFilter(category)}>
                {category}
              </ChoiceButton>
            ))}
          </div>
        )}
        <input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder={browserTab === 'programs' ? 'Buscar programa…' : 'Buscar performance…'}
          aria-label={browserTab === 'programs' ? 'Buscar programa SGM' : 'Buscar performance SGM'}
          className="hw-inset w-full px-2 py-1.5 text-[11px] text-white"
          style={{ background: '#141416', border: '1px solid #3A3A3C', borderRadius: 6 }}
        />
        <div className="flex items-center justify-between gap-2">
          <span className="text-[9px]" style={{ color: '#8E8E93' }}>
            {browserTab === 'programs'
              ? `${filteredPrograms.length} programa${filteredPrograms.length === 1 ? '' : 's'}`
              : `${filteredPerformances.length} performance${filteredPerformances.length === 1 ? '' : 's'}`}
          </span>
          {browserTab === 'programs' ? (
            <label className="flex cursor-pointer items-center gap-1.5 text-[9px]" style={{ color: '#C6C6CB' }}>
              <input
                type="checkbox"
                checked={showVariations}
                onChange={(event) => setShowVariations(event.target.checked)}
                aria-label="Mostrar variações de banco"
              />
              Variações ({groupVariationCount})
            </label>
          ) : (
            <span className="text-[9px]" style={{ color: '#6E6E73' }}>
              {program >= 0 && program < PROGRAM_COUNT ? 'Modo Programa (canal único)' : 'Carrega 1–4 partes'}
            </span>
          )}
        </div>
      </div>
      <div ref={listRef} className="min-h-0 flex-1 overflow-y-auto p-1">
        {browserTab === 'programs' ? (
          filteredPrograms.map(({ item, index }) => {
            const selected = performanceMode
              ? index === partProgramIndex
              : index === program;
            const color = familyColor(item.family);
            return (
              <button
                key={`${item.bank}-${item.program}-${item.name}`}
                type="button"
                data-selected={selected ? 'true' : undefined}
                onClick={() => void selectProgram(index)}
                className="mb-0.5 flex w-full items-center gap-2 rounded px-2 py-1 text-left"
                style={selected
                  ? { background: `${color}2A`, borderLeft: `3px solid ${color}`, color: '#FFFFFF' }
                  : { color: '#C6C6CB', borderLeft: '3px solid transparent' }}
              >
                <span className="w-7 shrink-0 text-right text-[9px] tabular-nums" style={{ color: '#6E6E73' }}>
                  {index + 1}
                </span>
                <span className="min-w-0 flex-1 truncate text-[11px]">{item.name}</span>
                {item.variation && (
                  <span className="rounded px-1 text-[8px] font-bold" style={{ background: 'rgba(191,90,242,0.2)', color: '#D7A1FF' }}>
                    V
                  </span>
                )}
              </button>
            );
          })
        ) : (
          filteredPerformances.map(({ item, index }) => {
            const selected = index === currentPerformanceIndex && performanceMode;
            const color = '#BF5AF2';
            return (
              <button
                key={item.id}
                type="button"
                data-selected={selected ? 'true' : undefined}
                onClick={() => void selectPerformance(index)}
                className="mb-0.5 flex w-full items-center gap-2 rounded px-2 py-1 text-left"
                style={selected
                  ? { background: `${color}2A`, borderLeft: `3px solid ${color}`, color: '#FFFFFF' }
                  : { color: '#C6C6CB', borderLeft: '3px solid transparent' }}
              >
                <span className="w-7 shrink-0 text-right text-[9px] tabular-nums" style={{ color: '#6E6E73' }}>
                  {index + 1}
                </span>
                <span className="min-w-0 flex-1 truncate text-[11px]">{item.name}</span>
                <span className="rounded px-1 text-[8px] font-bold" style={{ background: 'rgba(191,90,242,0.18)', color: '#D7A1FF' }}>
                  {item.parts.length}P
                </span>
              </button>
            );
          })
        )}
        {browserTab === 'programs' && filteredPrograms.length === 0 && (
          <div className="p-3 text-center text-[10px]" style={{ color: '#8E8E93' }}>Nenhum programa nesta busca.</div>
        )}
        {browserTab === 'performances' && filteredPerformances.length === 0 && (
          <div className="p-3 text-center text-[10px]" style={{ color: '#8E8E93' }}>Nenhuma performance nesta busca.</div>
        )}
      </div>
    </aside>
  );

  /** Liga o programa `index` na parte `part` (modo Performance). */
  const setPartProgram = async (part: number, index: number) => {
    await setNamed(partLayerParam(part, 'Program'), index / Math.max(1, PROGRAM_COUNT - 1));
    if (valueOf(partLayerParam(part, 'Enabled'), 0) < 0.5) await setNamed(partLayerParam(part, 'Enabled'), 1);
    await onRefresh?.();
  };

  const programsOfFamily = (family: SgmFamilyId, keep: number) => SGM_PROGRAMS
    .map((item, index) => ({ item, index }))
    .filter(({ item, index }) => item.family === family && (!item.variation || index === keep));

  const knobOf = (def: SgmControlDef, defaultReal: number) => renderLayerControlDef(def, defaultReal);
  function renderLayerControlDef(def: SgmControlDef, defaultReal: number) {
    const normalized = valueOf(def.param, def.toNormalized(defaultReal));
    return (
      <Knob
        key={def.param}
        label={def.label}
        learnKey={def.param}
        value={clamp01(normalized)}
        display={def.display(clamp01(normalized))}
        format={def.display}
        onChange={(value) => void setNamed(def.param, value)}
        onReset={() => void setNamed(def.param, def.toNormalized(defaultReal))}
      />
    );
  }

  const partRowTab = (part: number) => rowTabs[part] ?? 'play';
  const setPartRowTab = (part: number, tab: 'play' | 'arp' | 'mod') =>
    setRowTabs((current) => ({ ...current, [part]: tab }));

  /** Knob de um parâmetro de som de uma parte qualquer (padrão = o do programa da parte). */
  const partSoundKnob = (part: number, key: string, label?: string) => {
    const def = SGM_CONTROLS[key];
    if (!def || def.kind === 'choice') return null;
    const engineParam = partSoundParam(part, def.param);
    const defaults = sgmProgramDefaults(programOfPart(valueOf, part));
    const fallback = defaults[def.param] ?? SGM_NEUTRAL_DEFAULTS[def.param] ?? 0;
    const normalized = clamp01(valueOf(engineParam, fallback));
    return (
      <Knob
        key={`${part}-${key}`}
        label={label ?? def.label}
        ariaLabel={`${label ?? def.label} da parte ${PART_LETTERS[part]}`}
        learnKey={engineParam}
        value={normalized}
        display={def.display(normalized)}
        format={def.display}
        onChange={(value) => void setNamed(engineParam, value)}
        onReset={() => void setNamed(engineParam, fallback)}
      />
    );
  };

  const arpParam = (part: number, suffix: string) => `${PART_LETTERS[part]} Arp ${suffix}`;
  const arpIndex = (part: number, suffix: string, count: number, fallback: number) =>
    Math.round(clamp01(valueOf(arpParam(part, suffix), fallback)) * (count - 1));
  const setArpIndex = (part: number, suffix: string, count: number, index: number) =>
    void setNamed(arpParam(part, suffix), clampRange(index, 0, count - 1) / (count - 1));

  const playPanel = (part: number) => {
    const letter = PART_LETTERS[part];
    const defs = partLayerControls(part);
    const transpose = Math.round(defs.transpose.toReal(clamp01(valueOf(defs.transpose.param, defs.transpose.toNormalized(0)))));
    const setTranspose = (semitones: number) => void setNamed(defs.transpose.param, defs.transpose.toNormalized(clampRange(semitones, -24, 24)));
    return (
      <div className="flex items-end gap-2">
        <div className="flex flex-col items-center gap-1.5">
          <span className="pi-ctl-label">Transpose</span>
          <div className="flex items-center gap-1">
            <button type="button" className="pi-seg !px-1.5" aria-label={`Parte ${letter}: uma oitava abaixo`} onClick={() => setTranspose(transpose - 12)}>−</button>
            <span className="pi-valuebox !min-w-[44px] text-center" title="Semitons (± oitava nos botões; duplo clique zera)" onDoubleClick={() => setTranspose(0)}>
              {transpose % 12 === 0 ? `${transpose > 0 ? '+' : ''}${transpose / 12} oct` : `${transpose > 0 ? '+' : ''}${transpose} st`}
            </span>
            <button type="button" className="pi-seg !px-1.5" aria-label={`Parte ${letter}: uma oitava acima`} onClick={() => setTranspose(transpose + 12)}>+</button>
          </div>
        </div>
        {partSoundKnob(part, 'Fine')}
        {knobOf(defs.keyLow, 0)}
        {knobOf(defs.keyHigh, 127)}
        {partSoundKnob(part, 'Bend Range', 'PB Range')}
      </div>
    );
  };

  const arpPanel = (part: number) => {
    const letter = PART_LETTERS[part];
    const mode = arpIndex(part, 'Mode', SGM_ARP_MODES.length, 0);
    const rate = arpIndex(part, 'Rate', SGM_ARP_RATES.length, 0.6);
    const octaves = arpIndex(part, 'Octaves', 4, 0) + 1;
    const hold = valueOf(arpParam(part, 'Hold'), 0) >= 0.5;
    const gate = clamp01(valueOf(arpParam(part, 'Gate'), 0.5));
    const gateText = (n: number) => `${Math.round((0.1 + 0.9 * clamp01(n)) * 100)}%`;
    return (
      <div className="flex items-end gap-2.5">
        <label className="flex flex-col gap-1.5">
          <span className="pi-ctl-label">Arp / Gate</span>
          <select
            aria-label={`Arpejador da parte ${letter}`}
            className="pi-select !min-w-[96px]"
            value={mode}
            onChange={(event) => setArpIndex(part, 'Mode', SGM_ARP_MODES.length, Number(event.target.value))}
          >
            {SGM_ARP_MODES.map((name, index) => <option key={name} value={index}>{name}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="pi-ctl-label">Rate</span>
          <select
            aria-label={`Divisão do arpejador da parte ${letter}`}
            className="pi-select !min-w-[72px]"
            value={rate}
            onChange={(event) => setArpIndex(part, 'Rate', SGM_ARP_RATES.length, Number(event.target.value))}
          >
            {SGM_ARP_RATES.map((name, index) => <option key={name} value={index}>{name}</option>)}
          </select>
        </label>
        <div className="flex flex-col gap-1.5">
          <span className="pi-ctl-label">Oitavas</span>
          <div className="flex gap-0.5" role="group" aria-label={`Oitavas do arpejador da parte ${letter}`}>
            {[1, 2, 3, 4].map((count) => (
              <button key={count} type="button" className="pi-seg !px-2" aria-pressed={octaves === count} disabled={mode === SGM_ARP_MODES.length - 1} onClick={() => setArpIndex(part, 'Octaves', 4, count - 1)}>{count}</button>
            ))}
          </div>
        </div>
        <Knob
          label="Gate"
          ariaLabel={`Duração das notas do arpejador da parte ${letter}`}
          learnKey={arpParam(part, 'Gate')}
          value={gate}
          display={gateText(gate)}
          format={gateText}
          onChange={(value) => void setNamed(arpParam(part, 'Gate'), value)}
          onReset={() => void setNamed(arpParam(part, 'Gate'), 0.5)}
        />
        <button
          type="button"
          className="pi-seg mb-1"
          aria-pressed={hold}
          title="Hold: o arpejo continua depois de soltar as teclas; um novo acorde substitui o anterior"
          onClick={() => void setNamed(arpParam(part, 'Hold'), hold ? 0 : 1)}
        >
          Hold
        </button>
      </div>
    );
  };

  const modPanel = (part: number) => {
    const info = SGM_PROGRAMS[programOfPart(valueOf, part)] ?? SGM_PROGRAMS[0];
    const family = info.family;
    const third = family === 'organ' ? 'Leslie' : (family === 'leads' || family === 'pads' || family === 'fx' || family === 'brass') ? 'Cutoff' : 'Drive';
    return (
      <div className="flex items-end gap-2">
        {partSoundKnob(part, 'Vibrato')}
        {partSoundKnob(part, 'Tremolo')}
        {partSoundKnob(part, third)}
        {partSoundKnob(part, 'Velocity', 'Vel. Sens')}
        <div className="mb-1 flex flex-col gap-0.5">
          <span className="pi-ctl-label">Roda de modulação</span>
          <span className="pi-note">→ {modDestination(family)}</span>
        </div>
      </div>
    );
  };

  const xpandPartRow = (part: number) => {
    const letter = PART_LETTERS[part];
    const programIndex = performanceMode ? programOfPart(valueOf, part) : Math.max(0, Math.min(PROGRAM_COUNT - 1, program));
    const info = SGM_PROGRAMS[programIndex] ?? SGM_PROGRAMS[0];
    if (!performanceMode && part > 0) {
      return (
        <section key={letter} className="pi-panel pi-sgm-row pi-sgm-row-off flex items-center gap-3">
          <span className="pi-sgm-letter">{letter}</span>
          <span className="pi-note min-w-0 flex-1">Modo Programa toca só a parte A.</span>
          <button type="button" className="pi-btn" onClick={() => { void setNamed('Mode', 1); setBrowserTab('performances'); }}>
            Usar as 4 partes (Performance)
          </button>
        </section>
      );
    }
    const enabled = performanceMode ? valueOf(partLayerParam(part, 'Enabled'), part === 0 ? 1 : 0) >= 0.5 : true;
    const solo = valueOf(partLayerParam(part, 'Solo'), 0) >= 0.5;
    const selected = effectivePart === part;
    const arpOn = arpIndex(part, 'Mode', SGM_ARP_MODES.length, 0) > 0;
    const choose = (index: number) => {
      if (performanceMode) void setPartProgram(part, index);
      else void onProgramChange(index);
    };
    const defs = partLayerControls(part);
    const volNorm = clamp01(valueOf(defs.volume.param, defs.volume.toNormalized(0)));
    const tab = partRowTab(part);
    return (
      <section
        key={letter}
        className="pi-panel pi-sgm-row"
        data-selected={selected ? 'true' : undefined}
        data-off={enabled ? undefined : 'true'}
        onPointerDown={() => { if (performanceMode) setSelectedPart(part); }}
      >
        <div className="flex flex-col items-center gap-1.5 self-center">
          <span className="pi-sgm-letter" style={{ color: familyColor(info.family) }}>{letter}</span>
          <button
            type="button"
            className="pi-switch"
            role="switch"
            aria-checked={enabled}
            aria-label={`Parte ${letter} ${enabled ? 'ligada' : 'desligada'}`}
            disabled={!performanceMode}
            onClick={() => void setNamed(partLayerParam(part, 'Enabled'), enabled ? 0 : 1)}
          />
        </div>
        <div className="flex min-w-0 flex-col gap-1.5 self-center">
          <select
            aria-label={`Categoria da parte ${letter}`}
            className="pi-select !min-w-0 w-full"
            value={info.family}
            onChange={(event) => {
              const first = programsOfFamily(event.target.value as SgmFamilyId, -1)[0];
              if (first) choose(first.index);
            }}
          >
            {SGM_FAMILY_LIST.map((family) => <option key={family.id} value={family.id}>{family.label}</option>)}
          </select>
          <select
            aria-label={`Som da parte ${letter}`}
            className="pi-select pi-sgm-sound !min-w-0 w-full"
            value={programIndex}
            onChange={(event) => choose(Number(event.target.value))}
          >
            {programsOfFamily(info.family, programIndex).map(({ item, index }) => (
              <option key={index} value={index}>{item.name}{item.variation ? ' (var.)' : ''}</option>
            ))}
          </select>
        </div>
        <div className="flex min-w-0 flex-col gap-1.5 self-center">
          <span className="pi-ctl-label">Level</span>
          <PiHSlider
            label={`Volume da parte ${letter}`}
            layout="bare"
            learnKey={defs.volume.param}
            value={volNorm}
            display={defs.volume.display(volNorm)}
            format={defs.volume.display}
            onChange={(value) => void setNamed(defs.volume.param, value)}
            onReset={() => void setNamed(defs.volume.param, defs.volume.toNormalized(0))}
          />
          <div className="flex gap-1">
            <button type="button" className="pi-seg !px-2" aria-pressed={solo} disabled={!performanceMode} onClick={() => void setNamed(partLayerParam(part, 'Solo'), solo ? 0 : 1)}>Solo</button>
            {arpOn && <span className="pi-sgm-arp-badge" title="Arpejador/gate ligado nesta parte">ARP</span>}
          </div>
        </div>
        <div className="flex items-end gap-1">
          {knobOf(defs.pan, 0)}
          {partSoundKnob(part, 'Reverb', 'FX1 Rev')}
          {partSoundKnob(part, 'Delay', 'FX2 Dly')}
        </div>
        <div className="flex min-w-0 items-stretch gap-2">
          <div className="flex flex-col gap-0.5" role="tablist" aria-label={`Páginas da parte ${letter}`}>
            {(['play', 'arp', 'mod'] as const).map((id) => (
              <button
                key={id}
                type="button"
                role="tab"
                className="pi-sgm-tab"
                aria-selected={tab === id}
                onClick={() => setPartRowTab(part, id)}
              >
                {id.toUpperCase()}
              </button>
            ))}
          </div>
          <div className="min-w-0 flex-1 self-end">
            {tab === 'play' ? playPanel(part) : tab === 'arp' ? arpPanel(part) : modPanel(part)}
          </div>
        </div>
      </section>
    );
  };

  // Faixa de edição da parte selecionada: timbre, EQ e dinâmica num lugar só.
  const editKeys = (() => {
    const keys: string[] = [];
    const push = (key: string) => {
      if (SGM_CONTROLS[key] && SGM_CONTROLS[key].kind !== 'choice' && !keys.includes(key)) keys.push(key);
    };
    partFamily.timbre.slice(0, 4).forEach(push);
    ['EQ Low', 'EQ Mid', 'EQ High', 'Compressor'].forEach(push);
    partFamily.effects.filter((key) => key !== 'Reverb' && key !== 'Delay').slice(0, 2).forEach(push);
    return keys.slice(0, 10);
  })();
  const shownKeys = new Set([...editKeys, 'Reverb', 'Delay', 'Fine', 'Bend Range', 'Vibrato', 'Tremolo', 'Velocity', 'Transpose']);
  const moreKeys = Object.keys(SGM_CONTROLS).filter((key) => !shownKeys.has(key));

  const smartStrip = (
    <section className="pi-panel pi-sgm-smart">
      <div className="flex flex-col gap-1.5 self-center">
        <span className="pi-ctl-label">Editar parte</span>
        <div className="flex gap-0.5" role="group" aria-label="Parte em edição">
          {PART_LETTERS.map((letter, index) => (
            <button
              key={letter}
              type="button"
              className="pi-seg !px-2.5"
              aria-pressed={effectivePart === index}
              disabled={!performanceMode && index > 0}
              onClick={() => setSelectedPart(index)}
            >
              {letter}
            </button>
          ))}
        </div>
        <button type="button" className="pi-seg" aria-pressed={showExtraEffects} onClick={() => setShowExtraEffects((current) => !current)}>
          {showExtraEffects ? 'Menos' : 'Todos os parâmetros'}
        </button>
      </div>
      <div className="flex min-w-0 flex-1 flex-wrap items-end justify-around gap-x-1 gap-y-2">
        {editKeys.map((key) => renderControl(key))}
      </div>
      <div className="pi-sgm-info">
        <div className="pi-ctl-label">Info · Parte {partLetter}</div>
        <div className="truncate text-[13px] font-semibold" style={{ color: '#ececee' }}>{partProgram.name}</div>
        <div className="pi-note truncate">{partFamily.label} · Banco {partProgram.bank} · Prog {partProgram.program}</div>
        <div className="pi-note truncate">Roda → {modDestination(partFamily.id)}</div>
      </div>
    </section>
  );

  const morePanel = showExtraEffects ? (
    <PiPanel title={`Parte ${partLetter} · todos os parâmetros`}>
      <div className="flex flex-wrap items-start justify-around gap-x-2 gap-y-3">
        {moreKeys.map((key) => renderControl(key))}
      </div>
    </PiPanel>
  ) : null;

  const reverbType = Math.round(clamp01(valueOf(GLOBAL_REVERB_TYPE.param, 0.5)) * 2);
  const globalFx = (
    <section className="pi-panel pi-sgm-fx">
      <div className="pi-sgm-fx-slot">
        <div className="flex flex-col gap-1.5">
          <span className="pi-sgm-fx-title">FX 1 · Reverb</span>
          <div className="flex gap-0.5" role="group" aria-label={GLOBAL_REVERB_TYPE.label}>
            {(GLOBAL_REVERB_TYPE.choices ?? []).map((choice, index) => (
              <button key={choice} type="button" className="pi-seg !px-2" aria-pressed={reverbType === index} onClick={() => void setNamed(GLOBAL_REVERB_TYPE.param, index / 2)}>
                {choice}
              </button>
            ))}
          </div>
        </div>
        {renderGlobalControlKnob('reverb', 0)}
      </div>
      <div className="pi-sgm-fx-slot">
        <span className="pi-sgm-fx-title self-center">FX 2 · Delay</span>
        {renderGlobalControlKnob('delay', 0)}
        {renderGlobalControlKnob('delayTime', 320)}
        {renderGlobalControlKnob('delayFeedback', 35)}
      </div>
      <div className="pi-sgm-fx-slot">
        <span className="pi-sgm-fx-title self-center">Master</span>
        {renderGlobalControlKnob('volume', 0)}
        {renderGlobalControlKnob('pan', 0)}
        {renderGlobalControlKnob('width', 100)}
      </div>
    </section>
  );

  function renderGlobalControlKnob(key: keyof typeof GLOBAL_CONTROLS, defaultReal: number) {
    return renderLayerControlDef(GLOBAL_CONTROLS[key], defaultReal);
  }

  const xpandMain = (
    <div className="flex h-full min-h-0 flex-col gap-2">
      {smartStrip}
      {morePanel}
      <div className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-auto">
        {[0, 1, 2, 3].map(xpandPartRow)}
      </div>
      {globalFx}
    </div>
  );

  const keyboardNotes = new Set<number>([...pressedNotes, ...(externalActiveNotes ?? [])]);

  function renderModern() {
    const pages: PiPage[] = [
      { id: 'main', label: 'Main', icon: 'main' },
      { id: 'browser', label: 'Presets', icon: 'list' },
    ];
    const title = currentPerformance ? currentPerformance.name : currentProgramInfo ? currentProgramInfo.name : partProgram.name;
    return (
      <PiShell pages={pages} page={modernPage} onPage={setModernPage} onNote={sendNote} activeNotes={keyboardNotes} fixed>
        <div className="flex h-full min-h-0 flex-col gap-2.5">
          <div className="flex items-center gap-2 px-1">
            <button
              type="button"
              className="pi-seg"
              aria-label="Preset anterior"
              onClick={() => void onProgramChange((Math.max(0, program) - 1 + PROGRAM_COUNT + PERFORMANCE_COUNT) % (PROGRAM_COUNT + PERFORMANCE_COUNT))}
            >
              ◀
            </button>
            <button
              type="button"
              className="pi-seg"
              aria-label="Próximo preset"
              onClick={() => void onProgramChange((Math.max(0, program) + 1) % (PROGRAM_COUNT + PERFORMANCE_COUNT))}
            >
              ▶
            </button>
            <div className="flex gap-1" role="group" aria-label="Modo do SGM">
              <button type="button" className="pi-seg" aria-pressed={!performanceMode} onClick={() => { void setNamed('Mode', 0); setBrowserTab('programs'); }}>Programa</button>
              <button type="button" className="pi-seg" aria-pressed={performanceMode} onClick={() => { void setNamed('Mode', 1); setBrowserTab('performances'); }}>Performance</button>
            </div>
            <span className="ml-2 min-w-0 truncate text-[14px] font-semibold" style={{ color: '#ececee' }}>{title}</span>
            <span className="pi-note">
              {currentPerformance ? `${currentPerformance.category} · ${currentPerformance.parts.length} parte(s)` : (currentProgramInfo ? SGM_FAMILIES[currentProgramInfo.family].label : partFamily.label)}
            </span>
            <span className="pi-note ml-auto">{PROGRAM_COUNT} programas · {PERFORMANCE_COUNT} performances</span>
          </div>
          {sgmMissing && (
            <div className="flex items-center gap-3 rounded-lg px-3 py-2 text-[11px]" style={{ background: 'rgba(255,159,10,0.12)', border: '1px solid rgba(255,159,10,0.45)', color: '#FFD79A' }}>
              <div className="min-w-0 flex-1">
                <div className="font-semibold">Biblioteca SGM (SGM-V2.01) não encontrada.</div>
                <div className="truncate" style={{ color: '#FFB74D' }}>{plugin?.sgmError || plugin?.sgmPath || 'Instale a biblioteca SGM pela Loja para ouvir o Preseter SGM.'}</div>
              </div>
              {onOpenStore && <button type="button" className="pi-btn pi-btn-primary" onClick={onOpenStore}>Abrir Loja</button>}
            </div>
          )}
          {modernPage === 'main' ? (
            <div className="min-h-0 flex-1">{xpandMain}</div>
          ) : (
            <div className="flex min-h-0 flex-1 gap-2.5">
              {browserAside}
              <PiPanel title="Atual" className="min-w-0 flex-1">
                <p className="text-[15px] font-semibold" style={{ color: '#ececee' }}>{title}</p>
                <p className="pi-note mt-1">
                  {currentPerformance
                    ? `Performance · ${currentPerformance.category} · #${currentPerformanceIndex + 1} de ${PERFORMANCE_COUNT}`
                    : currentProgramInfo
                      ? `Banco ${currentProgramInfo.bank} · Programa ${currentProgramInfo.program} · #${program + 1} de ${PROGRAM_COUNT}`
                      : `Parte ${partLetter} · ${partProgram.name}`}
                </p>
                <p className="pi-note mt-3">
                  Programas tocam sozinhos (modo Programa). Performances carregam de 1 a 4 partes; no modo
                  Performance, escolher um programa aqui troca o som da parte selecionada ({partLetter}).
                </p>
                <button type="button" className="pi-btn mt-3" onClick={() => setModernPage('main')}>Voltar às partes</button>
              </PiPanel>
            </div>
          )}
        </div>
      </PiShell>
    );
  }

  if (skin) return renderModern();

  return (
    <div className="flex h-full min-h-0 flex-col gap-2 text-[11px]">
      {/* Barra do preset atual */}
      <section
        className="flex items-center gap-3 rounded-lg px-3 py-2"
        style={{ background: '#1B1B1E', border: '1px solid #3A3A3C' }}
      >
        <div className="flex items-center gap-1">
          <button
            type="button"
            aria-label="Preset anterior"
            className="h-8 w-8 rounded-lg text-[12px] font-bold"
            style={{ background: '#2A2A2E', border: '1px solid #3A3A3C', color: '#C6C6CB' }}
            onClick={() => void onProgramChange((Math.max(0, program) - 1 + PROGRAM_COUNT + PERFORMANCE_COUNT) % (PROGRAM_COUNT + PERFORMANCE_COUNT))}
          >
            ◀
          </button>
          <button
            type="button"
            aria-label="Próximo preset"
            className="h-8 w-8 rounded-lg text-[12px] font-bold"
            style={{ background: '#2A2A2E', border: '1px solid #3A3A3C', color: '#C6C6CB' }}
            onClick={() => void onProgramChange((Math.max(0, program) + 1) % (PROGRAM_COUNT + PERFORMANCE_COUNT))}
          >
            ▶
          </button>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            aria-pressed={!performanceMode}
            className="rounded px-2.5 py-1.5 text-[10px] font-bold"
            style={!performanceMode
              ? { background: '#0A84FF', color: '#FFFFFF' }
              : { background: '#2A2A2E', color: '#C6C6CB', border: '1px solid #3A3A3C' }}
            onClick={() => { void setNamed('Mode', 0); setBrowserTab('programs'); }}
          >
            Programa
          </button>
          <button
            type="button"
            aria-pressed={performanceMode}
            className="rounded px-2.5 py-1.5 text-[10px] font-bold"
            style={performanceMode
              ? { background: '#0A84FF', color: '#FFFFFF' }
              : { background: '#2A2A2E', color: '#C6C6CB', border: '1px solid #3A3A3C' }}
            onClick={() => { void setNamed('Mode', 1); setBrowserTab('performances'); }}
          >
            Performance
          </button>
        </div>
        <span
          className="rounded px-2 py-1 text-[9px] font-bold uppercase tracking-wider"
          style={{
            background: currentPerformance ? 'rgba(191,90,242,0.18)' : `${familyColor(currentProgramInfo?.family ?? partProgram.family)}22`,
            color: currentPerformance ? '#D7A1FF' : familyColor(currentProgramInfo?.family ?? partProgram.family),
            border: `1px solid ${currentPerformance ? 'rgba(191,90,242,0.5)' : `${familyColor(currentProgramInfo?.family ?? partProgram.family)}66`}`,
          }}
        >
          {currentPerformance ? currentPerformance.category : currentProgramInfo ? SGM_FAMILIES[currentProgramInfo.family].label : partFamily.label}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="truncate text-[16px] font-bold text-white">
              {currentPerformance ? currentPerformance.name : currentProgramInfo ? currentProgramInfo.name : partProgram.name}
            </span>
            {currentPerformance && (
              <span className="rounded px-1.5 py-0.5 text-[8px] font-bold" style={{ background: 'rgba(191,90,242,0.2)', color: '#D7A1FF' }}>
                PERFORMANCE · {currentPerformance.parts.length} {currentPerformance.parts.length === 1 ? 'PARTE' : 'PARTES'}
              </span>
            )}
          </div>
          <div className="truncate text-[10px]" style={{ color: '#9A9AA0' }}>
            {currentPerformance
              ? `Categoria ${currentPerformance.category} · #${currentPerformanceIndex + 1} de ${PERFORMANCE_COUNT}`
              : currentProgramInfo
                ? `Banco ${currentProgramInfo.bank} · Programa ${currentProgramInfo.program} · #${program + 1} de ${PROGRAM_COUNT}`
                : `Parte ${partLetter} · ${partProgram.name}`}
          </div>
        </div>
        <div className="text-right text-[9px]" style={{ color: '#8E8E93' }}>
          <div>{PROGRAM_COUNT} programas · {PERFORMANCE_COUNT} performances</div>
          <div style={{ color: '#6E6E73' }}>SGM-V2.01</div>
        </div>
      </section>

      {sgmMissing && (
        <div
          className="flex items-center gap-3 rounded-lg px-3 py-2 text-[10px]"
          style={{ background: 'rgba(255,159,10,0.12)', border: '1px solid rgba(255,159,10,0.45)', color: '#FFD79A' }}
        >
          <div className="min-w-0 flex-1">
            <div className="font-semibold">Biblioteca SGM (SGM-V2.01) não encontrada.</div>
            <div className="truncate" style={{ color: '#FFB74D' }}>
              {plugin?.sgmError || plugin?.sgmPath || 'Instale a biblioteca SGM pela Loja para ouvir o Preseter SGM.'}
            </div>
          </div>
          {onOpenStore && (
            <button
              type="button"
              className="rounded-lg px-3 py-1.5 text-[10px] font-semibold"
              style={{ background: '#0A84FF', color: '#FFFFFF' }}
              onClick={onOpenStore}
            >
              Abrir Loja
            </button>
          )}
        </div>
      )}

      <div className="flex min-h-0 flex-1 gap-2">
        {browserAside}

        {/* Painéis */}
        <div className="flex min-w-0 flex-1 flex-col gap-2 overflow-y-auto pr-0.5">
          {performanceMode && (
            <div className="sticky top-0 z-10 flex flex-col gap-1.5" style={{ background: '#151517' }}>
            <div className="flex flex-wrap items-center gap-1 rounded-lg px-2 py-1.5"
              style={{ background: '#1B1B1E', border: '1px solid #3A3A3C' }}>
              <button
                type="button"
                aria-pressed={generalView}
                className="rounded px-2 py-1 text-[10px] font-bold"
                style={generalView
                  ? { background: '#0A84FF', color: '#FFFFFF' }
                  : { background: '#2A2A2E', color: '#C6C6CB', border: '1px solid #3A3A3C' }}
                onClick={() => setGeneralView(true)}
              >
                GERAL
              </button>
              {PART_LETTERS.map((letter, index) => {
                const progro = programOfPart(valueOf, index);
                const progo = SGM_PROGRAMS[progro] ?? SGM_PROGRAMS[0];
                const enabled = valueOf(partLayerParam(index, 'Enabled'), index === 0 ? 1 : 0) >= 0.5;
                const selected = !generalView && selectedPart === index;
                const color = familyColor(progo.family);
                return (
                  <button
                    key={letter}
                    type="button"
                    aria-pressed={selected}
                    aria-label={`Parte ${letter} — ${progo.name}`}
                    title={`Parte ${letter} · ${progo.name}${enabled ? '' : ' (desligada)'}`}
                    className="flex max-w-[150px] items-center gap-1 rounded px-2 py-1 text-[10px] font-bold"
                    style={selected
                      ? { background: `${color}35`, border: `1px solid ${color}`, color: '#FFFFFF' }
                      : { background: '#2A2A2E', border: '1px solid #3A3A3C', color: enabled ? '#C6C6CB' : '#6E6E73' }}
                    onClick={() => { setSelectedPart(index); setGeneralView(false); }}
                  >
                    <span>{letter}</span>
                    <span className="min-w-0 truncate font-normal opacity-80">{progo.name}</span>
                  </button>
                );
              })}
            </div>
          
            {/* Mixer rápido: volume das 4 partes sempre à mão */}
            <div className="grid grid-cols-4 gap-1.5 rounded-lg px-2 py-1.5"
              style={{ background: '#1B1B1E', border: '1px solid #3A3A3C' }}
              aria-label="Mixer de volumes das partes">
              {PART_LETTERS.map((letter, index) => {
                const volumeParam = partLayerParam(index, 'Volume');
                const volNorm = clamp01(valueOf(volumeParam, 60 / 72));
                const db = -60 + volNorm * 72;
                const progIdx = programOfPart(valueOf, index);
                const prog = SGM_PROGRAMS[progIdx] ?? SGM_PROGRAMS[0];
                const partOn = valueOf(partLayerParam(index, 'Enabled'), index === 0 ? 1 : 0) >= 0.5;
                const color = familyColor(prog.family);
                return (
                  <div key={`mix-${letter}`} className="rounded px-1.5 py-1"
                    style={{ background: '#141416', border: `1px solid ${color}55` }}>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        aria-label={`${partOn ? 'Desligar' : 'Ligar'} parte ${letter}`}
                        title={partOn ? 'Parte ligada' : 'Parte desligada'}
                        className="text-[10px]"
                        style={{ color: partOn ? '#30D158' : '#636366' }}
                        onClick={() => void setNamed(partLayerParam(index, 'Enabled'), partOn ? 0 : 1)}
                      >
                        {partOn ? '●' : '○'}
                      </button>
                      <button
                        type="button"
                        aria-label={`Selecionar parte ${letter}`}
                        className="min-w-0 flex-1 truncate text-left text-[9px] font-bold"
                        style={{ color: !generalView && selectedPart === index ? '#FFFFFF' : '#C6C6CB' }}
                        onClick={() => { setSelectedPart(index); setGeneralView(false); }}
                      >
                        <span style={{ color }}>{letter}</span> · {prog.name}
                      </button>
                      <span className="shrink-0 text-[9px] tabular-nums text-white">
                        {db >= 0 ? '+' : ''}{db.toFixed(1)} dB
                      </span>
                    </div>
                    <div className="mt-1 flex items-center gap-1">
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.001}
                        value={volNorm}
                        aria-label={`Volume da parte ${letter}`}
                        title="Arraste para ajustar o volume da parte"
                        className="min-w-0 flex-1"
                        style={{ accentColor: color }}
                        onChange={(event) => void setNamed(volumeParam, Number(event.target.value))}
                        onDoubleClick={() => void setNamed(volumeParam, 60 / 72)}
                      />
                      <InlineNumber
                        value={db}
                        min={-60}
                        max={12}
                        format={(value) => formatDb(value)}
                        editText={(value) => String(Number(value.toFixed(1))).replace('.', ',')}
                        parse={parseNumericText}
                        onCommit={(value) => void setNamed(volumeParam, clamp01((value + 60) / 72))}
                        onReset={() => void setNamed(volumeParam, 60 / 72)}
                        ariaLabel={`Volume ${letter} valor`}
                        className="w-[52px] rounded px-1 py-0.5 text-center text-[9px] tabular-nums text-white"
                        style={{ background: '#1C1C1E', border: '1px solid #3A3A3C', borderRadius: 4, padding: '1px 3px', textAlign: 'center' }}
                      />
                    </div>
                    <div className="mt-0.5 flex justify-end">
                      <LearnBadge label={`Volume da parte ${letter}`} engineParam={volumeParam} />
                    </div>
                  </div>
                );
              })}
            </div>
            </div>
          )}

          {performanceMode && !currentPerformance && (
            <div className="rounded-lg px-3 py-1.5 text-[10px] flex items-center gap-2"
              style={{ background: 'rgba(10,132,255,0.1)', border: '1px solid rgba(10,132,255,0.35)', color: '#9CC8FF' }}>
              <span>Para tocar uma performance, escolha na aba <strong>Performances ({PERFORMANCE_COUNT})</strong> à esquerda. Um programa da aba Programas é carregado na parte {partLetter}.</span>
            </div>
          )}

          {performanceMode && generalView ? (
            <>
              <section className="hw-inset p-2.5">
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="hw-label">PERFORMANCE · GERAL</span>
                  <span className="text-[9px]" style={{ color: '#6E6E73' }}>
                    vale para todas as partes somadas
                  </span>
                </div>
                <div className="flex flex-wrap items-start justify-around gap-x-3 gap-y-3">
                  {renderGlobalControl('volume', 0)}
                  {renderGlobalControl('pan', 0)}
                  {renderGlobalControl('width', 100)}
                  {renderGlobalControl('transpose', 0)}
                  {renderGlobalControl('fine', 0)}
                </div>
              </section>
              <section className="hw-inset p-2.5">
                <div className="hw-label mb-1.5">EFEITOS DA PERFORMANCE</div>
                <div className="flex flex-wrap items-start justify-around gap-x-3 gap-y-3">
                  {renderGlobalControl('reverb', 0)}
                  <LearnableChoice
                    label={GLOBAL_REVERB_TYPE.label}
                    engineParam={GLOBAL_REVERB_TYPE.param}
                    choices={GLOBAL_REVERB_TYPE.choices ?? []}
                    activeIndex={Math.round(clamp01(valueOf(GLOBAL_REVERB_TYPE.param, 0.5)) * 2)}
                    onSelect={(index) => void setNamed(GLOBAL_REVERB_TYPE.param, index / 2)}
                  />
                  {renderGlobalControl('delay', 0)}
                  {renderGlobalControl('delayTime', 320)}
                  {renderGlobalControl('delayFeedback', 35)}
                </div>
              </section>
            </>
          ) : (
            <>
              {performanceMode && (
                <section className="hw-inset p-2.5">
                  <div className="mb-1.5 flex items-center justify-between">
                    <span className="hw-label">CAMADA {partLetter}</span>
                    <span className="truncate text-[9px]" style={{ color: '#8E8E93' }}>
                      {partProgram.name} · {partFamily.label}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-start justify-around gap-x-3 gap-y-3">
                    <LearnableChoice
                      label="Ligada"
                      engineParam={partLayerParam(effectivePart, 'Enabled')}
                      choices={['Desligada', 'Ligada']}
                      activeIndex={enabledValue >= 0.5 ? 1 : 0}
                      onSelect={(index) => void setNamed(partLayerParam(effectivePart, 'Enabled'), index)}
                    />
                    <LearnableChoice
                      label="Solo"
                      engineParam={partLayerParam(effectivePart, 'Solo')}
                      choices={['Sem solo', 'Solo']}
                      activeIndex={soloValue >= 0.5 ? 1 : 0}
                      onSelect={(index) => void setNamed(partLayerParam(effectivePart, 'Solo'), index)}
                    />
                    {renderLayerControl(layer.volume, 0)}
                    {renderLayerControl(layer.pan, 0)}
                    {renderLayerControl(layer.transpose, 0)}
                    {renderLayerControl(layer.keyLow, 0)}
                    {renderLayerControl(layer.keyHigh, 127)}
                    {renderLayerControl(layer.velLow, 1)}
                    {renderLayerControl(layer.velHigh, 127)}
                  </div>
                </section>
              )}

              <section className="hw-inset p-2.5">
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="hw-label">TIMBRE {performanceMode ? `· PARTE ${partLetter}` : ''}</span>
                  <span className="text-[9px]" style={{ color: '#6E6E73' }}>
                    família {partFamily.label.toLowerCase()}
                  </span>
                </div>
                <div className="flex flex-wrap items-start justify-around gap-x-3 gap-y-3">
                  {partFamily.timbre.map((key) => renderControl(key))}
                </div>
              </section>

              <section className="hw-inset p-2.5">
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="hw-label">EQUALIZAÇÃO {performanceMode ? `· PARTE ${partLetter}` : ''}</span>
                  <span className="text-[8px]" style={{ color: '#6E6E73' }}>
                    onboard 3 bandas · grave 120 Hz · médio 1 kHz · agudo 8 kHz
                  </span>
                </div>
                <div className="flex flex-wrap items-start justify-around gap-x-3 gap-y-3">
                  {renderControl('EQ Low')}
                  {renderControl('EQ Mid')}
                  {renderControl('EQ High')}
                </div>
              </section>

              <section className="hw-inset p-2.5">
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="hw-label">EFEITOS DO INSTRUMENTO {performanceMode ? `· PARTE ${partLetter}` : ''}</span>
                  {extraEffects.length > 0 && (
                    <button
                      type="button"
                      className="rounded px-2 py-0.5 text-[9px]"
                      style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid #3A3A3C', color: '#C6C6CB' }}
                      onClick={() => setShowExtraEffects((current) => !current)}
                    >
                      {showExtraEffects ? 'Menos efeitos' : '+ Mais efeitos'}
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap items-start justify-around gap-x-3 gap-y-3">
                  {partFamily.effects.map((key) => renderControl(key))}
                  {showExtraEffects && extraEffects.map((key) => renderControl(key))}
                </div>
              </section>

              <section className="hw-inset p-2.5">
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="hw-label">AFINAÇÃO {performanceMode ? `· PARTE ${partLetter}` : ''}</span>
                  <span className="text-[8px]" style={{ color: '#6E6E73' }}>
                    duplo clique no knob ou no número volta ao padrão da família
                  </span>
                </div>
                <div className="flex flex-wrap items-start justify-around gap-x-3 gap-y-3">
                  {renderControl('Fine')}
                  {renderControl('Transpose')}
                  {renderControl('Bend Range')}
                </div>
              </section>
            </>
          )}
        </div>
      </div>

      {/* Rodas + teclado */}
      <section
        className="flex items-end gap-3 rounded-lg px-3 py-2"
        style={{ background: '#1B1B1E', border: '1px solid #3A3A3C' }}
      >
        <div className="flex shrink-0 flex-col gap-1">
          <span className="hw-label text-[8px]">RODAS</span>
          <div className="flex items-end gap-3">
            <div className="flex flex-col items-center gap-1">
              <Wheel
                label="Pitch"
                value={pitchBend}
                springy
                showLabel={false}
                onChange={sendPitchBend}
                onRelease={() => sendPitchBend(0)}
              />
              <span className="text-[8px] uppercase tracking-wide" style={{ color: '#8E8E93' }}>Pitch</span>
              <span className="text-[9px] font-semibold text-white">
                {pitchBend === 0 ? '0' : `${pitchBend > 0 ? '+' : ''}${(pitchBend * bendRange).toFixed(1)} st`}
              </span>
            </div>
            <div className="flex flex-col items-center gap-1">
              <Wheel
                label="Modulação"
                value={modulation}
                springy={false}
                showLabel={false}
                onChange={sendModulation}
              />
              <span className="text-[8px] uppercase tracking-wide" style={{ color: '#8E8E93' }}>Mod</span>
              <span className="text-[9px] font-semibold text-white">{Math.round(modulation * 100)}%</span>
              <span className="text-[8px]" style={{ color: '#6E6E73' }} title="Destino do mod wheel nesta família">
                → {modDestination(partFamily.id)}
              </span>
            </div>
          </div>
        </div>

        <div className="min-w-0 flex-1">
          <div className="mb-1 flex items-center justify-between">
            <span className="hw-label text-[8px]">TECLADO · C2–C6</span>
            <span className="text-[8px]" style={{ color: '#6E6E73' }}>
              clique e segure para tocar · solte para parar
            </span>
          </div>
          <div
            className="relative w-full select-none overflow-hidden rounded-md"
            style={{ height: 120, background: '#0E0E10', border: '1px solid #3A3A3C', touchAction: 'none' }}
            aria-label="Teclado do Preseter SGM"
          >
            {KEY_NOTES.filter((note) => !isBlackKey(note)).map((note) => {
              const index = WHITE_NOTES.indexOf(note);
              const active = pressedNotes.has(note) || Boolean(externalActiveNotes?.has(note));
              const label = note % 12 === 0 ? noteLabel(note) : '';
              return (
                <button
                  key={note}
                  type="button"
                  aria-label={noteLabel(note)}
                  className="absolute bottom-0 top-0 flex items-end justify-center border-r"
                  style={{
                    left: `${index * WHITE_WIDTH}%`,
                    width: `${WHITE_WIDTH}%`,
                    background: active ? '#8FC4FF' : '#F4F4F2',
                    borderColor: '#B8B8B4',
                    borderRadius: '0 0 4px 4px',
                    boxShadow: 'inset 0 -7px 10px rgba(0,0,0,0.12)',
                    cursor: 'pointer',
                  }}
                  onPointerDown={(event) => pressKey(note, event)}
                  onPointerUp={(event) => releaseKey(note, event)}
                  onPointerCancel={(event) => releaseKey(note, event)}
                  onLostPointerCapture={() => releaseKey(note)}
                >
                  {label && <span className="mb-1 text-[8px] font-semibold" style={{ color: '#6E6E73' }}>{label}</span>}
                </button>
              );
            })}
            {KEY_NOTES.filter(isBlackKey).map((note) => {
              const whitesBefore = WHITE_NOTES.filter((white) => white < note).length;
              const active = pressedNotes.has(note) || Boolean(externalActiveNotes?.has(note));
              return (
                <button
                  key={note}
                  type="button"
                  aria-label={noteLabel(note)}
                  className="absolute top-0 z-10 rounded-b"
                  style={{
                    left: `${whitesBefore * WHITE_WIDTH - BLACK_WIDTH / 2}%`,
                    width: `${BLACK_WIDTH}%`,
                    height: '62%',
                    background: active ? '#0A84FF' : '#18181B',
                    border: '1px solid #000',
                    borderTop: 'none',
                    boxShadow: '0 3px 5px rgba(0,0,0,0.55)',
                    cursor: 'pointer',
                  }}
                  onPointerDown={(event) => pressKey(note, event)}
                  onPointerUp={(event) => releaseKey(note, event)}
                  onPointerCancel={(event) => releaseKey(note, event)}
                  onLostPointerCapture={() => releaseKey(note)}
                />
              );
            })}
          </div>
        </div>
      </section>

      {params.length === 0 && (
        <div className="text-[10px]" style={{ color: '#8E8E93' }}>Carregando parâmetros…</div>
      )}
    </div>
  );
};
