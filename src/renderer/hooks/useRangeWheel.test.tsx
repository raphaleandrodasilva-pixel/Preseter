import React, { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useRangeWheel, wheelRangeValue } from './useRangeWheel';

describe('wheelRangeValue', () => {
  it('anda 1% da faixa por passo, respeitando o step', () => {
    expect(wheelRangeValue(0, -60, 12, '1', -100, false)).toBe(1);
    expect(wheelRangeValue(0.5, 0, 1, '0.01', -100, false)).toBe(0.51);
    expect(wheelRangeValue(1000, 20, 20000, '5', 100, false)).toBe(800);
  });

  it('Shift faz o ajuste fino e os limites seguram o valor', () => {
    expect(wheelRangeValue(1000, 20, 20000, '5', -100, true)).toBe(1005);
    expect(wheelRangeValue(12, -60, 12, '1', -100, false)).toBe(12);
    expect(wheelRangeValue(0, 0, 1, '0.01', 100, false)).toBe(0);
  });

  it('step "any" usa a faixa', () => {
    expect(wheelRangeValue(0, 0, 10, 'any', -100, false)).toBeCloseTo(0.1);
  });
});

const Slider: React.FC = () => {
  useRangeWheel();
  const [value, setValue] = useState(0);
  return (
    <>
      <input aria-label="Volume" type="range" min={-60} max={12} step={1} value={value}
        onChange={(event) => setValue(Number(event.target.value))} />
      <span data-testid="valor">{value}</span>
    </>
  );
};

describe('useRangeWheel', () => {
  it('a roda do mouse sobre o slider muda o valor no React', () => {
    render(<Slider />);
    const slider = screen.getByLabelText('Volume');
    fireEvent.wheel(slider, { deltaY: -100 });
    fireEvent.wheel(slider, { deltaY: -100 });
    expect(screen.getByTestId('valor')).toHaveTextContent('2');
    fireEvent.wheel(slider, { deltaY: 100 });
    expect(screen.getByTestId('valor')).toHaveTextContent('1');
  });
});
