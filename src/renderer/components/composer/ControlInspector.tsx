import { NumberField } from '../ui/NumberField';
import { externalCcParameterName } from '@shared/external-midi';
import { EditableValue } from '../ui/EditableValue';
import { passesMidiThru } from '../../../shared/pedal-cc';
import React, { useEffect, useMemo, useState } from 'react';
import type { BusSettings, Preset, UiElement, VstPluginInfo } from '@shared/types';
import { MAX_AUX_BUSES, SEND_OFF_DB } from '@shared/types';
import { useAppContext } from '../../context/AppContext';
import type { RawMidiEvent } from '../../services/WebMidiService';
import { armParameterLearn } from '../../services/parameter-learn';
import { noteName } from './elementFactory';
import { stompDefinition } from '@shared/collection-layouts';

interface ControlInspectorProps {
  /** Layout: hardware/MIDI e aparência. Edit: mapeamento. All: editor legado. */
  mode: 'layout' | 'edit' | 'all';
  element: UiElement | null;
  draft: Preset;
  scannedPlugins: VstPluginInfo[];
  onUpdate: (id: string, patch: Partial<UiElement>) => void;
  onRemove: (id: string) => void;
  /** Remove todos os elementos do grupo (quando o controle pertence a um). */
  onRemoveGroup?: (groupId: string) => void;
  onDuplicate: (id: string) => void;
  onBringFront: (id: string) => void;
  onSendBack: (id: string) => void;
  /** Níveis de send do Master do Patch neste patch (Aux 1..4, em dB). */
  patchSends?: number[];
  /** Altera o nível do send do Master do Patch para um Aux (grava no patch). */
  onSetPatchSend?: (aux: number, levelDb: number) => void;
  /** Aux do concert, para listar os efeitos dos sends como alvos de parâmetro. */
  auxBuses?: BusSettings[];
}

const classInput =
  'w-full rounded border border-slate-700 bg-slate-950 px-2 py-1.5 text-xs text-slate-100 outline-none focus:border-amber-400';
const classLabel = 'block text-[11px] text-slate-400';
const classTitle = 'text-[11px] font-semibold uppercase tracking-wider text-slate-400';

type BindingType = 'none' | 'cc' | 'note' | 'pc' | 'pitch' | 'aftertouch';

function currentBindingType(element: UiElement): BindingType {
  const type = element.midiCommand?.type;
  return type === 'cc' || type === 'note' || type === 'pc' || type === 'pitch' || type === 'aftertouch'
    ? type
    : 'none';
}

