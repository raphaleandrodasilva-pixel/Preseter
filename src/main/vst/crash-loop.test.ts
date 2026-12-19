import { describe, expect, it } from 'vitest';
import { CrashLoopGuard } from './crash-loop';

describe('CrashLoopGuard', () => {
  it('recarrega nas duas primeiras quedas e para na terceira dentro de 1 minuto', () => {
    const guard = new CrashLoopGuard();
    expect(guard.recordCrash(0)).toBe(true);
    expect(guard.recordCrash(10_000)).toBe(true);
    expect(guard.recordCrash(20_000)).toBe(false);
    expect(guard.recentCrashes).toBe(3);
  });

  it('quedas espaçadas não contam como loop', () => {
    const guard = new CrashLoopGuard();
    expect(guard.recordCrash(0)).toBe(true);
    expect(guard.recordCrash(40_000)).toBe(true);
    expect(guard.recordCrash(70_000)).toBe(true); // a de 0 s já saiu da janela
    expect(guard.recentCrashes).toBe(2);
  });

  it('recomeça depois de reset', () => {
    const guard = new CrashLoopGuard();
    guard.recordCrash(0);
    guard.recordCrash(1);
    guard.reset();
    expect(guard.recordCrash(2)).toBe(true);
  });
});
