/**
 * Duplo clique em qualquer `<input type="range">` do app volta ao padrão
 * declarado em `data-default`. (A roda do mouse nos sliders é o useRangeWheel.)
 * O valor é aplicado pelo setter nativo + evento `input`, então o `onChange`
 * do React roda como se o usuário tivesse arrastado.
 */
const nativeValueSetter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;

const isRange = (target: EventTarget | null): target is HTMLInputElement =>
  target instanceof HTMLInputElement && target.type === 'range' && !target.disabled;

export const applyRangeValue = (input: HTMLInputElement, next: number): void => {
  const min = Number(input.min || 0);
  const max = Number(input.max || 100);
  const clamped = Math.min(max, Math.max(min, next));
  if (String(clamped) === input.value) return;
  nativeValueSetter?.call(input, String(clamped));
  input.dispatchEvent(new Event('input', { bubbles: true }));
};

export const installRangeInputBehavior = (root: Document = document): (() => void) => {
  const onDoubleClick = (event: MouseEvent) => {
    if (!isRange(event.target)) return;
    const fallback = event.target.dataset.default;
    if (fallback === undefined || fallback === '') return;
    const value = Number(fallback);
    if (!Number.isFinite(value)) return;
    event.preventDefault();
    applyRangeValue(event.target, value);
  };
  root.addEventListener('dblclick', onDoubleClick);
  return () => root.removeEventListener('dblclick', onDoubleClick);
};
