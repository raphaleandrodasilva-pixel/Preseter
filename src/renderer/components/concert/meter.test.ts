import { describe, expect, it } from 'vitest';
import { METER_GREEN, METER_RED, METER_YELLOW, meterColor } from './meter';

describe('meterColor', () => {
  it('fica verde com folga, amarelo perto do teto e vermelho só no limitador', () => {
    expect(meterColor(-60)).toBe(METER_GREEN);
    expect(meterColor(-12)).toBe(METER_GREEN);
    expect(meterColor(-6)).toBe(METER_GREEN);
    expect(meterColor(-5)).toBe(METER_YELLOW);
    expect(meterColor(-1.5)).toBe(METER_YELLOW);
    expect(meterColor(-0.5)).toBe(METER_RED);
    expect(meterColor(0)).toBe(METER_RED);
  });
});
