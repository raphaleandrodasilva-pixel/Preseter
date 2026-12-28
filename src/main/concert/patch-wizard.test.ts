import { describe, expect, it } from 'vitest';
import { buildModelPatch, listPatchModels, patchForConcert, readPatchesFromFile, summarizeFilePatches } from './patch-wizard';

describe('assistente de novo patch', () => {
  it('lista modelos por tipo de timbre, sem o template Teclado', () => {
    const models = listPatchModels();
    const categories = new Set(models.map((model) => model.category));
    expect(models.length).toBeGreaterThan(10);
    expect(categories.has('Teclado')).toBe(false);
    for (const model of models) expect(model.layers.length).toBeGreaterThan(0);
  });

  it('monta um patch de modelo com layout e rótulo', () => {
    const built = listPatchModels()
      .map((model) => ({ model, result: buildModelPatch([], model.category, model.name, { tempo: 120 }) }))
      .find(({ result }) => result.patch !== null);
    expect(built).toBeDefined();
    const patch = built!.result.patch!;
    expect(patch.name).toBe(built!.model.name);
    expect(patch.layout?.elements.length).toBeGreaterThan(0);
    expect(patch.layout?.elements.some((element) => element.type === 'label')).toBe(true);
  });

  it('modelo desconhecido não monta nada', () => {
    expect(buildModelPatch([], 'Nada', 'Nada')).toEqual({ patch: null, missing: [] });
  });

  it('lê .patch exportado e põe ids novos ao entrar no concert', () => {
    const models = listPatchModels();
    const source = models
      .map((model) => buildModelPatch([], model.category, model.name).patch)
      .find((patch) => patch !== null)!;
    const text = JSON.stringify({ kind: 'patch', patch: source });
    const read = readPatchesFromFile(text);
    expect(read).toHaveLength(1);
    expect(summarizeFilePatches(text)[0].name).toBe(source.name);
    const placed = patchForConcert(read[0], { id: 'novo', programNumber: 7, setId: 's1', setOrder: 2 });
    expect(placed).toMatchObject({ id: 'novo', programNumber: 7, setId: 's1', setOrder: 2 });
    const before = (source.plugins ?? []).map((layer) => layer.layerId);
    const after = (placed.plugins ?? []).map((layer) => layer.layerId);
    expect(after.length).toBe(before.length);
    for (const id of after) expect(before).not.toContain(id);
  });
});
