import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ConcertMapping, MidiBinding, PresetPluginAssignment } from '@shared/types';
import { SEND_OFF_DB } from '@shared/types';
import type { EngineParameter } from '@shared/engine-protocol';
import { useAppContext } from '../../context/AppContext';
import { Wheel } from '../stage/KeyboardControl';
import { useMidiWheels } from '../../hooks/useMidiWheels';
import { InstrumentSkinContext, Knob } from './native-controls';
import { MidiLearnProvider } from './midi-learn';
import { PiBrand, PiFader, PiHSlider, PiKeyboard, PiLevelMeter, PiPanel, PiTabBar, PiVoices } from './instrument-ui';

interface SamplerRegion {
  keyLow: number;
  keyHigh: number;
  velLow: number;
  velHigh: number;
  rootKey: number;
  loop: boolean;
  start: number;
  end: number;
  sampleRate: number;
  gain: number;
  label: string;
}

interface SamplerPreset {
  name: string;
  bank: number;
  program: number;
  regions: number;
}

interface SamplerInfo {
  format?: string;
  name?: string;
  program?: number;
  programName?: string;
  regions?: SamplerRegion[];
  missing?: string;
  file?: string;
  fileSize?: number;
  voices?: number;
  maxVoices?: number;
  presetList?: SamplerPreset[];
}

interface SamplerWindowProps {
  assignment: PresetPluginAssignment;
  layerId: string;
  activeNotes: Set<number>;
  onClose: () => void;
  onUpdate: (patch: Partial<PresetPluginAssignment>) => void;
  onOpenStore: () => void;
  onUseInPatch: () => void | Promise<void>;
  /** Carrega o arquivo no motor quando o layer ainda não existe. */
  onLoadFile?: (filePath: string) => Promise<boolean>;
  /** MIDI learn dos parâmetros do sampler (CC → parâmetro do layer). */
  mappings?: ConcertMapping[];
  onLearnMapping?: (source: MidiBinding, parameterId: string) => void;
  onClearMapping?: (parameterId: string) => void;
}

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
/** Mesma ordem do parâmetro "Vozes" do motor (16..128). */
const POLYPHONY_CHOICES = [16, 32, 64, 128];
const noteName = (note: number) => `${NOTE_NAMES[note % 12]}${Math.floor(note / 12) - 1}`;
const isBlack = (note: number) => [1, 3, 6, 8, 10].includes(note % 12);

function formatBytes(bytes: number): string {
  if (!bytes) return '—';
  const units = ['B', 'KB', 'MB', 'GB'];
  const index = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  return `${(bytes / Math.pow(1024, index)).toFixed(index === 0 ? 0 : 1)} ${units[index]}`;
}

function licenseFor(file: string): { license: string; attribution: string } {
  const lower = file.toLowerCase();
  if (lower.includes('musescore')) return { license: 'MIT', attribution: 'MuseScore_General — S. Christian Collins' };
  if (lower.includes('sonatina')) return { license: 'CC Sampling Plus 1.0', attribution: 'Sonatina Symphonic Orchestra — Mattias Westlund' };
  if (lower.includes('salamander')) return { license: 'CC BY 3.0', attribution: 'Salamander Grand Piano — Alexander Holm' };
  return { license: 'Verificar na origem', attribution: 'Biblioteca externa' };
}

function normalizeFor(min: number, max: number, value: number): number {
  if (max <= min) return 0;
  return Math.max(0, Math.min(1, (value - min) / (max - min)));
}

const RECENT_KEY = 'preseter.sampler.recent.v1';
const FAVORITE_KEY = 'preseter.sampler.favorites.v1';

interface NumberFieldProps {
  value: number;
  min: number;
  max: number;
  step: number;
  decimals: number;
  unit?: string;
  disabled?: boolean;
  ariaLabel: string;
  onCommit: (value: number) => void;
}

const NumberField: React.FC<NumberFieldProps> = ({
  value,
  min,
  max,
  step,
  decimals,
  unit,
  disabled,
  ariaLabel,
  onCommit,
}) => {
  const format = (next: number) => next.toFixed(decimals);
  const [draft, setDraft] = useState(() => format(value));
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    if (!editing) setDraft(format(value));
  }, [value, editing, decimals]);

  const apply = (next: number) => {
    const clamped = Math.min(max, Math.max(min, next));
    setDraft(format(clamped));
    setEditing(false);
    onCommit(clamped);
  };

  const commit = () => {
    const parsed = Number(draft.replace(',', '.').trim());
    if (!Number.isFinite(parsed)) {
      setDraft(format(value));
      setEditing(false);
      return;
    }
    apply(parsed);
  };

  return (
    <span className="flex items-baseline gap-1">
      <input
        type="text"
        inputMode="decimal"
        value={draft}
        disabled={disabled}
        aria-label={ariaLabel}
        onFocus={(event) => {
          setEditing(true);
          event.currentTarget.select();
        }}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault();
            event.currentTarget.blur();
          } else if (event.key === 'Escape') {
            event.preventDefault();
            setDraft(format(value));
            setEditing(false);
            event.currentTarget.blur();
          } else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
            event.preventDefault();
            apply(value + (event.key === 'ArrowUp' ? step : -step));
          }
        }}
        className="w-16 bg-transparent p-0 text-[10px] font-semibold text-white outline-none disabled:opacity-40"
      />
      {unit && <span className="text-[9px]" style={{ color: '#8E8E93' }}>{unit}</span>}
    </span>
  );
};

interface RecentEntry {
  file: string;
  name: string;
  program: number;
}

function readList(key: string): RecentEntry[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(key) ?? '[]');
    return Array.isArray(parsed) ? parsed.filter((entry) => entry && typeof entry.file === 'string') : [];
  } catch {
    return [];
  }
}

