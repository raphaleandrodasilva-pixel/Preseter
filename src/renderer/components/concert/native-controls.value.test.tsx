import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { Knob, knobPositionFor, numberInText } from './native-controls';

describe('digitação no knob', () => {
  it('lê o número do texto exibido', () => {
    expect(numberInText('-12,5 dB')).toBe(-12.5);
    expect(numberInText('Saw')).toBeNull();
  });

  it('acha a posição pela unidade exibida (escala não linear)', () => {
    const format = (p: number) => `${Math.round(20 * Math.pow(1000, p))} Hz`;
    expect(format(knobPositionFor(632, format))).toBe('632 Hz');
  });

  it('sem formatador usa porcentagem', () => {
    expect(knobPositionFor(25)).toBe(0.25);
  });

  it('duplo clique no valor abre a digitação e Enter aplica', () => {
    const onChange = vi.fn();
    render(<Knob label="Cutoff" value={0.5} display="50 %" format={(p) => `${Math.round(p * 100)} %`} onChange={onChange} />);
    fireEvent.click(screen.getByText('50 %'));
    const input = screen.getByLabelText('Valor de Cutoff');
    fireEvent.change(input, { target: { value: '80' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onChange).toHaveBeenCalledWith(0.8);
  });
});
