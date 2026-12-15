import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import * as path from 'node:path';

/**
 * O PipeWire coloca o thread de áudio do cliente em tempo real (module-rt /
 * RTKit). O kernel então aplica o RLIMIT_RTTIME (200 ms por padrão): se esse
 * thread passar mais que isso em CPU sem bloquear — o que acontece ao instanciar
 * plugins pesados (Odin2, Vital) ou em negociações do grafo — o processo é morto
 * com SIGKILL.
 *
 * O hard limit não pode ser elevado sem privilégios, então o motor sobe com os
 * .conf do PipeWire sem o module-rt: o áudio continua funcionando (PipeWire
 * agenda o cliente normalmente), mas sem o limite que derruba o app.
 */

const CANDIDATES = [
  '/usr/share/pipewire/client.conf',
  '/etc/pipewire/client.conf',
  '/usr/local/share/pipewire/client.conf',
];

/** Remove o bloco `{ name = libpipewire-module-rt ... }` mantendo o resto. */
export function stripPipewireRealtimeModule(source: string): string {
  const marker = 'libpipewire-module-rt';
  let searchFrom = 0;
  let output = source;

  for (;;) {
    const markerAt = output.indexOf(marker, searchFrom);
    if (markerAt === -1) return output;

    // Volta até a chave que abre a entrada do módulo.
    let start = output.lastIndexOf('{', markerAt);
    if (start === -1) return output;
    const lineStart = output.lastIndexOf('\n', start) + 1;
    if (output.slice(lineStart, start).trim() === '') start = lineStart;

    let depth = 0;
    let end = -1;
    for (let i = start; i < output.length; i += 1) {
      if (output[i] === '{') depth += 1;
      else if (output[i] === '}') {
        depth -= 1;
        if (depth === 0) {
          end = i + 1;
          break;
        }
      }
    }
    if (end === -1) return output;

    output = `${output.slice(0, start)}${output.slice(end)}`;
    searchFrom = start;
  }
}

/**
 * Prepara os .conf do PipeWire sem tempo real em `<userData>/pipewire` e devolve
 * a pasta para `PIPEWIRE_CONFIG_DIR`. Devolve null quando o PipeWire não existe.
 *
 * Todos os .conf de cliente são copiados (inclusive `jack.conf`, que o
 * pipewire-jack procura na mesma pasta) — sem ele o JACK não abre.
 */
export function ensurePipewireClientConfig(userDataDir: string): string | null {
  if (process.platform !== 'linux') return null;
  const sourceFile = CANDIDATES.find((candidate) => existsSync(candidate));
  if (!sourceFile) return null;

  const sourceDir = path.dirname(sourceFile);
  const targetDir = path.join(userDataDir, 'pipewire');
  try {
    mkdirSync(targetDir, { recursive: true });
    for (const entry of readdirSync(sourceDir)) {
      if (!entry.endsWith('.conf')) continue;
      // Configs do servidor não são usadas pelo cliente.
      if (entry === 'pipewire.conf' || entry === 'pipewire-pulse.conf') continue;
      const source = readFileSync(path.join(sourceDir, entry), 'utf8');
      writeFileSync(path.join(targetDir, entry), stripPipewireRealtimeModule(source), 'utf8');
    }
    return targetDir;
  } catch {
    return null;
  }
}
