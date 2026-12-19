import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { EngineParameter } from '@shared/engine-protocol';
import type { PresetPluginAssignment, VstPluginInfo } from '@shared/types';
import { AppProvider } from '../../context/AppContext';
import { NativeInstrumentWindow } from './NativeInstrumentWindow';
import { SYNTH2_CONTROLS } from './synth2Params';
import { createConcertState } from '../../../test/fixtures';

const PIANO_PARAMS = [
  'Envelope Decay',
  'Envelope Release',
  'Hardness Offset',
  'Velocity to Hardness',
  'Muffling Filter',
  'Velocity to Muffling',
  'Velocity Sensitivity',
  'Stereo Width',
  'Polyphony',
  'Fine Tuning',
  'Random Detuning',
  'Stretch Tuning',
];

const DX_PARAMS = [
  'Attack',
  'Decay',
  'Release',
  'Coarse',
  'Fine',
  'Mod Init',
  'Mod Dec',
  'Mod Sus',
  'Mod Rel',
  'Mod Vel',
  'Vibrato',
  'Octave',
  'FineTune',
  'Waveform',
  'Mod Thru',
  'LFO Rate',
];

const JX_PARAMS = [
  'OSC Mix',
  'OSC Tune',
  'OSC Fine',
  'Mode',
  'Gld Rate',
  'Gld Bend',
  'VCF Freq',
  'VCF Reso',
  'VCF Env',
  'VCF LFO',
  'VCF Vel',
  'VCF Att',
  'VCF Dec',
  'VCF Sus',
  'VCF Rel',
  'ENV Att',
  'ENV Dec',
  'ENV Sus',
  'ENV Rel',
  'LFO Rate',
  'Vibrato',
  'Noise',
  'Octave',
  'Tuning',
];

function paramsOf(names: string[]): EngineParameter[] {
  return names.map((name, index) => ({
    index,
    id: String(index),
    name,
    label: '%',
    value: 0.5,
    defaultValue: 0.5,
    text: '50',
    stepCount: 0,
    automatable: true,
  }));
}

function assignmentFor(pluginId: string): PresetPluginAssignment {
  return {
    pluginId,
    layerId: 'patch:layer:0',
    name: `Layer ${pluginId}`,
    path: pluginId,
    role: 'instrument',
    minNote: 0,
    maxNote: 127,
    mix: { volumeDb: 0, pan: 0, muted: false, solo: false },
  };
}

function pluginFor(pluginId: string, programNames: string[]): VstPluginInfo {
  return {
    id: pluginId,
    name: pluginId,
    path: pluginId,
    isLoaded: true,
    isInstrument: true,
    layerId: 'patch:layer:0',
    parameters: [],
    program: 0,
    programCount: programNames.length,
    programNames,
    manufacturer: 'Preseter',
    version: '1.0',
    category: 'Instrument',
    format: 'Native',
    arch: 'x64',
  };
}

function renderWindow(kind: 'piano' | 'dx' | 'jx' | 'organ', pluginId: string, names: string[]) {
  const onClose = vi.fn();
  const onSave = vi.fn();
  render(
    <AppProvider>
      <NativeInstrumentWindow
        kind={kind}
        layerId="patch:layer:0"
        assignment={assignmentFor(pluginId)}
        onClose={onClose}
        onSave={onSave}
      />
    </AppProvider>
  );
  return { onClose, onSave, parameters: paramsOf(names) };
}

beforeEach(() => {
  localStorage.clear();
  vi.mocked(window.electronAPI.concertInit).mockResolvedValue(createConcertState());
  vi.mocked(window.electronAPI.vstVoices).mockResolvedValue(0);
  vi.mocked(window.electronAPI.vstSetProgram).mockResolvedValue(null);
  vi.mocked(window.electronAPI.vstParams).mockResolvedValue([]);
});

