import type { Preset } from '../../shared/types';
import { COLLECTION_SETS, OPTIONAL_SETS, type CollectionSet } from '../../shared/collection-presets';
import { withFreshLayerIds } from '../../shared/layer-ids';
import { buildCollectionConcert, type CollectionPlugin } from '../collection/generateCollection';
import { parseConcertFile } from './ConcertFile';

/** Modelo do assistente de novo patch (um patch pronto do Full Set). */
export interface PatchModel {
  category: string;
  name: string;
  /** Instrumentos do modelo, para mostrar na lista ("Piano Salamander + Pad"). */
  layers: string[];
}

/** Sets que repetem patches de outras categorias (o template Teclado). */
const HIDDEN_CATEGORIES = new Set(['Teclado']);

const modelSets = (): CollectionSet[] =>
  [...COLLECTION_SETS, ...OPTIONAL_SETS].filter(([category]) => !HIDDEN_CATEGORIES.has(category));

/** Todos os modelos, na ordem do Full Set. */
export function listPatchModels (): PatchModel[] {
  const models: PatchModel[] = [];
  for (const [category, patches] of modelSets()) {
    for (const [name, layers] of patches) {
      models.push({ category, name, layers: layers.map((layer) => layer.label) });
    }
  }
  return models;
}

export interface ModelPatchResult {
  patch: Preset | null;
  /** Bibliotecas/plugins que faltam para montar o modelo. */
  missing: string[];
}

/**
 * Monta um único patch de modelo com instrumento, efeitos e layout, igual ao
 * Full Set. Sem a biblioteca do modelo instalada, devolve o que falta.
 */
export function buildModelPatch (
  plugins: CollectionPlugin[],
  category: string,
  name: string,
  options: { soundsFolder?: string; tempo?: number } = {}
): ModelPatchResult {
  const set = modelSets().find(([setName]) => setName === category);
  const spec = set?.[1].find(([patchName]) => patchName === name);
  if (!spec) return { patch: null, missing: [] };
  const { file, missing } = buildCollectionConcert(plugins, {
    soundsFolder: options.soundsFolder,
    tempo: options.tempo,
    sets: [[category, [spec]]],
  });
  const patch = file.patches[0] ?? null;
  return { patch, missing: [...missing] };
}

/** Resumo de um patch de outro arquivo, para escolher o que importar. */
export interface FilePatchSummary {
  id: string;
  name: string;
  setName?: string;
  layers: string[];
}

/** Lê os patches de um concert (.pst/.preseter) ou de um .patch exportado. */
export function readPatchesFromFile (text: string): Preset[] {
  const raw = JSON.parse(text) as { kind?: string; patch?: Preset };
  if (raw && raw.kind === 'patch' && raw.patch) return [raw.patch];
  if (raw && !('format' in (raw as object)) && typeof (raw as Preset).name === 'string'
    && Array.isArray((raw as Preset).layout?.elements)) {
    return [raw as unknown as Preset];
  }
  return parseConcertFile(text).patches;
}

export function summarizeFilePatches (text: string): FilePatchSummary[] {
  let setNames = new Map<string, string>();
  try {
    const file = parseConcertFile(text);
    setNames = new Map(file.sets.map((set) => [set.id, set.name]));
  } catch {
    // .patch sozinho: sem sets.
  }
  return readPatchesFromFile(text).map((patch) => ({
    id: patch.id,
    name: patch.name,
    setName: patch.setId ? setNames.get(patch.setId) : undefined,
    layers: (patch.plugins ?? []).map((assignment) => assignment.name),
  }));
}

/**
 * Patch que entra no concert aberto: id e programa livres, layers com ids
 * novos (um id repetido fazia um patch tomar o instrumento do outro) e o set
 * escolhido no assistente.
 */
export function patchForConcert (
  source: Preset,
  target: { id: string; programNumber: number; setId?: string; setOrder?: number }
): Preset {
  const now = Date.now();
  return withFreshLayerIds({
    ...source,
    id: target.id,
    programNumber: target.programNumber,
    setId: target.setId,
    setOrder: target.setOrder,
    createdAt: now,
    updatedAt: now,
    mappings: source.mappings ?? {},
  });
}
