import React, { useEffect, useRef, useState } from 'react';

/** Converte texto digitado em número, aceitando vírgula e sufixos ("-6,5 dB"). */
export function parseNumericText(text: string): number | null {
  const normalized = text
    .trim()
    .replace(',', '.')
    .replace(/[^0-9eE.+-]/g, '');
  if (normalized === '' || normalized === '-' || normalized === '+' || normalized === '.') return null;
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : null;
}

export interface InlineNumberProps {
  value: number;
  min: number;
  max: number;
  /** Texto exibido quando o campo não está em edição ("0,0 dB", "C", "−∞"). */
  format: (value: number) => string;
  /** Texto inicial ao entrar em edição; padrão: o valor numérico. */
  editText?: (value: number) => string;
  /** Converte o texto digitado no valor final; padrão: número direto. */
  parse?: (text: string) => number | null;
  onCommit: (value: number) => void;
  /** Duplo clique: volta ao padrão. */
  onReset?: () => void;
  ariaLabel: string;
  title?: string;
  disabled?: boolean;
  className?: string;
  style?: React.CSSProperties;
}

/**
 * Valor numérico editável no próprio texto: clique e digite, Enter/blur aplica,
 * Esc cancela e duplo clique volta ao padrão — o mesmo comportamento dos knobs
 * dos instrumentos nativos, para os ajustes do channel strip.
 */
export const InlineNumber: React.FC<InlineNumberProps> = ({
  value,
  min,
  max,
  format,
  editText,
  parse,
  onCommit,
  onReset,
  ariaLabel,
  title,
  disabled,
  className,
  style,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [text, setText] = useState<string | null>(null);
  /** Valor recém-digitado enquanto a prop ainda não voltou do motor. */
  const [pending, setPending] = useState<number | null>(null);

  const editing = text !== null;
  const clamp = (next: number) => Math.min(max, Math.max(min, next));

  // A prop chegou: o valor digitado já está refletido no estado do app.
  useEffect(() => {
    if (pending !== null && Math.abs(pending - value) < 1e-6) setPending(null);
  }, [pending, value]);

  const startEditing = () => {
    if (disabled || editing) return;
    setText(editText ? editText(value) : String(Number(value.toFixed(3))).replace('.', ','));
    requestAnimationFrame(() => {
      inputRef.current?.select();
    });
  };

  const commit = () => {
    if (text !== null) {
      const parsed = (parse ?? parseNumericText)(text);
      if (parsed !== null) {
        const next = clamp(parsed);
        if (Math.abs(next - value) > 1e-9) {
          setPending(next);
          onCommit(next);
        }
      }
    }
    setText(null);
  };

  const cancel = () => setText(null);

  return (
    <input
      ref={inputRef}
      type="text"
      inputMode="decimal"
      aria-label={ariaLabel}
      title={title ?? 'Clique para digitar · Enter aplica · duplo clique volta ao padrão'}
      disabled={disabled}
      value={editing ? text : format(pending ?? value)}
      className={className}
      style={{ background: 'transparent', border: 'none', padding: 0, textAlign: 'right', ...style }}
      onClick={(event) => event.stopPropagation()}
      onFocus={startEditing}
      onChange={(event) => setText(event.target.value)}
      onBlur={commit}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === 'Enter') {
          event.preventDefault();
          commit();
          event.currentTarget.blur();
        } else if (event.key === 'Escape') {
          event.preventDefault();
          cancel();
          event.currentTarget.blur();
        }
      }}
      onDoubleClick={(event) => {
        if (!onReset || disabled) return;
        event.preventDefault();
        event.stopPropagation();
        cancel();
        onReset();
        event.currentTarget.blur();
      }}
    />
  );
};
