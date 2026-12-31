import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import type { EngineParameter } from '@shared/engine-protocol';
import type { PresetPluginAssignment, VstPluginInfo } from '@shared/types';
import { AppProvider, useAppContext } from '../../context/AppContext';
import { NativeInstrumentWindow } from './NativeInstrumentWindow';
import { SYNTH2_CONTROLS } from './synth2Params';
import { createConcertState, createPreferences } from '../../../test/fixtures';
import {
  SGM_FAMILIES,
  SGM_NEUTRAL_DEFAULTS,
  SGM_PROGRAMS,
  sgmProgramDefaults,
} from '@shared/sgm-programs';
import { SGM_PERFORMANCES } from '@shared/sgm-performances';

// Janelas grandes (SGM, Synth2, Dexed): com a suíte inteira rodando, 5 s não bastam.
vi.setConfig({ testTimeout: 20000 });

/** Só desenha depois de as preferências chegarem (o tema vem delas). */
const ThemeReady: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { preferences } = useAppContext();
  return preferences ? <>{children}</> : null;
};

const PIANO_PARAMS = [
  'Master',
  'Close',
  'Room',
  'Amb',
  'String Resonance',
  'Key Off',
  'Pedal Noise',
  'Release',
  'Velocity Curve',
  'Dynamic Range',
  'Brightness',
  'Stereo Width',
  'Fine Tuning',
  'Transpose',
  'Polyphony',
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
    <AppProvider><ThemeReady>
      <NativeInstrumentWindow
        kind={kind}
        layerId="patch:layer:0"
        assignment={assignmentFor(pluginId)}
        onClose={onClose}
        onSave={onSave}
      />
    </ThemeReady></AppProvider>
  );
  return { onClose, onSave, parameters: paramsOf(names) };
}

beforeEach(() => {
  localStorage.clear();
  vi.mocked(window.electronAPI.concertInit).mockResolvedValue(createConcertState());
  vi.mocked(window.electronAPI.vstVoices).mockResolvedValue(0);
  vi.mocked(window.electronAPI.vstSetProgram).mockResolvedValue(null);
  vi.mocked(window.electronAPI.vstParams).mockResolvedValue([]);
  // Estes testes conferem o visual clássico; o visual novo tem testes próprios.
  vi.mocked(window.electronAPI.preferencesGet).mockResolvedValue(createPreferences({ instrumentTheme: 'classic' }));
});

describe('NativeInstrumentWindow — visual dos instrumentos', () => {
  it('usa o visual novo por padrão e o clássico quando a preferência pede', async () => {
    vi.mocked(window.electronAPI.preferencesGet).mockResolvedValue(createPreferences());
    vi.mocked(window.electronAPI.vstParams).mockResolvedValue(paramsOf(PIANO_PARAMS));
    vi.mocked(window.electronAPI.vstLoaded).mockResolvedValue([
      pluginFor('preseter.piano', ['Concert Grand', 'Brilhante']),
    ]);

    const first = render(
      <AppProvider><ThemeReady>
        <NativeInstrumentWindow kind="piano" layerId="patch:layer:0" assignment={assignmentFor('preseter.piano')} onClose={vi.fn()} onSave={vi.fn()} />
      </ThemeReady></AppProvider>
    );
    expect(await screen.findByText('Preseter Piano')).toBeInTheDocument();
    await waitFor(() => expect(document.querySelector('.pi-window')).not.toBeNull());
    expect(screen.getByRole('meter', { name: 'Nível do instrumento' })).toBeInTheDocument();
    first.unmount();

    const modernPrefs = await window.electronAPI.preferencesGet();
    vi.mocked(window.electronAPI.preferencesGet).mockResolvedValue({ ...modernPrefs, instrumentTheme: 'classic' });
    onTestFinished(() => { vi.mocked(window.electronAPI.preferencesGet).mockResolvedValue(modernPrefs); });
    render(
      <AppProvider><ThemeReady>
        <NativeInstrumentWindow kind="piano" layerId="patch:layer:0" assignment={assignmentFor('preseter.piano')} onClose={vi.fn()} onSave={vi.fn()} />
      </ThemeReady></AppProvider>
    );
    // As preferências chegam depois do primeiro desenho: espera o visual clássico.
    await waitFor(() => expect(window.electronAPI.preferencesGet).toHaveBeenCalled());
    await waitFor(() => expect(document.querySelector('.pi-window')).toBeNull());
    expect(screen.getByText('Preseter Piano')).toBeInTheDocument();
    expect(screen.getByText('NATIVO')).toBeInTheDocument();
    expect(screen.getByLabelText('Close')).toBeInTheDocument();
  });
});

