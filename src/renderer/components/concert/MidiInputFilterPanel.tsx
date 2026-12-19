import React, { useEffect, useState } from 'react';
import type { MidiInputFilter } from '@shared/types';
import { COMMON_CCS, ccLabel, midiFilterIsEmpty } from '@shared/midi-filter';
import type { RawMidiEvent } from '../../services/WebMidiService';

interface MidiInputFilterPanelProps {
  deviceName: string;
  deviceId: string;
  filter: MidiInputFilter | undefined;
  onChange: (next: MidiInputFilter | null) => void;
  onClose: () => void;
  /** Assina mensagens MIDI brutas (para o botão "Aprender CC"). */
  subscribeMidiLearn: (listener: (event: RawMidiEvent) => void) => () => void;
}

/**
 * Filtro de entrada de um controlador: marca o que deve ser ignorado (CCs e
 * tipos de mensagem) antes de chegar aos instrumentos e ao MIDI learn.
 */
export const MidiInputFilterPanel: React.FC<MidiInputFilterPanelProps> = ({
  deviceName,
  deviceId,
  filter,
  onChange,
  onClose,
  subscribeMidiLearn,
}) => {
  const [customCc, setCustomCc] = useState('');
  const [customError, setCustomError] = useState<string | null>(null);
  const [learning, setLearning] = useState(false);

  const cc = filter?.cc ?? [];

  const commit = (patch: Partial<MidiInputFilter>) => {
    const next: MidiInputFilter = {
      device: deviceName,
      ...(deviceId ? { deviceId } : {}),
      cc: [],
      ...(filter ?? {}),
      ...patch,
    };
    next.cc = [...new Set(next.cc.map(Number).filter((value) => Number.isInteger(value) && value >= 0 && value <= 127))]
      .sort((a, b) => a - b);
    onChange(midiFilterIsEmpty(next) ? null : next);
  };

  const toggleCc = (number: number, active: boolean) => {
    const nextCc = active ? [...cc, number] : cc.filter((value) => value !== number);
    commit({ cc: nextCc });
  };

  const addCustomCc = () => {
    const raw = customCc.trim();
    const number = Number(raw);
    if (raw === '' || !Number.isInteger(number) || number < 0 || number > 127) {
      setCustomError('Digite um CC de 0 a 127.');
      return;
    }
    setCustomError(null);
    setCustomCc('');
    if (!cc.includes(number)) commit({ cc: [...cc, number] });
  };

  // "Aprender CC": o próximo Control Change que chegar vira um CC bloqueado.
  useEffect(() => {
    if (!learning) return undefined;
    const unsubscribe = subscribeMidiLearn((event) => {
      if (event.kind !== 'cc') return;
      setLearning(false);
      if (!cc.includes(event.number)) commit({ cc: [...cc, event.number] });
    });
    return unsubscribe;
  }, [learning, cc]);

  const typeToggle = (key: 'blockNotes' | 'blockPitch' | 'blockAftertouch' | 'blockProgram' | 'blockRealtime', label: string) => (
    <label className="flex items-center gap-1.5 text-[11px]" style={{ color: '#C6C6CB' }}>
      <input
        type="checkbox"
        style={{ accentColor: '#FF9F0A' }}
        checked={filter?.[key] === true}
        onChange={(event) => commit({ [key]: event.target.checked } as Partial<MidiInputFilter>)}
      />
      {label}
    </label>
  );

  return (
    <div
      role="region"
      aria-label={`Filtro de entrada de ${deviceName}`}
      className="mt-1.5 space-y-3 rounded-lg p-3"
      style={{ background: '#141416', border: '1px solid #3A3A3C' }}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold text-white">
          Filtro de entrada — {deviceName}
        </span>
        <button
          type="button"
          className="px-1 text-xs"
          style={{ color: '#9A9AA0' }}
          aria-label="Fechar filtro"
          onClick={onClose}
        >
          ✕
        </button>
      </div>

      <div>
        <div className="hw-label mb-1">Tipos de mensagem</div>
        <div className="flex flex-wrap gap-x-4 gap-y-1">
          {typeToggle('blockNotes', 'Notas')}
          {typeToggle('blockPitch', 'Pitch Bend')}
          {typeToggle('blockAftertouch', 'Aftertouch')}
          {typeToggle('blockProgram', 'Program Change')}
          {typeToggle('blockRealtime', 'Clock/Start/Stop')}
        </div>
      </div>

      <div>
        <div className="hw-label mb-1">Bloqueados ({cc.length})</div>
        {cc.length === 0 ? (
          <p className="text-[10px]" style={{ color: '#8E8E93' }}>Nenhuma mensagem bloqueada neste controlador.</p>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {cc.map((number) => (
              <button
                key={number}
                type="button"
                className="rounded px-1.5 py-0.5 text-[10px] font-semibold"
                style={{ background: 'rgba(255,159,10,0.18)', color: '#FFD79A', border: '1px solid rgba(255,159,10,0.5)' }}
                title="Clique para desbloquear"
                aria-label={`Desbloquear ${ccLabel(number)}`}
                onClick={() => toggleCc(number, false)}
              >
                {ccLabel(number)} ×
              </button>
            ))}
          </div>
        )}
      </div>

      <div>
        <div className="hw-label mb-1">Mais usados</div>
        <div className="grid grid-cols-2 gap-x-4 gap-y-1 sm:grid-cols-3">
          {COMMON_CCS.map((item) => (
            <label key={item.number} className="flex items-center gap-1.5 text-[11px]" style={{ color: '#C6C6CB' }}>
              <input
                type="checkbox"
                style={{ accentColor: '#FF9F0A' }}
                checked={cc.includes(item.number)}
                onChange={(event) => toggleCc(item.number, event.target.checked)}
              />
              <span className="truncate">
                <span className="font-semibold text-white">CC {item.number}</span> {item.label}
              </span>
            </label>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <label className="text-[10px]" style={{ color: '#9A9AA0' }}>
          Outro CC (0–127)
          <input
            type="number"
            min={0}
            max={127}
            className="hw-inset ml-2 w-16 px-2 py-1 text-xs text-slate-100"
            value={customCc}
            onChange={(event) => {
              setCustomCc(event.target.value);
              setCustomError(null);
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                addCustomCc();
              }
            }}
            aria-label="Outro CC"
          />
        </label>
        <button
          type="button"
          className="hw-squarebtn px-2.5 py-1 text-[10px]"
          style={{ color: '#EDEDEF' }}
          onClick={addCustomCc}
        >
          Adicionar
        </button>
        <button
          type="button"
          className="hw-squarebtn px-2.5 py-1 text-[10px]"
          style={learning ? { color: '#FF9F0A', borderColor: '#FF9F0A' } : { color: '#9AD1FF' }}
          aria-pressed={learning}
          title="Mova o controle defeituoso: o próximo CC que chegar será bloqueado"
          onClick={() => setLearning((value) => !value)}
        >
          {learning ? 'Aguardando CC… (mexa o controle)' : 'Aprender CC'}
        </button>
        <button
          type="button"
          className="hw-squarebtn px-2.5 py-1 text-[10px] disabled:opacity-40"
          style={{ color: '#FF8A80' }}
          disabled={!filter}
          onClick={() => onChange(null)}
        >
          Limpar tudo
        </button>
      </div>
      {customError && <p className="text-[10px]" style={{ color: '#FF8A80' }}>{customError}</p>}
      <p className="text-[10px]" style={{ color: '#8E8E93' }}>
        Mensagens bloqueadas são descartadas antes dos instrumentos e do MIDI learn. Vale só para este controlador.
      </p>
    </div>
  );
};
