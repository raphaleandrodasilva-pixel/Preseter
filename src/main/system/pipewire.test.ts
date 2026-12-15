import { describe, expect, it } from 'vitest';
import { applyPipewireClock, parsePipewireMetadata } from './pipewire';

describe('relógio do servidor PipeWire', () => {
  it('lê taxa, buffer e valores forçados das linhas do pw-metadata', () => {
    const output = [
      "update: id:0 key:'clock.rate' value:'44100' type:''",
      "update: id:0 key:'clock.quantum' value:'256' type:''",
      "update: id:0 key:'clock.force-quantum' value:'0' type:''",
      "update: id:0 key:'clock.force-rate' value:'0' type:''",
    ].join('\n');
    const values = parsePipewireMetadata(output);
    expect(values.get('clock.rate')).toBe('44100');
    expect(values.get('clock.quantum')).toBe('256');
    expect(values.get('clock.force-quantum')).toBe('0');
  });

  it('ignora linhas que não são de configuração', () => {
    const values = parsePipewireMetadata('update: id:0 key:\'x\' value:\'\'\nqualquer coisa');
    expect(values.size).toBe(1);
  });

  it('recusa buffer fora do intervalo sem chamar o servidor', async () => {
    const clock = await applyPipewireClock({ quantum: 99999 });
    expect(clock.error).toMatch(/Buffer fora do intervalo/);
  });

  it('recusa taxa fora do intervalo', async () => {
    const clock = await applyPipewireClock({ rate: 1 });
    expect(clock.error).toMatch(/Taxa fora do intervalo/);
  });
});
