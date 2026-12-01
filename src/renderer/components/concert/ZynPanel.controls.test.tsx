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
  param(21, 'AD Filter Cutoff', 0.5, '0.00'),
  param(22, 'AD Filter Q', 0.5, '1.00'),
  param(23, 'AD Filter Type', 0.5, '-1'),
  param(24, 'AD Filter Category', 0.5, '0'),
  param(25, 'AD Filter Stages', 0.5, '1'),
  param(26, 'AD Punch Strength', 0.5, '0'),
  param(27, 'AD Punch Time', 0.5, '0'),
  param(28, 'AD Punch Stretch', 0.5, '0'),
  param(29, 'AD Punch Velocity', 0.5, '0'),
  param(30, 'SUB Filter Enabled', 0.5, '-1'),
  param(31, 'SUB Filter Cutoff', 0.5, '0.00'),
  param(32, 'SUB Filter Q', 0.5, '1.00'),
  param(33, 'SUB Filter Type', 0.5, '-1'),
  param(34, 'SUB Filter Category', 0.5, '0'),
  param(35, 'SUB Filter Stages', 0.5, '1'),
  param(36, 'PAD Filter Cutoff', 0.5, '0.00'),
  param(37, 'PAD Filter Q', 0.5, '1.00'),
  param(38, 'PAD Filter Type', 0.5, '-1'),
  param(39, 'PAD Filter Category', 0.5, '0'),
  param(40, 'PAD Filter Stages', 0.5, '1'),
  param(41, 'AD Waveform', 0.5, '-1'),
  param(42, 'AD Wave Shape', 0.5, '-1'),
  param(43, 'SUB Stages', 0.5, '-1'),
  param(44, 'SUB Bandwidth', 0.5, '-1'),
  param(45, 'SUB Magnitude Type', 0.5, '-1'),
  param(46, 'SUB Bandwidth Stretch', 0.5, '-1'),
  param(47, 'PAD Bandwidth', 0.5, '-1'),
  param(48, 'PAD Bandwidth Scale', 0.5, '-1'),
  param(49, 'PAD Profile', 0.5, '-1'),
  param(50, 'PAD Quality', 0.5, '-1'),
  param(51, 'AD Amp Attack', 0.5, '1.00'),
  param(52, 'AD Amp Decay', 0.5, '1.00'),
  param(53, 'AD Amp Sustain', 0.5, '0'),
  param(54, 'AD Amp Release', 0.5, '1.00'),
  param(55, 'AD Filter Amount', 0.5, '0'),
  param(56, 'SUB Amp Attack', 0.5, '1.00'),
  param(57, 'SUB Amp Decay', 0.5, '1.00'),
  param(58, 'SUB Amp Sustain', 0.5, '0'),
  param(59, 'SUB Amp Release', 0.5, '1.00'),
  param(60, 'SUB Filter Amount', 0.5, '0'),
  param(61, 'PAD Amp Attack', 0.5, '1.00'),
  param(62, 'PAD Amp Decay', 0.5, '1.00'),
  param(63, 'PAD Amp Sustain', 0.5, '0'),
  param(64, 'PAD Amp Release', 0.5, '1.00'),
  param(65, 'PAD Filter Amount', 0.5, '0'),
  param(66, 'Vibrato Wave', 0.5, '-1'),
  param(67, 'Filter LFO Wave', 0.5, '-1'),
  param(68, 'Tremolo Wave', 0.5, '-1'),
  param(69, 'AD Unison Size', 0.5, '-1'),
  param(70, 'AD Unison Detune', 0.5, '-1'),
  param(71, 'AD Unison Stereo', 0.5, '-1'),
];

const names = [
  'Fabrica/Rhodes · DX Rhodes 1',
  'Fabrica/Rhodes · DX Rhodes 2',
];

