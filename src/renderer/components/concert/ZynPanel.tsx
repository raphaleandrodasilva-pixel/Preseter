import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { EngineParameter } from '@shared/engine-protocol';
import { ChoiceButton, Knob } from './native-controls';

interface ZynPanelProps {
  params: EngineParameter[];
  program: number;
  programNames: string[];
  onChange: (name: string, value: number) => void | Promise<void>;
  onProgram: (index: number) => void | Promise<void>;
  onImport: () => void | Promise<void>;
  importBusy?: boolean;
  importMessage?: string | null;
}

interface Bank {
  label: string;
  entries: Array<{ index: number; name: string }>;
}

const splitBanks = (names: string[]): Bank[] => {
  const banks: Bank[] = [];
  for (let index = 0; index < names.length; index += 1) {
    const full = names[index] ?? '';
    const separator = full.indexOf(' · ');
    const label = separator > 0 ? full.slice(0, separator) : 'Presets';
    const name = separator >= 0 ? full.slice(separator + 3) : full;
    const last = banks[banks.length - 1];
    if (!last || last.label !== label) {
      banks.push({ label, entries: [{ index, name }] });
    } else {
      last.entries.push({ index, name });
    }
  }
  if (banks.length === 0) banks.push({ label: 'Presets', entries: [] });
  return banks;
};

const bankIndexOf = (banks: Bank[], program: number): number => {
  const found = banks.findIndex((bank) =>
    bank.entries.some((entry) => entry.index === program)
  );
  return found >= 0 ? found : 0;
};

/** Busca sem diferenciar maiúsculas nem acentos. */
const normalize = (text: string): string =>
  text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

const displayOf = (param: EngineParameter): string => {
  if (param.text && param.text.trim().length > 0) return param.text.trim();
  return `${Math.round(param.value * 100)}%`;
};

/** Rótulos em português; o nome do parâmetro do APVTS continua o mesmo. */
const PARAM_LABELS: Record<string, string> = {
  'Volume': 'Volume',
  'Pan': 'Pan',
  'Voices': 'Vozes',
  'Key Shift': 'Transposição',
  'Vel Sensitivity': 'Sensibilidade à velocidade',
  'Vel Offset': 'Offset de velocidade',
  'Key Limit': 'Limite de teclas',
  'Min Key': 'Nota mínima',
  'Max Key': 'Nota máxima',
  'Portamento Time': 'Tempo do portamento',
  'Mono': 'Mono',
  'Legato': 'Legato',
  'Portamento': 'Portamento',
  'Bend Range': 'Alcance do bend',
  'Bend Range Down': 'Bend para baixo',
  'Mod Wheel Depth': 'Profundidade do mod wheel',
  'Filter Cutoff Depth': 'Profundidade do cutoff',
  'Filter Q Depth': 'Profundidade da ressonância',
  'Expression Receive': 'Expressão (CC11)',
  'Sustain Receive': 'Sustain (CC64)',
  'Split Bend': 'Bend separado',
  'Portamento Proportional': 'Portamento proporcional',
  'Portamento Prop Rate': 'Velocidade do port. proporcional',
  'Portamento Prop Depth': 'Profundidade do port. proporcional',
  'Portamento Pitch Thresh': 'Limiar de pitch do portamento',
  'Panning Depth': 'Profundidade do pan',
  'Bandwidth Depth': 'Largura de banda',
  'Resonance Center Depth': 'Centro da ressonância',
  'Resonance Bandwidth Depth': 'Largura da ressonância',
  'Volume Receive': 'Volume (CC7)',
  'FM Amp Receive': 'FM Amp',
  'Cutoff': 'Corte do filtro',
  'Resonance': 'Ressonância',
  'Filter Env Amount': 'Envelope do filtro',
  'Detune': 'Desafinação fina',
  'Stereo Width': 'Largura estéreo',
  'Vibrato Rate': 'Vibrato: velocidade',
  'Vibrato Depth': 'Vibrato: profundidade',
  'Filter LFO Rate': 'LFO do filtro: velocidade',
  'Filter LFO Depth': 'LFO do filtro: profundidade',
  'Tremolo Rate': 'Tremolo: velocidade',
  'Tremolo Depth': 'Tremolo: profundidade',
  'Amp Attack': 'Ataque (amplitude)',
  'Amp Decay': 'Decaimento (amplitude)',
  'Amp Sustain': 'Sustain (amplitude)',
  'Amp Release': 'Release (amplitude)',
  'Filter Attack': 'Ataque (filtro)',
  'Filter Decay': 'Decaimento (filtro)',
  'Filter Sustain': 'Sustain (filtro)',
  'Filter Release': 'Release (filtro)',
  'AD Volume': 'Volume do ADsynth',
  'SUB Volume': 'Volume do SUBsynth',
  'PAD Volume': 'Volume do PADsynth',
  'AD Engine': 'ADsynth',
  'SUB Engine': 'SUBsynth',
  'PAD Engine': 'PADsynth',
  'AD Filter Cutoff': 'ADsynth: corte do filtro',
  'AD Filter Q': 'ADsynth: ressonância',
  'AD Filter Type': 'ADsynth: tipo de filtro',
  'AD Filter Category': 'ADsynth: classe do filtro',
  'AD Filter Stages': 'ADsynth: estágios',
  'AD Punch Strength': 'ADsynth: punch (força)',
  'AD Punch Time': 'ADsynth: punch (tempo)',
  'AD Punch Stretch': 'ADsynth: punch (stretch)',
  'AD Punch Velocity': 'ADsynth: punch (velocity)',
  'SUB Filter Enabled': 'SUBsynth: filtro',
  'SUB Filter Cutoff': 'SUBsynth: corte do filtro',
  'SUB Filter Q': 'SUBsynth: ressonância',
  'SUB Filter Type': 'SUBsynth: tipo de filtro',
  'SUB Filter Category': 'SUBsynth: classe do filtro',
  'SUB Filter Stages': 'SUBsynth: estágios',
  'PAD Filter Cutoff': 'PADsynth: corte do filtro',
  'PAD Filter Q': 'PADsynth: ressonância',
  'PAD Filter Type': 'PADsynth: tipo de filtro',
  'PAD Filter Category': 'PADsynth: classe do filtro',
  'PAD Filter Stages': 'PADsynth: estágios',
  'AD Waveform': 'ADsynth: forma de onda',
  'AD Wave Shape': 'ADsynth: forma (shape)',
  'SUB Stages': 'SUBsynth: estágios harmônicos',
  'SUB Bandwidth': 'SUBsynth: largura de banda',
  'SUB Magnitude Type': 'SUBsynth: magnitude',
  'SUB Bandwidth Stretch': 'SUBsynth: escala da banda',
  'PAD Bandwidth': 'PADsynth: largura de banda',
  'PAD Bandwidth Scale': 'PADsynth: escala da banda',
  'PAD Profile': 'PADsynth: perfil',
  'PAD Quality': 'PADsynth: qualidade',
  'AD Amp Attack': 'ADsynth: ataque (amp)',
  'AD Amp Decay': 'ADsynth: decay (amp)',
  'AD Amp Sustain': 'ADsynth: sustain (amp)',
  'AD Amp Release': 'ADsynth: release (amp)',
  'AD Filter Amount': 'ADsynth: envelope do filtro',
  'SUB Amp Attack': 'SUBsynth: ataque (amp)',
  'SUB Amp Decay': 'SUBsynth: decay (amp)',
  'SUB Amp Sustain': 'SUBsynth: sustain (amp)',
  'SUB Amp Release': 'SUBsynth: release (amp)',
  'SUB Filter Amount': 'SUBsynth: envelope do filtro',
  'PAD Amp Attack': 'PADsynth: ataque (amp)',
  'PAD Amp Decay': 'PADsynth: decay (amp)',
  'PAD Amp Sustain': 'PADsynth: sustain (amp)',
  'PAD Amp Release': 'PADsynth: release (amp)',
  'PAD Filter Amount': 'PADsynth: envelope do filtro',
  'AD Unison Size': 'ADsynth: uníssono (vozes)',
  'AD Unison Detune': 'ADsynth: uníssono (detune)',
  'AD Unison Stereo': 'ADsynth: uníssono (estéreo)',
  'Vibrato Wave': 'Vibrato: forma',
  'Filter LFO Wave': 'LFO do filtro: forma',
  'Tremolo Wave': 'Tremolo: forma',
  'FX1 Bypass': 'FX1 desligado',
  'FX2 Bypass': 'FX2 desligado',
  'FX3 Bypass': 'FX3 desligado',
};