describe('NativeInstrumentWindow — Preseter Piano (painel de palco)', () => {
  const STAGE_PARAMS = [
    ...PIANO_PARAMS,
    'Piano Model', 'Timbre',
    'EQ On', 'EQ Bass', 'EQ Mid', 'EQ Mid Freq', 'EQ Treble',
    'Comp On', 'Comp Amount',
    'Mod On', 'Mod Type', 'Mod Rate', 'Mod Depth',
    'Delay On', 'Delay Time', 'Delay Feedback', 'Delay Mix', 'Delay Ping Pong',
    'Reverb On', 'Reverb Type', 'Reverb Amount', 'Reverb Tone',
    'Peak Control',
  ];
  const indexOf = (name: string) => String(STAGE_PARAMS.indexOf(name));

  function renderStage(available = [true, true, false, true, true]) {
    vi.mocked(window.electronAPI.preferencesGet).mockResolvedValue(createPreferences());
    vi.mocked(window.electronAPI.vstParams).mockResolvedValue(paramsOf(STAGE_PARAMS));
    vi.mocked(window.electronAPI.vstLoaded).mockResolvedValue([
      { ...pluginFor('preseter.piano', ['Concert Grand', 'Brilhante']), pianoLoaded: true, pianoModel: 0, pianoAvailable: available },
    ]);
    render(
      <AppProvider><ThemeReady>
        <NativeInstrumentWindow kind="piano" layerId="patch:layer:0" assignment={assignmentFor('preseter.piano')} onClose={vi.fn()} onSave={vi.fn()} onOpenStore={vi.fn()} />
      </ThemeReady></AppProvider>
    );
  }

  it('troca o modelo, o timbre, o toque e a proteção de pico', async () => {
    renderStage();
    const models = await screen.findByRole('group', { name: 'Modelo de piano' });
    await waitFor(() => expect(within(models).getByRole('button', { name: 'Grand' })).toHaveAttribute('aria-pressed', 'true'));
    // O piano consulta o estado dos modelos ao abrir.
    await waitFor(() => expect(window.electronAPI.pianoLibrary).toHaveBeenCalledWith('patch:layer:0'));

    fireEvent.click(within(models).getByRole('button', { name: 'Upright' }));
    await waitFor(() => expect(window.electronAPI.vstSetParam).toHaveBeenCalledWith('patch:layer:0', indexOf('Piano Model'), 0.75));

    // Modelo sem biblioteca: marcado e com o aviso da Loja.
    fireEvent.click(within(models).getByRole('button', { name: 'C3' }));
    expect(await screen.findByText('· não baixado')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Abrir Loja' })).toBeInTheDocument();

    fireEvent.click(within(screen.getByRole('group', { name: 'Timbre' })).getByRole('button', { name: 'Bright' }));
    await waitFor(() => expect(window.electronAPI.vstSetParam).toHaveBeenCalledWith('patch:layer:0', indexOf('Timbre'), 1));
    fireEvent.click(within(screen.getByRole('group', { name: 'Toque' })).getByRole('button', { name: 'Pesado' }));
    await waitFor(() => expect(window.electronAPI.vstSetParam).toHaveBeenCalledWith('patch:layer:0', indexOf('Velocity Curve'), 2 / 3));

    fireEvent.click(screen.getByRole('button', { name: 'Proteção de pico' }));
    await waitFor(() => expect(window.electronAPI.vstSetParam).toHaveBeenCalledWith('patch:layer:0', indexOf('Peak Control'), 1));
    expect(screen.getByLabelText('Vozes')).toBeInTheDocument();
  });

  it('página FX: liga os efeitos e escolhe tipo e divisão do delay', async () => {
    renderStage();
    await screen.findByRole('group', { name: 'Modelo de piano' });
    fireEvent.click(screen.getByRole('button', { name: 'FX' }));
    for (const [label, name] of [['EQ', 'EQ On'], ['compressor', 'Comp On'], ['modulação', 'Mod On'], ['delay', 'Delay On'], ['reverb', 'Reverb On']]) {
      const toggle = await screen.findByRole('button', { name: `Ligar ${label}` });
      expect(toggle).toHaveAttribute('aria-pressed', 'false');
      fireEvent.click(toggle);
      await waitFor(() => expect(window.electronAPI.vstSetParam).toHaveBeenCalledWith('patch:layer:0', indexOf(name), 1));
    }
    fireEvent.click(within(screen.getByRole('group', { name: 'Tipo de modulação' })).getByRole('button', { name: 'Chorus' }));
    await waitFor(() => expect(window.electronAPI.vstSetParam).toHaveBeenCalledWith('patch:layer:0', indexOf('Mod Type'), 2 / 3));
    fireEvent.change(screen.getByLabelText('Divisão do delay'), { target: { value: '5' } });
    await waitFor(() => expect(window.electronAPI.vstSetParam).toHaveBeenCalledWith('patch:layer:0', indexOf('Delay Time'), 5 / 7));
    fireEvent.click(within(screen.getByRole('group', { name: 'Tipo de reverb' })).getByRole('button', { name: 'Hall' }));
    await waitFor(() => expect(window.electronAPI.vstSetParam).toHaveBeenCalledWith('patch:layer:0', indexOf('Reverb Type'), 1));
    for (const label of ['Grave', 'Médio', 'Freq. médio', 'Agudo', 'Quantidade', 'Velocidade', 'Profundidade', 'Repetições', 'Mix', 'Brilho']) {
      expect(screen.getAllByLabelText(label).length).toBeGreaterThan(0);
    }
  });
});

describe('NativeInstrumentWindow — instrumentos MDA', () => {
  it('mostra as seções e os 15 knobs do Preseter Piano (Salamander)', async () => {
    vi.mocked(window.electronAPI.vstParams).mockResolvedValue(paramsOf(PIANO_PARAMS));
    vi.mocked(window.electronAPI.vstLoaded).mockResolvedValue([
      pluginFor('preseter.piano', ['Concert Grand', 'Brilhante']),
    ]);

    renderWindow('piano', 'preseter.piano', PIANO_PARAMS);

    expect(await screen.findByText('Preseter Piano')).toBeInTheDocument();
    expect(screen.getByText('Microfones e volume')).toBeInTheDocument();
    expect(screen.getByText('Ressonâncias')).toBeInTheDocument();
    expect(screen.getByText('Toque e timbre')).toBeInTheDocument();
    expect(screen.getByText('Afinação e vozes')).toBeInTheDocument();
    for (const label of ['Close', 'Room', 'Amb', 'Master', 'String', 'Key Off', 'Pedal', 'Release',
      'Curva', 'Dynamic Range', 'Brilho', 'Largura', 'Fine tuning', 'Transpose', 'Vozes']) {
      expect(screen.getByLabelText(label)).toBeInTheDocument();
    }
  });

  it('manda o índice certo ao girar um knob e ao trocar o preset', async () => {
    vi.mocked(window.electronAPI.vstParams).mockResolvedValue(paramsOf(PIANO_PARAMS));
    vi.mocked(window.electronAPI.vstLoaded).mockResolvedValue([
      pluginFor('preseter.piano', ['Concert Grand', 'Brilhante']),
    ]);

    renderWindow('piano', 'preseter.piano', PIANO_PARAMS);

    const room = await screen.findByLabelText('Room');
    // O knob aparece antes de os parâmetros chegarem do motor: repete o gesto.
    await waitFor(() => {
      fireEvent.change(room, { target: { value: '0.8' } });
      expect(window.electronAPI.vstSetParam).toHaveBeenCalledWith('patch:layer:0', '2', 0.8);
    });

    const preset = screen.getByLabelText('Preset do instrumento');
    expect(screen.getByText('Concert Grand')).toBeInTheDocument();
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
      <AppProvider><ThemeReady>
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
      </ThemeReady></AppProvider>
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
      pluginFor('preseter.piano', ['Concert Grand']),
    ]);

    const onLearnMapping = vi.fn();
    const onClearMapping = vi.fn();
    render(
      <AppProvider><ThemeReady>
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
            parameterId: '7',
            paramOwner: 'patch:layer:0',
          }]}
          onLearnMapping={onLearnMapping}
          onClearMapping={onClearMapping}
        />
      </ThemeReady></AppProvider>
    );

    const badge = await screen.findByRole('button', { name: 'MIDI de Release' });
    expect(badge).toHaveTextContent('CC 74');

    fireEvent.click(badge);
    expect(onClearMapping).toHaveBeenCalledWith('7');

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

