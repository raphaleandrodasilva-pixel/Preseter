import { describe, expect, it } from 'vitest';
import { validateEngineResult } from './engine-validate';

const param = { index: 0, id: '0', name: 'Gain', label: '', value: 0.5, defaultValue: 0.5, text: '0 dB', stepCount: 0, automatable: true };

describe('validateEngineResult', () => {
  it('aceita respostas no formato do protocolo', () => {
    expect(validateEngineResult('params', [param, { ...param, index: 1 }])).toEqual([]);
    expect(validateEngineResult('setParam', param)).toEqual([]);
    expect(validateEngineResult('load', {
      layerId: 'l1', id: 'preseter.tines', name: 'Preseter Rhodes', path: 'preseter.tines',
      isInstrument: true, parameterCount: 31, program: 0, programCount: 8, programNames: [],
    })).toEqual([]);
    expect(validateEngineResult('devices', { running: false, current: null })).toEqual([]);
  });

  it('aponta campos ausentes, tipos errados e números inválidos', () => {
    expect(validateEngineResult('params', [{ ...param, value: 'meio' }])).toEqual(['params[0].value: esperado number, veio string']);
    expect(validateEngineResult('setParam', { ...param, value: Number.NaN })).toEqual(['setParam.value: esperado number, veio NaN']);
    expect(validateEngineResult('load', { name: 'x' })).toContain('load.layerId: ausente');
    expect(validateEngineResult('params', null)).toEqual(['params: esperado lista, veio null']);
  });

  it('limita os avisos de uma lista grande e ignora comandos sem validador', () => {
    const broken = Array.from({ length: 50 }, () => ({}));
    expect(validateEngineResult('params', broken).length).toBeLessThanOrEqual(8);
    expect(validateEngineResult('noteOn', 'qualquer coisa')).toEqual([]);
  });

  it('confere o áudio do diagnóstico quando ele existe', () => {
    const base = { running: true, process: {}, layers: [], samplerCache: {}, midi: {} };
    expect(validateEngineResult('diagnostics', { ...base, audio: null })).toEqual([]);
    expect(validateEngineResult('diagnostics', { ...base, audio: { sampleRate: 48000, bufferSize: 256, load: 0.1, peakLoad: 0.2, xruns: 0 } })).toEqual([]);
    expect(validateEngineResult('diagnostics', { ...base, audio: { sampleRate: 48000 } })).toContain('diagnostics.audio.load: ausente');
  });
});
