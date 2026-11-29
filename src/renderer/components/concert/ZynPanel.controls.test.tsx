import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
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

const params = [
  param(0, 'Volume', 0.5, '0.0 dB'),
  param(1, 'Pan', 0.5, 'C'),
  param(2, 'Voices', 0.5, '32'),
  param(3, 'Key Shift', 0.5, '0'),
  param(4, 'Mono', 0, 'Off'),
  param(5, 'Vel Sensitivity', 0.5, '64'),
  param(6, 'Bend Range', 0.5, '2'),
  param(7, 'AD Engine', 0, '-1'),
  param(8, 'Legato', 0, 'Off'),
  param(9, 'Cutoff', 0.5, '64'),
  param(10, 'Resonance', 0.5, '64'),
  param(11, 'Filter Env Amount', 0.5, '0'),
  param(12, 'Detune', 0.5, '0'),
  param(13, 'Stereo Width', 0.5, '100'),
  param(14, 'Vibrato Rate', 0.5, '1.00'),
  param(15, 'Vibrato Depth', 0.5, '0'),
  param(16, 'Filter LFO Rate', 0.5, '1.00'),
  param(17, 'Filter LFO Depth', 0.5, '0'),
  param(18, 'Tremolo Rate', 0.5, '1.00'),
  param(19, 'Tremolo Depth', 0.5, '0'),
  param(20, 'PAD Engine', 0, '-1'),
];

const names = [
  'Fabrica/Rhodes · DX Rhodes 1',
  'Fabrica/Rhodes · DX Rhodes 2',
];

const renderPanel = () => {
  const onChange = vi.fn();
  render(
    <ZynPanel
      params={params}
      program={0}
      programNames={names}
      onChange={onChange}
      onProgram={() => undefined}
      onImport={() => undefined}
    />
  );
  return { onChange };
};

describe('ZynPanel — controles da primeira leva (Z4a)', () => {
  it('mostra Parte, Controladores e Motores', () => {
    renderPanel();
    expect(screen.getByText('Parte')).toBeInTheDocument();
    expect(screen.getByText('Controladores')).toBeInTheDocument();
    expect(screen.getByText('Motores')).toBeInTheDocument();
    expect(screen.getByLabelText('Vel Sensitivity')).toBeInTheDocument();
    expect(screen.getByLabelText('Bend Range')).toBeInTheDocument();
    expect(screen.getByLabelText('Cutoff')).toBeInTheDocument();
    expect(screen.getByLabelText('Resonance')).toBeInTheDocument();
    expect(screen.getByLabelText('ADsynth')).toBeInTheDocument();
    expect(screen.getByText('2 st')).toBeInTheDocument();
  });

  it('manda o nome e o valor normalizado de cada controle', () => {
    const { onChange } = renderPanel();

    fireEvent.change(screen.getByLabelText('Vel Sensitivity'), { target: { value: '0.8' } });
    expect(onChange).toHaveBeenCalledWith('Vel Sensitivity', 0.8);

    fireEvent.change(screen.getByLabelText('Cutoff'), { target: { value: '0.8' } });
    expect(onChange).toHaveBeenCalledWith('Cutoff', 0.8);

    fireEvent.change(screen.getByLabelText('ADsynth'), { target: { value: '1' } });
    expect(onChange).toHaveBeenCalledWith('AD Engine', 1);

    fireEvent.click(screen.getByRole('button', { name: 'Legato' }));
    expect(onChange).toHaveBeenCalledWith('Legato', 1);
  });

  it('mostra os controles da segunda leva (Z4b)', () => {
    renderPanel();
    expect(screen.getByText('LFO')).toBeInTheDocument();
    expect(screen.getByLabelText('Stereo Width')).toBeInTheDocument();
    expect(screen.getByLabelText('Detune')).toBeInTheDocument();
    expect(screen.getByLabelText('Filter Env Amount')).toBeInTheDocument();
    expect(screen.getByLabelText('Vibrato Depth')).toBeInTheDocument();
    expect(screen.getByLabelText('Filter LFO Depth')).toBeInTheDocument();
    expect(screen.getByLabelText('Tremolo Depth')).toBeInTheDocument();
    expect(screen.getByLabelText('PADsynth')).toBeInTheDocument();
  });

  it('envia largura, detune e LFO com o nome do parâmetro', () => {
    const { onChange } = renderPanel();

    fireEvent.change(screen.getByLabelText('Stereo Width'), { target: { value: '1' } });
    expect(onChange).toHaveBeenCalledWith('Stereo Width', 1);

    fireEvent.change(screen.getByLabelText('Detune'), { target: { value: '0.4' } });
    expect(onChange).toHaveBeenCalledWith('Detune', 0.4);

    fireEvent.change(screen.getByLabelText('Vibrato Depth'), { target: { value: '0.7' } });
    expect(onChange).toHaveBeenCalledWith('Vibrato Depth', 0.7);

    fireEvent.change(screen.getByLabelText('PADsynth'), { target: { value: '1' } });
    expect(onChange).toHaveBeenCalledWith('PAD Engine', 1);
  });
});
