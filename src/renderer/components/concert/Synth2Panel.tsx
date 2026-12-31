import React, { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type {
  ConcertMapping,
  MidiBinding,
  PresetPluginAssignment,
  VstPreset,
} from '@shared/types';
import type { EngineParameter as EngineParam } from '@shared/engine-protocol';
import { useAppContext } from '../../context/AppContext';
import { ChoiceButton, InstrumentSkinContext, Knob, NumberField } from './native-controls';
import { Synth2Modern } from './Synth2Modern';
import { SYNTH2_SECTIONS, type Synth2Control } from './synth2Params';
import { SYNTH2_CATEGORIES, synth2Category } from './synth2Categories';

interface Synth2PanelProps {
  layerId: string;
  assignment: PresetPluginAssignment;
  params: EngineParam[];
  onChange: (name: string, value: number) => void | Promise<void>;
  onRefresh: () => void | Promise<void>;
  mappings: ConcertMapping[];
  onLearnMapping?: (source: MidiBinding, parameterId: string) => void;
  onClearMapping?: (parameterId: string) => void;
  /** Nome do patch vindo do estado do instrumento (persistido no patch). */
  initialName?: string;
  /** Teclado do visual novo. */
  onNote?: (note: number, on: boolean) => void;
  activeNotes?: Set<number>;
}

const mappingLabel = (mapping: ConcertMapping): string => {
  const channel = (mapping.source.channel ?? 0) + 1;
  const number = mapping.source.controllerNumber;
  if (mapping.source.type === 'cc' && number !== undefined) return `CC ${number} · ch ${channel}`;
  if (mapping.source.type === 'note' && number !== undefined) return `Nota ${number} · ch ${channel}`;
  return mapping.source.type.toUpperCase();
};

export const Synth2Panel: React.FC<Synth2PanelProps> = ({
  layerId,
  assignment,
  params,
  onChange,
  onRefresh,
  mappings,
  onLearnMapping,
  onClearMapping,
  initialName,
  onNote,
  activeNotes,
}) => {
  const { subscribeMidiLearn } = useAppContext();
  const skin = useContext(InstrumentSkinContext);
  const [presets, setPresets] = useState<VstPreset[]>([]);
  const [presetQuery, setPresetQuery] = useState('');
  const [collection, setCollection] = useState('Todas');
  const [category, setCategory] = useState('Todas');
  const [currentName, setCurrentName] = useState(initialName || 'INIT');
  const [saveName, setSaveName] = useState('');
  const [learnIndex, setLearnIndex] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const refreshTimer = useRef<number | null>(null);

  const paramOf = (name: string): EngineParam | undefined => params.find((item) => item.name === name);
  const valueOf = (name: string): number => paramOf(name)?.value ?? 0;

  const scheduleRefresh = () => {
    if (refreshTimer.current !== null) window.clearTimeout(refreshTimer.current);
    refreshTimer.current = window.setTimeout(() => { void onRefresh(); }, 280);
  };

  useEffect(() => {
    if (initialName) setCurrentName(initialName);
  }, [initialName]);

  useEffect(() => () => {
    if (refreshTimer.current !== null) window.clearTimeout(refreshTimer.current);
  }, []);

  const refreshPresets = async () => {
    try {
      const result = await window.electronAPI.vstPresetsList();
      setPresets(result.presets.filter((preset) => preset.pluginId === 'preseter.synth2'));
    } catch {
      // A lista é informativa; o painel continua funcionando sem ela.
    }
  };

  useEffect(() => {
    void refreshPresets();
    const unsubscribe = window.electronAPI.onVstPresetsUpdated((next) => {
      setPresets(next.presets.filter((preset) => preset.pluginId === 'preseter.synth2'));
    });
    return unsubscribe;
  }, []);

  // Learn: o próximo CC vira o mapping do parâmetro armado.
  useEffect(() => {
    if (learnIndex === null) return undefined;
    const unsubscribe = subscribeMidiLearn((event) => {
      if (event.kind !== 'cc') return;
      const source: MidiBinding = {
        type: 'cc',
        channel: event.channel,
        controllerNumber: event.number,
      };
      onLearnMapping?.(source, String(learnIndex));
      setLearnIndex(null);
      setMessage(`MIDI aprendido: CC ${event.number} na ch ${event.channel + 1}`);
    });
    return unsubscribe;
  }, [learnIndex, onLearnMapping, subscribeMidiLearn]);

  // Esc cancela o "ouvindo" (não remove mapeamentos existentes).
  useEffect(() => {
    if (learnIndex === null) return undefined;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopImmediatePropagation();
      setLearnIndex(null);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [learnIndex]);

  const mappingFor = (index: number): ConcertMapping | undefined =>
    mappings.find((mapping) =>
      mapping.parameterId === String(index)
      && mapping.paramSlot === undefined
      && (mapping.paramOwner === layerId
        || (!mapping.paramOwner && mapping.pluginPath === 'preseter.synth2'))
    );

  const applyPreset = async (preset: VstPreset): Promise<boolean> => {
    if (busy) return false;
    setBusy(true);
    setMessage(`Aplicando “${preset.name}”…`);
    try {
      const applied = await window.electronAPI.vstPresetApply(preset.id, layerId);
      if (!applied) throw new Error('O motor não aplicou o patch.');
      setCurrentName(preset.name);
      setSaveName(preset.name);
      await onRefresh();
      setMessage(`Patch “${preset.name}” carregado.`);
      return true;
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Falha ao aplicar o patch.');
      return false;
    } finally {
      setBusy(false);
    }
  };

  const savePreset = async () => {
    if (busy) return;
    const name = saveName.trim() || (currentName === 'INIT' ? 'Meu patch' : currentName);
    setBusy(true);
    setMessage('Salvando .sy1…');
    try {
      const preset = await window.electronAPI.vstPresetSaveSnapshot({ layerId, name });
      if (!preset) throw new Error('Não foi possível gravar o patch.');
      setCurrentName(preset.name);
      setSaveName(preset.name);
      await refreshPresets();
      setMessage(`Patch “${preset.name}” salvo em Meus presets.`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Falha ao salvar o patch.');
    } finally {
      setBusy(false);
    }
  };

  const importPreset = async () => {
    if (busy) return;
    setBusy(true);
    setMessage('Escolha um arquivo .sy1…');
    try {
      const result = await window.electronAPI.vstPresetImport({ layerId });
      if (result.canceled || !result.preset) {
        setMessage(null);
      } else {
        await applyPreset(result.preset);
        setMessage(`Patch “${result.preset.name}” importado.`);
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Falha ao importar o patch.');
    } finally {
      setBusy(false);
    }
  };

  const exportPreset = async () => {
    if (busy) return;
    setBusy(true);
    setMessage('Escolha onde salvar o .sy1…');
    try {
      const result = await window.electronAPI.vstPresetExport({
        layerId,
        name: currentName === 'INIT' ? 'Patch' : currentName,
      });
      setMessage(result.canceled ? null : 'Patch exportado.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Falha ao exportar o patch.');
    } finally {
      setBusy(false);
    }
  };

  const initPatch = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await window.electronAPI.vstSetProgram(layerId, 0);
      setCurrentName('INIT');
      setSaveName('');
      await onRefresh();
      setMessage('Patch INIT aplicado.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Falha ao aplicar o INIT.');
    } finally {
      setBusy(false);
    }
  };

  const addFolder = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const result = await window.electronAPI.vstPresetsAddSynth2Folder();
      if (!result.canceled && result.presets) {
        setPresets(result.presets.presets.filter((preset) => preset.pluginId === 'preseter.synth2'));
        setMessage('Pasta de patches adicionada.');
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Falha ao adicionar a pasta.');
    } finally {
      setBusy(false);
    }
  };

  const toggleFavorite = async (preset: VstPreset) => {
    try {
      await window.electronAPI.vstPresetUpdate(preset.id, { favorite: !preset.favorite });
      await refreshPresets();
    } catch {
      // Favorito é só conveniência.
    }
  };

  const collections = useMemo(() => {
    const values = new Set(presets.map((preset) => preset.collection || 'Patches'));
    return ['Todas', ...[...values].sort((a, b) => a.localeCompare(b))];
  }, [presets]);

  useEffect(() => {
    if (!collections.includes(collection)) setCollection('Todas');
  }, [collections, collection]);

  useEffect(() => {
    if (category === 'Todas') return;
    const exists = category === 'Favoritos'
      ? presets.some((preset) => preset.favorite)
      : presets.some((preset) => synth2Category(preset.name) === category);
    if (!exists) setCategory('Todas');
  }, [presets, category]);

  const inCollection = useMemo(
    () => presets.filter((preset) => collection === 'Todas' || (preset.collection || 'Patches') === collection),
    [presets, collection],
  );

  const categoryCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const preset of inCollection) {
      const key = synth2Category(preset.name);
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return counts;
  }, [inCollection]);

  const visiblePresets = useMemo(() => {
    const term = presetQuery.trim().toLowerCase();
    return inCollection
      .filter((preset) => category === 'Todas'
        || (category === 'Favoritos' ? preset.favorite : synth2Category(preset.name) === category))
      .filter((preset) => !term || `${preset.name} ${synth2Category(preset.name)} ${preset.collection ?? ''}`.toLowerCase().includes(term))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [inCollection, category, presetQuery]);

  /** Lista agrupada: favoritos no topo, depois uma seção por categoria. */
  const presetGroups = useMemo(() => {
    if (category !== 'Todas') return [{ title: null as string | null, items: visiblePresets }];
    const groups: { title: string | null; items: VstPreset[] }[] = [];
    const favorites = visiblePresets.filter((preset) => preset.favorite);
    if (favorites.length > 0) groups.push({ title: '★ Favoritos', items: favorites });
    for (const name of SYNTH2_CATEGORIES) {
      const items = visiblePresets.filter((preset) => synth2Category(preset.name) === name);
      if (items.length > 0) groups.push({ title: name, items });
    }
    return groups;
  }, [visiblePresets, category]);

  /** Ordem dos botões ◀ ▶: a mesma da lista (por categoria), sem repetir favoritos. */
  const navOrder = useMemo(() => {
    const seen = new Set<string>();
    const order: VstPreset[] = [];
    for (const group of presetGroups) {
      if (group.title === '★ Favoritos') continue;
      for (const preset of group.items) {
        if (seen.has(preset.id)) continue;
        seen.add(preset.id);
        order.push(preset);
      }
    }
    return order.length > 0 ? order : visiblePresets;
  }, [presetGroups, visiblePresets]);

  const stepPreset = (delta: number) => {
    if (busy || navOrder.length === 0) return;
    const current = navOrder.findIndex((preset) => preset.name === currentName);
    const next = current < 0
      ? (delta > 0 ? 0 : navOrder.length - 1)
      : (current + delta + navOrder.length) % navOrder.length;
    void applyPreset(navOrder[next]);
  };

  /** ↑ ↓ na lista (ou na busca) trocam de patch sem mudar o patch do concert. */
  const onListKeyDown = (event: React.KeyboardEvent) => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    event.preventDefault();
    event.stopPropagation();
    stepPreset(event.key === 'ArrowDown' ? 1 : -1);
  };

  const listRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const row = listRef.current?.querySelector<HTMLElement>('[data-current-patch="true"]');
    row?.scrollIntoView?.({ block: 'nearest' });
  }, [currentName, category]);

  // Na tela moderna a lista só existe na página Patches: já abre com foco,
  // para as setas funcionarem sem clicar.
  const focusListOnOpen = useCallback((node: HTMLDivElement | null) => {
    listRef.current = node;
    if (node && skin) node.focus({ preventScroll: true });
  }, [skin]);

  const setNormalized = (name: string, value: number) => {
    void onChange(name, Math.max(0, Math.min(1, value)));
    scheduleRefresh();
  };

  const renderLearn = (control: Synth2Control, index: number) => {
    const mapping = mappingFor(index);
    const learning = learnIndex === index;
    return (
      <div className="flex flex-wrap items-center justify-center gap-1">
        <button
          type="button"
          onClick={() => setLearnIndex(learning ? null : index)}
          className="rounded px-1.5 py-0.5 text-[8px] font-bold"
          style={learning
            ? { background: '#FF9F0A', color: '#1A1A1A' }
            : { background: 'rgba(255,255,255,0.05)', color: '#8E8E93', border: '1px solid #3A3A3C' }}
          title={learning ? 'Aprender: toque um CC (Esc cancela)' : 'Aprender MIDI (próximo CC)'}
        >
          {learning ? 'Aprender…' : 'MIDI'}
        </button>
        {mapping && (
          <span className="flex items-center gap-1 text-[8px]" style={{ color: '#64D2FF' }}>
            {mappingLabel(mapping)}
            <button
              type="button"
              onClick={() => onClearMapping?.(String(index))}
              className="text-[9px]"
              style={{ color: '#FF8A80' }}
              title="Remover mapping"
            >
              ✕
            </button>
          </span>
        )}
        {!mapping && !learning && <span className="text-[8px]" style={{ color: '#5A5A5E' }}>—</span>}
        {/* control é usado para o label do learn; evita aviso de variável não usada */}
        <span className="sr-only">{control.label}</span>
      </div>
    );
  };

  const renderControl = (control: Synth2Control) => {
    const param = paramOf(control.name);
    if (!param) return null;
    const index = param.index;
    const value = param.value;

    if (control.kind === 'toggle') {
      const active = value >= 0.5;
      return (
        <div key={control.name} className="flex min-w-[92px] flex-col items-center gap-1">
          <button
            type="button"
            onClick={() => setNormalized(control.name, active ? 0 : 1)}
            className="rounded px-2 py-1 text-[9px] font-semibold"
            style={active
              ? { background: '#0A84FF', color: '#fff' }
              : { background: 'rgba(255,255,255,0.05)', color: '#C6C6CB', border: '1px solid #3A3A3C' }}
          >
            {active ? 'On' : 'Off'}
          </button>
          <span className="text-[9px] font-semibold text-white">{control.label}</span>
          {renderLearn(control, index)}
        </div>
      );
    }

    if (control.kind === 'choice' && control.choices) {
      const choices = control.choices;
      const active = Math.round(value * (choices.length - 1));
      return (
        <div key={control.name} className="flex min-w-[150px] flex-col items-center gap-1">
          <span className="text-[9px] font-semibold text-white">{control.label}</span>
          <div className="flex max-w-[240px] flex-wrap items-center justify-center gap-1">
            {choices.map((label, position) => (
              <ChoiceButton
                key={`${control.name}-${label}-${position}`}
                active={active === position}
                onClick={() => setNormalized(control.name, choices.length > 1 ? position / (choices.length - 1) : 0)}
              >
                {label}
              </ChoiceButton>
            ))}
          </div>
          {renderLearn(control, index)}
        </div>
      );
    }

    const range = control.range;
    const [min, max] = range ?? [0, 127];
    const real = min + value * (max - min);
    return (
      <div key={control.name} className="flex min-w-[74px] flex-col items-center gap-1">
        <Knob
          label={control.label}
          value={value}
          display={param.text || `${real.toFixed(0)}`}
          format={range ? (position) => `${(min + position * (max - min)).toFixed(0)}` : undefined}
          onChange={(next) => setNormalized(control.name, next)}
          onReset={() => {
            const fallback = paramOf(control.name)?.defaultValue;
            if (fallback !== undefined) setNormalized(control.name, fallback);
          }}
        />
        {range && (
          <NumberField
            value={real}
            min={min}
            max={max}
            step={1}
            decimals={0}
            compact
            onChange={(next) => setNormalized(control.name, max > min ? (next - min) / (max - min) : 0)}
          />
        )}
        {renderLearn(control, index)}
      </div>
    );
  };

  const browser = (
      <aside className="hw-inset flex w-[244px] shrink-0 flex-col gap-2 p-2">
        <div className="flex items-center justify-between">
          <span className="hw-label">Patches .sy1</span>
          <button
            type="button"
            onClick={() => void addFolder()}
            className="rounded px-1.5 py-0.5 text-[9px]"
            style={{ background: 'rgba(255,255,255,0.05)', color: '#C6C6CB', border: '1px solid #3A3A3C' }}
            title="Adicionar uma pasta de patches .sy1"
          >
            + Pasta
          </button>
        </div>
        <div className={skin ? 'hidden' : 'flex items-center gap-1'}>
          <button type="button" aria-label="Patch anterior" title="Patch anterior" disabled={busy} onClick={() => stepPreset(-1)} className="rounded px-1.5 py-1 text-[10px]" style={{ background: 'rgba(255,255,255,0.05)', color: '#C6C6CB', border: '1px solid #3A3A3C' }}>◀</button>
          <button type="button" aria-label="Próximo patch" title="Próximo patch" disabled={busy} onClick={() => stepPreset(1)} className="rounded px-1.5 py-1 text-[10px]" style={{ background: 'rgba(255,255,255,0.05)', color: '#C6C6CB', border: '1px solid #3A3A3C' }}>▶</button>
          <div className="min-w-0 flex-1 truncate rounded px-2 py-1 text-[10px] font-semibold" style={{ background: 'rgba(10,132,255,0.16)', color: '#9CC7FF' }}>
            {currentName}
          </div>
        </div>
        <input
          value={presetQuery}
          onChange={(event) => setPresetQuery(event.target.value)}
          onKeyDown={onListKeyDown}
          placeholder="Buscar patch…"
          className="hw-inset px-2 py-1 text-[10px] text-white"
          aria-label="Buscar patch do Synth2"
        />
        <select
          value={category}
          onChange={(event) => setCategory(event.target.value)}
          className="hw-inset px-2 py-1 text-[10px] text-white"
          aria-label="Categoria do patch"
        >
          <option value="Todas">Todas as categorias ({inCollection.length})</option>
          {inCollection.some((preset) => preset.favorite) && <option value="Favoritos">★ Favoritos</option>}
          {SYNTH2_CATEGORIES.filter((name) => categoryCounts.has(name)).map((name) => (
            <option key={name} value={name}>{name} ({categoryCounts.get(name)})</option>
          ))}
        </select>
        {collections.length > 2 && (
          <select
            value={collection}
            onChange={(event) => setCollection(event.target.value)}
            className="hw-inset px-2 py-1 text-[10px] text-white"
            aria-label="Pasta do patch"
          >
            {collections.map((name) => <option key={name} value={name}>{name === 'Todas' ? 'Todas as pastas' : name}</option>)}
          </select>
        )}
        <div
          ref={focusListOnOpen}
          tabIndex={0}
          onKeyDown={onListKeyDown}
          aria-label="Lista de patches (setas ↑ ↓ trocam o patch)"
          className="max-h-[310px] overflow-y-auto rounded outline-none"
          style={{ background: 'rgba(0,0,0,0.18)' }}
        >
          {visiblePresets.length === 0 && (
            <p className="p-2 text-[9px]" style={{ color: '#8E8E93' }}>
              Nenhum patch .sy1. Use “Importar” ou “+ Pasta”.
            </p>
          )}
          {presetGroups.map((group) => (
            <React.Fragment key={group.title ?? 'lista'}>
              {group.title && (
                <div
                  className="sticky top-0 z-[1] px-1.5 py-1 text-[9px] font-semibold uppercase tracking-wider"
                  style={{ background: '#1C1C1E', color: '#FF9F0A', borderBottom: '1px solid #2C2C2E' }}
                >
                  {group.title} <span style={{ color: '#636366' }}>{group.items.length}</span>
                </div>
              )}
              {group.items.map((preset) => (
            <div
              key={preset.id}
              data-current-patch={preset.name === currentName && group.title !== '★ Favoritos' ? 'true' : undefined}
              className="group flex items-center gap-1 border-b px-1.5 py-1 text-[10px]"
              style={{ borderColor: '#2C2C2E' }}
            >
              <button
                type="button"
                onClick={() => void applyPreset(preset)}
                disabled={busy}
                className="min-w-0 flex-1 truncate text-left"
                style={{ color: preset.name === currentName ? '#7FB6FF' : '#E5E5EA' }}
                title={`${preset.name}${preset.collection ? ` · ${preset.collection}` : ''}`}
              >
                {preset.name}
              </button>
              <button
                type="button"
                onClick={() => void toggleFavorite(preset)}
                className="px-0.5 text-[10px]"
                style={{ color: preset.favorite ? '#FFD60A' : '#636366' }}
                title={preset.favorite ? 'Remover dos favoritos' : 'Adicionar aos favoritos'}
              >
                {preset.favorite ? '★' : '☆'}
              </button>
              {preset.readOnly && <span className="text-[8px]" style={{ color: '#636366' }} title="Pasta externa (somente leitura)">🔒</span>}
            </div>
              ))}
            </React.Fragment>
          ))}
        </div>

        <div className="flex items-center gap-1">
          <input
            value={saveName}
            onChange={(event) => setSaveName(event.target.value)}
            placeholder={currentName === 'INIT' ? 'Nome do patch' : currentName}
            className="hw-inset min-w-0 flex-1 px-2 py-1 text-[10px] text-white"
            aria-label="Nome do novo patch"
          />
          <button
            type="button"
            onClick={() => void savePreset()}
            disabled={busy}
            className="rounded px-2 py-1 text-[9px] font-semibold"
            style={{ background: '#30D158', color: '#08210F' }}
            title="Salvar o som atual como um novo .sy1"
          >
            Salvar .sy1
          </button>
        </div>
        <div className="flex flex-wrap gap-1">
          <button type="button" onClick={() => void importPreset()} disabled={busy} className="rounded px-2 py-1 text-[9px]" style={{ background: 'rgba(255,255,255,0.05)', color: '#C6C6CB', border: '1px solid #3A3A3C' }}>Importar</button>
          <button type="button" onClick={() => void exportPreset()} disabled={busy} className="rounded px-2 py-1 text-[9px]" style={{ background: 'rgba(255,255,255,0.05)', color: '#C6C6CB', border: '1px solid #3A3A3C' }}>Exportar</button>
          <button type="button" onClick={() => void initPatch()} disabled={busy} className="rounded px-2 py-1 text-[9px]" style={{ background: 'rgba(255,255,255,0.05)', color: '#C6C6CB', border: '1px solid #3A3A3C' }}>Init</button>
        </div>
        {message && <p className="text-[9px]" style={{ color: '#8E8E93' }}>{message}</p>}
      </aside>
  );

  if (skin) {
    return (
      <Synth2Modern
        paramOf={paramOf}
        setNormalized={setNormalized}
        browser={browser}
        currentName={currentName}
        currentCategory={currentName === 'INIT' ? undefined : synth2Category(currentName)}
        onPrev={() => stepPreset(-1)}
        onNext={() => stepPreset(1)}
        busy={busy}
        onNote={onNote}
        activeNotes={activeNotes}
      />
    );
  }

  return (
    <div className="flex items-start gap-3">
      {browser}

      <div className="min-w-0 flex-1 space-y-3">
        {learnIndex !== null && (
          <div className="rounded px-3 py-2 text-[10px]" style={{ background: 'rgba(255,159,10,0.16)', color: '#FFB74D' }}>
            Movimente um CC no controlador para mapear o parâmetro armado.
          </div>
        )}
        {SYNTH2_SECTIONS.map((section) => (
          <section key={section.title} className="hw-inset p-3">
            <div className="hw-label mb-2">{section.title}</div>
            <div className="flex flex-wrap items-start gap-x-3 gap-y-3">
              {section.controls.map(renderControl)}
            </div>
          </section>
        ))}

        <p className="text-[9px]" style={{ color: '#8E8E93' }}>
          Motor: Oxo Synth2 — François Chabloz (chab), sl23, Eufex — MIT. Recriação do Synth1 de Daichi
          Laboratory (sem código nem arte do original). O arpejador interno do Synth2 é independente do
          arp do layer: use só um dos dois. Para CCs, prefira o botão MIDI (o CTRL ASSIGN interno
          continua disponível para compatibilidade com patches .sy1).
        </p>
      </div>
    </div>
  );
};