describe('NativeInstrumentWindow — Preseter SGM', () => {
  const LETTERS = ['A', 'B', 'C', 'D'] as const;
  const SGM_SOUND_KEYS = Object.keys(SGM_NEUTRAL_DEFAULTS);
  const PROG_ORG = SGM_PROGRAMS.findIndex((program) => program.bank === 0 && program.program === 18);
  const PROG_PIANO = SGM_PROGRAMS.findIndex((program) => program.bank === 0 && program.program === 0);
  const GLOBAL_DEFAULTS: Record<string, number> = {
    Mode: 0,
    'Master Volume': 60 / 72,
    'Master Pan': 0.5,
    'Master Width': 0.5,
    'Master Transpose': 0.5,
    'Master Fine': 0.5,
    'Master Reverb': 0,
    'Master Reverb Type': 0.5,
    'Master Delay': 0,
    'Master Delay Time': 0.35,
    'Master Delay Feedback': 0.35,
  };

  function buildSgmParams(options: {
    program?: number;
    partPrograms?: number[];
    enabled?: boolean[];
    mode?: number;
  } = {}): EngineParameter[] {
    const list: EngineParameter[] = [];
    const push = (name: string, value: number, defaultValue = value) => {
      list.push({
        index: list.length, id: String(list.length), name, label: '',
        value, defaultValue, text: '', stepCount: 0, automatable: true,
      });
    };
    const programs = options.partPrograms ?? [options.program ?? PROG_ORG, PROG_PIANO, PROG_PIANO, PROG_PIANO];
    for (let part = 0; part < 4; part += 1) {
      const letter = LETTERS[part];
      const programIndex = programs[part] ?? 0;
      const family = SGM_FAMILIES[SGM_PROGRAMS[programIndex]?.family ?? 'piano'];
      const values = { ...SGM_NEUTRAL_DEFAULTS, ...(family?.defaults ?? {}) };
      for (const key of SGM_SOUND_KEYS) {
        push(`${letter} ${key}`, values[key] ?? 0, SGM_NEUTRAL_DEFAULTS[key] ?? 0);
      }
      push(`${letter} Enabled`, options.enabled?.[part] === false ? 0 : (options.enabled?.[part] ?? part === 0 ? 1 : 0), part === 0 ? 1 : 0);
      push(`${letter} Solo`, 0);
      push(`${letter} Volume`, 60 / 72);
      push(`${letter} Pan`, 0.5);
      push(`${letter} Transpose`, 0.5);
      push(`${letter} Key Low`, 0);
      push(`${letter} Key High`, 1);
      push(`${letter} Vel Low`, 0);
      push(`${letter} Vel High`, 1);
      push(`${letter} Program`, programIndex / (SGM_PROGRAMS.length - 1), 0);
    }
    for (const [name, value] of Object.entries(GLOBAL_DEFAULTS)) {
      push(name, name === 'Mode' ? (options.mode ?? 0) : value);
    }
    // Arpejador/gate por parte (no fim da lista, como no motor).
    for (const letter of LETTERS) {
      push(`${letter} Arp Mode`, 0);
      push(`${letter} Arp Rate`, 0.6);
      push(`${letter} Arp Octaves`, 0);
      push(`${letter} Arp Gate`, 0.5);
      push(`${letter} Arp Hold`, 0);
    }
    return list;
  }

  const paramIndex = (params: EngineParameter[], name: string) =>
    params.find((item) => item.name === name)?.index ?? -1;

  const sgmProgramNames = () =>
    [...SGM_PROGRAMS, ...SGM_PERFORMANCES].map((item) => item.name);

  const sgmPlugin = (program = PROG_ORG, extra: Partial<VstPluginInfo> = {}) => ({
    ...pluginFor('preseter.sgm', sgmProgramNames()),
    program,
    sgmLoaded: true,
    sgmPath: '/home/rafa/PreseterSons/Archive/SGM/SGM-V2.01.sf2',
    ...extra,
  });

  const renderWindowWith = (params: EngineParameter[], program = PROG_ORG, extra?: Partial<VstPluginInfo>) => {
    vi.mocked(window.electronAPI.vstParams).mockResolvedValue(params);
    vi.mocked(window.electronAPI.vstLoaded).mockResolvedValue([sgmPlugin(program, extra)]);
    vi.mocked(window.electronAPI.vstSetParam).mockResolvedValue(true);
    vi.mocked(window.electronAPI.vstSetProgram).mockResolvedValue(null);
    render(
      <AppProvider><ThemeReady>
        <NativeInstrumentWindow
          kind="sgm"
          layerId="patch:layer:0"
          assignment={{ ...assignmentFor('preseter.sgm'), programIndex: program }}
          onClose={vi.fn()}
          onSave={vi.fn()}
          onOpenStore={vi.fn()}
        />
      </ThemeReady></AppProvider>
    );
  };

  it('mostra o navegador, os painéis da família, rodas e teclado proporcional', async () => {
    renderWindowWith(buildSgmParams({ program: PROG_ORG }));

    expect(await screen.findByText('Preseter SGM')).toBeInTheDocument();
    expect((await screen.findAllByText('Organ 3')).length).toBeGreaterThan(0);
    expect(screen.getByText('TIMBRE')).toBeInTheDocument();
    expect(screen.getByText('EFEITOS DO INSTRUMENTO')).toBeInTheDocument();
    expect(screen.getByText('AFINAÇÃO')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Órgão' })).toBeInTheDocument();
    expect(screen.getByLabelText('Mostrar variações de banco')).toBeInTheDocument();
    expect(screen.getByText('Variações (111)')).toBeInTheDocument();
    for (const label of ['Leslie', 'Drive', 'Attack', 'Release', 'Chorus', 'Reverb', 'Fine', 'Transpose', 'Pitch Bend', 'Grave', 'Médio', 'Agudo']) {
      expect(screen.getByText(label)).toBeInTheDocument();
    }
    expect(screen.getByLabelText('Drive valor')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'MIDI de Drive' })).toBeInTheDocument();
    expect(screen.getByTitle('Pitch')).toBeInTheDocument();
    expect(screen.getByTitle('Modulação')).toBeInTheDocument();
    expect(screen.getByLabelText('Teclado do Preseter SGM')).toHaveStyle({ height: '120px' });
    expect(screen.getByLabelText('C4')).toBeInTheDocument();
  }, 20000);

  it('aceita número digitado, duplo clique volta ao padrão e troca de programa', async () => {
    const params = buildSgmParams({ program: PROG_ORG });
    renderWindowWith(params);

    const attackInput = await screen.findByLabelText('Attack valor');
    fireEvent.focus(attackInput);
    fireEvent.change(attackInput, { target: { value: '200' } });
    fireEvent.keyDown(attackInput, { key: 'Enter' });
    await waitFor(() => {
      const call = vi.mocked(window.electronAPI.vstSetParam).mock.calls.find(
        ([, paramId]) => paramId === String(paramIndex(params, 'A Attack')),
      );
      expect(call).toBeDefined();
      expect(call?.[0]).toBe('patch:layer:0');
      expect(call?.[2]).toBeCloseTo(Math.sqrt(200 / 2000), 4);
    });

    vi.mocked(window.electronAPI.vstSetParam).mockClear();
    const chorusKnob = screen.getByLabelText('Chorus');
    expect(chorusKnob).toHaveAttribute('type', 'range');
    fireEvent.doubleClick(chorusKnob);
    await waitFor(() => {
      expect(window.electronAPI.vstSetParam).toHaveBeenCalledWith(
        'patch:layer:0',
        String(paramIndex(params, 'A Chorus')),
        sgmProgramDefaults(PROG_ORG).Chorus,
      );
    });

    fireEvent.click(screen.getByLabelText('Próximo preset'));
    await waitFor(() => {
      expect(window.electronAPI.vstSetProgram).toHaveBeenCalledWith('patch:layer:0', PROG_ORG + 1);
    });
  }, 20000);

  it('avisa quando a biblioteca SGM falta e abre a Loja', async () => {
    renderWindowWith(buildSgmParams({ program: PROG_ORG }), PROG_ORG,
      { sgmLoaded: false, sgmError: 'Biblioteca SGM (SGM-V2.01) não encontrada' });

    expect(await screen.findByText('Biblioteca SGM (SGM-V2.01) não encontrada.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Abrir Loja' }));
  }, 20000);

  it('visual novo: janela única com 4 partes, arpejador e FX gerais no modo Performance', async () => {
    vi.mocked(window.electronAPI.preferencesGet).mockResolvedValue(createPreferences());
    const params = buildSgmParams({ mode: 1, enabled: [true, true, true, true] });
    renderWindowWith(params);

    // Os parâmetros chegam depois do primeiro desenho (modo Programa = 1 parte).
    expect(await screen.findByLabelText('Som da parte D', {}, { timeout: 4000 })).toBeInTheDocument();
    expect(screen.getByLabelText('Som da parte A')).toBeInTheDocument();
    expect(screen.getByText('Editar parte')).toBeInTheDocument();
    expect(screen.getByText('FX 1 · Reverb')).toBeInTheDocument();
    expect(screen.getByText('FX 2 · Delay')).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Teclado do instrumento' })).toBeInTheDocument();

    // ARP da parte B: liga o gate (último modo) e escolhe 1/8.
    fireEvent.click(screen.getAllByRole('tab', { name: 'ARP' })[1]);
    fireEvent.change(screen.getByLabelText('Arpejador da parte B'), { target: { value: '6' } });
    await waitFor(() => expect(window.electronAPI.vstSetParam).toHaveBeenCalledWith(
      'patch:layer:0', String(paramIndex(params, 'B Arp Mode')), 1,
    ));
    fireEvent.change(screen.getByLabelText('Divisão do arpejador da parte B'), { target: { value: '1' } });
    await waitFor(() => expect(window.electronAPI.vstSetParam).toHaveBeenCalledWith(
      'patch:layer:0', String(paramIndex(params, 'B Arp Rate')), 0.2,
    ));

    const otherPiano = SGM_PROGRAMS.findIndex((item, index) => item.family === 'piano' && !item.variation && index !== PROG_PIANO);
    fireEvent.change(screen.getByLabelText('Som da parte B'), { target: { value: String(otherPiano) } });
    await waitFor(() => expect(window.electronAPI.vstSetParam).toHaveBeenCalledWith(
      'patch:layer:0', String(paramIndex(params, 'B Program')), otherPiano / (SGM_PROGRAMS.length - 1),
    ));

    fireEvent.click(screen.getByRole('switch', { name: 'Parte C ligada' }));
    await waitFor(() => expect(window.electronAPI.vstSetParam).toHaveBeenCalledWith(
      'patch:layer:0', String(paramIndex(params, 'C Enabled')), 0,
    ));
  });

  it('mostra as abas GERAL e A–D no modo Performance e carrega performance', async () => {
    const params = buildSgmParams({
      program: PROG_ORG, partPrograms: [PROG_ORG, PROG_PIANO, PROG_PIANO, PROG_PIANO],
      enabled: [true, true, false, false], mode: 1,
    });
    renderWindowWith(params, PROG_ORG);

    expect(await screen.findByRole('button', { name: 'GERAL' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Parte A/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Parte B/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Parte C/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Parte D/ })).toBeInTheDocument();
    expect(screen.getByText('CAMADA A')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ligada' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'MIDI de Ligada' })).toBeInTheDocument();
    expect(screen.getByText('Volume')).toBeInTheDocument();
    expect(screen.getByText('Tecla mín.')).toBeInTheDocument();
    expect(screen.getAllByLabelText(/^Volume da parte [A-D]$/)).toHaveLength(4);
    expect(screen.getByLabelText('Volume A valor')).toBeInTheDocument();
    vi.mocked(window.electronAPI.vstSetParam).mockClear();
    fireEvent.change(screen.getByLabelText('Volume da parte B'), { target: { value: '0.5' } });
    await waitFor(() => {
      expect(window.electronAPI.vstSetParam).toHaveBeenCalledWith(
        'patch:layer:0', String(paramIndex(params, 'B Volume')), 0.5,
      );
    });

    expect(screen.getByRole('button', { name: `Performances (${SGM_PERFORMANCES.length})` })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'GERAL' }));
    expect(screen.getByText('PERFORMANCE · GERAL')).toBeInTheDocument();
    expect(screen.getByText('Volume geral')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'MIDI de Volume geral' })).toBeInTheDocument();
    expect(screen.getByText('Largura')).toBeInTheDocument();
    expect(screen.getByText('EFEITOS DA PERFORMANCE')).toBeInTheDocument();
    expect(screen.getByText('Tempo do delay')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: `Performances (${SGM_PERFORMANCES.length})` }));
    expect(screen.getByLabelText('Buscar performance SGM')).toBeInTheDocument();
    const firstPerf = SGM_PERFORMANCES[0];
    const search = screen.getByLabelText('Buscar performance SGM');
    fireEvent.change(search, { target: { value: firstPerf.name } });
    const item = await screen.findByRole('button', { name: new RegExp(firstPerf.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')) });
    fireEvent.click(item);
    await waitFor(() => {
      expect(window.electronAPI.vstSetProgram).toHaveBeenCalledWith('patch:layer:0', SGM_PROGRAMS.length);
    });
  }, 60000);
});

