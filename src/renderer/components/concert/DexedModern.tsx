import React, { useMemo, useState } from 'react';
import type { EngineParameter } from '@shared/engine-protocol';
import { Knob } from './native-controls';
import { PiHSlider, PiPanel, PiShell, PiTabBar, type PiPage } from './instrument-ui';

/**
 * Dexed no visual novo (docs/fotos/dx10.jpg): ALGORITHM com o diagrama real
 * do algoritmo, OPERATORS (nível, coarse, fine, detune e razão dos 6
 * operadores), ENVELOPE do operador escolhido e LFO; abas Voice, Envelope,
 * LFO, Scaling e Global com o resto dos parâmetros do motor.
 */

/**
 * Tabela de algoritmos do Dexed (msfa/fm_core.cc). Índice 0 = OP6 ... 5 = OP1.
 * Bits: 1/2 = barramento de saída, 4 = soma, 0x10/0x20 = barramento de
 * entrada, 0x40 = recebe feedback, 0x80 = envia feedback.
 */
const DX_ALGORITHMS: number[][] = [
  [0xc1, 0x11, 0x11, 0x14, 0x01, 0x14], [0x01, 0x11, 0x11, 0x14, 0xc1, 0x14],
  [0xc1, 0x11, 0x14, 0x01, 0x11, 0x14], [0xc1, 0x11, 0x94, 0x01, 0x11, 0x14],
  [0xc1, 0x14, 0x01, 0x14, 0x01, 0x14], [0xc1, 0x94, 0x01, 0x14, 0x01, 0x14],
  [0xc1, 0x11, 0x05, 0x14, 0x01, 0x14], [0x01, 0x11, 0xc5, 0x14, 0x01, 0x14],
  [0x01, 0x11, 0x05, 0x14, 0xc1, 0x14], [0x01, 0x05, 0x14, 0xc1, 0x11, 0x14],
  [0xc1, 0x05, 0x14, 0x01, 0x11, 0x14], [0x01, 0x05, 0x05, 0x14, 0xc1, 0x14],
  [0xc1, 0x05, 0x05, 0x14, 0x01, 0x14], [0xc1, 0x05, 0x11, 0x14, 0x01, 0x14],
  [0x01, 0x05, 0x11, 0x14, 0xc1, 0x14], [0xc1, 0x11, 0x02, 0x25, 0x05, 0x14],
  [0x01, 0x11, 0x02, 0x25, 0xc5, 0x14], [0x01, 0x11, 0x11, 0xc5, 0x05, 0x14],
  [0xc1, 0x14, 0x14, 0x01, 0x11, 0x14], [0x01, 0x05, 0x14, 0xc1, 0x14, 0x14],
  [0x01, 0x14, 0x14, 0xc1, 0x14, 0x14], [0xc1, 0x14, 0x14, 0x14, 0x01, 0x14],
  [0xc1, 0x14, 0x14, 0x01, 0x14, 0x04], [0xc1, 0x14, 0x14, 0x14, 0x04, 0x04],
  [0xc1, 0x14, 0x14, 0x04, 0x04, 0x04], [0xc1, 0x05, 0x14, 0x01, 0x14, 0x04],
  [0x01, 0x05, 0x14, 0xc1, 0x14, 0x04], [0x04, 0xc1, 0x11, 0x14, 0x01, 0x14],
  [0xc1, 0x14, 0x01, 0x14, 0x04, 0x04], [0x04, 0xc1, 0x11, 0x14, 0x04, 0x04],
  [0xc1, 0x14, 0x04, 0x04, 0x04, 0x04], [0xc4, 0x04, 0x04, 0x04, 0x04, 0x04],
];

interface AlgorithmGraph {
  carriers: number[];
  edges: Array<[number, number]>;
  feedback: [number, number] | null;
}

