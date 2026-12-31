import React, { useContext, useEffect, useState } from 'react';
import type { EngineParameter } from '@shared/engine-protocol';
import { ChoiceButton, Knob, KnobValue, LearnButton, NumberField } from './native-controls';
import { MidiLearnContext } from './midi-learn';
import {
  INSTRUMENT_PHOTOS, PIANO_MODEL_PHOTOS, PiFader, PiHSlider, PiHeroArt, PiPanel, PiPhoto, PiShell, PiTabBar, type PiPage,
} from './instrument-ui';
import { PIANO_MODELS } from '@shared/piano-models';
import {
  DRAW_BARS, DRAW_BAR_CAPS, JX_MODES, LESLIE_PARAM, ORGAN_FILTER_TYPES, bipolar, dxTime, envelopePath, jxModeActive,
  jxModeOf, pct, pctOrOff,
} from './instrument-format';

/**
 * Layouts do visual novo, um por instrumento, copiando as referências de
 * docs/fotos (piano_app, rhodes_app, orgao_app, dx10, jx10). Cada controle
 * usa um parâmetro real do motor; onde a referência mostra algo que o
 * instrumento não tem, o lugar fica com o parâmetro equivalente que existe.
 */

export type LayoutKind = 'piano' | 'tines' | 'reeds' | 'organ' | 'dx' | 'jx';

export const LAYOUT_KINDS: readonly string[] = ['piano', 'tines', 'reeds', 'organ', 'dx', 'jx'];

export interface LayoutProps {
  kind: LayoutKind;
  params: EngineParameter[];
  valueOf: (name: string) => number;
  setNamed: (name: string, value: number) => Promise<void>;
  defaultOf: (name: string) => number | undefined;
  programNames: string[];
  program: number;
  programCount: number;
  changeProgram: (index: number) => void | Promise<void>;
  /** Teclado do rodapé: toca no canal do patch. */
  onNote?: (note: number, on: boolean) => void;
  activeNotes?: Set<number>;
  /** Preseter Piano: estado dos modelos (vem do motor). */
  piano?: PianoStatus;
  /** Abre a Loja (modelo de piano sem a biblioteca baixada). */
  onOpenStore?: () => void;
}

export interface PianoStatus {
  /** Modelo carregado agora (-1 = nenhum). */
  model?: number;
  loading?: boolean;
  available?: boolean[];
  error?: string;
}

type Ctl = Pick<LayoutProps, 'valueOf' | 'setNamed' | 'defaultOf'>;
type Format = (normalized: number) => string;

const resetOf = (c: Ctl, name: string) => {
  const fallback = c.defaultOf(name);
  return fallback === undefined ? undefined : () => void c.setNamed(name, fallback);
};

/** Knob ligado a um parâmetro: `format` converte a posição 0..1 no texto exibido (e na digitação). */
const PK: React.FC<{ c: Ctl; label: string; name: string; format: Format; step?: number }> = ({ c, label, name, format, step }) => {
  const value = c.valueOf(name);
  return (
    <Knob
      label={label}
      learnKey={name}
      value={value}
      display={format(value)}
      format={format}
      step={step}
      onChange={(next) => void c.setNamed(name, next)}
      onReset={resetOf(c, name)}
    />
  );
};

/** Fader vertical ligado a um parâmetro. */
const PF: React.FC<{ c: Ctl; label: string; name: string; format: Format; height?: number; accent?: boolean }> = ({
  c, label, name, format, height, accent,
}) => {
  const value = c.valueOf(name);
  return (
    <PiFader
      label={label}
      learnKey={name}
      value={value}
      display={format(value)}
      format={format}
      height={height}
      accent={accent}
      onChange={(next) => void c.setNamed(name, next)}
      onReset={resetOf(c, name)}
    />
  );
};

/** Slider horizontal ligado a um parâmetro. */
const PS: React.FC<{ c: Ctl; label: string; name: string; format: Format; labelWidth?: number; bare?: boolean }> = ({
  c, label, name, format, labelWidth, bare,
}) => {
  const value = c.valueOf(name);
  return (
    <PiHSlider
      label={label}
      learnKey={name}
      value={value}
      display={format(value)}
      format={format}
      labelWidth={labelWidth}
      layout={bare ? 'bare' : 'row'}
      onChange={(next) => void c.setNamed(name, next)}
      onReset={resetOf(c, name)}
    />
  );
};

/** Coluna da faixa de baixo do piano: rótulo em cima, controle embaixo. */
const StripCell: React.FC<{ label: string; children: React.ReactNode; last?: boolean }> = ({ label, children, last }) => (
  <div className="flex min-w-0 flex-1 flex-col items-center gap-2 px-4" style={last ? undefined : { borderRight: '1px solid #262628' }}>
    <span className="pi-ctl-label uppercase tracking-[0.06em]">{label}</span>
    <div className="flex w-full items-center justify-center">{children}</div>
  </div>
);

const row = 'flex flex-wrap items-start justify-around gap-x-2 gap-y-3';

const ModelList: React.FC<{ names: string[]; program: number; onPick: (index: number) => void }> = ({ names, program, onPick }) => (
  <div role="group" aria-label="Modelos">
    {names.map((name, index) => (
      <button key={`${name}-${index}`} type="button" className="pi-list-btn" aria-pressed={program === index} onClick={() => onPick(index)}>
        {name}
      </button>
    ))}
  </div>
);

/** Liga/desliga de um parâmetro de dois estados (0/1). */
const OnOff: React.FC<{ c: Ctl; name: string }> = ({ c, name }) => {
  const on = c.valueOf(name) > 0.5;
  return (
    <div className="flex gap-1">
      <ChoiceButton active={!on} onClick={() => void c.setNamed(name, 0)}>Desligado</ChoiceButton>
      <ChoiceButton active={on} onClick={() => void c.setNamed(name, 1)}>Ligado</ChoiceButton>
    </div>
  );
};

// ---- Piano acústico (piano_app.jpg) --------------------------------------------

/** Posição 0..1 → valor físico de um parâmetro linear. */
const lin = (min: number, max: number) => (v: number) => min + (max - min) * v;
const dbText = (min: number, max: number, off?: number) => (v: number) => {
  const db = lin(min, max)(v);
  return off !== undefined && db <= off ? 'Off' : `${db.toFixed(1)} dB`;
};
/** Toque (parâmetro Velocity Curve): leve toca forte com pouca força; pesado pede mais força. */
const TOUCH_CURVES = ['Leve', 'Normal', 'Pesado', 'Fixo'];
const TIMBRES = ['Normal', 'Soft', 'Mid', 'Bright'];
/** Ruídos e ressonância: 0..1 vira o ganho do CC do Salamander (2·v); 0,5 = nível original. */
const noiseLevel = (v: number) => (v < 0.005 ? 'Off' : `${(20 * Math.log10(2 * v)).toFixed(1)} dB`);
/** Faixa logarítmica (a mesma conta do motor). */
const logScale = (min: number, max: number) => (v: number) => min * Math.pow(max / min, v);
const hz = (value: number) => (value >= 1000 ? `${(value / 1000).toFixed(value >= 10000 ? 0 : 1)} kHz` : `${Math.round(value)} Hz`);
const signedDb = (min: number, max: number) => (v: number) => {
  const db = lin(min, max)(v);
  return `${db > 0 ? '+' : ''}${db.toFixed(1)} dB`;
};

