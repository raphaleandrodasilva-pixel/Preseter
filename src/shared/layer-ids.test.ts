import { describe, expect, it } from 'vitest';
import { dedupeLayerIds, withFreshLayerIds } from './layer-ids';
import type { Preset } from './types';

const patch = (id: string, layerId: string): Preset => ({
  id,
  name: id,
  plugins: [{ layerId, pluginId: 'preseter.sampler', name: 'S', path: 'preseter.sampler' }],
  vstStates: { [`loaded_${layerId}`]: { data: 'x' } },
} as unknown as Preset);

describe('layer ids', () => {
  it('cópia ganha layer novo em plugins e vstStates', () => {
    let n = 0;
    const copy = withFreshLayerIds(patch('a', 'layer_1'), () => `layer_new${++n}`);
    expect(copy.plugins![0].layerId).toBe('layer_new1');
    expect(Object.keys(copy.vstStates)).toEqual(['loaded_layer_new1']);
  });

  it('patches que dividem o layer são separados ao abrir; o primeiro mantém o id', () => {
    let n = 0;
    const input = [patch('a', 'layer_1'), patch('b', 'layer_1'), patch('c', 'layer_2')];
    const out = dedupeLayerIds(input, () => `layer_new${++n}`);
    expect(out.map((p) => p.plugins![0].layerId)).toEqual(['layer_1', 'layer_new1', 'layer_2']);
    expect(Object.keys(out[1].vstStates)).toEqual(['loaded_layer_new1']);
  });

  it('sem repetição devolve o mesmo array', () => {
    const input = [patch('a', 'layer_1'), patch('b', 'layer_2')];
    expect(dedupeLayerIds(input)).toBe(input);
  });
});
