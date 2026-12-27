/**
 * Cores dos medidores de pico, no padrão de mesa de som:
 * verde até -6 dBFS, amarelo de -6 a -1 (sinal forte, ainda com folga) e
 * vermelho só acima de -1 dBFS, onde o limitador de saída começa a atuar.
 * Antes o vermelho começava em -6 dBFS e parecia estouro sem ser.
 */
export const METER_WARN_DB = -6;
export const METER_CLIP_DB = -1;

export const METER_GREEN = '#30D158';
export const METER_YELLOW = '#FFD60A';
export const METER_RED = '#FF554D';

export function meterColor(peakDb: number): string {
  if (peakDb > METER_CLIP_DB) return METER_RED;
  if (peakDb > METER_WARN_DB) return METER_YELLOW;
  return METER_GREEN;
}