/** Escolha entre N posições de um parâmetro em degraus (0..N-1 ↔ 0..1). */
const Steps: React.FC<{ c: Ctl; name: string; labels: string[]; label: string; disabled?: (index: number) => boolean }> = ({
  c, name, labels, label, disabled,
}) => {
  const count = labels.length - 1;
  const current = Math.round(c.valueOf(name) * count);
  return (
    <div className="flex flex-wrap gap-1" role="group" aria-label={label}>
      {labels.map((text, index) => (
        <button
          key={text}
          type="button"
          className="pi-seg"
          aria-pressed={current === index}
          disabled={disabled?.(index)}
          onClick={() => void c.setNamed(name, count > 0 ? index / count : 0)}
          onDoubleClick={resetOf(c, name)}
        >
          {text}
        </button>
      ))}
    </div>
  );
};

/** Liga/desliga no cabeçalho de um bloco de efeito. */
const FxSwitch: React.FC<{ c: Ctl; name: string; label: string }> = ({ c, name, label }) => {
  const on = c.valueOf(name) > 0.5;
  return (
    <button
      type="button"
      className="pi-seg pi-fx-switch"
      aria-pressed={on}
      aria-label={`Ligar ${label}`}
      onClick={() => void c.setNamed(name, on ? 0 : 1)}
    >
      {on ? 'ON' : 'OFF'}
    </button>
  );
};

/** Seletor de modelo do Preseter Piano, com o estado de cada biblioteca. */
const PianoModels: React.FC<{ c: LayoutProps }> = ({ c }) => {
  const count = PIANO_MODELS.length - 1;
  const chosen = Math.round(c.valueOf('Piano Model') * count);
  const status = c.piano;
  const loaded = status?.model ?? -1;
  const missing = status?.available ? status.available[chosen] === false : false;
  const loading = status?.loading === true || (!missing && loaded !== chosen && loaded >= 0);
  const info = PIANO_MODELS[chosen];
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-1.5">
      <div className="flex flex-wrap gap-1" role="group" aria-label="Modelo de piano">
        {PIANO_MODELS.map((model, index) => {
          const absent = status?.available ? status.available[index] === false : false;
          return (
            <button
              key={model.name}
              type="button"
              className="pi-seg pi-piano-model"
              aria-pressed={chosen === index}
              data-absent={absent || undefined}
              title={`${model.name} — ${model.detail}${absent ? ' (baixe na Loja)' : ''}`}
              onClick={() => void c.setNamed('Piano Model', count > 0 ? index / count : 0)}
            >
              {model.short}
            </button>
          );
        })}
      </div>
      <div className="flex min-w-0 items-center gap-2 text-[10px]" style={{ color: '#8c8c90' }} aria-live="polite">
        <span className="truncate">{info?.detail}</span>
        {missing ? (
          <>
            <span style={{ color: '#FFB74D' }}>· não baixado</span>
            {c.onOpenStore && <button type="button" className="pi-seg" onClick={c.onOpenStore}>Abrir Loja</button>}
          </>
        ) : loading ? (
          <span style={{ color: '#f0b47a' }}>· carregando…</span>
        ) : null}
      </div>
    </div>
  );
};

const PianoMain: React.FC<LayoutProps> = (props) => {
  const c = props;
  const [tab, setTab] = useState('performance');
  return (
    <div className="grid h-full grid-cols-[200px_minmax(0,1fr)_170px] grid-rows-[auto_minmax(0,1fr)_auto_auto] gap-2.5">
      <PiPanel className="col-span-3 !py-2.5">
        <div className="flex flex-wrap items-start gap-x-6 gap-y-2">
          <PianoModels c={c} />
          <div className="flex flex-col gap-1.5">
            <span className="pi-ctl-label uppercase tracking-[0.06em]">Timbre</span>
            <Steps c={c} name="Timbre" labels={TIMBRES} label="Timbre" />
          </div>
          <div className="flex flex-col gap-1.5">
            <span className="pi-ctl-label uppercase tracking-[0.06em]">Toque</span>
            <Steps c={c} name="Velocity Curve" labels={TOUCH_CURVES} label="Toque" />
          </div>
        </div>
      </PiPanel>

      <PiPanel title="Microfones">
        <div className="flex justify-around">
          <PF c={c} label="Close" name="Close" format={dbText(-60, 6, -59.9)} height={130} accent />
          <PF c={c} label="Room" name="Room" format={dbText(-60, 0, -59.9)} height={130} />
          <PF c={c} label="Amb" name="Amb" format={dbText(-60, 0, -59.9)} height={130} />
        </div>
      </PiPanel>

      <PiHeroArt className="relative row-span-2">
        <PiPhoto src={PIANO_MODEL_PHOTOS[props.piano?.model ?? 0] ?? INSTRUMENT_PHOTOS.piano} />
        <PiTabBar
          className="floating"
          tabs={[{ id: 'performance', label: 'Performance' }, { id: 'tone', label: 'Tone' }, { id: 'details', label: 'Details' }]}
          active={tab}
          onChange={setTab}
        />
      </PiHeroArt>

      <PiPanel title="Ressonâncias" className="row-span-1">
        <div className="flex items-start justify-center gap-3">
          <PK c={c} label="String" name="String Resonance" format={noiseLevel} />
          <PK c={c} label="Key Off" name="Key Off" format={noiseLevel} />
        </div>
      </PiPanel>

      <PiPanel title="Master">
        <div className="flex flex-col items-center gap-2">
          <PK c={c} label="Volume" name="Master" format={dbText(-24, 6)} />
          <button
            type="button"
            className="pi-seg"
            aria-pressed={c.valueOf('Peak Control') > 0.5}
            title="Desligada, o piano sai sem compressão nenhuma (mais baixo, com toda a dinâmica). Ligada, +8 dB e só os picos comprimidos."
            onClick={() => void c.setNamed('Peak Control', c.valueOf('Peak Control') > 0.5 ? 0 : 1)}
          >
            Proteção de pico
          </button>
        </div>
      </PiPanel>

      <PiPanel title="Pedal">
        <div className="flex justify-center">
          <PK c={c} label="Ruído" name="Pedal Noise" format={noiseLevel} />
        </div>
      </PiPanel>

      <PiPanel className="col-span-3 !py-3">
        {tab === 'performance' ? (
          <div className="flex items-stretch">
            <StripCell label="Dynamic Range"><PS c={c} label="Dynamic Range" name="Dynamic Range" format={(v) => pct(v)} bare /></StripCell>
            <StripCell label="Release"><PS c={c} label="Release" name="Release" format={(v) => `${(3 * v * v).toFixed(2)} s`} bare /></StripCell>
            <StripCell label="Vozes" last><PS c={c} label="Vozes" name="Polyphony" format={(v) => `${Math.round(lin(16, 256)(v))}`} bare /></StripCell>
          </div>
        ) : tab === 'tone' ? (
          <div className="flex items-stretch">
            <StripCell label="Brilho"><PS c={c} label="Brilho" name="Brightness" format={signedDb(-12, 12)} bare /></StripCell>
            <StripCell label="Largura estéreo" last><PS c={c} label="Largura estéreo" name="Stereo Width" format={(v) => `${Math.round(200 * v)}%`} bare /></StripCell>
          </div>
        ) : (
          <div className="flex items-stretch">
            <StripCell label="Afinação fina"><PS c={c} label="Afinação fina" name="Fine Tuning" format={(v) => `${lin(-50, 50)(v).toFixed(1)} ¢`} bare /></StripCell>
            <StripCell label="Transpose" last><PS c={c} label="Transpose" name="Transpose" format={(v) => `${Math.round(lin(-24, 24)(v))} st`} bare /></StripCell>
          </div>
        )}
      </PiPanel>
    </div>
  );
};

