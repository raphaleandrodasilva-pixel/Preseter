import { SAMPLE_LIBRARY_FILES } from '../shared/collection-presets';

/**
 * Kit do Preseter Drums (relativo à pasta de sons). O SGM é requisito da
 * bateria: sem ele o patch acusa a biblioteca faltando, em vez de trocar de kit.
 */
export const DRUM_KIT_FILE: { path: string; name: string } = SAMPLE_LIBRARY_FILES.sgm;

/** Kit padrão do Preseter Drums (o SGM). */
export function defaultDrumKit (_soundsFolder?: string): { path: string; name: string } {
  return DRUM_KIT_FILE;
}
