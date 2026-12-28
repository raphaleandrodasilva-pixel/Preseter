import type { UiElement } from './types';

/**
 * CC que cada pedal manda para o instrumento, qualquer que seja o controle
 * físico aprendido para ele (ex.: roda de modulação fazendo papel de sustain).
 */
export const PEDAL_OUTPUT_CC: Partial<Record<NonNullable<UiElement['pedalKind']>, number>> = {
  sustain: 64,
  expression: 11,
  volume: 7,
};

/** CC de saída do controle: o do pedal, ou o próprio CC aprendido. */
export function outputCcOf(element: Pick<UiElement, 'pedalKind' | 'midiCommand'>): number | undefined {
  const pedal = element.pedalKind ? PEDAL_OUTPUT_CC[element.pedalKind] : undefined;
  if (pedal !== undefined) return pedal;
  const binding = element.midiCommand;
  return binding?.type === 'cc' ? binding.controllerNumber : undefined;
}

/**
 * O CC do controle físico também chega cru ao instrumento? Sem escolha
 * explícita, não repassa quando o controle já tem outro destino (parâmetro,
 * send, volume master ou pedal com CC próprio): a roda de modulação usada no
 * filtro não pode fazer vibrato junto.
 */
export function passesMidiThru(
  element: Pick<UiElement, 'midiThru' | 'midiCommand' | 'parameterId' | 'patchSendAux' | 'target' | 'pedalKind'>
): boolean {
  if (element.midiThru !== undefined) return element.midiThru;
  if (element.parameterId || element.patchSendAux || element.target === 'master-volume') return false;
  const pedal = element.pedalKind ? PEDAL_OUTPUT_CC[element.pedalKind] : undefined;
  const binding = element.midiCommand;
  if (pedal !== undefined && !(binding?.type === 'cc' && binding.controllerNumber === pedal)) return false;
  return true;
}
