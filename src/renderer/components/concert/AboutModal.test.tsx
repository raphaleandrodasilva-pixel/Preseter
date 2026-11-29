import React from 'react';
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { CREDITS } from '@shared/credits';
import { AboutModal } from './AboutModal';

describe('Créditos', () => {
  it('lista nomes únicos com licença e uso preenchidos', () => {
    const names = CREDITS.flatMap((group) => group.entries.map((entry) => entry.name));
    expect(new Set(names).size).toBe(names.length);
    expect(CREDITS.length).toBeGreaterThan(3);
    for (const group of CREDITS) {
      expect(group.title.trim()).not.toBe('');
      expect(group.entries.length).toBeGreaterThan(0);
      for (const entry of group.entries) {
        expect(entry.license.trim()).not.toBe('');
        expect(entry.use.trim()).not.toBe('');
      }
    }
  });

  it('inclui tudo o que é distribuído com o app', () => {
    const names = CREDITS.flatMap((group) => group.entries.map((entry) => entry.name)).join(' | ');
    for (const expected of [
      'Preseter',
      'JUCE',
      'Electron',
      'ZynAddSubFX',
      'Dexed',
      'setBfree',
      'OpenWurli',
      'Oxo Synth2',
      'MDA ePiano',
      'Calf Studio Gear',
      'Guitarix',
      'FFTW',
      'LV2 SDK',
      'VST3 SDK',
      'ASIO SDK',
      'MuseScore_General',
      'Sonatina Symphonic Orchestra',
      'Salamander Grand Piano',
      'FFmpeg',
    ]) {
      expect(names).toContain(expected);
    }
  });

  it('mostra todos os grupos na janela Sobre', () => {
    render(<AboutModal onClose={() => undefined} />);
    for (const group of CREDITS) {
      expect(screen.getByText(group.title)).toBeInTheDocument();
    }
    expect(screen.getAllByText(/ZynAddSubFX/).length).toBeGreaterThan(0);
    expect(screen.getByText(/Salamander Grand Piano/)).toBeInTheDocument();
  });
});