const DELAY_DIVISIONS = ['1/16', '1/8T', '1/8', '1/8.', '1/4T', '1/4', '1/4.', '1/2'];

/** Efeitos de palco do piano, na ordem da cadeia: EQ → Comp → Mod → Delay → Reverb. */
const PianoFx: React.FC<LayoutProps> = (props) => {
  const c = props;
  const delayIndex = Math.round(c.valueOf('Delay Time') * (DELAY_DIVISIONS.length - 1));
  return (
    <div className="grid h-full auto-rows-min grid-cols-[repeat(auto-fit,minmax(170px,1fr))] gap-2.5">
      <PiPanel title="EQ" right={<FxSwitch c={c} name="EQ On" label="EQ" />}>
        <div className={row}>
          <PK c={c} label="Grave" name="EQ Bass" format={signedDb(-15, 15)} />
          <PK c={c} label="Médio" name="EQ Mid" format={signedDb(-15, 15)} />
          <PK c={c} label="Freq. médio" name="EQ Mid Freq" format={(v) => hz(logScale(200, 8000)(v))} />
          <PK c={c} label="Agudo" name="EQ Treble" format={signedDb(-15, 15)} />
        </div>
      </PiPanel>

      <PiPanel title="Compressor" right={<FxSwitch c={c} name="Comp On" label="compressor" />}>
        <div className={row}>
          <PK c={c} label="Quantidade" name="Comp Amount" format={(v) => pct(v)} />
        </div>
      </PiPanel>

      <PiPanel title="Modulação" right={<FxSwitch c={c} name="Mod On" label="modulação" />}>
        <Steps c={c} name="Mod Type" labels={['Tremolo', 'Pan', 'Chorus', 'Phaser']} label="Tipo de modulação" />
        <div className={`${row} mt-3`}>
          <PK c={c} label="Velocidade" name="Mod Rate" format={(v) => `${logScale(0.1, 10)(v).toFixed(2)} Hz`} />
          <PK c={c} label="Profundidade" name="Mod Depth" format={(v) => pct(v)} />
        </div>
      </PiPanel>

      <PiPanel title="Delay" right={<FxSwitch c={c} name="Delay On" label="delay" />}>
        <div className="flex items-center gap-2">
          <select
            className="pi-select"
            aria-label="Divisão do delay"
            value={delayIndex}
            onChange={(event) => void c.setNamed('Delay Time', Number(event.target.value) / (DELAY_DIVISIONS.length - 1))}
          >
            {DELAY_DIVISIONS.map((name, index) => <option key={name} value={index}>{name}</option>)}
          </select>
          <span className="text-[10px]" style={{ color: '#8c8c90' }}>no BPM do app</span>
        </div>
        <div className={`${row} mt-3`}>
          <PK c={c} label="Repetições" name="Delay Feedback" format={(v) => pct(0.9 * v)} />
          <PK c={c} label="Mix" name="Delay Mix" format={(v) => pct(v)} />
        </div>
        <div className="mt-2">
          <Steps c={c} name="Delay Ping Pong" labels={['Estéreo', 'Ping-pong']} label="Modo do delay" />
        </div>
      </PiPanel>

      <PiPanel title="Reverb" right={<FxSwitch c={c} name="Reverb On" label="reverb" />}>
        <Steps c={c} name="Reverb Type" labels={['Room', 'Stage', 'Hall']} label="Tipo de reverb" />
        <div className={`${row} mt-3`}>
          <PK c={c} label="Quantidade" name="Reverb Amount" format={(v) => pct(v)} />
          <PK c={c} label="Brilho" name="Reverb Tone" format={(v) => pct(v)} />
        </div>
      </PiPanel>
    </div>
  );
};

// ---- Pianos elétricos (rhodes_app.jpg) -----------------------------------------

const lfoHz = (v: number) => `${Math.exp(6.22 * v - 2.61).toFixed(2)} Hz`;
const tinesModulation = (v: number) => {
  const amount = Math.round((v - 0.5) * 200);
  if (amount > 0) return `Trem +${amount}%`;
  if (amount < 0) return `Pan ${amount}%`;
  return 'Desligado 0';
};

const ElectricPianoFrame: React.FC<{
  props: LayoutProps;
  leftBottom: React.ReactNode;
  tone: React.ReactNode;
  vibrato: React.ReactNode;
  bottom: React.ReactNode;
  modelSwitch?: React.ReactNode;
}> = ({ props, leftBottom, tone, vibrato, bottom, modelSwitch }) => (
  <div className="grid h-full grid-cols-[170px_minmax(0,1fr)_220px] grid-rows-[minmax(0,1fr)_auto] gap-2.5">
    <div className="flex min-h-0 flex-col gap-2.5">
      <PiPanel title="Modelo" className="min-h-0 flex-1 overflow-y-auto">
        {modelSwitch}
        <ModelList names={props.programNames.slice(0, props.programCount)} program={props.program} onPick={(index) => void props.changeProgram(index)} />
      </PiPanel>
      <PiPanel>{leftBottom}</PiPanel>
    </div>
    <PiHeroArt>
      <PiPhoto src={INSTRUMENT_PHOTOS.electricPiano} />
    </PiHeroArt>
    <div className="flex min-h-0 flex-col gap-2.5">
      <PiPanel title="Tone" className="flex-1">{tone}</PiPanel>
      <PiPanel title="Vibrato">{vibrato}</PiPanel>
    </div>
    <div className="col-span-3 grid auto-cols-fr grid-flow-col gap-2.5">{bottom}</div>
  </div>
);

/**
 * Preseter Rhodes: os dois pianos elétricos no mesmo instrumento. O parâmetro
 * "Model" escolhe o motor (tines do MDA ePiano ou o Wurlitzer do OpenWurli); os
 * controles do Wurlitzer vêm com "Wurli " na frente do nome.
 */
const RhodesModelSwitch: React.FC<{ c: Ctl }> = ({ c }) => {
  const wurli = c.valueOf('Model') >= 0.5;
  return (
    <div className="mb-2 flex gap-1" role="group" aria-label="Tipo de piano elétrico">
      <ChoiceButton active={!wurli} onClick={() => void c.setNamed('Model', 0)}>Rhodes</ChoiceButton>
      <ChoiceButton active={wurli} onClick={() => void c.setNamed('Model', 1)}>Wurlitzer</ChoiceButton>
    </div>
  );
};

