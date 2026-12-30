import type { ArpSettings, DrumSettings } from './types';
import { MAX_AUX_BUSES, SEND_OFF_DB } from './types';

/** Estrutura dos 48 patches do Full Set. */

/** Bibliotecas que o sampler nativo lê. */
export type SampleLibrary =
  | 'musescore'
  | 'sgm'
  | 'sonatina'
  | 'salamander'
  | 'meta-piano'
  | 'meta-nylon-guitar'
  | 'meta-steel-guitar'
  | 'greg-cp80'
  | 'greg-pianet'
  | 'greg-wurlitzer'
  | 'splendid-grand-piano';

export interface SampleSpec {
  /** Biblioteca padrão ou uma declarada em `sampleLibraries` do arquivo de biblioteca. */
  library: SampleLibrary | (string & {});
  /** Banco do preset SF2 (128 = kit de bateria). */
  bank?: number;
  /** Programa do preset SF2. */
  program?: number;
  /** Mantém o loop do sample (sustains). Desligado para pianos e percussão. */
  loop?: boolean;
  attack?: number;
  decay?: number;
  sustain?: number;
  release?: number;
  cutoff?: number;
  resonance?: number;
  velocity?: number;
  transpose?: number;
  fineTune?: number;
  gain?: number;
  /** Vozes simultâneas (8..256). */
  polyphony?: number;
}

export interface CollectionLayerSpec {
  /** Instrumento sugerido (sigla do catálogo de plugins). */
  inst:
    | 'NATIVE'
    | 'FSVR'
    | 'SURGE'
    | 'DEXED'
    | 'ODIN'
    | 'HELM'
    | 'MDA'
    | 'MDA_EP'
    | 'MDA_JX';
  db: number;
  min: number;
  max: number;
  label: string;
  programIndex?: number;
  /** Banco MIDI (128 = kit de bateria GM). */
  bank?: number;
  /** Panorama -1..1. */
  pan?: number;
  velocityMin?: number;
  velocityMax?: number;
  /** Arpejador do layer. */
  arp?: ArpSettings;
  /** Sequenciador de bateria do layer (D5). */
  drums?: DrumSettings;
  /** Preset de fábrica do Surge XT (caminho relativo em patches_factory). */
  factoryPreset?: string;
  /**
   * Quando presente, o layer usa um instrumento nativo do Preseter.
   * O id é montado como `preseter.<nativeInstrument>`.
   *
   * `piano` existe no motor, mas **não** substitui o sampler nos pianos
   * acústicos: só pode entrar como camada extra, com aprovação.
   */
  nativeInstrument?: 'organ' | 'tines' | 'reeds' | 'piano' | 'dx' | 'jx' | 'dexed' | 'zyn' | 'synth2' | 'drums';
  /** Quando presente, o layer usa o sampler nativo (SF2/SFZ). */
  sample?: SampleSpec;
}

/** Referência a um efeito nativo + preset opcional do catálogo. */
export interface EffectRef {
  effect: string;
  preset?: string;
}

/** Aceita a forma antiga (`'calfNXT Chorus'`) ou o `FX(...)` com preset. */
export type EffectSpec = string | EffectRef;

export interface CollectionPatchMeta {
  midiChannel?: number;
  /** Program Change fixo do patch. Ausente = ordem de geração. */
  programNumber?: number;
  description?: string;
  /**
   * Inserts do strip de cada layer do patch. Aceita o nome do scan
   * (`calfNXT Reverb`), o nome Preseter (`Preseter Reverb`) ou a key curta
   * (`reverb`); a identidade é resolvida por `effectKey`.
   */
  inserts?: EffectSpec[];
  /** Inserts do Master do Patch (processam todos os layers). */
  master?: EffectSpec[];
  /** Sends do bus do patch para os Aux 1..4, em dB (`SEND_OFF_DB` = desligado). */
  sends?: number[];
  /**
   * Preset do Aux por patch (1..4). Reaplicado ao carregar quando o patch não
   * tem estado salvo daquele Aux; a intensidade continua sendo o `sends`.
   */
  auxPresets?: Partial<Record<1 | 2 | 3 | 4, string>>;
}

/** Marca um efeito nativo por nome/key, com preset opcional. */
export const FX = (effect: string, preset?: string): EffectRef =>
  preset ? { effect, preset } : { effect };

