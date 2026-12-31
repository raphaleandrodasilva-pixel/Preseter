import { categorizePreset } from '@shared/vst-presets';

/** Categorias da lista de patches do Synth2, na ordem em que aparecem. */
export const SYNTH2_CATEGORIES = [
  'Pads',
  'Leads',
  'Baixos',
  'Arps',
  'Synths',
  'Cordas & Vozes',
  'Metais',
  'Plucks & Sinos',
  'Teclas',
  'Percussão & FX',
] as const;

export type Synth2Category = (typeof SYNTH2_CATEGORIES)[number];

/** Prefixos usados no banco de fábrica ("PAD Lush", "BAS Solid"...). */
const PREFIXES: { pattern: RegExp; category: Synth2Category }[] = [
  { pattern: /^ARP\b/, category: 'Arps' },
  { pattern: /^BAS\b/, category: 'Baixos' },
  { pattern: /^PAD\b/, category: 'Pads' },
  { pattern: /^(SYN|DUB)\b/, category: 'Synths' },
  { pattern: /^LD\b|^LEAD\b/, category: 'Leads' },
];

const PERCUSSION = /\b(hi[ -]?hat|hat|snare|kick|drum|perc|tom|clap)\b/i;

const FROM_GENERAL: Record<string, Synth2Category> = {
  'Synth Pad': 'Pads',
  'Synth Lead': 'Leads',
  'Synth Bass': 'Baixos',
  Bass: 'Baixos',
  Arp: 'Arps',
  Strings: 'Cordas & Vozes',
  Choir: 'Cordas & Vozes',
  Brass: 'Metais',
  'Synth Brass': 'Metais',
  Woodwinds: 'Metais',
  'Bells & Mallets': 'Plucks & Sinos',
  Plucked: 'Plucks & Sinos',
  Guitar: 'Plucks & Sinos',
  World: 'Plucks & Sinos',
  Piano: 'Teclas',
  'E-Piano': 'Teclas',
  Organ: 'Teclas',
  'Accordion & Harmonica': 'Teclas',
  Drums: 'Percussão & FX',
  FX: 'Percussão & FX',
};

/** Categoria de um patch do Synth2 pelo nome. */
export function synth2Category(name: string): Synth2Category {
  const trimmed = name.trim();
  for (const { pattern, category } of PREFIXES) {
    if (pattern.test(trimmed)) return category;
  }
  if (PERCUSSION.test(trimmed) && !/organ/i.test(trimmed)) return 'Percussão & FX';
  // "Flute Pad", "Bell Pad": quem leva "Pad" no nome é pad.
  if (/\bpad\b/i.test(trimmed)) return 'Pads';
  return FROM_GENERAL[categorizePreset(trimmed, 'Synths')] ?? 'Synths';
}