const RhodesMain: React.FC<LayoutProps> = (props) => (
  props.params.some((param) => param.name === 'Model') && props.valueOf('Model') >= 0.5
    ? <ReedsMain {...props} prefix="Wurli " modelSwitch={<RhodesModelSwitch c={props} />} />
    : <TinesMain {...props} modelSwitch={props.params.some((param) => param.name === 'Model') ? <RhodesModelSwitch c={props} /> : undefined} />
);

const TinesMain: React.FC<LayoutProps & { modelSwitch?: React.ReactNode }> = (props) => {
  const c = props;
  return (
    <ElectricPianoFrame
      props={props}
      modelSwitch={props.modelSwitch}
      leftBottom={(
        <div className="space-y-2">
          <span className="pi-ctl-label">Dynamics</span>
          <PS c={c} label="Velocity" name="Velocity Sensitivity" format={(v) => `${Math.round(v * 100)}%`} bare />
        </div>
      )}
      tone={(
        <div className="grid grid-cols-2 justify-items-center gap-y-3">
          <PK c={c} label="Dureza" name="Hardness" format={(v) => `${(v * 100 - 50).toFixed(1)}%`} />
          <PK c={c} label="Treble" name="Treble Boost" format={(v) => `${Math.round(v * 100 - 50)}%`} />
          <PK c={c} label="Drive" name="Overdrive" format={(v) => `${(v * 100).toFixed(1)}%`} />
          <PK c={c} label="Estéreo" name="Stereo Width" format={(v) => `${Math.round(v * 200)}%`} />
        </div>
      )}
      vibrato={(
        <div className="grid grid-cols-2 justify-items-center">
          <PK c={c} label="Rate" name="LFO Rate" format={lfoHz} />
          <PK c={c} label="Depth" name="Modulation" format={tinesModulation} />
        </div>
      )}
      bottom={(
        <>
          <PiPanel title="Tine">
            <div className={row}>
              <PK c={c} label="Decay" name="Envelope Decay" format={(v) => `${Math.round(v * 100)}%`} />
              <PK c={c} label="Release" name="Envelope Release" format={(v) => `${Math.round(v * 100)}%`} />
            </div>
          </PiPanel>
          <PiPanel title="Afinação">
            <div className={row}>
              <PK c={c} label="Fine" name="Fine Tuning" format={(v) => `${(v * 100 - 50).toFixed(1)} cents`} />
              <PK c={c} label="Detune" name="Random Tuning" format={(v) => `${(50 * v * v).toFixed(1)} cents`} />
              <PK c={c} label="Vozes" name="Polyphony" format={(v) => `${Math.round(1 + 31 * v)} vozes`} />
            </div>
          </PiPanel>
          <PiPanel title="Output">
            <div className={row}>
              <PK c={c} label="Gain" name="Gain" format={(v) => `${Math.round(v * 100)}%`} />
              <PK c={c} label="Volume" name="Volume" format={(v) => `${Math.round(v * 100)}%`} />
            </div>
          </PiPanel>
        </>
      )}
    />
  );
};

const ReedsMain: React.FC<LayoutProps & { prefix?: string; modelSwitch?: React.ReactNode }> = (props) => {
  const c = props;
  const p = props.prefix ?? '';
  return (
    <ElectricPianoFrame
      props={props}
      modelSwitch={props.modelSwitch}
      leftBottom={(
        <div className="space-y-2">
          <span className="pi-ctl-label">Ruído mecânico</span>
          <OnOff c={c} name={`${p}Noise`} />
          <PS c={c} label="Nível do ruído" name={`${p}Noise Gain`} format={(v) => `${Math.round(v * 100)}%`} bare />
        </div>
      )}
      tone={(
        <div className="grid grid-cols-2 justify-items-center gap-y-3">
          <PK c={c} label="Speaker" name={`${p}Speaker Character`} format={(v) => `${Math.round(v * 100)}%`} />
          <PK c={c} label="Hammer" name={`${p}Hammer Contact`} format={(v) => (0.5 + 1.5 * v).toFixed(2)} />
          <PK c={c} label="Damper" name={`${p}Damper`} format={(v) => (0.25 + 3.75 * v).toFixed(2)} />
          <PK c={c} label="Reed trim" name={`${p}Reed Bar Trim`} format={(v) => `${Math.round(25000 * v)} Ω`} step={0.0004} />
        </div>
      )}
      vibrato={(
        <div className={row}>
          <PK c={c} label="Tremolo" name={`${p}Tremolo Depth`} format={(v) => `${Math.round(v * 100)}%`} />
        </div>
      )}
      bottom={(
        <>
          <PiPanel title="Correções (MLP)">
            <div className="flex flex-col items-center gap-2">
              <span className="pi-ctl-label">Correções da rede</span>
              <OnOff c={c} name={`${p}MLP Corrections`} />
            </div>
          </PiPanel>
          <PiPanel title="Output">
            <div className={row}>
              <PK c={c} label="Volume" name={`${p}Volume`} format={(v) => `${Math.round(v * 100)}%`} />
            </div>
          </PiPanel>
        </>
      )}
    />
  );
};

// ---- Órgão (orgao_app.jpg) -----------------------------------------------------

/**
 * Uma drawbar: arrasto, duplo clique volta ao padrão, clique no valor para
 * digitar (0–8) e MIDI learn pelo botão direito ou pelo botão "MIDI".
 */
const OrganDrawbar: React.FC<{ c: Ctl; name: string; label: string; cap: string }> = ({ c, name, label, cap }) => {
  const raw = Math.round(c.valueOf(name) * 8);
  const fallback = c.defaultOf(name);
  const learnLookup = useContext(MidiLearnContext);
  const learn = learnLookup?.(name) ?? null;
  const reset = fallback === undefined ? undefined : () => void c.setNamed(name, fallback);
  return (
    <div className="pi-ctl flex min-w-0 flex-1 flex-col items-center gap-1.5">
      <span className="text-[13px] font-semibold" style={{ color: '#e6e6e6' }}>{label}</span>
      <div
        className="flex w-full justify-center"
        title="Duplo clique volta ao padrão · botão direito: MIDI learn"
        onDoubleClick={reset ? (event) => { event.preventDefault(); reset(); } : undefined}
        onContextMenu={learn ? (event) => {
          event.preventDefault();
          if (learn.armed) learn.cancel();
          else learn.arm();
        } : undefined}
      >
        <input
          type="range"
          min={0}
          max={8}
          step={1}
          value={raw}
          onChange={(event) => void c.setNamed(name, Number(event.target.value) / 8)}
          aria-label={label}
          className="pi-drawbar"
          style={{ '--pi-bar': cap, '--pi-fill': `${(raw / 8) * 100}%` } as React.CSSProperties}
        />
      </div>
      <KnobValue
        label={label}
        display={String(raw)}
        value={raw / 8}
        format={(v) => String(Math.round(v * 8))}
        onChange={(v) => void c.setNamed(name, Math.round(v * 8) / 8)}
      />
      {learn && <LearnButton learn={learn} label={label} skin />}
    </div>
  );
};

