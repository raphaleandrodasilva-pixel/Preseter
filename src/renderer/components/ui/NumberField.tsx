import React, { useEffect, useRef, useState } from 'react';

interface NumberFieldProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'min' | 'max' | 'type' | 'onChange' | 'step'> {
  value: number;
  min?: number;
  max?: number;
  /** Aceito por compatibilidade com o input numérico; a digitação é livre. */
  step?: number | string;
  onCommit: (value: number) => void;
  /**
   * Aplica enquanto digita: cada valor válido dentro de min..max já vale (sem
   * esperar Enter/blur), e ↑ ↓ somam 1 (Shift: 10). Para valores ouvidos na
   * hora, como o BPM.
   */
  live?: boolean;
  /**
   * Mostra botões − e + (clique soma o passo; segurar repete; Shift: 10×).
   * Padrão: ligado nos campos de formulário (classe `w-full`).
   */
  stepper?: boolean;
  /** Classe do contêiner quando há botões − e +. */
  wrapperClassName?: string;
}

function formatValue(value: number): string {
  return Number.isInteger(value) ? String(value) : String(value).replace('.', ',');
}

/**
 * Campo numérico que aceita digitação livre (inclusive sinal negativo) e só
 * aplica o valor no blur/Enter. Evita o clamp a cada tecla, que impedia
 * digitar "-18" ou "140".
 */
export const NumberField: React.FC<NumberFieldProps> = ({
  value,
  min = -Number.MAX_SAFE_INTEGER,
  max = Number.MAX_SAFE_INTEGER,
  className,
  style,
  onCommit,
  step,
  live = false,
  stepper: stepperProp,
  wrapperClassName,
  ...rest
}) => {
  const stepper = stepperProp ?? /(^|\s)w-full(\s|$)/.test(className ?? '');
  const parsedStep = typeof step === 'number' ? step : Number(step);
  const stepSize = Number.isFinite(parsedStep) && parsedStep > 0 ? parsedStep : 1;
  const [text, setText] = useState(() => formatValue(value));
  const editing = useRef(false);
  const lastCommitted = useRef(value);

  useEffect(() => {
    lastCommitted.current = value;
    if (!editing.current) setText(formatValue(value));
  }, [value]);

  const parse = (raw: string): number | null => {
    const normalized = raw.trim().replace(',', '.');
    if (normalized === '' || normalized === '-' || normalized === '.' || normalized === '-.') return null;
    const parsed = Number(normalized);
    return Number.isFinite(parsed) ? parsed : null;
  };

  const clamp = (next: number) => Math.min(max, Math.max(min, next));

  const commit = () => {
    const parsed = parse(text);
    if (parsed === null) {
      setText(formatValue(lastCommitted.current));
      return;
    }
    const next = clamp(parsed);
    setText(formatValue(next));
    if (next !== lastCommitted.current) {
      lastCommitted.current = next;
      onCommit(next);
    }
  };

  const stepBy = (delta: number) => {
    const base = parse(text) ?? lastCommitted.current;
    const next = clamp(Math.round((base + delta) * 1e6) / 1e6);
    setText(formatValue(next));
    if (next !== lastCommitted.current) {
      lastCommitted.current = next;
      onCommit(next);
    }
  };

  // Segurar o botão repete o passo (primeiro depois de 400 ms, depois a cada 70 ms).
  const repeatTimer = useRef<number | null>(null);
  const stepRef = useRef(stepBy);
  stepRef.current = stepBy;
  const stopRepeat = () => {
    if (repeatTimer.current !== null) window.clearTimeout(repeatTimer.current);
    repeatTimer.current = null;
  };
  useEffect(() => stopRepeat, []);
  const startRepeat = (delta: number) => {
    stopRepeat();
    stepRef.current(delta);
    const tick = (wait: number) => {
      repeatTimer.current = window.setTimeout(() => {
        stepRef.current(delta);
        tick(70);
      }, wait);
    };
    tick(400);
  };

  // Com botões, a margem vai para o contêiner e o campo ocupa o espaço entre eles.
  const classes = (className ?? '').split(/\s+/).filter(Boolean);
  const isMargin = (item: string) => /^-?m[trblxy]?-/.test(item);
  const inputClass = stepper
    ? classes.filter((item) => !isMargin(item)).map((item) => (item === 'w-full' ? 'min-w-0 flex-1' : item)).join(' ')
    : className;
  const marginClass = stepper ? classes.filter(isMargin).join(' ') : '';

  const input = (
    <input
      {...rest}
      type="text"
      inputMode="decimal"
      className={inputClass}
      style={style}
      value={text}
      onFocus={(event) => {
        editing.current = true;
        event.currentTarget.select();
      }}
      onChange={(event) => {
        const raw = event.target.value;
        setText(raw);
        if (!live) return;
        const parsed = parse(raw);
        if (parsed === null || parsed < min || parsed > max || parsed === lastCommitted.current) return;
        lastCommitted.current = parsed;
        onCommit(parsed);
      }}
      onBlur={() => {
        editing.current = false;
        commit();
      }}
      onKeyDown={(event) => {
        if (event.key === 'Enter') {
          event.preventDefault();
          commit();
          event.currentTarget.blur();
          return;
        }
        if (live && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) {
          event.preventDefault();
          event.stopPropagation();
          const base = parse(text) ?? lastCommitted.current;
          const next = clamp(Math.round((base + (event.key === 'ArrowUp' ? 1 : -1) * (event.shiftKey ? 10 : 1) * stepSize) * 1e6) / 1e6);
          setText(formatValue(next));
          if (next !== lastCommitted.current) {
            lastCommitted.current = next;
            onCommit(next);
          }
          return;
        }
        if (event.key === 'Escape') {
          event.preventDefault();
          setText(formatValue(lastCommitted.current));
          event.currentTarget.blur();
        }
      }}
    />
  );

  if (!stepper) return input;

  const label = rest['aria-label'] ?? 'valor';
  const button = (delta: number, text: string, title: string) => (
    // <span role="button">, não <button>: dentro de um <label>, um botão seria
    // o primeiro elemento rotulável e clicar no nome do campo o acionaria.
    <span
      role="button"
      tabIndex={-1}
      aria-label={`${title} ${label}`}
      title={`${title} (Shift: ${delta > 0 ? '+' : '−'}10)`}
      className="hw-stepper flex w-6 shrink-0 cursor-pointer select-none items-center justify-center rounded text-[13px] font-semibold leading-none"
      style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid #3A3A3C', color: '#E5E5EA' }}
      onPointerDown={(event) => {
        event.preventDefault();
        startRepeat((event.shiftKey ? delta * 10 : delta) * stepSize);
      }}
      onPointerUp={stopRepeat}
      onPointerLeave={stopRepeat}
      onPointerCancel={stopRepeat}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          stepBy((event.shiftKey ? delta * 10 : delta) * stepSize);
        }
      }}
    >
      {/* Ícone, não texto: o texto do <label> continua só o nome do campo. */}
      <svg viewBox="0 0 10 10" className="h-2.5 w-2.5" aria-hidden="true" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
        <path d="M2 5h6" />
        {text === '+' && <path d="M5 2v6" />}
      </svg>
    </span>
  );

  return (
    <span className={`flex items-stretch gap-1 ${marginClass} ${wrapperClassName ?? ''}`}>
      {button(-1, '−', 'Diminuir')}
      {input}
      {button(1, '+', 'Aumentar')}
    </span>
  );
};
