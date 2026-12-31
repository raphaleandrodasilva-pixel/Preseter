import React, { useContext, useEffect, useRef, useState } from 'react';
import { useAppContext } from '../../context/AppContext';
import { KnobValue, LearnButton, useKnobInteraction } from './native-controls';
import { MidiLearnContext } from './midi-learn';
import { Wheel } from '../stage/KeyboardControl';
import { useMidiWheels } from '../../hooks/useMidiWheels';
import pianoPhoto from '../../assets/instruments/piano.jpg';
import electricPianoPhoto from '../../assets/instruments/electric-piano.jpg';
import organPhoto from '../../assets/instruments/organ.jpg';
import pianoC5Photo from '../../assets/instruments/piano-c5.jpg';
import pianoC3Photo from '../../assets/instruments/piano-c3.jpg';
import pianoUprightPhoto from '../../assets/instruments/piano-upright.jpg';
import drumsPhoto from '../../assets/instruments/drums.jpg';
import synth2Photo from '../../assets/instruments/synth2.jpg';

/** Fotos dos instrumentos (recortadas de docs/Virtual Instrument Plugin Showcase.png). */
export const INSTRUMENT_PHOTOS = {
  piano: pianoPhoto,
  pianoC5: pianoC5Photo,
  pianoC3: pianoC3Photo,
  pianoUpright: pianoUprightPhoto,
  electricPiano: electricPianoPhoto,
  organ: organPhoto,
  drums: drumsPhoto,
  synth2: synth2Photo,
} as const;

/** Foto de cada modelo do Preseter Piano (mesma ordem do parâmetro "Piano Model"). */
export const PIANO_MODEL_PHOTOS = [
  pianoPhoto,
  pianoC5Photo,
  pianoC3Photo,
  pianoUprightPhoto,
] as const;

/** Foto do instrumento cobrindo o quadro, com vinheta escura nas bordas. */
export const PiPhoto: React.FC<{ src: string; position?: string }> = ({ src, position = '50% 50%' }) => (
  <>
    <img src={src} alt="" aria-hidden="true" draggable={false} className="absolute inset-0 h-full w-full select-none object-cover" style={{ objectPosition: position }} />
    <div className="pi-photo-vignette absolute inset-0" />
  </>
);

/**
 * Peças do visual novo das janelas dos instrumentos
 * (docs/Preseter_Instrumentos_UI.md). Só aparecem com o tema 'modern';
 * o tema clássico continua com o cabeçalho e o rodapé de antes.
 */

/** Medidor de nível (verde) do layer, alimentado pelo mixState do motor. */
export const PiLevelMeter: React.FC<{ layerId: string }> = ({ layerId }) => {
  const { mixState } = useAppContext();
  const peakDb = mixState?.layers.find((item) => item.layerId === layerId)?.peakDb ?? -120;
  // -60 dB → vazio, 0 dB → cheio.
  const fill = Math.max(0, Math.min(1, (peakDb + 60) / 60));
  return (
    <span className="flex items-center gap-2" title={peakDb > -119 ? `Pico ${peakDb.toFixed(1)} dB` : 'Sem sinal'}>
      <span className="text-[9px] font-semibold uppercase tracking-[0.14em]">Nível</span>
      <span className="pi-meter" role="meter" aria-label="Nível do instrumento" aria-valuemin={-60} aria-valuemax={0} aria-valuenow={Math.round(Math.max(-60, peakDb))}>
        <span style={{ width: `${Math.round(fill * 100)}%` }} />
      </span>
    </span>
  );
};

/** Barra de vozes em uso (ciano). */
export const PiVoices: React.FC<{ active: number | null; max: number; label?: string }> = ({ active, max, label }) => {
  const ratio = max > 0 && active !== null ? Math.max(0, Math.min(1, active / max)) : 0;
  return (
    <span className="flex items-center gap-2">
      <span className="text-[9px] font-semibold uppercase tracking-[0.14em]">Vozes</span>
      <span className="pi-voices-bar"><span style={{ width: `${Math.round(ratio * 100)}%` }} /></span>
      <span style={{ color: '#B7BECA' }}>{label ?? `${active ?? 0} / ${max}`}</span>
    </span>
  );
};

