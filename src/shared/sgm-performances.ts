/**
 * Performances do Preseter SGM (1 a 4 partes, só programas SGM-V2.01).
 * Gerado por scripts/generate-sgm-performances.py — não edite à mão.
 */

export interface SgmPerformancePart {
  /** Índice em SGM_PROGRAMS. */
  program: number;
  volumeDb: number;
  /** -1 (esquerda) a +1 (direita). */
  pan: number;
  transpose: number;
  keyLow: number;
  keyHigh: number;
  velLow: number;
  velHigh: number;
  /** Arpejador da parte: índice em SGM_ARP_MODES (0 = desligado). */
  arpMode: number;
  /** Índice em SGM_ARP_RATES. */
  arpRate: number;
  arpOctaves: number;
  /** Mixagem da parte: escala do reverb/delay próprios e ajustes de EQ (dB) e compressor. */
  reverbScale: number;
  delayScale: number;
  eqLowDb: number;
  eqHighDb: number;
  compressorAdd: number;
}

export interface SgmPerformanceFx {
  reverb: number;
  /** 0 Room, 1 Plate, 2 Hall. */
  reverbType: number;
  delay: number;
  delayMs: number;
  delayFeedback: number;
}

export interface SgmPerformance {
  id: string;
  name: string;
  category: string;
  parts: SgmPerformancePart[];
  fx: SgmPerformanceFx;
}

export const SGM_ARP_MODES: string[] = ["Off", "Up", "Down", "Up/Down", "Random", "Tocado", "Gate"];
export const SGM_ARP_RATES: string[] = ["1/4", "1/8", "1/8T", "1/16", "1/16T", "1/32"];

export const SGM_PERFORMANCE_CATEGORIES: string[] = [
  "Piano & Teclados",
  "Piano Elétrico",
  "Órgãos",
  "Cordas & Orquestra",
  "Metais",
  "Sopros",
  "Leads",
  "Pads & Atmosferas",
  "Baixo & Guitarra",
  "Étnicos",
  "Percussão & Malletes",
  "Bateria",
  "FX & Trilha",
  "Splits & Combos",
  "Ensembles Clássicos",
  "Synth · Arp & Gate",
];

