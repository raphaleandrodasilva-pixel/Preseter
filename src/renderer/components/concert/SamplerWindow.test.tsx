import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PresetPluginAssignment } from '@shared/types';
import { AppProvider, useAppContext } from '../../context/AppContext';
import { SamplerWindow } from './SamplerWindow';
import { createConcertState, createPreferences } from '../../../test/fixtures';


/** Só desenha depois de as preferências chegarem (o tema vem delas). */
const ThemeReady: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { preferences } = useAppContext();
  return preferences ? <>{children}</> : null;
};

const assignment: PresetPluginAssignment = {
  pluginId: 'preseter.sampler',
  layerId: 'patch:layer:0',
  name: 'Piano',
  path: 'preseter.sampler',
  role: 'instrument',
  sourceKind: 'sampler',
  samplePath: 'C:\\Samples\\piano.sf2',
  programIndex: 0,
  bank: 0,
  minNote: 21,
  maxNote: 108,
  mix: { volumeDb: 0, pan: 0, muted: false, solo: false },
  sends: [-60, -60, -60, -60],
  sampler: { polyphony: 64, loop: true },
};

const info = {
  format: 'SF2',
  name: 'Piano',
  program: 0,
  programName: 'Grand',
  file: 'C:\\Samples\\piano.sf2',
  fileSize: 1_200_000,
  voices: 0,
  maxVoices: 64,
  presetList: [
    { name: 'Grand', bank: 0, program: 0, regions: 2 },
    { name: 'Upright', bank: 0, program: 1, regions: 1 },
  ],
  regions: [
    {
      keyLow: 21,
      keyHigh: 108,
      velLow: 1,
      velHigh: 127,
      rootKey: 60,
      loop: true,
      start: 0,
      end: 1000,
      sampleRate: 44100,
      gain: 1,
      label: 'piano',
    },
  ],
};

beforeEach(() => {
  localStorage.clear();
  vi.mocked(window.electronAPI.concertInit).mockResolvedValue(createConcertState());
  vi.mocked(window.electronAPI.samplerInfo).mockResolvedValue(info);
  vi.mocked(window.electronAPI.vstParams).mockResolvedValue([]);
  vi.mocked(window.electronAPI.samplerReload).mockResolvedValue({});
  vi.mocked(window.electronAPI.vstSetProgram).mockResolvedValue(null);
  // Estes testes conferem o visual clássico; o visual novo tem testes próprios.
  vi.mocked(window.electronAPI.preferencesGet).mockResolvedValue(createPreferences({ instrumentTheme: 'classic' }));
});

function renderWindow(overrides: Partial<React.ComponentProps<typeof SamplerWindow>> = {}) {
  const onUpdate = vi.fn();
  const onUseInPatch = vi.fn();
  const onClose = vi.fn();
  render(
    <AppProvider><ThemeReady>
      <SamplerWindow
        assignment={assignment}
        layerId="patch:layer:0"
        activeNotes={new Set([60])}
        onClose={onClose}
        onUpdate={onUpdate}
        onOpenStore={vi.fn()}
        onUseInPatch={onUseInPatch}
        {...overrides}
      />
    </ThemeReady></AppProvider>
  );
  return { onUpdate, onUseInPatch, onClose };
}