/** Marca "P · PRESETER" do canto esquerdo do cabeçalho. */
export const PiBrand: React.FC = () => (
  <span className="pi-brand flex items-center gap-2">
    <span className="pi-brand-mark" aria-hidden="true">P</span>
    PRESETER
  </span>
);

/** Ilustração vetorial de um teclado (piano e pianos elétricos). */
export const PiKeysArt: React.FC<{ tone?: 'piano' | 'tines' | 'reeds' }> = ({ tone = 'piano' }) => {
  const body = tone === 'piano' ? '#15171c' : tone === 'tines' ? '#1c1a19' : '#1d1b17';
  const whites = Array.from({ length: 21 }, (_, index) => index);
  const blackPattern = [1, 1, 0, 1, 1, 1, 0];
  return (
    <svg viewBox="0 0 220 64" className="h-full w-full" aria-hidden="true" preserveAspectRatio="xMidYMid meet">
      <defs>
        <linearGradient id={`pi-body-${tone}`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#2a2e36" />
          <stop offset="1" stopColor={body} />
        </linearGradient>
        <linearGradient id="pi-white" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#e9ecf1" />
          <stop offset="1" stopColor="#c9ced6" />
        </linearGradient>
      </defs>
      <rect x="4" y="6" width="212" height="54" rx="6" fill={`url(#pi-body-${tone})`} stroke="#2f3540" />
      <rect x="10" y="12" width="200" height="6" rx="2" fill="#0d0f13" />
      <rect x="10" y="12" width="60" height="2" rx="1" fill="#2f7bff" opacity="0.8" />
      {whites.map((index) => (
        <rect key={`w${index}`} x={10 + index * (200 / 21)} y="22" width={200 / 21 - 0.8} height="34" rx="1.2" fill="url(#pi-white)" />
      ))}
      {whites.slice(0, 20).map((index) => blackPattern[index % 7] ? (
        <rect key={`b${index}`} x={10 + (index + 1) * (200 / 21) - 2.9} y="22" width="5.4" height="20" rx="1" fill="#0b0c0f" />
      ) : null)}
    </svg>
  );
};

/** Painel com título no estilo das referências (título pequeno em caixa alta). */
export const PiPanel: React.FC<{
  title?: string;
  tone?: 'mod' | 'cyan' | 'muted';
  className?: string;
  style?: React.CSSProperties;
  right?: React.ReactNode;
  children: React.ReactNode;
}> = ({ title, tone, className, style, right, children }) => (
  <section className={`pi-panel ${className ?? ''}`} data-tone={tone} style={style}>
    {(title || right) && (
      <div className="pi-panel-head">
        {title && <span className="pi-panel-title">{title}</span>}
        {right && <span className="ml-auto">{right}</span>}
      </div>
    )}
    {children}
  </section>
);

export interface PiPage {
  id: string;
  label: string;
  icon: 'main' | 'fx' | 'edit' | 'info' | 'list' | 'mod';
}

const RailIcon: React.FC<{ icon: PiPage['icon'] }> = ({ icon }) => {
  const common = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  return (
    <svg viewBox="0 0 20 20" className="h-[17px] w-[17px]" aria-hidden="true">
      {icon === 'main' && (
        <>
          <path d="M5 3v14M10 3v14M15 3v14" {...common} opacity="0.45" />
          <rect x="3" y="11" width="4" height="3" rx="1" {...common} />
          <rect x="8" y="5" width="4" height="3" rx="1" {...common} />
          <rect x="13" y="9" width="4" height="3" rx="1" {...common} />
        </>
      )}
      {icon === 'fx' && <path d="M2 10c2-6 4-6 6 0s4 6 6 0 3-4 4-2" {...common} />}
      {icon === 'mod' && <path d="M3 13c2.5 0 2.5-6 5-6s2.5 6 5 6 2.5-6 4-6" {...common} />}
      {icon === 'edit' && (
        <>
          <path d="M4 6h12M4 10h12M4 14h7" {...common} />
          <circle cx="15" cy="14" r="1.6" {...common} />
        </>
      )}
      {icon === 'list' && <path d="M4 5h12M4 10h12M4 15h12" {...common} />}
      {icon === 'info' && (
        <>
          <circle cx="10" cy="10" r="7" {...common} />
          <path d="M10 9v5M10 6.2v.1" {...common} />
        </>
      )}
    </svg>
  );
};

/** Barra lateral com as páginas do instrumento (Main / FX / Edit...). */
export const PiRail: React.FC<{ pages: PiPage[]; active: string; onChange: (id: string) => void }> = ({ pages, active, onChange }) => (
  <nav className="pi-rail" aria-label="Páginas do instrumento">
    {pages.map((page) => (
      <button
        key={page.id}
        type="button"
        className="pi-rail-btn"
        aria-pressed={active === page.id}
        aria-label={page.label}
        title={page.label}
        onClick={() => onChange(page.id)}
      >
        <RailIcon icon={page.icon} />
        <span>{page.label}</span>
      </button>
    ))}
  </nav>
);

/**
 * Fader vertical (envelopes, microfones): arrasto vertical, roda do mouse,
 * setas, duplo clique volta ao padrão, clique no valor para digitar e MIDI
 * learn pelo botão direito — o mesmo comportamento dos knobs.
 */
export const PiFader: React.FC<{
  label: string;
  value: number;
  display: string;
  format?: (normalized: number) => string;
  onChange: (value: number) => void;
  onReset?: () => void;
  learnKey?: string;
  height?: number;
  step?: number;
  accent?: boolean;
}> = ({ label, value, display, format, onChange, onReset, learnKey, height = 92, step = 0.01, accent = false }) => {
  const interaction = useKnobInteraction(value, onChange, step);
  const learnLookup = useContext(MidiLearnContext);
  const learn = learnLookup?.(learnKey ?? label) ?? null;
  const clamped = Math.max(0, Math.min(1, value));
  return (
    <div className="pi-ctl flex min-w-[44px] flex-col items-center gap-1">
      <span className="pi-ctl-label max-w-[64px] truncate text-center" title={label}>{label}</span>
      <div
        ref={interaction.containerRef}
        className="pi-fader relative cursor-ns-resize touch-none select-none"
        data-accent={accent ? 'true' : undefined}
        style={{ height }}
        title={onReset ? 'Arraste para cima/baixo · duplo clique volta ao padrão' : 'Arraste para cima/baixo'}
        onPointerDown={interaction.onPointerDown}
        onPointerMove={interaction.onPointerMove}
        onPointerUp={interaction.onPointerUp}
        onPointerCancel={interaction.onPointerUp}
        onContextMenu={learn ? (event) => {
          event.preventDefault();
          if (learn.armed) learn.cancel();
          else learn.arm();
        } : undefined}
        onDoubleClick={onReset ? (event) => { event.preventDefault(); onReset(); } : undefined}
      >
        <div className="pi-fader-track" />
        <div className="pi-fader-fill" style={{ height: `${clamped * 100}%` }} />
        <div className="pi-fader-cap" style={{ bottom: `calc(${clamped * 100}% - 6px)` }} />
        <input
          ref={interaction.inputRef}
          type="range"
          min={0}
          max={1}
          step={0.001}
          value={value}
          onChange={(event) => onChange(Number(event.target.value))}
          aria-label={label}
          className="pointer-events-none absolute inset-0 h-full w-full opacity-0"
        />
      </div>
      <KnobValue label={label} display={display} value={value} format={format} onChange={onChange} />
      {learn && <LearnButton learn={learn} label={label} skin />}
    </div>
  );
};

/** Moldura da ilustração com legenda no canto. */
export const PiHeroArt: React.FC<{ caption?: string; sub?: string; children: React.ReactNode; className?: string }> = ({ caption, sub, children, className }) => (
  <div className={`pi-hero-art ${className ?? ''}`}>
    {children}
    {(caption || sub) && (
      <div className="pi-hero-caption">
        {caption && <div className="pi-hero-caption-main">{caption}</div>}
        {sub && <div className="pi-hero-caption-sub">{sub}</div>}
      </div>
    )}
  </div>
);

/** Abas (Performance / Tone / Details...). */
export const PiTabBar: React.FC<{
  tabs: Array<{ id: string; label: string }>;
  active: string;
  onChange: (id: string) => void;
  className?: string;
}> = ({ tabs, active, onChange, className }) => (
  <div className={`pi-tabbar ${className ?? ''}`} role="tablist">
    {tabs.map((tab) => (
      <button
        key={tab.id}
        type="button"
        role="tab"
        aria-selected={active === tab.id}
        className="pi-tabbar-btn"
        onClick={() => onChange(tab.id)}
      >
        {tab.label}
      </button>
    ))}
  </div>
);

/**
 * Slider horizontal: clique/arrasto na trilha, roda do mouse, setas, duplo
 * clique volta ao padrão, clique no valor para digitar e MIDI learn pelo
 * botão direito.
 */
export const PiHSlider: React.FC<{
  label: string;
  value: number;
  display: string;
  format?: (normalized: number) => string;
  onChange: (value: number) => void;
  onReset?: () => void;
  learnKey?: string;
  /** 'row' = rótulo à esquerda, slider e valor à direita; 'bare' = só a trilha. */
  layout?: 'row' | 'bare';
  labelWidth?: number;
  step?: number;
}> = ({ label, value, display, format, onChange, onReset, learnKey, layout = 'row', labelWidth = 70, step = 0.01 }) => {
  const learnLookup = useContext(MidiLearnContext);
  const learn = learnLookup?.(learnKey ?? label) ?? null;
  const trackRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const draggingRef = useRef(false);
  const onChangeRef = useRef(onChange);
  const valueRef = useRef(value);
  onChangeRef.current = onChange;
  valueRef.current = value;
  const clamped = Math.max(0, Math.min(1, value));

  useEffect(() => {
    const element = trackRef.current;
    if (!element) return undefined;
    const onWheel = (event: WheelEvent) => {
      if (event.ctrlKey || event.metaKey || (event.deltaY === 0 && event.deltaX === 0)) return;
      event.preventDefault();
      const delta = step * (event.shiftKey ? 0.2 : 1);
      const direction = (event.deltaY || -event.deltaX) < 0 ? 1 : -1;
      onChangeRef.current(Math.max(0, Math.min(1, valueRef.current + delta * direction)));
    };
    element.addEventListener('wheel', onWheel, { passive: false });
    return () => element.removeEventListener('wheel', onWheel);
  }, [step]);

  const fromPointer = (clientX: number) => {
    const rect = trackRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return;
    onChangeRef.current(Math.max(0, Math.min(1, (clientX - rect.left) / rect.width)));
  };

  const track = (
    <div
      ref={trackRef}
      className="pi-hslider min-w-[60px] flex-1"
      title={onReset ? 'Clique/arraste · duplo clique volta ao padrão' : 'Clique/arraste'}
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        inputRef.current?.focus({ preventScroll: true });
        event.currentTarget.setPointerCapture?.(event.pointerId);
        draggingRef.current = true;
        fromPointer(event.clientX);
      }}
      onPointerMove={(event) => { if (draggingRef.current) fromPointer(event.clientX); }}
      onPointerUp={() => { draggingRef.current = false; }}
      onPointerCancel={() => { draggingRef.current = false; }}
      onDoubleClick={onReset ? (event) => { event.preventDefault(); onReset(); } : undefined}
      onContextMenu={learn ? (event) => {
        event.preventDefault();
        if (learn.armed) learn.cancel();
        else learn.arm();
      } : undefined}
    >
      <div className="pi-hslider-track" />
      <div className="pi-hslider-fill" style={{ width: `${clamped * 100}%` }} />
      <div className="pi-hslider-thumb" style={{ left: `${clamped * 100}%` }} />
      <input
        ref={inputRef}
        type="range"
        min={0}
        max={1}
        step={0.001}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        aria-label={label}
        className="pointer-events-none absolute inset-0 h-full w-full opacity-0"
      />
    </div>
  );

  if (layout === 'bare') {
    return (
      <div className="pi-ctl flex min-w-0 flex-1 items-center gap-2">
        {track}
        <span className="min-w-[44px] text-right"><KnobValue label={label} display={display} value={value} format={format} onChange={onChange} /></span>
        {learn && <LearnButton learn={learn} label={label} skin />}
      </div>
    );
  }
  return (
    <div className="pi-ctl flex min-w-0 items-center gap-2">
      <span className="pi-ctl-label truncate" style={{ width: labelWidth, flex: 'none' }} title={label}>{label}</span>
      {track}
      <span className="min-w-[48px] text-right"><KnobValue label={label} display={display} value={value} format={format} onChange={onChange} /></span>
      {learn && <LearnButton learn={learn} label={label} skin />}
    </div>
  );
};

