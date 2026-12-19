import type { Preset } from '@shared/types';

/**
 * Patch vizinho na ordem do Perform (número de programa), o mesmo que ↑/↓
 * selecionam. `skipSkipped` = Ctrl/Cmd pressionado: pula os marcados "skip".
 * Sem patch atual, ↓ vai para o primeiro.
 */
export function neighbourPatch(
  presets: Preset[],
  currentId: string | null | undefined,
  direction: 1 | -1,
  skipSkipped = false
): Preset | undefined {
  const ordered = [...presets]
    .sort((a, b) => a.programNumber - b.programNumber)
    .filter((patch) => !skipSkipped || !patch.skipped);
  const index = ordered.findIndex((patch) => patch.id === currentId);
  return ordered[index + direction];
}
