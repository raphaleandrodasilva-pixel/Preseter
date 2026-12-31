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
  "Metais & Sopros",
  "Leads",
  "Pads & Atmosferas",
  "Splits de Palco",
  "Synth · Arp & Gate",
  "Étnicos & Trilha",
];

export const SGM_PERFORMANCES: SgmPerformance[] = [
  { id: "perf:grand-cordas-suaves", name: "Grand + Cordas suaves", category: "Piano & Teclados", fx: { reverb: 0.16, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 0, volumeDb: 1.5, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 25, volumeDb: -8.5, pan: 0.15, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:grand-pad-quente", name: "Grand + Pad quente", category: "Piano & Teclados", fx: { reverb: 0.16, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 0, volumeDb: 1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 65, volumeDb: -10.0, pan: -0.10, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:balada-piano-cordas-e-coro", name: "Balada: piano, cordas e coro", category: "Piano & Teclados", fx: { reverb: 0.2, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 0, volumeDb: 1.5, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 25, volumeDb: -8.5, pan: -0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
    { program: 28, volumeDb: -13.5, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:piano-pop-brilhante", name: "Piano pop brilhante", category: "Piano & Teclados", fx: { reverb: 0.12, reverbType: 1, delay: 0.06, delayMs: 375, delayFeedback: 0.25 }, parts: [
    { program: 1, volumeDb: 2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 7, volumeDb: -11.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:piano-strings-no-forte", name: "Piano + Strings no forte", category: "Piano & Teclados", fx: { reverb: 0.16, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 0, volumeDb: 1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 24, volumeDb: -6.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 96, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:cravo-barroco-cordas", name: "Cravo barroco + cordas", category: "Piano & Teclados", fx: { reverb: 0.18, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 4, volumeDb: 3.5, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 24, volumeDb: -7.5, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:rhodes-pad", name: "Rhodes + Pad", category: "Piano Elétrico", fx: { reverb: 0.12, reverbType: 1, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 6, volumeDb: 2.5, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 65, volumeDb: -10.5, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:rhodes-com-eco-pontuado", name: "Rhodes com eco pontuado", category: "Piano Elétrico", fx: { reverb: 0.12, reverbType: 1, delay: 0.16, delayMs: 375, delayFeedback: 0.32 }, parts: [
    { program: 6, volumeDb: 3.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:dx-balada-cordas", name: "DX balada + cordas", category: "Piano Elétrico", fx: { reverb: 0.16, reverbType: 2, delay: 0.06, delayMs: 375, delayFeedback: 0.25 }, parts: [
    { program: 7, volumeDb: 6.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 24, volumeDb: -6.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:fm-ep-vibrafone-anos-80", name: "FM EP + Vibrafone (anos 80)", category: "Piano Elétrico", fx: { reverb: 0.14, reverbType: 1, delay: 0.08, delayMs: 375, delayFeedback: 0.25 }, parts: [
    { program: 150, volumeDb: 1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 99, volumeDb: -7.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:clav-funk-rhodes", name: "Clav funk + Rhodes", category: "Piano Elétrico", fx: { reverb: 0.08, reverbType: 0, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 5, volumeDb: 5.5, pan: -0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 6, volumeDb: -2.5, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:gospel-rg-o-piano", name: "Gospel: órgão + piano", category: "Órgãos", fx: { reverb: 0.12, reverbType: 1, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 9, volumeDb: -4.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 0, volumeDb: -10.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:rg-o-rock-rotativo", name: "Órgão rock rotativo", category: "Órgãos", fx: { reverb: 0.08, reverbType: 0, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 10, volumeDb: 2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 151, volumeDb: -7.0, pan: 0.00, transpose: 12, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:igreja-tubos-coro", name: "Igreja: tubos + coro", category: "Órgãos", fx: { reverb: 0.3, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 11, volumeDb: -1.5, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 28, volumeDb: -11.5, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:tango-bandoneon-pizzicato", name: "Tango: bandoneon + pizzicato", category: "Órgãos", fx: { reverb: 0.14, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 15, volumeDb: 0.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 21, volumeDb: -7.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:orquestra-cordas-trompas-flauta-e-baixos", name: "Orquestra: cordas, trompas, flauta e baixos", category: "Cordas & Orquestra", fx: { reverb: 0.24, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 24, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 36, volumeDb: -8.0, pan: -0.30, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
    { program: 19, volumeDb: -7.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 55, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
    { program: 49, volumeDb: -11.0, pan: 0.30, transpose: 0, keyLow: 72, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:cordas-picas-impacto-no-forte", name: "Cordas épicas + impacto no forte", category: "Cordas & Orquestra", fx: { reverb: 0.26, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 24, volumeDb: 0.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 157, volumeDb: -4.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 112, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:trilha-cordas-coro-e-atmosfera", name: "Trilha: cordas, coro e atmosfera", category: "Cordas & Orquestra", fx: { reverb: 0.28, reverbType: 2, delay: 0.08, delayMs: 500, delayFeedback: 0.35 }, parts: [
    { program: 25, volumeDb: 0.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 28, volumeDb: -6.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
    { program: 134, volumeDb: -14.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:pizzicato-harpa", name: "Pizzicato + harpa", category: "Cordas & Orquestra", fx: { reverb: 0.2, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 21, volumeDb: 4.5, pan: -0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 22, volumeDb: -1.5, pan: 0.25, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:quarteto-cello-viola-e-violino", name: "Quarteto: cello, viola e violino", category: "Cordas & Orquestra", fx: { reverb: 0.2, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 18, volumeDb: 0.0, pan: -0.30, transpose: 0, keyLow: 0, keyHigh: 54, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 17, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 55, keyHigh: 66, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 16, volumeDb: -1.0, pan: 0.30, transpose: 0, keyLow: 67, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:naipe-pop-trompete-trombone-e-sax", name: "Naipe pop: trompete, trombone e sax", category: "Metais & Sopros", fx: { reverb: 0.12, reverbType: 1, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 32, volumeDb: 1.5, pan: 0.25, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 33, volumeDb: -1.5, pan: -0.25, transpose: -12, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 41, volumeDb: -3.5, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:metais-cordas", name: "Metais + cordas", category: "Metais & Sopros", fx: { reverb: 0.18, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 37, volumeDb: 2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 24, volumeDb: -6.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:synth-brass-anos-80", name: "Synth Brass anos 80", category: "Metais & Sopros", fx: { reverb: 0.14, reverbType: 1, delay: 0.08, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 38, volumeDb: -1.5, pan: -0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 39, volumeDb: -5.5, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
    { program: 152, volumeDb: -13.5, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:madeiras-flauta-clarinete", name: "Madeiras: flauta + clarinete", category: "Metais & Sopros", fx: { reverb: 0.18, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 49, volumeDb: -1.5, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 47, volumeDb: -5.5, pan: -0.20, transpose: -12, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:sax-solo", name: "Sax solo", category: "Metais & Sopros", fx: { reverb: 0.14, reverbType: 1, delay: 0.08, delayMs: 375, delayFeedback: 0.25 }, parts: [
    { program: 41, volumeDb: 0.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:lead-mini-com-eco", name: "Lead Mini com eco", category: "Leads", fx: { reverb: 0.1, reverbType: 1, delay: 0.22, delayMs: 375, delayFeedback: 0.35 }, parts: [
    { program: 162, volumeDb: -8.5, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:lead-em-oitavas", name: "Lead em oitavas", category: "Leads", fx: { reverb: 0.12, reverbType: 1, delay: 0.18, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 57, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 56, volumeDb: -8.0, pan: 0.00, transpose: 12, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:sync-lead-rock", name: "Sync Lead rock", category: "Leads", fx: { reverb: 0.08, reverbType: 0, delay: 0.14, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 175, volumeDb: -7.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 60, volumeDb: -15.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:lead-suave-de-sine", name: "Lead suave de sine", category: "Leads", fx: { reverb: 0.16, reverbType: 2, delay: 0.2, delayMs: 500, delayFeedback: 0.35 }, parts: [
    { program: 171, volumeDb: -6.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 164, volumeDb: -14.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:lead-quintas-pad", name: "Lead quintas + pad", category: "Leads", fx: { reverb: 0.14, reverbType: 1, delay: 0.16, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 62, volumeDb: -6.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 66, volumeDb: -18.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:halo-sinos", name: "Halo + sinos", category: "Pads & Atmosferas", fx: { reverb: 0.28, reverbType: 2, delay: 0.14, delayMs: 500, delayFeedback: 0.4 }, parts: [
    { program: 70, volumeDb: -1.5, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 254, volumeDb: -10.5, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:pad-anos-80-jp-ob", name: "Pad anos 80: JP + OB", category: "Pads & Atmosferas", fx: { reverb: 0.22, reverbType: 2, delay: 0.08, delayMs: 500, delayFeedback: 0.35 }, parts: [
    { program: 183, volumeDb: 0.0, pan: -0.25, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 152, volumeDb: -5.0, pan: 0.25, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:atmosfera-voz-vidro-e-chuva", name: "Atmosfera: voz, vidro e chuva", category: "Pads & Atmosferas", fx: { reverb: 0.3, reverbType: 2, delay: 0.16, delayMs: 600, delayFeedback: 0.45 }, parts: [
    { program: 67, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 68, volumeDb: -6.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
    { program: 133, volumeDb: -13.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:sweep-cristal", name: "Sweep + cristal", category: "Pads & Atmosferas", fx: { reverb: 0.26, reverbType: 2, delay: 0.18, delayMs: 600, delayFeedback: 0.4 }, parts: [
    { program: 71, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 135, volumeDb: -12.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:split-baixo-piano", name: "Split: baixo + piano", category: "Splits de Palco", fx: { reverb: 0.12, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 81, volumeDb: 2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 54, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0, delayScale: 0, eqLowDb: 0, eqHighDb: -2, compressorAdd: 0.1 },
    { program: 0, volumeDb: 2.0, pan: 0.00, transpose: 0, keyLow: 55, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: -4, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:split-fretless-rhodes", name: "Split: fretless + Rhodes", category: "Splits de Palco", fx: { reverb: 0.12, reverbType: 1, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 83, volumeDb: 3.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 54, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0, delayScale: 0, eqLowDb: 0, eqHighDb: -2, compressorAdd: 0.1 },
    { program: 6, volumeDb: 3.0, pan: 0.00, transpose: 0, keyLow: 55, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: -4, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:split-synth-bass-lead", name: "Split: synth bass + lead", category: "Splits de Palco", fx: { reverb: 0.1, reverbType: 1, delay: 0.16, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 86, volumeDb: -6.5, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 54, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0, delayScale: 0, eqLowDb: 0, eqHighDb: -2, compressorAdd: 0.1 },
    { program: 177, volumeDb: -6.5, pan: 0.00, transpose: 0, keyLow: 55, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: -4, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:split-baixo-rg-o", name: "Split: baixo + órgão", category: "Splits de Palco", fx: { reverb: 0.08, reverbType: 0, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 82, volumeDb: 3.5, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 54, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0, delayScale: 0, eqLowDb: 0, eqHighDb: -2, compressorAdd: 0.1 },
    { program: 8, volumeDb: 3.5, pan: 0.00, transpose: 0, keyLow: 55, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: -4, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:split-pad-piano", name: "Split: pad + piano", category: "Splits de Palco", fx: { reverb: 0.18, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 65, volumeDb: -4.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 54, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 0, volumeDb: -1.0, pan: 0.00, transpose: 0, keyLow: 55, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:viol-o-cordas", name: "Violão + cordas", category: "Splits de Palco", fx: { reverb: 0.16, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 73, volumeDb: 3.5, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 24, volumeDb: -7.5, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:arp-sequ-ncia-1-16", name: "Arp: sequência 1/16", category: "Synth · Arp & Gate", fx: { reverb: 0.1, reverbType: 1, delay: 0.14, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 179, volumeDb: 0.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 1, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.5, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:arp-sobre-pad", name: "Arp sobre pad", category: "Synth · Arp & Gate", fx: { reverb: 0.2, reverbType: 2, delay: 0.12, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 65, volumeDb: -2.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 56, volumeDb: -8.0, pan: 0.00, transpose: 12, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 3, arpRate: 1, arpOctaves: 2, reverbScale: 0.7, delayScale: 0.5, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:gate-cordas-jp-1-16", name: "Gate: cordas JP 1/16", category: "Synth · Arp & Gate", fx: { reverb: 0.16, reverbType: 1, delay: 0.1, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 154, volumeDb: 6.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 6, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 0.5, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:split-baixo-arpejo", name: "Split: baixo + arpejo", category: "Synth · Arp & Gate", fx: { reverb: 0.12, reverbType: 1, delay: 0.12, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 87, volumeDb: 3.5, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 54, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0, delayScale: 0, eqLowDb: 0, eqHighDb: -2, compressorAdd: 0.1 },
    { program: 57, volumeDb: 0.5, pan: 0.00, transpose: 0, keyLow: 55, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 1, arpRate: 3, arpOctaves: 2, reverbScale: 0.5, delayScale: 0.5, eqLowDb: -4, eqHighDb: 0, compressorAdd: 0 },
  ] },
  { id: "perf:arp-aleat-rio-de-sinos", name: "Arp aleatório de sinos", category: "Synth · Arp & Gate", fx: { reverb: 0.24, reverbType: 2, delay: 0.18, delayMs: 500, delayFeedback: 0.4 }, parts: [
    { program: 135, volumeDb: 5.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 4, arpRate: 3, arpOctaves: 2, reverbScale: 0.5, delayScale: 0.5, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 70, volumeDb: -5.0, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:sitar-pad", name: "Sitar + pad", category: "Étnicos & Trilha", fx: { reverb: 0.18, reverbType: 2, delay: 0.08, delayMs: 400, delayFeedback: 0.25 }, parts: [
    { program: 88, volumeDb: 2.5, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 65, volumeDb: -9.5, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:celta-fiddle-gaita-de-foles", name: "Celta: fiddle + gaita de foles", category: "Étnicos & Trilha", fx: { reverb: 0.18, reverbType: 2, delay: 0.0, delayMs: 375, delayFeedback: 0.3 }, parts: [
    { program: 94, volumeDb: 1.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 93, volumeDb: -8.0, pan: -0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:kalimba-marimba", name: "Kalimba + marimba", category: "Étnicos & Trilha", fx: { reverb: 0.14, reverbType: 1, delay: 0.1, delayMs: 375, delayFeedback: 0.25 }, parts: [
    { program: 92, volumeDb: 4.0, pan: -0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 100, volumeDb: -2.0, pan: 0.20, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
  { id: "perf:trilha-echo-drops-atmosfera", name: "Trilha: Echo Drops + atmosfera", category: "Étnicos & Trilha", fx: { reverb: 0.3, reverbType: 2, delay: 0.2, delayMs: 600, delayFeedback: 0.45 }, parts: [
    { program: 139, volumeDb: -2.5, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.5, delayScale: 1, eqLowDb: 0, eqHighDb: 0, compressorAdd: 0 },
    { program: 136, volumeDb: -8.5, pan: 0.00, transpose: 0, keyLow: 0, keyHigh: 127, velLow: 1, velHigh: 127, arpMode: 0, arpRate: 3, arpOctaves: 1, reverbScale: 0.7, delayScale: 1, eqLowDb: -3, eqHighDb: -1.5, compressorAdd: 0 },
  ] },
];

export const SGM_PERFORMANCE_COUNT = SGM_PERFORMANCES.length;
