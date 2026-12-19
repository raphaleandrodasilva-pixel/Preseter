import type { MidiInputFilter } from './types';

export type MidiFilterKind = 'note' | 'cc' | 'pc' | 'pitch' | 'aftertouch' | 'realtime';

export interface MidiFilterTarget {
  deviceName?: string;
  deviceId?: string;
}

function normalize(value: string | undefined | null): string {
  return (value ?? '').trim().toLowerCase();
}

/** O filtro vale para o dispositivo quando o nome (ou o id) bate. */
export function filterMatchesDevice(filter: MidiInputFilter, target: MidiFilterTarget): boolean {
  const wanted = normalize(filter.device);
  const wantedId = normalize(filter.deviceId);
  if (!wanted && !wantedId) return false;
  const name = normalize(target.deviceName);
  const id = normalize(target.deviceId);
  return (wanted !== '' && name !== '' && wanted === name)
    || (wantedId !== '' && id !== '' && wantedId === id);
}

export function findMidiFilter(
  filters: MidiInputFilter[] | undefined | null,
  target: MidiFilterTarget
): MidiInputFilter | undefined {
  return (filters ?? []).find((filter) => filterMatchesDevice(filter, target));
}

/** A mensagem (tipo + número) está bloqueada por este filtro? */
export function isMidiBlocked(
  filter: MidiInputFilter | undefined | null,
  kind: MidiFilterKind,
  number = 0
): boolean {
  if (!filter) return false;
  switch (kind) {
    case 'cc':
      return (filter.cc ?? []).includes(number);
    case 'note':
      return filter.blockNotes === true;
    case 'pitch':
      return filter.blockPitch === true;
    case 'aftertouch':
      return filter.blockAftertouch === true;
    case 'pc':
      return filter.blockProgram === true;
    case 'realtime':
      return filter.blockRealtime === true;
    default:
      return false;
  }
}

/** Nomes dos CCs mais usados (lista de checkboxes do filtro). */
export const COMMON_CCS: Array<{ number: number; label: string }> = [
  { number: 1, label: 'Modulação' },
  { number: 2, label: 'Breath' },
  { number: 4, label: 'Foot' },
  { number: 5, label: 'Portamento' },
  { number: 7, label: 'Volume' },
  { number: 10, label: 'Pan' },
  { number: 11, label: 'Expressão' },
  { number: 64, label: 'Sustain' },
  { number: 66, label: 'Sostenuto' },
  { number: 67, label: 'Soft' },
  { number: 71, label: 'Resonance' },
  { number: 73, label: 'Attack' },
  { number: 74, label: 'Release' },
  { number: 120, label: 'All Sound Off' },
  { number: 123, label: 'All Notes Off' },
];

const CC_NAMES = new Map<number, string>(COMMON_CCS.map((item) => [item.number, item.label]));
CC_NAMES.set(32, 'Bank Select LSB');
CC_NAMES.set(65, 'Portamento On/Off');
CC_NAMES.set(121, 'Reset All Controllers');

/** Rótulo curto de um CC ("CC 1 · Modulação" ou "CC 20"). */
export function ccLabel(number: number): string {
  const name = CC_NAMES.get(number);
  return name ? `CC ${number} · ${name}` : `CC ${number}`;
}

/** Normaliza um filtro vindo de disco (preferences) — ignora lixo. */
export function sanitizeMidiInputFilter(raw: unknown): MidiInputFilter | null {
  if (!raw || typeof raw !== 'object') return null;
  const item = raw as Partial<MidiInputFilter>;
  const device = typeof item.device === 'string' ? item.device.trim() : '';
  if (!device) return null;
  const cc = Array.isArray(item.cc)
    ? [...new Set(item.cc
        .map((value) => Number(value))
        .filter((value) => Number.isInteger(value) && value >= 0 && value <= 127))].sort((a, b) => a - b)
    : [];
  const filter: MidiInputFilter = { device, cc };
  if (typeof item.deviceId === 'string' && item.deviceId.trim()) filter.deviceId = item.deviceId.trim();
  if (item.blockNotes === true) filter.blockNotes = true;
  if (item.blockPitch === true) filter.blockPitch = true;
  if (item.blockAftertouch === true) filter.blockAftertouch = true;
  if (item.blockProgram === true) filter.blockProgram = true;
  if (item.blockRealtime === true) filter.blockRealtime = true;
  return filter;
}

/** Um filtro sem nenhuma mensagem marcada não precisa ficar salvo. */
export function midiFilterIsEmpty(filter: MidiInputFilter): boolean {
  return filter.cc.length === 0
    && filter.blockNotes !== true
    && filter.blockPitch !== true
    && filter.blockAftertouch !== true
    && filter.blockProgram !== true
    && filter.blockRealtime !== true;
}
