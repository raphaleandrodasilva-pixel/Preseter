import * as fs from 'node:fs';
import * as path from 'node:path';
import type { Insert } from '../../shared/types';
import { effectKey } from '../../shared/effects/catalog';

/**
 * Resolve o plugin de um insert sem depender do caminho absoluto salvo.
 *
 * O patch guarda `path` (caminho do computador onde foi criado) e, para efeitos
 * empacotados, `bundled` (`vendor/arquivo`). Quando o app muda de pasta (update,
 * portátil → instalado, outro PC), o `path` morre; o `bundled` continua válido.
 */
export interface InsertResolverOptions {
  /** Pasta atual de cada efeito empacotado, por chave (`calfnxt`, `guitarix`). */
  bundledFolders: Record<string, string>;
  /** Lista escaneada de plugins, para achar pelo `pluginId`/nome. */
  scanned?: Array<{ id: string; path: string; name: string }>;
  /** Injetável nos testes; padrão `fs.existsSync`. */
  exists?: (filePath: string) => boolean;
}

export interface ResolvedInsert {
  /** Caminho/id que deve ser enviado ao motor. */
  ref: string;
  /** Referência portátil do efeito empacotado (quando identificado). */
  bundled?: string;
  ok: boolean;
}

const normalize = (value: string): string => value.replace(/\\/g, '/').replace(/\/+$/, '');

/** `.../plugins/calfnxt/calfNXTPhaser.vst3` → `calfnxt/calfNXTPhaser.vst3`. */
export function bundledRefFor(
  filePath: string,
  bundledFolders: Record<string, string>
): string | null {
  const target = normalize(filePath).toLowerCase();
  for (const [key, folder] of Object.entries(bundledFolders)) {
    const base = normalize(folder).toLowerCase();
    if (!base) continue;
    if (target.startsWith(`${base}/`)) {
      return `${key}/${normalize(filePath).slice(base.length + 1)}`;
    }
  }
  return null;
}

/** `calfnxt/calfNXTPhaser.vst3` → `<pasta atual>/calfNXTPhaser.vst3`. */
export function bundledPathFor(
  bundled: string,
  bundledFolders: Record<string, string>
): string | null {
  const separator = bundled.indexOf('/');
  if (separator <= 0) return null;
  const key = bundled.slice(0, separator);
  const folder = bundledFolders[key];
  if (!folder) return null;
  return path.join(folder, ...bundled.slice(separator + 1).split('/'));
}

const isUri = (ref: string): boolean =>
  /^[a-z][a-z0-9+.-]*:\/\//i.test(ref) || ref.startsWith('preseter.');

/** Caminho que veio de uma pasta de efeitos empacotados (versões antigas). */
const looksBundled = (value: string): boolean =>
  /(?:^|\/)(?:plugins\/(?:calfnxt|guitarix)|(?:calfnxt|guitarix)\/plugins(?:-(?:win|linux))?)\//i
    .test(normalize(value));

export function resolveInsertPlugin(
  insert: Pick<Insert, 'path' | 'bundled' | 'pluginId' | 'name'>,
  options: InsertResolverOptions
): ResolvedInsert {
  const exists = options.exists ?? fs.existsSync;
  const folders = options.bundledFolders;

  // 1. A referência portátil é a mais forte: vale em qualquer instalação.
  if (insert.bundled) {
    const target = bundledPathFor(insert.bundled, folders);
    if (target && exists(target)) return { ref: target, bundled: insert.bundled, ok: true };
  }

  // 2. O caminho salvo, se ainda existir (ou for URI de LV2/nativo).
  if (insert.path && (isUri(insert.path) || exists(insert.path))) {
    const bundled = insert.bundled ?? bundledRefFor(insert.path, folders) ?? undefined;
    return { ref: insert.path, bundled, ok: true };
  }

  // 3. Caminho morto de um efeito empacotado: procura o mesmo arquivo
  // (basename) nas pastas atuais. Plugin de terceiro que sumiu NÃO é trocado
  // por um homônimo do app — fica como não encontrado.
  const fileName = normalize(insert.path ?? '').split('/').filter(Boolean).pop() ?? '';
  if (fileName && (insert.bundled || looksBundled(insert.path ?? ''))) {
    for (const [key, folder] of Object.entries(folders)) {
      const target = path.join(folder, fileName);
      if (exists(target)) return { ref: target, bundled: `${key}/${fileName}`, ok: true };
    }
  }

  // 4. Pelo pluginId ou pelo nome na lista escaneada.
  const scanned = options.scanned ?? [];
  const byId = insert.pluginId
    ? scanned.find((plugin) => plugin.id === insert.pluginId)
    : undefined;
  const byFile = fileName
    ? scanned.find((plugin) => path.basename(normalize(plugin.path)) === fileName)
    : undefined;
  const key = insert.name ? effectKey(insert.name) : '';
  const byKey = key
    ? scanned.find((plugin) =>
      [plugin.path, plugin.name, plugin.id].some((value) => effectKey(value) === key))
    : undefined;
  const hit = byId ?? byFile ?? byKey;
  if (hit) {
    const bundled = bundledRefFor(hit.path, folders) ?? undefined;
    return { ref: hit.path, bundled, ok: true };
  }

  return { ref: insert.path, bundled: insert.bundled, ok: false };
}