describe('SamplerWindow', () => {
  it('visual novo: faders do ADSR com duplo clique e valor digitado', async () => {
    vi.mocked(window.electronAPI.preferencesGet).mockResolvedValue(createPreferences());
    const mk = (index: number, name: string, value: number, defaultValue: number) => ({
      index, id: String(index), name, label: '', value, defaultValue, text: '', stepCount: 0,
    });
    vi.mocked(window.electronAPI.vstParams).mockResolvedValue([
      mk(0, 'Ataque', 0.5, 0),
      mk(2, 'Sustain', 0.2, 1),
    ] as never);
    renderWindow();

    expect(await screen.findByText('Amp Env')).toBeInTheDocument();
    expect(screen.getByText('Zone')).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Teclado do sampler' })).toBeInTheDocument();

    const sustain = await screen.findByLabelText('S');
    fireEvent.doubleClick(sustain.parentElement as HTMLElement);
    await waitFor(() => expect(window.electronAPI.vstSetParam).toHaveBeenCalledWith('patch:layer:0', '2', 1));

    fireEvent.click(screen.getByText('1.00 s'));
    const attack = screen.getByLabelText('Valor de A');
    fireEvent.change(attack, { target: { value: '0.5' } });
    fireEvent.blur(attack);
    await waitFor(() => expect(window.electronAPI.vstSetParam).toHaveBeenCalledWith('patch:layer:0', '0', 0.25));
  });

  it('mostra o instrumento, agrupa presets e troca de programa', async () => {
    renderWindow();
    expect(await screen.findByText('Leitor de Samples')).toBeInTheDocument();
    expect((await screen.findAllByText('Grand')).length).toBeGreaterThan(0);
    expect(screen.getByText('Banco 0 · 2 instrumento(s)')).toBeInTheDocument();

    fireEvent.click(screen.getByText('Upright'));
    await waitFor(() =>
      expect(window.electronAPI.vstSetProgram).toHaveBeenCalledWith('patch:layer:0', 1)
    );
  });

  it('filtra por banco e ordena pelo número do programa', async () => {
    vi.mocked(window.electronAPI.samplerInfo).mockResolvedValue({
      ...info,
      presetList: [
        { name: 'Fiddle', bank: 0, program: 110, regions: 1 },
        { name: 'Violin', bank: 0, program: 40, regions: 1 },
        { name: 'Violin Slow', bank: 8, program: 40, regions: 1 },
        { name: 'Standard Kit', bank: 128, program: 0, regions: 1 },
      ],
    });
    renderWindow();
    const select = await screen.findByLabelText('Banco');
    expect(screen.getByRole('option', { name: 'Todos os bancos (4 instrumentos)' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Banco 128 · bateria (1)' })).toBeInTheDocument();

    // Banco 0 em ordem de programa: Violin (40) antes de Fiddle (110).
    const names = screen.getAllByText(/^(Violin|Fiddle)$/).map((element) => element.textContent);
    expect(names.indexOf('Violin')).toBeLessThan(names.indexOf('Fiddle'));

    fireEvent.change(select, { target: { value: '8' } });
    expect(await screen.findByText('Banco 8 · 1 instrumento(s)')).toBeInTheDocument();
    expect(screen.queryByText('Fiddle')).not.toBeInTheDocument();

    // O clique carrega o índice original do arquivo, não a posição na lista filtrada.
    const items = screen.getAllByText('Violin Slow');
    fireEvent.click(items[items.length - 1]);
    await waitFor(() => expect(window.electronAPI.vstSetProgram).toHaveBeenCalledWith('patch:layer:0', 2));
  });

  it('aplica o som ao patch pelo botão Usar meu patch', async () => {
    const { onUseInPatch } = renderWindow();
    fireEvent.click(await screen.findByRole('button', { name: 'Usar meu patch' }));
    await waitFor(() => expect(onUseInPatch).toHaveBeenCalledTimes(1));
  });

  it('salva pan e reverb na atribuição do patch', async () => {
    const { onUpdate } = renderWindow();
    const pan = await screen.findByLabelText('Pan');
    fireEvent.change(pan, { target: { value: '50' } });
    fireEvent.blur(pan);
    await waitFor(() =>
      expect(onUpdate).toHaveBeenCalledWith(
        expect.objectContaining({ mix: expect.objectContaining({ pan: 0.5 }) })
      )
    );
    const reverb = screen.getByLabelText('Reverb');
    fireEvent.change(reverb, { target: { value: '-12' } });
    fireEvent.blur(reverb);
    await waitFor(() =>
      expect(onUpdate).toHaveBeenCalledWith(
        expect.objectContaining({ sends: expect.arrayContaining([-12]) })
      )
    );
  });

  it('não mostra o histograma de zonas e permite mudar a polifonia', async () => {
    const { onUpdate } = renderWindow();
    expect(screen.queryByText('Camadas de velocity')).not.toBeInTheDocument();

    const select = await screen.findByLabelText('Polifonia') as HTMLSelectElement;
    expect(select.value).toBe('64');
    expect(Array.from(select.options).map((option) => option.value)).toEqual(['128', '64', '32', '16']);
    fireEvent.change(select, { target: { value: '128' } });
    await waitFor(() =>
      expect(onUpdate).toHaveBeenCalledWith(
        expect.objectContaining({ sampler: expect.objectContaining({ polyphony: 128 }) })
      )
    );
  });

  it('abre vazio sem erro quando o layer ainda não tem sample', async () => {
    vi.mocked(window.electronAPI.samplerInfo).mockRejectedValue(
      new Error('Nenhum sampler carregado neste layer.')
    );
    renderWindow({
      assignment: { ...assignment, samplePath: '', sampler: { loop: true, polyphony: 64 } },
    });
    expect(await screen.findByText('Nenhum sample carregado')).toBeInTheDocument();
    expect(screen.queryByText('Nenhum sampler carregado neste layer.')).not.toBeInTheDocument();
  });
});
