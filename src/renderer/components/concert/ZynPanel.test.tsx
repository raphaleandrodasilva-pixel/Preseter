import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ZynPanel } from './ZynPanel';
import type { EngineParameter } from '@shared/engine-protocol';

const param = (index: number, name: string, value = 0, text = ''): EngineParameter => ({
  index,
  id: String(index),
  name,
  label: '',
  value,
  defaultValue: 0,
  text,
  stepCount: 0,
  automatable: true,
} as EngineParameter);

const names = [
  'Fabrica/Rhodes · DX Rhodes 1',
  'Fabrica/Rhodes · DX Rhodes 2',
  'Fabrica/Bass · FM Bass',
];

describe('ZynPanel', () => {
  it('agrupa bancos, troca programa e mostra a parte', () => {
    const onProgram = vi.fn();
    render(
      <ZynPanel
        params={[
          param(0, 'Volume', 0.5, '0.0 dB'),
          param(1, 'Pan', 0.5, 'C'),
          param(2, 'Voices', 0.5, '32'),
          param(3, 'Key Shift', 0.5, '0'),
          param(4, 'Mono', 0, 'Off'),
        ]}
        program={1}
        programNames={names}
        onChange={() => undefined}
        onProgram={onProgram}
        onImport={() => undefined}
      />
    );

    expect(screen.getByLabelText('Banco do Zyn')).toHaveValue('0');
    expect(screen.getByRole('option', { name: 'DX Rhodes 2' })).toHaveAttribute('aria-selected', 'true');

    fireEvent.click(document.querySelector('[data-program-index="0"]') as HTMLElement);
    expect(onProgram).toHaveBeenCalledWith(0);
  });

  it('setas ↑ ↓ carregam o programa vizinho do banco, sem chegar ao atalho global', async () => {
    const onProgram = vi.fn().mockResolvedValue(undefined);
    const onWindowKey = vi.fn();
    window.addEventListener('keydown', onWindowKey);
    render(
      <ZynPanel
        params={[]}
        program={0}
        programNames={names}
        onChange={() => undefined}
        onProgram={onProgram}
        onImport={() => undefined}
      />
    );
    const select = screen.getByLabelText('Programa do Zyn');
    fireEvent.keyDown(select, { key: 'ArrowDown' });
    expect(onProgram).toHaveBeenLastCalledWith(1);
    fireEvent.keyDown(select, { key: 'ArrowUp' });
    // A troca em andamento termina antes da próxima (fila de 1).
    await waitFor(() => expect(onProgram).toHaveBeenCalledTimes(2));
    window.removeEventListener('keydown', onWindowKey);
    expect(onWindowKey).not.toHaveBeenCalled();
  });

  it('lista de programas fica aberta: clicar carrega o programa', () => {
    const onProgram = vi.fn().mockResolvedValue(undefined);
    render(
      <ZynPanel params={[]} program={0} programNames={names}
        onChange={() => undefined} onProgram={onProgram} onImport={() => undefined} />
    );
    fireEvent.click(screen.getByRole('option', { name: 'DX Rhodes 2' }));
    expect(onProgram).toHaveBeenCalledWith(1);
    expect(screen.getByRole('listbox', { name: 'Programa do Zyn' })).toBeInTheDocument();
  });

  it('dispara a importação de preset', () => {
    const onImport = vi.fn();
    render(
      <ZynPanel
        params={[]}
        program={0}
        programNames={names}
        onChange={() => undefined}
        onProgram={() => undefined}
        onImport={onImport}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Importar preset .xiz…' }));
    expect(onImport).toHaveBeenCalled();
  });
});
