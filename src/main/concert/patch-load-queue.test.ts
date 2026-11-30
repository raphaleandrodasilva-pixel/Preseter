import { describe, expect, it } from 'vitest';
import { PatchLoadDebounce } from './patch-load-queue';

describe('PatchLoadDebounce', () => {
  it('só deixa rodar o último patch pedido', () => {
    const debounce = new PatchLoadDebounce();
    debounce.request('a');
    debounce.request('b');
    debounce.request('c');

    expect(debounce.shouldRun('a')).toBe(false);
    expect(debounce.shouldRun('b')).toBe(false);
    expect(debounce.shouldRun('c')).toBe(true);
  });

  it('roda o pedido atual quando não há outro na frente', () => {
    const debounce = new PatchLoadDebounce();
    debounce.request('piano');
    expect(debounce.shouldRun('piano')).toBe(true);
  });

  it('pedido repetido do mesmo patch depois de uma troca continua valendo', () => {
    const debounce = new PatchLoadDebounce();
    debounce.request('a');
    debounce.request('b');
    debounce.request('a');

    expect(debounce.shouldRun('b')).toBe(false);
    expect(debounce.shouldRun('a')).toBe(true);
  });
});
