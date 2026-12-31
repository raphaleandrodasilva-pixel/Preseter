import { describe, expect, it } from 'vitest';
import { SGM_PROGRAMS } from './sgm-programs';
import {
  SGM_PERFORMANCES,
  SGM_PERFORMANCE_CATEGORIES,
  SGM_PERFORMANCE_COUNT,
} from './sgm-performances';

describe('banco de performances do Preseter SGM', () => {
  it('tem um banco curado (40 a 80 performances), todas em categorias conhecidas', () => {
    expect(SGM_PERFORMANCE_COUNT).toBe(SGM_PERFORMANCES.length);
    expect(SGM_PERFORMANCE_COUNT).toBeGreaterThanOrEqual(40);
    expect(SGM_PERFORMANCE_COUNT).toBeLessThanOrEqual(80);
    const names = new Set(SGM_PERFORMANCES.map((perf) => perf.name));
    expect(names.size).toBe(SGM_PERFORMANCES.length);
    expect(new Set(SGM_PERFORMANCE_CATEGORIES).size).toBe(SGM_PERFORMANCE_CATEGORIES.length);
    for (const perf of SGM_PERFORMANCES) {
      expect(SGM_PERFORMANCE_CATEGORIES).toContain(perf.category);
      expect(perf.id.startsWith('perf:')).toBe(true);
      expect(perf.name.trim().length).toBeGreaterThan(0);
    }
    const ids = new Set(SGM_PERFORMANCES.map((perf) => perf.id));
    expect(ids.size).toBe(SGM_PERFORMANCES.length);
  });

  it('usa de 1 a 4 partes, só com programas do SGM e faixas válidas', () => {
    for (const perf of SGM_PERFORMANCES) {
      expect(perf.parts.length).toBeGreaterThanOrEqual(1);
      expect(perf.parts.length).toBeLessThanOrEqual(4);
      for (const part of perf.parts) {
        expect(Number.isInteger(part.program)).toBe(true);
        expect(part.program).toBeGreaterThanOrEqual(0);
        expect(part.program).toBeLessThan(SGM_PROGRAMS.length);
        expect(part.keyLow).toBeGreaterThanOrEqual(0);
        expect(part.keyHigh).toBeLessThanOrEqual(127);
        expect(part.keyLow).toBeLessThanOrEqual(part.keyHigh);
        expect(part.velLow).toBeGreaterThanOrEqual(1);
        expect(part.velHigh).toBeLessThanOrEqual(127);
        expect(part.velLow).toBeLessThanOrEqual(part.velHigh);
        expect(part.volumeDb).toBeGreaterThanOrEqual(-24);
        expect(part.volumeDb).toBeLessThanOrEqual(6);
        expect(part.pan).toBeGreaterThanOrEqual(-1);
        expect(part.pan).toBeLessThanOrEqual(1);
        expect(part.transpose).toBeGreaterThanOrEqual(-24);
        expect(part.transpose).toBeLessThanOrEqual(24);
      }
    }
  });

  it('cobre todas as categorias e tem performances de 1, 2, 3 e 4 camadas', () => {
    const byCategory = new Map<string, number>();
    for (const perf of SGM_PERFORMANCES) {
      byCategory.set(perf.category, (byCategory.get(perf.category) ?? 0) + 1);
    }
    for (const category of SGM_PERFORMANCE_CATEGORIES) {
      expect(byCategory.get(category) ?? 0).toBeGreaterThan(0);
    }
    const counts = new Set(SGM_PERFORMANCES.map((perf) => perf.parts.length));
    expect(counts.has(1)).toBe(true);
    expect(counts.has(2)).toBe(true);
    expect(counts.has(3)).toBe(true);
    expect(counts.has(4)).toBe(true);
  });
});