export const ControlInspector: React.FC<ControlInspectorProps> = ({
  mode,
  element,
  draft,
  scannedPlugins,
  onUpdate,
  onRemove,
  onRemoveGroup,
  onDuplicate,
  onBringFront,
  onSendBack,
  patchSends,
  onSetPatchSend,
  auxBuses = [],
}) => {
  const { midiDevices, listMidiDevices, subscribeMidiLearn, getVstParameters } = useAppContext();
  const [learning, setLearning] = useState(false);

  useEffect(() => {
    void listMidiDevices();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (mode === 'edit' || !learning || !element) return;
    const apply = (evt: RawMidiEvent) => {
      if (evt.kind === 'note' && evt.value === 0) return;
      if (evt.kind === 'note') {
        onUpdate(element.id, {
          midiCommand: { type: 'note', channel: evt.channel, controllerNumber: evt.number },
          noteNumber: evt.number,
          velocity: Math.max(1, evt.value),
        });
      } else if (evt.kind === 'cc') {
        onUpdate(element.id, {
          midiCommand: { type: 'cc', channel: evt.channel, controllerNumber: evt.number, min: 0, max: 127 },
        });
      } else if (evt.kind === 'pc') {
        onUpdate(element.id, {
          midiCommand: { type: 'pc', channel: evt.channel, programNumber: evt.number },
        });
      } else if (evt.kind === 'pitch') {
        onUpdate(element.id, {
          midiCommand: { type: 'pitch', channel: evt.channel },
        });
      } else {
        onUpdate(element.id, {
          midiCommand: { type: 'aftertouch', channel: evt.channel, controllerNumber: evt.number },
        });
      }
      setLearning(false);
    };
    const unsubscribe = subscribeMidiLearn(apply);
    const timer = window.setTimeout(() => setLearning(false), 15000);
    return () => {
      unsubscribe();
      window.clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, learning, element?.id]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (mode === 'edit' || !element) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest('input,textarea,select')) return;
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'l') {
        event.preventDefault();
        setLearning((value) => !value);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mode, element?.id]);

  /** Alvos de parâmetro disponíveis: Master do Patch, Aux e layers (instrumento e inserts). */
  const paramTargets = useMemo(() => {
    const targets: Array<{ key: string; label: string; owner: string; slot?: number; path: string }> = [];
    const push = (owner: string, slot: number | undefined, path: string, label: string) => {
      targets.push({ key: `${owner}|${slot ?? ''}`, label, owner, slot, path });
    };
    for (const insert of [...(draft.master?.inserts ?? [])].sort((a, b) => a.slot - b.slot)) {
      push('patch', insert.slot, insert.path, `Master do Patch — ${insert.name}`);
    }
    auxBuses.forEach((bus, index) => {
      for (const insert of [...(bus.inserts ?? [])].sort((a, b) => a.slot - b.slot)) {
        push(`aux${index + 1}`, insert.slot, insert.path, `Aux ${index + 1} — ${insert.name}`);
      }
    });
    (draft.plugins ?? []).forEach((assignment, index) => {
      const layerId = assignment.layerId ?? `${draft.id}:layer:${index}`;
      push(
        layerId,
        undefined,
        assignment.path,
        assignment.externalMidi ? `${assignment.name} (MIDI externo)` : `${assignment.name} (instrumento)`
      );
      for (const insert of [...(assignment.inserts ?? [])].sort((a, b) => a.slot - b.slot)) {
        push(layerId, insert.slot, insert.path, `${assignment.name} — ${insert.name}`);
      }
    });
    return targets;
  }, [draft, auxBuses]);

  const legacyTarget = paramTargets.find((target) => target.path === element?.pluginPath);
  const effectiveOwner = element?.paramOwner ?? legacyTarget?.owner;
  const effectiveSlot = element?.paramOwner ? element?.paramSlot : legacyTarget?.slot;
  const currentTargetKey = effectiveOwner !== undefined
    ? `${effectiveOwner}|${effectiveSlot ?? ''}`
    : '';
  const [parameters, setParameters] = useState<{ id: string; name: string }[]>([]);
  const [loadingParameters, setLoadingParameters] = useState(false);

  const externalTimbre = effectiveSlot === undefined
    ? (draft.plugins ?? []).find((assignment) => assignment.layerId === effectiveOwner && assignment.externalMidi)
    : undefined;
  const externalOwner = externalTimbre !== undefined;
  const externalTimbreChannel = externalTimbre?.externalMidi?.channel ?? 0;

  useEffect(() => {
    if (!effectiveOwner) {
      setParameters([]);
      return;
    }
    if (externalOwner) {
      // Timbre MIDI externo: os parâmetros são os 128 CCs do aparelho.
      setParameters(Array.from({ length: 128 }, (_, cc) => ({ id: String(cc), name: externalCcParameterName(cc) })));
      setLoadingParameters(false);
      return;
    }
    let cancelled = false;
    setLoadingParameters(true);
    void getVstParameters(effectiveOwner, effectiveSlot)
      .then((list) => {
        if (cancelled) return;
        setParameters(list.map((parameter) => ({ id: String(parameter.index), name: parameter.name })));
      })
      .finally(() => {
        if (!cancelled) setLoadingParameters(false);
      });
    return () => { cancelled = true; };
  }, [effectiveOwner, effectiveSlot, externalOwner, getVstParameters]);

  if (!element) {
    return (
      <div className="rounded border border-slate-800 p-3 text-[11px] leading-relaxed text-slate-500">
        <span className="font-semibold text-slate-400">Screen Control Inspector</span>
        <br />
        Selecione um controle no canvas para ver Hardware Input, aparência e mapeamentos.
      </div>
    );
  }

  const showLayout = mode !== 'edit';
  const showMapping = mode !== 'layout' && element.type !== 'playback' && element.type !== 'audio-input';
  const groupSize = element.groupId
    ? (draft?.layout?.elements ?? []).filter((candidate) => candidate.groupId === element.groupId).length
    : 0;
  const bindingType = currentBindingType(element);
  const inputs = midiDevices.filter((d) => d.type === 'input');
  const bindingNumber =
    bindingType === 'pc'
      ? element.midiCommand?.programNumber ?? ''
      : element.midiCommand?.controllerNumber ?? '';
  /** Controles contínuos podem ser ligados a um send do Master do Patch. */
  const isSendControl = element.type === 'knob' || element.type === 'fader' || element.type === 'slider';
  const sendLevel = patchSends?.[(element.patchSendAux ?? 1) - 1] ?? SEND_OFF_DB;

  const setBindingType = (next: BindingType) => {
    if (next === 'none') {
      onUpdate(element.id, { midiCommand: undefined });
      return;
    }
    if (next === 'cc') {
      onUpdate(element.id, {
        midiCommand: { type: 'cc', channel: draft.midiChannel, controllerNumber: element.midiCommand?.controllerNumber ?? 1, min: 0, max: 127 },
      });
    } else if (next === 'note') {
      const note = element.noteNumber ?? element.midiCommand?.controllerNumber ?? 60;
      onUpdate(element.id, {
        midiCommand: { type: 'note', channel: draft.midiChannel, controllerNumber: note },
        noteNumber: note,
      });
    } else if (next === 'pc') {
      onUpdate(element.id, {
        midiCommand: { type: 'pc', channel: draft.midiChannel, programNumber: draft.programNumber },
      });
    } else if (next === 'pitch') {
      onUpdate(element.id, {
        midiCommand: { type: 'pitch', channel: draft.midiChannel },
      });
    } else if (next === 'aftertouch') {
      onUpdate(element.id, {
        midiCommand: { type: 'aftertouch', channel: draft.midiChannel, controllerNumber: 0 },
      });
    }
  };

  const setBindingChannel = (channel1to16: number) => {
    const channel = Math.max(0, Math.min(15, channel1to16 - 1));
    if (element.midiCommand) {
      onUpdate(element.id, { midiCommand: { ...element.midiCommand, channel } });
    }
  };

  const setBindingNumber = (raw: string) => {
    if (raw === '') return;
    const number = Math.max(0, Math.min(127, Number(raw) || 0));
    if (bindingType === 'cc') {
      onUpdate(element.id, { midiCommand: { ...(element.midiCommand as object), type: 'cc', channel: draft.midiChannel, controllerNumber: number, min: 0, max: 127 } as UiElement['midiCommand'] });
    } else if (bindingType === 'note') {
      onUpdate(element.id, {
        midiCommand: { ...(element.midiCommand as object), type: 'note', channel: draft.midiChannel, controllerNumber: number } as UiElement['midiCommand'],
        noteNumber: number,
      });
    } else if (bindingType === 'pc') {
      onUpdate(element.id, {
        midiCommand: { ...(element.midiCommand as object), type: 'pc', channel: draft.midiChannel, programNumber: number } as UiElement['midiCommand'],
      });
    } else if (bindingType === 'aftertouch') {
      onUpdate(element.id, {
        midiCommand: { ...(element.midiCommand as object), type: 'aftertouch', channel: draft.midiChannel, controllerNumber: number } as UiElement['midiCommand'],
      });
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className={classTitle}>{mode === 'edit' ? 'Mapeamento do controle' : 'Screen Control Inspector'}</h2>
          {mode === 'edit' && (
            <p className="mt-1 text-[11px] text-slate-500">
              {element.label} · {element.type}. Aparência e atribuição MIDI ficam no Layout.
            </p>
          )}
        </div>
        {mode !== 'edit' && (
          <div className="flex items-center gap-2">
            {groupSize > 1 && onRemoveGroup && element.groupId && (
              <button
                className="text-[11px] text-amber-300 hover:text-amber-200"
                title="Remover todos os controles deste grupo (Shift+Delete)"
                onClick={() => {
                  if (confirm(`Remover o grupo com ${groupSize} controles?`)) {
                    onRemoveGroup(element.groupId as string);
                  }
                }}
              >
                Remover grupo ({groupSize})
              </button>
            )}
            <button className="text-[11px] text-red-300 hover:text-red-200" onClick={() => onRemove(element.id)}>
              {groupSize > 1 ? 'Remover elemento' : 'Remover'}
            </button>
          </div>
        )}
      </div>

      {showLayout && (
      <section className="space-y-2">
        <h3 className={classTitle}>{element.type === 'midi-activity' ? 'Monitor MIDI' : 'Hardware Input'}</h3>
        {element.type === 'midi-activity' && (
          <p className="text-[11px] leading-relaxed text-slate-400">
            Pisca com qualquer mensagem de <strong>entrada</strong>. Com <strong>Type: Unassigned</strong> mostra
            todas; escolha Type/Channel/Number para filtrar uma mensagem específica.
          </p>
        )}
        {element.type !== 'midi-activity' && (
          <>
            <button
              onClick={() => setLearning((v) => !v)}
              className={`w-full rounded border px-2 py-1.5 text-xs font-semibold ${
                learning
                  ? 'animate-pulse border-amber-300 bg-amber-300/15 text-amber-200'
                  : 'border-slate-600 bg-slate-800 text-slate-200 hover:border-amber-300'
              }`}
              title="Toque um controle físico para vincular"
            >
              {learning ? 'Aprender… toque um controle' : 'Assign (MIDI Learn)'}
            </button>
            <label className={classLabel}>MIDI Port
              <select
                className={`${classInput} mt-1`}
                value={element.midiPort ?? ''}
                onChange={(event) => onUpdate(element.id, { midiPort: event.target.value || undefined })}
              >
                <option value="">Qualquer entrada</option>
                {inputs.map((d) => (
                  <option key={d.id} value={d.id}>{d.name}</option>
                ))}
              </select>
            </label>
          </>
        )}
        <div className="grid grid-cols-2 gap-2">
          <label className={classLabel}>Channel
            <select
              className={`${classInput} mt-1`}
              value={(element.midiCommand?.channel ?? draft.midiChannel) + 1}
              onChange={(event) => setBindingChannel(Number(event.target.value))}
              title="Escolha o Type antes para vincular o canal"
            >
              {Array.from({ length: 16 }, (_, i) => (
                <option key={i + 1} value={i + 1}>{i + 1}</option>
              ))}
            </select>
          </label>
          <label className={classLabel}>Type
            <select
              className={`${classInput} mt-1`}
              value={bindingType}
              onChange={(event) => setBindingType(event.target.value as BindingType)}
            >
              <option value="none">Unassigned</option>
              <option value="cc">Control Change</option>
              <option value="note">Note On/Off</option>
              <option value="pc">Program Change</option>
              <option value="pitch">Pitch Bend</option>
              <option value="aftertouch">Aftertouch</option>
            </select>
          </label>
        </div>
        <label className={classLabel}>Number
          <input
            className={`${classInput} mt-1`}
            type="number"
            min={0}
            max={127}
            value={bindingNumber}
            disabled={bindingType === 'none' || bindingType === 'pitch'}
            onChange={(event) => setBindingNumber(event.target.value)}
          />
        </label>
        {bindingType === 'note' && typeof bindingNumber === 'number' && (
          <p className="text-[11px] text-slate-500">Nota: {noteName(bindingNumber)} · velocity {element.velocity ?? 100}</p>
        )}
        {element.type !== 'midi-activity' && (
          <>
            <label className="flex items-center gap-2 text-[11px] text-slate-400">
              <input
                type="checkbox"
                className="accent-amber-300"
                checked={passesMidiThru(element)}
                onChange={(event) => onUpdate(element.id, { midiThru: event.target.checked })}
              />
              Pass thru (MIDI Thru) — desmarque para Don’t pass thru
            </label>
            <label className={classLabel}>Respond to Hardware Move
              <select
                className={`${classInput} mt-1`}
                value={element.respondToHardwareMove ?? 'jump'}
                onChange={(event) => onUpdate(element.id, {
                  respondToHardwareMove: event.target.value as UiElement['respondToHardwareMove'],
                })}
              >
                <option value="jump">Jump</option>
                <option value="pickup">Pickup</option>
                <option value="relative">Relative</option>
              </select>
            </label>
          </>
        )}
      </section>
      )}

      {isSendControl && (
      <section className="space-y-2">
        <h3 className={classTitle}>Send do Master do Patch</h3>
        <label className={classLabel}>Destino
          <select
            className={`${classInput} mt-1`}
            value={element.patchSendAux ?? ''}
            onChange={(event) => onUpdate(element.id, {
              patchSendAux: event.target.value === '' ? undefined : Number(event.target.value),
            })}
          >
            <option value="">Nenhum (não é send)</option>
            {Array.from({ length: MAX_AUX_BUSES }, (_, index) => (
              <option key={index + 1} value={index + 1}>Aux {index + 1}</option>
            ))}
          </select>
        </label>
        {element.patchSendAux !== undefined && (
          <>
            <label className={classLabel}>
              Nível do send
              <EditableValue
                className="float-right"
                style={{ color: '#C6C6CB' }}
                ariaLabel="Nível do send"
                display={sendLevel <= SEND_OFF_DB ? '−∞' : `${sendLevel.toFixed(1)} dB`}
                editText={sendLevel <= SEND_OFF_DB ? String(SEND_OFF_DB) : sendLevel.toFixed(1)}
              />
              <input
                className="mt-1 w-full"
                type="range"
                min={SEND_OFF_DB}
                max={6}
                step={0.5}
                value={sendLevel}
                data-default={0}
                disabled={!onSetPatchSend}
                onChange={(event) => onSetPatchSend?.(element.patchSendAux as number, Number(event.target.value))}
                style={{ accentColor: '#FF9F0A' }}
              />
            </label>
            <p className="text-[11px] leading-relaxed text-slate-500">
              Este controle envia o Master do Patch para o Aux escolhido. O efeito (reverb, delay…) fica no
              channel strip do Aux, na aba <strong>Aux 1–4</strong> do painel Layers.
            </p>
            {!onSetPatchSend && (
              <p className="text-[11px] text-slate-500">Edite um patch para alterar o nível do send.</p>
            )}
          </>
        )}
      </section>
      )}

      {element.type === 'pedal' && element.pedalKind === 'stomp' && (
      <section className="space-y-2">
        <h3 className={classTitle}>Pedal de efeito</h3>
        <label className={classLabel}>Efeito (insert)
          <select
            className={`${classInput} mt-1`}
            value={element.stompOwner ? `${element.stompOwner}|${element.stompSlot ?? ''}` : ''}
            onChange={(event) => {
              const target = paramTargets.find((item) => item.key === event.target.value);
              if (!target) {
                onUpdate(element.id, {
                  stompOwner: undefined,
                  stompSlot: undefined,
                  stompParams: undefined,
                });
                return;
              }
              const definition = stompDefinition(target.path, target.label);
              onUpdate(element.id, {
                stompOwner: target.owner,
                stompSlot: target.slot,
                stompParams: definition.params,
                label: definition.label || element.label,
              });
            }}
          >
            <option value="">Nenhum</option>
            {paramTargets
              .filter((target) => target.slot !== undefined)
              .map((target) => (
                <option key={target.key} value={target.key}>{target.label}</option>
              ))}
          </select>
        </label>
        <p className="text-[11px] leading-relaxed text-slate-500">
          O footswitch liga/desliga esse insert. Os knobs vêm do catálogo do efeito (Drive/Tone,
          Gain/Presence…). Adicione o efeito nos inserts do Master do Patch ou do layer primeiro.
        </p>
      </section>
      )}

      {showMapping && (
      <section className="space-y-2">
        <h3 className={classTitle}>Parâmetro de plugin</h3>
        <label className={classLabel}>Plugin / efeito
          <select
            className={`${classInput} mt-1`}
            value={currentTargetKey}
            onChange={(event) => {
              const key = event.target.value;
              if (!key) {
                onUpdate(element.id, {
                  paramOwner: undefined,
                  paramSlot: undefined,
                  pluginPath: undefined,
                  pluginId: undefined,
                  parameterId: undefined,
                });
                return;
              }
              const target = paramTargets.find((item) => item.key === key);
              if (!target) return;
              onUpdate(element.id, {
                paramOwner: target.owner,
                paramSlot: target.slot,
                pluginPath: target.path,
                pluginId: undefined,
                parameterId: undefined,
              });
            }}
          >
            <option value="">Nenhum</option>
            {paramTargets.length === 0 && (
              <option value="" disabled>Carregue um instrumento ou efeito primeiro</option>
            )}
            {paramTargets.map((target) => (
              <option key={target.key} value={target.key}>{target.label}</option>
            ))}
          </select>
        </label>
        {effectiveOwner && (
          <label className={classLabel}>Parâmetro
            <select
              className={`${classInput} mt-1`}
              value={element.parameterId ?? ''}
              onChange={(event) => onUpdate(element.id, {
                parameterId: event.target.value || undefined,
                ...(element.paramOwner ? {} : { paramOwner: effectiveOwner, paramSlot: effectiveSlot }),
              })}
            >
              <option value="">
                {loadingParameters
                  ? 'Carregando…'
                  : parameters.length === 0
                    ? 'Nenhum parâmetro (plugin carregado?)'
                    : 'Selecione parâmetro'}
              </option>
              {parameters.map((parameter) => (
                <option key={parameter.id} value={parameter.id}>{parameter.name}</option>
              ))}
            </select>
          </label>
        )}
        {externalOwner && element.parameterId && (
          <label className={classLabel}>Canal MIDI do CC
            <select
              className={`${classInput} mt-1`}
              value={element.externalChannel ?? ''}
              onChange={(event) => onUpdate(element.id, {
                externalChannel: event.target.value === '' ? undefined : Number(event.target.value),
              })}
            >
              <option value="">Do timbre ({externalTimbreChannel + 1})</option>
              {Array.from({ length: 16 }, (_, channel) => (
                <option key={channel} value={channel}>Canal {channel + 1}</option>
              ))}
            </select>
          </label>
        )}
        {effectiveOwner && element.parameterId && (
          <div className="grid grid-cols-2 gap-2">
            <label className={classLabel}>Mínimo (%)
              <NumberField
                className={`${classInput} mt-1`}
                min={0}
                max={100}
                value={Math.round((element.mappingMin ?? 0) * 100)}
                onCommit={(value) => onUpdate(element.id, {
                  mappingMin: Math.max(0, Math.min(100, value || 0)) / 100,
                })}
              />
            </label>
            <label className={classLabel}>Máximo (%)
              <NumberField
                className={`${classInput} mt-1`}
                min={0}
                max={100}
                value={Math.round((element.mappingMax ?? 1) * 100)}
                onCommit={(value) => onUpdate(element.id, {
                  mappingMax: Math.max(0, Math.min(100, value || 0)) / 100,
                })}
              />
            </label>
          </div>
        )}
        {!element.paramOwner && (
          <button
            className="w-full rounded border border-slate-600 bg-slate-800 px-2 py-1.5 text-xs font-semibold text-slate-200 hover:border-amber-300"
            onClick={() => armParameterLearn(element.id)}
            title="Depois clique no parâmetro do instrumento no channel strip"
          >
            Aprender parâmetro (clique no channel strip)
          </button>
        )}
        <p className="text-[11px] leading-relaxed text-slate-500">
          O knob envia o valor para este parâmetro. O alvo fica salvo por patch.
        </p>
      </section>
      )}

      {showLayout && (
      <>
      <section className="space-y-2">
        <h3 className={classTitle}>Settings</h3>
        <label className={classLabel}>Name
          <input
            className={`${classInput} mt-1`}
            value={element.label}
            onChange={(event) => onUpdate(element.id, { label: event.target.value })}
          />
        </label>
        <label className={classLabel}>Seção do palco
          <select
            className={`${classInput} mt-1`}
            value={element.section ?? ''}
            onChange={(event) => onUpdate(element.id, { section: (event.target.value || undefined) as UiElement['section'] })}
          >
            <option value="">Livre (canvas)</option>
            <option value="instrument">Instrument</option>
            <option value="effects">Effects</option>
            <option value="tone">Tone</option>
            <option value="output">Output</option>
          </select>
        </label>
        <div className="grid grid-cols-2 gap-2">
          <label className={classLabel}>Largura
            <NumberField
              className={`${classInput} mt-1`}
              min={32}
              value={element.width}
              onCommit={(value) => onUpdate(element.id, { width: Math.max(32, value || 32) })}
            />
          </label>
          <label className={classLabel}>Altura
            <NumberField
              className={`${classInput} mt-1`}
              min={24}
              value={element.height}
              onCommit={(value) => onUpdate(element.id, { height: Math.max(24, value || 24) })}
            />
          </label>
        </div>
      </section>

      {element.type === 'drawbar' && (
        <section className="space-y-2">
          <h3 className={classTitle}>Drawbar</h3>
          <label className={classLabel}>Valor padrão (0–8)
            <NumberField
              className={`${classInput} mt-1`}
              min={element.minValue ?? 0}
              max={element.maxValue ?? 8}
              value={Math.round(element.value ?? 0)}
              onCommit={(value) => onUpdate(element.id, {
                value: Math.max(element.minValue ?? 0, Math.min(element.maxValue ?? 8, value || 0)),
              })}
            />
          </label>
          <p className="text-[11px] text-slate-500">
            O valor visual é o padrão do Layout; o som do órgão fica salvo no estado do plugin de cada patch.
          </p>
        </section>
      )}

      <section className="space-y-2">
        <h3 className={classTitle}>Appearance</h3>
        <label className={classLabel}>Color
          <span className="mt-1 flex items-center gap-2">
            <input
              type="color"
              value={/^#[0-9a-fA-F]{6}$/.test(element.color) ? element.color : '#d1ae37'}
              onChange={(event) => onUpdate(element.id, { color: event.target.value })}
              className="h-7 w-12 cursor-pointer rounded border border-slate-700 bg-slate-950"
            />
            <span className="text-[11px] text-slate-500">{element.color}</span>
          </span>
        </label>
      </section>

      <section className="space-y-2">
        <h3 className={classTitle}>Text Labels</h3>
        <label className={classLabel}>Display
          <select
            className={`${classInput} mt-1`}
            value={element.labelDisplay ?? 'name'}
            onChange={(event) => onUpdate(element.id, { labelDisplay: event.target.value as UiElement['labelDisplay'] })}
          >
            <option value="name">Nome</option>
            <option value="value">Valor</option>
            <option value="both">Nome + valor</option>
          </select>
        </label>
      </section>

      {showLayout && element.type === 'keyboard' && (
        <section className="space-y-2">
          <h3 className={classTitle}>Teclado</h3>
          <div className="grid grid-cols-2 gap-2">
            <label className={classLabel}>Channel
              <select
                className={`${classInput} mt-1`}
                value={(element.keyboardChannel ?? draft.midiChannel) + 1}
                onChange={(event) =>
                  onUpdate(element.id, { keyboardChannel: Math.max(0, Math.min(15, Number(event.target.value) - 1)) })
                }
              >
                {Array.from({ length: 16 }, (_, i) => (
                  <option key={i + 1} value={i + 1}>{i + 1}</option>
                ))}
              </select>
            </label>
            <label className={classLabel}>Velocity
              <NumberField
                className={`${classInput} mt-1`}
                min={1}
                max={127}
                value={element.velocity ?? 100}
                onCommit={(value) => onUpdate(element.id, { velocity: Math.max(1, Math.min(127, value || 100)) })}
              />
            </label>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <label className={classLabel}>Nota grave
              <NumberField
                className={`${classInput} mt-1`}
                min={0}
                max={127}
                value={element.keyboardLow ?? 36}
                onCommit={(value) => {
                  const low = Math.max(0, Math.min(127, value || 0));
                  onUpdate(element.id, { keyboardLow: Math.min(low, (element.keyboardHigh ?? 84) - 1) });
                }}
              />
            </label>
            <label className={classLabel}>Nota aguda
              <NumberField
                className={`${classInput} mt-1`}
                min={0}
                max={127}
                value={element.keyboardHigh ?? 84}
                onCommit={(value) => {
                  const high = Math.max(0, Math.min(127, value || 0));
                  onUpdate(element.id, { keyboardHigh: Math.max(high, (element.keyboardLow ?? 36) + 1) });
                }}
              />
            </label>
          </div>
          <p className="text-[11px] text-slate-500">
            Faixa: {noteName(element.keyboardLow ?? 36)} – {noteName(element.keyboardHigh ?? 84)}
          </p>
          <label className="flex items-center gap-2 text-[11px] text-slate-400">
            <input
              type="checkbox"
              className="accent-amber-300"
              checked={element.keyboardSplit !== null && element.keyboardSplit !== undefined}
              onChange={(event) =>
                onUpdate(element.id, { keyboardSplit: event.target.checked ? 60 : null })
              }
            />
            Split de layers
          </label>
          {element.keyboardSplit !== null && element.keyboardSplit !== undefined && (
            <>
              <label className={classLabel}>Nota do split ({noteName(element.keyboardSplit)})
                <NumberField
                  className={`${classInput} mt-1`}
                  min={0}
                  max={127}
                  value={element.keyboardSplit}
                  onCommit={(value) => onUpdate(element.id, { keyboardSplit: Math.max(0, Math.min(127, value || 60)) })}
                />
              </label>
              <div className="grid grid-cols-2 gap-2">
                <label className={classLabel}>Nome grave
                  <input
                    className={`${classInput} mt-1`}
                    value={element.keyboardLowerLabel ?? 'Lower'}
                    onChange={(event) => onUpdate(element.id, { keyboardLowerLabel: event.target.value })}
                  />
                </label>
                <label className={classLabel}>Nome agudo
                  <input
                    className={`${classInput} mt-1`}
                    value={element.keyboardUpperLabel ?? 'Upper'}
                    onChange={(event) => onUpdate(element.id, { keyboardUpperLabel: event.target.value })}
                  />
                </label>
                <label className={classLabel}>Cor grave
                  <input
                    type="color"
                    value={element.keyboardLowerColor ?? '#c9a227'}
                    onChange={(event) => onUpdate(element.id, { keyboardLowerColor: event.target.value })}
                    className="mt-1 h-7 w-full cursor-pointer rounded border border-slate-700 bg-slate-950"
                  />
                </label>
                <label className={classLabel}>Cor aguda
                  <input
                    type="color"
                    value={element.keyboardUpperColor ?? '#3fae5a'}
                    onChange={(event) => onUpdate(element.id, { keyboardUpperColor: event.target.value })}
                    className="mt-1 h-7 w-full cursor-pointer rounded border border-slate-700 bg-slate-950"
                  />
                </label>
              </div>
            </>
          )}
        </section>
      )}
      </>
      )}

      {showLayout && (
      <section className="grid grid-cols-3 gap-2">        <button className="rounded border border-slate-700 px-2 py-1.5 text-[11px] hover:bg-slate-800" onClick={() => onDuplicate(element.id)} title="Duplicar (Ctrl+D)">
          Duplicar
        </button>
        <button className="rounded border border-slate-700 px-2 py-1.5 text-[11px] hover:bg-slate-800" onClick={() => onBringFront(element.id)} title="Trazer para frente">
          Frente
        </button>
        <button className="rounded border border-slate-700 px-2 py-1.5 text-[11px] hover:bg-slate-800" onClick={() => onSendBack(element.id)} title="Enviar para trás">
          Trás
        </button>
      </section>
      )}
    </div>
  );
};
