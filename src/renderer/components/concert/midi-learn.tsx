import React, { createContext, useCallback, useEffect, useMemo, useState } from 'react';
import type { ConcertMapping, MidiBinding } from '@shared/types';
import type { EngineParameter } from '@shared/engine-protocol';
import { useAppContext } from '../../context/AppContext';

/** Estado de MIDI learn de um controle (knob) do painel. */
export interface MidiLearnControl {
  armed: boolean;
  mapping?: ConcertMapping;
  arm: () => void;
  cancel: () => void;
  clear: () => void;
}

/**
 * Resolve o controle pelo nome/label do parâmetro. `null` fora do painel
 * (o `Knob` é usado em outros lugares e não deve mostrar o botão).
 */
export type MidiLearnLookup = (key: string) => MidiLearnControl | null;

export const MidiLearnContext = createContext<MidiLearnLookup | null>(null);

interface MidiLearnProviderProps {
  layerId: string;
  params: EngineParameter[];
  mappings?: ConcertMapping[];
  onLearnMapping?: (source: MidiBinding, parameterId: string) => void;
  onClearMapping?: (parameterId: string) => void;
  children: React.ReactNode;
}

/**
 * MIDI learn dos instrumentos nativos: arma um controle, o próximo CC vira o
 * mapping do patch. Um CC por parâmetro (reaprender substitui) e Esc cancela
 * o "ouvindo" sem apagar mapeamentos existentes.
 */
export const MidiLearnProvider: React.FC<MidiLearnProviderProps> = ({
  layerId,
  params,
  mappings = [],
  onLearnMapping,
  onClearMapping,
  children,
}) => {
  const { subscribeMidiLearn } = useAppContext();
  /** Índice do parâmetro armado (null = ninguém ouvindo). */
  const [armed, setArmed] = useState<number | null>(null);

  const indexOf = useCallback((key: string): number | null => {
    const byName = params.find((param) => param.name === key);
    if (byName) return byName.index;
    const byLabel = params.find((param) => param.label === key);
    return byLabel ? byLabel.index : null;
  }, [params]);

  const mappingOf = useCallback((index: number): ConcertMapping | undefined =>
    mappings.find((mapping) =>
      mapping.parameterId === String(index)
      && mapping.source.type === 'cc'
      && mapping.paramSlot === undefined
      && mapping.paramOwner === layerId
    ), [mappings, layerId]);

  useEffect(() => {
    if (armed === null) return undefined;
    const unsubscribe = subscribeMidiLearn((event) => {
      if (event.kind !== 'cc') return;
      onLearnMapping?.(
        { type: 'cc', channel: event.channel, controllerNumber: event.number },
        String(armed)
      );
      setArmed(null);
    });
    return unsubscribe;
  }, [armed, onLearnMapping, subscribeMidiLearn]);

  // Esc cancela o aprendizado. Em captura para não fechar a janela do instrumento.
  useEffect(() => {
    if (armed === null) return undefined;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopImmediatePropagation();
      setArmed(null);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [armed]);

  const lookup = useMemo<MidiLearnLookup>(() => (key) => {
    const index = indexOf(key);
    if (index === null) return null;
    const mapping = mappingOf(index);
    return {
      armed: armed === index,
      mapping,
      arm: () => setArmed(index),
      cancel: () => setArmed((current) => (current === index ? null : current)),
      clear: () => onClearMapping?.(String(index)),
    };
  }, [armed, indexOf, mappingOf, onClearMapping]);

  return <MidiLearnContext.Provider value={lookup}>{children}</MidiLearnContext.Provider>;
};