const labelFor = (name: string): string => PARAM_LABELS[name] ?? name;

/** Valor com unidade, como o documento da U4 pede. */
const formatParam = (param: EngineParameter): string => {
  const text = displayOf(param);
  const name = param.name;
  if (name === 'AD Volume' || name === 'SUB Volume') return `${text} dB`;
  if (name === 'Detune') return `${text} ct`;
  if (name === 'Bend Range' || name === 'Bend Range Down') return `${text} st`;
  if (name === 'Stereo Width') return `${text}%`;
  if (name.endsWith('FilterCutoff')) {
    const semitones = Number(text) / 100;
    return `${semitones >= 0 ? '+' : ''}${semitones.toFixed(1)} st`;
  }
  if (name.endsWith('FilterQ')) return `×${text}`;
  if (name === 'AD Wave Shape' || name === 'SUB Bandwidth'
      || name === 'SUB Bandwidth Stretch' || name === 'PAD Bandwidth'
      || name === 'AD Unison Size' || name === 'AD Unison Detune' || name === 'AD Unison Stereo') {
    return Number(text) < 0 ? 'Preset' : text;
  }
  if (/Rate$/.test(name) || /(Attack|Decay|Release)$/.test(name)) return `×${text}`;
  return text;
};

const ZynKnob: React.FC<{
  param: EngineParameter;
  onChange: (name: string, value: number) => void | Promise<void>;
  format?: (param: EngineParameter) => string;
  label?: string;
}> = ({ param, onChange, format, label }) => (
  <Knob
    label={label ?? labelFor(param.name)}
    learnKey={param.name}
    value={param.value}
    display={format ? format(param) : formatParam(param)}
    onChange={(value) => void onChange(param.name, value)}
    onReset={() => void onChange(param.name, param.defaultValue)}
    step={param.stepCount > 0 ? 1 / param.stepCount : 0.01}
  />
);

const EngineSelect: React.FC<{
  name: string;
  label: string;
  param: (name: string) => EngineParameter | undefined;
  onChange: (name: string, value: number) => void | Promise<void>;
}> = ({ name, label, param, onChange }) => {
  const item = param(name);
  if (!item) return null;
  const parsed = Number(item.text);
  const current = Number.isFinite(parsed) ? parsed : Math.round(item.value * 2) - 1;
  return (
    <label className="text-[10px]" style={{ color: '#9A9AA0' }}>
      {label}
      <select
        aria-label={label}
        className="hw-inset mt-1 w-full px-2 py-1 text-[11px] text-white"
        value={String(current)}
        onChange={(event) => void onChange(name, (Number(event.target.value) + 1) / 2)}
      >
        <option value="-1">Preset</option>
        <option value="0">Desligado</option>
        <option value="1">Ligado</option>
      </select>
    </label>
  );
};