const KEY_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const isBlack = (note: number) => [1, 3, 6, 8, 10].includes(note % 12);
const keyName = (note: number) => `${KEY_NAMES[note % 12]}${Math.floor(note / 12) - 1}`;

/**
 * Teclado tocável do rodapé: clique e segure para tocar. Mostra também as
 * notas que chegam do controlador (activeNotes).
 */
export const PiKeyboard: React.FC<{
  low?: number;
  high?: number;
  height?: number;
  activeNotes?: Set<number>;
  onNote: (note: number, on: boolean) => void;
  label?: string;
}> = ({ low = 36, high = 96, height, activeNotes, onNote, label = 'Teclado' }) => {
  const [pressed, setPressed] = useState<Set<number>>(() => new Set());
  const pressedRef = useRef<Set<number>>(new Set());
  const onNoteRef = useRef(onNote);
  onNoteRef.current = onNote;

  const whites: number[] = [];
  for (let note = low; note <= high; note += 1) if (!isBlack(note)) whites.push(note);
  const whiteWidth = 100 / whites.length;
  const blackWidth = whiteWidth * 0.6;

  const update = (next: Set<number>) => {
    pressedRef.current = next;
    setPressed(next);
  };
  const press = (note: number, event: React.PointerEvent<HTMLButtonElement>) => {
    event.preventDefault();
    event.currentTarget.setPointerCapture?.(event.pointerId);
    if (pressedRef.current.has(note)) return;
    update(new Set(pressedRef.current).add(note));
    onNoteRef.current(note, true);
  };
  const release = (note: number) => {
    if (!pressedRef.current.has(note)) return;
    const next = new Set(pressedRef.current);
    next.delete(note);
    update(next);
    onNoteRef.current(note, false);
  };
  // Fechar a janela com uma tecla presa não deixa nota pendurada.
  useEffect(() => () => {
    for (const note of pressedRef.current) onNoteRef.current(note, false);
  }, []);

  const on = (note: number) => pressed.has(note) || Boolean(activeNotes?.has(note));
  const handlers = (note: number) => ({
    onPointerDown: (event: React.PointerEvent<HTMLButtonElement>) => press(note, event),
    onPointerUp: () => release(note),
    onPointerCancel: () => release(note),
    onLostPointerCapture: () => release(note),
  });

  return (
    <div className="pi-keyboard" style={height ? { height } : undefined} role="group" aria-label={label}>
      {whites.map((note, index) => (
        <button
          key={note}
          type="button"
          tabIndex={-1}
          aria-label={keyName(note)}
          className="pi-key-white"
          data-on={on(note) ? 'true' : undefined}
          style={{ left: `${index * whiteWidth}%`, width: `${whiteWidth}%` }}
          {...handlers(note)}
        >
          {note % 12 === 0 && <span className="pi-key-label">{keyName(note)}</span>}
        </button>
      ))}
      {Array.from({ length: high - low + 1 }, (_, offset) => low + offset).filter(isBlack).map((note) => {
        const before = whites.filter((white) => white < note).length;
        return (
          <button
            key={note}
            type="button"
            tabIndex={-1}
            aria-label={keyName(note)}
            className="pi-key-black"
            data-on={on(note) ? 'true' : undefined}
            style={{ left: `${before * whiteWidth - blackWidth / 2}%`, width: `${blackWidth}%` }}
            {...handlers(note)}
          />
        );
      })}
    </div>
  );
};

