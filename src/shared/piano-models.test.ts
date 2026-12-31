import path from 'path';
import { describe, expect, it } from 'vitest';
import { PIANO_MODELS, resolvePianoLibraries } from './piano-models';
import catalog from '../../store/store-catalog.json';

describe('modelos do Preseter Piano', () => {
  it('tem os cinco modelos na ordem do motor, todos com item na Loja', () => {
    expect(PIANO_MODELS.map((model) => model.short)).toEqual(['Grand', 'Steinway', 'C3', 'Upright', 'CP80']);
    const ids = new Set((catalog as { items: Array<{ id: string }> }).items.map((item) => item.id));
    for (const model of PIANO_MODELS) expect(ids.has(model.storeId)).toBe(true);
  });

  it('usa o primeiro caminho que existe e cai no primeiro quando nada existe', () => {
    const sounds = '/sons';
    const existing = new Set([path.join(sounds, 'Splendid/SplendidGrandPiano-master/Splendid Grand Piano.sfz')]);
    const paths = resolvePianoLibraries(sounds, (file) => existing.has(file), path.join);
    expect(paths).toHaveLength(5);
    expect(paths[1]).toBe(path.join(sounds, 'Splendid/SplendidGrandPiano-master/Splendid Grand Piano.sfz'));
    // Nenhum existe: o caminho padrão (o motor avisa "baixe na Loja").
    expect(paths[0]).toBe(path.join(sounds, 'Salamander/SalamanderGrandPiano-master/Salamander Grand Piano V3.sfz'));
  });

  it('a Loja baixa o Headroom na pasta que o piano procura', () => {
    const item = (catalog as { items: Array<{ id: string; variants: Array<{ os: string; destSubfolder?: string; soundfontPatterns?: string[] }> }> })
      .items.find((entry) => entry.id === 'headroom-piano');
    const linux = item?.variants.find((variant) => variant.os === 'linux');
    expect(linux?.destSubfolder).toBe('Headroom');
    expect(PIANO_MODELS[2].paths[0].startsWith('Headroom/')).toBe(true);
    expect(linux?.soundfontPatterns).toContain('Headroom Piano (NoFX).sfz');
  });

  it('a Loja baixa o LivingRoom Upright na pasta que o piano procura', () => {
    const item = (catalog as { items: Array<{ id: string; variants: Array<{ os: string; destSubfolder?: string; soundfontPatterns?: string[] }> }> })
      .items.find((entry) => entry.id === 'livingroom-upright');
    const linux = item?.variants.find((variant) => variant.os === 'linux');
    expect(linux?.destSubfolder).toBe('LivingRoom');
    expect(PIANO_MODELS[3].paths[0]).toBe(`LivingRoom/${linux?.soundfontPatterns?.[0]}`);
  });
});
