import React, { useState } from 'react';
import type { EngineParameter as EngineParam } from '@shared/engine-protocol';
import { Knob } from './native-controls';
import { INSTRUMENT_PHOTOS, PiFader, PiHSlider, PiHeroArt, PiPanel, PiPhoto, PiShell, PiTabBar, type PiPage } from './instrument-ui';
import { SYNTH2_SECTIONS, type Synth2Control } from './synth2Params';

/**
 * Synth2 no visual novo (docs/fotos/synth2.jpg): OSC 1, OSC 2, SUB, MIX e AMP
 * em cima; FILTER, ENV e LFO embaixo; o resto dos parâmetros nas abas
 * Modulação e Effects. A lógica de patches continua no Synth2Panel.
 */

interface Synth2ModernProps {
  paramOf: (name: string) => EngineParam | undefined;
  setNormalized: (name: string, value: number) => void;
  browser: React.ReactNode;
  currentName?: string;
  currentCategory?: string;
  onPrev?: () => void;
  onNext?: () => void;
  busy?: boolean;
  learnBanner?: React.ReactNode;
  onNote?: (note: number, on: boolean) => void;
  activeNotes?: Set<number>;
}

const CONTROL_BY_NAME = new Map<string, Synth2Control>(
  SYNTH2_SECTIONS.flatMap((section) => section.controls).map((control) => [control.name, control]),
);

const WAVE_PATHS: Record<string, string> = {
  sine: 'M2 10 C5 2 8 2 10 10 S15 18 18 10',
  saw: 'M2 15 L10 4 L10 15 L18 4 L18 15',
  pulse: 'M2 15 V5 H8 V15 H14 V5 H18',
  square: 'M2 15 V5 H10 V15 H18 V5',
  triangle: 'M2 14 L6 5 L10 14 L14 5 L18 14',
  tri: 'M2 14 L6 5 L10 14 L14 5 L18 14',
  noise: 'M2 10 L4 5 L5 14 L7 7 L8 12 L10 3 L11 15 L13 6 L14 12 L16 4 L18 11',
};

const WaveIcon: React.FC<{ wave: string }> = ({ wave }) => (
  <svg viewBox="0 0 20 20" className="h-[18px] w-[22px]" aria-hidden="true">
    <path d={WAVE_PATHS[wave.toLowerCase()] ?? WAVE_PATHS.sine} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" />
  </svg>
);