describe('NativeInstrumentWindow — instrumentos MDA', () => {
  it('mostra as seções e os 12 knobs do Preseter Piano', async () => {
    vi.mocked(window.electronAPI.vstParams).mockResolvedValue(paramsOf(PIANO_PARAMS));
    vi.mocked(window.electronAPI.vstLoaded).mockResolvedValue([
      pluginFor('preseter.piano', ['mda Piano', 'Plain Piano']),
    ]);

    renderWindow('piano', 'preseter.piano', PIANO_PARAMS);

    expect(await screen.findByText('Preseter Piano')).toBeInTheDocument();
    expect(screen.getByText('Envelope')).toBeInTheDocument();
    expect(screen.getByText('Toque')).toBeInTheDocument();
    expect(screen.getByText('Estéreo e vozes')).toBeInTheDocument();
    expect(screen.getByText('Afinação')).toBeInTheDocument();
    expect(screen.getByLabelText('Decay')).toBeInTheDocument();
    expect(screen.getByLabelText('Muffling')).toBeInTheDocument();
    expect(screen.getByLabelText('Vel → Muffling')).toBeInTheDocument();
    expect(screen.getByLabelText('Stereo Width')).toBeInTheDocument();
    expect(screen.getByLabelText('Stretch tuning')).toBeInTheDocument();
  });

  it('manda o índice certo ao girar um knob e ao trocar o preset', async () => {
    vi.mocked(window.electronAPI.vstParams).mockResolvedValue(paramsOf(PIANO_PARAMS));
    vi.mocked(window.electronAPI.vstLoaded).mockResolvedValue([
      pluginFor('preseter.piano', ['mda Piano', 'Plain Piano']),
    ]);

    renderWindow('piano', 'preseter.piano', PIANO_PARAMS);

    const decay = await screen.findByLabelText('Decay');
    fireEvent.change(decay, { target: { value: '0.8' } });
    await waitFor(() => {
      expect(window.electronAPI.vstSetParam).toHaveBeenCalledWith('patch:layer:0', '0', 0.8);
    });

    const preset = screen.getByLabelText('Preset do instrumento');
    expect(screen.getByText('mda Piano')).toBeInTheDocument();
    fireEvent.change(preset, { target: { value: '1' } });
    await waitFor(() => {
      expect(window.electronAPI.vstSetProgram).toHaveBeenCalledWith('patch:layer:0', 1);
    });
  });

  it('desenha as seções do DX10 e os 16 parâmetros', async () => {
    vi.mocked(window.electronAPI.vstParams).mockResolvedValue(paramsOf(DX_PARAMS));
    vi.mocked(window.electronAPI.vstLoaded).mockResolvedValue([
      pluginFor('preseter.dx', ['Bright E.Piano']),
    ]);

    renderWindow('dx', 'preseter.dx', DX_PARAMS);

    expect(await screen.findByText('Preseter DX10')).toBeInTheDocument();
    expect(screen.getByText('Postadora')).toBeInTheDocument();
    expect(screen.getByText('Modulador')).toBeInTheDocument();
    expect(screen.getByText('FM')).toBeInTheDocument();
    expect(screen.getByText('LFO e afinação')).toBeInTheDocument();
    for (const label of ['Attack', 'Decay', 'Release', 'Mod Init', 'Coarse', 'Waveform', 'LFO Rate']) {
      expect(screen.getByLabelText(label)).toBeInTheDocument();
    }
  });

  it('desenha as seções do JX10, os 24 parâmetros e o seletor de modo', async () => {
    vi.mocked(window.electronAPI.vstParams).mockResolvedValue(paramsOf(JX_PARAMS));
    vi.mocked(window.electronAPI.vstLoaded).mockResolvedValue([
      pluginFor('preseter.jx', ['5th Sweep Pad']),
    ]);

    renderWindow('jx', 'preseter.jx', JX_PARAMS);

    expect(await screen.findByText('Preseter JX10')).toBeInTheDocument();
    expect(screen.getByText('Osciladores')).toBeInTheDocument();
    expect(screen.getByText('Glide')).toBeInTheDocument();
    expect(screen.getByText('Filtro (VCF)')).toBeInTheDocument();
    expect(screen.getByText('Amplitude (ENV)')).toBeInTheDocument();
    for (const label of ['OSC Mix', 'OSC Tune', 'Gld Rate', 'VCF Freq', 'VCF Rel', 'ENV Att', 'Tuning']) {
      expect(screen.getByLabelText(label)).toBeInTheDocument();
    }
    expect(screen.getByText('P-LEGATO')).toBeInTheDocument();
  });
});

describe('NativeInstrumentWindow — Preseter Synth2', () => {
  const SYNTH2_PARAMS = SYNTH2_CONTROLS.map((control) => control.name);

  it('desenha as seções, a lista de patches .sy1 e o learn MIDI', async () => {
    vi.mocked(window.electronAPI.vstParams).mockResolvedValue(paramsOf(SYNTH2_PARAMS));
    vi.mocked(window.electronAPI.vstLoaded).mockResolvedValue([
      pluginFor('preseter.synth2', ['INIT']),
    ]);
    vi.mocked(window.electronAPI.vstPresetsList).mockResolvedValue({
      presets: [{
        id: 'sy1:/x/Meu.sy1',
        name: 'Meu Patch',
        category: 'Synth',
        source: 'sy1',
        pluginId: 'preseter.synth2',
        pluginName: 'Preseter Synth2',
        pluginPath: 'preseter.synth2',
        filePath: '/x/Meu.sy1',
        collection: 'Synth2',
        favorite: false,
        createdAt: 1,
        updatedAt: 1,
      }],
      status: { scanning: false, scanned: 0, total: 0 },
    });

    const onLearnMapping = vi.fn();
    const onClearMapping = vi.fn();
    render(
      <AppProvider>
        <NativeInstrumentWindow
          kind="synth2"
          layerId="patch:layer:0"
          assignment={assignmentFor('preseter.synth2')}
          onClose={vi.fn()}
          onSave={vi.fn()}
          mappings={[{
            id: 'm1',
            source: { type: 'cc', channel: 0, controllerNumber: 74 },
            patchId: 'patch-1',
            pluginPath: 'preseter.synth2',
            parameterId: '0',
            paramOwner: 'patch:layer:0',
          }]}
          onLearnMapping={onLearnMapping}
          onClearMapping={onClearMapping}
        />
      </AppProvider>
    );

    expect(await screen.findByText('Preseter Synth2')).toBeInTheDocument();
    expect(screen.getByText('OSC 1')).toBeInTheDocument();
    expect(screen.getByText('FILTRO')).toBeInTheDocument();
    expect(screen.getByText('ARPEGGIATOR')).toBeInTheDocument();

    expect(await screen.findByText('Meu Patch')).toBeInTheDocument();
    expect(screen.getByText('CC 74 · ch 1')).toBeInTheDocument();
    fireEvent.click(screen.getByTitle('Remover mapping'));
    expect(onClearMapping).toHaveBeenCalledWith('0');

    fireEvent.click(screen.getByText('Meu Patch'));
    await waitFor(() => {
      expect(window.electronAPI.vstPresetApply).toHaveBeenCalledWith('sy1:/x/Meu.sy1', 'patch:layer:0');
    });

    fireEvent.click(screen.getAllByText('MIDI')[0]);
    expect(screen.getByText('Aprender…')).toBeInTheDocument();
    expect(onLearnMapping).not.toHaveBeenCalled();
  });
});