/** Monta os sends do patch (Aux 1..4), preenchendo o que não foi citado com OFF. */
export function auxSends (values: Partial<Record<1 | 2 | 3 | 4, number>>): number[] {
  return Array.from(
    { length: MAX_AUX_BUSES },
    (_, index) => values[(index + 1) as 1 | 2 | 3 | 4] ?? SEND_OFF_DB
  );
}

export interface PatchFxOptions {
  /** Inserts do strip de cada layer. */
  inserts?: EffectSpec[];
  /** Inserts do Master do Patch. */
  master?: EffectSpec[];
  /** Aux 1 (Reverb): preset e nível do send. */
  r?: { preset: string; db: number };
  /** Aux 2 (Delay): preset e nível do send. */
  d?: { preset: string; db: number };
}

/**
 * Meta de efeitos de um patch: inserts + sends + presets dos Aux.
 * Reverb e Delay moram nos Aux; o patch só escolhe o preset e a intensidade.
 */
export function PATCH_FX (options: PatchFxOptions): CollectionPatchMeta {
  const auxPresets: Partial<Record<1 | 2 | 3 | 4, string>> = {};
  // Aux usa sempre a versão `-aux` do preset (Seco −60 dB / Molhado 0 dB).
  const auxId = (id: string) => (id.endsWith('-aux') ? id : `${id}-aux`);
  if (options.r) auxPresets[1] = auxId(options.r.preset);
  if (options.d) auxPresets[2] = auxId(options.d.preset);

  return {
    ...(options.inserts?.length ? { inserts: options.inserts } : {}),
    ...(options.master?.length ? { master: options.master } : {}),
    ...(options.r || options.d
      ? { sends: auxSends({ 1: options.r?.db, 2: options.d?.db }), auxPresets }
      : {}),
  };
}

export type CollectionPatch = [string, CollectionLayerSpec[], CollectionPatchMeta?];
export type CollectionSet = [string, CollectionPatch[]];

export const L = (
  inst: CollectionLayerSpec['inst'],
  db = 0,
  min = 0,
  max = 127,
  label = '',
  programIndex?: number,
  extra: Partial<CollectionLayerSpec> = {}
): CollectionLayerSpec => ({ inst, db, min, max, label, programIndex, ...extra });

/** Layer do sampler nativo: biblioteca + preset + ajustes de som. */
export const S = (
  db: number,
  min: number,
  max: number,
  label: string,
  sample: SampleSpec,
  extra: Partial<CollectionLayerSpec> = {}
): CollectionLayerSpec => ({ inst: 'NATIVE', db, min, max, label, sample, ...extra });

/** Layer de instrumento nativo (órgão, tines, reeds, piano, DX10 ou JX10). */
export const N = (
  nativeInstrument: NonNullable<CollectionLayerSpec['nativeInstrument']>,
  db: number,
  min: number,
  max: number,
  label: string,
  programIndex = 0,
  extra: Partial<CollectionLayerSpec> = {}
): CollectionLayerSpec => ({
  inst: 'NATIVE',
  db,
  min,
  max,
  label,
  programIndex,
  nativeInstrument,
  ...extra,
});

/** Arquivos das bibliotecas, relativos à pasta de sons. */
export const SAMPLE_LIBRARY_FILES: Record<SampleLibrary, { path: string; name: string }> = {
  musescore: { path: 'MuseScore_General/MuseScore_General.sf2', name: 'MuseScore_General' },
  /** Baterias do Preseter (requisito do Drums e do kit acústico). */
  sgm: { path: 'Archive/SGM/SGM-V2.01.sf2', name: 'SGM-V2.01' },
  sonatina: { path: 'Sonatina/Sonatina_Symphonic_Orchestra.sf2', name: 'Sonatina Symphonic Orchestra' },
  salamander: {
    path: 'Salamander/SalamanderGrandPiano-master/Salamander Grand Piano V3.sfz',
    name: 'Salamander Grand Piano V3',
  },
  'meta-piano': {
    path: 'MetaPiano/meta-piano/meta-piano.sfz',
    name: 'Meta Piano',
  },
  'meta-nylon-guitar': {
    path: 'MetaNylonGuitar/meta-nylon-guitar/meta-nylon-guitar.sfz',
    name: 'Meta Nylon Guitar',
  },
  'meta-steel-guitar': {
    path: 'MetaSteelGuitar/meta-steel-guitar/meta-steel-guitar.sfz',
    name: 'Meta Steel Guitar',
  },
  'greg-cp80': {
    path: 'GregSullivan/GregSullivan.E-Pianos-master/CP80/CP80.sfz',
    name: 'Greg Sullivan CP80',
  },
  'greg-pianet': {
    path: 'GregSullivan/GregSullivan.E-Pianos-master/Pianet T/Pianet T.sfz',
    name: 'Greg Sullivan Pianet T',
  },
  'greg-wurlitzer': {
    path: 'GregSullivan/GregSullivan.E-Pianos-master/Wurlitzer EP200/Wurlitzer EP200.sfz',
    name: 'Greg Sullivan Wurlitzer EP200',
  },
  'splendid-grand-piano': {
    path: 'Splendid/SplendidGrandPiano-master/Splendid Grand Piano.sfz',
    name: 'Splendid Grand Piano',
  },
};