export const Synth2Modern: React.FC<Synth2ModernProps> = ({ paramOf, setNormalized, browser, currentName, currentCategory, onPrev, onNext, busy, learnBanner, onNote, activeNotes }) => {
  const [page, setPage] = useState('main');
  const [tab, setTab] = useState('main');

  const real = (control: Synth2Control | undefined, position: number) => {
    const [min, max] = control?.range ?? [0, 127];
    return min + position * (max - min);
  };

  /** Knob de um parâmetro do Synth2 (texto do motor; digitação na faixa do parâmetro). */
  const K = (name: string, label?: string) => {
    const param = paramOf(name);
    if (!param) return null;
    const control = CONTROL_BY_NAME.get(name);
    return (
      <Knob
        key={name}
        label={label ?? control?.label ?? name}
        learnKey={name}
        value={param.value}
        display={param.text || `${real(control, param.value).toFixed(0)}`}
        format={(position) => `${real(control, position).toFixed(0)}`}
        onChange={(next) => setNormalized(name, next)}
        onReset={() => setNormalized(name, param.defaultValue)}
      />
    );
  };

  const F = (name: string, label: string, accent = false) => {
    const param = paramOf(name);
    if (!param) return null;
    const control = CONTROL_BY_NAME.get(name);
    return (
      <PiFader
        key={name}
        label={label}
        learnKey={name}
        value={param.value}
        display={param.text || `${real(control, param.value).toFixed(0)}`}
        format={(position) => `${real(control, position).toFixed(0)}`}
        height={78}
        accent={accent}
        onChange={(next) => setNormalized(name, next)}
        onReset={() => setNormalized(name, param.defaultValue)}
      />
    );
  };

  const S = (name: string, label: string) => {
    const param = paramOf(name);
    if (!param) return null;
    const control = CONTROL_BY_NAME.get(name);
    return (
      <PiHSlider
        key={name}
        label={label}
        learnKey={name}
        value={param.value}
        display={param.text || `${real(control, param.value).toFixed(0)}`}
        format={(position) => `${real(control, position).toFixed(0)}`}
        labelWidth={46}
        onChange={(next) => setNormalized(name, next)}
        onReset={() => setNormalized(name, param.defaultValue)}
      />
    );
  };

  /** Escolha por botões (com ícone de onda quando `waves`). */
  const Choice = (name: string, label: string, waves = false) => {
    const param = paramOf(name);
    const control = CONTROL_BY_NAME.get(name);
    if (!param || !control?.choices) return null;
    const choices = control.choices;
    const active = Math.round(param.value * (choices.length - 1));
    return (
      <div key={name} className="flex items-center gap-2">
        <span className="pi-ctl-label w-[46px] flex-none">{label}</span>
        <div className="flex flex-wrap gap-1" role="group" aria-label={`${label} (${name})`}>
          {choices.map((choice, position) => (
            <button
              key={`${choice}-${position}`}
              type="button"
              className="pi-seg flex items-center justify-center"
              aria-pressed={active === position}
              aria-label={choice}
              title={choice}
              onClick={() => setNormalized(name, choices.length > 1 ? position / (choices.length - 1) : 0)}
            >
              {waves ? <WaveIcon wave={choice} /> : choice}
            </button>
          ))}
        </div>
      </div>
    );
  };

  const Toggle = (name: string, label: string) => {
    const param = paramOf(name);
    if (!param) return null;
    const on = param.value >= 0.5;
    return (
      <button key={name} type="button" className="pi-seg" aria-pressed={on} onClick={() => setNormalized(name, on ? 0 : 1)}>
        {label}
      </button>
    );
  };

  /** Seção inteira de SYNTH2_SECTIONS, com os mesmos controles do painel clássico. */
  const Section = (title: string, heading?: string) => {
    const section = SYNTH2_SECTIONS.find((item) => item.title === title);
    if (!section) return null;
    const toggles = section.controls.filter((control) => control.kind === 'toggle');
    const choices = section.controls.filter((control) => control.kind === 'choice');
    const knobs = section.controls.filter((control) => control.kind === 'knob');
    return (
      <PiPanel key={title} title={heading ?? title}>
        {(toggles.length > 0 || choices.length > 0) && (
          <div className="mb-3 space-y-2">
            {toggles.length > 0 && <div className="flex flex-wrap gap-1">{toggles.map((control) => Toggle(control.name, control.label))}</div>}
            {choices.map((control) => Choice(control.name, control.label))}
          </div>
        )}
        <div className="flex flex-wrap items-start justify-around gap-x-2 gap-y-3">
          {knobs.map((control) => K(control.name, control.label))}
        </div>
      </PiPanel>
    );
  };

  const filterType = paramOf('filter type');
  const filterChoices = CONTROL_BY_NAME.get('filter type')?.choices ?? [];

  const mainTab = (
    <div className="flex h-full flex-col gap-2.5">
      <div className="grid grid-cols-[minmax(0,1.25fr)_minmax(0,1.15fr)_minmax(0,0.95fr)_minmax(0,0.95fr)_minmax(0,0.7fr)] gap-2.5">
        <PiPanel title="OSC 1">
          <div className="space-y-2.5">
            {Choice('osc1 shape', 'Wave', true)}
            <div className="flex flex-wrap justify-around gap-2">{K('osc key shift', 'Octave')}{K('osc pulse width', 'PW')}{K('osc1 FM', 'FM')}</div>
          </div>
        </PiPanel>
        <PiPanel title="OSC 2">
          <div className="space-y-2.5">
            {Choice('osc2 shape', 'Wave', true)}
            <div className="flex flex-wrap justify-around gap-2">{K('osc2 pitch', 'Semitone')}{K('osc2 fine tune', 'Fine')}</div>
            <div className="flex flex-wrap justify-center gap-1">{Toggle('osc2 kbd track', 'Kbd')}{Toggle('osc2 sync', 'Sync')}{Toggle('osc2 ring modulation', 'Ring')}</div>
          </div>
        </PiPanel>
        <PiPanel title="SUB">
          <div className="space-y-2.5">
            {Choice('osc1 sub shape', 'Wave', true)}
            {Choice('osc1 sub octave', 'Oct.')}
          </div>
        </PiPanel>
        <PiPanel title="MIX">
          <div className="space-y-3">
            {S('osc mix', 'Osc 1↔2')}
            {S('osc1 sub gain', 'Sub')}
            {S('volume', 'Volume')}
          </div>
        </PiPanel>
        <PiPanel title="AMP">
          <div className="flex flex-col items-center gap-3">{K('amp gain', 'Gain')}{K('amp velocity sens', 'Velocity')}</div>
        </PiPanel>
      </div>
      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,1.1fr)] gap-2.5">
        <PiPanel title="Filter">
          <div className="flex items-start gap-4">
            <label className="flex flex-none flex-col gap-1.5">
              <span className="pi-ctl-label">Type</span>
              <select
                aria-label="Tipo do filtro"
                className="pi-select !min-w-[120px]"
                value={filterType ? Math.round(filterType.value * (filterChoices.length - 1)) : 0}
                onChange={(event) => setNormalized('filter type', filterChoices.length > 1 ? Number(event.target.value) / (filterChoices.length - 1) : 0)}
              >
                {filterChoices.map((choice, index) => <option key={choice} value={index}>{choice}</option>)}
              </select>
              <span className="mt-1 flex gap-1">{Toggle('filter velocity switch', 'Velocity')}</span>
            </label>
            <div className="flex flex-1 flex-wrap justify-around gap-2">
              {K('filter freq', 'Cutoff')}{K('filter resonance', 'Resonance')}{K('filter kbd track', 'Key Track')}{K('filter amount', 'Env')}{K('filter saturation', 'Drive')}
            </div>
          </div>
        </PiPanel>
        <PiPanel title="ENV">
          <div className="flex justify-around">
            {F('amp attack', 'A')}{F('amp decay', 'D', true)}{F('amp sustain', 'S')}{F('amp release', 'R')}
          </div>
        </PiPanel>
        <PiPanel title="LFO">
          <div className="space-y-2.5">
            <div className="flex justify-around">{K('lfo1 speed', 'Rate')}{K('lfo1 depth', 'Depth')}</div>
            {Choice('lfo1 type', 'Wave')}
          </div>
        </PiPanel>
      </div>
    </div>
  );

  const modTab = (
    <div className="grid gap-2.5 lg:grid-cols-2 xl:grid-cols-3">
      <PiPanel title="Filter EG">
        <div className="flex justify-around">
          {F('filter attack', 'A')}{F('filter decay', 'D', true)}{F('filter sustain', 'S')}{F('filter release', 'R')}
        </div>
      </PiPanel>
      {Section('LFO 1')}
      {Section('LFO 2')}
      {Section('MOD ENV', 'Mod Env')}
      {Section('UNISON', 'Unison')}
      {Section('OSC 1', 'OSC 1 · detalhes')}
      {Section('PLAY', 'Play')}
      {Section('WHEEL', 'Wheel')}
      {Section('VOZES', 'Vozes')}
    </div>
  );

  const fxTab = (
    <div className="grid gap-2.5 lg:grid-cols-2 xl:grid-cols-3">
      {Section('CHORUS', 'Chorus')}
      {Section('DELAY', 'Delay')}
      {Section('EQUALIZER', 'Equalizer')}
      {Section('EFFECT', 'Effect')}
      {Section('ARPEGGIATOR', 'Arpeggiator')}
      {Section('CTRL ASSIGN', 'Ctrl assign')}
    </div>
  );

  const pages: PiPage[] = [
    { id: 'main', label: 'Main', icon: 'main' },
    { id: 'patches', label: 'Patches', icon: 'list' },
    { id: 'info', label: 'Info', icon: 'info' },
  ];

  return (
    <PiShell pages={pages} page={page} onPage={setPage} onNote={onNote} activeNotes={activeNotes}>
      <div className="flex h-full min-h-0 flex-col">
      {learnBanner}
      {onPrev && onNext && (
        <div className="mb-2 flex items-center gap-2 px-1">
          <button type="button" className="pi-seg" aria-label="Patch anterior" title="Patch anterior" disabled={busy} onClick={onPrev}>◀</button>
          <button type="button" className="pi-seg" aria-label="Próximo patch" title="Próximo patch" disabled={busy} onClick={onNext}>▶</button>
          <span className="ml-2 min-w-0 truncate text-[14px] font-semibold" style={{ color: '#ececee' }}>{currentName}</span>
          {currentCategory && <span className="pi-note">{currentCategory}</span>}
        </div>
      )}
      {page === 'main' && (
        <div className="flex min-h-0 flex-1 flex-col gap-2.5">
          <div className="min-h-0 flex-1 overflow-auto">
            {tab === 'main' ? mainTab : tab === 'mod' ? modTab : fxTab}
          </div>
          <PiTabBar
            tabs={[{ id: 'main', label: 'Main' }, { id: 'mod', label: 'Modulação' }, { id: 'fx', label: 'Effects' }]}
            active={tab}
            onChange={setTab}
          />
        </div>
      )}
      {page === 'patches' && (
        <div className="flex min-h-0 flex-1 gap-2.5">
          <div className="pi-synth2-browser min-h-0 w-[420px] max-w-[45%] shrink-0 overflow-auto">{browser}</div>
          <PiHeroArt className="min-h-[240px] min-w-0 flex-1">
            <PiPhoto src={INSTRUMENT_PHOTOS.synth2} />
          </PiHeroArt>
        </div>
      )}
      {page === 'info' && (
        <PiPanel title="Sobre o Preseter Synth2" className="max-w-[720px]">
          <p className="text-[12px] leading-relaxed" style={{ color: '#b5b5b8' }}>
            Motor: Oxo Synth2 — François Chabloz (chab), sl23, Eufex — MIT. Recriação do Synth1 de Daichi
            Laboratory (sem código nem arte do original). O arpejador interno do Synth2 é independente do
            arp do layer: use só um dos dois. O CTRL ASSIGN interno continua disponível para compatibilidade
            com patches .sy1. Botão direito em qualquer controle aprende um CC.
          </p>
        </PiPanel>
      )}
      </div>
    </PiShell>
  );
};