describe('Preseter SGM — teclado, variações e mod wheel', () => {
  const LETTERS = ['A', 'B', 'C', 'D'] as const;
  const SGM_SOUND_KEYS = Object.keys(SGM_NEUTRAL_DEFAULTS);
  const ORGAN_INDEX = SGM_PROGRAMS.findIndex((program) => program.bank === 0 && program.program === 18);
  const GLOBAL_DEFAULTS: Record<string, number> = {
    Mode: 0, 'Master Volume': 60 / 72, 'Master Pan': 0.5, 'Master Width': 0.5,
    'Master Transpose': 0.5, 'Master Fine': 0.5, 'Master Reverb': 0,
    'Master Reverb Type': 0.5, 'Master Delay': 0, 'Master Delay Time': 0.35,
    'Master Delay Feedback': 0.35,
  };
  const buildParams = (program = ORGAN_INDEX): EngineParameter[] => {
    const list: EngineParameter[] = [];
    const push = (name: string, value: number, defaultValue = value) => {
      list.push({
        index: list.length, id: String(list.length), name, label: '',
        value, defaultValue, text: '', stepCount: 0, automatable: true,
      });
    };
    for (let part = 0; part < 4; part += 1) {
      const letter = LETTERS[part];
      const pIdx = part === 0 ? program : 0;
      const fam = SGM_FAMILIES[SGM_PROGRAMS[pIdx].family];
      const values = { ...SGM_NEUTRAL_DEFAULTS, ...fam.defaults };
      for (const key of SGM_SOUND_KEYS) push(`${letter} ${key}`, values[key] ?? 0, SGM_NEUTRAL_DEFAULTS[key] ?? 0);
      push(`${letter} Enabled`, part === 0 ? 1 : 0, part === 0 ? 1 : 0);
      push(`${letter} Solo`, 0);
      push(`${letter} Volume`, 60 / 72);
      push(`${letter} Pan`, 0.5);
      push(`${letter} Transpose`, 0.5);
      push(`${letter} Key Low`, 0);
      push(`${letter} Key High`, 1);
      push(`${letter} Vel Low`, 0);
      push(`${letter} Vel High`, 1);
      push(`${letter} Program`, pIdx / (SGM_PROGRAMS.length - 1), 0);
    }
    for (const [name, value] of Object.entries(GLOBAL_DEFAULTS)) push(name, value);
    return list;
  };
  const renderSgm = (program = ORGAN_INDEX) => {
    vi.mocked(window.electronAPI.vstParams).mockResolvedValue(buildParams(program));
    vi.mocked(window.electronAPI.vstLoaded).mockResolvedValue([{
      ...pluginFor('preseter.sgm', [...SGM_PROGRAMS, ...SGM_PERFORMANCES].map((item) => item.name)),
      program,
      sgmLoaded: true,
      sgmPath: '/home/rafa/PreseterSons/Archive/SGM/SGM-V2.01.sf2',
    }]);
    vi.mocked(window.electronAPI.vstSetProgram).mockResolvedValue(null);
    render(
      <AppProvider><ThemeReady>
        <NativeInstrumentWindow
          kind="sgm"
          layerId="patch:layer:0"
          assignment={{ ...assignmentFor('preseter.sgm'), programIndex: program }}
          onClose={vi.fn()}
          onSave={vi.fn()}
        />
      </ThemeReady></AppProvider>,
    );
  };

  it('toca ao clicar nas teclas da tela e responde às teclas do PC', async () => {
    renderSgm();
    const c4 = await screen.findByLabelText('C4');
    vi.mocked(window.electronAPI.engineMidi).mockClear();
    fireEvent.pointerDown(c4, { pointerId: 1 });
    await waitFor(() => {
      expect(window.electronAPI.engineMidi).toHaveBeenCalledWith([0x90, 60, 100]);
    });
    fireEvent.pointerUp(c4, { pointerId: 1 });
    await waitFor(() => {
      expect(window.electronAPI.engineMidi).toHaveBeenCalledWith([0x80, 60, 0]);
    });

    vi.mocked(window.electronAPI.engineMidi).mockClear();
    fireEvent.keyDown(window, { key: 'a' });
    await waitFor(() => {
      expect(window.electronAPI.engineMidi).toHaveBeenCalledWith([0x90, 60, 100]);
    });
    fireEvent.keyUp(window, { key: 'a' });
    await waitFor(() => {
      expect(window.electronAPI.engineMidi).toHaveBeenCalledWith([0x80, 60, 0]);
    });
  }, 20000);

  it('mostra a contagem de variações do grupo filtrado', async () => {
    renderSgm();
    expect((await screen.findAllByText('Organ 3')).length).toBeGreaterThan(0);
    const padsVariations = SGM_PROGRAMS.filter((item) => item.family === 'pads' && item.variation).length;
    fireEvent.click(screen.getByRole('button', { name: 'Pads' }));
    expect(await screen.findByText(`Variações (${padsVariations})`)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Todas' }));
    expect(await screen.findByText('Variações (111)')).toBeInTheDocument();
  }, 20000);

  it('separa Leads de Pads e Étnicos de Percussão no navegador', async () => {
    renderSgm();
    expect((await screen.findAllByText('Organ 3')).length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: 'Leads' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Étnicos' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Étnicos' }));
    expect((await screen.findAllByText('Sitar')).length).toBeGreaterThan(0);
    expect(screen.queryByText('Tinkle Bell')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Leads' }));
    expect((await screen.findAllByText('Square Wave')).length).toBeGreaterThan(0);
  }, 20000);
});

