import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { NumberField } from './NumberField';

function setup(value = -12, min = -60, max = 0) {
  const onCommit = vi.fn();
  render(
    <label>
      Volume
      <NumberField value={value} min={min} max={max} onCommit={onCommit} />
    </label>
  );
  return { input: screen.getByLabelText('Volume') as HTMLInputElement, onCommit };
}

describe('NumberField', () => {
  it('aceita sinal negativo e só aplica no blur', () => {
    const { input, onCommit } = setup();
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: '-' } });
    expect(onCommit).not.toHaveBeenCalled();
    fireEvent.change(input, { target: { value: '-18' } });
    expect(onCommit).not.toHaveBeenCalled();
    fireEvent.blur(input);
    expect(onCommit).toHaveBeenCalledWith(-18);
  });

  it('aplica o limite ao sair e restaura valor vazio', () => {
    const { input, onCommit } = setup();
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: '10' } });
    fireEvent.blur(input);
    expect(onCommit).toHaveBeenLastCalledWith(0);

    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: '' } });
    fireEvent.blur(input);
    expect(input.value).toBe('0');
  });

  it('confirma com Enter', () => {
    const { input, onCommit } = setup(-12, 20, 300);
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: '140' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onCommit).toHaveBeenCalledWith(140);
  });

  it('modo live: aplica enquanto digita (só valores dentro do limite) e ↑ ↓ somam 1', () => {
    const onCommit = vi.fn();
    render(<label>BPM<NumberField value={120} min={20} max={300} live onCommit={onCommit} /></label>);
    const input = screen.getByLabelText('BPM') as HTMLInputElement;
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: '1' } });   // abaixo de 20: ainda não vale
    fireEvent.change(input, { target: { value: '14' } });
    expect(onCommit).not.toHaveBeenCalled();
    fireEvent.change(input, { target: { value: '140' } });
    expect(onCommit).toHaveBeenLastCalledWith(140);
    fireEvent.keyDown(input, { key: 'ArrowUp' });
    expect(onCommit).toHaveBeenLastCalledWith(141);
    fireEvent.keyDown(input, { key: 'ArrowDown', shiftKey: true });
    expect(onCommit).toHaveBeenLastCalledWith(131);
  });

  it('campo de formulário ganha − e +, e o rótulo continua achando o campo', () => {
    const onCommit = vi.fn();
    render(<label>Canal<NumberField className="w-full mt-1" value={5} min={1} max={16} onCommit={onCommit} /></label>);
    expect(screen.getByLabelText('Canal')).toHaveValue('5');
    fireEvent.pointerDown(screen.getByRole('button', { name: /Aumentar/ }));
    fireEvent.pointerUp(screen.getByRole('button', { name: /Aumentar/ }));
    expect(onCommit).toHaveBeenLastCalledWith(6);
    fireEvent.pointerDown(screen.getByRole('button', { name: /Diminuir/ }));
    fireEvent.pointerUp(screen.getByRole('button', { name: /Diminuir/ }));
    expect(onCommit).toHaveBeenLastCalledWith(5);
  });
});