const AD_WAVES: Array<[number, string]> = [
  [-1, 'Preset'], [0, 'Sine'], [1, 'Triangle'], [2, 'Pulse'], [3, 'Saw'], [4, 'Power'],
  [5, 'Gauss'], [6, 'Diode'], [7, 'Abs sine'], [8, 'Pulse sine'], [9, 'Stretch sine'],
  [10, 'Chirp'], [11, 'Abs stretch sine'], [12, 'Chebyshev'], [13, 'Square'], [14, 'Spike'],
  [15, 'Circle'], [16, 'Power sine'],
];

const SUB_MAG_TYPES: Array<[number, string]> = [
  [-1, 'Preset'], [0, 'Linear'], [1, '-40 dB'], [2, '-60 dB'], [3, '-80 dB'], [4, '-100 dB'],
];

const PAD_BW_SCALES: Array<[number, string]> = [
  [-1, 'Preset'], [0, 'Normal'], [1, 'Equal Hz'], [2, 'Quarter'], [3, 'Half'],
  [4, '75%'], [5, '150%'], [6, 'Double'], [7, 'Inv. half'],
];

const PAD_PROFILES: Array<[number, string]> = [
  [-1, 'Preset'], [0, 'Harmonic'], [1, 'Shift U'], [2, 'Shift L'], [3, 'Power U'],
  [4, 'Power L'], [5, 'Sine'], [6, 'Power'], [7, 'Shift'],
];

const PAD_QUALITIES: Array<[number, string]> = [
  [-1, 'Preset'], [0, '16k (tiny)'], [1, '32k'], [2, '64k (small)'], [3, '128k'],
  [4, '256k (normal)'], [5, '512k'], [6, '1M (big)'],
];

const LFO_WAVES: Array<[number, string]> = [
  [-1, 'Preset'], [0, 'Sine'], [1, 'Triangle'], [2, 'Square'], [3, 'Saw up'],
  [4, 'Saw down'], [5, 'Exp 1'], [6, 'Exp 2'], [7, 'Random'],
];

const FILTER_CATEGORIES: Array<[number, string]> = [
  [-1, 'Preset'], [0, 'Analog'], [1, 'Formant'], [2, 'St. Var.'], [3, 'Moog'], [4, 'Comb'],
];

const FILTER_TYPES: Array<[number, string]> = [
  [-1, 'Preset'], [0, 'LP1'], [1, 'HP1'], [2, 'LP2'], [3, 'HP2'],
  [4, 'BP'], [5, 'Notch'], [6, 'Peak'], [7, 'L. shelf'], [8, 'H. shelf'],
];

const FILTER_STAGES: Array<[number, string]> = [
  [-1, 'Preset'], [0, '1'], [1, '2'], [2, '3'], [3, '4'], [4, '5'], [5, '6'],
];

/** Select de parâmetro inteiro (com a opção "Preset"). */
const ChoiceSelect: React.FC<{
  name: string;
  label: string;
  min: number;
  max: number;
  options: Array<[number, string]>;
  param: (name: string) => EngineParameter | undefined;
  onChange: (name: string, value: number) => void | Promise<void>;
}> = ({ name, label, min, max, options, param, onChange }) => {
  const item = param(name);
  if (!item) return null;
  const parsed = Number(item.text);
  const current = Number.isFinite(parsed)
    ? parsed
    : Math.round(item.value * (max - min)) + min;
  return (
    <label className="block min-w-0 text-[10px]" style={{ color: '#9A9AA0' }}>
      {label}
      <select
        aria-label={label}
        className="hw-inset mt-1 w-full px-2 py-1 text-[11px] text-white"
        value={String(current)}
        onChange={(event) => void onChange(name, (Number(event.target.value) - min) / (max - min))}
      >
        {options.map(([value, text]) => (
          <option key={value} value={value}>{text}</option>
        ))}
      </select>
    </label>
  );
};

/** Filtro de um motor (F1): classe, tipo, estágios, corte e ressonância. */
const EngineFilter: React.FC<{
  prefix: 'ad' | 'sub' | 'pad';
  param: (name: string) => EngineParameter | undefined;
  onChange: (name: string, value: number) => void | Promise<void>;
}> = ({ prefix, param, onChange }) => {
  const prefixName = prefix === 'ad' ? 'AD' : prefix === 'sub' ? 'SUB' : 'PAD';
  const nameFor = (suffix: string) => `${prefixName} Filter ${suffix}`;
  const cutoff = param(nameFor('Cutoff'));
  const q = param(nameFor('Q'));
  return (
    <div className="mt-2 grid gap-2 sm:grid-cols-3">
      <ChoiceSelect name={nameFor('Category')} label="Classe" min={-1} max={4}
        options={FILTER_CATEGORIES} param={param} onChange={onChange} />
      <ChoiceSelect name={nameFor('Type')} label="Tipo" min={-1} max={8}
        options={FILTER_TYPES} param={param} onChange={onChange} />
      <ChoiceSelect name={nameFor('Stages')} label="Estágios" min={-1} max={5}
        options={FILTER_STAGES} param={param} onChange={onChange} />
      <div className="flex flex-wrap items-start gap-x-3 gap-y-3 sm:col-span-3">
        {cutoff ? <ZynKnob param={cutoff} onChange={onChange} /> : null}
        {q ? <ZynKnob param={q} onChange={onChange} /> : null}
      </div>
    </div>
  );
};