/** Lê a tabela como o FmCore::render: quem escreve em cada barramento modula quem lê. */
export const algorithmGraph = (algorithm: number): AlgorithmGraph => {
  const table = DX_ALGORITHMS[Math.max(0, Math.min(31, algorithm))];
  const buses: number[][] = [[], [], []];
  const carriers: number[] = [];
  const edges: Array<[number, number]> = [];
  let fbOut = 0;
  let fbIn = 0;
  table.forEach((flags, index) => {
    const op = 6 - index;
    const inBus = (flags >> 4) & 3;
    const outBus = flags & 3;
    const add = (flags & 4) !== 0;
    if (inBus) for (const modulator of buses[inBus]) edges.push([modulator, op]);
    if (flags & 0x80) fbOut = op;
    if (flags & 0x40) fbIn = op;
    if (outBus === 0) carriers.push(op);
    else buses[outBus] = add ? [...buses[outBus], op] : [op];
  });
  return { carriers: carriers.sort((a, b) => a - b), edges, feedback: fbOut && fbIn ? [fbOut, fbIn] : null };
};

const AlgorithmDiagram: React.FC<{ algorithm: number }> = ({ algorithm }) => {
  const { carriers, edges, feedback } = useMemo(() => algorithmGraph(algorithm), [algorithm]);
  const layout = useMemo(() => {
    const targets = new Map<number, number[]>();
    const modulators = new Map<number, number[]>();
    for (const [from, to] of edges) {
      targets.set(from, [...(targets.get(from) ?? []), to]);
      modulators.set(to, [...(modulators.get(to) ?? []), from]);
    }
    const level = new Map<number, number>();
    const levelOf = (op: number): number => {
      const known = level.get(op);
      if (known !== undefined) return known;
      const value = carriers.includes(op) ? 0 : 1 + Math.max(...(targets.get(op) ?? [0]).map(levelOf));
      level.set(op, value);
      return value;
    };
    const column = new Map<number, number>();
    let next = 0;
    const place = (op: number) => {
      if (column.has(op)) return;
      const children = (modulators.get(op) ?? []).filter((child) => !column.has(child)).sort((a, b) => a - b);
      if (children.length === 0) {
        column.set(op, next);
        next += 1;
        return;
      }
      column.set(op, -1);
      children.forEach(place);
      const xs = children.map((child) => column.get(child) ?? 0);
      column.set(op, (Math.min(...xs) + Math.max(...xs)) / 2);
    };
    carriers.forEach(place);
    for (let op = 1; op <= 6; op += 1) place(op);
    for (let op = 1; op <= 6; op += 1) levelOf(op);
    return { level, column, columns: Math.max(1, next), levels: Math.max(...[...level.values()]) + 1 };
  }, [carriers, edges]);

  const box = 26;
  const gapX = 40;
  const gapY = 44;
  const width = Math.max(4, layout.columns) * gapX + 20;
  const height = layout.levels * gapY + 30;
  const offsetX = (width - (layout.columns - 1) * gapX) / 2;
  const pos = (op: number) => ({
    x: offsetX + (layout.column.get(op) ?? 0) * gapX,
    y: 18 + (layout.levels - 1 - (layout.level.get(op) ?? 0)) * gapY + box / 2,
  });
  const bottom = 18 + (layout.levels - 1) * gapY + box + 12;
  const carrierXs = carriers.map((op) => pos(op).x);

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="pi-dx-algo mx-auto block h-auto w-full max-w-[220px]" aria-label={`Algoritmo ${algorithm + 1}`}>
      {edges.map(([from, to]) => {
        const a = pos(from);
        const b = pos(to);
        return (
          <path
            key={`${from}-${to}`}
            d={`M${a.x} ${a.y + box / 2} L${a.x} ${(a.y + b.y) / 2} L${b.x} ${(a.y + b.y) / 2} L${b.x} ${b.y - box / 2}`}
            fill="none"
            stroke="#8a7a66"
            strokeWidth="1.4"
          />
        );
      })}
      {carriers.map((op) => {
        const p = pos(op);
        return <path key={`out-${op}`} d={`M${p.x} ${p.y + box / 2} V${bottom}`} stroke="var(--pi-accent)" strokeWidth="1.4" />;
      })}
      {carrierXs.length > 0 && (
        <path d={`M${Math.min(...carrierXs) - 6} ${bottom} H${Math.max(...carrierXs) + 6}`} stroke="var(--pi-accent)" strokeWidth="1.8" strokeLinecap="round" />
      )}
      {feedback && (() => {
        const from = pos(feedback[0]);
        const to = pos(feedback[1]);
        const x = Math.max(from.x, to.x) + box / 2 + 8;
        return (
          <path
            d={`M${from.x + box / 2} ${from.y + 4} H${x} V${to.y - box / 2 - 6} H${to.x} V${to.y - box / 2}`}
            fill="none"
            stroke="#c9a27a"
            strokeWidth="1.2"
            strokeDasharray="3 2"
          />
        );
      })()}
      {[1, 2, 3, 4, 5, 6].map((op) => {
        const p = pos(op);
        const carrier = carriers.includes(op);
        return (
          <g key={op}>
            <rect
              x={p.x - box / 2}
              y={p.y - box / 2}
              width={box}
              height={box}
              rx="7"
              fill={carrier ? '#3a2a1a' : '#1d1d1f'}
              stroke={carrier ? 'var(--pi-accent)' : '#56565a'}
              strokeWidth="1.4"
            />
            <text x={p.x} y={p.y + 4.5} textAnchor="middle" fontSize="13" fontWeight="700" fill={carrier ? '#f2c08f' : '#d8d8da'}>{op}</text>
          </g>
        );
      })}
    </svg>
  );
};

