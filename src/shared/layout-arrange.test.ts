import { describe, expect, it } from 'vitest';
import type { UiElement } from './types';
import {
  alignElements, distributeElements, elementsInRect, groupElements, matchSize,
  nudgeElements, rectBetween, ungroupElements,
} from './layout-arrange';

const el = (id: string, x: number, y: number, width = 40, height = 40, extra: Partial<UiElement> = {}): UiElement =>
  ({ id, type: 'knob', label: id, x, y, width, height, ...extra } as UiElement);

const byId = (elements: UiElement[]) => Object.fromEntries(elements.map((e) => [e.id, e]));

describe('arranjo do layout', () => {
  const base = [el('a', 10, 10), el('b', 100, 30, 60, 20), el('lbl', 50, 200, 120, 24, { type: 'label' } as Partial<UiElement>)];

  it('alinha à esquerda, direita, topo, base e centros (rótulos incluídos)', () => {
    expect(alignElements(base, ['a', 'b', 'lbl'], 'left').map((e) => e.x)).toEqual([10, 10, 10]);
    const right = byId(alignElements(base, ['a', 'b'], 'right'));
    expect(right.a.x + right.a.width).toBe(160);
    expect(right.b.x + right.b.width).toBe(160);
    expect(alignElements(base, ['a', 'b'], 'top').slice(0, 2).map((e) => e.y)).toEqual([10, 10]);
    const bottom = byId(alignElements(base, ['a', 'b'], 'bottom'));
    expect(bottom.b.y + bottom.b.height).toBe(50);
    const centered = byId(alignElements(base, ['a', 'b'], 'center-h'));
    expect(centered.a.x + 20).toBe(centered.b.x + 30);
    // só um selecionado: nada muda
    expect(alignElements(base, ['a'], 'left')).toBe(base);
  });

  it('distribui com espaço igual', () => {
    const row = [el('a', 0, 0, 20), el('c', 200, 0, 20), el('b', 30, 0, 20)];
    const out = byId(distributeElements(row, ['a', 'b', 'c'], 'horizontal'));
    expect(out.b.x).toBe(100);
    expect(distributeElements(row, ['a', 'b'], 'horizontal')).toBe(row);
  });

  it('iguala tamanho ao de referência', () => {
    const out = byId(matchSize(base, ['a', 'b'], 'b', 'both'));
    expect([out.a.width, out.a.height]).toEqual([60, 20]);
    expect(byId(matchSize(base, ['a', 'b'], 'b', 'width')).a.height).toBe(40);
  });

  it('setas movem a seleção e o grupo sem passar da borda', () => {
    const grouped = [el('a', 4, 4, 40, 40, { groupId: 'g' }), el('b', 50, 4, 40, 40, { groupId: 'g' }), el('c', 200, 200)];
    const out = byId(nudgeElements(grouped, ['a'], -8, 1));
    expect([out.a.x, out.b.x, out.a.y]).toEqual([0, 46, 5]);
    expect(out.c.x).toBe(200);
  });

  it('agrupa e desagrupa', () => {
    const grouped = groupElements(base, ['a', 'lbl']);
    const g = byId(grouped);
    expect(g.a.groupId).toBeTruthy();
    expect(g.a.groupId).toBe(g.lbl.groupId);
    expect(g.b.groupId).toBeUndefined();
    const ungrouped = byId(ungroupElements(grouped, ['lbl']));
    expect(ungrouped.a.groupId).toBeUndefined();
    expect('groupId' in ungrouped.lbl).toBe(false);
  });

  it('seleção por área pega o que a área toca, em qualquer direção', () => {
    expect(elementsInRect(base, rectBetween(120, 60, 0, 0))).toEqual(['a', 'b']);
    expect(elementsInRect(base, rectBetween(0, 190, 60, 210))).toEqual(['lbl']);
  });
});
