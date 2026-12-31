import React, { useEffect, useMemo, useState } from 'react';
import type { Preset } from '@shared/types';
import { ModalShell } from '../ui/ModalShell';

type WizardTab = 'model' | 'file' | 'empty';

interface PatchModel { category: string; name: string; layers: string[] }
interface FilePatch { id: string; name: string; setName?: string; layers: string[] }

interface NewPatchWizardProps {
  /** Set onde o patch novo entra (undefined = sem set). */
  setName?: string;
  onCreateFromModel: (category: string, name: string) => Promise<Preset>;
  onImportFromFile: (filePath: string, ids: string[]) => Promise<Preset[]>;
  onCreateEmpty: () => void;
  /** Abre o patch criado/importado para edição. */
  onDone: (created: Preset[]) => void;
  onClose: () => void;
}

const TABS: Array<[WizardTab, string]> = [
  ['empty', 'Vazio'],
  ['model', 'Modelo pronto'],
  ['file', 'De um arquivo'],
];

const errorText = (error: unknown) =>
  (error instanceof Error ? error.message : String(error)).replace(/^Error invoking remote method '[^']+': (Error: )?/, '');

/**
 * Assistente de novo patch: começa de um modelo pronto (piano, órgão, EP,
 * cordas, metais, coros, leads, pads, arpejos, bateria…), traz patches de
 * outro concert/.patch ou abre um patch vazio.
 */
