import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { InlineNumber, parseNumericText } from './InlineNumber';

describe('InlineNumber', () => {
  const setup = (overrides: Partial<React.ComponentProps<typeof InlineNumber>> = {}) => {
    const onCommit = vi.fn();
    const onReset = vi.fn();
    render(
      <InlineNumber
        value={-6}
        min={-60}
        max={24}
        format={(v) => `${v.toFixed(1)} dB`}
        onCommit={onCommit}
        onReset={onReset}
        ariaLabel="Volume"
        {...overrides}
      />
    );
    return { onCommit, onReset, input: screen.getByLabelText('Volume') as HTMLInputElement };
  };

  it('mostra o valor formatado fora da edição', () => {
    const { input } = setup();
    expect(input.value).toBe('-6.0 dB');
  });

  it('digita com vírgula e aplica no Enter', () => {
    const { input, onCommit } = setup();
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: '3,5' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onCommit).toHaveBeenCalledWith(3.5);
  });

  it('respeita o mínimo e o máximo', () => {
    const { input, onCommit } = setup();
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: '999' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onCommit).toHaveBeenCalledWith(24);

    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: '-999' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onCommit).toHaveBeenCalledWith(-60);
  });

  it('Escape cancela a digitação', () => {
    const { input, onCommit } = setup();
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: '12' } });
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(onCommit).not.toHaveBeenCalled();
    expect(input.value).toBe('-6.0 dB');
  });

  it('duplo clique volta ao padrão sem gravar o texto', () => {
    const { input, onCommit, onReset } = setup();
    fireEvent.doubleClick(input);
    expect(onReset).toHaveBeenCalledTimes(1);
    expect(onCommit).not.toHaveBeenCalled();
  });

  it('não aceita texto vazio', () => {
    const { input, onCommit } = setup();
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: '   ' } });
    fireEvent.blur(input);
    expect(onCommit).not.toHaveBeenCalled();
  });

  it('parseNumericText aceita sinal, vírgula e sufixo', () => {
    expect(parseNumericText('-18,5 dB')).toBe(-18.5);
    expect(parseNumericText('25%')).toBe(25);
    expect(parseNumericText('')).toBeNull();
    expect(parseNumericText('-')).toBeNull();
  });
});
