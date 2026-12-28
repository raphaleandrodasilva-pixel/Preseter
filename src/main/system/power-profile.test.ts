import { describe, expect, it } from 'vitest';
import { parsePowerProfileList } from './power-profile';

describe('perfil de energia', () => {
  it('lê os perfis da saída do powerprofilesctl list', () => {
    const out = `* performance:\n    CpuDriver:\tintel_pstate\n    Degraded:   no\n\n  balanced:\n    CpuDriver:\tintel_pstate\n\n  power-saver:\n    CpuDriver:\tintel_pstate\n`;
    expect(parsePowerProfileList(out)).toEqual(['performance', 'balanced', 'power-saver']);
  });
});