const textOf = (param: EngineParameter | undefined): string => {
  if (!param) return '—';
  if (param.text && param.text.trim()) return param.text.trim();
  return `${Math.round(param.value * 100)}%`;
};

/**
 * Faixas do DX7 em unidades do painel. O Dexed não informa os passos
 * (stepCount 0), então a digitação usa esta tabela: digitar "3" em Coarse
 * vai para 3 de 0–31, não para 3%.
 */
const DX7_RANGES: Array<[RegExp, number, number]> = [
  [/^Algorithm$/, 1, 32],
  [/^Feedback$/, 0, 7],
  [/^Transpose$/, -24, 24],
  [/^Pitch Mod Sens$/, 0, 7],
  [/^Lfo (Rate|Delay|Pm Depth|Amp Depth)$/, 0, 99],
  [/Eg (Rate|Level)[1-4]$/, 0, 99],
  [/Frequency Coarse$/, 0, 31],
  [/Frequency Fine$/, 0, 99],
  [/Detune$/, -7, 7],
  [/[LR] Scale Depth$/, 0, 99],
  [/Rate Scaling$/, 0, 7],
  [/Amp Mode? Sens$/, 0, 3],
  [/Key Velocity$/, 0, 7],
  [/Output Level$/, 0, 99],
];

const stepOf = (param: EngineParameter): number => {
  const range = DX7_RANGES.find(([pattern]) => pattern.test(param.name));
  if (range) return 1 / (range[2] - range[1]);
  return param.stepCount > 0 ? 1 / param.stepCount : 0.01;
};

/** Formato numérico para digitar o valor nas unidades mostradas. */
const typedFormat = (param: EngineParameter): ((v: number) => string) | undefined => {
  const range = DX7_RANGES.find(([pattern]) => pattern.test(param.name));
  if (range) {
    const [, min, max] = range;
    return (v: number) => String(Math.round(min + v * (max - min)));
  }
  if (!(param.stepCount > 0)) return undefined;
  const index = Math.round(param.value * param.stepCount);
  const parsed = Number(param.text?.trim());
  const offset = Number.isFinite(parsed) ? parsed - index : 0;
  return (v: number) => String(Math.round(v * param.stepCount) + offset);
};

const numberOf = (param: EngineParameter | undefined, max: number): number => {
  if (!param) return 0;
  const parsed = Number(param.text);
  return Number.isFinite(parsed) ? parsed : Math.round(param.value * max);
};

/** Curva do EG do DX7 (taxas 0–99, níveis 0–99) para o gráfico. */
const egPath = (rates: number[], levels: number[], width: number, height: number): { line: string; area: string; points: Array<[number, number]> } => {
  const time = (rate: number, from: number, to: number) => (Math.abs(to - from) / 99 + 0.08) * (1.15 - rate / 99) * 100;
  const segments = [time(rates[0], levels[3], levels[0]), time(rates[1], levels[0], levels[1]), time(rates[2], levels[1], levels[2])];
  const hold = 60;
  const release = time(rates[3], levels[2], levels[3]);
  const total = segments.reduce((sum, value) => sum + value, 0) + hold + release;
  const scaleX = (width - 8) / total;
  const y = (level: number) => height - 4 - (level / 99) * (height - 10);
  const points: Array<[number, number]> = [[4, y(levels[3])]];
  let x = 4;
  segments.forEach((segment, index) => {
    x += segment * scaleX;
    points.push([x, y(levels[index])]);
  });
  x += hold * scaleX;
  points.push([x, y(levels[2])]);
  x += release * scaleX;
  points.push([x, y(levels[3])]);
  const line = points.map(([px, py], index) => `${index === 0 ? 'M' : 'L'}${px.toFixed(1)} ${py.toFixed(1)}`).join(' ');
  return { line, area: `${line} L${points[points.length - 1][0].toFixed(1)} ${height} L4 ${height} Z`, points };
};