/**
 * Rodas de pitch bend (volta ao centro) e modulação (CC1) ao lado do teclado.
 * Mandam no canal do patch e acompanham as rodas do teclado MIDI.
 */
export const PiWheels: React.FC = () => {
  const { sendMidiMessage, currentPreset } = useAppContext();
  const [pitch, setPitch] = useState(0);
  const [modulation, setModulation] = useState(0);
  useMidiWheels(setPitch, setModulation);
  const channel = (currentPreset?.midiChannel ?? 0) & 0x0f;
  const sendPitch = (value: number) => {
    setPitch(value);
    const raw = Math.max(0, Math.min(16383, Math.round(8192 + value * (value >= 0 ? 8191 : 8192))));
    void sendMidiMessage([0xe0 | channel, raw & 0x7f, (raw >> 7) & 0x7f]);
  };
  const sendModulation = (value: number) => {
    setModulation(value);
    void sendMidiMessage([0xb0 | channel, 1, Math.round(value * 127)]);
  };
  return (
    <div className="pi-wheels flex shrink-0 items-center gap-1.5" role="group" aria-label="Rodas">
      <Wheel label="Pitch bend" value={pitch} springy compact showLabel={false} onChange={sendPitch} onRelease={() => sendPitch(0)} />
      <Wheel label="Modulação (CC1)" value={modulation} springy={false} compact showLabel={false} onChange={sendModulation} />
    </div>
  );
};