const OrganDrawbars: React.FC<{ c: Ctl }> = ({ c }) => (
  <div className="flex items-end justify-between gap-1.5">
    {DRAW_BARS.map(([name, label], index) => (
      <OrganDrawbar key={name} c={c} name={name} label={label} cap={DRAW_BAR_CAPS[index]} />
    ))}
  </div>
);

const OrganMain: React.FC<LayoutProps> = (props) => {
  const c = props;
  const { valueOf, setNamed } = props;
  const leslie = Math.round(valueOf(LESLIE_PARAM) * 3);
  const vibrato = Math.round(valueOf('Vibrato/Chorus') * 6);
  const overdrive = valueOf('Overdrive');
  const overdriveOn = overdrive > 0.004;
  const [overdriveLast, setOverdriveLast] = useState(0.1);
  useEffect(() => {
    if (overdriveOn) setOverdriveLast(overdrive);
  }, [overdriveOn, overdrive]);
  const percussionOn = valueOf('Percussao') > 0.5;

  return (
    <div className="grid h-full grid-cols-[minmax(0,1.6fr)_minmax(0,0.95fr)_minmax(0,0.85fr)] grid-rows-[minmax(0,1fr)_auto] gap-2.5">
      <PiPanel title="Drawbars">
        <OrganDrawbars c={c} />
      </PiPanel>

      <PiPanel title="Percussion">
        <div className="space-y-2">
          <div className="flex gap-1.5">
            <button type="button" className="pi-big-toggle" aria-pressed={percussionOn} onClick={() => void setNamed('Percussao', percussionOn ? 0 : 1)}>
              {percussionOn ? 'Ligada' : 'Desligada'}
            </button>
          </div>
          <div className="flex flex-wrap gap-1">
            <ChoiceButton active={valueOf('Volume da percussao') < 0.5} onClick={() => void setNamed('Volume da percussao', 0.3)}>Soft</ChoiceButton>
            <ChoiceButton active={valueOf('Volume da percussao') >= 0.5} onClick={() => void setNamed('Volume da percussao', 0.7)}>Normal</ChoiceButton>
            <ChoiceButton active={valueOf('Decaimento da percussao') < 0.5} onClick={() => void setNamed('Decaimento da percussao', 0.3)}>Slow</ChoiceButton>
            <ChoiceButton active={valueOf('Decaimento da percussao') >= 0.5} onClick={() => void setNamed('Decaimento da percussao', 0.7)}>Fast</ChoiceButton>
          </div>
          <div className="flex flex-wrap gap-1">
            <ChoiceButton active={valueOf('Harmonico da percussao') < 0.5} onClick={() => void setNamed('Harmonico da percussao', 0.3)}>2nd</ChoiceButton>
            <ChoiceButton active={valueOf('Harmonico da percussao') >= 0.5} onClick={() => void setNamed('Harmonico da percussao', 0.7)}>3rd</ChoiceButton>
          </div>
          <div className={row}>
            <PK c={c} label="Volume" name="Volume da percussao" format={(v) => `${Math.round(v * 100)}%`} />
            <PK c={c} label="Decay" name="Decaimento da percussao" format={(v) => `${Math.round(v * 100)}%`} />
          </div>
        </div>
      </PiPanel>

      <PiPanel title="Leslie">
        <div className="space-y-2.5">
          <div className="flex gap-1.5">
            <button type="button" className="pi-big-toggle" aria-pressed={leslie === 1} onClick={() => void setNamed(LESLIE_PARAM, 1 / 3)}>Slow</button>
            <button type="button" className="pi-big-toggle" aria-pressed={leslie === 2} onClick={() => void setNamed(LESLIE_PARAM, 2 / 3)}>Fast</button>
          </div>
          <div className="flex gap-1">
            <ChoiceButton active={leslie === 0} onClick={() => void setNamed(LESLIE_PARAM, 0)}>Parado</ChoiceButton>
            <ChoiceButton active={leslie === 3} onClick={() => void setNamed(LESLIE_PARAM, 1)}>Freio</ChoiceButton>
          </div>
          <div className="flex items-center gap-1 pt-1" style={{ borderTop: '1px solid #262628' }}>
            <span className="pi-ctl-label mr-1 mt-2">Drive</span>
            <span className="mt-2 flex gap-1">
              <ChoiceButton active={!overdriveOn} onClick={() => void setNamed('Overdrive', 0)}>Off</ChoiceButton>
              <ChoiceButton active={overdriveOn} onClick={() => { if (!overdriveOn) void setNamed('Overdrive', overdriveLast > 0.004 ? overdriveLast : 0.1); }}>On</ChoiceButton>
            </span>
          </div>
          <div className={row}>
            <PK c={c} label="Drive" name="Overdrive" format={(v) => (v <= 0.004 ? 'Off' : `${Math.round(v * 100)}%`)} />
            <PK c={c} label="Mix" name="Vazamento do rotativo" format={(v) => `${Math.round(v * 100)}%`} />
          </div>
        </div>
      </PiPanel>

      <div className="col-span-3 grid grid-cols-[minmax(0,0.75fr)_minmax(0,1.3fr)_minmax(0,0.75fr)_minmax(0,1.7fr)] gap-2.5">
        <PiPanel title="Key click">
          <div className={row}>
            <PK c={c} label="Volume" name="Key click" format={(v) => `${Math.round(v * 100)}%`} />
          </div>
        </PiPanel>
        <PiPanel title="Chorus">
          <div className="flex flex-wrap justify-center gap-1">
            <ChoiceButton active={vibrato === 0} onClick={() => void setNamed('Vibrato/Chorus', 0)}>Off</ChoiceButton>
            {['V1', 'V2', 'V3', 'C1', 'C2', 'C3'].map((name, index) => (
              <ChoiceButton key={name} active={vibrato === index + 1} onClick={() => void setNamed('Vibrato/Chorus', (index + 1) / 6)}>{name}</ChoiceButton>
            ))}
          </div>
          <p className="mt-2 text-center text-[10px]" style={{ color: '#8a8a8e' }}>V = vibrato · C = chorus</p>
        </PiPanel>
        <PiPanel title="Reverb">
          <div className={row}>
            <PK c={c} label="Mix" name="Reverb" format={(v) => `${Math.round(v * 100)}%`} />
            <PK c={c} label="Volume" name="Volume" format={(v) => `${(v * 24 - 12).toFixed(1)} dB`} />
          </div>
        </PiPanel>
        <PiHeroArt className="min-h-[150px]">
          <PiPhoto src={INSTRUMENT_PHOTOS.organ} />
        </PiHeroArt>
      </div>
    </div>
  );
};

const FilterTypeSelect: React.FC<{ label: string; name: string; c: Ctl }> = ({ label, name, c }) => (
  <label className="block text-[11px]" style={{ color: '#c4c4c6' }}>
    {label}
    <select
      aria-label={label}
      className="pi-select mt-1 w-full"
      value={Math.round(c.valueOf(name) * 8)}
      onChange={(event) => void c.setNamed(name, Number(event.target.value) / 8)}
    >
      {ORGAN_FILTER_TYPES.map((typeName, index) => (
        <option key={typeName} value={index}>{typeName}</option>
      ))}
    </select>
  </label>
);

