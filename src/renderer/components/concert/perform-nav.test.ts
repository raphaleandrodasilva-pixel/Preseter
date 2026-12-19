import { describe, expect, it } from 'vitest';
import { neighbourPatch } from './perform-nav';
import { createPreset } from '../../../test/fixtures';

const patches = [
  createPreset({ id: 'c', name: 'C', programNumber: 2 }),
  createPreset({ id: 'a', name: 'A', programNumber: 0 }),
  createPreset({ id: 'b', name: 'B', programNumber: 1, skipped: true }),
];

describe('neighbourPatch', () => {
  it('segue o número de programa, não a ordem da lista', () => {
    expect(neighbourPatch(patches, 'a', 1)?.id).toBe('b');
    expect(neighbourPatch(patches, 'c', -1)?.id).toBe('b');
  });

  it('com Ctrl pula os patches marcados "skip"', () => {
    expect(neighbourPatch(patches, 'a', 1, true)?.id).toBe('c');
  });

  it('sem patch atual, ↓ vai para o primeiro', () => {
    expect(neighbourPatch(patches, null, 1)?.id).toBe('a');
  });

  it('no fim da lista não há próximo', () => {
    expect(neighbourPatch(patches, 'c', 1)).toBeUndefined();
    expect(neighbourPatch(patches, 'a', -1)).toBeUndefined();
  });
});