/**
 * Moldura dos instrumentos no visual novo: barra de páginas à esquerda,
 * conteúdo e teclado tocável embaixo (como nas referências de docs/fotos).
 */
export const PiShell: React.FC<{
  pages: PiPage[];
  page: string;
  onPage: (id: string) => void;
  onNote?: (note: number, on: boolean) => void;
  activeNotes?: Set<number>;
  children: React.ReactNode;
  /** Sem rolagem no conteúdo (o painel cuida da própria rolagem). */
  fixed?: boolean;
  /** Rodas de pitch/modulação ao lado do teclado (o Piano e o Drums não têm). */
  wheels?: boolean;
}> = ({ pages, page, onPage, onNote, activeNotes, children, fixed = false, wheels = true }) => (
  <div className="flex h-full min-h-0">
    <PiRail pages={pages} active={page} onChange={onPage} />
    <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-2.5 p-3">
      <div className={`min-h-0 flex-1 ${fixed ? 'overflow-hidden' : 'overflow-auto'}`}>{children}</div>
      {onNote && (
        <div className="flex items-center gap-2">
          {wheels && <PiWheels />}
          <div className="min-w-0 flex-1">
            <PiKeyboard onNote={onNote} activeNotes={activeNotes} label="Teclado do instrumento" />
          </div>
        </div>
      )}
    </div>
  </div>
);