const OrganFx: React.FC<LayoutProps> = (props) => {
  const c = props;
  const real = (min: number, max: number, digits: number, unit: string) => (v: number) => `${(min + v * (max - min)).toFixed(digits)}${unit}`;
  return (
    <div className="grid gap-2.5 lg:grid-cols-2">
      {(['A', 'B'] as const).map((band) => {
        const name = (part: string) => `EQ ${band} do rotativo: ${part}`;
        return (
          <PiPanel key={band} title={`EQ ${band} do rotativo`}>
            <FilterTypeSelect label={`EQ ${band}: tipo`} name={name('tipo')} c={c} />
            <div className={`${row} mt-3`}>
              <PK c={c} label={`EQ ${band}: freq`} name={name('frequencia')} format={real(20, 8000, 0, ' Hz')} step={0.0007} />
              <PK c={c} label={`EQ ${band}: ganho`} name={name('ganho')} format={real(-48, 48, 1, ' dB')} />
              <PK c={c} label={`EQ ${band}: Q`} name={name('Q')} format={(v) => `Q ${(0.1 + v * 5.9).toFixed(2)}`} />
            </div>
          </PiPanel>
        );
      })}
      <PiPanel title="Sobre o rotativo" className="lg:col-span-2">
        <p className="text-[11px] leading-relaxed" style={{ color: '#a5a5a8' }}>
          Mix (Leslie, na página Main) = vazamento, o som que escapa da corneta para o microfone. O EQ molda o
          sinal que vai à corneta (os dois filtros do Leslie no setBfree). Padrões = os do setBfree.
        </p>
      </PiPanel>
    </div>
  );
};

const OrganEdit: React.FC<LayoutProps> = ({ params, setNamed }) => (
  <PiPanel title="Digitar valores">
    <div className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
      {params.map((item) => {
        const isDrawbar = item.name.startsWith('Drawbar');
        const isLeslie = item.name.startsWith('Leslie');
        const isVibrato = item.name === 'Vibrato/Chorus';
        const max = isDrawbar ? 8 : isLeslie ? 3 : isVibrato ? 6 : 1;
        const stepped = isDrawbar || isLeslie || isVibrato;
        return (
          <label key={item.index} className="flex items-center justify-between gap-2 rounded px-2 py-1" style={{ background: 'rgba(255,255,255,0.03)' }}>
            <span className="truncate text-[11px]" style={{ color: '#c4c4c6' }}>{item.name}</span>
            <NumberField
              value={item.value * max}
              min={0}
              max={max}
              step={stepped ? 1 : 0.01}
              decimals={stepped ? 0 : 2}
              onChange={(value) => void setNamed(item.name, value / max)}
            />
          </label>
        );
      })}
    </div>
  </PiPanel>
);

// ---- DX10 (dx10.jpg) -----------------------------------------------------------

const EnvelopeView: React.FC<{ curves: Array<{ path: string; color: string; fill?: boolean }>; height?: number }> = ({ curves, height = 90 }) => (
  <div className="overflow-hidden rounded-lg" style={{ height, background: '#0d0d0e', border: '1px solid #262628' }}>
    <svg viewBox="0 0 100 40" preserveAspectRatio="none" className="h-full w-full" aria-hidden="true">
      {[10, 20, 30].map((y) => <path key={y} d={`M0 ${y}H100`} stroke="#1a1a1c" strokeWidth="0.4" />)}
      {[25, 50, 75].map((x) => <path key={x} d={`M${x} 0V40`} stroke="#1a1a1c" strokeWidth="0.4" />)}
      {curves.map((curve, index) => (
        <g key={index}>
          {curve.fill && <path d={`${curve.path} L 100 36 L 0 36 Z`} fill={curve.color} opacity={0.14} />}
          <path d={curve.path} fill="none" stroke={curve.color} strokeWidth={0.9} strokeLinejoin="round" strokeLinecap="round" />
        </g>
      ))}
    </svg>
  </div>
);

/** Diagrama do DX10: modulador (2) → portadora (1) → saída. */
const FmDiagram: React.FC = () => (
  <svg viewBox="0 0 140 130" className="mx-auto w-full max-w-[150px]" aria-hidden="true">
    <defs>
      <marker id="fm-arrow" viewBox="0 0 6 6" refX="5" refY="3" markerWidth="6" markerHeight="6" orient="auto">
        <path d="M0 0L6 3L0 6Z" fill="#8a8a8e" />
      </marker>
    </defs>
    <circle cx="70" cy="26" r="16" fill="rgba(224,149,74,0.18)" stroke="#e0954a" strokeWidth="1.6" />
    <text x="70" y="31" textAnchor="middle" fontSize="13" fontWeight="700" fill="#f3c492">2</text>
    <path d="M70 42 V62" stroke="#8a8a8e" strokeWidth="1.4" markerEnd="url(#fm-arrow)" />
    <circle cx="70" cy="80" r="16" fill="#1b1b1d" stroke="#8a8a8e" strokeWidth="1.6" />
    <text x="70" y="85" textAnchor="middle" fontSize="13" fontWeight="700" fill="#ececec">1</text>
    <path d="M70 96 V112 H108" stroke="#8a8a8e" strokeWidth="1.4" fill="none" markerEnd="url(#fm-arrow)" />
    <text x="92" y="30" fontSize="9" fill="#e0954a">mod</text>
    <text x="92" y="84" fontSize="9" fill="#a5a5a8">port.</text>
  </svg>
);

