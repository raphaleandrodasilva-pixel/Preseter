import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { NewPatchWizard } from './NewPatchWizard';

const apiOf = () => window.electronAPI as unknown as Record<string, unknown>;

describe('NewPatchWizard', () => {
  it('cria a partir de um modelo e abre o patch', async () => {
    apiOf().patchModels = vi.fn().mockResolvedValue([
      { category: 'Pianos', name: 'Grand', layers: ['Piano'] },
      { category: 'Órgãos', name: 'B3', layers: ['Órgão'] },
    ]);
    const created = { id: 'p1', name: 'B3' };
    const onCreateFromModel = vi.fn().mockResolvedValue(created);
    const onDone = vi.fn();
    const onClose = vi.fn();
    render(
      <NewPatchWizard onCreateFromModel={onCreateFromModel} onImportFromFile={vi.fn()} onCreateEmpty={vi.fn()} onDone={onDone} onClose={onClose} />
    );
    fireEvent.click(screen.getByRole('tab', { name: 'Modelo pronto' }));
    fireEvent.click(await screen.findByText('Órgãos'));
    fireEvent.click(screen.getByText('B3'));
    await waitFor(() => expect(onDone).toHaveBeenCalledWith([created]));
    expect(onCreateFromModel).toHaveBeenCalledWith('Órgãos', 'B3');
    expect(onClose).toHaveBeenCalled();
  });

  it('mostra o que falta quando o modelo não pode ser montado', async () => {
    apiOf().patchModels = vi.fn().mockResolvedValue([{ category: 'Pianos', name: 'Grand', layers: ['Piano'] }]);
    const onCreateFromModel = vi.fn().mockRejectedValue(new Error("Error invoking remote method 'patch-from-model': Error: Falta instalar: Salamander"));
    const onClose = vi.fn();
    render(
      <NewPatchWizard onCreateFromModel={onCreateFromModel} onImportFromFile={vi.fn()} onCreateEmpty={vi.fn()} onDone={vi.fn()} onClose={onClose} />
    );
    fireEvent.click(screen.getByRole('tab', { name: 'Modelo pronto' }));
    fireEvent.click(await screen.findByText('Grand'));
    expect(await screen.findByRole('alert')).toHaveTextContent('Falta instalar: Salamander');
    expect(onClose).not.toHaveBeenCalled();
  });

  it('abre na aba Vazio, a primeira', () => {
    render(<NewPatchWizard onCreateFromModel={vi.fn()} onImportFromFile={vi.fn()} onCreateEmpty={vi.fn()} onDone={vi.fn()} onClose={vi.fn()} />);
    const tabs = screen.getAllByRole('tab');
    expect(tabs[0]).toHaveTextContent('Vazio');
    expect(tabs[0]).toHaveAttribute('aria-selected', 'true');
  });

  it('importa os patches marcados de um arquivo', async () => {
    apiOf().patchModels = vi.fn().mockResolvedValue([]);
    apiOf().patchFilePick = vi.fn().mockResolvedValue({
      filePath: '/x/show.pst',
      patches: [
        { id: 'a', name: 'Intro', layers: [] },
        { id: 'b', name: 'Solo', setName: 'Set 1', layers: ['Lead'] },
      ],
    });
    const onImportFromFile = vi.fn().mockResolvedValue([{ id: 'n1' }]);
    render(
      <NewPatchWizard onCreateFromModel={vi.fn()} onImportFromFile={onImportFromFile} onCreateEmpty={vi.fn()} onDone={vi.fn()} onClose={vi.fn()} />
    );
    fireEvent.click(screen.getByRole('tab', { name: 'De um arquivo' }));
    fireEvent.click(screen.getByText('Escolher arquivo…'));
    fireEvent.click(await screen.findByText('Solo'));
    fireEvent.click(screen.getByText(/^Importar/));
    await waitFor(() => expect(onImportFromFile).toHaveBeenCalledWith('/x/show.pst', ['b']));
  });
});