const arp = (mode: ArpSettings['mode'] = 'up'): ArpSettings => ({
  enabled: true,
  mode,
  rate: '1/16',
  octaves: 2,
  gate: 50,
  swing: 0,
  hold: false,
});

/**
 * 40 patches da Factory 40, seguindo docs/FACTORY-40-NATIVOS.md.
 * Instrumentos: sampler nativo para acústicos, Preseter Organ/Tines/Wurly,
 * DX10, JX10. Efeitos: só calfNXT, resolvidos por nome em `effectKey`.
 * Pianos acústicos usam SEMPRE o sampler (nunca `preseter.piano`).
 */
export const COLLECTION_SETS: CollectionSet[] = [
  ['Pianos e Teclas', [
    ['Concert Grand', [
      S(-2, 0, 127, 'Piano de cauda', {
        library: 'salamander', loop: false, velocity: 1, polyphony: 64,
      }),
    ], PATCH_FX({ r: { preset: 'hall', db: -14 } })],
    ['Soft Grand', [
      S(-3, 0, 127, 'Piano macio', {
        library: 'salamander', loop: false, cutoff: 5500, attack: 0.004,
        release: 0.25, velocity: 0.75, polyphony: 64,
      }),
    ], PATCH_FX({ r: { preset: 'chamber', db: -12 } })],
    ['Pop Piano', [
      S(-1, 0, 127, 'Piano pop', {
        library: 'salamander', loop: false, cutoff: 14000, attack: 0.001,
        velocity: 1, polyphony: 64,
      }),
    ], PATCH_FX({
      inserts: [FX('calfNXT Compressor', 'bus')],
      r: { preset: 'room', db: -16 },
    })],
    ['Upright Piano', [
      S(-2, 0, 127, 'Piano vertical', {
        library: 'sonatina', bank: 0, program: 0, loop: false, release: 0.35,
        velocity: 0.95, polyphony: 48,
      }),
    ], PATCH_FX({ r: { preset: 'room', db: -16 } })],
    ['Rhodes Classic', [
      N('tines', -3, 0, 127, 'Rhodes', 0),
    ], PATCH_FX({
      inserts: [FX('calfNXT Chorus', 'subtle'), FX('calfNXT Phaser', 'slow')],
      r: { preset: 'plate', db: -16 },
      d: { preset: 'echo', db: -22 },
    })],
    ['Wurlitzer EP', [
      N('tines', -3, 0, 127, 'Wurlitzer', 4),
    ], PATCH_FX({
      inserts: [FX('calfNXT Pulsator', 'slow')],
      r: { preset: 'plate', db: -16 },
      d: { preset: 'slap', db: -22 },
    })],
    ['FM Electric Piano', [
      N('dexed', -3, 0, 127, 'Piano elétrico FM', 87),
    ], PATCH_FX({
      inserts: [FX('calfNXT Chorus', 'subtle')],
      r: { preset: 'plate', db: -16 },
      d: { preset: 'echo', db: -22 },
    })],
    ['Clavinet Funk', [
      S(-2, 0, 127, 'Clavinet', {
        library: 'musescore', bank: 0, program: 7, loop: false, release: 0.12,
        cutoff: 12000, velocity: 1.1, polyphony: 24,
      }),
    ], PATCH_FX({ inserts: [FX('calfNXT Phaser', 'fast')] })],
  ]],
  ['Órgãos', [
    ['Hammond Jazz', [
      N('organ', -3, 0, 127, 'Hammond jazz', 0),
    ], PATCH_FX({ r: { preset: 'room', db: -20 } })],
    ['Hammond Gospel', [
      N('organ', -2, 0, 127, 'Hammond gospel', 1),
    ], PATCH_FX({ r: { preset: 'room', db: -18 } })],
    ['Hammond Rock', [
      N('organ', -2, 0, 127, 'Hammond rock', 2),
    ], PATCH_FX({
      inserts: [FX('calfNXT Compressor', 'bus')],
      r: { preset: 'room', db: -22 },
    })],
    ['Vintage Transistor Organ', [
      N('organ', -3, 0, 127, 'Órgão combo', 3),
    ], PATCH_FX({
      inserts: [FX('calfNXT Phaser', 'slow')],
      r: { preset: 'room', db: -20 },
    })],
  ]],
  ['Cordas', [
    ['Solo Violin', [
      S(-2, 0, 127, 'Violino solo', {
        library: 'sonatina', bank: 0, program: 12, loop: true, release: 0.45,
        velocity: 0.9, polyphony: 16,
      }),
    ], PATCH_FX({ r: { preset: 'hall', db: -10 } })],
    ['String Ensemble', [
      S(-3, 55, 108, 'Violinos', {
        library: 'sonatina', bank: 0, program: 2, loop: true, release: 0.5, polyphony: 24,
      }, { pan: -0.15 }),
      S(-4, 48, 102, 'Violas', {
        library: 'sonatina', bank: 0, program: 6, loop: true, release: 0.5, polyphony: 16,
      }, { pan: 0 }),
      S(-3, 36, 82, 'Cellos', {
        library: 'sonatina', bank: 0, program: 8, loop: true, release: 0.5, polyphony: 16,
      }, { pan: 0.12 }),
      S(-5, 24, 66, 'Contrabaixos', {
        library: 'sonatina', bank: 0, program: 10, loop: true, release: 0.5, polyphony: 8,
      }, { pan: 0.18 }),
    ], PATCH_FX({ r: { preset: 'hall', db: -10 } })],
    ['Cinematic Strings', [
      S(-2, 55, 108, 'Violinos', {
        library: 'sonatina', bank: 0, program: 2, loop: true, attack: 0.35,
        release: 1.6, polyphony: 24,
      }, { pan: -0.12 }),
      S(-3, 36, 84, 'Cellos', {
        library: 'sonatina', bank: 0, program: 8, loop: true, attack: 0.4,
        release: 1.8, polyphony: 16,
      }, { pan: 0.12 }),
    ], PATCH_FX({
      inserts: [FX('calfNXT Stereo', 'wide')],
      r: { preset: 'arena', db: -8 },
    })],
    ['Pizzicato Strings', [
      S(-3, 36, 96, 'Cordas em pizzicato', {
        library: 'sonatina', bank: 0, program: 3, loop: false, release: 0.18,
        velocity: 1.1, polyphony: 24,
      }),
    ], PATCH_FX({ r: { preset: 'chamber', db: -14 } })],
    ['Warm String Pad', [
      N('zyn', -3, 0, 127, 'Pad de cordas', 1118),
    ], PATCH_FX({
      inserts: [FX('calfNXT Chorus', 'ensemble')],
      r: { preset: 'hall', db: -10 },
    })],
  ]],
  ['Metais', [
    ['Solo Trumpet', [
      S(-2, 0, 127, 'Trompete', {
        library: 'sonatina', bank: 0, program: 27, loop: true, release: 0.35,
        velocity: 0.95, polyphony: 16,
      }),
    ], PATCH_FX({ r: { preset: 'chamber', db: -14 } })],
    ['Trombone', [
      S(-2, 0, 127, 'Trombone', {
        library: 'sonatina', bank: 0, program: 31, loop: true, release: 0.4,
        velocity: 0.95, polyphony: 16,
      }),
    ], PATCH_FX({ r: { preset: 'chamber', db: -14 } })],
    ['French Horn', [
      S(-2, 0, 127, 'Trompa', {
        library: 'sonatina', bank: 0, program: 29, loop: true, release: 0.45,
        velocity: 0.9, polyphony: 16,
      }),
    ], PATCH_FX({ r: { preset: 'hall', db: -12 } })],
    ['Brass Section', [
      S(-3, 60, 108, 'Trompetes', {
        library: 'sonatina', bank: 0, program: 28, loop: true, release: 0.4, polyphony: 16,
      }, { pan: -0.1 }),
      S(-3, 43, 91, 'Trombones', {
        library: 'sonatina', bank: 0, program: 32, loop: true, release: 0.4, polyphony: 12,
      }, { pan: 0.05 }),
      S(-4, 36, 84, 'Trompas', {
        library: 'sonatina', bank: 0, program: 30, loop: true, release: 0.5, polyphony: 12,
      }, { pan: 0.15 }),
    ], PATCH_FX({
      master: [FX('calfNXT Compressor', 'bus')],
      r: { preset: 'hall', db: -14 },
    })],
  ]],
  ['Madeiras', [
    ['Concert Flute', [
      S(-2, 0, 127, 'Flauta', {
        library: 'sonatina', bank: 0, program: 14, loop: true, release: 0.35,
        velocity: 0.9, polyphony: 12,
      }),
    ], PATCH_FX({ r: { preset: 'chamber', db: -14 } })],
    ['Clarinet', [
      S(-2, 0, 127, 'Clarinete', {
        library: 'sonatina', bank: 0, program: 20, loop: true, release: 0.35,
        velocity: 0.9, polyphony: 12,
      }),
    ], PATCH_FX({ r: { preset: 'chamber', db: -14 } })],
    ['Oboe', [
      S(-2, 0, 127, 'Oboé', {
        library: 'sonatina', bank: 0, program: 16, loop: true, release: 0.35,
        velocity: 0.9, polyphony: 12,
      }),
    ], PATCH_FX({ r: { preset: 'chamber', db: -14 } })],
  ]],
  ['Guitarras e Baixos', [
    ['Acoustic Guitar Nylon', [
      S(-3, 0, 127, 'Violão de nylon', {
        library: 'musescore', bank: 0, program: 24, loop: false, release: 0.5,
        velocity: 1, polyphony: 24,
      }),
    ], PATCH_FX({
      r: { preset: 'room', db: -16 },
      d: { preset: 'echo', db: -20 },
    })],
    ['Acoustic Guitar Steel', [
      S(-3, 0, 127, 'Violão de aço', {
        library: 'musescore', bank: 0, program: 25, loop: false, release: 0.5,
        velocity: 1, polyphony: 24,
      }),
    ], PATCH_FX({
      inserts: [FX('calfNXT Compressor', 'default')],
      r: { preset: 'room', db: -16 },
      d: { preset: 'echo', db: -20 },
    })],
    ['Electric Guitar Clean', [
      S(-3, 0, 127, 'Guitarra limpa', {
        library: 'musescore', bank: 0, program: 27, loop: false, release: 0.45,
        velocity: 1, polyphony: 24,
      }),
    ], PATCH_FX({
      inserts: [FX('calfNXT Chorus', 'subtle')],
      r: { preset: 'plate', db: -16 },
      d: { preset: 'slap', db: -20 },
    })],
    ['Precision Bass', [
      S(-3, 0, 127, 'Baixo Precision', {
        library: 'musescore', bank: 0, program: 34, loop: false, release: 0.25,
        velocity: 1, polyphony: 12,
      }),
    ], PATCH_FX({
      inserts: [FX('calfNXT Compressor', 'bass'), FX('calfNXT Harmonics', 'bass')],
    })],
    ['Synth Bass', [
      N('jx', -2, 0, 127, 'Baixo sintetizado', 17),
    ], PATCH_FX({
      inserts: [FX('calfNXT Compressor', 'bass')],
    })],
  ]],
  ['Bateria e Percussão', [
    ['Acoustic Rock Kit', [
      S(-2, 0, 127, 'Kit acústico', {
        library: 'sgm', bank: 128, program: 0, loop: false, release: 0.05,
        velocity: 1, polyphony: 32,
      }),
    ], PATCH_FX({
      master: [FX('calfNXT Compressor', 'drum')],
      r: { preset: 'room', db: -18 },
    })],
    ['Electronic Drum Kit', [
      N('drums', -2, 0, 127, 'Kit eletrônico', 0, {
        drums: {
          enabled: true,
          startWithPatch: true,
          patternId: 'electro',
          kitProgram: 24,
        },
      }),
    ], PATCH_FX({
      inserts: [FX('calfNXT Transients', 'attack')],
      r: { preset: 'gated', db: -18 },
    })],
    ['Orchestral Percussion', [
      S(-2, 0, 127, 'Percussão orquestral', {
        library: 'sonatina', bank: 0, program: 36, loop: false, release: 0.2,
        velocity: 1, polyphony: 32,
      }),
    ], PATCH_FX({ r: { preset: 'hall', db: -12 } })],
  ]],
  ['Sintetizadores', [
    ['Analog Poly Synth', [
      N('jx', -2, 0, 127, 'Analógico polifônico', 3),
    ], PATCH_FX({
      inserts: [FX('calfNXT Chorus', 'wide')],
      r: { preset: 'plate', db: -14 },
      d: { preset: 'echo', db: -20 },
    })],
    ['Vintage Analog Lead', [
      N('jx', -2, 0, 127, 'Lead analógico', 8),
    ], PATCH_FX({
      r: { preset: 'plate', db: -16 },
      d: { preset: 'dotted', db: -14 },
    })],
    ['Modern Synth Lead', [
      N('jx', -2, 0, 127, 'Lead moderno', 9),
    ], PATCH_FX({
      inserts: [FX('calfNXT Stereo', 'wide')],
      r: { preset: 'plate', db: -16 },
      d: { preset: 'pingpong', db: -14 },
    })],
    ['Warm Analog Pad', [
      N('zyn', -3, 0, 127, 'Pad analógico', 973),
    ], PATCH_FX({
      inserts: [FX('calfNXT Chorus', 'ensemble')],
      r: { preset: 'hall', db: -10 },
    })],
    ['Digital Bell', [
      N('dexed', -3, 0, 127, 'Sino digital', 667),
    ], PATCH_FX({
      r: { preset: 'hall', db: -12 },
      d: { preset: 'echo', db: -20 },
    })],
    ['Arpeggiator', [
      N('jx', -2, 0, 127, 'Arpejo', 12, { arp: arp() }),
    ], PATCH_FX({
      r: { preset: 'plate', db: -16 },
      d: { preset: 'dotted', db: -14 },
    })],
    ['Deep Synth Bass', [
      N('jx', -2, 0, 127, 'Baixo synth grave', 20),
    ], PATCH_FX({
      inserts: [FX('calfNXT Harmonics', 'bass')],
    })],
    ['Ambient Texture', [
      N('zyn', -3, 0, 127, 'Textura ambiente', 442),
    ], PATCH_FX({
      inserts: [FX('calfNXT Chorus', 'wide'), FX('calfNXT Stereo', 'wide')],
      r: { preset: 'arena', db: -8 },
      d: { preset: 'echo', db: -12 },
    })],
    // Synth2 e Zyn (volumes medidos para ficar perto de -20 dBFS como os demais).
    ['Warm Poly Pad', [
      N('synth2', -5, 0, 127, 'Pad quente', 10),
    ], PATCH_FX({
      r: { preset: 'hall', db: -12 },
    })],
    ['Soft Juno Pad', [
      N('synth2', -3, 0, 127, 'Pad Juno suave', 8),
    ], PATCH_FX({
      inserts: [FX('calfNXT Chorus', 'ensemble')],
      r: { preset: 'hall', db: -12 },
    })],
    ['Juno Chords', [
      N('synth2', 2, 0, 127, 'Acordes Juno', 29),
    ], PATCH_FX({
      r: { preset: 'plate', db: -16 },
      d: { preset: 'dotted', db: -18 },
    })],
    ['Trance Arp', [
      N('synth2', 1, 0, 127, 'Arpejo trance', 51),
    ], PATCH_FX({
      r: { preset: 'plate', db: -16 },
      d: { preset: 'pingpong', db: -16 },
    })],
    ['Acid Bass', [
      N('synth2', 6, 0, 127, 'Baixo ácido 303', 23),
    ], PATCH_FX({})],
    ['Synth Choir', [
      N('zyn', 0, 0, 127, 'Coral sintético', 55),
    ], PATCH_FX({
      r: { preset: 'hall', db: -10 },
    })],
    ['Synth Brass', [
      N('zyn', -6, 0, 127, 'Metais sintéticos', 43),
    ], PATCH_FX({
      r: { preset: 'plate', db: -14 },
    })],
    ['Sweep Pad', [
      N('zyn', 1, 0, 127, 'Pad em varredura', 134),
    ], PATCH_FX({
      inserts: [FX('calfNXT Stereo', 'wide')],
      r: { preset: 'hall', db: -10 },
      d: { preset: 'echo', db: -18 },
    })],
  ]],
];