const DxMain: React.FC<LayoutProps> = (props) => {
  const c = props;
  const { valueOf } = props;
  const [tab, setTab] = useState('voice');
  const coarse = Math.floor(40.1 * valueOf('Coarse') ** 2);
  const fine = 0.2 * valueOf('Fine') ** 2;
  const modRows: Array<[string, string, Format]> = [
    ['Init', 'Mod Init', (v) => pct(0.25 * v * v, 1)],
    ['Dec', 'Mod Dec', (v) => dxTime(6 - 7 * v)],
    ['Sus', 'Mod Sus', (v) => pct(0.25 * v * v, 1)],
    ['Rel', 'Mod Rel', (v) => dxTime(5 - 8 * v)],
    ['Vel', 'Mod Vel', (v) => pct(v)],
    ['Thru', 'Mod Thru', (v) => pct(0.25 * v * v, 1)],
  ];
  return (
    <div className="flex h-full flex-col gap-2.5">
      <div className="grid min-h-0 flex-1 grid-cols-[190px_minmax(0,1fr)_260px] gap-2.5">
        <PiPanel title="Algorithm">
          <div className="pi-algo-number">2-OP</div>
          <div className="mt-3"><FmDiagram /></div>
          <div className="mt-2 text-center text-[11px]" style={{ color: '#a5a5a8' }}>Razão {(coarse + fine).toFixed(3)} : 1</div>
        </PiPanel>

        {tab === 'voice' ? (
          <PiPanel title="Operators">
            <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-4">
              <div className="space-y-2.5">
                <div className="text-[11px] font-semibold" style={{ color: '#e0954a' }}>2 · Modulador</div>
                {modRows.map(([label, name, format]) => (
                  <PS key={name} c={c} label={label} name={name} format={format} labelWidth={36} />
                ))}
              </div>
              <div className="flex flex-col items-center gap-3 pl-4" style={{ borderLeft: '1px solid #262628' }}>
                <span className="pi-ctl-label">Ratio</span>
                <PK c={c} label="Coarse" name="Coarse" format={(v) => `${Math.floor(40.1 * v * v)} : 1`} />
                <PK c={c} label="Fine" name="Fine" format={(v) => (0.2 * v * v).toFixed(3)} />
                <span className="pi-valuebox">{(coarse + fine).toFixed(2)}</span>
              </div>
            </div>
          </PiPanel>
        ) : (
          <PiPanel title="Afinação e timbre">
            <div className="space-y-3">
              <PS c={c} label="Oitava" name="Octave" format={(v) => `${Math.floor(6.9 * v) - 2}`} />
              <PS c={c} label="Fina" name="FineTune" format={(v) => `${(100 * (2 * v - 1)).toFixed(0)} ¢`} />
              <PS c={c} label="Waveform" name="Waveform" format={(v) => pct(v)} />
            </div>
          </PiPanel>
        )}

        <div className="flex min-h-0 flex-col gap-2.5">
          <PiPanel title="Envelope">
            <EnvelopeView
              curves={[
                { path: envelopePath({ attack: valueOf('Attack'), decay: valueOf('Decay'), sustain: 0, release: valueOf('Release') }), color: '#7fa6d6', fill: true },
                { path: envelopePath({ attack: 0.15, decay: valueOf('Mod Dec'), sustain: 0.25 * valueOf('Mod Sus'), release: valueOf('Mod Rel') }), color: '#e0954a' },
              ]}
            />
            <div className="mt-2.5 space-y-2">
              <PS c={c} label="Attack" name="Attack" format={(v) => dxTime(8 - 8 * v)} labelWidth={52} />
              <PS c={c} label="Decay" name="Decay" format={(v) => (v > 0.98 ? 'infinito' : dxTime(5 - 8 * v))} labelWidth={52} />
              <PS c={c} label="Release" name="Release" format={(v) => dxTime(5 - 5 * v)} labelWidth={52} />
            </div>
          </PiPanel>
          <PiPanel title="LFO" className="flex-1">
            <div className="space-y-2">
              <PS c={c} label="Vibrato" name="Vibrato" format={(v) => pct(v * v, 1)} labelWidth={52} />
              <PS c={c} label="Speed" name="LFO Rate" format={(v) => `${(25 * v * v).toFixed(1)} Hz`} labelWidth={52} />
            </div>
          </PiPanel>
        </div>
      </div>
      <PiTabBar tabs={[{ id: 'voice', label: 'Voice' }, { id: 'tuning', label: 'Afinação' }]} active={tab} onChange={setTab} />
    </div>
  );
};

// ---- JX10 (jx10.jpg) -----------------------------------------------------------

const JX_RANGES = ["32'", "16'", "8'", "4'", "2'"];

const JxMain: React.FC<LayoutProps> = (props) => {
  const c = props;
  const { valueOf, setNamed } = props;
  const [tab, setTab] = useState('voice');
  const mode = jxModeOf(valueOf('Mode'));
  const octave = Math.floor(4.9 * valueOf('Octave')); // 0..4 → -2..+2
  const env = (prefix: 'VCF' | 'ENV') => (
    <div className="flex justify-around">
      <PF c={c} label="A" name={`${prefix} Att`} format={(v) => `${Math.round(v * 100)}`} height={86} />
      <PF c={c} label="D" name={`${prefix} Dec`} format={(v) => `${Math.round(v * 100)}`} height={86} accent />
      <PF c={c} label="S" name={`${prefix} Sus`} format={(v) => `${Math.round(v * 100)}`} height={86} />
      <PF c={c} label="R" name={`${prefix} Rel`} format={(v) => `${Math.round(v * 100)}`} height={86} />
    </div>
  );
  return (
    <div className="flex h-full flex-col gap-2.5">
      {tab === 'voice' ? (
        <>
          <div className="grid grid-cols-[minmax(0,1.25fr)_minmax(0,0.5fr)_minmax(0,1.75fr)_minmax(0,0.5fr)] gap-2.5">
            <PiPanel title="DCO">
              <div className="space-y-2.5">
                <div className="flex items-center gap-2">
                  <span className="pi-ctl-label w-[44px]">Range</span>
                  <div className="flex flex-wrap gap-1">
                    {JX_RANGES.map((range, index) => (
                      <ChoiceButton key={range} active={octave === index} onClick={() => void setNamed('Octave', (index + 0.5) / 4.9)}>{range}</ChoiceButton>
                    ))}
                  </div>
                </div>
                <div className={row}>
                  <PK c={c} label="Mix 1:2" name="OSC Mix" format={(v) => `${Math.round(100 - 50 * v)}:${Math.round(50 * v)}`} />
                  <PK c={c} label="Tune" name="OSC Tune" format={(v) => `${Math.floor(48 * v) - 24} st`} />
                  <PK c={c} label="Fine" name="OSC Fine" format={(v) => `${(0.1 * Math.floor(Math.pow(15.876 * v - 7.938, 3))).toFixed(1)} ¢`} />
                </div>
              </div>
            </PiPanel>
            <PiPanel title="PWM">
              <div className={row}>
                <PK c={c} label="PWM / Vib" name="Vibrato" format={(v) => (v < 0.5 ? `PWM ${(100 - 200 * v).toFixed(0)}%` : `Vib ${(200 * v - 100).toFixed(0)}%`)} />
              </div>
            </PiPanel>
            <PiPanel title="VCF">
              <div className={row}>
                <PK c={c} label="Cutoff" name="VCF Freq" format={(v) => pct(v, 1)} />
                <PK c={c} label="Reso" name="VCF Reso" format={(v) => pct(v)} />
                <PK c={c} label="Env" name="VCF Env" format={(v) => `${(200 * v - 100).toFixed(1)}%`} />
                <PK c={c} label="LFO" name="VCF LFO" format={(v) => pct(v)} />
                <PK c={c} label="Velocity" name="VCF Vel" format={(v) => pctOrOff(v)} />
              </div>
            </PiPanel>
            <PiPanel title="Noise">
              <div className={row}>
                <PK c={c} label="Level" name="Noise" format={(v) => pct(v)} />
              </div>
            </PiPanel>
          </div>
          <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,0.6fr)] gap-2.5">
            <PiPanel title="ENV-1 (VCF)">{env('VCF')}</PiPanel>
            <PiPanel title="ENV-2 (VCA)">{env('ENV')}</PiPanel>
            <PiPanel title="LFO">
              <div className={row}>
                <PK c={c} label="Rate" name="LFO Rate" format={(v) => `${Math.exp(7 * v - 4).toFixed(2)} Hz`} />
              </div>
            </PiPanel>
          </div>
        </>
      ) : (
        <div className="grid min-h-0 flex-1 grid-cols-2 gap-2.5">
          <PiPanel title="Pitch">
            <div className={row}>
              <PK c={c} label="Afinação" name="Tuning" format={(v) => `${(200 * v - 100).toFixed(1)} ¢`} />
              <PK c={c} label="Glide" name="Gld Rate" format={(v) => pct(v)} />
              <PK c={c} label="Bend" name="Gld Bend" format={(v) => Math.pow(6.604 * v - 3.302, 3).toFixed(2)} />
            </div>
          </PiPanel>
          <PiPanel title="Modo de voz">
            <div className="flex flex-wrap justify-center gap-1.5">
              {JX_MODES.map((item) => (
                <ChoiceButton key={item.label} active={jxModeActive(mode, item.mode)} onClick={() => void setNamed('Mode', (item.mode + 0.5) / 7.9)}>
                  {item.label}
                </ChoiceButton>
              ))}
            </div>
          </PiPanel>
        </div>
      )}
      <PiTabBar tabs={[{ id: 'voice', label: 'Voice' }, { id: 'pitch', label: 'Pitch' }]} active={tab} onChange={setTab} />
    </div>
  );
};

