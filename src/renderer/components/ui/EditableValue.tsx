import React, { useRef, useState } from 'react';
import { applyRangeValue } from '../../services/range-input-behavior';

/** Primeiro número de um texto ("-12,5 dB" → -12.5; "L 30" → 30). */
export const firstNumber = (text: string): number | null => {
  const match = text.replace(',', '.').match(/[-+]?\d*\.?\d+/);
  if (!match) return null;
  const parsed = Number(match[0]);
  return Number.isFinite(parsed) ? parsed : null;
};

interface EditableValueProps {
  /** Texto exibido fora da edição. */
  display: React.ReactNode;
  /** Texto que entra no campo ao começar a editar (padrão: o número do display). */
  editText?: string;
  /** Sem `onCommit`, o número vai para o slider (`input type=range`) do mesmo rótulo. */
  onCommit?: (typed: number) => void;
  /** Converte o número digitado para a escala do slider (ex.: pan 30 → 0.3). */
  toRange?: (typed: number) => number;
  ariaLabel: string;
  className?: string;
  style?: React.CSSProperties;
  inputClassName?: string;
  inputStyle?: React.CSSProperties;
  title?: string;
}

/**
 * Valor de um controle: um clique abre a digitação; Enter ou sair do campo
 * aplica, Esc cancela. Padrão único para knobs, faders e sliders do app.
 */
export const EditableValue: React.FC<EditableValueProps> = ({
  display, editText, onCommit, toRange, ariaLabel, className, style, inputClassName, inputStyle, title,
}) => {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState('');
  const hostRef = useRef<Element | null>(null);

  const start = (event: React.SyntheticEvent) => {
    event.preventDefault();
    event.stopPropagation();
    hostRef.current = (event.currentTarget as Element).closest('label') ?? (event.currentTarget as Element).parentElement;
    const initial = editText ?? (typeof display === 'string' || typeof display === 'number'
      ? String(firstNumber(String(display)) ?? '')
      : '');
    setText(initial);
    setEditing(true);
  };
  const commit = () => {
    setEditing(false);
    const typed = firstNumber(text);
    if (typed === null) return;
    if (onCommit) {
      onCommit(typed);
      return;
    }
    const range = hostRef.current?.querySelector<HTMLInputElement>('input[type="range"]');
    if (range) applyRangeValue(range, toRange ? toRange(typed) : typed);
  };

  if (editing) {
    return (
      <input
        autoFocus
        aria-label={ariaLabel}
        className={inputClassName ?? 'w-14 rounded border px-1 text-center text-[10px] font-semibold text-white outline-none'}
        style={inputStyle ?? { background: '#1C1C1E', borderColor: '#0A84FF' }}
        value={text}
        inputMode="decimal"
        onChange={(event) => setText(event.target.value)}
        onFocus={(event) => event.currentTarget.select()}
        onBlur={commit}
        onPointerDown={(event) => event.stopPropagation()}
        onClick={(event) => event.stopPropagation()}
        onDoubleClick={(event) => event.stopPropagation()}
        onKeyDown={(event) => {
          event.stopPropagation();
          if (event.key === 'Enter') commit();
          if (event.key === 'Escape') setEditing(false);
        }}
      />
    );
  }
  return (
    <span
      role="button"
      tabIndex={0}
      aria-label={`${ariaLabel}: digitar valor`}
      className={`${className ?? ''} cursor-text`}
      style={style}
      title={title ?? 'Clique para digitar o valor'}
      onPointerDown={(event) => event.stopPropagation()}
      onClick={start}
      onDoubleClick={(event) => event.stopPropagation()}
      onKeyDown={(event) => { if (event.key === 'Enter') start(event); }}
    >
      {display}
    </span>
  );
};