export const NewPatchWizard: React.FC<NewPatchWizardProps> = ({
  setName,
  onCreateFromModel,
  onImportFromFile,
  onCreateEmpty,
  onDone,
  onClose,
}) => {
  const [tab, setTab] = useState<WizardTab>('empty');
  const [models, setModels] = useState<PatchModel[]>([]);
  const [category, setCategory] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [file, setFile] = useState<{ filePath: string; patches: FilePatch[] } | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());

  useEffect(() => {
    void window.electronAPI.patchModels?.()
      .then((list) => {
        setModels(list);
        setCategory((current) => current ?? list[0]?.category ?? null);
      })
      .catch((err) => setError(errorText(err)));
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !busy) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [busy, onClose]);

  const categories = useMemo(
    () => Array.from(new Set(models.map((model) => model.category))),
    [models]
  );
  const visibleModels = models.filter((model) => model.category === category);

  const run = async (label: string, task: () => Promise<Preset[]>) => {
    setBusy(label);
    setError(null);
    try {
      const created = await task();
      if (created.length > 0) onDone(created);
      onClose();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(null);
    }
  };

  const pickFile = async () => {
    setError(null);
    try {
      const result = await window.electronAPI.patchFilePick?.();
      if (!result) return;
      setFile(result);
      setPicked(new Set(result.patches.length === 1 ? [result.patches[0].id] : []));
    } catch (err) {
      setError(errorText(err));
    }
  };

  const togglePick = (id: string) => setPicked((current) => {
    const next = new Set(current);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });

  const rowClass = 'flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs hover:bg-[#2C2C2E] disabled:opacity-50';

  return (
    <ModalShell
      label="Assistente"
      title="Novo patch"
      lcd={setName ? `Set: ${setName}` : 'Sem set'}
      onClose={() => { if (!busy) onClose(); }}
      maxWidth="max-w-3xl"
      maxHeight="max-h-[82vh]"
    >
      <div className="flex gap-1 px-5 pt-3" role="tablist">
        {TABS.map(([id, label]) => (
          <button
            key={id}
            role="tab"
            aria-selected={tab === id}
            className="rounded-md px-3 py-1.5 text-xs font-semibold"
            style={tab === id
              ? { background: '#0A84FF', color: '#FFFFFF' }
              : { background: '#2C2C2E', color: '#C6C6CB' }}
            onClick={() => { setTab(id); setError(null); }}
          >
            {label}
          </button>
        ))}
      </div>

      {error && (
        <div className="mx-5 mt-3 rounded-md px-3 py-2 text-xs" role="alert" style={{ background: 'rgba(255,69,58,0.15)', color: '#FF9F97' }}>
          {error}
        </div>
      )}
      {busy && (
        <div className="mx-5 mt-3 text-xs" style={{ color: '#8E8E93' }}>{busy}…</div>
      )}

      {tab === 'model' && (
        <div className="flex min-h-0 flex-1 gap-3 px-5 pb-4 pt-3" style={{ minHeight: 320 }}>
          <div className="w-44 shrink-0 overflow-auto">
            <div className="hw-label mb-1">Tipo de timbre</div>
            {categories.map((name) => (
              <button
                key={name}
                className={rowClass}
                style={name === category ? { background: 'rgba(10,132,255,0.22)', color: '#fff' } : { color: '#E5E5EA' }}
                onClick={() => setCategory(name)}
              >
                {name}
              </button>
            ))}
          </div>
          <div className="min-w-0 flex-1 overflow-auto">
            <div className="hw-label mb-1">Modelos — já vêm com instrumento, layout e rótulos</div>
            {visibleModels.map((model) => (
              <button
                key={`${model.category}/${model.name}`}
                className={rowClass}
                style={{ color: '#E5E5EA' }}
                disabled={Boolean(busy)}
                onClick={() => void run(`Criando “${model.name}”`, async () => [await onCreateFromModel(model.category, model.name)])}
              >
                <span className="min-w-0 flex-1 truncate font-medium">{model.name}</span>
                <span className="shrink-0 truncate text-[10px]" style={{ color: '#8E8E93', maxWidth: '55%' }}>
                  {model.layers.join(' + ')}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {tab === 'file' && (
        <div className="flex min-h-0 flex-1 flex-col gap-2 px-5 pb-4 pt-3" style={{ minHeight: 320 }}>
          <p className="text-xs" style={{ color: '#C6C6CB' }}>
            Traga patches de outro concert (.pst) ou de um patch exportado (.patch). Eles entram com o layout e os rótulos.
          </p>
          <div className="flex items-center gap-2">
            <button
              className="rounded-md px-3 py-1.5 text-xs font-semibold"
              style={{ background: '#2C2C2E', color: '#EDEDEF' }}
              disabled={Boolean(busy)}
              onClick={() => void pickFile()}
            >
              Escolher arquivo…
            </button>
            {file && (
              <span className="min-w-0 truncate font-mono text-[10px]" style={{ color: '#8E8E93' }}>
                {file.filePath}
              </span>
            )}
          </div>
          {file && (
            <>
              <div className="flex items-center gap-3 text-[11px]" style={{ color: '#8E8E93' }}>
                <span>{file.patches.length} patch(es)</span>
                <button className="underline" onClick={() => setPicked(new Set(file.patches.map((patch) => patch.id)))}>Marcar todos</button>
                <button className="underline" onClick={() => setPicked(new Set())}>Nenhum</button>
              </div>
              <div className="min-h-0 flex-1 overflow-auto">
                {file.patches.map((patch) => (
                  <label key={patch.id} className={`${rowClass} cursor-pointer`} style={{ color: '#E5E5EA' }}>
                    <input type="checkbox" checked={picked.has(patch.id)} onChange={() => togglePick(patch.id)} />
                    <span className="min-w-0 flex-1 truncate font-medium">{patch.name}</span>
                    {patch.setName && <span className="shrink-0 text-[10px]" style={{ color: '#8E8E93' }}>📁 {patch.setName}</span>}
                    <span className="shrink-0 truncate text-[10px]" style={{ color: '#8E8E93', maxWidth: '40%' }}>
                      {patch.layers.join(' + ')}
                    </span>
                  </label>
                ))}
              </div>
              <div className="flex justify-end">
                <button
                  className="rounded-lg px-4 py-2 text-sm font-semibold disabled:opacity-50"
                  style={{ background: '#0A84FF', color: '#FFFFFF' }}
                  disabled={picked.size === 0 || Boolean(busy)}
                  onClick={() => void run('Importando', () => onImportFromFile(file.filePath, [...picked]))}
                >
                  Importar {picked.size > 0 ? picked.size : ''}
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {tab === 'empty' && (
        <div className="flex flex-col items-start gap-3 px-5 pb-5 pt-3" style={{ minHeight: 200 }}>
          <p className="text-xs" style={{ color: '#C6C6CB' }}>
            Um patch sem instrumento, com o layout do concert. Você escolhe o instrumento na edição.
          </p>
          <button
            className="rounded-lg px-4 py-2 text-sm font-semibold"
            style={{ background: '#0A84FF', color: '#FFFFFF' }}
            onClick={() => { onCreateEmpty(); onClose(); }}
          >
            Criar patch vazio
          </button>
        </div>
      )}
    </ModalShell>
  );
};
