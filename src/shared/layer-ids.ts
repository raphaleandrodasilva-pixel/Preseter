import type { Preset } from './types';

/**
 * Cada patch precisa de layers com id próprio: o engine mantém os layers
 * "aquecidos" pelo layerId. Se duas patches dividem o mesmo id e uma delas
 * troca o instrumento (ex.: Sampler → Zyn), a outra passa a tocar o
 * instrumento errado.
 */

const newLayerId = (): string =>
  `layer_${typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`}`;

const escapeRegExp = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function layerIdsOf(preset: Preset): string[] {
  return (preset.plugins ?? [])
    .map((plugin) => plugin.layerId)
    .filter((id): id is string => typeof id === 'string' && id.length > 0);
}

/** Troca os ids indicados em todo o patch (plugins, vstStates, layout, mappings). */
function replaceLayerIds(preset: Preset, ids: string[], makeId: () => string): Preset {
  if (ids.length === 0) return preset;
  let text = JSON.stringify(preset);
  for (const id of ids) {
    text = text.replace(new RegExp(escapeRegExp(id), 'g'), makeId());
  }
  return JSON.parse(text) as Preset;
}

/** Devolve o patch com ids de layer novos (para cópias). */
export function withFreshLayerIds(preset: Preset, makeId: () => string = newLayerId): Preset {
  return replaceLayerIds(preset, layerIdsOf(preset), makeId);
}

/**
 * Garante ids de layer únicos entre patches: o primeiro patch que usa um id
 * fica com ele, os seguintes recebem ids novos. Devolve o mesmo array quando
 * nada muda.
 */
export function dedupeLayerIds(patches: Preset[], makeId: () => string = newLayerId): Preset[] {
  const seen = new Set<string>();
  let changed = false;
  const result = patches.map((preset) => {
    const ids = layerIdsOf(preset);
    const repeated = ids.filter((id) => seen.has(id));
    ids.forEach((id) => seen.add(id));
    if (repeated.length === 0) return preset;
    changed = true;
    const fixed = replaceLayerIds(preset, repeated, makeId);
    layerIdsOf(fixed).forEach((id) => seen.add(id));
    return fixed;
  });
  return changed ? result : patches;
}