// ---- Páginas e textos ----------------------------------------------------------

const ABOUT: Record<LayoutKind, { title: string; text: React.ReactNode }> = {
  piano: {
    title: 'Sobre o Preseter Piano',
    text: (
      <>
        <p>Piano de palco com cinco modelos, cada um tocado por uma biblioteca livre baixada pela Loja: cauda Salamander (Yamaha C5, Alexander Holm, CC BY 3.0), cauda Steinway (Splendid Grand, AKAI, domínio público), cauda C3 (Headroom Piano, Bengt Nilsson, CC BY 4.0), armário (LivingRoom Upright, Anders Eklöv / KeyPleezer, CC BY-SA 4.0) e elétrico de cauda (CP80, Greg Sullivan, CC BY 3.0).</p>
        <p>Timbre muda o caráter (Soft, Mid, Bright) e Toque muda a resposta ao teclado. Close é o som direto; Room e Amb são duas salas. A página FX tem EQ, compressor, modulação, delay no BPM do app e reverb, nessa ordem, todos opcionais. CC64 segura e CC7 ajusta o volume.</p>
        <p>Sem compressão nenhuma por padrão: o piano sai com toda a dinâmica e por isso mais baixo que os outros instrumentos. “Proteção de pico” (em Master) soma 8 dB e comprime só os picos.</p>
      </>
    ),
  },
  tines: {
    title: 'Sobre o Preseter Rhodes',
    text: (
      <>
        <p>Dois pianos elétricos no mesmo instrumento: o Rhodes de tines (samples e DSP do MDA ePiano, MIT) e o Wurlitzer 200A por modelagem física (OpenWurli, GPL-3.0-or-later). Escolha em Tipo ou pelos presets.</p>
        <p>CC1 (modulação) controla o tremolo/auto-pan no Rhodes e o tremolo no Wurlitzer.</p>
      </>
    ),
  },
  reeds: {
    title: 'Sobre o Preseter Wurly',
    text: <p>Wurlitzer 200A por modelagem física, base OpenWurli (GPL-3.0-or-later). CC1 (modulação) controla a profundidade do tremolo.</p>,
  },
  organ: {
    title: 'Sobre o Preseter Organ',
    text: (
      <>
        <p>Órgão tonewheel de um manual (setBfree). As drawbars controlam o manual superior; a percussão, o vibrato/chorus e o Leslie seguem o órgão original.</p>
        <p>CC1 liga e acelera o Leslie. As páginas FX e Edit têm o EQ do rotativo e a digitação de todos os valores.</p>
      </>
    ),
  },
  dx: {
    title: 'Sobre o Preseter DX10',
    text: (
      <>
        <p>FM de dois operadores, modulador e portadora, baseado no mda DX10 de Paul Kellett (MIT). Os gráficos desenham os envelopes a partir dos 16 parâmetros atuais.</p>
        <p>CC1 controla o vibrato, CC64 segura e CC7 ajusta o volume interno — para mapear esses CCs no layout, marque “Não passar adiante”.</p>
      </>
    ),
  },
  jx: {
    title: 'Sobre o Preseter JX10',
    text: (
      <>
        <p>Sintetizador analógico de dois osciladores, baseado no mda JX10 de Paul Kellett (MIT). Os 24 parâmetros são os do plugin original.</p>
        <p>CC2/CC3 abrem e fecham o filtro, CC1 controla o vibrato, CC64 segura e CC7 ajusta o volume interno — para mapear esses CCs no layout, marque “Não passar adiante”.</p>
      </>
    ),
  },
};

const PAGES: Record<LayoutKind, PiPage[]> = {
  piano: [
    { id: 'main', label: 'Main', icon: 'main' },
    { id: 'fx', label: 'FX', icon: 'fx' },
    { id: 'info', label: 'Info', icon: 'info' },
  ],
  tines: [{ id: 'main', label: 'Main', icon: 'main' }, { id: 'info', label: 'Info', icon: 'info' }],
  reeds: [{ id: 'main', label: 'Main', icon: 'main' }, { id: 'info', label: 'Info', icon: 'info' }],
  organ: [
    { id: 'main', label: 'Main', icon: 'main' },
    { id: 'fx', label: 'FX', icon: 'fx' },
    { id: 'edit', label: 'Edit', icon: 'edit' },
    { id: 'info', label: 'Info', icon: 'info' },
  ],
  dx: [{ id: 'main', label: 'Main', icon: 'main' }, { id: 'info', label: 'Info', icon: 'info' }],
  jx: [{ id: 'main', label: 'Main', icon: 'main' }, { id: 'info', label: 'Info', icon: 'info' }],
};

const MAIN: Record<LayoutKind, React.FC<LayoutProps>> = {
  piano: PianoMain,
  tines: RhodesMain,
  reeds: ReedsMain,
  organ: OrganMain,
  dx: DxMain,
  jx: JxMain,
};

/** Corpo da janela no visual novo: barra de páginas, página atual e teclado. */
export const ModernInstrumentBody: React.FC<LayoutProps> = (props) => {
  const [page, setPage] = useState('main');
  const Main = MAIN[props.kind];
  return (
    <PiShell pages={PAGES[props.kind]} page={page} onPage={setPage} onNote={props.onNote} activeNotes={props.activeNotes} wheels={props.kind !== 'piano'}>
      {page === 'main' && <Main {...props} />}
      {page === 'fx' && props.kind === 'organ' && <OrganFx {...props} />}
      {page === 'fx' && props.kind === 'piano' && <PianoFx {...props} />}
      {page === 'edit' && props.kind === 'organ' && <OrganEdit {...props} />}
      {page === 'info' && (
        <PiPanel title={ABOUT[props.kind].title} className="max-w-[720px]">
          <div className="space-y-2 text-[12px] leading-relaxed" style={{ color: '#b5b5b8' }}>{ABOUT[props.kind].text}</div>
        </PiPanel>
      )}
    </PiShell>
  );
};
