import { useEffect, useRef } from 'react';
import { useOptionalAppContext } from '../context/AppContext';

/** Pitch bend de 14 bits (0..16383, centro 8192) para -1..1. */
export function pitchBendToUnit(value: number): number {
  const offset = value - 8192;
  return Math.max(-1, Math.min(1, offset / (offset >= 0 ? 8191 : 8192)));
}

/**
 * Faz as rodas desenhadas na tela acompanharem as rodas do teclado MIDI:
 * pitch bend e modulação (CC1). Só mexe no desenho: o som já chega ao motor
 * pelo caminho do hardware. Fora do AppProvider não faz nada.
 */
export function useMidiWheels(onPitch: (value: number) => void, onModulation: (value: number) => void): void {
  const context = useOptionalAppContext();
  const subscribe = context?.subscribeMidiLearn;
  const pitchRef = useRef(onPitch);
  const modRef = useRef(onModulation);
  pitchRef.current = onPitch;
  modRef.current = onModulation;

  useEffect(() => {
    if (!subscribe) return undefined;
    return subscribe((event) => {
      if (event.kind === 'pitch') pitchRef.current(pitchBendToUnit(event.value));
      else if (event.kind === 'cc' && event.number === 1) modRef.current(event.value / 127);
    });
  }, [subscribe]);
}