/** Painel do Preseter Zyn: presets, parte e efeitos. */
const FX_TYPES: Array<[string, string]> = [
  ['-1', 'Preset'],
  ['0', 'Desligado'],
  ['1', 'Reverb'],
  ['2', 'Echo'],
  ['3', 'Chorus'],
  ['4', 'Phaser'],
  ['5', 'Alienwah'],
  ['6', 'Distortion'],
  ['7', 'EQ'],
  ['8', 'DynFilter'],
  ['9', 'Sympathetic'],
  ['10', 'Reverse'],
];

/**
 * Nomes dos 3 primeiros parâmetros de cada tipo, conferidos em
 * `engine/third_party/zyn/src/Effects/*.cpp` (getpar): 0 = volume, 1 = pan,
 * 2 = o terceiro parâmetro do efeito. No EQ só o volume é exposto.
 */
const FX_PARAM_NAMES: Record<string, string[]> = {
  '1': ['Volume', 'Pan', 'Tempo'],
  '2': ['Volume', 'Pan', 'Atraso'],
  '3': ['Volume', 'Pan', 'LFO: velocidade'],
  '4': ['Volume', 'Pan', 'LFO: velocidade'],
  '5': ['Volume', 'Pan', 'LFO: velocidade'],
  '6': ['Volume', 'Pan', 'Mistura L/R'],
  '7': ['Volume'],
  '8': ['Volume', 'Pan', 'LFO: velocidade'],
  '9': ['Volume', 'Pan', 'Q'],
  '10': ['Volume', 'Pan', 'Atraso'],
};

/** Valores seguros (0–127) ao escolher um tipo: volume audível, sem estourar. */
const FX_SAFE: Record<string, number[]> = {
  '1': [100, 64, 64],
  '2': [100, 64, 60],
  '3': [90, 64, 50],
  '4': [90, 64, 50],
  '5': [90, 64, 50],
  '6': [85, 64, 64],
  '7': [100, 64, 64],
  '8': [90, 64, 50],
  '9': [90, 64, 64],
  '10': [100, 64, 60],
};

const FxRow: React.FC<{
  index: number;
  param: (name: string) => EngineParameter | undefined;
  onChange: (name: string, value: number) => void | Promise<void>;
}> = ({ index, param, onChange }) => {
  const type = param(`FX${index} Type`);
  if (!type) return null;
  const parsed = Number(type.text);
  const current = Number.isFinite(parsed) ? parsed : Math.round(type.value * 11) - 1;
  const paramNames = FX_PARAM_NAMES[String(current)] ?? [];
  const hasEffect = current >= 1;

  const chooseType = async (value: number) => {
    await onChange(`FX${index} Type`, (value + 1) / 11);
    const safe = FX_SAFE[String(value)];
    if (!safe) return;
    for (let p = 0; p < 3; p += 1) {
      if (safe[p] === undefined) continue;
      await onChange(`FX${index} P${p + 1}`, safe[p] / 127);
    }
  };

  return (
    <div className="space-y-2 rounded p-2" style={{ background: 'rgba(255,255,255,0.03)' }}>
      <label className="block text-[10px]" style={{ color: '#9A9AA0' }}>
        FX{index}
        <select
          aria-label={`FX${index}: tipo`}
          className="hw-inset mt-1 w-full px-2 py-1 text-[11px] text-white"
          value={String(current)}
          onChange={(event) => void chooseType(Number(event.target.value))}
        >
          {FX_TYPES.map(([value, label]) => (
            <option key={value} value={value}>{label}</option>
          ))}
        </select>
      </label>
      {hasEffect ? (
        <div className="flex flex-wrap gap-x-3 gap-y-3">
          {[1, 2, 3].map((p) => {
            const item = param(`FX${index} P${p}`);
            const name = paramNames[p - 1];
            if (!item || !name) return null;
            return (
              <ZynKnob
                key={p}
                param={item}
                onChange={onChange}
                label={name}
              />
            );
          })}
        </div>
      ) : (
        <p className="text-[9px]" style={{ color: '#8E8E93' }}>
          {current === -1
            ? 'Usando o efeito do preset — escolha um tipo para editar.'
            : 'Efeito desligado.'}
        </p>
      )}
      {current === 7 && (
        <p className="text-[9px]" style={{ color: '#8E8E93' }}>
          O EQ deste Zyn expõe só o volume do efeito.
        </p>
      )}
    </div>
  );
};

