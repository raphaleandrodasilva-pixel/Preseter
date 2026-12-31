import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PresetPluginAssignment, VstPreset } from '@shared/types';
import { Synth2Panel } from './Synth2Panel';

vi.mock('../../context/AppContext', () => ({
  useAppContext: () => ({ subscribeMidiLearn: () => () => undefined }),
}));

const preset = (name: string): VstPreset => ({
  id: `sy1:${name}`,
  name,
  category: 'Synth',
  source: 'sy1',
  pluginId: 'preseter.synth2',
  pluginName: 'Preseter Synth2',
  pluginPath: 'preseter.synth2',
  collection: 'Fábrica',
  favorite: false,
  readOnly: true,
} as VstPreset);

const PRESETS = [preset('PAD Lush'), preset('BAS Solid'), preset('OSCar Lead'), preset('Moving Pad')];

describe('Synth2Panel — lista por categoria', () => {
  const apply = vi.fn();

  beforeEach(() => {
    apply.mockReset();
    apply.mockResolvedValue(true);
    (window as unknown as { electronAPI: unknown }).electronAPI = {
      vstPresetsList: vi.fn().mockResolvedValue({ presets: PRESETS }),
      vstPresetApply: apply,
      onVstPresetsUpdated: vi.fn(() => () => undefined),
    };
  });

  afterEach(() => {
    delete (window as unknown as { electronAPI?: unknown }).electronAPI;
  });

  const renderPanel = () => render(
    <Synth2Panel
      layerId="layer-1"
      assignment={{} as PresetPluginAssignment}
      params={[]}
      onChange={() => undefined}
      onRefresh={() => undefined}
      mappings={[]}
      initialName="PAD Lush"
    />,
  );

  it('agrupa por categoria e as setas seguem a ordem da lista', async () => {
    renderPanel();
    await screen.findByText('BAS Solid');
    // Títulos das categorias (Pads antes de Leads antes de Baixos).
    const titles = Array.from(document.querySelectorAll('.sticky')).map((node) => node.textContent);
    expect(titles).toEqual(['Pads 2', 'Leads 1', 'Baixos 1']);

    const list = screen.getByLabelText(/Lista de patches/);
    // Ordem: Moving Pad, PAD Lush (Pads) → OSCar Lead (Leads) → BAS Solid (Baixos).
    await act(async () => { fireEvent.keyDown(list, { key: 'ArrowDown' }); });
    await waitFor(() => expect(apply).toHaveBeenLastCalledWith('sy1:OSCar Lead', 'layer-1'));
    await act(async () => { fireEvent.keyDown(list, { key: 'ArrowDown' }); });
    await waitFor(() => expect(apply).toHaveBeenLastCalledWith('sy1:BAS Solid', 'layer-1'));
    await act(async () => { fireEvent.keyDown(list, { key: 'ArrowUp' }); });
    await waitFor(() => expect(apply).toHaveBeenLastCalledWith('sy1:OSCar Lead', 'layer-1'));
  });

  it('a seta não chega ao atalho global de troca de patch', async () => {
    renderPanel();
    await screen.findByText('BAS Solid');
    const onWindowKey = vi.fn();
    window.addEventListener('keydown', onWindowKey);
    await act(async () => { fireEvent.keyDown(screen.getByLabelText(/Lista de patches/), { key: 'ArrowDown' }); });
    window.removeEventListener('keydown', onWindowKey);
    expect(onWindowKey).not.toHaveBeenCalled();
  });
});
