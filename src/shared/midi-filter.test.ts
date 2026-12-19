import { describe, expect, it } from 'vitest';
import {
  ccLabel,
  COMMON_CCS,
  filterMatchesDevice,
  findMidiFilter,
  isMidiBlocked,
  midiFilterIsEmpty,
  sanitizeMidiInputFilter,
} from './midi-filter';
import type { MidiInputFilter } from './types';

const filter = (partial: Partial<MidiInputFilter> = {}): MidiInputFilter => ({
  device: 'AKM320 MIDI 1',
  cc: [],
  ...partial,
});

describe('filtro de entrada MIDI', () => {
  it('casa o dispositivo pelo nome ignorando maiúsculas/espaços', () => {
    expect(filterMatchesDevice(filter(), { deviceName: ' akm320 midi 1 ' })).toBe(true);
    expect(filterMatchesDevice(filter(), { deviceName: 'Outro Teclado' })).toBe(false);
  });

  it('casa pelo id do Web MIDI como reserva', () => {
    const f = filter({ deviceId: 'abc-123' });
    expect(filterMatchesDevice(f, { deviceName: 'Nome Mudou', deviceId: 'ABC-123' })).toBe(true);
  });

  it('bloqueia somente os CCs marcados', () => {
    const f = filter({ cc: [1] });
    expect(isMidiBlocked(f, 'cc', 1)).toBe(true);
    expect(isMidiBlocked(f, 'cc', 7)).toBe(false);
    expect(isMidiBlocked(f, 'note', 60)).toBe(false);
  });

  it('bloqueia tipos de mensagem marcados', () => {
    const f = filter({ blockNotes: true, blockPitch: true, blockAftertouch: true, blockProgram: true, blockRealtime: true });
    expect(isMidiBlocked(f, 'note')).toBe(true);
    expect(isMidiBlocked(f, 'pitch')).toBe(true);
    expect(isMidiBlocked(f, 'aftertouch')).toBe(true);
    expect(isMidiBlocked(f, 'pc')).toBe(true);
    expect(isMidiBlocked(f, 'realtime')).toBe(true);
  });

  it('sem filtro nada é bloqueado', () => {
    expect(isMidiBlocked(undefined, 'cc', 1)).toBe(false);
    expect(findMidiFilter([filter({ cc: [1] })], { deviceName: 'Outro' })).toBeUndefined();
  });

  it('sanitiza filtros vindos de disco', () => {
    expect(sanitizeMidiInputFilter(null)).toBeNull();
    expect(sanitizeMidiInputFilter({ device: '   ' })).toBeNull();
    const clean = sanitizeMidiInputFilter({
      device: ' Teclado ',
      cc: [64, 1, 1, 200, -1, 1.5, '7'],
      blockNotes: true,
      blockPitch: 'sim',
    });
    expect(clean).toEqual({ device: 'Teclado', cc: [1, 7, 64], blockNotes: true });
  });

  it('um filtro sem nada marcado é considerado vazio', () => {
    expect(midiFilterIsEmpty(filter({ cc: [] }))).toBe(true);
    expect(midiFilterIsEmpty(filter({ cc: [1] }))).toBe(false);
    expect(midiFilterIsEmpty(filter({ blockNotes: true }))).toBe(false);
  });

  it('ccLabel nomeia os mais usados e numera os demais', () => {
    expect(ccLabel(1)).toBe('CC 1 · Modulação');
    expect(ccLabel(20)).toBe('CC 20');
    expect(COMMON_CCS.some((item) => item.number === 1)).toBe(true);
    expect(COMMON_CCS.some((item) => item.number === 64)).toBe(true);
  });
});
