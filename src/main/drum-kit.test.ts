import { describe, expect, it } from 'vitest';
import { defaultDrumKit } from './drum-kit';

describe('kit do Preseter Drums', () => {
  it('é sempre o SGM (requisito da bateria)', () => {
    expect(defaultDrumKit('/sons')).toEqual({ path: 'Archive/SGM/SGM-V2.01.sf2', name: 'SGM-V2.01' });
  });
});