/**
 * Modelo "Teclado": o básico para tocar ao vivo. O piano é o Salamander
 * (sampler); sem a biblioteca instalada, `TECLADO_SETS_FALLBACK` usa o piano
 * nativo no lugar.
 */
const tecladoSets = (piano: CollectionLayerSpec): CollectionSet[] => [
  ['Teclado', [
    ['Piano', [piano], PATCH_FX({ r: { preset: 'hall', db: -14 } })],
    ['Rhodes', [
      N('tines', -3, 0, 127, 'Rhodes', 0),
    ], PATCH_FX({
      inserts: [FX('calfNXT Chorus', 'subtle')],
      r: { preset: 'plate', db: -16 },
    })],
    ['Órgão', [
      N('organ', -3, 0, 127, 'Órgão jazz', 0),
    ], PATCH_FX({ r: { preset: 'room', db: -20 } })],
    ['Lead', [
      N('jx', -2, 0, 127, 'Lead analógico', 8),
    ], PATCH_FX({
      r: { preset: 'plate', db: -16 },
      d: { preset: 'dotted', db: -14 },
    })],
    ['Pad', [
      N('synth2', -5, 0, 127, 'Pad quente', 10),
    ], PATCH_FX({ r: { preset: 'hall', db: -12 } })],
  ]],
];

