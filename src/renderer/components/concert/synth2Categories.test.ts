import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { synth2Category } from './synth2Categories';

describe('synth2Category', () => {
  it('usa os prefixos do banco de fábrica', () => {
    expect(synth2Category('ARP Sine')).toBe('Arps');
    expect(synth2Category('BAS Solid')).toBe('Baixos');
    expect(synth2Category('PAD Lush')).toBe('Pads');
    expect(synth2Category('SYN PWM')).toBe('Synths');
  });

  it('classifica pelo nome quando não há prefixo', () => {
    expect(synth2Category('Jupiter 8 Bass')).toBe('Baixos');
    expect(synth2Category('OSCar Lead')).toBe('Leads');
    expect(synth2Category('Lush XP Pad')).toBe('Pads');
    expect(synth2Category('Cinema Strings')).toBe('Cordas & Vozes');
    expect(synth2Category('Big Brass')).toBe('Metais');
    expect(synth2Category('DX7 Tubular Bells')).toBe('Plucks & Sinos');
    expect(synth2Category('Korg M1 Piano')).toBe('Teclas');
    expect(synth2Category('Open Hi Hat')).toBe('Percussão & FX');
    expect(synth2Category('Closed Hat')).toBe('Percussão & FX');
  });

  it('nenhum patch de fábrica fica sem categoria útil demais', () => {
    const dir = path.resolve(__dirname, '../../../../presets/synth2');
    const names = fs.readdirSync(dir).filter((f) => f.endsWith('.sy1'))
      .map((f) => fs.readFileSync(path.join(dir, f), 'utf8').split(/\r?\n/, 1)[0].trim());
    const by: Record<string, string[]> = {};
    for (const n of names) (by[synth2Category(n)] ??= []).push(n);
    if (process.env.SHOW_CATS) for (const [k, v] of Object.entries(by)) console.log(`${k} (${v.length}): ${v.join(' | ')}`);
    expect(by.Synths.length).toBeLessThan(names.length / 3);
  });
});