export const SamplerWindow: React.FC<SamplerWindowProps> = ({
  assignment,
  layerId,
  activeNotes,
  onClose,
  onUpdate,
  onOpenStore,
  onUseInPatch,
  onLoadFile,
  mappings,
  onLearnMapping,
  onClearMapping,
}) => {
  const { getVstParameters, setVstParameter, setVstLayerMix, setVstSend, preferences } = useAppContext();
  const modern = (preferences?.instrumentTheme ?? 'modern') === 'modern';
  const [info, setInfo] = useState<SamplerInfo | null>(null);
  const [params, setParams] = useState<EngineParameter[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  /** Banco mostrado na lista ('all' = todos). SF2 GS/XG têm dezenas de bancos. */
  const [bankFilter, setBankFilter] = useState<'all' | number>('all');
  const [notice, setNotice] = useState<string | null>(null);
  const [pan, setPan] = useState(assignment.mix?.pan ?? 0);
  const [reverbDb, setReverbDb] = useState(assignment.sends?.[0] ?? SEND_OFF_DB);
  const [recents, setRecents] = useState<RecentEntry[]>(() => readList(RECENT_KEY));
  const [favorites, setFavorites] = useState<RecentEntry[]>(() => readList(FAVORITE_KEY));
  const [tab, setTab] = useState<'instrumentos' | 'favoritos' | 'recentes'>('instrumentos');
  const [cursor, setCursor] = useState(0);
  const [box, setBox] = useState({ x: 80, y: 80, w: 1080, h: 760 });
  const dragRef = useRef<{ dx: number; dy: number } | null>(null);
  const resizeRef = useRef<{ x: number; y: number; w: number; h: number } | null>(null);

  useEffect(() => {
    const width = Math.min(modern ? 1180 : 1080, window.innerWidth - 48);
    const height = Math.min(modern ? 820 : 760, window.innerHeight - 48);
    setBox({
      x: Math.max(24, Math.round((window.innerWidth - width) / 2)),
      y: Math.max(24, Math.round((window.innerHeight - height) / 2)),
      w: width,
      h: height,
    });
  }, [modern]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      const target = event.target as HTMLElement | null;
      if (target?.closest('input,select,textarea')) return;
      event.preventDefault();
      onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const [rawInfo, rawParams] = await Promise.all([
        window.electronAPI.samplerInfo(layerId) as Promise<SamplerInfo>,
        getVstParameters(layerId),
      ]);
      setInfo(rawInfo ?? null);
      setParams(rawParams ?? []);
      setError(null);
    } catch (cause) {
      setInfo(null);
      setParams([]);
      if (assignment.samplePath) {
        setError(cause instanceof Error ? cause.message : 'Falha ao ler o instrumento.');
      } else {
        setError(null);
      }
    } finally {
      setLoading(false);
    }
  }, [assignment.samplePath, getVstParameters, layerId]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const file = info?.file || assignment.samplePath || '';
  const fileName = file.split(/[\\/]/).pop() ?? '—';
  const license = licenseFor(file);
  const regions = info?.regions ?? [];
  const presets = info?.presetList ?? [];

  const zoneLow = useMemo(
    () => (regions.length ? Math.min(...regions.map((region) => region.keyLow)) : assignment.minNote ?? 0),
    [regions, assignment.minNote]
  );
  const zoneHigh = useMemo(
    () => (regions.length ? Math.max(...regions.map((region) => region.keyHigh)) : assignment.maxNote ?? 127),
    [regions, assignment.maxNote]
  );

  const filteredPresets = useMemo(() => {
    const term = search.trim().toLowerCase();
    const list = presets
      .map((preset, index) => ({ ...preset, index }))
      .filter((preset) => bankFilter === 'all' || preset.bank === bankFilter)
      .filter((preset) => !term || preset.name.toLowerCase().includes(term));
    // Ordem do teclado: banco e depois número do programa (o SF2 pode vir fora de ordem).
    list.sort((a, b) => a.bank - b.bank || a.program - b.program || a.index - b.index);
    return list.slice(0, 1000);
  }, [presets, search, bankFilter]);

  /** Bancos do arquivo com a contagem de cada um, para o seletor. */
  const bankCounts = useMemo(() => {
    const counts = new Map<number, number>();
    for (const preset of presets) counts.set(preset.bank, (counts.get(preset.bank) ?? 0) + 1);
    return Array.from(counts.entries()).sort(([a], [b]) => a - b);
  }, [presets]);

  // Arquivo novo: volta para "todos" se o banco escolhido não existe nele.
  useEffect(() => {
    if (bankFilter !== 'all' && !bankCounts.some(([bank]) => bank === bankFilter)) setBankFilter('all');
  }, [bankCounts, bankFilter]);

  const presetGroups = useMemo(() => {
    const groups = new Map<number, typeof filteredPresets>();
    for (const preset of filteredPresets) {
      const list = groups.get(preset.bank) ?? [];
      list.push(preset);
      groups.set(preset.bank, list);
    }
    return Array.from(groups.entries()).sort(([a], [b]) => a - b);
  }, [filteredPresets]);

  useEffect(() => setCursor(0), [search, bankFilter]);

  const param = useCallback(
    (name: string) => params.find((item) => item.name.toLowerCase() === name.toLowerCase()),
    [params]
  );

  const setParam = useCallback(
    async (name: string, value: number) => {
      const target = param(name);
      if (!target) return;
      await setVstParameter(layerId, String(target.index), value);
      setParams((previous) =>
        previous.map((item) => (item.index === target.index ? { ...item, value } : item))
      );
    },
    [layerId, param, setVstParameter]
  );

  const polyphonyParam = param('Vozes');
  const polyphonyIndex = polyphonyParam
    ? Math.round(polyphonyParam.value * (POLYPHONY_CHOICES.length - 1))
    : (() => {
        // Valores livres (12, 24, 48 dos presets) caem na opção igual ou logo acima.
        const voices = assignment.sampler?.polyphony ?? info?.maxVoices ?? 64;
        const index = POLYPHONY_CHOICES.findIndex((choice) => choice >= voices);
        return index < 0 ? POLYPHONY_CHOICES.length - 1 : index;
      })();
  const polyphonyValue =
    POLYPHONY_CHOICES[Math.max(0, Math.min(POLYPHONY_CHOICES.length - 1, polyphonyIndex))];

  const changePolyphony = async (value: number) => {
    const choice = POLYPHONY_CHOICES.indexOf(value);
    if (choice < 0) return;
    await setParam('Vozes', choice / (POLYPHONY_CHOICES.length - 1));
    onUpdate({
      sampler: {
        ...(assignment.sampler ?? {}),
        polyphony: value,
      },
    });
    setInfo((previous) => (previous ? { ...previous, maxVoices: value } : previous));
  };

  const loadPreset = useCallback(
    async (index: number) => {
      try {
        await window.electronAPI.vstSetProgram(layerId, index);
        await refresh();
        const entry = { file, name: presets[index]?.name ?? info?.name ?? fileName, program: index };
        const next = [entry, ...recents.filter((item) => !(item.file === file && item.program === index))].slice(0, 12);
        setRecents(next);
        localStorage.setItem(RECENT_KEY, JSON.stringify(next));
        // O motor religa os loops ao trocar de instrumento; o patch salvo também.
        onUpdate({
          programIndex: presets[index]?.program ?? index,
          bank: presets[index]?.bank ?? 0,
          ...(assignment.sampler ? { sampler: { ...assignment.sampler, loop: true } } : {}),
        });
        setNotice(`Instrumento: ${presets[index]?.name ?? ''}`);
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : 'Falha ao trocar o instrumento.');
      }
    },
    [assignment.sampler, file, fileName, info?.name, layerId, onUpdate, presets, recents, refresh]
  );

  const reloadFile = useCallback(
    async (path: string, program = 0) => {
      try {
        setLoading(true);
        try {
          // Arquivo novo: os loops dele valem (o "loop desligado" era do arquivo anterior).
          await window.electronAPI.samplerReload(layerId, path, {
            loop: true,
            polyphony: assignment.sampler?.polyphony ?? 64,
            programIndex: program,
            bank: 0,
          });
        } catch (reloadError) {
          // Layer ainda não existe no motor (sampler criado vazio): carrega agora.
          if (!onLoadFile) throw reloadError;
          const loaded = await onLoadFile(path);
          if (!loaded) throw reloadError;
          if (program > 0) await window.electronAPI.vstSetProgram(layerId, program);
        }
        onUpdate({
          samplePath: path,
          programIndex: program,
          bank: 0,
          ...(assignment.sampler ? { sampler: { ...assignment.sampler, loop: true } } : {}),
        });
        await refresh();
        setNotice('Arquivo carregado.');
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : 'Falha ao carregar o arquivo.');
      } finally {
        setLoading(false);
      }
    },
    [assignment.sampler, layerId, onLoadFile, onUpdate, refresh]
  );

  const openFile = async () => {
    const path = await window.electronAPI.samplerPickFile();
    if (path) await reloadFile(path);
  };

  const toggleFavorite = () => {
    const key = `${file}|${info?.program ?? 0}`;
    const exists = favorites.some((item) => `${item.file}|${item.program}` === key);
    const next = exists
      ? favorites.filter((item) => `${item.file}|${item.program}` !== key)
      : [{ file, name: info?.programName ?? info?.name ?? fileName, program: info?.program ?? 0 }, ...favorites].slice(0, 24);
    setFavorites(next);
    localStorage.setItem(FAVORITE_KEY, JSON.stringify(next));
  };

  const isFavorite = favorites.some((item) => `${item.file}|${item.program}` === `${file}|${info?.program ?? 0}`);
  const currentPreset = info?.programName ?? info?.name ?? fileName;

  const keys: Array<{ note: number; black: boolean; left: number; width: number }> = [];
  {
    const low = 36;
    const high = 96;
    let whiteIndex = 0;
    const whiteWidth = 100 / 36; // 3 oitavas + notas finais
    const totalWhites = Array.from({ length: high - low + 1 }, (_, index) => low + index).filter((note) => !isBlack(note)).length;
    const width = 100 / totalWhites;
    void whiteWidth;
    for (let note = low; note <= high; note += 1) {
      if (isBlack(note)) continue;
      keys.push({ note, black: false, left: whiteIndex * width, width });
      whiteIndex += 1;
    }
    for (let note = low; note <= high; note += 1) {
      if (!isBlack(note)) continue;
      const whitesBefore = Array.from({ length: note - low }, (_, index) => low + index).filter((item) => !isBlack(item)).length;
      keys.push({ note, black: true, left: whitesBefore * width - width * 0.32, width: width * 0.64 });
    }
  }

  // Rodas de expressão: pitch bend (com mola, volta ao centro) e modulação
  // (vibrato no sampler). Vão para o patch atual pelo mesmo caminho do teclado.
  const [pitchBend, setPitchBend] = useState(0);
  const [modulation, setModulation] = useState(0);
  const sendPitchBend = (value: number) => {
    setPitchBend(value);
    const raw = Math.max(0, Math.min(16383, Math.round(8192 + value * 8191)));
    void window.electronAPI.engineMidi([0xe0, raw & 0x7f, (raw >> 7) & 0x7f]);
  };
  const sendModulation = (value: number) => {
    setModulation(value);
    void window.electronAPI.engineMidi([0xb0, 1, Math.round(value * 127)]);
  };

  // As rodas da tela acompanham as do teclado MIDI.
  useMidiWheels(setPitchBend, setModulation);

  /** Visual novo: knob igual ao dos outros instrumentos + campo para digitar. */
  const renderKnob = (
    label: string,
    paramName: string,
    min: number,
    max: number,
    decimals: number,
    unit: string,
    scale = 1,
    /** Padrão de fábrica (valor físico) para o duplo clique, se o motor não informar. */
    fallback = 0,
  ) => {
    const target = param(paramName);
    const normalized = target?.value ?? normalizeFor(min, max, fallback);
    const resetTo = target?.defaultValue ?? normalizeFor(min, max, fallback);
    const physical = min + normalized * (max - min);
    const show = (position: number) => `${((min + position * (max - min)) * scale).toFixed(decimals)} ${unit}`;
    return (
      <div key={label} className="flex flex-col items-center gap-1">
        <Knob
          label={label}
          learnKey={paramName}
          ariaLabel={`${label} knob`}
          value={normalized}
          display={show(normalized)}
          format={show}
          onChange={(value) => { if (target) void setParam(paramName, value); }}
          onReset={() => { if (target) void setParam(paramName, resetTo); }}
        />
        <NumberField
          value={physical * scale}
          min={min * scale}
          max={max * scale}
          step={scale === 100 ? 1 : Math.pow(10, -decimals)}
          decimals={decimals}
          unit={unit}
          disabled={!target}
          ariaLabel={label}
          onCommit={(value) => { void setParam(paramName, normalizeFor(min, max, value / scale)); }}
        />
      </div>
    );
  };

  const renderControl = (
    label: string,
    paramName: string,
    min: number,
    max: number,
    decimals: number,
    unit: string,
    scale = 1,
    fallback?: number
  ) => {
    const target = param(paramName);
    const normalized = target?.value ?? normalizeFor(min, max, fallback ?? 0);
    const physical = min + normalized * (max - min);
    return (
      <div key={label} className="flex min-w-0 flex-1 flex-col gap-1 rounded-lg px-2 py-2" style={{ background: '#232325', border: '1px solid #3A3A3C' }}>
        <span className="truncate text-[9px] uppercase tracking-wide" style={{ color: '#8E8E93' }}>{label}</span>
        <input
          type="range"
          min={0}
          max={1}
          step={0.001}
          value={normalized}
          data-default={target?.defaultValue ?? normalizeFor(min, max, fallback ?? 0)}
          title="Duplo clique volta ao padrão"
          disabled={!target}
          aria-label={`${label} slider`}
          onChange={(event) => void setParam(paramName, Number(event.target.value))}
          className="h-1 w-full"
          style={{ accentColor: '#0A84FF' }}
        />
        <NumberField
          value={physical * scale}
          min={min * scale}
          max={max * scale}
          step={scale === 100 ? 1 : Math.pow(10, -decimals)}
          decimals={decimals}
          unit={unit}
          disabled={!target}
          ariaLabel={label}
          onCommit={(value) => {
            void setParam(paramName, normalizeFor(min, max, value / scale));
          }}
        />
      </div>
    );
  };

  const browserAside = (
    <aside
      className={modern ? 'pi-panel pi-sampler-browser flex w-[250px] shrink-0 flex-col !p-0' : 'flex w-[260px] shrink-0 flex-col'}
      style={modern ? undefined : { borderRight: '1px solid #3A3A3C' }}
    >
      {modern && <div className="pi-panel-head mx-3 mt-3"><span className="pi-panel-title">Browser</span></div>}
      <div className="p-2">
        <input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              event.preventDefault();
              onClose();
              return;
            }
            if (tab !== 'instrumentos' || filteredPresets.length === 0) return;
            if (event.key === 'ArrowDown') {
              event.preventDefault();
              setCursor((current) => Math.min(filteredPresets.length - 1, current + 1));
            } else if (event.key === 'ArrowUp') {
              event.preventDefault();
              setCursor((current) => Math.max(0, current - 1));
            } else if (event.key === 'Enter') {
              event.preventDefault();
              const preset = filteredPresets[Math.min(cursor, filteredPresets.length - 1)];
              if (preset) void loadPreset(preset.index);
            }
          }}
          placeholder="Buscar instrumento…"
          className="w-full rounded-lg px-2 py-1.5 text-[11px] text-white outline-none"
          style={{ background: '#2C2C2E', border: '1px solid #3A3A3C' }}
        />
        {tab === 'instrumentos' && bankCounts.length > 1 && (
          <select
            aria-label="Banco"
            value={bankFilter === 'all' ? 'all' : String(bankFilter)}
            onChange={(event) => setBankFilter(event.target.value === 'all' ? 'all' : Number(event.target.value))}
            className="mt-1 w-full rounded-lg px-2 py-1 text-[10px] text-white outline-none"
            style={{ background: '#2C2C2E', border: '1px solid #3A3A3C' }}
          >
            <option value="all">Todos os bancos ({presets.length} instrumentos)</option>
            {bankCounts.map(([bank, count]) => (
              <option key={bank} value={bank}>
                Banco {bank}{bank === 128 ? ' · bateria' : ''} ({count})
              </option>
            ))}
          </select>
        )}
        {tab === 'instrumentos' && filteredPresets.length > 0 && (
          <div className="mt-1 truncate text-[9px]" style={{ color: '#6E6E73' }}>
            {filteredPresets[Math.min(cursor, filteredPresets.length - 1)]?.name}
          </div>
        )}
      </div>
      <div className="flex gap-1 px-2 pb-2">
        {(['instrumentos', 'favoritos', 'recentes'] as const).map((item) => (
          <button
            key={item}
            type="button"
            onClick={() => setTab(item)}
            className="flex-1 rounded px-1 py-1 text-[9px] font-semibold capitalize"
            style={tab === item ? { background: modern ? 'var(--pi-accent)' : '#0A84FF', color: modern ? '#1a1208' : '#fff' } : { background: '#2C2C2E', color: '#C6C6CB' }}
          >
            {item}
          </button>
        ))}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-1 pb-2">
        {tab === 'instrumentos' && presetGroups.map(([bank, group]) => (
          <div key={bank}>
            <div className="sticky top-0 z-10 px-2 py-1 text-[9px] font-semibold uppercase tracking-wide" style={{ background: '#1C1C1E', color: '#6E6E73' }}>
              Banco {bank}{bank === 128 ? ' · bateria' : ''} · {group.length} instrumento(s)
            </div>
            {group.map((preset) => {
              const flatIndex = filteredPresets.indexOf(preset);
              const active = preset.name === currentPreset;
              return (
              <button
                key={`${preset.bank}-${preset.program}-${preset.index}`}
                type="button"
                onClick={() => void loadPreset(preset.index)}
                onMouseEnter={() => setCursor(flatIndex)}
                className="block w-full rounded px-2 py-1.5 text-left text-[11px] hover:bg-white/10"
                style={{
                  color: active ? (modern ? 'var(--pi-accent)' : '#7FB6FF') : '#C6C6CB',
                  background: flatIndex === cursor ? 'rgba(255,255,255,0.07)' : 'transparent',
                }}
              >
                <span className="block truncate">{preset.name}</span>
                <span className="text-[9px]" style={{ color: '#8E8E93' }}>Prog {preset.program} · {preset.regions} reg.</span>
              </button>
              );
            })}
          </div>
        ))}
        {tab === 'favoritos' && (favorites.length === 0 ? (
          <p className="px-2 py-2 text-[10px]" style={{ color: '#8E8E93' }}>Nenhum favorito ainda.</p>
        ) : favorites.map((entry) => (
          <button key={`${entry.file}-${entry.program}`} type="button" className="block w-full rounded px-2 py-1.5 text-left text-[11px] hover:bg-white/10" style={{ color: '#C6C6CB' }} onClick={() => void reloadFile(entry.file, entry.program)}>
            <span className="block truncate">{entry.name}</span>
            <span className="text-[9px]" style={{ color: '#8E8E93' }}>{entry.file.split(/[\\/]/).pop()}</span>
          </button>
        )))}
        {tab === 'recentes' && (recents.length === 0 ? (
          <p className="px-2 py-2 text-[10px]" style={{ color: '#8E8E93' }}>Nada recente.</p>
        ) : recents.map((entry) => (
          <button key={`${entry.file}-${entry.program}-${entry.name}`} type="button" className="block w-full rounded px-2 py-1.5 text-left text-[11px] hover:bg-white/10" style={{ color: '#C6C6CB' }} onClick={() => void reloadFile(entry.file, entry.program)}>
            <span className="block truncate">{entry.name}</span>
            <span className="text-[9px]" style={{ color: '#8E8E93' }}>{entry.file.split(/[\\/]/).pop()}</span>
          </button>
        )))}
      </div>
      <div className="px-2 py-2 text-[9px]" style={{ borderTop: '1px solid #3A3A3C', color: '#8E8E93' }}>
        ↑↓ navegar · Enter carregar · Esc fechar
      </div>
    </aside>
  );

  const applyPan = (value: number) => {
    setPan(value);
    void setVstLayerMix(layerId, { pan: value });
    onUpdate({ mix: { volumeDb: 0, muted: false, solo: false, ...(assignment.mix ?? {}), pan: value } });
  };
  const applyReverb = (value: number) => {
    setReverbDb(value);
    void setVstSend(layerId, 1, value);
    onUpdate({ sends: [value, ...(assignment.sends ?? []).slice(1)] });
  };

  /** Parâmetro do motor em faixa física (min–max), com texto e digitação. */
  const physicalProps = (paramName: string, min: number, max: number, decimals: number, unit: string, scale = 1) => {
    const target = param(paramName);
    const normalized = target?.value ?? 0;
    const show = (position: number) => `${((min + position * (max - min)) * scale).toFixed(decimals)}${unit ? ` ${unit}` : ''}`;
    return {
      learnKey: paramName,
      value: normalized,
      display: show(normalized),
      format: show,
      onChange: (value: number) => { if (target) void setParam(paramName, value); },
      onReset: () => { if (target) void setParam(paramName, target.defaultValue); },
    };
  };
  const cutoffProps = (() => {
    const target = param('Filtro');
    const normalized = target?.value ?? 1;
    const show = (position: number) => {
      const hz = 100 + position * (20000 - 100);
      return hz >= 1000 ? `${(hz / 1000).toFixed(1)} kHz` : `${Math.round(hz)} Hz`;
    };
    return {
      learnKey: 'Filtro',
      value: normalized,
      display: show(normalized),
      format: show,
      onChange: (value: number) => { if (target) void setParam('Filtro', value); },
      onReset: () => { if (target) void setParam('Filtro', target.defaultValue); },
    };
  })();

  const playNote = (note: number, on: boolean) => {
    void window.electronAPI.engineMidi(on ? [0x90, note, 100] : [0x80, note, 0]);
  };

  const velLow = regions.length ? Math.min(...regions.map((region) => region.velLow)) : 1;
  const velHigh = regions.length ? Math.max(...regions.map((region) => region.velHigh)) : 127;
  const roots = Array.from(new Set(regions.map((region) => region.rootKey))).sort((a, b) => a - b);
  const loopCount = regions.filter((region) => region.loop).length;

  const zoneMap = (() => {
    const low = Math.max(0, Math.min(zoneLow, 127) - 2);
    const high = Math.min(127, Math.max(zoneHigh, low + 12) + 2);
    const span = high - low + 1;
    const width = 600;
    const height = 200;
    const x = (note: number) => ((note - low) / span) * width;
    const y = (velocity: number) => height - (velocity / 127) * (height - 8) - 4;
    return (
      <svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" className="h-full w-full" aria-label="Mapa de zonas (teclas × velocity)">
        {Array.from({ length: 11 }, (_, index) => low + Math.round((span / 10) * index)).map((note) => (
          <path key={`g${note}`} d={`M${x(note)} 0V${height}`} stroke="rgba(255,255,255,0.05)" />
        ))}
        {[32, 64, 96].map((velocity) => <path key={`v${velocity}`} d={`M0 ${y(velocity)}H${width}`} stroke="rgba(255,255,255,0.05)" />)}
        {regions.slice(0, 2000).map((region, index) => (
          <rect
            key={index}
            x={x(region.keyLow)}
            y={y(region.velHigh)}
            width={Math.max(1.5, x(region.keyHigh + 1) - x(region.keyLow) - 0.8)}
            height={Math.max(1.5, y(region.velLow) - y(region.velHigh))}
            fill="var(--pi-accent)"
            fillOpacity={region.loop ? 0.22 : 0.14}
            stroke="var(--pi-accent)"
            strokeOpacity="0.55"
            strokeWidth="0.8"
            vectorEffect="non-scaling-stroke"
          >
            <title>{`${region.label || 'Região'} · ${noteName(region.keyLow)}–${noteName(region.keyHigh)} · vel ${region.velLow}–${region.velHigh} · raiz ${noteName(region.rootKey)}${region.loop ? ' · loop' : ''}`}</title>
          </rect>
        ))}
        {roots.map((root) => (
          <path key={`r${root}`} d={`M${x(root) + (x(root + 1) - x(root)) / 2} ${height - 10}V${height}`} stroke="#f2c08f" strokeWidth="1.6" vectorEffect="non-scaling-stroke" />
        ))}
        {Array.from(activeNotes).filter((note) => note >= low && note <= high).map((note) => (
          <rect key={`a${note}`} x={x(note)} y={0} width={Math.max(2, x(note + 1) - x(note))} height={height} fill="#ffffff" fillOpacity="0.16" />
        ))}
      </svg>
    );
  })();

  const zoneStat = (label: string, value: React.ReactNode, title?: string) => (
    <div className="flex min-w-0 flex-1 flex-col items-center gap-1 px-2" title={title}>
      <span className="pi-ctl-label">{label}</span>
      <span className="truncate text-[17px] font-medium" style={{ color: '#ececee' }}>{value}</span>
    </div>
  );

  const [samplerTab, setSamplerTab] = useState<'main' | 'mapping' | 'info'>('main');

  const mainTab = (
    <div className="grid h-full min-h-0 grid-cols-[minmax(0,1.9fr)_minmax(0,0.9fr)_minmax(0,0.85fr)] grid-rows-[auto_minmax(0,1fr)] gap-2.5">
      <PiPanel title="Zone" className="row-span-2 flex min-h-0 flex-col">
        <div className="flex divide-x divide-[#2a2a2c]">
          {zoneStat('Key Range', `${noteName(zoneLow)} – ${noteName(zoneHigh)}`)}
          {zoneStat('Velocity', `${velLow} – ${velHigh}`)}
          {zoneStat('Root Key', roots.length === 0 ? '—' : roots.length === 1 ? noteName(roots[0]) : `${noteName(roots[0])}…${noteName(roots[roots.length - 1])}`, `${roots.length} nota(s) raiz`)}
          {zoneStat('Regiões', regions.length)}
        </div>
        <div className="pi-valuebox mt-3 !block min-h-[120px] flex-1 !p-0 overflow-hidden">{zoneMap}</div>
        <div className="mt-3 flex items-start justify-around gap-2">
          <Knob label="Transpose" ariaLabel="Transpose knob" {...physicalProps('Transpose', -24, 24, 0, 'st')} />
          <Knob label="Fine Tune" ariaLabel="Fine tune knob" {...physicalProps('Fine tune', -100, 100, 0, 'ct')} />
          <Knob label="Velocity" ariaLabel="Velocity knob" {...physicalProps('Velocity', 0, 1, 0, '%', 100)} />
          <div className="flex flex-col items-center gap-1.5">
            <span className="pi-ctl-label">Loop</span>
            <span className="pi-valuebox !min-w-[64px] text-center">{loopCount > 0 ? `${loopCount}/${regions.length}` : 'Off'}</span>
          </div>
          <label className="flex flex-col items-center gap-1.5">
            <span className="pi-ctl-label">Polifonia</span>
            <select aria-label="Polifonia" value={polyphonyValue} onChange={(event) => void changePolyphony(Number(event.target.value))} className="pi-select !min-w-[96px]">
              {[...POLYPHONY_CHOICES].reverse().map((choice) => <option key={choice} value={choice}>{choice} vozes</option>)}
            </select>
            <span className="text-[10px]" style={{ color: '#9a9a9e' }}>{info?.voices ?? 0}/{polyphonyValue} em uso</span>
          </label>
        </div>
      </PiPanel>
      <PiPanel title="Amp Env">
        <div className="flex justify-around">
          <PiFader label="A" height={72} {...physicalProps('Ataque', 0, 2, 2, 's')} />
          <PiFader label="D" height={72} accent {...physicalProps('Decay', 0, 5, 2, 's')} />
          <PiFader label="S" height={72} {...physicalProps('Sustain', 0, 1, 0, '%', 100)} />
          <PiFader label="R" height={72} {...physicalProps('Release', 0, 5, 2, 's')} />
        </div>
      </PiPanel>
      <PiPanel title="Effects">
        <div className="space-y-2.5">
          <PiHSlider label="Volume" labelWidth={58} {...physicalProps('Ganho', -24, 12, 1, 'dB')} />
          <PiHSlider
            label="Pan"
            labelWidth={58}
            value={(pan + 1) / 2}
            display={pan === 0 ? 'C' : `${pan < 0 ? 'E' : 'D'} ${Math.round(Math.abs(pan) * 100)}`}
            format={(position) => `${Math.round((position * 2 - 1) * 100)}`}
            onChange={(position) => applyPan(Math.round((position * 2 - 1) * 100) / 100)}
            onReset={() => applyPan(0)}
          />
          <PiHSlider
            label="Reverb"
            labelWidth={58}
            value={(reverbDb + 60) / 60}
            display={reverbDb <= -60 ? 'Off' : `${reverbDb.toFixed(1)} dB`}
            format={(position) => `${(position * 60 - 60).toFixed(1)} dB`}
            onChange={(position) => applyReverb(Math.round((position * 60 - 60) * 2) / 2)}
            onReset={() => applyReverb(-60)}
          />
        </div>
      </PiPanel>
      <PiPanel title="Filter">
        <div className="space-y-2.5">
          <div className="flex items-center gap-2">
            <span className="pi-ctl-label w-[70px] flex-none">Type</span>
            <span className="pi-valuebox flex-1">Low Pass 12</span>
          </div>
          <PiHSlider label="Cutoff" {...cutoffProps} />
          <PiHSlider label="Resonance" {...physicalProps('Ressonância', 0, 1, 0, '%', 100)} />
        </div>
      </PiPanel>
      <PiPanel title="Expressão">
        <div className="flex items-end justify-around gap-2">
          <div className="flex flex-col items-center gap-1">
            <Wheel label="Pitch" value={pitchBend} springy showLabel={false} onChange={sendPitchBend} onRelease={() => sendPitchBend(0)} />
            <span className="pi-ctl-label">Pitch</span>
            <span className="text-[10px]" style={{ color: '#ececee' }}>{pitchBend === 0 ? '0' : `${pitchBend > 0 ? '+' : ''}${(pitchBend * 2).toFixed(1)} st`}</span>
          </div>
          <div className="flex flex-col items-center gap-1">
            <Wheel label="Modulação" value={modulation} springy={false} showLabel={false} onChange={sendModulation} />
            <span className="pi-ctl-label">Vibrato</span>
            <span className="text-[10px]" style={{ color: '#ececee' }}>{Math.round(modulation * 100)}%</span>
          </div>
        </div>
      </PiPanel>
    </div>
  );

  const mappingTab = (
    <PiPanel title={`Mapping · ${regions.length} regiões`} className="h-full overflow-auto">
      <table className="w-full text-left text-[11px]" style={{ color: '#c9c9cc' }}>
        <thead>
          <tr className="pi-ctl-label">
            <th className="py-1 pr-2 font-medium">Região</th>
            <th className="py-1 pr-2 font-medium">Teclas</th>
            <th className="py-1 pr-2 font-medium">Velocity</th>
            <th className="py-1 pr-2 font-medium">Raiz</th>
            <th className="py-1 pr-2 font-medium">Loop</th>
            <th className="py-1 pr-2 font-medium">Taxa</th>
          </tr>
        </thead>
        <tbody>
          {regions.slice(0, 500).map((region, index) => (
            <tr key={index} style={{ borderTop: '1px solid #232325' }}>
              <td className="max-w-[260px] truncate py-1 pr-2">{region.label || `Região ${index + 1}`}</td>
              <td className="py-1 pr-2">{noteName(region.keyLow)}–{noteName(region.keyHigh)}</td>
              <td className="py-1 pr-2">{region.velLow}–{region.velHigh}</td>
              <td className="py-1 pr-2">{noteName(region.rootKey)}</td>
              <td className="py-1 pr-2">{region.loop ? 'Sim' : '—'}</td>
              <td className="py-1 pr-2">{region.sampleRate ? `${(region.sampleRate / 1000).toFixed(1)} kHz` : '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {regions.length > 500 && <p className="pi-note mt-2">Mostrando 500 de {regions.length} regiões.</p>}
    </PiPanel>
  );

  const infoTab = (
    <div className="grid gap-2.5 lg:grid-cols-2">
      <PiPanel title={currentPreset}>
        <p className="text-[12px]" style={{ color: '#b5b5b8' }}>
          {info?.format ?? '—'} · Banco {presets[info?.program ?? 0]?.bank ?? 0} · Programa {presets[info?.program ?? 0]?.program ?? 0}
          {' '}· {regions.length} regiões · {info?.presetList?.length ?? 0} instrumentos
        </p>
        <button type="button" className="pi-btn mt-3" onClick={toggleFavorite}>{isFavorite ? '★ Favorito' : '☆ Favoritar'}</button>
      </PiPanel>
      <PiPanel title="Licença e origem">
        <p className="text-[12px]" style={{ color: '#b5b5b8' }}>{license.license} · {license.attribution}</p>
        <p className="mt-1 break-all text-[11px]" style={{ color: '#8E8E93' }}>{file || '—'}</p>
        {info?.missing ? <p className="mt-1 text-[11px]" style={{ color: '#FF9F0A' }}>Samples faltando: {info.missing}</p> : null}
      </PiPanel>
    </div>
  );

  const modernBody = (
    <div className="flex min-h-0 flex-1 gap-2.5 p-3">
      {browserAside}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-2.5">
        {!file && (
          <div className="pi-panel flex items-center gap-3">
            <div className="min-w-0 flex-1">
              <div className="text-[12px] font-semibold" style={{ color: '#ececee' }}>Nenhum sample carregado</div>
              <div className="pi-note">Escolha um arquivo .sf2 ou .sfz para começar. Você também pode arrastar o arquivo para o channel strip.</div>
            </div>
            <button type="button" className="pi-btn pi-btn-primary" onClick={() => void openFile()}>Abrir arquivo…</button>
          </div>
        )}
        <div className="flex items-center gap-3 px-1">
          <h3 className="min-w-0 flex-1 truncate text-[15px] font-semibold" style={{ color: '#ececee' }}>{currentPreset}</h3>
          <button type="button" className="pi-seg" aria-pressed={isFavorite} onClick={toggleFavorite} title="Favoritar">{isFavorite ? '★' : '☆'}</button>
        </div>
        <div className="min-h-0 flex-1 overflow-auto">
          {samplerTab === 'main' ? mainTab : samplerTab === 'mapping' ? mappingTab : infoTab}
        </div>
        {notice && <div className="rounded px-2 py-1 text-[10px]" style={{ background: '#2a2216', color: '#f2c08f' }}>{notice}</div>}
        {error && <div className="rounded px-2 py-1 text-[10px]" style={{ background: '#3A1417', color: '#FF8A8A' }}>{error}</div>}
        <PiTabBar
          tabs={[{ id: 'main', label: 'Main' }, { id: 'mapping', label: 'Mapping' }, { id: 'info', label: 'Info' }]}
          active={samplerTab}
          onChange={(id) => setSamplerTab(id as 'main' | 'mapping' | 'info')}
        />
        <PiKeyboard onNote={playNote} activeNotes={activeNotes} label="Teclado do sampler" />
      </div>
    </div>
  );

  return (
    <InstrumentSkinContext.Provider value={modern}>
    <MidiLearnProvider layerId={layerId} params={params} mappings={mappings} onLearnMapping={onLearnMapping} onClearMapping={onClearMapping}>
    <div className="pointer-events-none fixed inset-0 z-[90]">
      <div
        className={`pointer-events-auto absolute flex flex-col overflow-hidden rounded-xl shadow-2xl ${modern ? 'pi-window pi-sampler' : ''}`}
        style={modern
          ? { left: box.x, top: box.y, width: box.w, height: box.h }
          : {
            left: box.x,
            top: box.y,
            width: box.w,
            height: box.h,
            background: '#1C1C1E',
            border: '1px solid #3A3A3C',
          }}
      >
        <button
          type="button"
          className={modern
            ? 'pi-icon-btn absolute right-2 top-2.5 z-20 text-[12px]'
            : 'absolute right-2 top-2 z-20 flex h-7 w-7 items-center justify-center rounded-md text-[12px] hover:bg-white/10'}
          style={modern ? undefined : { color: '#8E8E93' }}
          onClick={onClose}
          aria-label="Fechar janela"
          title="Fechar (Esc)"
        >
          ✕
        </button>
        {/* Cabeçalho */}
        <header
          className={`flex items-center gap-2 py-3 pl-4 pr-12 ${modern ? 'pi-header flex-nowrap [&>button]:shrink-0' : 'flex-wrap'}`}
          style={modern ? { cursor: 'move', touchAction: 'none' } : { borderBottom: '1px solid #3A3A3C', cursor: 'move', touchAction: 'none' }}
          onPointerDown={(event) => {
            if ((event.target as HTMLElement).closest('button,input,select,textarea')) return;
            dragRef.current = { dx: event.clientX - box.x, dy: event.clientY - box.y };
            event.currentTarget.setPointerCapture(event.pointerId);
          }}
          onPointerMove={(event) => {
            const drag = dragRef.current;
            if (!drag) return;
            setBox((current) => ({
              ...current,
              x: Math.max(-current.w + 120, Math.min(window.innerWidth - 120, event.clientX - drag.dx)),
              y: Math.max(0, Math.min(window.innerHeight - 48, event.clientY - drag.dy)),
            }));
          }}
          onPointerUp={() => { dragRef.current = null; }}
          onPointerCancel={() => { dragRef.current = null; }}
        >
          <div className="mr-auto flex min-w-0 items-center gap-3">
            {modern && <PiBrand />}
            <span className={modern ? 'pi-name' : 'text-sm font-semibold text-white'}>Leitor de Samples</span>
            <span className={modern ? 'pi-chip pi-chip-blue' : 'rounded px-1.5 py-0.5 text-[9px] font-bold'} style={modern ? undefined : { background: 'rgba(10,132,255,0.2)', color: '#7FB6FF' }}>
              {info?.format ?? '—'}
            </span>
            <div className="min-w-0">
              <div className="truncate text-[11px] text-white">{fileName}</div>
              <div className="truncate text-[9px]" style={{ color: '#8E8E93' }}>
                {file || 'Nenhum arquivo'} · {formatBytes(info?.fileSize ?? 0)}
              </div>
            </div>
          </div>
          <button type="button" className={modern ? 'pi-btn' : 'rounded-lg px-3 py-1.5 text-[11px] font-semibold'} style={modern ? undefined : { background: '#2C2C2E', color: '#E5E5EA', border: '1px solid #3A3A3C' }} onClick={() => void openFile()}>
            Abrir arquivo…
          </button>
          <button type="button" className={modern ? 'pi-btn' : 'rounded-lg px-3 py-1.5 text-[11px] font-semibold'} style={modern ? undefined : { background: '#2C2C2E', color: '#E5E5EA', border: '1px solid #3A3A3C' }} onClick={onOpenStore}>
            Abrir da Loja
          </button>
          <button type="button" className={modern ? 'pi-btn pi-btn-primary' : 'rounded-lg px-3 py-1.5 text-[11px] font-semibold'} style={modern ? undefined : { background: '#0A84FF', color: '#FFFFFF' }} onClick={onUseInPatch}>
            Usar meu patch
          </button>
        </header>

        {modern ? modernBody : (
        <div className="flex min-h-0 flex-1">
          {browserAside}

          {/* Centro */}
          <main className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-3">
            <div className="flex items-start gap-2">
              <div className="min-w-0 flex-1">
                <h3 className="truncate text-base font-semibold text-white">{currentPreset}</h3>
                <p className="text-[10px]" style={{ color: '#8E8E93' }}>
                  {info?.format} · Banco {presets[info?.program ?? 0]?.bank ?? 0} · Programa {presets[info?.program ?? 0]?.program ?? 0}
                  {' '}· {regions.length} regiões · {info?.presetList?.length ?? 0} instrumentos
                </p>
              </div>
              <button
                type="button"
                onClick={toggleFavorite}
                className="rounded-lg px-2 py-1 text-[10px] font-semibold"
                style={{ background: '#2C2C2E', color: isFavorite ? '#FFD60A' : '#C6C6CB', border: '1px solid #3A3A3C' }}
                title="Favoritar"
              >
                {isFavorite ? '★ Favorito' : '☆ Favoritar'}
              </button>
            </div>

            {!file && (
              <section className="flex flex-wrap items-center gap-3 rounded-lg px-3 py-3" style={{ background: '#232325', border: '1px solid #3A3A3C' }}>
                <div className="min-w-0 flex-1">
                  <div className="text-[11px] font-semibold text-white">Nenhum sample carregado</div>
                  <div className="text-[10px]" style={{ color: '#8E8E93' }}>
                    Escolha um arquivo .sf2 ou .sfz para começar. Você também pode arrastar o arquivo para o channel strip.
                  </div>
                </div>
                <button
                  type="button"
                  className="rounded-lg px-3 py-1.5 text-[11px] font-semibold"
                  style={{ background: '#0A84FF', color: '#FFFFFF' }}
                  onClick={() => void openFile()}
                >
                  Abrir arquivo…
                </button>
              </section>
            )}

            {/* Teclado */}
            <section className="rounded-lg p-2" style={{ background: '#232325', border: '1px solid #3A3A3C' }}>
              <div className="mb-1 flex items-center justify-between text-[9px]" style={{ color: '#8E8E93' }}>
                <span>Zona de teclas {noteName(zoneLow)}–{noteName(zoneHigh)} · {activeNotes.size} nota(s) ativa(s)</span>
                <span>{assignment.minNote ?? 0}–{assignment.maxNote ?? 127}</span>
              </div>
              <div className="relative h-[86px] w-full select-none">
                {keys.filter((key) => !key.black).map((key) => {
                  const inZone = key.note >= (assignment.minNote ?? 0) && key.note <= (assignment.maxNote ?? 127);
                  const active = activeNotes.has(key.note);
                  return (
                    <div
                      key={key.note}
                      className="absolute bottom-0 top-0 rounded-b"
                      style={{
                        left: `${key.left}%`,
                        width: `${key.width}%`,
                        background: active ? '#0A84FF' : inZone ? '#E9E9EE' : '#B9B9BF',
                        border: '1px solid #1C1C1E',
                        opacity: inZone ? 1 : 0.55,
                      }}
                    >
                      {key.note % 12 === 0 && (
                        <span className="absolute bottom-1 left-1 text-[7px]" style={{ color: '#3A3A3C' }}>{noteName(key.note)}</span>
                      )}
                    </div>
                  );
                })}
                {keys.filter((key) => key.black).map((key) => {
                  const inZone = key.note >= (assignment.minNote ?? 0) && key.note <= (assignment.maxNote ?? 127);
                  const active = activeNotes.has(key.note);
                  return (
                    <div
                      key={key.note}
                      className="absolute top-0 h-[58%] rounded-b"
                      style={{
                        left: `${key.left}%`,
                        width: `${key.width}%`,
                        background: active ? '#0A84FF' : '#111113',
                        border: '1px solid #000',
                        opacity: inZone ? 1 : 0.5,
                      }}
                    />
                  );
                })}
              </div>
            </section>

            {/* Controles */}
            {modern ? (
              <div className="grid gap-3 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
                <section className="hw-inset p-3">
                  <div className="hw-label mb-3">Saída</div>
                  <div className="flex flex-wrap items-start justify-around gap-x-3 gap-y-3">
                    {renderKnob('Volume', 'Ganho', -24, 12, 1, 'dB')}
                    <div className="flex flex-col items-center gap-1">
                      <Knob
                        label="Pan"
                        ariaLabel="Pan knob"
                        value={(pan + 1) / 2}
                        display={pan === 0 ? 'C' : `${pan < 0 ? 'E' : 'D'} ${Math.round(Math.abs(pan) * 100)}`}
                        format={(position) => `${Math.round((position * 2 - 1) * 100)}`}
                        onChange={(position) => ((value: number) => { setPan(value); void setVstLayerMix(layerId, { pan: value }); onUpdate({ mix: { volumeDb: 0, muted: false, solo: false, ...(assignment.mix ?? {}), pan: value } }); })(Math.round((position * 2 - 1) * 100) / 100)}
                        onReset={() => ((value: number) => { setPan(value); void setVstLayerMix(layerId, { pan: value }); onUpdate({ mix: { volumeDb: 0, muted: false, solo: false, ...(assignment.mix ?? {}), pan: value } }); })(0)}
                      />
                      <NumberField value={Math.round(pan * 100)} min={-100} max={100} step={1} decimals={0} ariaLabel="Pan" onCommit={(value) => ((value: number) => { setPan(value); void setVstLayerMix(layerId, { pan: value }); onUpdate({ mix: { volumeDb: 0, muted: false, solo: false, ...(assignment.mix ?? {}), pan: value } }); })(value / 100)} />
                    </div>
                    <div className="flex flex-col items-center gap-1">
                      <Knob
                        label="Reverb"
                        ariaLabel="Reverb knob"
                        value={(reverbDb + 60) / 60}
                        display={reverbDb <= -60 ? 'Desligado' : `${reverbDb.toFixed(1)} dB`}
                        format={(position) => `${(position * 60 - 60).toFixed(1)} dB`}
                        onChange={(position) => ((value: number) => { setReverbDb(value); void setVstSend(layerId, 1, value); onUpdate({ sends: [value, ...(assignment.sends ?? []).slice(1)] }); })(Math.round((position * 60 - 60) * 2) / 2)}
                        onReset={() => ((value: number) => { setReverbDb(value); void setVstSend(layerId, 1, value); onUpdate({ sends: [value, ...(assignment.sends ?? []).slice(1)] }); })(-60)}
                      />
                      <NumberField value={reverbDb} min={-60} max={0} step={0.5} decimals={1} unit="dB" ariaLabel="Reverb" onCommit={(value) => ((value: number) => { setReverbDb(value); void setVstSend(layerId, 1, value); onUpdate({ sends: [value, ...(assignment.sends ?? []).slice(1)] }); })(value)} />
                    </div>
                    <label className="flex min-w-[96px] flex-col items-center gap-1.5">
                      <span className="text-[9.5px] font-medium" style={{ color: '#9AA3B2' }}>Polifonia</span>
                      <select
                        aria-label="Polifonia"
                        value={polyphonyValue}
                        onChange={(event) => void changePolyphony(Number(event.target.value))}
                        className="pi-select w-full"
                      >
                        {[...POLYPHONY_CHOICES].reverse().map((choice) => (
                          <option key={choice} value={choice}>{choice} vozes</option>
                        ))}
                      </select>
                      <span className="text-[10px] font-semibold" style={{ color: '#B7BECA' }}>{info?.voices ?? 0}/{polyphonyValue} em uso</span>
                    </label>
                  </div>
                </section>
                <section className="hw-inset p-3">
                  <div className="hw-label mb-3">Envelope (ADSR)</div>
                  <div className="flex flex-wrap items-start justify-around gap-x-3 gap-y-3">
                    {renderKnob('Ataque', 'Ataque', 0, 2, 2, 's')}
                    {renderKnob('Decay', 'Decay', 0, 5, 2, 's')}
                    {renderKnob('Sustain', 'Sustain', 0, 1, 0, '%', 100, 1)}
                    {renderKnob('Release', 'Release', 0, 5, 2, 's')}
                  </div>
                </section>
              </div>
            ) : (
              <section className="flex flex-wrap gap-2">
                {renderControl('Volume', 'Ganho', -24, 12, 1, 'dB')}
                <div className="flex min-w-[110px] flex-1 flex-col gap-1 rounded-lg px-2 py-2" style={{ background: '#232325', border: '1px solid #3A3A3C' }}>
                  <span className="text-[9px] uppercase tracking-wide" style={{ color: '#8E8E93' }}>Pan</span>
                  <input type="range" min={-1} max={1} step={0.01} value={pan} data-default={0} aria-label="Pan slider" onChange={(event) => { const value = Number(event.target.value); setPan(value); void setVstLayerMix(layerId, { pan: value }); onUpdate({ mix: { volumeDb: 0, muted: false, solo: false, ...(assignment.mix ?? {}), pan: value } }); }} className="h-1 w-full" style={{ accentColor: '#0A84FF' }} />
                  <NumberField
                    value={Math.round(pan * 100)}
                    min={-100}
                    max={100}
                    step={1}
                    decimals={0}
                    ariaLabel="Pan"
                    onCommit={(value) => {
                      const next = value / 100;
                      setPan(next);
                      void setVstLayerMix(layerId, { pan: next });
                      onUpdate({ mix: { volumeDb: 0, muted: false, solo: false, ...(assignment.mix ?? {}), pan: next } });
                    }}
                  />
                </div>
                <div className="flex min-w-[110px] flex-1 flex-col gap-1 rounded-lg px-2 py-2" style={{ background: '#232325', border: '1px solid #3A3A3C' }}>
                  <span className="text-[9px] uppercase tracking-wide" style={{ color: '#8E8E93' }}>Polifonia</span>
                  <select
                    aria-label="Polifonia"
                    value={polyphonyValue}
                    onChange={(event) => void changePolyphony(Number(event.target.value))}
                    className="hw-inset w-full px-1 py-0.5 text-[10px] text-white outline-none"
                  >
                    {[...POLYPHONY_CHOICES].reverse().map((choice) => (
                      <option key={choice} value={choice}>{choice} vozes</option>
                    ))}
                  </select>
                  <span className="text-[10px] font-semibold text-white">
                    {info?.voices ?? 0}/{polyphonyValue}
                  </span>
                </div>
                {/* Envelope na ordem ADSR: ataque, decay, sustain e release. */}
                {renderControl('Ataque', 'Ataque', 0, 2, 2, 's')}
                {renderControl('Decay', 'Decay', 0, 5, 2, 's')}
                {renderControl('Sustain', 'Sustain', 0, 1, 0, '%', 100)}
                {renderControl('Release', 'Release', 0, 5, 2, 's')}
                <div className="flex min-w-[110px] flex-1 flex-col gap-1 rounded-lg px-2 py-2" style={{ background: '#232325', border: '1px solid #3A3A3C' }}>
                  <span className="text-[9px] uppercase tracking-wide" style={{ color: '#8E8E93' }}>Reverb</span>
                  <input type="range" min={-60} max={0} step={0.5} value={reverbDb} data-default={-60} aria-label="Reverb slider" onChange={(event) => { const value = Number(event.target.value); setReverbDb(value); void setVstSend(layerId, 1, value); onUpdate({ sends: [value, ...(assignment.sends ?? []).slice(1)] }); }} className="h-1 w-full" style={{ accentColor: '#0A84FF' }} />
                  <NumberField
                    value={reverbDb}
                    min={-60}
                    max={0}
                    step={0.5}
                    decimals={1}
                    unit="dB"
                    ariaLabel="Reverb"
                    onCommit={(value) => {
                      setReverbDb(value);
                      void setVstSend(layerId, 1, value);
                      onUpdate({ sends: [value, ...(assignment.sends ?? []).slice(1)] });
                    }}
                  />
                </div>
              </section>
            )}

            {/* Expressão */}
            <section
              className="flex items-center gap-5 rounded-lg px-4 py-3"
              style={{ background: '#232325', border: '1px solid #3A3A3C' }}
              aria-label="Expressão"
            >
              <div className="flex items-end gap-4">
                <div className="flex flex-col items-center gap-1">
                  <Wheel
                    label="Pitch"
                    value={pitchBend}
                    springy
                    showLabel={false}
                    onChange={sendPitchBend}
                    onRelease={() => sendPitchBend(0)}
                  />
                  <span className="text-[9px] uppercase tracking-wide" style={{ color: '#8E8E93' }}>Pitch bend</span>
                  <span className="text-[10px] font-semibold text-white">
                    {pitchBend === 0 ? '0' : `${pitchBend > 0 ? '+' : ''}${(pitchBend * 2).toFixed(1)} st`}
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
                  <span className="text-[9px] uppercase tracking-wide" style={{ color: '#8E8E93' }}>Modulação</span>
                  <span className="text-[10px] font-semibold text-white">{Math.round(modulation * 100)}%</span>
                </div>
              </div>
              <div className="min-w-0 flex-1 space-y-2 text-[10px]" style={{ color: '#9A9AA0' }}>
                <p className="text-[11px] font-semibold" style={{ color: '#EDEDEF' }}>Expressão</p>
                <p>Arraste a roda para cima ou para baixo enquanto toca.</p>
                <p><strong style={{ color: '#C6C6CB' }}>Pitch bend</strong> dobra a afinação até 2 semitons e volta ao centro ao soltar.</p>
                <p><strong style={{ color: '#C6C6CB' }}>Modulação</strong> adiciona vibrato e fica onde você deixar.</p>
                <button
                  type="button"
                  className="hw-button px-3 py-1 text-[10px]"
                  onClick={() => { sendPitchBend(0); sendModulation(0); }}
                  disabled={pitchBend === 0 && modulation === 0}
                >
                  Zerar rodas
                </button>
              </div>
            </section>

            {/* Licença */}
            <section className="rounded-lg px-3 py-2 text-[10px]" style={{ background: '#232325', border: '1px solid #3A3A3C', color: '#C6C6CB' }}>
              <div className="font-semibold text-white">Licença e origem</div>
              <div>{license.license} · {license.attribution}</div>
              <div className="mt-1 break-all" style={{ color: '#8E8E93' }}>{file || '—'}</div>
              {info?.missing ? (
                <div className="mt-1" style={{ color: '#FF9F0A' }}>Samples faltando: {info.missing}</div>
              ) : null}
            </section>

            {notice && <div className="rounded px-2 py-1 text-[10px]" style={{ background: '#12301E', color: '#8FE3A8' }}>{notice}</div>}
            {error && <div className="rounded px-2 py-1 text-[10px]" style={{ background: '#3A1417', color: '#FF8A8A' }}>{error}</div>}
          </main>
        </div>
        )}

        {/* Rodapé */}
        {modern ? (
          <footer className="pi-footer flex flex-wrap items-center gap-x-5 gap-y-1 px-4 py-2">
            <span className="flex items-center gap-1.5" style={{ color: loading ? '#22D3EE' : '#30D158' }}>
              <span className="inline-block h-1.5 w-1.5 rounded-full" style={{ background: loading ? '#22D3EE' : '#30D158' }} />
              {loading ? 'Carregando' : 'Carregado'}
            </span>
            <span>RAM ≈ {formatBytes(info?.fileSize ?? 0)}</span>
            <PiVoices active={info?.voices ?? 0} max={info?.maxVoices ?? 64} />
            <PiLevelMeter layerId={layerId} />
            <span>Motor: Preseter Sampler ({info?.format ?? '—'})</span>
            <span className="ml-auto truncate" style={{ color: '#B7BECA' }}>{file.split(/[\\/]/).slice(-2).join(' / ')}</span>
          </footer>
        ) : (
          <footer className="flex flex-wrap items-center gap-3 px-4 py-2 text-[10px]" style={{ borderTop: '1px solid #3A3A3C', color: '#8E8E93' }}>
            <span style={{ color: loading ? '#FFD60A' : '#30D158' }}>{loading ? '● Carregando' : '● Carregado'}</span>
            <span>RAM ≈ {formatBytes(info?.fileSize ?? 0)}</span>
            <span>Vozes {info?.voices ?? 0}/{info?.maxVoices ?? 64}</span>
            <span>Motor: Preseter Sampler ({info?.format ?? '—'})</span>
            <span className="ml-auto truncate">{file.split(/[\\/]/).slice(-2).join(' / ')}</span>
          </footer>
        )}
        <div
          title="Redimensionar"
          className="absolute bottom-0 right-0 h-4 w-4 cursor-nwse-resize"
          style={{ touchAction: 'none' }}
          onPointerDown={(event) => {
            resizeRef.current = { x: event.clientX, y: event.clientY, w: box.w, h: box.h };
            event.currentTarget.setPointerCapture(event.pointerId);
          }}
          onPointerMove={(event) => {
            const start = resizeRef.current;
            if (!start) return;
            setBox((current) => ({
              ...current,
              w: Math.max(720, Math.min(window.innerWidth - current.x, start.w + event.clientX - start.x)),
              h: Math.max(480, Math.min(window.innerHeight - current.y, start.h + event.clientY - start.y)),
            }));
          }}
          onPointerUp={() => { resizeRef.current = null; }}
          onPointerCancel={() => { resizeRef.current = null; }}
        >
          <svg viewBox="0 0 16 16" className="h-full w-full" aria-hidden="true">
            <path d="M15 9L9 15M15 13L13 15M15 5L5 15" stroke="#6E6E73" strokeWidth="1" fill="none" />
          </svg>
        </div>
      </div>
    </div>
    </MidiLearnProvider>
    </InstrumentSkinContext.Provider>
  );
};