const EgGraph: React.FC<{ rates: number[]; levels: number[] }> = ({ rates, levels }) => {
  const { line, area, points } = egPath(rates, levels, 260, 96);
  return (
    <svg viewBox="0 0 260 96" className="h-[96px] w-full" aria-hidden="true">
      <defs>
        <linearGradient id="pi-dx-eg" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--pi-accent)" stopOpacity="0.32" />
          <stop offset="1" stopColor="var(--pi-accent)" stopOpacity="0.03" />
        </linearGradient>
      </defs>
      <path d={area} fill="url(#pi-dx-eg)" />
      <path d={line} fill="none" stroke="var(--pi-accent)" strokeWidth="1.8" strokeLinejoin="round" />
      {points.map(([x, y], index) => <circle key={index} cx={x} cy={y} r="2.6" fill="var(--pi-accent)" />)}
    </svg>
  );
};

interface DexedModernProps {
  params: EngineParameter[];
  onChange: (name: string, value: number) => void | Promise<void>;
  browser: React.ReactNode;
  onNote?: (note: number, on: boolean) => void;
  activeNotes?: Set<number>;
}

export const DexedModern: React.FC<DexedModernProps> = ({ params, onChange, browser, onNote, activeNotes }) => {
  const [page, setPage] = useState('main');
  const [tab, setTab] = useState('voice');
  const [operator, setOperator] = useState(1);
  const byName = useMemo(() => new Map(params.map((item) => [item.name.toLowerCase(), item])), [params]);
  const param = (name: string) => byName.get(name.toLowerCase());

  const setReset = (item: EngineParameter) => ({
    onChange: (next: number) => void onChange(item.name, next),
    onReset: () => void onChange(item.name, item.defaultValue),
  });

  const K = (name: string, label: string) => {
    const item = param(name);
    if (!item) return null;
    return (
      <Knob
        key={name}
        label={label}
        learnKey={item.name}
        value={item.value}
        display={textOf(item)}
        format={typedFormat(item)}
        step={stepOf(item)}
        {...setReset(item)}
      />
    );
  };

  const S = (name: string, label: string, labelWidth = 92) => {
    const item = param(name);
    if (!item) return null;
    return (
      <PiHSlider
        key={name}
        label={label}
        learnKey={item.name}
        value={item.value}
        display={textOf(item)}
        format={typedFormat(item)}
        labelWidth={labelWidth}
        step={stepOf(item)}
        {...setReset(item)}
      />
    );
  };

  /** Parâmetro de escolha (stepCount > 0) como botões. */
  const Seg = (name: string, label: string, options: string[]) => {
    const item = param(name);
    if (!item) return null;
    const active = Math.round(item.value * (options.length - 1));
    return (
      <div key={name} className="flex items-center gap-2">
        <span className="pi-ctl-label w-[92px] flex-none">{label}</span>
        <div className="flex flex-wrap gap-1" role="group" aria-label={label}>
          {options.map((option, index) => (
            <button
              key={option}
              type="button"
              className="pi-seg"
              aria-pressed={active === index}
              onClick={() => void onChange(item.name, options.length > 1 ? index / (options.length - 1) : 0)}
            >
              {option}
            </button>
          ))}
        </div>
      </div>
    );
  };

  const algorithmParam = param('Algorithm');
  const algorithm = Math.max(0, Math.min(31, Math.round((algorithmParam?.value ?? 0) * 31)));
  const setAlgorithm = (next: number) => {
    if (!algorithmParam) return;
    void onChange(algorithmParam.name, Math.max(0, Math.min(31, next)) / 31);
  };

  const ratioOf = (op: number): string => {
    const coarse = numberOf(param(`OP${op} Frequency Coarse`), 31);
    const fine = numberOf(param(`OP${op} Frequency Fine`), 99);
    const fixed = (param(`OP${op} Mode`)?.value ?? 0) >= 0.5;
    if (fixed) {
      const hz = 10 ** (coarse % 4) * 10 ** (fine / 100);
      return hz >= 1000 ? `${(hz / 1000).toFixed(2)}k` : `${hz.toFixed(hz < 10 ? 2 : 1)} Hz`;
    }
    return ((coarse === 0 ? 0.5 : coarse) * (1 + fine / 100)).toFixed(2);
  };

  const egValues = (prefix: string) => ({
    rates: [1, 2, 3, 4].map((n) => numberOf(param(`${prefix} Rate${n}`), 99)),
    levels: [1, 2, 3, 4].map((n) => numberOf(param(`${prefix} Level${n}`), 99)),
  });

  const carriers = algorithmGraph(algorithm).carriers;

  const operatorsPanel = (
    <PiPanel title="Operators" className="h-full">
      <div className="grid grid-cols-[34px_44px_minmax(0,1fr)_62px_62px_62px_64px] items-center gap-x-1.5 gap-y-0.5">
        <span />
        <span />
        <span className="pi-ctl-label">Output level</span>
        <span className="pi-ctl-label text-center">Coarse</span>
        <span className="pi-ctl-label text-center">Fine</span>
        <span className="pi-ctl-label text-center">Detune</span>
        <span className="pi-ctl-label text-center">Ratio</span>
        {[1, 2, 3, 4, 5, 6].map((op) => {
          const level = param(`OP${op} Output Level`);
          const enabled = param(`Op${op} switch`);
          const on = (enabled?.value ?? 1) >= 0.5;
          const selected = operator === op;
          return (
            <React.Fragment key={op}>
              <button
                type="button"
                className="pi-dx-opnum text-left text-[15px] font-bold"
                style={{ color: selected ? 'var(--pi-accent)' : carriers.includes(op) ? '#f0e2d0' : '#c9c9cc' }}
                title={`Editar o envelope do OP${op}${carriers.includes(op) ? ' (portadora)' : ''}`}
                aria-pressed={selected}
                onClick={() => setOperator(op)}
              >
                {op}
              </button>
              {enabled ? (
                <button
                  type="button"
                  className="pi-seg !px-1.5 !py-0.5 !text-[10px]"
                  aria-pressed={on}
                  aria-label={`OP${op} ligado`}
                  onClick={() => void onChange(enabled.name, on ? 0 : 1)}
                >
                  {on ? 'On' : 'Off'}
                </button>
              ) : <span />}
              <div style={on ? undefined : { opacity: 0.4 }} onPointerDown={() => setOperator(op)}>
                {level && (
                  <PiHSlider
                    label={`OP${op} Output Level`}
                    layout="bare"
                    learnKey={level.name}
                    value={level.value}
                    display={textOf(level)}
                    step={level.stepCount > 0 ? 1 / level.stepCount : 0.01}
                    {...setReset(level)}
                  />
                )}
              </div>
              <div className="pi-dx-cell flex justify-center">{K(`OP${op} Frequency Coarse`, `OP${op} Coarse`)}</div>
              <div className="pi-dx-cell flex justify-center">{K(`OP${op} Frequency Fine`, `OP${op} Fine`)}</div>
              <div className="pi-dx-cell flex justify-center">{K(`OP${op} Detune`, `OP${op} Detune`)}</div>
              <div className="pi-valuebox text-center" title={(param(`OP${op} Mode`)?.value ?? 0) >= 0.5 ? 'Frequência fixa' : 'Razão'}>{ratioOf(op)}</div>
            </React.Fragment>
          );
        })}
      </div>
    </PiPanel>
  );

  const opEg = egValues(`OP${operator} Eg`);

  const voiceTab = (
    <div className="grid h-full grid-cols-[minmax(0,0.62fr)_minmax(0,1.85fr)_minmax(0,1fr)] gap-2.5">
      <PiPanel title="Algorithm">
        <div className="flex flex-col items-center gap-3">
          <div className="flex items-center gap-2">
            <button type="button" className="pi-seg" aria-label="Algoritmo anterior" onClick={() => setAlgorithm(algorithm - 1)}>‹</button>
            <div className="pi-valuebox !min-w-[64px] !py-1.5 text-center !text-[24px] font-semibold" title="Algoritmo (1–32)">{algorithm + 1}</div>
            <button type="button" className="pi-seg" aria-label="Próximo algoritmo" onClick={() => setAlgorithm(algorithm + 1)}>›</button>
          </div>
          <AlgorithmDiagram algorithm={algorithm} />
          <div className="flex justify-center">{K('Feedback', 'Feedback')}</div>
        </div>
      </PiPanel>
      {operatorsPanel}
      <div className="flex min-h-0 flex-col gap-2.5">
        <PiPanel title={`Envelope · OP${operator}`}>
          <div className="pi-valuebox !block !p-1.5"><EgGraph rates={opEg.rates} levels={opEg.levels} /></div>
          <div className="mt-2.5 space-y-2">
            {S(`OP${operator} Rate Scaling`, 'Rate Scaling')}
            {S(`OP${operator} Key Velocity`, 'Velocity')}
          </div>
        </PiPanel>
        <PiPanel title="LFO" className="flex-1">
          <div className="space-y-2">
            <label className="flex items-center gap-2">
              <span className="pi-ctl-label w-[92px] flex-none">Wave</span>
              {(() => {
                const wave = param('Lfo Waveform');
                if (!wave) return null;
                const waves = ['Triangle', 'Saw down', 'Saw up', 'Square', 'Sine', 'S&H'];
                return (
                  <select
                    aria-label="Forma do LFO"
                    className="pi-select !min-w-0 flex-1"
                    value={Math.round(wave.value * 5)}
                    onChange={(event) => void onChange(wave.name, Number(event.target.value) / 5)}
                  >
                    {waves.map((name, index) => <option key={name} value={index}>{name}</option>)}
                  </select>
                );
              })()}
            </label>
            {S('Lfo Rate', 'Speed')}
            {S('Lfo Delay', 'Delay')}
            {S('Lfo Pm Depth', 'Pitch depth')}
            {S('Lfo Amp Depth', 'Amp depth')}
          </div>
        </PiPanel>
      </div>
    </div>
  );

  const envelopeTab = (
    <div className="grid gap-2.5 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
      <PiPanel
        title={`Envelope · OP${operator}`}
        right={(
          <span className="flex gap-1">
            {[1, 2, 3, 4, 5, 6].map((op) => (
              <button key={op} type="button" className="pi-seg !px-2 !py-0.5" aria-pressed={operator === op} onClick={() => setOperator(op)}>OP{op}</button>
            ))}
          </span>
        )}
      >
        <div className="pi-valuebox !block !p-1.5"><EgGraph rates={opEg.rates} levels={opEg.levels} /></div>
        <div className="mt-3 grid grid-cols-2 gap-x-5 gap-y-2">
          {[1, 2, 3, 4].map((n) => S(`OP${operator} Eg Rate${n}`, `Rate ${n}`, 60))}
          {[1, 2, 3, 4].map((n) => S(`OP${operator} Eg Level${n}`, `Level ${n}`, 60))}
        </div>
      </PiPanel>
      <PiPanel title="Pitch EG">
        {(() => {
          const pitch = egValues('Pitch Eg');
          return <div className="pi-valuebox !block !p-1.5"><EgGraph rates={pitch.rates} levels={pitch.levels} /></div>;
        })()}
        <div className="mt-3 grid grid-cols-2 gap-x-5 gap-y-2">
          {[1, 2, 3, 4].map((n) => S(`Pitch Eg Rate${n}`, `Rate ${n}`, 60))}
          {[1, 2, 3, 4].map((n) => S(`Pitch Eg Level${n}`, `Level ${n}`, 60))}
        </div>
      </PiPanel>
    </div>
  );

  const lfoTab = (
    <div className="grid gap-2.5 lg:grid-cols-2">
      <PiPanel title="LFO">
        <div className="flex flex-wrap justify-around gap-3">
          {K('Lfo Rate', 'Speed')}{K('Lfo Delay', 'Delay')}{K('Lfo Pm Depth', 'Pitch depth')}{K('Lfo Amp Depth', 'Amp depth')}{K('Pitch Mod Sens', 'Pitch sens')}
        </div>
        <div className="mt-3 space-y-2">
          {Seg('Lfo Key Sync', 'LFO key sync', ['Off', 'On'])}
          {Seg('Osc Key Sync', 'Osc key sync', ['Off', 'On'])}
        </div>
      </PiPanel>
      <PiPanel title="Amp mod sens · por operador">
        <div className="flex flex-wrap justify-around gap-3">
          {[1, 2, 3, 4, 5, 6].map((op) => K(`OP${op} Amp Mode Sens`, `OP${op}`))}
        </div>
      </PiPanel>
    </div>
  );

  const scalingTab = (
    <PiPanel
      title={`Keyboard scaling · OP${operator}`}
      right={(
        <span className="flex gap-1">
          {[1, 2, 3, 4, 5, 6].map((op) => (
            <button key={op} type="button" className="pi-seg !px-2 !py-0.5" aria-pressed={operator === op} onClick={() => setOperator(op)}>OP{op}</button>
          ))}
        </span>
      )}
    >
      <div className="flex flex-wrap justify-around gap-3">
        {K(`OP${operator} Breakpoint`, 'Breakpoint')}
        {K(`OP${operator} L Scale Depth`, 'L depth')}
        {K(`OP${operator} R Scale Depth`, 'R depth')}
        {K(`OP${operator} L Key Scale`, 'L curve')}
        {K(`OP${operator} R Key Scale`, 'R curve')}
        {K(`OP${operator} Rate Scaling`, 'Rate scaling')}
        {K(`OP${operator} Key Velocity`, 'Velocity')}
      </div>
      <div className="mt-3">{Seg(`OP${operator} Mode`, 'Frequência', ['Ratio', 'Fixed'])}</div>
    </PiPanel>
  );

  const globalTab = (
    <div className="grid gap-2.5 lg:grid-cols-2">
      <PiPanel title="Saída e filtro">
        <div className="flex flex-wrap justify-around gap-3">{K('Output', 'Output')}{K('Cutoff', 'Cutoff')}{K('Resonance', 'Resonance')}</div>
      </PiPanel>
      <PiPanel title="Afinação">
        <div className="flex flex-wrap justify-around gap-3">{K('Transpose', 'Transpose')}{K('Master Tune Adj', 'Fine tune')}</div>
        <div className="mt-3">{Seg('Mono Mode', 'Modo', ['Poly', 'Mono'])}</div>
      </PiPanel>
    </div>
  );

  const pages: PiPage[] = [
    { id: 'main', label: 'Main', icon: 'main' },
    { id: 'programs', label: 'Presets', icon: 'list' },
    { id: 'info', label: 'Info', icon: 'info' },
  ];

  return (
    <PiShell pages={pages} page={page} onPage={setPage} onNote={onNote} activeNotes={activeNotes}>
      {page === 'main' && (
        <div className="flex h-full flex-col gap-2.5">
          <div className="min-h-0 flex-1 overflow-auto">
            {tab === 'voice' ? voiceTab : tab === 'envelope' ? envelopeTab : tab === 'lfo' ? lfoTab : tab === 'scaling' ? scalingTab : globalTab}
          </div>
          <PiTabBar
            tabs={[
              { id: 'voice', label: 'Voice' },
              { id: 'envelope', label: 'Envelope' },
              { id: 'lfo', label: 'LFO' },
              { id: 'scaling', label: 'Scaling' },
              { id: 'global', label: 'Global' },
            ]}
            active={tab}
            onChange={setTab}
          />
        </div>
      )}
      {page === 'programs' && <div className="pi-zyn-classic max-w-[760px] space-y-3">{browser}</div>}
      {page === 'info' && (
        <PiPanel title="Sobre o Preseter Dexed" className="max-w-[720px]">
          <p className="text-[12px] leading-relaxed" style={{ color: '#b5b5b8' }}>
            Motor FM de 6 operadores baseado no Dexed 1.1.0 (Pascal Gauthier, GPL-3.0). Os cartuchos de
            fábrica e os arquivos .syx importados ficam em Presets. Clique no número de um operador para
            ver o envelope dele; portadoras aparecem em âmbar no diagrama. Botão direito em qualquer
            controle aprende um CC.
          </p>
        </PiPanel>
      )}
    </PiShell>
  );
};
