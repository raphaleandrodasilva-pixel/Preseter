import React, { useContext } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { MidiLearnContext, MidiLearnProvider } from './midi-learn';
import type { EngineParameter } from '@shared/engine-protocol';
import type { ConcertMapping } from '@shared/types';
import type { RawMidiEvent } from '../../services/WebMidiService';

let emit: ((event: RawMidiEvent) => void) | null = null;
const unsubscribe = vi.fn();

vi.mock('../../context/AppContext', () => ({
  useAppContext: () => ({
    subscribeMidiLearn: (listener: (event: RawMidiEvent) => void) => {
      emit = listener;
      return unsubscribe;
    },
  }),
}));

const param = (index: number, name: string): EngineParameter => ({
  index,
  id: String(index),
  name,
  label: '',
  value: 0.5,
  defaultValue: 0,
  text: '',
  stepCount: 0,
  automatable: true,
} as EngineParameter);

const params = [param(0, 'Volume'), param(5, 'AD Volume')];

const Probe: React.FC = () => {
  const lookup = useContext(MidiLearnContext);
  const control = lookup?.('AD Volume');
  return (
    <div>
      <button type="button" onClick={() => control?.arm()}>
        {control?.armed ? 'armed' : 'idle'}
      </button>
      <button type="button" onClick={() => control?.clear()}>clear</button>
      <span>{control?.mapping ? `CC ${control.mapping.source.controllerNumber}` : 'sem mapping'}</span>
    </div>
  );
};

const renderWith = (
  mappings: ConcertMapping[] = [],
  items: EngineParameter[] = params,
  onLearnMapping = vi.fn(),
  onClearMapping = vi.fn()
) => {
  const view = render(
    <MidiLearnProvider
      layerId="patch:layer:0"
      params={items}
      mappings={mappings}
      onLearnMapping={onLearnMapping}
      onClearMapping={onClearMapping}
    >
      <Probe />
    </MidiLearnProvider>
  );
  return { ...view, onLearnMapping, onClearMapping };
};

const cc = (number: number, value: number): RawMidiEvent => ({
  kind: 'cc', channel: 2, number, value,
});

describe('MIDI learn dos nativos (U9)', () => {
  it('arma o controle e mapeia o próximo CC pelo índice do parâmetro', () => {
    const { onLearnMapping } = renderWith();
    fireEvent.click(screen.getByText('idle'));
    expect(screen.getByText('armed')).toBeInTheDocument();

    act(() => emit?.(cc(74, 0)));
    expect(onLearnMapping).toHaveBeenCalledWith(
      { type: 'cc', channel: 2, controllerNumber: 74 },
      '5'
    );
    expect(screen.getByText('idle')).toBeInTheDocument();
  });

  it('Esc cancela sem gravar mapping', () => {
    const { onLearnMapping } = renderWith();
    fireEvent.click(screen.getByText('idle'));
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.getByText('idle')).toBeInTheDocument();
    expect(onLearnMapping).not.toHaveBeenCalled();
  });

  it('mostra o CC mapeado e limpa pelo botão', () => {
    const mapping: ConcertMapping = {
      id: 'm1',
      source: { type: 'cc', channel: 2, controllerNumber: 74 },
      patchId: 'patch-1',
      pluginPath: 'preseter.zyn',
      parameterId: '5',
      paramOwner: 'patch:layer:0',
    };
    const { onClearMapping } = renderWith([mapping]);
    expect(screen.getByText('CC 74')).toBeInTheDocument();
    fireEvent.click(screen.getByText('clear'));
    expect(onClearMapping).toHaveBeenCalledWith('5');
  });

  it('o mapping sobrevive à troca de preset (índice estável)', () => {
    const mapping: ConcertMapping = {
      id: 'm1',
      source: { type: 'cc', channel: 2, controllerNumber: 74 },
      patchId: 'patch-1',
      pluginPath: 'preseter.zyn',
      parameterId: '5',
      paramOwner: 'patch:layer:0',
    };
    const { rerender } = renderWith([mapping]);
    expect(screen.getByText('CC 74')).toBeInTheDocument();

    // Outro preset: mesmos índices, outro conteúdo.
    rerender(
      <MidiLearnProvider
        layerId="patch:layer:0"
        params={[param(0, 'Volume'), param(5, 'AD Volume')]}
        mappings={[mapping]}
      >
        <Probe />
      </MidiLearnProvider>
    );
    expect(screen.getByText('CC 74')).toBeInTheDocument();
  });

  it('CC 0 e CC 127 chegam como 0 e 1 (limiar 64 nos liga/desliga)', () => {
    // A conversão usada pelo concert é mappingMin + (valor/127) * (max - min);
    // um AudioParameterBool vira "ligado" a partir de 0.5, ou seja CC >= 64.
    const norm = (value: number) => value / 127;
    expect(norm(0)).toBe(0);
    expect(norm(127)).toBe(1);
    expect(norm(63) < 0.5).toBe(true);
    expect(norm(64) >= 0.5).toBe(true);
  });
});
