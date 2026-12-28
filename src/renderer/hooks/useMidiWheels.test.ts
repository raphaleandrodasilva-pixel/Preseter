import { describe, expect, it } from 'vitest';
import { pitchBendToUnit } from './useMidiWheels';

describe('pitchBendToUnit', () => {
  it('centro, extremos e meio caminho', () => {
    expect(pitchBendToUnit(8192)).toBe(0);
    expect(pitchBendToUnit(16383)).toBe(1);
    expect(pitchBendToUnit(0)).toBe(-1);
    expect(pitchBendToUnit(8192 + 4096)).toBeCloseTo(0.5, 3);
  });
});
