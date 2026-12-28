import { useEffect } from 'react';

/**
 * Novo valor de um slider (`input type="range"`) depois de um passo da roda do
 * mouse. Um passo anda 1% da faixa (no mínimo um `step` do controle) e o Shift
 * faz o ajuste fino (um `step`, ou 0,2% da faixa quando o step é "any").
 * Rolar para cima aumenta.
 */
export function wheelRangeValue(
  value: number,
  min: number,
  max: number,
  stepAttr: string,
  deltaY: number,
  fine: boolean
): number {
  const span = max - min;
  if (!(span > 0) || deltaY === 0) return value;
  const step = Number(stepAttr);
  const hasStep = Number.isFinite(step) && step > 0;
  const base = hasStep ? step : span / 500;
  let delta = fine ? base : Math.max(base, span / 100);
  // Mantém o valor na grade do `step` para o navegador não arredondar de volta.
  if (hasStep) delta = Math.max(step, Math.round(delta / step) * step);
  const next = value + (deltaY < 0 ? delta : -delta);
  const clamped = Math.min(max, Math.max(min, next));
  if (!hasStep) return clamped;
  const snapped = min + Math.round((clamped - min) / step) * step;
  return Number(Math.min(max, Math.max(min, snapped)).toFixed(6));
}

const setNativeValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;

/**
 * A roda do mouse sobre qualquer slider do app muda o valor dele (volume, pan,
 * ataque, release…), sem rolar a tela junto. O React só vê a mudança pelo
 * evento `input`, então o valor é escrito pelo setter nativo e o evento é
 * disparado, como se fosse o usuário arrastando.
 */
export function useRangeWheel(): void {
  useEffect(() => {
    const onWheel = (event: WheelEvent) => {
      if (event.ctrlKey || event.metaKey || event.deltaY === 0) return;
      const target = event.target;
      if (!(target instanceof HTMLInputElement) || target.type !== 'range' || target.disabled) return;

      event.preventDefault();
      const min = target.min === '' ? 0 : Number(target.min);
      const max = target.max === '' ? 100 : Number(target.max);
      const current = Number(target.value);
      const next = wheelRangeValue(current, min, max, target.step || '1', event.deltaY, event.shiftKey);
      if (next === current) return;

      setNativeValue?.call(target, String(next));
      target.dispatchEvent(new Event('input', { bubbles: true }));
      target.dispatchEvent(new Event('change', { bubbles: true }));
    };

    // Captura: roda antes da rolagem lenta (useSlowScroll), que respeita o preventDefault.
    window.addEventListener('wheel', onWheel, { passive: false, capture: true });
    return () => window.removeEventListener('wheel', onWheel, { capture: true });
  }, []);
}