export const SGM_PERFORMANCES: SgmPerformance[] = [
  { id: "perf:piano-piano-1-violin", name: "Piano · Piano 1 + Violin", category: "Piano & Teclados", fx: { reverb: 0.14, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 0, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 16, volumeDb: -7.0, pan: -0.25, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:piano-piano-2-polysynth", name: "Piano · Piano 2 + Polysynth", category: "Piano & Teclados", fx: { reverb: 0.17, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 1, volumeDb: 0.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 66, volumeDb: -8.0, pan: 0.25, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:piano-piano-3-synth-vox", name: "Piano · Piano 3 + Synth Vox", category: "Piano & Teclados", fx: { reverb: 0.14, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 2, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 30, volumeDb: -6.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:piano-honkey-tonk-tremolo-strings-3-camadas", name: "Piano · Honkey-tonk + Tremolo Strings (3 camadas)", category: "Piano & Teclados", fx: { reverb: 0.17, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 3, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 20, volumeDb: -8.0, pan: -0.25, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
    { program: 68, volumeDb: -11.0, pan: 0.28, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:piano-slap-bass-1-harpsichord", name: "Piano · Slap Bass 1 + Harpsichord", category: "Piano & Teclados", fx: { reverb: 0.14, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 84, volumeDb: -4.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 47, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0, delayScale: 0, eqLowDb: 0, eqHighDb: -2, compressorAdd: 0.1 },
    { program: 4, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 48, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: -4, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:piano-clav-piano-3", name: "Piano · Clav. + Piano 3", category: "Piano & Teclados", fx: { reverb: 0.14, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 5, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 84, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 2, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 85, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:piano-piano-1-synth-strings-1-4-camadas", name: "Piano · Piano 1 + Synth Strings 1 (4 camadas)", category: "Piano & Teclados", fx: { reverb: 0.17, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 0, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 26, volumeDb: -8.0, pan: -0.30, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
    { program: 71, volumeDb: -11.0, pan: 0.30, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
    { program: 28, volumeDb: -9.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:piano-piano-2-dulcimer", name: "Piano · Piano 2 + Dulcimer", category: "Piano & Teclados", fx: { reverb: 0.14, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 1, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 103, volumeDb: -8.0, pan: 0.25, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:piano-piano-3-violin", name: "Piano · Piano 3 + Violin", category: "Piano & Teclados", fx: { reverb: 0.14, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 2, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 16, volumeDb: -7.0, pan: -0.25, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:piano-honkey-tonk-polysynth", name: "Piano · Honkey-tonk + Polysynth", category: "Piano & Teclados", fx: { reverb: 0.17, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 3, volumeDb: 0.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 66, volumeDb: -8.0, pan: 0.25, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:piano-harpsichord-voice-oohs", name: "Piano · Harpsichord + Voice Oohs", category: "Piano & Teclados", fx: { reverb: 0.14, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 4, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 29, volumeDb: -6.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:piano-clav-tremolo-strings-3-camadas", name: "Piano · Clav. + Tremolo Strings (3 camadas)", category: "Piano & Teclados", fx: { reverb: 0.17, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 5, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 20, volumeDb: -8.0, pan: -0.25, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
    { program: 68, volumeDb: -11.0, pan: 0.28, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:piano-slap-bass-1-piano-1", name: "Piano · Slap Bass 1 + Piano 1", category: "Piano & Teclados", fx: { reverb: 0.14, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 84, volumeDb: -4.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 47, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0, delayScale: 0, eqLowDb: 0, eqHighDb: -2, compressorAdd: 0.1 },
    { program: 0, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 48, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: -4, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:piano-piano-2-harpsichord", name: "Piano · Piano 2 + Harpsichord", category: "Piano & Teclados", fx: { reverb: 0.14, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 1, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 84, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 4, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 85, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:piano-piano-3-synth-strings-1-4-camadas", name: "Piano · Piano 3 + Synth Strings 1 (4 camadas)", category: "Piano & Teclados", fx: { reverb: 0.17, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 2, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 26, volumeDb: -8.0, pan: -0.30, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
    { program: 71, volumeDb: -11.0, pan: 0.30, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
    { program: 30, volumeDb: -9.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:piano-honkey-tonk-dulcimer", name: "Piano · Honkey-tonk + Dulcimer", category: "Piano & Teclados", fx: { reverb: 0.14, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 3, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 103, volumeDb: -8.0, pan: 0.25, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:piano-harpsichord-violin", name: "Piano · Harpsichord + Violin", category: "Piano & Teclados", fx: { reverb: 0.14, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 4, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 16, volumeDb: -7.0, pan: -0.25, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:piano-clav-polysynth", name: "Piano · Clav. + Polysynth", category: "Piano & Teclados", fx: { reverb: 0.17, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 5, volumeDb: 0.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 66, volumeDb: -8.0, pan: 0.25, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:piano-piano-1-choir-aahs", name: "Piano · Piano 1 + Choir Aahs", category: "Piano & Teclados", fx: { reverb: 0.14, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 0, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 28, volumeDb: -6.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:piano-piano-2-tremolo-strings-3-camadas", name: "Piano · Piano 2 + Tremolo Strings (3 camadas)", category: "Piano & Teclados", fx: { reverb: 0.17, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 1, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 20, volumeDb: -8.0, pan: -0.25, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
    { program: 68, volumeDb: -11.0, pan: 0.28, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:piano-slap-bass-1-piano-3", name: "Piano · Slap Bass 1 + Piano 3", category: "Piano & Teclados", fx: { reverb: 0.14, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 84, volumeDb: -4.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 47, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0, delayScale: 0, eqLowDb: 0, eqHighDb: -2, compressorAdd: 0.1 },
    { program: 2, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 48, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: -4, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:piano-honkey-tonk-piano-1", name: "Piano · Honkey-tonk + Piano 1", category: "Piano & Teclados", fx: { reverb: 0.14, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 3, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 84, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 0, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 85, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:piano-harpsichord-synth-strings-1-4-camadas", name: "Piano · Harpsichord + Synth Strings 1 (4 camadas)", category: "Piano & Teclados", fx: { reverb: 0.17, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 4, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 26, volumeDb: -8.0, pan: -0.30, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
    { program: 71, volumeDb: -11.0, pan: 0.30, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
    { program: 29, volumeDb: -9.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:piano-clav-dulcimer", name: "Piano · Clav. + Dulcimer", category: "Piano & Teclados", fx: { reverb: 0.14, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 5, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 103, volumeDb: -8.0, pan: 0.25, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:ep-e-piano-1-polysynth", name: "EP · E.Piano 1 + Polysynth", category: "Piano Elétrico", fx: { reverb: 0.15, reverbType: 1, delay: 0.1, delayMs: 375, delayFeedback: 0.25 }, parts: [
    { program: 6, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 66, volumeDb: -9.0, pan: 0.25, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:ep-e-piano2-cello", name: "EP · E.Piano2 + Cello", category: "Piano Elétrico", fx: { reverb: 0.12, reverbType: 1, delay: 0.1, delayMs: 375, delayFeedback: 0.25 }, parts: [
    { program: 7, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 18, volumeDb: -7.0, pan: -0.22, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:ep-hard-fm-ep-e-piano-1", name: "EP · Hard FM EP + E.Piano 1", category: "Piano Elétrico", fx: { reverb: 0.12, reverbType: 1, delay: 0.1, delayMs: 375, delayFeedback: 0.25 }, parts: [
    { program: 150, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 6, volumeDb: -4.0, pan: 0.00, transpose: 12, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 70, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:ep-fretless-bass-e-piano-1", name: "EP · Fretless Bass + E.Piano 1", category: "Piano Elétrico", fx: { reverb: 0.12, reverbType: 1, delay: 0.1, delayMs: 375, delayFeedback: 0.25 }, parts: [
    { program: 83, volumeDb: -4.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 47, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0, delayScale: 0, eqLowDb: 0, eqHighDb: -2, compressorAdd: 0.1 },
    { program: 6, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 48, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: -4, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:ep-e-piano2-xylophone", name: "EP · E.Piano2 + Xylophone", category: "Piano Elétrico", fx: { reverb: 0.12, reverbType: 1, delay: 0.1, delayMs: 375, delayFeedback: 0.25 }, parts: [
    { program: 7, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 101, volumeDb: -8.0, pan: 0.30, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:ep-hard-fm-ep-sweep-pad", name: "EP · Hard FM EP + Sweep Pad", category: "Piano Elétrico", fx: { reverb: 0.15, reverbType: 1, delay: 0.1, delayMs: 375, delayFeedback: 0.25 }, parts: [
    { program: 150, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 71, volumeDb: -10.0, pan: 0.28, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:ep-e-piano-1-fantasia", name: "EP · E.Piano 1 + Fantasia", category: "Piano Elétrico", fx: { reverb: 0.15, reverbType: 1, delay: 0.1, delayMs: 375, delayFeedback: 0.25 }, parts: [
    { program: 6, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 64, volumeDb: -9.0, pan: 0.25, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:ep-e-piano2-violin", name: "EP · E.Piano2 + Violin", category: "Piano Elétrico", fx: { reverb: 0.12, reverbType: 1, delay: 0.1, delayMs: 375, delayFeedback: 0.25 }, parts: [
    { program: 7, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 16, volumeDb: -7.0, pan: -0.22, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:ep-fingered-bass-e-piano-1", name: "EP · Fingered Bass + E.Piano 1", category: "Piano Elétrico", fx: { reverb: 0.12, reverbType: 1, delay: 0.1, delayMs: 375, delayFeedback: 0.25 }, parts: [
    { program: 81, volumeDb: -4.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 47, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0, delayScale: 0, eqLowDb: 0, eqHighDb: -2, compressorAdd: 0.1 },
    { program: 6, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 48, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: -4, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:ep-e-piano2-vibraphone", name: "EP · E.Piano2 + Vibraphone", category: "Piano Elétrico", fx: { reverb: 0.12, reverbType: 1, delay: 0.1, delayMs: 375, delayFeedback: 0.25 }, parts: [
    { program: 7, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 99, volumeDb: -8.0, pan: 0.30, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:ep-hard-fm-ep-metal-pad", name: "EP · Hard FM EP + Metal Pad", category: "Piano Elétrico", fx: { reverb: 0.15, reverbType: 1, delay: 0.1, delayMs: 375, delayFeedback: 0.25 }, parts: [
    { program: 150, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 69, volumeDb: -10.0, pan: 0.28, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:ep-e-piano-1-halo-pad", name: "EP · E.Piano 1 + Halo Pad", category: "Piano Elétrico", fx: { reverb: 0.15, reverbType: 1, delay: 0.1, delayMs: 375, delayFeedback: 0.25 }, parts: [
    { program: 6, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 70, volumeDb: -9.0, pan: 0.25, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:ep-e-piano2-synth-strings-1", name: "EP · E.Piano2 + Synth Strings 1", category: "Piano Elétrico", fx: { reverb: 0.12, reverbType: 1, delay: 0.1, delayMs: 375, delayFeedback: 0.25 }, parts: [
    { program: 7, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 26, volumeDb: -7.0, pan: -0.22, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:ep-synth-bass-2-e-piano-1", name: "EP · Synth Bass 2 + E.Piano 1", category: "Piano Elétrico", fx: { reverb: 0.12, reverbType: 1, delay: 0.1, delayMs: 375, delayFeedback: 0.25 }, parts: [
    { program: 87, volumeDb: -4.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 47, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0, delayScale: 0, eqLowDb: 0, eqHighDb: -2, compressorAdd: 0.1 },
    { program: 6, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 48, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: -4, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:ep-e-piano2-glockenspiel", name: "EP · E.Piano2 + Glockenspiel", category: "Piano Elétrico", fx: { reverb: 0.12, reverbType: 1, delay: 0.1, delayMs: 375, delayFeedback: 0.25 }, parts: [
    { program: 7, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 97, volumeDb: -8.0, pan: 0.30, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:ep-hard-fm-ep-space-voice", name: "EP · Hard FM EP + Space Voice", category: "Piano Elétrico", fx: { reverb: 0.15, reverbType: 1, delay: 0.1, delayMs: 375, delayFeedback: 0.25 }, parts: [
    { program: 150, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 67, volumeDb: -10.0, pan: 0.28, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:ep-e-piano-1-bowed-glass", name: "EP · E.Piano 1 + Bowed Glass", category: "Piano Elétrico", fx: { reverb: 0.15, reverbType: 1, delay: 0.1, delayMs: 375, delayFeedback: 0.25 }, parts: [
    { program: 6, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 68, volumeDb: -9.0, pan: 0.25, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:ep-e-piano2-strings", name: "EP · E.Piano2 + Strings", category: "Piano Elétrico", fx: { reverb: 0.12, reverbType: 1, delay: 0.1, delayMs: 375, delayFeedback: 0.25 }, parts: [
    { program: 7, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 24, volumeDb: -7.0, pan: -0.22, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:ep-slap-bass-2-e-piano-1", name: "EP · Slap Bass 2 + E.Piano 1", category: "Piano Elétrico", fx: { reverb: 0.12, reverbType: 1, delay: 0.1, delayMs: 375, delayFeedback: 0.25 }, parts: [
    { program: 85, volumeDb: -4.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 47, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0, delayScale: 0, eqLowDb: 0, eqHighDb: -2, compressorAdd: 0.1 },
    { program: 6, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 48, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: -4, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:ep-e-piano2-dulcimer", name: "EP · E.Piano2 + Dulcimer", category: "Piano Elétrico", fx: { reverb: 0.12, reverbType: 1, delay: 0.1, delayMs: 375, delayFeedback: 0.25 }, parts: [
    { program: 7, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 103, volumeDb: -8.0, pan: 0.30, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:ep-hard-fm-ep-warm-pad", name: "EP · Hard FM EP + Warm Pad", category: "Piano Elétrico", fx: { reverb: 0.15, reverbType: 1, delay: 0.1, delayMs: 375, delayFeedback: 0.25 }, parts: [
    { program: 150, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 65, volumeDb: -10.0, pan: 0.28, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:organ-organ-1", name: "Organ · Organ 1", category: "Órgãos", fx: { reverb: 0.1, reverbType: 0, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 8, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:organ-organ-2-voice-oohs", name: "Organ · Organ 2 + Voice Oohs", category: "Órgãos", fx: { reverb: 0.1, reverbType: 0, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 9, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 29, volumeDb: -8.0, pan: 0.22, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:organ-organ-3-strings", name: "Organ · Organ 3 + Strings", category: "Órgãos", fx: { reverb: 0.1, reverbType: 0, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 10, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 24, volumeDb: -8.0, pan: -0.25, transpose: 12, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:organ-pipe-organ-bowed-glass", name: "Organ · Pipe Organ + Bowed Glass", category: "Órgãos", fx: { reverb: 0.13, reverbType: 0, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 11, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 68, volumeDb: -9.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:organ-reed-organ-harpsichord", name: "Organ · Reed Organ + Harpsichord", category: "Órgãos", fx: { reverb: 0.1, reverbType: 0, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 12, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 59, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 4, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 60, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:organ-organ-1-organ-1", name: "Organ · Organ 1 + Organ 1", category: "Órgãos", fx: { reverb: 0.1, reverbType: 0, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 8, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 8, volumeDb: -4.0, pan: 0.00, transpose: 12, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 84, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:organ-organ-2", name: "Organ · Organ 2", category: "Órgãos", fx: { reverb: 0.1, reverbType: 0, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 9, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:organ-organ-3-voice-oohs", name: "Organ · Organ 3 + Voice Oohs", category: "Órgãos", fx: { reverb: 0.1, reverbType: 0, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 10, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 29, volumeDb: -8.0, pan: 0.22, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:organ-pipe-organ-cello", name: "Organ · Pipe Organ + Cello", category: "Órgãos", fx: { reverb: 0.1, reverbType: 0, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 11, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 18, volumeDb: -8.0, pan: -0.25, transpose: 12, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:organ-reed-organ-polysynth", name: "Organ · Reed Organ + Polysynth", category: "Órgãos", fx: { reverb: 0.13, reverbType: 0, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 12, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 66, volumeDb: -9.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:organ-organ-1-harpsichord", name: "Organ · Organ 1 + Harpsichord", category: "Órgãos", fx: { reverb: 0.1, reverbType: 0, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 8, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 59, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 4, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 60, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:organ-organ-2-organ-2", name: "Organ · Organ 2 + Organ 2", category: "Órgãos", fx: { reverb: 0.1, reverbType: 0, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 9, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 9, volumeDb: -4.0, pan: 0.00, transpose: 12, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 84, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:organ-organ-3", name: "Organ · Organ 3", category: "Órgãos", fx: { reverb: 0.1, reverbType: 0, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 10, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:organ-pipe-organ-voice-oohs", name: "Organ · Pipe Organ + Voice Oohs", category: "Órgãos", fx: { reverb: 0.1, reverbType: 0, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 11, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 29, volumeDb: -8.0, pan: 0.22, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:organ-reed-organ-violin", name: "Organ · Reed Organ + Violin", category: "Órgãos", fx: { reverb: 0.1, reverbType: 0, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 12, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 16, volumeDb: -8.0, pan: -0.25, transpose: 12, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:organ-organ-1-fantasia", name: "Organ · Organ 1 + Fantasia", category: "Órgãos", fx: { reverb: 0.13, reverbType: 0, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 8, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 64, volumeDb: -9.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:organ-organ-2-harpsichord", name: "Organ · Organ 2 + Harpsichord", category: "Órgãos", fx: { reverb: 0.1, reverbType: 0, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 9, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 59, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 4, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 60, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:organ-organ-3-organ-3", name: "Organ · Organ 3 + Organ 3", category: "Órgãos", fx: { reverb: 0.1, reverbType: 0, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 10, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 10, volumeDb: -4.0, pan: 0.00, transpose: 12, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 84, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:organ-pipe-organ", name: "Organ · Pipe Organ", category: "Órgãos", fx: { reverb: 0.1, reverbType: 0, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 11, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:organ-reed-organ-voice-oohs", name: "Organ · Reed Organ + Voice Oohs", category: "Órgãos", fx: { reverb: 0.1, reverbType: 0, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 12, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 29, volumeDb: -8.0, pan: 0.22, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:organ-organ-1-synth-strings-1", name: "Organ · Organ 1 + Synth Strings 1", category: "Órgãos", fx: { reverb: 0.1, reverbType: 0, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 8, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 26, volumeDb: -8.0, pan: -0.25, transpose: 12, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:organ-organ-2-halo-pad", name: "Organ · Organ 2 + Halo Pad", category: "Órgãos", fx: { reverb: 0.13, reverbType: 0, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 9, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 70, volumeDb: -9.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:organ-organ-3-harpsichord", name: "Organ · Organ 3 + Harpsichord", category: "Órgãos", fx: { reverb: 0.1, reverbType: 0, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 10, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 59, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 4, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 60, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:organ-pipe-organ-pipe-organ", name: "Organ · Pipe Organ + Pipe Organ", category: "Órgãos", fx: { reverb: 0.1, reverbType: 0, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 11, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 11, volumeDb: -4.0, pan: 0.00, transpose: 12, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 84, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:organ-reed-organ", name: "Organ · Reed Organ", category: "Órgãos", fx: { reverb: 0.1, reverbType: 0, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 12, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:organ-organ-1-voice-oohs", name: "Organ · Organ 1 + Voice Oohs", category: "Órgãos", fx: { reverb: 0.1, reverbType: 0, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 8, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 29, volumeDb: -8.0, pan: 0.22, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:organ-organ-2-strings", name: "Organ · Organ 2 + Strings", category: "Órgãos", fx: { reverb: 0.1, reverbType: 0, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 9, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 24, volumeDb: -8.0, pan: -0.25, transpose: 12, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:organ-organ-3-bowed-glass", name: "Organ · Organ 3 + Bowed Glass", category: "Órgãos", fx: { reverb: 0.13, reverbType: 0, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 10, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 68, volumeDb: -9.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:organ-pipe-organ-harpsichord", name: "Organ · Pipe Organ + Harpsichord", category: "Órgãos", fx: { reverb: 0.1, reverbType: 0, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 11, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 59, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 4, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 60, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:organ-reed-organ-reed-organ", name: "Organ · Reed Organ + Reed Organ", category: "Órgãos", fx: { reverb: 0.1, reverbType: 0, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 12, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 12, volumeDb: -4.0, pan: 0.00, transpose: 12, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 84, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:organ-organ-3-cello", name: "Organ · Organ 3 + Cello", category: "Órgãos", fx: { reverb: 0.1, reverbType: 0, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 10, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 18, volumeDb: -8.0, pan: -0.25, transpose: 12, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:organ-pipe-organ-polysynth", name: "Organ · Pipe Organ + Polysynth", category: "Órgãos", fx: { reverb: 0.13, reverbType: 0, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 11, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 66, volumeDb: -9.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:organ-pipe-organ-violin", name: "Organ · Pipe Organ + Violin", category: "Órgãos", fx: { reverb: 0.1, reverbType: 0, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 11, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 16, volumeDb: -8.0, pan: -0.25, transpose: 12, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:organ-reed-organ-fantasia", name: "Organ · Reed Organ + Fantasia", category: "Órgãos", fx: { reverb: 0.13, reverbType: 0, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 12, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 64, volumeDb: -9.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:organ-reed-organ-synth-strings-1", name: "Organ · Reed Organ + Synth Strings 1", category: "Órgãos", fx: { reverb: 0.1, reverbType: 0, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 12, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 26, volumeDb: -8.0, pan: -0.25, transpose: 12, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:organ-organ-1-halo-pad", name: "Organ · Organ 1 + Halo Pad", category: "Órgãos", fx: { reverb: 0.13, reverbType: 0, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 8, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 70, volumeDb: -9.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:organ-organ-1-strings", name: "Organ · Organ 1 + Strings", category: "Órgãos", fx: { reverb: 0.1, reverbType: 0, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 8, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 24, volumeDb: -8.0, pan: -0.25, transpose: 12, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:organ-organ-2-bowed-glass", name: "Organ · Organ 2 + Bowed Glass", category: "Órgãos", fx: { reverb: 0.13, reverbType: 0, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 9, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 68, volumeDb: -9.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:organ-organ-2-cello", name: "Organ · Organ 2 + Cello", category: "Órgãos", fx: { reverb: 0.1, reverbType: 0, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 9, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 18, volumeDb: -8.0, pan: -0.25, transpose: 12, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:organ-organ-3-polysynth", name: "Organ · Organ 3 + Polysynth", category: "Órgãos", fx: { reverb: 0.13, reverbType: 0, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 10, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 66, volumeDb: -9.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:orchestra-violin-slow-strings", name: "Orchestra · Violin + Slow Strings", category: "Cordas & Orquestra", fx: { reverb: 0.22, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 16, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 25, volumeDb: -5.0, pan: 0.00, transpose: 12, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:orchestra-viola-voice-oohs", name: "Orchestra · Viola + Voice Oohs", category: "Cordas & Orquestra", fx: { reverb: 0.22, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 17, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 29, volumeDb: -7.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:orchestra-cello-tuba", name: "Orchestra · Cello + Tuba", category: "Cordas & Orquestra", fx: { reverb: 0.22, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 18, volumeDb: -2.0, pan: -0.15, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 34, volumeDb: -5.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:orchestra-tremolo-strings-baritone-sax", name: "Orchestra · Tremolo Strings + Baritone Sax", category: "Cordas & Orquestra", fx: { reverb: 0.22, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 20, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 43, volumeDb: -6.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:orchestra-strings-harp", name: "Orchestra · Strings + Harp", category: "Cordas & Orquestra", fx: { reverb: 0.22, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 24, volumeDb: -3.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 22, volumeDb: -6.0, pan: -0.25, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:orchestra-slow-strings-cello-3-camadas", name: "Orchestra · Slow Strings + Cello (3 camadas)", category: "Cordas & Orquestra", fx: { reverb: 0.22, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 25, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 18, volumeDb: -5.0, pan: 0.25, transpose: 12, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 30, volumeDb: -8.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:orchestra-synth-strings-1-synth-brass-1-4-camadas", name: "Orchestra · Synth Strings 1 + Synth Brass 1 (4 camadas)", category: "Cordas & Orquestra", fx: { reverb: 0.22, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 26, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 38, volumeDb: -6.0, pan: -0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
    { program: 46, volumeDb: -7.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
    { program: 28, volumeDb: -9.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:orchestra-synth-strings-2-strings", name: "Orchestra · Synth Strings 2 + Strings", category: "Cordas & Orquestra", fx: { reverb: 0.22, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 27, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 24, volumeDb: -5.0, pan: 0.00, transpose: 12, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:orchestra-violin-synth-vox", name: "Orchestra · Violin + Synth Vox", category: "Cordas & Orquestra", fx: { reverb: 0.22, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 16, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 30, volumeDb: -7.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:orchestra-viola-trombone", name: "Orchestra · Viola + Trombone", category: "Cordas & Orquestra", fx: { reverb: 0.22, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 17, volumeDb: -2.0, pan: -0.15, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 33, volumeDb: -5.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:orchestra-cello-recorder", name: "Orchestra · Cello + Recorder", category: "Cordas & Orquestra", fx: { reverb: 0.22, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 18, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 50, volumeDb: -6.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:orchestra-tremolo-strings-harp", name: "Orchestra · Tremolo Strings + Harp", category: "Cordas & Orquestra", fx: { reverb: 0.22, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 20, volumeDb: -3.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 22, volumeDb: -6.0, pan: -0.25, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:orchestra-strings-viola-3-camadas", name: "Orchestra · Strings + Viola (3 camadas)", category: "Cordas & Orquestra", fx: { reverb: 0.22, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 24, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 17, volumeDb: -5.0, pan: 0.25, transpose: 12, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 28, volumeDb: -8.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:orchestra-slow-strings-brass-1-4-camadas", name: "Orchestra · Slow Strings + Brass 1 (4 camadas)", category: "Cordas & Orquestra", fx: { reverb: 0.22, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 25, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 37, volumeDb: -6.0, pan: -0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
    { program: 53, volumeDb: -7.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
    { program: 29, volumeDb: -9.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:orchestra-synth-strings-1-tremolo-strings", name: "Orchestra · Synth Strings 1 + Tremolo Strings", category: "Cordas & Orquestra", fx: { reverb: 0.22, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 26, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 20, volumeDb: -5.0, pan: 0.00, transpose: 12, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:orchestra-synth-strings-2-choir-aahs", name: "Orchestra · Synth Strings 2 + Choir Aahs", category: "Cordas & Orquestra", fx: { reverb: 0.22, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 27, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 28, volumeDb: -7.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:orchestra-violin-trumpet", name: "Orchestra · Violin + Trumpet", category: "Cordas & Orquestra", fx: { reverb: 0.22, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 16, volumeDb: -2.0, pan: -0.15, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 32, volumeDb: -5.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:orchestra-viola-alto-sax", name: "Orchestra · Viola + Alto Sax", category: "Cordas & Orquestra", fx: { reverb: 0.22, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 17, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 41, volumeDb: -6.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:orchestra-cello-harp", name: "Orchestra · Cello + Harp", category: "Cordas & Orquestra", fx: { reverb: 0.22, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 18, volumeDb: -3.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 22, volumeDb: -6.0, pan: -0.25, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:orchestra-tremolo-strings-violin-3-camadas", name: "Orchestra · Tremolo Strings + Violin (3 camadas)", category: "Cordas & Orquestra", fx: { reverb: 0.22, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 20, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 16, volumeDb: -5.0, pan: 0.25, transpose: 12, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 29, volumeDb: -8.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:orchestra-strings-french-horns-4-camadas", name: "Orchestra · Strings + French Horns (4 camadas)", category: "Cordas & Orquestra", fx: { reverb: 0.22, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 24, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 36, volumeDb: -6.0, pan: -0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
    { program: 44, volumeDb: -7.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
    { program: 30, volumeDb: -9.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:orchestra-slow-strings-cello", name: "Orchestra · Slow Strings + Cello", category: "Cordas & Orquestra", fx: { reverb: 0.22, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 25, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 18, volumeDb: -5.0, pan: 0.00, transpose: 12, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:orchestra-synth-strings-1-voice-oohs", name: "Orchestra · Synth Strings 1 + Voice Oohs", category: "Cordas & Orquestra", fx: { reverb: 0.22, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 26, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 29, volumeDb: -7.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:orchestra-synth-strings-2-synth-brass-2", name: "Orchestra · Synth Strings 2 + Synth Brass 2", category: "Cordas & Orquestra", fx: { reverb: 0.22, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 27, volumeDb: -2.0, pan: -0.15, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 39, volumeDb: -5.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:orchestra-violin-piccolo", name: "Orchestra · Violin + Piccolo", category: "Cordas & Orquestra", fx: { reverb: 0.22, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 16, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 48, volumeDb: -6.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:orchestra-viola-harp", name: "Orchestra · Viola + Harp", category: "Cordas & Orquestra", fx: { reverb: 0.22, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 17, volumeDb: -3.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 22, volumeDb: -6.0, pan: -0.25, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:orchestra-cello-synth-strings-2-3-camadas", name: "Orchestra · Cello + Synth Strings 2 (3 camadas)", category: "Cordas & Orquestra", fx: { reverb: 0.22, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 18, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 27, volumeDb: -5.0, pan: 0.25, transpose: 12, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 30, volumeDb: -8.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:orchestra-tremolo-strings-mutedtrumpet-4-camadas", name: "Orchestra · Tremolo Strings + MutedTrumpet (4 camadas)", category: "Cordas & Orquestra", fx: { reverb: 0.22, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 20, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 35, volumeDb: -6.0, pan: -0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
    { program: 51, volumeDb: -7.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
    { program: 28, volumeDb: -9.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:orchestra-strings-viola", name: "Orchestra · Strings + Viola", category: "Cordas & Orquestra", fx: { reverb: 0.22, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 24, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 17, volumeDb: -5.0, pan: 0.00, transpose: 12, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:orchestra-slow-strings-synth-vox", name: "Orchestra · Slow Strings + Synth Vox", category: "Cordas & Orquestra", fx: { reverb: 0.22, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 25, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 30, volumeDb: -7.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:orchestra-synth-strings-1-synth-brass-1", name: "Orchestra · Synth Strings 1 + Synth Brass 1", category: "Cordas & Orquestra", fx: { reverb: 0.22, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 26, volumeDb: -2.0, pan: -0.15, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 38, volumeDb: -5.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:orchestra-synth-strings-2-ocarina", name: "Orchestra · Synth Strings 2 + Ocarina", category: "Cordas & Orquestra", fx: { reverb: 0.22, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 27, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 55, volumeDb: -6.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:orchestra-violin-harp", name: "Orchestra · Violin + Harp", category: "Cordas & Orquestra", fx: { reverb: 0.22, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 16, volumeDb: -3.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 22, volumeDb: -6.0, pan: -0.25, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:orchestra-viola-synth-strings-1-3-camadas", name: "Orchestra · Viola + Synth Strings 1 (3 camadas)", category: "Cordas & Orquestra", fx: { reverb: 0.22, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 17, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 26, volumeDb: -5.0, pan: 0.25, transpose: 12, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 28, volumeDb: -8.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:orchestra-cello-tuba-4-camadas", name: "Orchestra · Cello + Tuba (4 camadas)", category: "Cordas & Orquestra", fx: { reverb: 0.22, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 18, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 34, volumeDb: -6.0, pan: -0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
    { program: 42, volumeDb: -7.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
    { program: 29, volumeDb: -9.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:orchestra-tremolo-strings-violin", name: "Orchestra · Tremolo Strings + Violin", category: "Cordas & Orquestra", fx: { reverb: 0.22, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 20, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 16, volumeDb: -5.0, pan: 0.00, transpose: 12, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:orchestra-strings-choir-aahs", name: "Orchestra · Strings + Choir Aahs", category: "Cordas & Orquestra", fx: { reverb: 0.22, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 24, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 28, volumeDb: -7.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:orchestra-slow-strings-brass-1", name: "Orchestra · Slow Strings + Brass 1", category: "Cordas & Orquestra", fx: { reverb: 0.22, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 25, volumeDb: -2.0, pan: -0.15, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 37, volumeDb: -5.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:orchestra-synth-strings-1-bassoon", name: "Orchestra · Synth Strings 1 + Bassoon", category: "Cordas & Orquestra", fx: { reverb: 0.22, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 26, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 46, volumeDb: -6.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:orchestra-synth-strings-2-harp", name: "Orchestra · Synth Strings 2 + Harp", category: "Cordas & Orquestra", fx: { reverb: 0.22, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 27, volumeDb: -3.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 22, volumeDb: -6.0, pan: -0.25, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:brass-trumpet", name: "Brass · Trumpet", category: "Metais", fx: { reverb: 0.14, reverbType: 1, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 32, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:brass-trombone-french-horns", name: "Brass · Trombone + French Horns", category: "Metais", fx: { reverb: 0.14, reverbType: 1, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 33, volumeDb: -1.0, pan: -0.15, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 36, volumeDb: -4.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:brass-tuba-tremolo-strings", name: "Brass · Tuba + Tremolo Strings", category: "Metais", fx: { reverb: 0.14, reverbType: 1, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 34, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 20, volumeDb: -7.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:brass-mutedtrumpet-oboe", name: "Brass · MutedTrumpet + Oboe", category: "Metais", fx: { reverb: 0.14, reverbType: 1, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 35, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 44, volumeDb: -6.0, pan: -0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:brass-french-horns-charang", name: "Brass · French Horns + Charang", category: "Metais", fx: { reverb: 0.14, reverbType: 1, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 36, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 60, volumeDb: -8.0, pan: 0.25, transpose: 12, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:brass-brass-1-trumpet", name: "Brass · Brass 1 + Trumpet", category: "Metais", fx: { reverb: 0.14, reverbType: 1, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 37, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 32, volumeDb: -5.0, pan: 0.20, transpose: 12, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:brass-synth-brass-1", name: "Brass · Synth Brass 1", category: "Metais", fx: { reverb: 0.14, reverbType: 1, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 38, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:brass-synth-brass-2-tuba", name: "Brass · Synth Brass 2 + Tuba", category: "Metais", fx: { reverb: 0.14, reverbType: 1, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 39, volumeDb: -1.0, pan: -0.15, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 34, volumeDb: -4.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:brass-trumpet-viola", name: "Brass · Trumpet + Viola", category: "Metais", fx: { reverb: 0.14, reverbType: 1, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 32, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 17, volumeDb: -7.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:brass-trombone-recorder", name: "Brass · Trombone + Recorder", category: "Metais", fx: { reverb: 0.14, reverbType: 1, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 33, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 50, volumeDb: -6.0, pan: -0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:brass-tuba-synth-calliope", name: "Brass · Tuba + Synth Calliope", category: "Metais", fx: { reverb: 0.14, reverbType: 1, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 34, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 58, volumeDb: -8.0, pan: 0.25, transpose: 12, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:brass-mutedtrumpet-synth-brass-1", name: "Brass · MutedTrumpet + Synth Brass 1", category: "Metais", fx: { reverb: 0.14, reverbType: 1, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 35, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 38, volumeDb: -5.0, pan: 0.20, transpose: 12, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:brass-french-horns", name: "Brass · French Horns", category: "Metais", fx: { reverb: 0.14, reverbType: 1, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 36, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:brass-brass-1", name: "Brass · Brass 1", category: "Metais", fx: { reverb: 0.14, reverbType: 1, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 37, volumeDb: -1.0, pan: -0.15, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 32, volumeDb: -4.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:brass-synth-brass-1-synth-strings-2", name: "Brass · Synth Brass 1 + Synth Strings 2", category: "Metais", fx: { reverb: 0.14, reverbType: 1, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 38, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 27, volumeDb: -7.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:brass-synth-brass-2-soprano-sax", name: "Brass · Synth Brass 2 + Soprano Sax", category: "Metais", fx: { reverb: 0.14, reverbType: 1, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 39, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 40, volumeDb: -6.0, pan: -0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:brass-trumpet-square-wave", name: "Brass · Trumpet + Square Wave", category: "Metais", fx: { reverb: 0.14, reverbType: 1, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 32, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 56, volumeDb: -8.0, pan: 0.25, transpose: 12, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:brass-trombone", name: "Brass · Trombone", category: "Metais", fx: { reverb: 0.14, reverbType: 1, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 33, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 36, volumeDb: -5.0, pan: 0.20, transpose: 12, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:brass-tuba", name: "Brass · Tuba", category: "Metais", fx: { reverb: 0.14, reverbType: 1, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 34, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:brass-mutedtrumpet", name: "Brass · MutedTrumpet", category: "Metais", fx: { reverb: 0.14, reverbType: 1, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 35, volumeDb: -1.0, pan: -0.15, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 38, volumeDb: -4.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:brass-french-horns-slow-strings", name: "Brass · French Horns + Slow Strings", category: "Metais", fx: { reverb: 0.14, reverbType: 1, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 36, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 25, volumeDb: -7.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:brass-brass-1-bassoon", name: "Brass · Brass 1 + Bassoon", category: "Metais", fx: { reverb: 0.14, reverbType: 1, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 37, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 46, volumeDb: -6.0, pan: -0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:brass-synth-brass-1-5th-saw-wave", name: "Brass · Synth Brass 1 + 5th Saw Wave", category: "Metais", fx: { reverb: 0.14, reverbType: 1, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 38, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 62, volumeDb: -8.0, pan: 0.25, transpose: 12, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:brass-synth-brass-2", name: "Brass · Synth Brass 2", category: "Metais", fx: { reverb: 0.14, reverbType: 1, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 39, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 34, volumeDb: -5.0, pan: 0.20, transpose: 12, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:brass-mutedtrumpet-bottle-blow", name: "Brass · MutedTrumpet + Bottle Blow", category: "Metais", fx: { reverb: 0.14, reverbType: 1, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 35, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 52, volumeDb: -6.0, pan: -0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:brass-trombone-tenor-sax", name: "Brass · Trombone + Tenor Sax", category: "Metais", fx: { reverb: 0.14, reverbType: 1, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 33, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 42, volumeDb: -6.0, pan: -0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:brass-synth-brass-2-piccolo", name: "Brass · Synth Brass 2 + Piccolo", category: "Metais", fx: { reverb: 0.14, reverbType: 1, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 39, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 48, volumeDb: -6.0, pan: -0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:brass-brass-1-whistle", name: "Brass · Brass 1 + Whistle", category: "Metais", fx: { reverb: 0.14, reverbType: 1, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 37, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 54, volumeDb: -6.0, pan: -0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:winds-soprano-sax", name: "Winds · Soprano Sax", category: "Sopros", fx: { reverb: 0.16, reverbType: 2, delay: 0.06, delayMs: 420, delayFeedback: 0.25 }, parts: [
    { program: 40, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:winds-alto-sax-tremolo-strings", name: "Winds · Alto Sax + Tremolo Strings", category: "Sopros", fx: { reverb: 0.16, reverbType: 2, delay: 0.06, delayMs: 420, delayFeedback: 0.25 }, parts: [
    { program: 41, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 20, volumeDb: -7.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:winds-tenor-sax-bassoon", name: "Winds · Tenor Sax + Bassoon", category: "Sopros", fx: { reverb: 0.16, reverbType: 2, delay: 0.06, delayMs: 420, delayFeedback: 0.25 }, parts: [
    { program: 42, volumeDb: -1.0, pan: -0.15, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 46, volumeDb: -4.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:winds-baritone-sax-space-voice", name: "Winds · Baritone Sax + Space Voice", category: "Sopros", fx: { reverb: 0.19, reverbType: 2, delay: 0.06, delayMs: 420, delayFeedback: 0.25 }, parts: [
    { program: 43, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 67, volumeDb: -9.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:winds-oboe-french-horns", name: "Winds · Oboe + French Horns", category: "Sopros", fx: { reverb: 0.16, reverbType: 2, delay: 0.06, delayMs: 420, delayFeedback: 0.25 }, parts: [
    { program: 44, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 36, volumeDb: -6.0, pan: -0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:winds-english-horn-bagpipe", name: "Winds · English Horn + Bagpipe", category: "Sopros", fx: { reverb: 0.16, reverbType: 2, delay: 0.06, delayMs: 420, delayFeedback: 0.25 }, parts: [
    { program: 45, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 93, volumeDb: -6.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:winds-bassoon", name: "Winds · Bassoon", category: "Sopros", fx: { reverb: 0.16, reverbType: 2, delay: 0.06, delayMs: 420, delayFeedback: 0.25 }, parts: [
    { program: 46, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:winds-clarinet-viola", name: "Winds · Clarinet + Viola", category: "Sopros", fx: { reverb: 0.16, reverbType: 2, delay: 0.06, delayMs: 420, delayFeedback: 0.25 }, parts: [
    { program: 47, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 17, volumeDb: -7.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:winds-piccolo-bottle-blow", name: "Winds · Piccolo + Bottle Blow", category: "Sopros", fx: { reverb: 0.16, reverbType: 2, delay: 0.06, delayMs: 420, delayFeedback: 0.25 }, parts: [
    { program: 48, volumeDb: -1.0, pan: -0.15, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 52, volumeDb: -4.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:winds-flute-warm-pad", name: "Winds · Flute + Warm Pad", category: "Sopros", fx: { reverb: 0.19, reverbType: 2, delay: 0.06, delayMs: 420, delayFeedback: 0.25 }, parts: [
    { program: 49, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 65, volumeDb: -9.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:winds-recorder-tuba", name: "Winds · Recorder + Tuba", category: "Sopros", fx: { reverb: 0.16, reverbType: 2, delay: 0.06, delayMs: 420, delayFeedback: 0.25 }, parts: [
    { program: 50, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 34, volumeDb: -6.0, pan: -0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:winds-pan-flute-koto", name: "Winds · Pan Flute + Koto", category: "Sopros", fx: { reverb: 0.16, reverbType: 2, delay: 0.06, delayMs: 420, delayFeedback: 0.25 }, parts: [
    { program: 51, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 91, volumeDb: -6.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:winds-bottle-blow", name: "Winds · Bottle Blow", category: "Sopros", fx: { reverb: 0.16, reverbType: 2, delay: 0.06, delayMs: 420, delayFeedback: 0.25 }, parts: [
    { program: 52, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:winds-shakuhachi-synth-strings-2", name: "Winds · Shakuhachi + Synth Strings 2", category: "Sopros", fx: { reverb: 0.16, reverbType: 2, delay: 0.06, delayMs: 420, delayFeedback: 0.25 }, parts: [
    { program: 53, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 27, volumeDb: -7.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:winds-whistle-tenor-sax", name: "Winds · Whistle + Tenor Sax", category: "Sopros", fx: { reverb: 0.16, reverbType: 2, delay: 0.06, delayMs: 420, delayFeedback: 0.25 }, parts: [
    { program: 54, volumeDb: -1.0, pan: -0.15, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 42, volumeDb: -4.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:winds-ocarina-sweep-pad", name: "Winds · Ocarina + Sweep Pad", category: "Sopros", fx: { reverb: 0.19, reverbType: 2, delay: 0.06, delayMs: 420, delayFeedback: 0.25 }, parts: [
    { program: 55, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 71, volumeDb: -9.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:winds-soprano-sax-trumpet", name: "Winds · Soprano Sax + Trumpet", category: "Sopros", fx: { reverb: 0.16, reverbType: 2, delay: 0.06, delayMs: 420, delayFeedback: 0.25 }, parts: [
    { program: 40, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 32, volumeDb: -6.0, pan: -0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:winds-alto-sax-banjo", name: "Winds · Alto Sax + Banjo", category: "Sopros", fx: { reverb: 0.16, reverbType: 2, delay: 0.06, delayMs: 420, delayFeedback: 0.25 }, parts: [
    { program: 41, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 89, volumeDb: -6.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:winds-tenor-sax", name: "Winds · Tenor Sax", category: "Sopros", fx: { reverb: 0.16, reverbType: 2, delay: 0.06, delayMs: 420, delayFeedback: 0.25 }, parts: [
    { program: 42, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:winds-baritone-sax-slow-strings", name: "Winds · Baritone Sax + Slow Strings", category: "Sopros", fx: { reverb: 0.16, reverbType: 2, delay: 0.06, delayMs: 420, delayFeedback: 0.25 }, parts: [
    { program: 43, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 25, volumeDb: -7.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:winds-oboe-piccolo", name: "Winds · Oboe + Piccolo", category: "Sopros", fx: { reverb: 0.16, reverbType: 2, delay: 0.06, delayMs: 420, delayFeedback: 0.25 }, parts: [
    { program: 44, volumeDb: -1.0, pan: -0.15, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 48, volumeDb: -4.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:winds-english-horn-metal-pad", name: "Winds · English Horn + Metal Pad", category: "Sopros", fx: { reverb: 0.19, reverbType: 2, delay: 0.06, delayMs: 420, delayFeedback: 0.25 }, parts: [
    { program: 45, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 69, volumeDb: -9.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:winds-bassoon-synth-brass-1", name: "Winds · Bassoon + Synth Brass 1", category: "Sopros", fx: { reverb: 0.16, reverbType: 2, delay: 0.06, delayMs: 420, delayFeedback: 0.25 }, parts: [
    { program: 46, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 38, volumeDb: -6.0, pan: -0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:winds-clarinet-shenai", name: "Winds · Clarinet + Shenai", category: "Sopros", fx: { reverb: 0.16, reverbType: 2, delay: 0.06, delayMs: 420, delayFeedback: 0.25 }, parts: [
    { program: 47, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 95, volumeDb: -6.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:winds-piccolo", name: "Winds · Piccolo", category: "Sopros", fx: { reverb: 0.16, reverbType: 2, delay: 0.06, delayMs: 420, delayFeedback: 0.25 }, parts: [
    { program: 48, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:winds-flute-tremolo-strings", name: "Winds · Flute + Tremolo Strings", category: "Sopros", fx: { reverb: 0.16, reverbType: 2, delay: 0.06, delayMs: 420, delayFeedback: 0.25 }, parts: [
    { program: 49, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 20, volumeDb: -7.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:winds-recorder-whistle", name: "Winds · Recorder + Whistle", category: "Sopros", fx: { reverb: 0.16, reverbType: 2, delay: 0.06, delayMs: 420, delayFeedback: 0.25 }, parts: [
    { program: 50, volumeDb: -1.0, pan: -0.15, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 54, volumeDb: -4.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:winds-pan-flute-space-voice", name: "Winds · Pan Flute + Space Voice", category: "Sopros", fx: { reverb: 0.19, reverbType: 2, delay: 0.06, delayMs: 420, delayFeedback: 0.25 }, parts: [
    { program: 51, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 67, volumeDb: -9.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:winds-bottle-blow-french-horns", name: "Winds · Bottle Blow + French Horns", category: "Sopros", fx: { reverb: 0.16, reverbType: 2, delay: 0.06, delayMs: 420, delayFeedback: 0.25 }, parts: [
    { program: 52, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 36, volumeDb: -6.0, pan: -0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:winds-shakuhachi-bagpipe", name: "Winds · Shakuhachi + Bagpipe", category: "Sopros", fx: { reverb: 0.16, reverbType: 2, delay: 0.06, delayMs: 420, delayFeedback: 0.25 }, parts: [
    { program: 53, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 93, volumeDb: -6.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:winds-whistle", name: "Winds · Whistle", category: "Sopros", fx: { reverb: 0.16, reverbType: 2, delay: 0.06, delayMs: 420, delayFeedback: 0.25 }, parts: [
    { program: 54, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:winds-ocarina-viola", name: "Winds · Ocarina + Viola", category: "Sopros", fx: { reverb: 0.16, reverbType: 2, delay: 0.06, delayMs: 420, delayFeedback: 0.25 }, parts: [
    { program: 55, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 17, volumeDb: -7.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:winds-soprano-sax-oboe", name: "Winds · Soprano Sax + Oboe", category: "Sopros", fx: { reverb: 0.16, reverbType: 2, delay: 0.06, delayMs: 420, delayFeedback: 0.25 }, parts: [
    { program: 40, volumeDb: -1.0, pan: -0.15, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 44, volumeDb: -4.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:winds-alto-sax-warm-pad", name: "Winds · Alto Sax + Warm Pad", category: "Sopros", fx: { reverb: 0.19, reverbType: 2, delay: 0.06, delayMs: 420, delayFeedback: 0.25 }, parts: [
    { program: 41, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 65, volumeDb: -9.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:winds-tenor-sax-tuba", name: "Winds · Tenor Sax + Tuba", category: "Sopros", fx: { reverb: 0.16, reverbType: 2, delay: 0.06, delayMs: 420, delayFeedback: 0.25 }, parts: [
    { program: 42, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 34, volumeDb: -6.0, pan: -0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:winds-baritone-sax-koto", name: "Winds · Baritone Sax + Koto", category: "Sopros", fx: { reverb: 0.16, reverbType: 2, delay: 0.06, delayMs: 420, delayFeedback: 0.25 }, parts: [
    { program: 43, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 91, volumeDb: -6.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:winds-oboe", name: "Winds · Oboe", category: "Sopros", fx: { reverb: 0.16, reverbType: 2, delay: 0.06, delayMs: 420, delayFeedback: 0.25 }, parts: [
    { program: 44, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:winds-english-horn-synth-strings-2", name: "Winds · English Horn + Synth Strings 2", category: "Sopros", fx: { reverb: 0.16, reverbType: 2, delay: 0.06, delayMs: 420, delayFeedback: 0.25 }, parts: [
    { program: 45, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 27, volumeDb: -7.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:winds-bassoon-recorder", name: "Winds · Bassoon + Recorder", category: "Sopros", fx: { reverb: 0.16, reverbType: 2, delay: 0.06, delayMs: 420, delayFeedback: 0.25 }, parts: [
    { program: 46, volumeDb: -1.0, pan: -0.15, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 50, volumeDb: -4.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:winds-clarinet-sweep-pad", name: "Winds · Clarinet + Sweep Pad", category: "Sopros", fx: { reverb: 0.19, reverbType: 2, delay: 0.06, delayMs: 420, delayFeedback: 0.25 }, parts: [
    { program: 47, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 71, volumeDb: -9.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:lead-square-wave", name: "Lead · Square Wave", category: "Leads", fx: { reverb: 0.12, reverbType: 1, delay: 0.2, delayMs: 375, delayFeedback: 0.35 }, parts: [
    { program: 56, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:lead-saw-wave-charang", name: "Lead · Saw Wave + Charang", category: "Leads", fx: { reverb: 0.12, reverbType: 1, delay: 0.2, delayMs: 375, delayFeedback: 0.35 }, parts: [
    { program: 57, volumeDb: -2.0, pan: -0.15, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 60, volumeDb: -5.0, pan: 0.20, transpose: 12, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:lead-synth-calliope-space-voice", name: "Lead · Synth Calliope + Space Voice", category: "Leads", fx: { reverb: 0.15, reverbType: 1, delay: 0.2, delayMs: 375, delayFeedback: 0.35 }, parts: [
    { program: 58, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 67, volumeDb: -9.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:lead-fretless-bass-chiffer-lead", name: "Lead · Fretless Bass + Chiffer Lead", category: "Leads", fx: { reverb: 0.12, reverbType: 1, delay: 0.2, delayMs: 375, delayFeedback: 0.35 }, parts: [
    { program: 83, volumeDb: -4.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 47, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0, delayScale: 0, eqLowDb: 0, eqHighDb: -2, compressorAdd: 0.1 },
    { program: 59, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 48, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: -4, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:lead-charang-strings", name: "Lead · Charang + Strings", category: "Leads", fx: { reverb: 0.12, reverbType: 1, delay: 0.2, delayMs: 375, delayFeedback: 0.35 }, parts: [
    { program: 60, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 24, volumeDb: -8.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:lead-solo-vox-hard-fm-ep", name: "Lead · Solo Vox + Hard FM EP", category: "Leads", fx: { reverb: 0.12, reverbType: 1, delay: 0.2, delayMs: 375, delayFeedback: 0.35 }, parts: [
    { program: 61, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 150, volumeDb: -7.0, pan: -0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:lead-5th-saw-wave-saw-wave-3-camadas", name: "Lead · 5th Saw Wave + Saw Wave (3 camadas)", category: "Leads", fx: { reverb: 0.15, reverbType: 1, delay: 0.2, delayMs: 375, delayFeedback: 0.35 }, parts: [
    { program: 62, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 57, volumeDb: -6.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
    { program: 71, volumeDb: -11.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:lead-bass-lead", name: "Lead · Bass & Lead", category: "Leads", fx: { reverb: 0.12, reverbType: 1, delay: 0.2, delayMs: 375, delayFeedback: 0.35 }, parts: [
    { program: 63, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:lead-square-wave-chiffer-lead", name: "Lead · Square Wave + Chiffer Lead", category: "Leads", fx: { reverb: 0.12, reverbType: 1, delay: 0.2, delayMs: 375, delayFeedback: 0.35 }, parts: [
    { program: 56, volumeDb: -2.0, pan: -0.15, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 59, volumeDb: -5.0, pan: 0.20, transpose: 12, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:lead-saw-wave-polysynth", name: "Lead · Saw Wave + Polysynth", category: "Leads", fx: { reverb: 0.15, reverbType: 1, delay: 0.2, delayMs: 375, delayFeedback: 0.35 }, parts: [
    { program: 57, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 66, volumeDb: -9.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:lead-picked-bass-synth-calliope", name: "Lead · Picked Bass + Synth Calliope", category: "Leads", fx: { reverb: 0.12, reverbType: 1, delay: 0.2, delayMs: 375, delayFeedback: 0.35 }, parts: [
    { program: 82, volumeDb: -4.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 47, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0, delayScale: 0, eqLowDb: 0, eqHighDb: -2, compressorAdd: 0.1 },
    { program: 58, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 48, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: -4, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:lead-chiffer-lead-tremolo-strings", name: "Lead · Chiffer Lead + Tremolo Strings", category: "Leads", fx: { reverb: 0.12, reverbType: 1, delay: 0.2, delayMs: 375, delayFeedback: 0.35 }, parts: [
    { program: 59, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 20, volumeDb: -8.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:lead-charang-e-piano-1", name: "Lead · Charang + E.Piano 1", category: "Leads", fx: { reverb: 0.12, reverbType: 1, delay: 0.2, delayMs: 375, delayFeedback: 0.35 }, parts: [
    { program: 60, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 6, volumeDb: -7.0, pan: -0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:lead-solo-vox-square-wave-3-camadas", name: "Lead · Solo Vox + Square Wave (3 camadas)", category: "Leads", fx: { reverb: 0.15, reverbType: 1, delay: 0.2, delayMs: 375, delayFeedback: 0.35 }, parts: [
    { program: 61, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 56, volumeDb: -6.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
    { program: 70, volumeDb: -11.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:lead-5th-saw-wave", name: "Lead · 5th Saw Wave", category: "Leads", fx: { reverb: 0.12, reverbType: 1, delay: 0.2, delayMs: 375, delayFeedback: 0.35 }, parts: [
    { program: 62, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:lead-bass-lead-synth-calliope", name: "Lead · Bass & Lead + Synth Calliope", category: "Leads", fx: { reverb: 0.12, reverbType: 1, delay: 0.2, delayMs: 375, delayFeedback: 0.35 }, parts: [
    { program: 63, volumeDb: -2.0, pan: -0.15, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 58, volumeDb: -5.0, pan: 0.20, transpose: 12, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:lead-square-wave-warm-pad", name: "Lead · Square Wave + Warm Pad", category: "Leads", fx: { reverb: 0.15, reverbType: 1, delay: 0.2, delayMs: 375, delayFeedback: 0.35 }, parts: [
    { program: 56, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 65, volumeDb: -9.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:lead-fingered-bass-saw-wave", name: "Lead · Fingered Bass + Saw Wave", category: "Leads", fx: { reverb: 0.12, reverbType: 1, delay: 0.2, delayMs: 375, delayFeedback: 0.35 }, parts: [
    { program: 81, volumeDb: -4.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 47, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0, delayScale: 0, eqLowDb: 0, eqHighDb: -2, compressorAdd: 0.1 },
    { program: 57, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 48, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: -4, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:lead-synth-calliope-cello", name: "Lead · Synth Calliope + Cello", category: "Leads", fx: { reverb: 0.12, reverbType: 1, delay: 0.2, delayMs: 375, delayFeedback: 0.35 }, parts: [
    { program: 58, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 18, volumeDb: -8.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:lead-chiffer-lead-e-piano2", name: "Lead · Chiffer Lead + E.Piano2", category: "Leads", fx: { reverb: 0.12, reverbType: 1, delay: 0.2, delayMs: 375, delayFeedback: 0.35 }, parts: [
    { program: 59, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 7, volumeDb: -7.0, pan: -0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:lead-charang-bass-lead-3-camadas", name: "Lead · Charang + Bass & Lead (3 camadas)", category: "Leads", fx: { reverb: 0.15, reverbType: 1, delay: 0.2, delayMs: 375, delayFeedback: 0.35 }, parts: [
    { program: 60, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 63, volumeDb: -6.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
    { program: 69, volumeDb: -11.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:lead-solo-vox", name: "Lead · Solo Vox", category: "Leads", fx: { reverb: 0.12, reverbType: 1, delay: 0.2, delayMs: 375, delayFeedback: 0.35 }, parts: [
    { program: 61, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:lead-5th-saw-wave-saw-wave", name: "Lead · 5th Saw Wave + Saw Wave", category: "Leads", fx: { reverb: 0.12, reverbType: 1, delay: 0.2, delayMs: 375, delayFeedback: 0.35 }, parts: [
    { program: 62, volumeDb: -2.0, pan: -0.15, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 57, volumeDb: -5.0, pan: 0.20, transpose: 12, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:lead-bass-lead-fantasia", name: "Lead · Bass & Lead + Fantasia", category: "Leads", fx: { reverb: 0.15, reverbType: 1, delay: 0.2, delayMs: 375, delayFeedback: 0.35 }, parts: [
    { program: 63, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 64, volumeDb: -9.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:lead-acoustic-bass-square-wave", name: "Lead · Acoustic Bass + Square Wave", category: "Leads", fx: { reverb: 0.12, reverbType: 1, delay: 0.2, delayMs: 375, delayFeedback: 0.35 }, parts: [
    { program: 80, volumeDb: -4.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 47, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0, delayScale: 0, eqLowDb: 0, eqHighDb: -2, compressorAdd: 0.1 },
    { program: 56, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 48, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: -4, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:lead-saw-wave-viola", name: "Lead · Saw Wave + Viola", category: "Leads", fx: { reverb: 0.12, reverbType: 1, delay: 0.2, delayMs: 375, delayFeedback: 0.35 }, parts: [
    { program: 57, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 17, volumeDb: -8.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:lead-synth-calliope-hard-fm-ep", name: "Lead · Synth Calliope + Hard FM EP", category: "Leads", fx: { reverb: 0.12, reverbType: 1, delay: 0.2, delayMs: 375, delayFeedback: 0.35 }, parts: [
    { program: 58, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 150, volumeDb: -7.0, pan: -0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:lead-chiffer-lead-5th-saw-wave-3-camadas", name: "Lead · Chiffer Lead + 5th Saw Wave (3 camadas)", category: "Leads", fx: { reverb: 0.15, reverbType: 1, delay: 0.2, delayMs: 375, delayFeedback: 0.35 }, parts: [
    { program: 59, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 62, volumeDb: -6.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
    { program: 68, volumeDb: -11.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:lead-charang", name: "Lead · Charang", category: "Leads", fx: { reverb: 0.12, reverbType: 1, delay: 0.2, delayMs: 375, delayFeedback: 0.35 }, parts: [
    { program: 60, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:lead-solo-vox-square-wave", name: "Lead · Solo Vox + Square Wave", category: "Leads", fx: { reverb: 0.12, reverbType: 1, delay: 0.2, delayMs: 375, delayFeedback: 0.35 }, parts: [
    { program: 61, volumeDb: -2.0, pan: -0.15, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 56, volumeDb: -5.0, pan: 0.20, transpose: 12, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:lead-5th-saw-wave-sweep-pad", name: "Lead · 5th Saw Wave + Sweep Pad", category: "Leads", fx: { reverb: 0.15, reverbType: 1, delay: 0.2, delayMs: 375, delayFeedback: 0.35 }, parts: [
    { program: 62, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 71, volumeDb: -9.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:lead-synth-bass-2-bass-lead", name: "Lead · Synth Bass 2 + Bass & Lead", category: "Leads", fx: { reverb: 0.12, reverbType: 1, delay: 0.2, delayMs: 375, delayFeedback: 0.35 }, parts: [
    { program: 87, volumeDb: -4.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 47, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0, delayScale: 0, eqLowDb: 0, eqHighDb: -2, compressorAdd: 0.1 },
    { program: 63, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 48, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: -4, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:lead-square-wave-violin", name: "Lead · Square Wave + Violin", category: "Leads", fx: { reverb: 0.12, reverbType: 1, delay: 0.2, delayMs: 375, delayFeedback: 0.35 }, parts: [
    { program: 56, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 16, volumeDb: -8.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:lead-saw-wave-e-piano-1", name: "Lead · Saw Wave + E.Piano 1", category: "Leads", fx: { reverb: 0.12, reverbType: 1, delay: 0.2, delayMs: 375, delayFeedback: 0.35 }, parts: [
    { program: 57, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 6, volumeDb: -7.0, pan: -0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:lead-synth-calliope-solo-vox-3-camadas", name: "Lead · Synth Calliope + Solo Vox (3 camadas)", category: "Leads", fx: { reverb: 0.15, reverbType: 1, delay: 0.2, delayMs: 375, delayFeedback: 0.35 }, parts: [
    { program: 58, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 61, volumeDb: -6.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
    { program: 67, volumeDb: -11.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:lead-chiffer-lead", name: "Lead · Chiffer Lead", category: "Leads", fx: { reverb: 0.12, reverbType: 1, delay: 0.2, delayMs: 375, delayFeedback: 0.35 }, parts: [
    { program: 59, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:lead-charang-bass-lead", name: "Lead · Charang + Bass & Lead", category: "Leads", fx: { reverb: 0.12, reverbType: 1, delay: 0.2, delayMs: 375, delayFeedback: 0.35 }, parts: [
    { program: 60, volumeDb: -2.0, pan: -0.15, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 63, volumeDb: -5.0, pan: 0.20, transpose: 12, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:lead-solo-vox-halo-pad", name: "Lead · Solo Vox + Halo Pad", category: "Leads", fx: { reverb: 0.15, reverbType: 1, delay: 0.2, delayMs: 375, delayFeedback: 0.35 }, parts: [
    { program: 61, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 70, volumeDb: -9.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:lead-synth-bass-1-5th-saw-wave", name: "Lead · Synth Bass 1 + 5th Saw Wave", category: "Leads", fx: { reverb: 0.12, reverbType: 1, delay: 0.2, delayMs: 375, delayFeedback: 0.35 }, parts: [
    { program: 86, volumeDb: -4.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 47, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0, delayScale: 0, eqLowDb: 0, eqHighDb: -2, compressorAdd: 0.1 },
    { program: 62, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 48, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: -4, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:lead-bass-lead-synth-strings-2", name: "Lead · Bass & Lead + Synth Strings 2", category: "Leads", fx: { reverb: 0.12, reverbType: 1, delay: 0.2, delayMs: 375, delayFeedback: 0.35 }, parts: [
    { program: 63, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 27, volumeDb: -8.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:pad-fantasia", name: "Pad · Fantasia", category: "Pads & Atmosferas", fx: { reverb: 0.22, reverbType: 2, delay: 0.14, delayMs: 500, delayFeedback: 0.4 }, parts: [
    { program: 64, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:pad-warm-pad-bowed-glass", name: "Pad · Warm Pad + Bowed Glass", category: "Pads & Atmosferas", fx: { reverb: 0.22, reverbType: 2, delay: 0.14, delayMs: 500, delayFeedback: 0.4 }, parts: [
    { program: 65, volumeDb: -2.0, pan: -0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 68, volumeDb: -5.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:pad-polysynth-synth-vox", name: "Pad · Polysynth + Synth Vox", category: "Pads & Atmosferas", fx: { reverb: 0.22, reverbType: 2, delay: 0.14, delayMs: 500, delayFeedback: 0.4 }, parts: [
    { program: 66, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 30, volumeDb: -7.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:pad-space-voice-tremolo-strings", name: "Pad · Space Voice + Tremolo Strings", category: "Pads & Atmosferas", fx: { reverb: 0.22, reverbType: 2, delay: 0.14, delayMs: 500, delayFeedback: 0.4 }, parts: [
    { program: 67, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 20, volumeDb: -8.0, pan: -0.25, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:pad-bowed-glass-harpsichord", name: "Pad · Bowed Glass + Harpsichord", category: "Pads & Atmosferas", fx: { reverb: 0.22, reverbType: 2, delay: 0.14, delayMs: 500, delayFeedback: 0.4 }, parts: [
    { program: 68, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 4, volumeDb: -6.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:pad-metal-pad-goblin", name: "Pad · Metal Pad + Goblin", category: "Pads & Atmosferas", fx: { reverb: 0.22, reverbType: 2, delay: 0.14, delayMs: 500, delayFeedback: 0.4 }, parts: [
    { program: 69, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 138, volumeDb: -9.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:pad-halo-pad-5th-saw-wave-3-camadas", name: "Pad · Halo Pad + 5th Saw Wave (3 camadas)", category: "Pads & Atmosferas", fx: { reverb: 0.22, reverbType: 2, delay: 0.14, delayMs: 500, delayFeedback: 0.4 }, parts: [
    { program: 70, volumeDb: -3.0, pan: -0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 62, volumeDb: -7.0, pan: 0.20, transpose: 12, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
    { program: 28, volumeDb: -9.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:pad-sweep-pad", name: "Pad · Sweep Pad", category: "Pads & Atmosferas", fx: { reverb: 0.22, reverbType: 2, delay: 0.14, delayMs: 500, delayFeedback: 0.4 }, parts: [
    { program: 71, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:pad-fantasia-space-voice", name: "Pad · Fantasia + Space Voice", category: "Pads & Atmosferas", fx: { reverb: 0.22, reverbType: 2, delay: 0.14, delayMs: 500, delayFeedback: 0.4 }, parts: [
    { program: 64, volumeDb: -2.0, pan: -0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 67, volumeDb: -5.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:pad-warm-pad-choir-aahs", name: "Pad · Warm Pad + Choir Aahs", category: "Pads & Atmosferas", fx: { reverb: 0.22, reverbType: 2, delay: 0.14, delayMs: 500, delayFeedback: 0.4 }, parts: [
    { program: 65, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 28, volumeDb: -7.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:pad-polysynth-cello", name: "Pad · Polysynth + Cello", category: "Pads & Atmosferas", fx: { reverb: 0.22, reverbType: 2, delay: 0.14, delayMs: 500, delayFeedback: 0.4 }, parts: [
    { program: 66, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 18, volumeDb: -8.0, pan: -0.25, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:pad-space-voice-clav", name: "Pad · Space Voice + Clav.", category: "Pads & Atmosferas", fx: { reverb: 0.22, reverbType: 2, delay: 0.14, delayMs: 500, delayFeedback: 0.4 }, parts: [
    { program: 67, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 5, volumeDb: -6.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:pad-bowed-glass-brightness", name: "Pad · Bowed Glass + Brightness", category: "Pads & Atmosferas", fx: { reverb: 0.22, reverbType: 2, delay: 0.14, delayMs: 500, delayFeedback: 0.4 }, parts: [
    { program: 68, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 137, volumeDb: -9.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:pad-metal-pad-solo-vox-3-camadas", name: "Pad · Metal Pad + Solo Vox (3 camadas)", category: "Pads & Atmosferas", fx: { reverb: 0.22, reverbType: 2, delay: 0.14, delayMs: 500, delayFeedback: 0.4 }, parts: [
    { program: 69, volumeDb: -3.0, pan: -0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 61, volumeDb: -7.0, pan: 0.20, transpose: 12, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
    { program: 29, volumeDb: -9.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:pad-halo-pad", name: "Pad · Halo Pad", category: "Pads & Atmosferas", fx: { reverb: 0.22, reverbType: 2, delay: 0.14, delayMs: 500, delayFeedback: 0.4 }, parts: [
    { program: 70, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:pad-sweep-pad-polysynth", name: "Pad · Sweep Pad + Polysynth", category: "Pads & Atmosferas", fx: { reverb: 0.22, reverbType: 2, delay: 0.14, delayMs: 500, delayFeedback: 0.4 }, parts: [
    { program: 71, volumeDb: -2.0, pan: -0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 66, volumeDb: -5.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:pad-fantasia-voice-oohs", name: "Pad · Fantasia + Voice Oohs", category: "Pads & Atmosferas", fx: { reverb: 0.22, reverbType: 2, delay: 0.14, delayMs: 500, delayFeedback: 0.4 }, parts: [
    { program: 64, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 29, volumeDb: -7.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:pad-warm-pad-viola", name: "Pad · Warm Pad + Viola", category: "Pads & Atmosferas", fx: { reverb: 0.22, reverbType: 2, delay: 0.14, delayMs: 500, delayFeedback: 0.4 }, parts: [
    { program: 65, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 17, volumeDb: -8.0, pan: -0.25, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:pad-polysynth-piano-1", name: "Pad · Polysynth + Piano 1", category: "Pads & Atmosferas", fx: { reverb: 0.22, reverbType: 2, delay: 0.14, delayMs: 500, delayFeedback: 0.4 }, parts: [
    { program: 66, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 0, volumeDb: -6.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:pad-space-voice-atmosphere", name: "Pad · Space Voice + Atmosphere", category: "Pads & Atmosferas", fx: { reverb: 0.22, reverbType: 2, delay: 0.14, delayMs: 500, delayFeedback: 0.4 }, parts: [
    { program: 67, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 136, volumeDb: -9.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:pad-bowed-glass-charang-3-camadas", name: "Pad · Bowed Glass + Charang (3 camadas)", category: "Pads & Atmosferas", fx: { reverb: 0.22, reverbType: 2, delay: 0.14, delayMs: 500, delayFeedback: 0.4 }, parts: [
    { program: 68, volumeDb: -3.0, pan: -0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 60, volumeDb: -7.0, pan: 0.20, transpose: 12, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
    { program: 30, volumeDb: -9.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:pad-metal-pad", name: "Pad · Metal Pad", category: "Pads & Atmosferas", fx: { reverb: 0.22, reverbType: 2, delay: 0.14, delayMs: 500, delayFeedback: 0.4 }, parts: [
    { program: 69, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:pad-halo-pad-warm-pad", name: "Pad · Halo Pad + Warm Pad", category: "Pads & Atmosferas", fx: { reverb: 0.22, reverbType: 2, delay: 0.14, delayMs: 500, delayFeedback: 0.4 }, parts: [
    { program: 70, volumeDb: -2.0, pan: -0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 65, volumeDb: -5.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:pad-sweep-pad-synth-vox", name: "Pad · Sweep Pad + Synth Vox", category: "Pads & Atmosferas", fx: { reverb: 0.22, reverbType: 2, delay: 0.14, delayMs: 500, delayFeedback: 0.4 }, parts: [
    { program: 71, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 30, volumeDb: -7.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:pad-fantasia-violin", name: "Pad · Fantasia + Violin", category: "Pads & Atmosferas", fx: { reverb: 0.22, reverbType: 2, delay: 0.14, delayMs: 500, delayFeedback: 0.4 }, parts: [
    { program: 64, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 16, volumeDb: -8.0, pan: -0.25, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:pad-warm-pad-piano-2", name: "Pad · Warm Pad + Piano 2", category: "Pads & Atmosferas", fx: { reverb: 0.22, reverbType: 2, delay: 0.14, delayMs: 500, delayFeedback: 0.4 }, parts: [
    { program: 65, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 1, volumeDb: -6.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:pad-polysynth-crystal", name: "Pad · Polysynth + Crystal", category: "Pads & Atmosferas", fx: { reverb: 0.22, reverbType: 2, delay: 0.14, delayMs: 500, delayFeedback: 0.4 }, parts: [
    { program: 66, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 135, volumeDb: -9.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:pad-space-voice-chiffer-lead-3-camadas", name: "Pad · Space Voice + Chiffer Lead (3 camadas)", category: "Pads & Atmosferas", fx: { reverb: 0.22, reverbType: 2, delay: 0.14, delayMs: 500, delayFeedback: 0.4 }, parts: [
    { program: 67, volumeDb: -3.0, pan: -0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 59, volumeDb: -7.0, pan: 0.20, transpose: 12, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
    { program: 28, volumeDb: -9.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:pad-bowed-glass", name: "Pad · Bowed Glass", category: "Pads & Atmosferas", fx: { reverb: 0.22, reverbType: 2, delay: 0.14, delayMs: 500, delayFeedback: 0.4 }, parts: [
    { program: 68, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:pad-metal-pad-fantasia", name: "Pad · Metal Pad + Fantasia", category: "Pads & Atmosferas", fx: { reverb: 0.22, reverbType: 2, delay: 0.14, delayMs: 500, delayFeedback: 0.4 }, parts: [
    { program: 69, volumeDb: -2.0, pan: -0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 64, volumeDb: -5.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:pad-halo-pad-choir-aahs", name: "Pad · Halo Pad + Choir Aahs", category: "Pads & Atmosferas", fx: { reverb: 0.22, reverbType: 2, delay: 0.14, delayMs: 500, delayFeedback: 0.4 }, parts: [
    { program: 70, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 28, volumeDb: -7.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:pad-sweep-pad-synth-strings-2", name: "Pad · Sweep Pad + Synth Strings 2", category: "Pads & Atmosferas", fx: { reverb: 0.22, reverbType: 2, delay: 0.14, delayMs: 500, delayFeedback: 0.4 }, parts: [
    { program: 71, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 27, volumeDb: -8.0, pan: -0.25, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:pad-fantasia-piano-3", name: "Pad · Fantasia + Piano 3", category: "Pads & Atmosferas", fx: { reverb: 0.22, reverbType: 2, delay: 0.14, delayMs: 500, delayFeedback: 0.4 }, parts: [
    { program: 64, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 2, volumeDb: -6.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:pad-warm-pad-soundtrack", name: "Pad · Warm Pad + Soundtrack", category: "Pads & Atmosferas", fx: { reverb: 0.22, reverbType: 2, delay: 0.14, delayMs: 500, delayFeedback: 0.4 }, parts: [
    { program: 65, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 134, volumeDb: -9.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:pad-polysynth-synth-calliope-3-camadas", name: "Pad · Polysynth + Synth Calliope (3 camadas)", category: "Pads & Atmosferas", fx: { reverb: 0.22, reverbType: 2, delay: 0.14, delayMs: 500, delayFeedback: 0.4 }, parts: [
    { program: 66, volumeDb: -3.0, pan: -0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 58, volumeDb: -7.0, pan: 0.20, transpose: 12, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
    { program: 29, volumeDb: -9.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:pad-space-voice", name: "Pad · Space Voice", category: "Pads & Atmosferas", fx: { reverb: 0.22, reverbType: 2, delay: 0.14, delayMs: 500, delayFeedback: 0.4 }, parts: [
    { program: 67, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:pad-bowed-glass-sweep-pad", name: "Pad · Bowed Glass + Sweep Pad", category: "Pads & Atmosferas", fx: { reverb: 0.22, reverbType: 2, delay: 0.14, delayMs: 500, delayFeedback: 0.4 }, parts: [
    { program: 68, volumeDb: -2.0, pan: -0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 71, volumeDb: -5.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:pad-metal-pad-voice-oohs", name: "Pad · Metal Pad + Voice Oohs", category: "Pads & Atmosferas", fx: { reverb: 0.22, reverbType: 2, delay: 0.14, delayMs: 500, delayFeedback: 0.4 }, parts: [
    { program: 69, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 29, volumeDb: -7.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:pad-halo-pad-synth-strings-1", name: "Pad · Halo Pad + Synth Strings 1", category: "Pads & Atmosferas", fx: { reverb: 0.22, reverbType: 2, delay: 0.14, delayMs: 500, delayFeedback: 0.4 }, parts: [
    { program: 70, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 26, volumeDb: -8.0, pan: -0.25, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:pad-sweep-pad-honkey-tonk", name: "Pad · Sweep Pad + Honkey-tonk", category: "Pads & Atmosferas", fx: { reverb: 0.22, reverbType: 2, delay: 0.14, delayMs: 500, delayFeedback: 0.4 }, parts: [
    { program: 71, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 3, volumeDb: -6.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:bass-gtr-acoustic-bass", name: "Bass/Gtr · Acoustic Bass", category: "Baixo & Guitarra", fx: { reverb: 0.06, reverbType: 0, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 80, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:bass-gtr-fingered-bass-polysynth", name: "Bass/Gtr · Fingered Bass + Polysynth", category: "Baixo & Guitarra", fx: { reverb: 0.09, reverbType: 0, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 81, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0, delayScale: 0, eqLowDb: 0, eqHighDb: -2, compressorAdd: 0.1 },
    { program: 66, volumeDb: -10.0, pan: 0.25, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -7, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:bass-gtr-picked-bass-jazz-guitar", name: "Bass/Gtr · Picked Bass + Jazz Guitar", category: "Baixo & Guitarra", fx: { reverb: 0.06, reverbType: 0, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 82, volumeDb: -3.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 47, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0, delayScale: 0, eqLowDb: 0, eqHighDb: -2, compressorAdd: 0.1 },
    { program: 74, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 48, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: -4, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:bass-gtr-clean-guitar-strings", name: "Bass/Gtr · Clean Guitar + Strings", category: "Baixo & Guitarra", fx: { reverb: 0.06, reverbType: 0, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 75, volumeDb: -2.0, pan: -0.15, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 24, volumeDb: -8.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:bass-gtr-slap-bass-1-e-piano2", name: "Bass/Gtr · Slap Bass 1 + E.Piano2", category: "Baixo & Guitarra", fx: { reverb: 0.06, reverbType: 0, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 84, volumeDb: -3.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0, delayScale: 0, eqLowDb: 0, eqHighDb: -2, compressorAdd: 0.1 },
    { program: 7, volumeDb: -6.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: -4, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:bass-gtr-slap-bass-2-overdrive-guitar", name: "Bass/Gtr · Slap Bass 2 + Overdrive Guitar", category: "Baixo & Guitarra", fx: { reverb: 0.06, reverbType: 0, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 85, volumeDb: -3.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0, delayScale: 0, eqLowDb: 0, eqHighDb: -2, compressorAdd: 0.1 },
    { program: 77, volumeDb: -5.0, pan: 0.25, transpose: 12, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: -4, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:bass-gtr-synth-bass-1", name: "Bass/Gtr · Synth Bass 1", category: "Baixo & Guitarra", fx: { reverb: 0.06, reverbType: 0, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 86, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:bass-gtr-synth-bass-2-fantasia", name: "Bass/Gtr · Synth Bass 2 + Fantasia", category: "Baixo & Guitarra", fx: { reverb: 0.09, reverbType: 0, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 87, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0, delayScale: 0, eqLowDb: 0, eqHighDb: -2, compressorAdd: 0.1 },
    { program: 64, volumeDb: -10.0, pan: 0.25, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -7, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:bass-gtr-acoustic-bass-nylon-str-guitar", name: "Bass/Gtr · Acoustic Bass + Nylon-str. Guitar", category: "Baixo & Guitarra", fx: { reverb: 0.06, reverbType: 0, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 80, volumeDb: -3.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 47, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0, delayScale: 0, eqLowDb: 0, eqHighDb: -2, compressorAdd: 0.1 },
    { program: 72, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 48, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: -4, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:bass-gtr-steel-str-gt-cello", name: "Bass/Gtr · Steel-str.Gt + Cello", category: "Baixo & Guitarra", fx: { reverb: 0.06, reverbType: 0, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 73, volumeDb: -2.0, pan: -0.15, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 18, volumeDb: -8.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:bass-gtr-picked-bass-e-piano2", name: "Bass/Gtr · Picked Bass + E.Piano2", category: "Baixo & Guitarra", fx: { reverb: 0.06, reverbType: 0, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 82, volumeDb: -3.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0, delayScale: 0, eqLowDb: 0, eqHighDb: -2, compressorAdd: 0.1 },
    { program: 7, volumeDb: -6.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: -4, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:bass-gtr-fretless-bass-clean-guitar", name: "Bass/Gtr · Fretless Bass + Clean Guitar", category: "Baixo & Guitarra", fx: { reverb: 0.06, reverbType: 0, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 83, volumeDb: -3.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0, delayScale: 0, eqLowDb: 0, eqHighDb: -2, compressorAdd: 0.1 },
    { program: 75, volumeDb: -5.0, pan: 0.25, transpose: 12, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: -4, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:bass-gtr-slap-bass-1", name: "Bass/Gtr · Slap Bass 1", category: "Baixo & Guitarra", fx: { reverb: 0.06, reverbType: 0, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 84, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:bass-gtr-slap-bass-2-halo-pad", name: "Bass/Gtr · Slap Bass 2 + Halo Pad", category: "Baixo & Guitarra", fx: { reverb: 0.09, reverbType: 0, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 85, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0, delayScale: 0, eqLowDb: 0, eqHighDb: -2, compressorAdd: 0.1 },
    { program: 70, volumeDb: -10.0, pan: 0.25, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -7, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:bass-gtr-synth-bass-1-distortion-guitar", name: "Bass/Gtr · Synth Bass 1 + Distortion Guitar", category: "Baixo & Guitarra", fx: { reverb: 0.06, reverbType: 0, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 86, volumeDb: -3.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 47, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0, delayScale: 0, eqLowDb: 0, eqHighDb: -2, compressorAdd: 0.1 },
    { program: 78, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 48, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: -4, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:bass-gtr-gt-harmonics-violin", name: "Bass/Gtr · Gt.Harmonics + Violin", category: "Baixo & Guitarra", fx: { reverb: 0.06, reverbType: 0, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 79, volumeDb: -2.0, pan: -0.15, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 16, volumeDb: -8.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:bass-gtr-acoustic-bass-e-piano2", name: "Bass/Gtr · Acoustic Bass + E.Piano2", category: "Baixo & Guitarra", fx: { reverb: 0.06, reverbType: 0, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 80, volumeDb: -3.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0, delayScale: 0, eqLowDb: 0, eqHighDb: -2, compressorAdd: 0.1 },
    { program: 7, volumeDb: -6.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: -4, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:bass-gtr-fingered-bass-steel-str-gt", name: "Bass/Gtr · Fingered Bass + Steel-str.Gt", category: "Baixo & Guitarra", fx: { reverb: 0.06, reverbType: 0, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 81, volumeDb: -3.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0, delayScale: 0, eqLowDb: 0, eqHighDb: -2, compressorAdd: 0.1 },
    { program: 73, volumeDb: -5.0, pan: 0.25, transpose: 12, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: -4, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:bass-gtr-picked-bass", name: "Bass/Gtr · Picked Bass", category: "Baixo & Guitarra", fx: { reverb: 0.06, reverbType: 0, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 82, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:bass-gtr-fretless-bass-bowed-glass", name: "Bass/Gtr · Fretless Bass + Bowed Glass", category: "Baixo & Guitarra", fx: { reverb: 0.09, reverbType: 0, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 83, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0, delayScale: 0, eqLowDb: 0, eqHighDb: -2, compressorAdd: 0.1 },
    { program: 68, volumeDb: -10.0, pan: 0.25, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -7, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:bass-gtr-slap-bass-1-muted-guitar", name: "Bass/Gtr · Slap Bass 1 + Muted Guitar", category: "Baixo & Guitarra", fx: { reverb: 0.06, reverbType: 0, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 84, volumeDb: -3.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 47, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0, delayScale: 0, eqLowDb: 0, eqHighDb: -2, compressorAdd: 0.1 },
    { program: 76, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 48, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: -4, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:bass-gtr-overdrive-guitar-synth-strings-1", name: "Bass/Gtr · Overdrive Guitar + Synth Strings 1", category: "Baixo & Guitarra", fx: { reverb: 0.06, reverbType: 0, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 77, volumeDb: -2.0, pan: -0.15, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 26, volumeDb: -8.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:bass-gtr-synth-bass-1-e-piano2", name: "Bass/Gtr · Synth Bass 1 + E.Piano2", category: "Baixo & Guitarra", fx: { reverb: 0.06, reverbType: 0, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 86, volumeDb: -3.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0, delayScale: 0, eqLowDb: 0, eqHighDb: -2, compressorAdd: 0.1 },
    { program: 7, volumeDb: -6.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: -4, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:bass-gtr-synth-bass-2-gt-harmonics", name: "Bass/Gtr · Synth Bass 2 + Gt.Harmonics", category: "Baixo & Guitarra", fx: { reverb: 0.06, reverbType: 0, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 87, volumeDb: -3.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0, delayScale: 0, eqLowDb: 0, eqHighDb: -2, compressorAdd: 0.1 },
    { program: 79, volumeDb: -5.0, pan: 0.25, transpose: 12, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: -4, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:ethnic-sitar", name: "Ethnic · Sitar", category: "Étnicos", fx: { reverb: 0.16, reverbType: 2, delay: 0.06, delayMs: 400, delayFeedback: 0.25 }, parts: [
    { program: 88, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:ethnic-banjo-polysynth", name: "Ethnic · Banjo + Polysynth", category: "Étnicos", fx: { reverb: 0.19, reverbType: 2, delay: 0.06, delayMs: 400, delayFeedback: 0.25 }, parts: [
    { program: 89, volumeDb: -1.0, pan: -0.15, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 66, volumeDb: -9.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:ethnic-shamisen-strings", name: "Ethnic · Shamisen + Strings", category: "Étnicos", fx: { reverb: 0.16, reverbType: 2, delay: 0.06, delayMs: 400, delayFeedback: 0.25 }, parts: [
    { program: 90, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 24, volumeDb: -8.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:ethnic-koto-fiddle", name: "Ethnic · Koto + Fiddle", category: "Étnicos", fx: { reverb: 0.16, reverbType: 2, delay: 0.06, delayMs: 400, delayFeedback: 0.25 }, parts: [
    { program: 91, volumeDb: -2.0, pan: -0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 94, volumeDb: -4.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:ethnic-kalimba-marimba", name: "Ethnic · Kalimba + Marimba", category: "Étnicos", fx: { reverb: 0.16, reverbType: 2, delay: 0.06, delayMs: 400, delayFeedback: 0.25 }, parts: [
    { program: 92, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 100, volumeDb: -8.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:ethnic-bagpipe", name: "Ethnic · Bagpipe", category: "Étnicos", fx: { reverb: 0.16, reverbType: 2, delay: 0.06, delayMs: 400, delayFeedback: 0.25 }, parts: [
    { program: 93, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:ethnic-fiddle-sweep-pad", name: "Ethnic · Fiddle + Sweep Pad", category: "Étnicos", fx: { reverb: 0.19, reverbType: 2, delay: 0.06, delayMs: 400, delayFeedback: 0.25 }, parts: [
    { program: 94, volumeDb: -1.0, pan: -0.15, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 71, volumeDb: -9.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:ethnic-shenai-viola", name: "Ethnic · Shenai + Viola", category: "Étnicos", fx: { reverb: 0.16, reverbType: 2, delay: 0.06, delayMs: 400, delayFeedback: 0.25 }, parts: [
    { program: 95, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 17, volumeDb: -8.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:ethnic-sitar-koto", name: "Ethnic · Sitar + Koto", category: "Étnicos", fx: { reverb: 0.16, reverbType: 2, delay: 0.06, delayMs: 400, delayFeedback: 0.25 }, parts: [
    { program: 88, volumeDb: -2.0, pan: -0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 91, volumeDb: -4.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:ethnic-banjo-glockenspiel", name: "Ethnic · Banjo + Glockenspiel", category: "Étnicos", fx: { reverb: 0.16, reverbType: 2, delay: 0.06, delayMs: 400, delayFeedback: 0.25 }, parts: [
    { program: 89, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 97, volumeDb: -8.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:ethnic-shamisen", name: "Ethnic · Shamisen", category: "Étnicos", fx: { reverb: 0.16, reverbType: 2, delay: 0.06, delayMs: 400, delayFeedback: 0.25 }, parts: [
    { program: 90, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:ethnic-koto-bowed-glass", name: "Ethnic · Koto + Bowed Glass", category: "Étnicos", fx: { reverb: 0.19, reverbType: 2, delay: 0.06, delayMs: 400, delayFeedback: 0.25 }, parts: [
    { program: 91, volumeDb: -1.0, pan: -0.15, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 68, volumeDb: -9.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:ethnic-kalimba-synth-strings-1", name: "Ethnic · Kalimba + Synth Strings 1", category: "Étnicos", fx: { reverb: 0.16, reverbType: 2, delay: 0.06, delayMs: 400, delayFeedback: 0.25 }, parts: [
    { program: 92, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 26, volumeDb: -8.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:ethnic-bagpipe-sitar", name: "Ethnic · Bagpipe + Sitar", category: "Étnicos", fx: { reverb: 0.16, reverbType: 2, delay: 0.06, delayMs: 400, delayFeedback: 0.25 }, parts: [
    { program: 93, volumeDb: -2.0, pan: -0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 88, volumeDb: -4.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:ethnic-fiddle-tubular-bells", name: "Ethnic · Fiddle + Tubular Bells", category: "Étnicos", fx: { reverb: 0.16, reverbType: 2, delay: 0.06, delayMs: 400, delayFeedback: 0.25 }, parts: [
    { program: 94, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 102, volumeDb: -8.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:ethnic-shenai", name: "Ethnic · Shenai", category: "Étnicos", fx: { reverb: 0.16, reverbType: 2, delay: 0.06, delayMs: 400, delayFeedback: 0.25 }, parts: [
    { program: 95, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:ethnic-sitar-warm-pad", name: "Ethnic · Sitar + Warm Pad", category: "Étnicos", fx: { reverb: 0.19, reverbType: 2, delay: 0.06, delayMs: 400, delayFeedback: 0.25 }, parts: [
    { program: 88, volumeDb: -1.0, pan: -0.15, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 65, volumeDb: -9.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:ethnic-banjo-tremolo-strings", name: "Ethnic · Banjo + Tremolo Strings", category: "Étnicos", fx: { reverb: 0.16, reverbType: 2, delay: 0.06, delayMs: 400, delayFeedback: 0.25 }, parts: [
    { program: 89, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 20, volumeDb: -8.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:ethnic-shamisen-bagpipe", name: "Ethnic · Shamisen + Bagpipe", category: "Étnicos", fx: { reverb: 0.16, reverbType: 2, delay: 0.06, delayMs: 400, delayFeedback: 0.25 }, parts: [
    { program: 90, volumeDb: -2.0, pan: -0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 93, volumeDb: -4.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:ethnic-koto-vibraphone", name: "Ethnic · Koto + Vibraphone", category: "Étnicos", fx: { reverb: 0.16, reverbType: 2, delay: 0.06, delayMs: 400, delayFeedback: 0.25 }, parts: [
    { program: 91, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 99, volumeDb: -8.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:ethnic-kalimba", name: "Ethnic · Kalimba", category: "Étnicos", fx: { reverb: 0.16, reverbType: 2, delay: 0.06, delayMs: 400, delayFeedback: 0.25 }, parts: [
    { program: 92, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:ethnic-bagpipe-halo-pad", name: "Ethnic · Bagpipe + Halo Pad", category: "Étnicos", fx: { reverb: 0.19, reverbType: 2, delay: 0.06, delayMs: 400, delayFeedback: 0.25 }, parts: [
    { program: 93, volumeDb: -1.0, pan: -0.15, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 70, volumeDb: -9.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:ethnic-fiddle-violin", name: "Ethnic · Fiddle + Violin", category: "Étnicos", fx: { reverb: 0.16, reverbType: 2, delay: 0.06, delayMs: 400, delayFeedback: 0.25 }, parts: [
    { program: 94, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 16, volumeDb: -8.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:ethnic-shenai-shamisen", name: "Ethnic · Shenai + Shamisen", category: "Étnicos", fx: { reverb: 0.16, reverbType: 2, delay: 0.06, delayMs: 400, delayFeedback: 0.25 }, parts: [
    { program: 95, volumeDb: -2.0, pan: -0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 90, volumeDb: -4.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:ethnic-sitar-celesta", name: "Ethnic · Sitar + Celesta", category: "Étnicos", fx: { reverb: 0.16, reverbType: 2, delay: 0.06, delayMs: 400, delayFeedback: 0.25 }, parts: [
    { program: 88, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 96, volumeDb: -8.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:ethnic-banjo", name: "Ethnic · Banjo", category: "Étnicos", fx: { reverb: 0.16, reverbType: 2, delay: 0.06, delayMs: 400, delayFeedback: 0.25 }, parts: [
    { program: 89, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:ethnic-shamisen-space-voice", name: "Ethnic · Shamisen + Space Voice", category: "Étnicos", fx: { reverb: 0.19, reverbType: 2, delay: 0.06, delayMs: 400, delayFeedback: 0.25 }, parts: [
    { program: 90, volumeDb: -1.0, pan: -0.15, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 67, volumeDb: -9.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:ethnic-koto-slow-strings", name: "Ethnic · Koto + Slow Strings", category: "Étnicos", fx: { reverb: 0.16, reverbType: 2, delay: 0.06, delayMs: 400, delayFeedback: 0.25 }, parts: [
    { program: 91, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 25, volumeDb: -8.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:ethnic-kalimba-shenai", name: "Ethnic · Kalimba + Shenai", category: "Étnicos", fx: { reverb: 0.16, reverbType: 2, delay: 0.06, delayMs: 400, delayFeedback: 0.25 }, parts: [
    { program: 92, volumeDb: -2.0, pan: -0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 95, volumeDb: -4.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:ethnic-bagpipe-xylophone", name: "Ethnic · Bagpipe + Xylophone", category: "Étnicos", fx: { reverb: 0.16, reverbType: 2, delay: 0.06, delayMs: 400, delayFeedback: 0.25 }, parts: [
    { program: 93, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 101, volumeDb: -8.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:ethnic-fiddle", name: "Ethnic · Fiddle", category: "Étnicos", fx: { reverb: 0.16, reverbType: 2, delay: 0.06, delayMs: 400, delayFeedback: 0.25 }, parts: [
    { program: 94, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:ethnic-shenai-fantasia", name: "Ethnic · Shenai + Fantasia", category: "Étnicos", fx: { reverb: 0.19, reverbType: 2, delay: 0.06, delayMs: 400, delayFeedback: 0.25 }, parts: [
    { program: 95, volumeDb: -1.0, pan: -0.15, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 64, volumeDb: -9.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:ethnic-sitar-cello", name: "Ethnic · Sitar + Cello", category: "Étnicos", fx: { reverb: 0.16, reverbType: 2, delay: 0.06, delayMs: 400, delayFeedback: 0.25 }, parts: [
    { program: 88, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 18, volumeDb: -8.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:ethnic-banjo-kalimba", name: "Ethnic · Banjo + Kalimba", category: "Étnicos", fx: { reverb: 0.16, reverbType: 2, delay: 0.06, delayMs: 400, delayFeedback: 0.25 }, parts: [
    { program: 89, volumeDb: -2.0, pan: -0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 92, volumeDb: -4.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:ethnic-shamisen-music-box", name: "Ethnic · Shamisen + Music Box", category: "Étnicos", fx: { reverb: 0.16, reverbType: 2, delay: 0.06, delayMs: 400, delayFeedback: 0.25 }, parts: [
    { program: 90, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 98, volumeDb: -8.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:ethnic-koto", name: "Ethnic · Koto", category: "Étnicos", fx: { reverb: 0.16, reverbType: 2, delay: 0.06, delayMs: 400, delayFeedback: 0.25 }, parts: [
    { program: 91, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:ethnic-kalimba-metal-pad", name: "Ethnic · Kalimba + Metal Pad", category: "Étnicos", fx: { reverb: 0.19, reverbType: 2, delay: 0.06, delayMs: 400, delayFeedback: 0.25 }, parts: [
    { program: 92, volumeDb: -1.0, pan: -0.15, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 69, volumeDb: -9.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:ethnic-bagpipe-synth-strings-2", name: "Ethnic · Bagpipe + Synth Strings 2", category: "Étnicos", fx: { reverb: 0.16, reverbType: 2, delay: 0.06, delayMs: 400, delayFeedback: 0.25 }, parts: [
    { program: 93, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 27, volumeDb: -8.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:ethnic-fiddle-banjo", name: "Ethnic · Fiddle + Banjo", category: "Étnicos", fx: { reverb: 0.16, reverbType: 2, delay: 0.06, delayMs: 400, delayFeedback: 0.25 }, parts: [
    { program: 94, volumeDb: -2.0, pan: -0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 89, volumeDb: -4.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:ethnic-shenai-dulcimer", name: "Ethnic · Shenai + Dulcimer", category: "Étnicos", fx: { reverb: 0.16, reverbType: 2, delay: 0.06, delayMs: 400, delayFeedback: 0.25 }, parts: [
    { program: 95, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 103, volumeDb: -8.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:mallets-celesta", name: "Mallets · Celesta", category: "Percussão & Malletes", fx: { reverb: 0.14, reverbType: 1, delay: 0.08, delayMs: 250, delayFeedback: 0.25 }, parts: [
    { program: 96, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:mallets-glockenspiel-cello", name: "Mallets · Glockenspiel + Cello", category: "Percussão & Malletes", fx: { reverb: 0.14, reverbType: 1, delay: 0.08, delayMs: 250, delayFeedback: 0.25 }, parts: [
    { program: 97, volumeDb: -1.0, pan: -0.15, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 18, volumeDb: -8.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:mallets-music-box-polysynth", name: "Mallets · Music Box + Polysynth", category: "Percussão & Malletes", fx: { reverb: 0.17, reverbType: 1, delay: 0.08, delayMs: 250, delayFeedback: 0.25 }, parts: [
    { program: 98, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 66, volumeDb: -9.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:mallets-vibraphone-tubular-bells", name: "Mallets · Vibraphone + Tubular Bells", category: "Percussão & Malletes", fx: { reverb: 0.14, reverbType: 1, delay: 0.08, delayMs: 250, delayFeedback: 0.25 }, parts: [
    { program: 99, volumeDb: -2.0, pan: -0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 102, volumeDb: -4.0, pan: 0.20, transpose: 12, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:mallets-marimba-voice-oohs", name: "Mallets · Marimba + Voice Oohs", category: "Percussão & Malletes", fx: { reverb: 0.14, reverbType: 1, delay: 0.08, delayMs: 250, delayFeedback: 0.25 }, parts: [
    { program: 100, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 29, volumeDb: -8.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:mallets-xylophone", name: "Mallets · Xylophone", category: "Percussão & Malletes", fx: { reverb: 0.14, reverbType: 1, delay: 0.08, delayMs: 250, delayFeedback: 0.25 }, parts: [
    { program: 101, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:mallets-tubular-bells-synth-strings-2", name: "Mallets · Tubular Bells + Synth Strings 2", category: "Percussão & Malletes", fx: { reverb: 0.14, reverbType: 1, delay: 0.08, delayMs: 250, delayFeedback: 0.25 }, parts: [
    { program: 102, volumeDb: -1.0, pan: -0.15, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 27, volumeDb: -8.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:mallets-dulcimer-sweep-pad", name: "Mallets · Dulcimer + Sweep Pad", category: "Percussão & Malletes", fx: { reverb: 0.17, reverbType: 1, delay: 0.08, delayMs: 250, delayFeedback: 0.25 }, parts: [
    { program: 103, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 71, volumeDb: -9.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:mallets-celesta-vibraphone", name: "Mallets · Celesta + Vibraphone", category: "Percussão & Malletes", fx: { reverb: 0.14, reverbType: 1, delay: 0.08, delayMs: 250, delayFeedback: 0.25 }, parts: [
    { program: 96, volumeDb: -2.0, pan: -0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 99, volumeDb: -4.0, pan: 0.20, transpose: 12, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:mallets-glockenspiel-choir-aahs", name: "Mallets · Glockenspiel + Choir Aahs", category: "Percussão & Malletes", fx: { reverb: 0.14, reverbType: 1, delay: 0.08, delayMs: 250, delayFeedback: 0.25 }, parts: [
    { program: 97, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 28, volumeDb: -8.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:mallets-steel-drums", name: "Mallets · Steel Drums", category: "Percussão & Malletes", fx: { reverb: 0.14, reverbType: 1, delay: 0.08, delayMs: 250, delayFeedback: 0.25 }, parts: [
    { program: 106, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:mallets-vibraphone-strings", name: "Mallets · Vibraphone + Strings", category: "Percussão & Malletes", fx: { reverb: 0.14, reverbType: 1, delay: 0.08, delayMs: 250, delayFeedback: 0.25 }, parts: [
    { program: 99, volumeDb: -1.0, pan: -0.15, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 24, volumeDb: -8.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:mallets-marimba-bowed-glass", name: "Mallets · Marimba + Bowed Glass", category: "Percussão & Malletes", fx: { reverb: 0.17, reverbType: 1, delay: 0.08, delayMs: 250, delayFeedback: 0.25 }, parts: [
    { program: 100, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 68, volumeDb: -9.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:mallets-xylophone-celesta", name: "Mallets · Xylophone + Celesta", category: "Percussão & Malletes", fx: { reverb: 0.14, reverbType: 1, delay: 0.08, delayMs: 250, delayFeedback: 0.25 }, parts: [
    { program: 101, volumeDb: -2.0, pan: -0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 96, volumeDb: -4.0, pan: 0.20, transpose: 12, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:mallets-tubular-bells-synth-vox", name: "Mallets · Tubular Bells + Synth Vox", category: "Percussão & Malletes", fx: { reverb: 0.14, reverbType: 1, delay: 0.08, delayMs: 250, delayFeedback: 0.25 }, parts: [
    { program: 102, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 30, volumeDb: -8.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:mallets-reverse-cym", name: "Mallets · Reverse Cym.", category: "Percussão & Malletes", fx: { reverb: 0.14, reverbType: 1, delay: 0.08, delayMs: 250, delayFeedback: 0.25 }, parts: [
    { program: 111, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:mallets-celesta-viola", name: "Mallets · Celesta + Viola", category: "Percussão & Malletes", fx: { reverb: 0.14, reverbType: 1, delay: 0.08, delayMs: 250, delayFeedback: 0.25 }, parts: [
    { program: 96, volumeDb: -1.0, pan: -0.15, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 17, volumeDb: -8.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:mallets-glockenspiel-warm-pad", name: "Mallets · Glockenspiel + Warm Pad", category: "Percussão & Malletes", fx: { reverb: 0.17, reverbType: 1, delay: 0.08, delayMs: 250, delayFeedback: 0.25 }, parts: [
    { program: 97, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 65, volumeDb: -9.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:mallets-music-box-xylophone", name: "Mallets · Music Box + Xylophone", category: "Percussão & Malletes", fx: { reverb: 0.14, reverbType: 1, delay: 0.08, delayMs: 250, delayFeedback: 0.25 }, parts: [
    { program: 98, volumeDb: -2.0, pan: -0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 101, volumeDb: -4.0, pan: 0.20, transpose: 12, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:mallets-vibraphone-voice-oohs", name: "Mallets · Vibraphone + Voice Oohs", category: "Percussão & Malletes", fx: { reverb: 0.14, reverbType: 1, delay: 0.08, delayMs: 250, delayFeedback: 0.25 }, parts: [
    { program: 99, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 29, volumeDb: -8.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:mallets-marimba", name: "Mallets · Marimba", category: "Percussão & Malletes", fx: { reverb: 0.14, reverbType: 1, delay: 0.08, delayMs: 250, delayFeedback: 0.25 }, parts: [
    { program: 100, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:mallets-xylophone-synth-strings-1", name: "Mallets · Xylophone + Synth Strings 1", category: "Percussão & Malletes", fx: { reverb: 0.14, reverbType: 1, delay: 0.08, delayMs: 250, delayFeedback: 0.25 }, parts: [
    { program: 101, volumeDb: -1.0, pan: -0.15, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 26, volumeDb: -8.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:mallets-tubular-bells-halo-pad", name: "Mallets · Tubular Bells + Halo Pad", category: "Percussão & Malletes", fx: { reverb: 0.17, reverbType: 1, delay: 0.08, delayMs: 250, delayFeedback: 0.25 }, parts: [
    { program: 102, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 70, volumeDb: -9.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:mallets-dulcimer-music-box", name: "Mallets · Dulcimer + Music Box", category: "Percussão & Malletes", fx: { reverb: 0.14, reverbType: 1, delay: 0.08, delayMs: 250, delayFeedback: 0.25 }, parts: [
    { program: 103, volumeDb: -2.0, pan: -0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 98, volumeDb: -4.0, pan: 0.20, transpose: 12, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:mallets-celesta-choir-aahs", name: "Mallets · Celesta + Choir Aahs", category: "Percussão & Malletes", fx: { reverb: 0.14, reverbType: 1, delay: 0.08, delayMs: 250, delayFeedback: 0.25 }, parts: [
    { program: 96, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 28, volumeDb: -8.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:mallets-agogo", name: "Mallets · Agogo", category: "Percussão & Malletes", fx: { reverb: 0.14, reverbType: 1, delay: 0.08, delayMs: 250, delayFeedback: 0.25 }, parts: [
    { program: 105, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:mallets-music-box-tremolo-strings", name: "Mallets · Music Box + Tremolo Strings", category: "Percussão & Malletes", fx: { reverb: 0.14, reverbType: 1, delay: 0.08, delayMs: 250, delayFeedback: 0.25 }, parts: [
    { program: 98, volumeDb: -1.0, pan: -0.15, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 20, volumeDb: -8.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:mallets-vibraphone-space-voice", name: "Mallets · Vibraphone + Space Voice", category: "Percussão & Malletes", fx: { reverb: 0.17, reverbType: 1, delay: 0.08, delayMs: 250, delayFeedback: 0.25 }, parts: [
    { program: 99, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 67, volumeDb: -9.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:mallets-marimba-dulcimer", name: "Mallets · Marimba + Dulcimer", category: "Percussão & Malletes", fx: { reverb: 0.14, reverbType: 1, delay: 0.08, delayMs: 250, delayFeedback: 0.25 }, parts: [
    { program: 100, volumeDb: -2.0, pan: -0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 103, volumeDb: -4.0, pan: 0.20, transpose: 12, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:mallets-xylophone-synth-vox", name: "Mallets · Xylophone + Synth Vox", category: "Percussão & Malletes", fx: { reverb: 0.14, reverbType: 1, delay: 0.08, delayMs: 250, delayFeedback: 0.25 }, parts: [
    { program: 101, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 30, volumeDb: -8.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:mallets-synth-drum", name: "Mallets · Synth Drum", category: "Percussão & Malletes", fx: { reverb: 0.14, reverbType: 1, delay: 0.08, delayMs: 250, delayFeedback: 0.25 }, parts: [
    { program: 110, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:mallets-dulcimer-violin", name: "Mallets · Dulcimer + Violin", category: "Percussão & Malletes", fx: { reverb: 0.14, reverbType: 1, delay: 0.08, delayMs: 250, delayFeedback: 0.25 }, parts: [
    { program: 103, volumeDb: -1.0, pan: -0.15, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 16, volumeDb: -8.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:mallets-celesta-fantasia", name: "Mallets · Celesta + Fantasia", category: "Percussão & Malletes", fx: { reverb: 0.17, reverbType: 1, delay: 0.08, delayMs: 250, delayFeedback: 0.25 }, parts: [
    { program: 96, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 64, volumeDb: -9.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:mallets-glockenspiel-marimba", name: "Mallets · Glockenspiel + Marimba", category: "Percussão & Malletes", fx: { reverb: 0.14, reverbType: 1, delay: 0.08, delayMs: 250, delayFeedback: 0.25 }, parts: [
    { program: 97, volumeDb: -2.0, pan: -0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 100, volumeDb: -4.0, pan: 0.20, transpose: 12, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:mallets-music-box-voice-oohs", name: "Mallets · Music Box + Voice Oohs", category: "Percussão & Malletes", fx: { reverb: 0.14, reverbType: 1, delay: 0.08, delayMs: 250, delayFeedback: 0.25 }, parts: [
    { program: 98, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 29, volumeDb: -8.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:mallets-vibraphone", name: "Mallets · Vibraphone", category: "Percussão & Malletes", fx: { reverb: 0.14, reverbType: 1, delay: 0.08, delayMs: 250, delayFeedback: 0.25 }, parts: [
    { program: 99, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:mallets-marimba-slow-strings", name: "Mallets · Marimba + Slow Strings", category: "Percussão & Malletes", fx: { reverb: 0.14, reverbType: 1, delay: 0.08, delayMs: 250, delayFeedback: 0.25 }, parts: [
    { program: 100, volumeDb: -1.0, pan: -0.15, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 25, volumeDb: -8.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:mallets-xylophone-metal-pad", name: "Mallets · Xylophone + Metal Pad", category: "Percussão & Malletes", fx: { reverb: 0.17, reverbType: 1, delay: 0.08, delayMs: 250, delayFeedback: 0.25 }, parts: [
    { program: 101, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 69, volumeDb: -9.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:mallets-tubular-bells-glockenspiel", name: "Mallets · Tubular Bells + Glockenspiel", category: "Percussão & Malletes", fx: { reverb: 0.14, reverbType: 1, delay: 0.08, delayMs: 250, delayFeedback: 0.25 }, parts: [
    { program: 102, volumeDb: -2.0, pan: -0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 97, volumeDb: -4.0, pan: 0.20, transpose: 12, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:mallets-dulcimer-choir-aahs", name: "Mallets · Dulcimer + Choir Aahs", category: "Percussão & Malletes", fx: { reverb: 0.14, reverbType: 1, delay: 0.08, delayMs: 250, delayFeedback: 0.25 }, parts: [
    { program: 103, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 28, volumeDb: -8.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:kit-standard-1", name: "Kit · STANDARD 1", category: "Bateria", fx: { reverb: 0.08, reverbType: 0, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 112, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:kit-standard-2", name: "Kit · STANDARD 2", category: "Bateria", fx: { reverb: 0.08, reverbType: 0, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 113, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:kit-standard-3", name: "Kit · STANDARD 3", category: "Bateria", fx: { reverb: 0.08, reverbType: 0, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 114, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:kit-room", name: "Kit · ROOM", category: "Bateria", fx: { reverb: 0.08, reverbType: 0, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 115, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:kit-hip-hop", name: "Kit · HIP HOP", category: "Bateria", fx: { reverb: 0.08, reverbType: 0, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 116, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:kit-jungle", name: "Kit · JUNGLE", category: "Bateria", fx: { reverb: 0.08, reverbType: 0, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 117, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:kit-techno", name: "Kit · TECHNO", category: "Bateria", fx: { reverb: 0.08, reverbType: 0, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 118, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:kit-house", name: "Kit · HOUSE", category: "Bateria", fx: { reverb: 0.08, reverbType: 0, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 119, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:kit-power", name: "Kit · POWER", category: "Bateria", fx: { reverb: 0.08, reverbType: 0, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 120, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:kit-electronic", name: "Kit · ELECTRONIC", category: "Bateria", fx: { reverb: 0.08, reverbType: 0, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 121, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:kit-tr-808", name: "Kit · TR-808", category: "Bateria", fx: { reverb: 0.08, reverbType: 0, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 122, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:kit-dance", name: "Kit · DANCE", category: "Bateria", fx: { reverb: 0.08, reverbType: 0, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 123, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:kit-cr-78", name: "Kit · CR-78", category: "Bateria", fx: { reverb: 0.08, reverbType: 0, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 124, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:kit-tr-707", name: "Kit · TR-707", category: "Bateria", fx: { reverb: 0.08, reverbType: 0, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 125, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:kit-tr-909", name: "Kit · TR-909", category: "Bateria", fx: { reverb: 0.08, reverbType: 0, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 126, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:kit-jazz", name: "Kit · JAZZ", category: "Bateria", fx: { reverb: 0.08, reverbType: 0, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 127, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:kit-brush", name: "Kit · BRUSH", category: "Bateria", fx: { reverb: 0.08, reverbType: 0, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 128, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:kit-orchestra", name: "Kit · ORCHESTRA", category: "Bateria", fx: { reverb: 0.08, reverbType: 0, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 129, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:kit-ethnic", name: "Kit · ETHNIC", category: "Bateria", fx: { reverb: 0.08, reverbType: 0, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 130, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:kit-kick-snare", name: "Kit · KICK & SNARE", category: "Bateria", fx: { reverb: 0.08, reverbType: 0, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 131, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:kit-sfx", name: "Kit · SFX", category: "Bateria", fx: { reverb: 0.08, reverbType: 0, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 132, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:kit-gs-standard-1", name: "Kit · GS STANDARD 1", category: "Bateria", fx: { reverb: 0.08, reverbType: 0, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 207, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:kit-gs-standard-2", name: "Kit · GS STANDARD 2", category: "Bateria", fx: { reverb: 0.08, reverbType: 0, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 208, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:kit-gs-standard-3", name: "Kit · GS STANDARD 3", category: "Bateria", fx: { reverb: 0.08, reverbType: 0, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 209, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:kit-gs-room", name: "Kit · GS ROOM", category: "Bateria", fx: { reverb: 0.08, reverbType: 0, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 210, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:kit-gs-hip-hop", name: "Kit · GS HIP HOP", category: "Bateria", fx: { reverb: 0.08, reverbType: 0, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 211, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:kit-gs-jungle", name: "Kit · GS JUNGLE", category: "Bateria", fx: { reverb: 0.08, reverbType: 0, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 212, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:kit-gs-techno", name: "Kit · GS TECHNO", category: "Bateria", fx: { reverb: 0.08, reverbType: 0, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 213, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:kit-gs-house", name: "Kit · GS HOUSE", category: "Bateria", fx: { reverb: 0.08, reverbType: 0, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 214, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:kit-gs-power", name: "Kit · GS POWER", category: "Bateria", fx: { reverb: 0.08, reverbType: 0, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 215, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:kit-gs-electronic", name: "Kit · GS ELECTRONIC", category: "Bateria", fx: { reverb: 0.08, reverbType: 0, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 216, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:kit-gs-tr-808", name: "Kit · GS TR-808", category: "Bateria", fx: { reverb: 0.08, reverbType: 0, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 217, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:kit-gs-cr-78", name: "Kit · GS CR-78", category: "Bateria", fx: { reverb: 0.08, reverbType: 0, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 218, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:kit-gs-dance", name: "Kit · GS DANCE", category: "Bateria", fx: { reverb: 0.08, reverbType: 0, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 219, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:kit-gs-tr-707", name: "Kit · GS TR-707", category: "Bateria", fx: { reverb: 0.08, reverbType: 0, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 220, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:kit-gs-tr-909", name: "Kit · GS TR-909", category: "Bateria", fx: { reverb: 0.08, reverbType: 0, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 221, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:kit-gs-jazz", name: "Kit · GS JAZZ", category: "Bateria", fx: { reverb: 0.08, reverbType: 0, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 222, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:kit-gs-brush", name: "Kit · GS BRUSH", category: "Bateria", fx: { reverb: 0.08, reverbType: 0, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 223, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:kit-gs-orchestra", name: "Kit · GS ORCHESTRA", category: "Bateria", fx: { reverb: 0.08, reverbType: 0, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 224, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:kit-gs-ethnic", name: "Kit · GS ETHNIC", category: "Bateria", fx: { reverb: 0.08, reverbType: 0, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 225, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:kit-gs-kick-snare", name: "Kit · GS KICK & SNARE", category: "Bateria", fx: { reverb: 0.08, reverbType: 0, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 226, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:kit-gs-sfx", name: "Kit · GS SFX", category: "Bateria", fx: { reverb: 0.08, reverbType: 0, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 227, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:kit-taiko-sc55-map", name: "Kit · Taiko (sc55 map)", category: "Bateria", fx: { reverb: 0.08, reverbType: 0, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 228, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:fx-ice-rain", name: "FX · Ice Rain", category: "FX & Trilha", fx: { reverb: 0.26, reverbType: 2, delay: 0.2, delayMs: 600, delayFeedback: 0.45 }, parts: [
    { program: 133, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:fx-soundtrack-polysynth", name: "FX · Soundtrack + Polysynth", category: "FX & Trilha", fx: { reverb: 0.26, reverbType: 2, delay: 0.2, delayMs: 600, delayFeedback: 0.45 }, parts: [
    { program: 134, volumeDb: -2.0, pan: -0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 66, volumeDb: -8.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:fx-crystal-synth-vox", name: "FX · Crystal + Synth Vox", category: "FX & Trilha", fx: { reverb: 0.26, reverbType: 2, delay: 0.2, delayMs: 600, delayFeedback: 0.45 }, parts: [
    { program: 135, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 30, volumeDb: -8.0, pan: 0.25, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:fx-atmosphere-slow-strings", name: "FX · Atmosphere + Slow Strings", category: "FX & Trilha", fx: { reverb: 0.26, reverbType: 2, delay: 0.2, delayMs: 600, delayFeedback: 0.45 }, parts: [
    { program: 136, volumeDb: -2.0, pan: -0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 25, volumeDb: -8.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:fx-brightness-tubular-bells", name: "FX · Brightness + Tubular Bells", category: "FX & Trilha", fx: { reverb: 0.26, reverbType: 2, delay: 0.2, delayMs: 600, delayFeedback: 0.45 }, parts: [
    { program: 137, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 102, volumeDb: -8.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:fx-goblin-soundtrack-3-camadas", name: "FX · Goblin + Soundtrack (3 camadas)", category: "FX & Trilha", fx: { reverb: 0.26, reverbType: 2, delay: 0.2, delayMs: 600, delayFeedback: 0.45 }, parts: [
    { program: 138, volumeDb: -3.0, pan: -0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 134, volumeDb: -5.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 61, volumeDb: -9.0, pan: 0.00, transpose: 12, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:fx-echo-drops", name: "FX · Echo Drops", category: "FX & Trilha", fx: { reverb: 0.26, reverbType: 2, delay: 0.2, delayMs: 600, delayFeedback: 0.45 }, parts: [
    { program: 139, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:fx-star-theme-fantasia", name: "FX · Star Theme + Fantasia", category: "FX & Trilha", fx: { reverb: 0.26, reverbType: 2, delay: 0.2, delayMs: 600, delayFeedback: 0.45 }, parts: [
    { program: 140, volumeDb: -2.0, pan: -0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 64, volumeDb: -8.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:fx-ice-rain-synth-vox", name: "FX · Ice Rain + Synth Vox", category: "FX & Trilha", fx: { reverb: 0.26, reverbType: 2, delay: 0.2, delayMs: 600, delayFeedback: 0.45 }, parts: [
    { program: 133, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 30, volumeDb: -8.0, pan: 0.25, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:fx-soundtrack-tremolo-strings", name: "FX · Soundtrack + Tremolo Strings", category: "FX & Trilha", fx: { reverb: 0.26, reverbType: 2, delay: 0.2, delayMs: 600, delayFeedback: 0.45 }, parts: [
    { program: 134, volumeDb: -2.0, pan: -0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 20, volumeDb: -8.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:fx-crystal-marimba", name: "FX · Crystal + Marimba", category: "FX & Trilha", fx: { reverb: 0.26, reverbType: 2, delay: 0.2, delayMs: 600, delayFeedback: 0.45 }, parts: [
    { program: 135, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 100, volumeDb: -8.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:fx-atmosphere-star-theme-3-camadas", name: "FX · Atmosphere + Star Theme (3 camadas)", category: "FX & Trilha", fx: { reverb: 0.26, reverbType: 2, delay: 0.2, delayMs: 600, delayFeedback: 0.45 }, parts: [
    { program: 136, volumeDb: -3.0, pan: -0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 140, volumeDb: -5.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 59, volumeDb: -9.0, pan: 0.00, transpose: 12, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:fx-telephone", name: "FX · Telephone", category: "FX & Trilha", fx: { reverb: 0.26, reverbType: 2, delay: 0.2, delayMs: 600, delayFeedback: 0.45 }, parts: [
    { program: 145, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:fx-goblin-halo-pad", name: "FX · Goblin + Halo Pad", category: "FX & Trilha", fx: { reverb: 0.26, reverbType: 2, delay: 0.2, delayMs: 600, delayFeedback: 0.45 }, parts: [
    { program: 138, volumeDb: -2.0, pan: -0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 70, volumeDb: -8.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:fx-echo-drops-synth-vox", name: "FX · Echo Drops + Synth Vox", category: "FX & Trilha", fx: { reverb: 0.26, reverbType: 2, delay: 0.2, delayMs: 600, delayFeedback: 0.45 }, parts: [
    { program: 139, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 30, volumeDb: -8.0, pan: 0.25, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:fx-star-theme-viola", name: "FX · Star Theme + Viola", category: "FX & Trilha", fx: { reverb: 0.26, reverbType: 2, delay: 0.2, delayMs: 600, delayFeedback: 0.45 }, parts: [
    { program: 140, volumeDb: -2.0, pan: -0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 17, volumeDb: -8.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:fx-ice-rain-music-box", name: "FX · Ice Rain + Music Box", category: "FX & Trilha", fx: { reverb: 0.26, reverbType: 2, delay: 0.2, delayMs: 600, delayFeedback: 0.45 }, parts: [
    { program: 133, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 98, volumeDb: -8.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:fx-soundtrack-goblin-3-camadas", name: "FX · Soundtrack + Goblin (3 camadas)", category: "FX & Trilha", fx: { reverb: 0.26, reverbType: 2, delay: 0.2, delayMs: 600, delayFeedback: 0.45 }, parts: [
    { program: 134, volumeDb: -3.0, pan: -0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 138, volumeDb: -5.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 57, volumeDb: -9.0, pan: 0.00, transpose: 12, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:fx-crystal", name: "FX · Crystal", category: "FX & Trilha", fx: { reverb: 0.26, reverbType: 2, delay: 0.2, delayMs: 600, delayFeedback: 0.45 }, parts: [
    { program: 135, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:fx-atmosphere-bowed-glass", name: "FX · Atmosphere + Bowed Glass", category: "FX & Trilha", fx: { reverb: 0.26, reverbType: 2, delay: 0.2, delayMs: 600, delayFeedback: 0.45 }, parts: [
    { program: 136, volumeDb: -2.0, pan: -0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 68, volumeDb: -8.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:fx-brightness-synth-vox", name: "FX · Brightness + Synth Vox", category: "FX & Trilha", fx: { reverb: 0.26, reverbType: 2, delay: 0.2, delayMs: 600, delayFeedback: 0.45 }, parts: [
    { program: 137, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 30, volumeDb: -8.0, pan: 0.25, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:fx-goblin-synth-strings-2", name: "FX · Goblin + Synth Strings 2", category: "FX & Trilha", fx: { reverb: 0.26, reverbType: 2, delay: 0.2, delayMs: 600, delayFeedback: 0.45 }, parts: [
    { program: 138, volumeDb: -2.0, pan: -0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 27, volumeDb: -8.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:fx-echo-drops-celesta", name: "FX · Echo Drops + Celesta", category: "FX & Trilha", fx: { reverb: 0.26, reverbType: 2, delay: 0.2, delayMs: 600, delayFeedback: 0.45 }, parts: [
    { program: 139, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 96, volumeDb: -8.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:fx-star-theme-atmosphere-3-camadas", name: "FX · Star Theme + Atmosphere (3 camadas)", category: "FX & Trilha", fx: { reverb: 0.26, reverbType: 2, delay: 0.2, delayMs: 600, delayFeedback: 0.45 }, parts: [
    { program: 140, volumeDb: -3.0, pan: -0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 136, volumeDb: -5.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 63, volumeDb: -9.0, pan: 0.00, transpose: 12, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:fx-gt-fretnoise", name: "FX · Gt.FretNoise", category: "FX & Trilha", fx: { reverb: 0.26, reverbType: 2, delay: 0.2, delayMs: 600, delayFeedback: 0.45 }, parts: [
    { program: 141, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:fx-applause", name: "FX · Applause", category: "FX & Trilha", fx: { reverb: 0.26, reverbType: 2, delay: 0.2, delayMs: 600, delayFeedback: 0.45 }, parts: [
    { program: 147, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:fx-brightness", name: "FX · Brightness", category: "FX & Trilha", fx: { reverb: 0.26, reverbType: 2, delay: 0.2, delayMs: 600, delayFeedback: 0.45 }, parts: [
    { program: 137, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:fx-seashore", name: "FX · Seashore", category: "FX & Trilha", fx: { reverb: 0.26, reverbType: 2, delay: 0.2, delayMs: 600, delayFeedback: 0.45 }, parts: [
    { program: 143, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:split-acoustic-bass-piano-1", name: "Split · Acoustic Bass + Piano 1", category: "Splits & Combos", fx: { reverb: 0.12, reverbType: 1, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 80, volumeDb: -3.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 47, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0, delayScale: 0, eqLowDb: 0, eqHighDb: -2, compressorAdd: 0.1 },
    { program: 0, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 48, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: -4, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:split-fingered-bass-e-piano2", name: "Split · Fingered Bass + E.Piano2", category: "Splits & Combos", fx: { reverb: 0.12, reverbType: 1, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 81, volumeDb: -3.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 47, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0, delayScale: 0, eqLowDb: 0, eqHighDb: -2, compressorAdd: 0.1 },
    { program: 7, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 48, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: -4, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:split-picked-bass-organ-3", name: "Split · Picked Bass + Organ 3", category: "Splits & Combos", fx: { reverb: 0.12, reverbType: 1, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 82, volumeDb: -3.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 43, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0, delayScale: 0, eqLowDb: 0, eqHighDb: -2, compressorAdd: 0.1 },
    { program: 10, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 44, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: -4, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:split-tremolo-strings-mutedtrumpet-3-camadas", name: "Split · Tremolo Strings + MutedTrumpet (3 camadas)", category: "Splits & Combos", fx: { reverb: 0.15, reverbType: 1, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 20, volumeDb: -3.0, pan: -0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 35, volumeDb: -5.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 67, volumeDb: -10.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:split-harpsichord-strings", name: "Split · Harpsichord + Strings", category: "Splits & Combos", fx: { reverb: 0.12, reverbType: 1, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 4, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 88, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 24, volumeDb: -6.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:split-slap-bass-2-solo-vox", name: "Split · Slap Bass 2 + Solo Vox", category: "Splits & Combos", fx: { reverb: 0.12, reverbType: 1, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 85, volumeDb: -3.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 47, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0, delayScale: 0, eqLowDb: 0, eqHighDb: -2, compressorAdd: 0.1 },
    { program: 61, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 48, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: -4, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:split-synth-strings-1-synth-brass-1-3-camadas", name: "Split · Synth Strings 1 + Synth Brass 1 (3 camadas)", category: "Splits & Combos", fx: { reverb: 0.12, reverbType: 1, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 26, volumeDb: -3.0, pan: -0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 38, volumeDb: -5.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 28, volumeDb: -7.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:split-bandoneon-synth-strings-2", name: "Split · Bandoneon + Synth Strings 2", category: "Splits & Combos", fx: { reverb: 0.12, reverbType: 1, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 15, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 59, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 27, volumeDb: -3.0, pan: 0.00, transpose: 0, keyLow: 60, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:split-acoustic-bass-piano-3", name: "Split · Acoustic Bass + Piano 3", category: "Splits & Combos", fx: { reverb: 0.12, reverbType: 1, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 80, volumeDb: -3.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 47, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0, delayScale: 0, eqLowDb: 0, eqHighDb: -2, compressorAdd: 0.1 },
    { program: 2, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 48, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: -4, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:split-piano-1-strings", name: "Split · Piano 1 + Strings", category: "Splits & Combos", fx: { reverb: 0.12, reverbType: 1, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 0, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 88, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 24, volumeDb: -6.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:split-synth-strings-1", name: "Split · Synth Strings 1", category: "Splits & Combos", fx: { reverb: 0.12, reverbType: 1, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 26, volumeDb: -3.0, pan: -0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 38, volumeDb: -5.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 30, volumeDb: -7.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:split-acoustic-bass-harpsichord", name: "Split · Acoustic Bass + Harpsichord", category: "Splits & Combos", fx: { reverb: 0.12, reverbType: 1, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 80, volumeDb: -3.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 47, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0, delayScale: 0, eqLowDb: 0, eqHighDb: -2, compressorAdd: 0.1 },
    { program: 4, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 48, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: -4, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:split-fingered-bass-hard-fm-ep", name: "Split · Fingered Bass + Hard FM EP", category: "Splits & Combos", fx: { reverb: 0.12, reverbType: 1, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 81, volumeDb: -3.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 47, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0, delayScale: 0, eqLowDb: 0, eqHighDb: -2, compressorAdd: 0.1 },
    { program: 150, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 48, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: -4, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:split-piano-3-strings", name: "Split · Piano 3 + Strings", category: "Splits & Combos", fx: { reverb: 0.12, reverbType: 1, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 2, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 88, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 24, volumeDb: -6.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:split-synth-strings-1-2", name: "Split · Synth Strings 1 2", category: "Splits & Combos", fx: { reverb: 0.12, reverbType: 1, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 26, volumeDb: -3.0, pan: -0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 38, volumeDb: -5.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 29, volumeDb: -7.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:ens-piano-strings", name: "Ens · Piano & Strings", category: "Ensembles Clássicos", fx: { reverb: 0.18, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 0, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 24, volumeDb: -8.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:ens-piano-warm-pad", name: "Ens · Piano & Warm Pad", category: "Ensembles Clássicos", fx: { reverb: 0.21, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 0, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 65, volumeDb: -10.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:ens-piano-choir", name: "Ens · Piano & Choir", category: "Ensembles Clássicos", fx: { reverb: 0.18, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 0, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 28, volumeDb: -9.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:ens-piano-vibes", name: "Ens · Piano & Vibes", category: "Ensembles Clássicos", fx: { reverb: 0.18, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 0, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 99, volumeDb: -9.0, pan: 0.20, transpose: 12, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:ens-ballad-piano-stack", name: "Ens · Ballad Piano Stack", category: "Ensembles Clássicos", fx: { reverb: 0.21, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 1, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 25, volumeDb: -9.0, pan: -0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
    { program: 65, volumeDb: -12.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:ens-rhodes-strings", name: "Ens · Rhodes & Strings", category: "Ensembles Clássicos", fx: { reverb: 0.18, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 6, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 25, volumeDb: -9.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:ens-rhodes-vibes", name: "Ens · Rhodes & Vibes", category: "Ensembles Clássicos", fx: { reverb: 0.18, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 6, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 99, volumeDb: -9.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:ens-dx-piano-pad", name: "Ens · DX Piano & Pad", category: "Ensembles Clássicos", fx: { reverb: 0.21, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 7, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 64, volumeDb: -10.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:ens-gospel-organ-piano", name: "Ens · Gospel Organ & Piano", category: "Ensembles Clássicos", fx: { reverb: 0.18, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 8, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 0, volumeDb: -4.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:ens-cathedral", name: "Ens · Cathedral", category: "Ensembles Clássicos", fx: { reverb: 0.18, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 11, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 28, volumeDb: -7.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:ens-jazz-trio-split", name: "Ens · Jazz Trio Split", category: "Ensembles Clássicos", fx: { reverb: 0.18, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 80, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 52, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0, delayScale: 0, eqLowDb: 0, eqHighDb: -2, compressorAdd: 0.1 },
    { program: 0, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 53, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: -4, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:ens-funk-split", name: "Ens · Funk Split", category: "Ensembles Clássicos", fx: { reverb: 0.18, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 84, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 52, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0, delayScale: 0, eqLowDb: 0, eqHighDb: -2, compressorAdd: 0.1 },
    { program: 5, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 53, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: -4, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:ens-soul-split", name: "Ens · Soul Split", category: "Ensembles Clássicos", fx: { reverb: 0.18, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 81, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 52, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0, delayScale: 0, eqLowDb: 0, eqHighDb: -2, compressorAdd: 0.1 },
    { program: 6, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 53, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: -4, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:ens-rock-organ-split", name: "Ens · Rock Organ Split", category: "Ensembles Clássicos", fx: { reverb: 0.18, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 82, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 47, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0, delayScale: 0, eqLowDb: 0, eqHighDb: -2, compressorAdd: 0.1 },
    { program: 10, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 48, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: -4, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:ens-synth-bass-lead", name: "Ens · Synth Bass & Lead", category: "Ensembles Clássicos", fx: { reverb: 0.18, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 86, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 52, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0, delayScale: 0, eqLowDb: 0, eqHighDb: -2, compressorAdd: 0.1 },
    { program: 57, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 53, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: -4, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:ens-brass-section", name: "Ens · Brass Section", category: "Ensembles Clássicos", fx: { reverb: 0.18, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 32, volumeDb: -3.0, pan: -0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 33, volumeDb: -4.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 41, volumeDb: -6.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:ens-horn-section", name: "Ens · Horn Section", category: "Ensembles Clássicos", fx: { reverb: 0.18, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 32, volumeDb: -3.0, pan: -0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 42, volumeDb: -4.0, pan: 0.15, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 43, volumeDb: -6.0, pan: 0.30, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:ens-strings-horns", name: "Ens · Strings & Horns", category: "Ensembles Clássicos", fx: { reverb: 0.18, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 24, volumeDb: -2.0, pan: -0.15, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 36, volumeDb: -6.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:ens-strings-flute", name: "Ens · Strings & Flute", category: "Ensembles Clássicos", fx: { reverb: 0.18, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 24, volumeDb: -2.0, pan: -0.15, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 49, volumeDb: -6.0, pan: 0.20, transpose: 12, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:ens-full-orchestra", name: "Ens · Full Orchestra", category: "Ensembles Clássicos", fx: { reverb: 0.18, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 24, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 37, volumeDb: -7.0, pan: -0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
    { program: 44, volumeDb: -8.0, pan: 0.25, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
    { program: 28, volumeDb: -10.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:ens-cello-violin-split", name: "Ens · Cello & Violin Split", category: "Ensembles Clássicos", fx: { reverb: 0.18, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 18, volumeDb: -2.0, pan: -0.10, transpose: 0, keyLow: 0, keyHigh: 59, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 16, volumeDb: -2.0, pan: 0.10, transpose: 0, keyLow: 60, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:ens-choir-strings-pad", name: "Ens · Choir & Strings Pad", category: "Ensembles Clássicos", fx: { reverb: 0.21, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 28, volumeDb: -3.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 24, volumeDb: -7.0, pan: -0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
    { program: 65, volumeDb: -11.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:ens-saw-stack", name: "Ens · Saw Stack", category: "Ensembles Clássicos", fx: { reverb: 0.18, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 57, volumeDb: -3.0, pan: -0.15, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 56, volumeDb: -6.0, pan: 0.15, transpose: 12, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:ens-synth-stack", name: "Ens · Synth Stack", category: "Ensembles Clássicos", fx: { reverb: 0.18, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 57, volumeDb: -4.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 26, volumeDb: -7.0, pan: -0.25, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 38, volumeDb: -7.0, pan: 0.25, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:ens-pad-bells", name: "Ens · Pad & Bells", category: "Ensembles Clássicos", fx: { reverb: 0.21, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 65, volumeDb: -3.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 96, volumeDb: -9.0, pan: 0.20, transpose: 12, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:ens-halo-crystal", name: "Ens · Halo & Crystal", category: "Ensembles Clássicos", fx: { reverb: 0.21, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 70, volumeDb: -3.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 135, volumeDb: -9.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:ens-atmosphere-choir", name: "Ens · Atmosphere & Choir", category: "Ensembles Clássicos", fx: { reverb: 0.21, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 136, volumeDb: -3.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 28, volumeDb: -8.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:ens-nylon-strings", name: "Ens · Nylon & Strings", category: "Ensembles Clássicos", fx: { reverb: 0.18, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 72, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 24, volumeDb: -9.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:ens-steel-guitar-pad", name: "Ens · Steel Guitar & Pad", category: "Ensembles Clássicos", fx: { reverb: 0.21, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 73, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 65, volumeDb: -10.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:ens-clean-guitar-ep", name: "Ens · Clean Guitar & EP", category: "Ensembles Clássicos", fx: { reverb: 0.18, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 75, volumeDb: -2.0, pan: -0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 6, volumeDb: -4.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:ens-flute-harp", name: "Ens · Flute & Harp", category: "Ensembles Clássicos", fx: { reverb: 0.18, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 49, volumeDb: -2.0, pan: 0.10, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 22, volumeDb: -6.0, pan: -0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:ens-sitar-pad", name: "Ens · Sitar & Pad", category: "Ensembles Clássicos", fx: { reverb: 0.21, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 88, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 65, volumeDb: -10.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:ens-celtic", name: "Ens · Celtic", category: "Ensembles Clássicos", fx: { reverb: 0.18, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 94, volumeDb: -2.0, pan: -0.15, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 49, volumeDb: -5.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:ens-kalimba-pad", name: "Ens · Kalimba & Pad", category: "Ensembles Clássicos", fx: { reverb: 0.21, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 92, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 64, volumeDb: -10.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:ens-vibes-marimba", name: "Ens · Vibes & Marimba", category: "Ensembles Clássicos", fx: { reverb: 0.18, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 99, volumeDb: -3.0, pan: -0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 100, volumeDb: -4.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:ens-harpsichord-strings", name: "Ens · Harpsichord & Strings", category: "Ensembles Clássicos", fx: { reverb: 0.18, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 4, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 24, volumeDb: -9.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:ens-baroque-trio", name: "Ens · Baroque Trio", category: "Ensembles Clássicos", fx: { reverb: 0.18, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 4, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 18, volumeDb: -7.0, pan: -0.25, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
    { program: 44, volumeDb: -8.0, pan: 0.25, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:ens-organ-strings", name: "Ens · Organ & Strings", category: "Ensembles Clássicos", fx: { reverb: 0.18, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 8, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 24, volumeDb: -8.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:ens-smooth-ep-stack", name: "Ens · Smooth EP Stack", category: "Ensembles Clássicos", fx: { reverb: 0.21, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 6, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 65, volumeDb: -11.0, pan: -0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
    { program: 99, volumeDb: -10.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:ens-trumpet-strings", name: "Ens · Trumpet & Strings", category: "Ensembles Clássicos", fx: { reverb: 0.18, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 32, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 24, volumeDb: -8.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:ens-sax-pad", name: "Ens · Sax & Pad", category: "Ensembles Clássicos", fx: { reverb: 0.21, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 42, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 65, volumeDb: -11.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:ens-lead-pad", name: "Ens · Lead & Pad", category: "Ensembles Clássicos", fx: { reverb: 0.21, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 57, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 65, volumeDb: -10.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:ens-square-synth-strings", name: "Ens · Square & Synth Strings", category: "Ensembles Clássicos", fx: { reverb: 0.18, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 56, volumeDb: -3.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 26, volumeDb: -8.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:ens-bass-strings-split", name: "Ens · Bass & Strings Split", category: "Ensembles Clássicos", fx: { reverb: 0.18, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 80, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 47, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0, delayScale: 0, eqLowDb: 0, eqHighDb: -2, compressorAdd: 0.1 },
    { program: 24, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 48, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: -4, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:ens-bass-brass-split", name: "Ens · Bass & Brass Split", category: "Ensembles Clássicos", fx: { reverb: 0.18, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 81, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 52, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0, delayScale: 0, eqLowDb: 0, eqHighDb: -2, compressorAdd: 0.1 },
    { program: 37, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 53, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: -4, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:ens-synth-bass-pad-split", name: "Ens · Synth Bass & Pad Split", category: "Ensembles Clássicos", fx: { reverb: 0.21, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 86, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 52, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0, delayScale: 0, eqLowDb: 0, eqHighDb: -2, compressorAdd: 0.1 },
    { program: 65, volumeDb: -3.0, pan: 0.00, transpose: 0, keyLow: 53, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: -4, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:ens-tubular-bells-choir", name: "Ens · Tubular Bells & Choir", category: "Ensembles Clássicos", fx: { reverb: 0.18, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 102, volumeDb: -3.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 28, volumeDb: -8.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:ens-music-box-atmosphere", name: "Ens · Music Box & Atmosphere", category: "Ensembles Clássicos", fx: { reverb: 0.21, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 98, volumeDb: -3.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 136, volumeDb: -9.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:ens-pan-flute-pad", name: "Ens · Pan Flute & Pad", category: "Ensembles Clássicos", fx: { reverb: 0.21, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 51, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 64, volumeDb: -10.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:ens-koto-shakuhachi", name: "Ens · Koto & Shakuhachi", category: "Ensembles Clássicos", fx: { reverb: 0.18, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 91, volumeDb: -2.0, pan: -0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 53, volumeDb: -5.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:ens-accordion-guitar", name: "Ens · Accordion & Guitar", category: "Ensembles Clássicos", fx: { reverb: 0.18, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 13, volumeDb: -2.0, pan: -0.15, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 73, volumeDb: -6.0, pan: 0.20, transpose: 12, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:arp-fantasia-gate-1-16", name: "Arp · Fantasia · Gate 1/16", category: "Synth · Arp & Gate", fx: { reverb: 0.14, reverbType: 1, delay: 0.16, delayMs: 375, delayFeedback: 0.35 }, parts: [
    { program: 64, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 6, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:arp-polysynth-viola-gate-1-8", name: "Arp · Polysynth + Viola · Gate 1/8", category: "Synth · Arp & Gate", fx: { reverb: 0.17, reverbType: 1, delay: 0.16, delayMs: 375, delayFeedback: 0.35 }, parts: [
    { program: 66, volumeDb: -3.0, pan: -0.15, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 6, arpRate: 1, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 17, volumeDb: -8.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:arp-synth-calliope-halo-pad-up-1-16", name: "Arp · Synth Calliope + Halo Pad · Up 1/16", category: "Synth · Arp & Gate", fx: { reverb: 0.17, reverbType: 1, delay: 0.16, delayMs: 375, delayFeedback: 0.35 }, parts: [
    { program: 58, volumeDb: -3.0, pan: 0.10, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 1, arpRate: 3, arpOctaves: 2, reverbScale: 0.5, delayScale: 0.5, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 70, volumeDb: -9.0, pan: -0.15, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:arp-synth-bass-1-space-voice-up-down-1-16", name: "Arp · Synth Bass 1 + Space Voice · Up/Down 1/16", category: "Synth · Arp & Gate", fx: { reverb: 0.17, reverbType: 1, delay: 0.16, delayMs: 375, delayFeedback: 0.35 }, parts: [
    { program: 86, volumeDb: -3.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 59, velLow: 1, velHigh: 127, arpMode: 3, arpRate: 3, arpOctaves: 1, reverbScale: 0, delayScale: 0, eqLowDb: 0, eqHighDb: -2, compressorAdd: 0.1 },
    { program: 67, volumeDb: -4.0, pan: 0.00, transpose: 0, keyLow: 60, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: -4, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:arp-celesta-bowed-glass-up-down-1-8t", name: "Arp · Celesta + Bowed Glass · Up/Down 1/8T", category: "Synth · Arp & Gate", fx: { reverb: 0.17, reverbType: 1, delay: 0.16, delayMs: 375, delayFeedback: 0.35 }, parts: [
    { program: 96, volumeDb: -4.0, pan: 0.15, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 3, arpRate: 2, arpOctaves: 2, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 68, volumeDb: -8.0, pan: -0.10, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:arp-polysynth-synth-bass-1-random-1-16", name: "Arp · Polysynth + Synth Bass 1 · Random 1/16", category: "Synth · Arp & Gate", fx: { reverb: 0.17, reverbType: 1, delay: 0.16, delayMs: 375, delayFeedback: 0.35 }, parts: [
    { program: 66, volumeDb: -4.0, pan: 0.10, transpose: 0, keyLow: 48, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 4, arpRate: 3, arpOctaves: 2, reverbScale: 0.5, delayScale: 0.4, eqLowDb: -4, eqHighDb: 0, compressorAdd: 0 },
    { program: 86, volumeDb: -3.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 47, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0, delayScale: 0, eqLowDb: 0, eqHighDb: -2, compressorAdd: 0.1 },
  ] },
  { id: "perf:arp-5th-saw-wave-choir-aahs-gate-1-16", name: "Arp · 5th Saw Wave + Choir Aahs · Gate 1/16", category: "Synth · Arp & Gate", fx: { reverb: 0.14, reverbType: 1, delay: 0.16, delayMs: 375, delayFeedback: 0.35 }, parts: [
    { program: 62, volumeDb: -4.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 6, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.5, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 28, volumeDb: -8.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:arp-synth-calliope-synth-strings-2-tocado-1-8", name: "Arp · Synth Calliope + Synth Strings 2 · Tocado 1/8", category: "Synth · Arp & Gate", fx: { reverb: 0.14, reverbType: 1, delay: 0.16, delayMs: 375, delayFeedback: 0.35 }, parts: [
    { program: 58, volumeDb: -3.0, pan: -0.10, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 5, arpRate: 1, arpOctaves: 2, reverbScale: 0.5, delayScale: 0.5, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 27, volumeDb: -8.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:arp-polysynth-gate-1-8", name: "Arp · Polysynth · Gate 1/8", category: "Synth · Arp & Gate", fx: { reverb: 0.14, reverbType: 1, delay: 0.16, delayMs: 375, delayFeedback: 0.35 }, parts: [
    { program: 66, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 6, arpRate: 1, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:arp-saw-wave-cello-gate-1-16", name: "Arp · Saw Wave + Cello · Gate 1/16", category: "Synth · Arp & Gate", fx: { reverb: 0.14, reverbType: 1, delay: 0.16, delayMs: 375, delayFeedback: 0.35 }, parts: [
    { program: 57, volumeDb: -3.0, pan: -0.15, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 6, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.5, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 18, volumeDb: -8.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:arp-solo-vox-warm-pad-up-1-8", name: "Arp · Solo Vox + Warm Pad · Up 1/8", category: "Synth · Arp & Gate", fx: { reverb: 0.17, reverbType: 1, delay: 0.16, delayMs: 375, delayFeedback: 0.35 }, parts: [
    { program: 61, volumeDb: -3.0, pan: 0.10, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 1, arpRate: 1, arpOctaves: 2, reverbScale: 0.5, delayScale: 0.5, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 65, volumeDb: -9.0, pan: -0.15, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:arp-synth-bass-2-halo-pad-up-down-1-16", name: "Arp · Synth Bass 2 + Halo Pad · Up/Down 1/16", category: "Synth · Arp & Gate", fx: { reverb: 0.17, reverbType: 1, delay: 0.16, delayMs: 375, delayFeedback: 0.35 }, parts: [
    { program: 87, volumeDb: -3.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 59, velLow: 1, velHigh: 127, arpMode: 3, arpRate: 3, arpOctaves: 1, reverbScale: 0, delayScale: 0, eqLowDb: 0, eqHighDb: -2, compressorAdd: 0.1 },
    { program: 70, volumeDb: -4.0, pan: 0.00, transpose: 0, keyLow: 60, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: -4, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:arp-glockenspiel-sweep-pad-up-down-1-8t", name: "Arp · Glockenspiel + Sweep Pad · Up/Down 1/8T", category: "Synth · Arp & Gate", fx: { reverb: 0.17, reverbType: 1, delay: 0.16, delayMs: 375, delayFeedback: 0.35 }, parts: [
    { program: 97, volumeDb: -4.0, pan: 0.15, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 3, arpRate: 2, arpOctaves: 2, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 71, volumeDb: -8.0, pan: -0.10, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:arp-saw-wave-synth-bass-2-random-1-16", name: "Arp · Saw Wave + Synth Bass 2 · Random 1/16", category: "Synth · Arp & Gate", fx: { reverb: 0.14, reverbType: 1, delay: 0.16, delayMs: 375, delayFeedback: 0.35 }, parts: [
    { program: 57, volumeDb: -4.0, pan: 0.10, transpose: 0, keyLow: 48, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 4, arpRate: 3, arpOctaves: 2, reverbScale: 0.5, delayScale: 0.5, eqLowDb: -4, eqHighDb: 0, compressorAdd: 0 },
    { program: 87, volumeDb: -3.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 47, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0, delayScale: 0, eqLowDb: 0, eqHighDb: -2, compressorAdd: 0.1 },
  ] },
  { id: "perf:arp-saw-wave-voice-oohs-gate-1-8", name: "Arp · Saw Wave + Voice Oohs · Gate 1/8", category: "Synth · Arp & Gate", fx: { reverb: 0.14, reverbType: 1, delay: 0.16, delayMs: 375, delayFeedback: 0.35 }, parts: [
    { program: 57, volumeDb: -4.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 6, arpRate: 1, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.5, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 29, volumeDb: -8.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:arp-solo-vox-violin-tocado-1-8", name: "Arp · Solo Vox + Violin · Tocado 1/8", category: "Synth · Arp & Gate", fx: { reverb: 0.14, reverbType: 1, delay: 0.16, delayMs: 375, delayFeedback: 0.35 }, parts: [
    { program: 61, volumeDb: -3.0, pan: -0.10, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 5, arpRate: 1, arpOctaves: 2, reverbScale: 0.5, delayScale: 0.5, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 16, volumeDb: -8.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:arp-space-voice-gate-1-16t", name: "Arp · Space Voice · Gate 1/16T", category: "Synth · Arp & Gate", fx: { reverb: 0.14, reverbType: 1, delay: 0.16, delayMs: 375, delayFeedback: 0.35 }, parts: [
    { program: 67, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 6, arpRate: 4, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:arp-square-wave-tremolo-strings-gate-1-16", name: "Arp · Square Wave + Tremolo Strings · Gate 1/16", category: "Synth · Arp & Gate", fx: { reverb: 0.14, reverbType: 1, delay: 0.16, delayMs: 375, delayFeedback: 0.35 }, parts: [
    { program: 56, volumeDb: -3.0, pan: -0.15, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 6, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.5, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 20, volumeDb: -8.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:arp-square-wave-bowed-glass-up-1-16t", name: "Arp · Square Wave + Bowed Glass · Up 1/16T", category: "Synth · Arp & Gate", fx: { reverb: 0.17, reverbType: 1, delay: 0.16, delayMs: 375, delayFeedback: 0.35 }, parts: [
    { program: 56, volumeDb: -3.0, pan: 0.10, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 1, arpRate: 4, arpOctaves: 2, reverbScale: 0.5, delayScale: 0.5, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 68, volumeDb: -9.0, pan: -0.15, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:arp-synth-bass-1-warm-pad-up-down-1-16", name: "Arp · Synth Bass 1 + Warm Pad · Up/Down 1/16", category: "Synth · Arp & Gate", fx: { reverb: 0.17, reverbType: 1, delay: 0.16, delayMs: 375, delayFeedback: 0.35 }, parts: [
    { program: 86, volumeDb: -3.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 59, velLow: 1, velHigh: 127, arpMode: 3, arpRate: 3, arpOctaves: 1, reverbScale: 0, delayScale: 0, eqLowDb: 0, eqHighDb: -2, compressorAdd: 0.1 },
    { program: 65, volumeDb: -4.0, pan: 0.00, transpose: 0, keyLow: 60, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.4, eqLowDb: -4, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:arp-vibraphone-polysynth-up-down-1-8t", name: "Arp · Vibraphone + Polysynth · Up/Down 1/8T", category: "Synth · Arp & Gate", fx: { reverb: 0.17, reverbType: 1, delay: 0.16, delayMs: 375, delayFeedback: 0.35 }, parts: [
    { program: 99, volumeDb: -4.0, pan: 0.15, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 3, arpRate: 2, arpOctaves: 2, reverbScale: 0.5, delayScale: 0.4, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 66, volumeDb: -8.0, pan: -0.10, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:arp-square-wave-synth-bass-1-random-1-16", name: "Arp · Square Wave + Synth Bass 1 · Random 1/16", category: "Synth · Arp & Gate", fx: { reverb: 0.14, reverbType: 1, delay: 0.16, delayMs: 375, delayFeedback: 0.35 }, parts: [
    { program: 56, volumeDb: -4.0, pan: 0.10, transpose: 0, keyLow: 48, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 4, arpRate: 3, arpOctaves: 2, reverbScale: 0.5, delayScale: 0.5, eqLowDb: -4, eqHighDb: 0, compressorAdd: 0 },
    { program: 86, volumeDb: -3.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 47, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0, delayScale: 0, eqLowDb: 0, eqHighDb: -2, compressorAdd: 0.1 },
  ] },
  { id: "perf:arp-charang-synth-vox-gate-1-16t", name: "Arp · Charang + Synth Vox · Gate 1/16T", category: "Synth · Arp & Gate", fx: { reverb: 0.14, reverbType: 1, delay: 0.16, delayMs: 375, delayFeedback: 0.35 }, parts: [
    { program: 60, volumeDb: -4.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 6, arpRate: 4, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.5, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 30, volumeDb: -8.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:arp-square-wave-viola-tocado-1-8", name: "Arp · Square Wave + Viola · Tocado 1/8", category: "Synth · Arp & Gate", fx: { reverb: 0.14, reverbType: 1, delay: 0.16, delayMs: 375, delayFeedback: 0.35 }, parts: [
    { program: 56, volumeDb: -3.0, pan: -0.10, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 5, arpRate: 1, arpOctaves: 2, reverbScale: 0.5, delayScale: 0.5, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 17, volumeDb: -8.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 0.4, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
];

export const SGM_PERFORMANCE_COUNT = SGM_PERFORMANCES.length;