describe('NativeInstrumentWindow — visual novo do Dexed e do Zyn', () => {
  beforeEach(() => {
    vi.mocked(window.electronAPI.preferencesGet).mockResolvedValue(createPreferences());
    vi.mocked(window.electronAPI.vstSetParam).mockResolvedValue(true);
  });

  const renderKind = (kind: 'dexed' | 'zyn', params: EngineParameter[], programNames: string[]) => {
    vi.mocked(window.electronAPI.vstParams).mockResolvedValue(params);
    vi.mocked(window.electronAPI.vstLoaded).mockResolvedValue([pluginFor(`preseter.${kind}`, programNames)]);
    render(
      <AppProvider><ThemeReady>
        <NativeInstrumentWindow kind={kind} layerId="patch:layer:0" assignment={assignmentFor(`preseter.${kind}`)} onClose={vi.fn()} onSave={vi.fn()} />
      </ThemeReady></AppProvider>
    );
  };

  it('Dexed: algoritmo com diagrama, 6 operadores e envelope do operador escolhido', async () => {
    const names = ['Algorithm', 'Feedback', 'Lfo Rate', 'Lfo Waveform'];
    for (let op = 1; op <= 6; op += 1) {
      names.push(`OP${op} Output Level`, `OP${op} Frequency Coarse`, `OP${op} Frequency Fine`, `OP${op} Detune`, `Op${op} switch`, `OP${op} Mode`);
      for (let n = 1; n <= 4; n += 1) names.push(`OP${op} Eg Rate${n}`, `OP${op} Eg Level${n}`);
    }
    const params = paramsOf(names).map((item) => (item.name === 'Algorithm' ? { ...item, value: 0, text: '1' } : item));
    renderKind('dexed', params, ['Factory · E.Piano 1']);

    expect(await screen.findByLabelText('Algoritmo 1')).toBeInTheDocument();
    expect(screen.getByText('Operators')).toBeInTheDocument();
    expect(screen.getByLabelText('OP6 Output Level')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Próximo algoritmo' }));
    await waitFor(() => expect(window.electronAPI.vstSetParam).toHaveBeenCalledWith('patch:layer:0', '0', 1 / 31));

    fireEvent.click(screen.getByRole('button', { name: '3' }));
    expect(screen.getByText('Envelope · OP3')).toBeInTheDocument();
  });

  it('Zyn: OSC, matriz dos motores, filtro e FX com valores do motor', async () => {
    const names = ['AD Waveform', 'AD Unison Size', 'AD Unison Detune', 'AD Unison Stereo', 'AD Engine', 'AD Volume',
      'Cutoff', 'Resonance', 'Filter Env Amount', 'Detune', 'Amp Attack', 'Amp Decay', 'Amp Sustain', 'Amp Release',
      'Vibrato Rate', 'Vibrato Depth', 'Vibrato Wave', 'FX1 Type', 'FX1 Bypass', 'FX1 P1'];
    const params = paramsOf(names).map((item) => (
      item.name === 'AD Engine' ? { ...item, text: '-1', value: 0 } : item.name === 'FX1 Type' ? { ...item, text: '-1', value: 0 } : item));
    renderKind('zyn', params, ['Pads · Zyn Pad']);

    expect(await screen.findByText('Matrix · motores')).toBeInTheDocument();
    expect(screen.getByText('ENV / LFO')).toBeInTheDocument();
    expect(screen.getByText('Efeito do preset')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Forma de onda do ADsynth'), { target: { value: '3' } });
    await waitFor(() => expect(window.electronAPI.vstSetParam).toHaveBeenCalledWith('patch:layer:0', '0', 4 / 17));

    fireEvent.click(within(screen.getByRole('group', { name: 'ADsynth: estado' })).getByRole('button', { name: 'Off' }));
    await waitFor(() => expect(window.electronAPI.vstSetParam).toHaveBeenCalledWith('patch:layer:0', '4', 0.5));

    fireEvent.click(screen.getByRole('button', { name: 'Presets' }));
    expect(await screen.findByLabelText('Programa do Zyn')).toBeInTheDocument();
  });
});
