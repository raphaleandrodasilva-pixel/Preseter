/**
 * Ferramentas de arranjo do Layout (estilo editor de formulários): alinhar,
 * distribuir, igualar tamanho, agrupar, mover com as setas e selecionar por
 * área. Funções puras sobre a lista de elementos; rótulos entram como
 * qualquer outro controle.
 */

import type { UiElement } from './types';
import { newGroupId } from './element-groups';

export type AlignMode = 'left' | 'right' | 'top' | 'bottom' | 'center-h' | 'center-v';
export type DistributeAxis = 'horizontal' | 'vertical';
export type SizeDimension = 'width' | 'height' | 'both';

export interface Rect { x: number; y: number; width: number; height: number }

const pick = (elements: UiElement[], ids: string[]) => {
  const set = new Set(ids);
  return elements.filter((element) => set.has(element.id));
};

const replace = (elements: UiElement[], changes: Map<string, Partial<UiElement>>): UiElement[] =>
  changes.size === 0
    ? elements
    : elements.map((element) => {
        const change = changes.get(element.id);
        return change ? { ...element, ...change } : element;
      });

/** Alinha os selecionados pela borda/centro do conjunto. */
export function alignElements(elements: UiElement[], ids: string[], mode: AlignMode): UiElement[] {
  const targets = pick(elements, ids);
  if (targets.length < 2) return elements;
  const left = Math.min(...targets.map((el) => el.x));
  const top = Math.min(...targets.map((el) => el.y));
  const right = Math.max(...targets.map((el) => el.x + el.width));
  const bottom = Math.max(...targets.map((el) => el.y + el.height));
  const changes = new Map<string, Partial<UiElement>>();
  for (const el of targets) {
    switch (mode) {
      case 'left': changes.set(el.id, { x: left }); break;
      case 'right': changes.set(el.id, { x: right - el.width }); break;
      case 'top': changes.set(el.id, { y: top }); break;
      case 'bottom': changes.set(el.id, { y: bottom - el.height }); break;
      case 'center-h': changes.set(el.id, { x: Math.round((left + right) / 2 - el.width / 2) }); break;
      case 'center-v': changes.set(el.id, { y: Math.round((top + bottom) / 2 - el.height / 2) }); break;
    }
  }
  return replace(elements, changes);
}

/** Espaça os selecionados por igual entre o primeiro e o último. */
export function distributeElements(elements: UiElement[], ids: string[], axis: DistributeAxis): UiElement[] {
  const targets = pick(elements, ids);
  if (targets.length < 3) return elements;
  const horizontal = axis === 'horizontal';
  const sorted = [...targets].sort((a, b) => (horizontal ? a.x - b.x : a.y - b.y));
  const first = sorted[0];
  const last = sorted[sorted.length - 1];
  const start = horizontal ? first.x : first.y;
  const end = horizontal ? last.x + last.width : last.y + last.height;
  const occupied = sorted.reduce((sum, el) => sum + (horizontal ? el.width : el.height), 0);
  const gap = (end - start - occupied) / (sorted.length - 1);
  const changes = new Map<string, Partial<UiElement>>();
  let cursor = start;
  for (const el of sorted) {
    changes.set(el.id, horizontal ? { x: Math.round(cursor) } : { y: Math.round(cursor) });
    cursor += (horizontal ? el.width : el.height) + gap;
  }
  return replace(elements, changes);
}

/** Iguala largura/altura ao elemento de referência (o principal selecionado). */
export function matchSize(elements: UiElement[], ids: string[], referenceId: string, dimension: SizeDimension): UiElement[] {
  const reference = elements.find((el) => el.id === referenceId);
  const targets = pick(elements, ids).filter((el) => el.id !== referenceId);
  if (!reference || targets.length === 0) return elements;
  const changes = new Map<string, Partial<UiElement>>();
  for (const el of targets) {
    changes.set(el.id, {
      ...(dimension !== 'height' ? { width: reference.width } : {}),
      ...(dimension !== 'width' ? { height: reference.height } : {}),
    });
  }
  return replace(elements, changes);
}

/** Desloca os selecionados (e os grupos deles) sem sair do canvas. */
export function nudgeElements(elements: UiElement[], ids: string[], dx: number, dy: number): UiElement[] {
  const selected = new Set(ids);
  const groups = new Set(elements.filter((el) => selected.has(el.id) && el.groupId).map((el) => el.groupId));
  const targets = elements.filter((el) => selected.has(el.id) || (el.groupId !== undefined && groups.has(el.groupId)));
  if (targets.length === 0) return elements;
  const safeDx = Math.max(dx, -Math.min(...targets.map((el) => el.x)));
  const safeDy = Math.max(dy, -Math.min(...targets.map((el) => el.y)));
  if (safeDx === 0 && safeDy === 0) return elements;
  const changes = new Map<string, Partial<UiElement>>();
  for (const el of targets) changes.set(el.id, { x: el.x + safeDx, y: el.y + safeDy });
  return replace(elements, changes);
}

/** Junta os selecionados num grupo novo (movem juntos). */
export function groupElements(elements: UiElement[], ids: string[]): UiElement[] {
  const targets = pick(elements, ids);
  if (targets.length < 2) return elements;
  const groupId = newGroupId();
  return replace(elements, new Map(targets.map((el) => [el.id, { groupId }])));
}

/** Desfaz os grupos tocados pela seleção. */
export function ungroupElements(elements: UiElement[], ids: string[]): UiElement[] {
  const groups = new Set(pick(elements, ids).map((el) => el.groupId).filter(Boolean));
  if (groups.size === 0) return elements;
  return elements.map((el) => {
    if (!el.groupId || !groups.has(el.groupId)) return el;
    const { groupId: _groupId, ...rest } = el;
    return rest as UiElement;
  });
}

/** Retângulo normalizado entre dois pontos (arrasto em qualquer direção). */
export function rectBetween(ax: number, ay: number, bx: number, by: number): Rect {
  return { x: Math.min(ax, bx), y: Math.min(ay, by), width: Math.abs(bx - ax), height: Math.abs(by - ay) };
}

/** Elementos que a área de seleção toca. */
export function elementsInRect(elements: UiElement[], rect: Rect): string[] {
  return elements
    .filter((el) =>
      el.x < rect.x + rect.width &&
      el.x + el.width > rect.x &&
      el.y < rect.y + rect.height &&
      el.y + el.height > rect.y)
    .map((el) => el.id);
}