export const ZynPanel: React.FC<ZynPanelProps> = ({
  params,
  program,
  programNames,
  onChange,
  onProgram,
  onImport,
  importBusy = false,
  importMessage = null,
}) => {
  const banks = useMemo(() => splitBanks(programNames), [programNames]);
  const param = (name: string) => params.find((item) => item.name === name);

  // O banco é estado da tela: escolher um banco só filtra a lista; o preset
  // atual continua soando até o usuário escolher um programa. Assim uma
  // atualização do plugin (ou uma troca lenta) não volta a lista para o banco
  // antigo.
  const [selectedBank, setSelectedBank] = useState(() => bankIndexOf(banks, program));
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const [pendingProgram, setPendingProgram] = useState<number | null>(null);
  const loadingRef = useRef(false);
  const queuedRef = useRef<number | null>(null);
  /** Só a primeira chegada dos nomes alinha o banco ao programa atual. */
  const bankInitialized = useRef(programNames.length > 0);

  useEffect(() => {
    if (!bankInitialized.current && programNames.length > 0) {
      bankInitialized.current = true;
      setSelectedBank(bankIndexOf(banks, program));
    }
  }, [banks, programNames.length, program]);

  useEffect(() => {
    if (selectedBank >= banks.length)
      setSelectedBank(Math.max(0, banks.length - 1));
  }, [banks.length, selectedBank]);

  const bankIndex = Math.min(selectedBank, Math.max(0, banks.length - 1));
  const bank = banks[bankIndex] ?? banks[0];
  const currentEntry = bank.entries.find((entry) => entry.index === program);

  const visibleEntries = useMemo(() => {
    const query = normalize(search.trim());
    if (!query) return bank.entries;
    return bank.entries.filter((entry) => normalize(entry.name).includes(query));
  }, [bank, search]);

  const chooseBank = (index: number) => {
    bankInitialized.current = true;
    setSelectedBank(index);
    setSearch('');
  };

  /**
   * Fila de 1: se o usuário escolher outro programa enquanto o atual carrega,
   * guarda só o último. A troca em andamento termina antes de a próxima sair.
   */
  const runProgramChange = async (first: number) => {
    if (loadingRef.current) {
      queuedRef.current = first;
      return;
    }

    loadingRef.current = true;
    setLoading(true);

    let next: number | null = first;
    try {
      while (next !== null) {
        queuedRef.current = null;
        setPendingProgram(next);
        await onProgram(next);
        next = queuedRef.current;
      }
    } finally {
      loadingRef.current = false;
      setLoading(false);
      setPendingProgram(null);
    }
  };

  const changeProgram = (index: number) => {
    if (index < 0) return;
    void runProgramChange(index).catch(() => undefined);
  };

  const selectedProgram = loading && pendingProgram !== null
    ? pendingProgram
    : currentEntry?.index ?? -1;

  // U5: motor ausente no preset (o motor devolve `available: false`) ou
  // desligado no painel esmaece os controles que não teriam efeito.
  const engineOn = (prefix: 'AD' | 'SUB' | 'PAD') => {
    const present = params.find((item) => item.name.startsWith(`${prefix} `));
    const toggle = params.find((item) => item.name === `${prefix} Engine`);
    const fromPreset = toggle ? Number(toggle.text) : -1;
    return present?.available !== false && fromPreset !== 0;
  };
  const dimStyle = (on: boolean): React.CSSProperties | undefined =>
    on ? undefined : { opacity: 0.4 };

  return (
    <div className="space-y-3">
      <section className="hw-inset p-3">
        <div className="flex flex-wrap items-end gap-3">
          <label className="min-w-0 flex-1 text-[10px]" style={{ color: '#9A9AA0' }}>
            Banco
            <select
              aria-label="Banco do Zyn"
              className="hw-inset mt-1 w-full px-2 py-1.5 text-[11px] text-white"
              value={bankIndex}
              onChange={(event) => chooseBank(Number(event.target.value))}
            >
              {banks.map((item, index) => (
                <option key={`${item.label}-${index}`} value={index}>
                  {item.label} ({item.entries.length})
                </option>
              ))}
            </select>
          </label>
          <label className="min-w-0 flex-[2] text-[10px]" style={{ color: '#9A9AA0' }}>
            Programa
            <select
              aria-label="Programa do Zyn"
              aria-busy={loading}
              className="hw-inset mt-1 w-full px-2 py-1.5 text-[11px] text-white"
              value={selectedProgram}
              onChange={(event) => changeProgram(Number(event.target.value))}
            >
              {!currentEntry && !(loading && pendingProgram !== null) && (
                <option value={-1}>Escolha um programa…</option>
              )}
              {visibleEntries.map((entry) => (
                <option key={`${entry.index}-${entry.name}`} value={entry.index}>
                  {entry.name}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            className="rounded-lg px-3 py-1.5 text-[10px] font-semibold disabled:opacity-40"
            style={{ background: 'rgba(255,255,255,0.06)', color: '#EDEDEF', border: '1px solid #3A3A3C' }}
            disabled={importBusy}
            onClick={() => void onImport()}
          >
            {importBusy ? 'Importando…' : 'Importar preset .xiz…'}
          </button>
        </div>

        <div className="mt-2 flex flex-wrap items-center gap-2">
          <input
            type="search"
            aria-label="Buscar programa do Zyn"
            placeholder="Buscar programa…"
            className="hw-inset min-w-0 flex-1 px-2 py-1 text-[10px] text-white"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
          <span className="text-[10px]" style={{ color: '#8E8E93' }}>
            {search.trim()
              ? `${visibleEntries.length} de ${bank.entries.length} programas`
              : `${bank.entries.length} programas`}
          </span>
          {loading && (
            <span className="text-[10px] font-semibold" style={{ color: '#FFB74D' }} aria-live="polite">
              Carregando…
            </span>
          )}
        </div>

        {importMessage && (
          <p className="mt-2 text-[10px]" style={{ color: importMessage.startsWith('Erro') ? '#FF8A80' : '#7BE38F' }}>
            {importMessage}
          </p>
        )}
      </section>

      <details className="hw-inset p-3" open>
        <summary className="hw-label cursor-pointer select-none">Parte</summary>
        <div className="mt-3 flex flex-wrap items-start gap-x-4 gap-y-4">
          {['Volume', 'Pan', 'Voices', 'Key Shift', 'Vel Sensitivity', 'Vel Offset',
            'Key Limit', 'Min Key', 'Max Key', 'Portamento Time'].map((name) => {
            const item = param(name);
            return item ? <ZynKnob key={name} param={item} onChange={onChange} /> : null;
          })}
        </div>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {[
            ['Mono', 'Mono'],
            ['Legato', 'Legato'],
            ['Portamento', 'Portamento'],
          ].map(([name, label]) => {
            const item = param(name);
            if (!item) return null;
            const active = item.value >= 0.5;
            return (
              <ChoiceButton
                key={name}
                active={active}
                onClick={() => void onChange(name, active ? 0 : 1)}
              >
                {label}
              </ChoiceButton>
            );
          })}
        </div>
        <p className="mt-2 text-[9px]" style={{ color: '#8E8E93' }}>
          Legato atua no modo Mono.
        </p>
      </details>

      <details className="hw-inset p-3" open>
        <summary className="hw-label cursor-pointer select-none">Controladores</summary>
        <div className="mt-3 flex flex-wrap items-start gap-x-4 gap-y-4">
          {['Bend Range', 'Mod Wheel Depth', 'Filter Cutoff Depth', 'Filter Q Depth'].map((name) => {
            const item = param(name);
            if (!item) return null;
            return (
              <ZynKnob
                key={name}
                param={item}
                onChange={onChange}
                format={name === 'Bend Range'
                  ? (parameter) => `${parameter.text?.trim() || '0'} st`
                  : undefined}
              />
            );
          })}
        </div>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {[
            ['Expression Receive', 'Expressão (CC11)'],
            ['Sustain Receive', 'Sustain (CC64)'],
          ].map(([name, label]) => {
            const item = param(name);
            if (!item) return null;
            const active = item.value >= 0.5;
            return (
              <ChoiceButton
                key={name}
                active={active}
                onClick={() => void onChange(name, active ? 0 : 1)}
              >
                {label}
              </ChoiceButton>
            );
          })}
        </div>

        <details className="mt-3 rounded p-2" style={{ background: 'rgba(255,255,255,0.03)' }}>
          <summary className="cursor-pointer text-[10px] font-semibold" style={{ color: '#C6C6CB' }}>
            Avançados
          </summary>
          <div className="mt-3 flex flex-wrap items-start gap-x-4 gap-y-4">
            {['Bend Range Down', 'Portamento Prop Rate', 'Portamento Prop Depth',
              'Portamento Pitch Thresh', 'Panning Depth', 'Bandwidth Depth',
              'Resonance Center Depth', 'Resonance Bandwidth Depth'].map((name) => {
              const item = param(name);
              return item ? <ZynKnob key={name} param={item} onChange={onChange} /> : null;
            })}
          </div>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {[
              ['Split Bend', 'Bend separado'],
              ['Portamento Proportional', 'Port. proporcional'],
              ['Volume Receive', 'Volume (CC7)'],
              ['FM Amp Receive', 'FM Amp'],
            ].map(([name, label]) => {
              const item = param(name);
              if (!item) return null;
              const active = item.value >= 0.5;
              return (
                <ChoiceButton
                  key={name}
                  active={active}
                  onClick={() => void onChange(name, active ? 0 : 1)}
                >
                  {label}
                </ChoiceButton>
              );
            })}
          </div>
        </details>
      </details>

      <details className="hw-inset p-3" open>
        <summary className="hw-label cursor-pointer select-none">Som</summary>
        <div className="mt-3 flex flex-wrap items-start gap-x-4 gap-y-4">
          {['Cutoff', 'Resonance', 'Filter Env Amount', 'Detune', 'Stereo Width'].map((name) => {
            const item = param(name);
            if (!item) return null;
            return (
              <ZynKnob
                key={name}
                param={item}
                onChange={onChange}
                format={name === 'Detune'
                  ? (parameter) => `${parameter.text?.trim() || '0'} ct`
                  : name === 'Stereo Width'
                    ? (parameter) => `${parameter.text?.trim() || '100'}%`
                    : undefined}
              />
            );
          })}
        </div>
        <p className="mt-2 text-[9px]" style={{ color: '#8E8E93' }}>
          Cutoff/Resonance são offset ao vivo; os demais partem do preset e valem para notas
          novas: quantidade do envelope de filtro (0 = neutro), detune fino até ±35 cents (o
          campo do tipo padrão do Zyn) e largura estéreo (0% = mono, 100% = preset, 200% = dobro).
        </p>
      </details>

      <details
        className="hw-inset p-3"
        style={dimStyle(engineOn('AD') || engineOn('PAD'))}
        data-dimmed={engineOn('AD') || engineOn('PAD') ? undefined : 'true'}
      >
        <summary className="hw-label cursor-pointer select-none">LFO</summary>
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          {[
            ['Vibrato', ['Vibrato Rate', 'Vibrato Depth'], 'Pitch (AD e PAD)', 'Vibrato Wave'],
            ['Filtro', ['Filter LFO Rate', 'Filter LFO Depth'], 'Cutoff do filtro', 'Filter LFO Wave'],
            ['Tremolo', ['Tremolo Rate', 'Tremolo Depth'], 'Volume (AD e PAD)', 'Tremolo Wave'],
          ].map(([label, names, detail, wave]) => (
            <div key={label as string} className="rounded p-2" style={{ background: 'rgba(255,255,255,0.03)' }}>
              <p className="text-[10px] font-semibold" style={{ color: '#C6C6CB' }}>
                {label as string}
              </p>
              <p className="mb-2 text-[9px]" style={{ color: '#8E8E93' }}>{detail as string}</p>
              <div className="flex flex-wrap items-start gap-x-3 gap-y-3">
                {(names as string[]).map((name) => {
                  const item = param(name);
                  if (!item) return null;
                  return (
                    <ZynKnob
                      key={name}
                      param={item}
                      onChange={onChange}
                      format={name.endsWith('Rate')
                        ? (parameter) => `×${(parameter.text?.trim() || '1.00')}`
                        : undefined}
                    />
                  );
                })}
              </div>
              <div className="mt-2">
                <ChoiceSelect name={wave as string} label="Forma" min={-1} max={7}
                  options={LFO_WAVES} param={param} onChange={onChange} />
              </div>
            </div>
          ))}
        </div>
        <p className="mt-2 text-[9px]" style={{ color: '#8E8E93' }}>
          Velocidade é um multiplicador da velocidade do preset (×1,00 = neutro); profundidade é
          um offset (0 = neutro). O SUBsynth não tem LFO no Zyn. Vale para notas novas.
        </p>
      </details>

      <details className="hw-inset p-3">
        <summary className="hw-label cursor-pointer select-none">Envelopes</summary>
        <div className="mt-3 flex flex-wrap items-start gap-x-4 gap-y-4">
          {['Amp Attack', 'Amp Decay', 'Amp Sustain', 'Amp Release',
            'Filter Attack', 'Filter Decay', 'Filter Sustain', 'Filter Release'].map((name) => {
            const item = param(name);
            return item ? <ZynKnob key={name} param={item} onChange={onChange} /> : null;
          })}
        </div>
        <p className="mt-2 text-[9px]" style={{ color: '#8E8E93' }}>
          Escalas/offset sobre o preset; valem para notas novas nos envelopes globais. Vozes
          individuais ficam a confirmar.
        </p>
        {([
          ['ADsynth', ['AD Amp Attack', 'AD Amp Decay', 'AD Amp Sustain', 'AD Amp Release', 'AD Filter Amount']],
          ['SUBsynth', ['SUB Amp Attack', 'SUB Amp Decay', 'SUB Amp Sustain', 'SUB Amp Release', 'SUB Filter Amount']],
          ['PADsynth', ['PAD Amp Attack', 'PAD Amp Decay', 'PAD Amp Sustain', 'PAD Amp Release', 'PAD Filter Amount']],
        ] as Array<[string, string[]]>).map(([label, names]) => {
          const prefix = (label.startsWith('AD') ? 'AD' : label.startsWith('SUB') ? 'SUB' : 'PAD') as 'AD' | 'SUB' | 'PAD';
          const on = engineOn(prefix);
          return (
          <details
            key={label}
            className="mt-2 rounded p-2"
            style={{ background: 'rgba(255,255,255,0.03)', ...dimStyle(on) }}
            data-dimmed={on ? undefined : 'true'}
          >
            <summary className="cursor-pointer text-[10px] font-semibold" style={{ color: '#C6C6CB' }}>
              {label} — envelope
            </summary>
            <div className="mt-2 flex flex-wrap items-start gap-x-3 gap-y-3">
              {names.map((name) => {
                const item = param(name);
                return item ? <ZynKnob key={name} param={item} onChange={onChange} /> : null;
              })}
            </div>
          </details>
          );
        })}
      </details>

      <details className="hw-inset p-3">
        <summary className="hw-label cursor-pointer select-none">Motores</summary>
        <div className="mt-3 grid gap-2 sm:grid-cols-3">
          <EngineSelect name="AD Engine" label="ADsynth" param={param} onChange={onChange} />
          <EngineSelect name="SUB Engine" label="SUBsynth" param={param} onChange={onChange} />
          <EngineSelect name="PAD Engine" label="PADsynth" param={param} onChange={onChange} />
        </div>
        <div className="mt-3 flex flex-wrap items-start gap-x-4 gap-y-4">
          {(['AD Volume', 'SUB Volume', 'PAD Volume'] as const).map((name) => {
            const item = param(name);
            const prefix = name.split(' ')[0] as 'AD' | 'SUB' | 'PAD';
            return item ? (
              <div key={name} style={dimStyle(engineOn(prefix))}>
                <ZynKnob param={item} onChange={onChange} />
              </div>
            ) : null;
          })}
        </div>

        <details
          className="mt-3 rounded p-2"
          style={{ background: 'rgba(255,255,255,0.03)', ...dimStyle(engineOn('AD')) }}
          data-dimmed={engineOn('AD') ? undefined : 'true'}
        >
          <summary className="cursor-pointer text-[10px] font-semibold" style={{ color: '#C6C6CB' }}>
            ADsynth — forma de onda, filtro e punch
          </summary>
          <div className="mt-2 grid gap-2 sm:grid-cols-3">
            <ChoiceSelect name="AD Waveform" label="Forma de onda" min={-1} max={16}
              options={AD_WAVES} param={param} onChange={onChange} />
            <div className="flex items-start">
              {(() => {
                const shape = param('AD Wave Shape');
                return shape ? <ZynKnob param={shape} onChange={onChange} /> : null;
              })()}
            </div>
          </div>
          <div className="mt-3">
            <p className="text-[9px]" style={{ color: '#8E8E93' }}>
              Uníssono (todas as vozes; ×1 voz = neutro)
            </p>
            <div className="mt-1 flex flex-wrap items-start gap-x-3 gap-y-3">
              {['AD Unison Size', 'AD Unison Detune', 'AD Unison Stereo'].map((name) => {
                const item = param(name);
                return item ? <ZynKnob key={name} param={item} onChange={onChange} /> : null;
              })}
            </div>
          </div>
          <EngineFilter prefix="ad" param={param} onChange={onChange} />
          <div className="mt-3 flex flex-wrap items-start gap-x-3 gap-y-3">
            {['AD Punch Strength', 'AD Punch Time', 'AD Punch Stretch', 'AD Punch Velocity'].map((name) => {
              const item = param(name);
              return item ? <ZynKnob key={name} param={item} onChange={onChange} /> : null;
            })}
          </div>
        </details>

        <details
          className="mt-2 rounded p-2"
          style={{ background: 'rgba(255,255,255,0.03)', ...dimStyle(engineOn('SUB')) }}
          data-dimmed={engineOn('SUB') ? undefined : 'true'}
        >
          <summary className="cursor-pointer text-[10px] font-semibold" style={{ color: '#C6C6CB' }}>
            SUBsynth — filtro
          </summary>
          <div className="mt-2 grid gap-2 sm:grid-cols-3">
            <ChoiceSelect name="subFilterEnabled" label="Filtro do SUBsynth" min={-1} max={1}
              options={[[-1, 'Preset'], [0, 'Desligado'], [1, 'Ligado']]}
              param={param} onChange={onChange} />
            <ChoiceSelect name="SUB Stages" label="Harmônicos/estágios" min={-1} max={5}
              options={[[-1, 'Preset'], [1, '1'], [2, '2'], [3, '3'], [4, '4'], [5, '5']]}
              param={param} onChange={onChange} />
            <ChoiceSelect name="SUB Magnitude Type" label="Magnitude" min={-1} max={4}
              options={SUB_MAG_TYPES} param={param} onChange={onChange} />
          </div>
          <div className="mt-3 flex flex-wrap items-start gap-x-3 gap-y-3">
            {['SUB Bandwidth', 'SUB Bandwidth Stretch'].map((name) => {
              const item = param(name);
              return item ? <ZynKnob key={name} param={item} onChange={onChange} /> : null;
            })}
          </div>
          <EngineFilter prefix="sub" param={param} onChange={onChange} />
        </details>

        <details
          className="mt-2 rounded p-2"
          style={{ background: 'rgba(255,255,255,0.03)', ...dimStyle(engineOn('PAD')) }}
          data-dimmed={engineOn('PAD') ? undefined : 'true'}
        >
          <summary className="cursor-pointer text-[10px] font-semibold" style={{ color: '#C6C6CB' }}>
            PADsynth — timbre e filtro
          </summary>
          <div className="mt-2 grid gap-2 sm:grid-cols-3">
            <ChoiceSelect name="PAD Bandwidth Scale" label="Escala da banda" min={-1} max={7}
              options={PAD_BW_SCALES} param={param} onChange={onChange} />
            <ChoiceSelect name="PAD Profile" label="Perfil" min={-1} max={7}
              options={PAD_PROFILES} param={param} onChange={onChange} />
            <ChoiceSelect name="PAD Quality" label="Qualidade" min={-1} max={6}
              options={PAD_QUALITIES} param={param} onChange={onChange} />
          </div>
          <div className="mt-3 flex flex-wrap items-start gap-x-3 gap-y-3">
            {(() => {
              const bandwidth = param('PAD Bandwidth');
              return bandwidth ? <ZynKnob param={bandwidth} onChange={onChange} /> : null;
            })()}
          </div>
          <EngineFilter prefix="pad" param={param} onChange={onChange} />
        </details>
        <p className="mt-2 text-[9px]" style={{ color: '#8E8E93' }}>
          “Preset” mantém o que veio no .xiz. Os volumes são offset sobre o preset. O timbre do
          PADsynth regera as tabelas: vale quando você soltar as teclas (e a qualidade 1M usa
          bastante RAM). Ligar o PAD também recarrega o preset.
        </p>
      </details>

      <details className="hw-inset p-3">
        <summary className="hw-label cursor-pointer select-none">Modo e efeitos</summary>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {['FX1 Bypass', 'FX2 Bypass', 'FX3 Bypass'].map((name) => {
            const item = param(name);
            if (!item) return null;
            const active = item.value >= 0.5;
            return (
              <ChoiceButton
                key={name}
                active={active}
                onClick={() => void onChange(name, active ? 0 : 1)}
              >
                {labelFor(name)}
              </ChoiceButton>
            );
          })}
        </div>
      </details>

      <details className="hw-inset p-3">
        <summary className="hw-label cursor-pointer select-none">FX internos</summary>
        <div className="mt-3 space-y-2">
          {[1, 2, 3].map((index) => (
            <FxRow key={index} index={index} param={param} onChange={onChange} />
          ))}
        </div>
        <p className="mt-2 text-[9px]" style={{ color: '#8E8E93' }}>
          Os nomes dos três primeiros parâmetros mudam com o tipo de efeito (conferidos em
          Effects/*.cpp do Zyn). Escolher um tipo parte de valores seguros; “Preset” devolve o
          efeito original e só o volume é exposto no EQ. O bypass fica em “Modo e efeitos”.
        </p>
      </details>

      <p className="px-1 text-[9px] leading-relaxed" style={{ color: '#6E6E73' }}>
        Motor: ZynAddSubFX 3.0.7 · Nasca Octavian Paul (GPL-2.0-or-later). Efeitos de inserção
        do próprio instrumento; os efeitos do Preseter continuam disponíveis no strip.
      </p>
    </div>
  );
};