export const TECLADO_SETS: CollectionSet[] = tecladoSets(
  S(-2, 0, 127, 'Piano de cauda', { library: 'salamander', loop: false, velocity: 1, polyphony: 64 })
);
export const TECLADO_SETS_FALLBACK: CollectionSet[] = tecladoSets(N('piano', 0, 0, 127, 'Piano', 0));

/**
 * Expansões fora dos 40/64: bibliotecas opcionais da Loja (Meta Open Sound,
 * CC0). Só entram no concert gerado quando a biblioteca está instalada — assim
 * a Factory 40 continua com 40 timbres e quem instala ganha os patches extras.
 */
export const OPTIONAL_SETS: CollectionSet[] = [
  ['Meta Open Sound', [
    ['Meta Piano', [
      S(-2, 0, 127, 'Piano vertical Meta', {
        library: 'meta-piano', loop: false, velocity: 1, polyphony: 64,
      }),
    ], PATCH_FX({ r: { preset: 'hall', db: -14 } })],
    ['Meta Nylon Guitar', [
      S(-3, 0, 127, 'Violão de nylon Meta', {
        library: 'meta-nylon-guitar', loop: false, velocity: 1, polyphony: 24,
      }),
    ], PATCH_FX({
      r: { preset: 'room', db: -16 },
      d: { preset: 'echo', db: -20 },
    })],
    ['Meta Steel Guitar', [
      S(-3, 0, 127, 'Violão de aço Meta', {
        library: 'meta-steel-guitar', loop: false, velocity: 1, polyphony: 24,
      }),
    ], PATCH_FX({
      inserts: [FX('calfNXT Compressor', 'default')],
      r: { preset: 'room', db: -16 },
      d: { preset: 'echo', db: -20 },
    })],
  ]],
  ['Pianos extras', [
    ['CP80 Electric Grand', [
      S(-2, 0, 127, 'Yamaha CP80', {
        library: 'greg-cp80', loop: false, velocity: 1, polyphony: 64,
      }),
    ], PATCH_FX({
      inserts: [FX('calfNXT Chorus', 'subtle')],
      r: { preset: 'plate', db: -16 },
    })],
    ['Pianet T', [
      S(-3, 0, 127, 'Hohner Pianet T', {
        library: 'greg-pianet', loop: false, velocity: 1, polyphony: 48,
      }),
    ], PATCH_FX({
      r: { preset: 'room', db: -16 },
      d: { preset: 'slap', db: -22 },
    })],
    ['Wurlitzer EP200', [
      S(-3, 0, 127, 'Wurlitzer EP200', {
        library: 'greg-wurlitzer', loop: false, velocity: 1, polyphony: 48,
      }),
    ], PATCH_FX({
      inserts: [FX('calfNXT Compressor', 'default')],
      r: { preset: 'room', db: -16 },
    })],
    ['Splendid Grand', [
      S(-2, 0, 127, 'Steinway', {
        library: 'splendid-grand-piano', loop: false, velocity: 1, polyphony: 64,
      }),
    ], PATCH_FX({ r: { preset: 'hall', db: -14 } })],
  ]],
];