describe('MIDI learn nos instrumentos nativos', () => {
  it('mostra o CC mapeado, arma com o botão direito e cancela com Esc', async () => {
    vi.mocked(window.electronAPI.vstParams).mockResolvedValue(paramsOf(PIANO_PARAMS));
    vi.mocked(window.electronAPI.vstLoaded).mockResolvedValue([
      pluginFor('preseter.piano', ['mda Piano']),
    ]);

    const onLearnMapping = vi.fn();
    const onClearMapping = vi.fn();
    render(
      <AppProvider>
        <NativeInstrumentWindow
          kind="piano"
          layerId="patch:layer:0"
          assignment={assignmentFor('preseter.piano')}
          onClose={vi.fn()}
          onSave={vi.fn()}
          mappings={[{
            id: 'm1',
            source: { type: 'cc', channel: 0, controllerNumber: 74 },
            patchId: 'patch-1',
            pluginPath: 'preseter.piano',
            parameterId: '1',
            paramOwner: 'patch:layer:0',
          }]}
          onLearnMapping={onLearnMapping}
          onClearMapping={onClearMapping}
        />
      </AppProvider>
    );

    const badge = await screen.findByRole('button', { name: 'MIDI de Release' });
    expect(badge).toHaveTextContent('CC 74');

    fireEvent.click(badge);
    expect(onClearMapping).toHaveBeenCalledWith('1');

    fireEvent.contextMenu(screen.getByLabelText('Release'));
    expect(screen.getByRole('button', { name: 'MIDI de Release' })).toHaveTextContent('Aprender…');

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.getByRole('button', { name: 'MIDI de Release' })).toHaveTextContent('CC 74');
    expect(onLearnMapping).not.toHaveBeenCalled();
  });
});

describe('NativeInstrumentWindow — órgão (Overdrive)', () => {
  const ORGAN_PARAMS = [
    "Drawbar 16'", "Drawbar 5 1/3'", "Drawbar 8'", "Drawbar 4'", "Drawbar 2 2/3'",
    "Drawbar 2'", "Drawbar 1 3/5'", "Drawbar 1 1/3'", "Drawbar 1'",
    'Overdrive', 'Reverb', 'Key click', 'Volume',
  ];

  it('mostra a seção Som no topo e desliga o drive com o botão Desligado', async () => {
    const organParams = paramsOf(ORGAN_PARAMS).map((param) =>
      param.name === 'Overdrive' ? { ...param, value: 0.1, defaultValue: 0.1 } : param
    );
    vi.mocked(window.electronAPI.vstParams).mockResolvedValue(organParams);
    vi.mocked(window.electronAPI.vstLoaded).mockResolvedValue([
      pluginFor('preseter.organ', ['Órgão']),
    ]);
    vi.mocked(window.electronAPI.vstSetParam).mockResolvedValue(true);

    renderWindow('organ', 'preseter.organ', ORGAN_PARAMS);

    expect(await screen.findByText('Preseter Organ')).toBeInTheDocument();
    expect(screen.getByText('Som')).toBeInTheDocument();
    const secaoSom = screen.getByText('Overdrive (drive)').closest('section') as HTMLElement;
    expect(secaoSom).not.toBeNull();
    // 10% (padrão) ligado: o botão Ligado está ativo.
    expect(within(secaoSom).getByRole('button', { name: 'Ligado' })).toHaveAttribute('aria-pressed', 'true');
    expect(within(secaoSom).getByRole('button', { name: 'Desligado' })).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(within(secaoSom).getByRole('button', { name: 'Desligado' }));
    await waitFor(() => {
      expect(window.electronAPI.vstSetParam).toHaveBeenCalledWith('patch:layer:0', '9', 0);
    });
  });
});