const renderPanel = (items: EngineParameter[] = params) => {
  const onChange = vi.fn();
  render(
    <ZynPanel
      params={items}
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
    expect(screen.getByLabelText('Sensibilidade à velocidade')).toBeInTheDocument();
    expect(screen.getByLabelText('Alcance do bend')).toBeInTheDocument();
    expect(screen.getByLabelText('Corte do filtro')).toBeInTheDocument();
    expect(screen.getByLabelText('Ressonância')).toBeInTheDocument();
    expect(screen.getByLabelText('ADsynth')).toBeInTheDocument();
    expect(screen.getByText('2 st')).toBeInTheDocument();
  });

  it('manda o nome do parâmetro (APVTS) e o valor normalizado de cada controle', () => {
    const { onChange } = renderPanel();

    fireEvent.change(screen.getByLabelText('Sensibilidade à velocidade'), { target: { value: '0.8' } });
    expect(onChange).toHaveBeenCalledWith('Vel Sensitivity', 0.8);

    fireEvent.change(screen.getByLabelText('Corte do filtro'), { target: { value: '0.8' } });
    expect(onChange).toHaveBeenCalledWith('Cutoff', 0.8);

    fireEvent.change(screen.getByLabelText('ADsynth'), { target: { value: '1' } });
    expect(onChange).toHaveBeenCalledWith('AD Engine', 1);

    fireEvent.click(screen.getByRole('button', { name: 'Legato' }));
    expect(onChange).toHaveBeenCalledWith('Legato', 1);
  });

  it('mostra os controles da segunda leva (Z4b)', () => {
    renderPanel();
    expect(screen.getByText('LFO')).toBeInTheDocument();
    expect(screen.getByLabelText('Largura estéreo')).toBeInTheDocument();
    expect(screen.getByLabelText('Desafinação fina')).toBeInTheDocument();
    expect(screen.getByLabelText('Envelope do filtro')).toBeInTheDocument();
    expect(screen.getByLabelText('Vibrato: profundidade')).toBeInTheDocument();
    expect(screen.getByLabelText('LFO do filtro: profundidade')).toBeInTheDocument();
    expect(screen.getByLabelText('Tremolo: profundidade')).toBeInTheDocument();
    expect(screen.getByLabelText('PADsynth')).toBeInTheDocument();
  });

  it('envia largura, detune e LFO com o nome do parâmetro', () => {
    const { onChange } = renderPanel();

    fireEvent.change(screen.getByLabelText('Largura estéreo'), { target: { value: '1' } });
    expect(onChange).toHaveBeenCalledWith('Stereo Width', 1);

    fireEvent.change(screen.getByLabelText('Desafinação fina'), { target: { value: '0.4' } });
    expect(onChange).toHaveBeenCalledWith('Detune', 0.4);

    fireEvent.change(screen.getByLabelText('Vibrato: profundidade'), { target: { value: '0.7' } });
    expect(onChange).toHaveBeenCalledWith('Vibrato Depth', 0.7);

    fireEvent.change(screen.getByLabelText('PADsynth'), { target: { value: '1' } });
    expect(onChange).toHaveBeenCalledWith('PAD Engine', 1);
  });

  it('mostra os valores com unidade (U4)', () => {
    renderPanel();
    expect(screen.getByText('2 st')).toBeInTheDocument();      // Bend Range
    expect(screen.getByText('100%')).toBeInTheDocument();      // Stereo Width
    expect(screen.getByText('0 ct')).toBeInTheDocument();      // Detune
    expect(screen.getAllByText('×1.00').length).toBeGreaterThan(0); // Vibrato/Filter LFO/Tremolo Rate
  });

  it('mostra o filtro e o punch dos motores (F1)', () => {
    renderPanel();
    expect(screen.getByText('ADsynth — forma de onda, filtro e punch')).toBeInTheDocument();
    expect(screen.getByText('SUBsynth — filtro')).toBeInTheDocument();
    expect(screen.getByText('PADsynth — timbre e filtro')).toBeInTheDocument();
    expect(screen.getByLabelText('ADsynth: corte do filtro')).toBeInTheDocument();
    expect(screen.getByLabelText('ADsynth: ressonância')).toBeInTheDocument();
    expect(screen.getByLabelText('ADsynth: punch (força)')).toBeInTheDocument();
    expect(screen.getByLabelText('SUBsynth: corte do filtro')).toBeInTheDocument();
    expect(screen.getByLabelText('PADsynth: corte do filtro')).toBeInTheDocument();
    expect(screen.getAllByLabelText('Classe').length).toBe(3);
    expect(screen.getAllByLabelText('Tipo').length).toBe(3);
    expect(screen.getAllByLabelText('Estágios').length).toBe(3);
  });

  it('mostra o timbre dos motores (F2)', () => {
    renderPanel();
    expect(screen.getByLabelText('Forma de onda')).toBeInTheDocument();
    expect(screen.getByLabelText('ADsynth: forma (shape)')).toBeInTheDocument();
    expect(screen.getByLabelText('Harmônicos/estágios')).toBeInTheDocument();
    expect(screen.getByLabelText('SUBsynth: largura de banda')).toBeInTheDocument();
    expect(screen.getByLabelText('Magnitude')).toBeInTheDocument();
    expect(screen.getByLabelText('SUBsynth: escala da banda')).toBeInTheDocument();
    expect(screen.getByLabelText('PADsynth: largura de banda')).toBeInTheDocument();
    expect(screen.getByLabelText('Escala da banda')).toBeInTheDocument();
    expect(screen.getByLabelText('Perfil')).toBeInTheDocument();
    expect(screen.getByLabelText('Qualidade')).toBeInTheDocument();
    expect(screen.getAllByText('Preset').length).toBeGreaterThan(0); // shape em -1 mostra "Preset"
  });

  it('mostra os envelopes por motor e a forma dos LFOs (F3)', () => {
    renderPanel();
    expect(screen.getByText('ADsynth — envelope')).toBeInTheDocument();
    expect(screen.getByText('SUBsynth — envelope')).toBeInTheDocument();
    expect(screen.getByText('PADsynth — envelope')).toBeInTheDocument();
    expect(screen.getByLabelText('ADsynth: ataque (amp)')).toBeInTheDocument();
    expect(screen.getByLabelText('ADsynth: envelope do filtro')).toBeInTheDocument();
    expect(screen.getByLabelText('ADsynth: uníssono (vozes)')).toBeInTheDocument();
    expect(screen.getByLabelText('ADsynth: uníssono (detune)')).toBeInTheDocument();
    expect(screen.getByLabelText('ADsynth: uníssono (estéreo)')).toBeInTheDocument();
    expect(screen.getByLabelText('SUBsynth: sustain (amp)')).toBeInTheDocument();
    expect(screen.getByLabelText('PADsynth: release (amp)')).toBeInTheDocument();
    expect(screen.getByLabelText('PADsynth: envelope do filtro')).toBeInTheDocument();
    expect(screen.getAllByLabelText('Forma').length).toBe(3); // vibrato, LFO do filtro, tremolo
  });

  it('esmaece os motores que o preset não tem (U5)', () => {
    renderPanel(params.map((item) =>
      item.name.startsWith('SUB ') ? { ...item, available: false } : item
    ));
    expect(screen.getByText('SUBsynth — filtro').closest('details')).toHaveAttribute('data-dimmed', 'true');
    expect(screen.getByText('ADsynth — forma de onda, filtro e punch').closest('details'))
      .not.toHaveAttribute('data-dimmed');
    expect(screen.getByText('PADsynth — timbre e filtro').closest('details'))
      .not.toHaveAttribute('data-dimmed');
  });

  it('esmaece quando o motor está desligado no painel (U5)', () => {
    renderPanel(params.map((item) =>
      item.name === 'AD Engine' ? { ...item, text: '0' } : item
    ));
    expect(screen.getByText('ADsynth — forma de onda, filtro e punch').closest('details'))
      .toHaveAttribute('data-dimmed', 'true');
  });
});
