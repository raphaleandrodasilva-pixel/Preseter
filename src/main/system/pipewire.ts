import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const run = promisify(execFile);

/**
 * Relógio do servidor PipeWire (que se apresenta como JACK no Linux).
 * É o servidor, e não o Preseter, quem define a taxa e o tamanho do bloco:
 * o app apenas lê e, quando o usuário pedir, escreve com `pw-metadata`.
 */
export interface SystemAudioClock {
  /** false quando não há `pw-metadata` (outro JACK, macOS, Windows…). */
  supported: boolean;
  /** Taxa atual do servidor em Hz. */
  rate: number | null;
  /** Tamanho do bloco (quantum) em amostras. */
  quantum: number | null;
  /** Valores forçados; 0 significa "sem força". */
  forcedRate: number | null;
  forcedQuantum: number | null;
  /** Duração de um bloco em ms (quantum ÷ taxa). */
  blockMs: number | null;
  error?: string;
}

const MIN_QUANTUM = 32;
const MAX_QUANTUM = 8192;
const MIN_RATE = 8000;
const MAX_RATE = 192_000;
const METADATA_TIMEOUT_MS = 4000;

const KEY_PATTERN = /key:'([^']+)'\s+value:'([^']*)'/g;

/** Extrai `chave: valor` das linhas de `pw-metadata -n settings`. */
export function parsePipewireMetadata(output: string): Map<string, string> {
  const values = new Map<string, string>();
  for (const match of output.matchAll(KEY_PATTERN)) values.set(match[1], match[2]);
  return values;
}

function toNumber(value: string | undefined): number | null {
  if (value === undefined || value.trim() === '') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function emptyClock(error: string): SystemAudioClock {
  return {
    supported: false,
    rate: null,
    quantum: null,
    forcedRate: null,
    forcedQuantum: null,
    blockMs: null,
    error,
  };
}

function describeError(error: unknown): string {
  const failure = error as NodeJS.ErrnoException & { stderr?: string };
  if (failure?.code === 'ENOENT') return 'pw-metadata não encontrado (PipeWire não está instalado).';
  if (failure?.stderr?.trim()) return failure.stderr.trim().split('\n')[0];
  return failure instanceof Error ? failure.message : String(error);
}

/** Lê taxa e quantum do servidor. Nunca lança: erro vira `supported: false`. */
export async function readPipewireClock(): Promise<SystemAudioClock> {
  if (process.platform !== 'linux') return emptyClock('Disponível apenas no Linux (PipeWire).');
  try {
    const { stdout } = await run('pw-metadata', ['-n', 'settings'], {
      timeout: METADATA_TIMEOUT_MS,
    });
    const values = parsePipewireMetadata(stdout);
    const rate = toNumber(values.get('clock.rate'));
    const quantum = toNumber(values.get('clock.quantum'));
    return {
      supported: true,
      rate,
      quantum,
      forcedRate: toNumber(values.get('clock.force-rate')),
      forcedQuantum: toNumber(values.get('clock.force-quantum')),
      blockMs: rate && quantum ? (quantum / rate) * 1000 : null,
    };
  } catch (error) {
    return emptyClock(describeError(error));
  }
}

function validate(patch: { quantum?: number; rate?: number }): string | null {
  if (patch.quantum !== undefined) {
    if (!Number.isInteger(patch.quantum) || patch.quantum < MIN_QUANTUM || patch.quantum > MAX_QUANTUM) {
      return `Buffer fora do intervalo (${MIN_QUANTUM}–${MAX_QUANTUM} amostras).`;
    }
  }
  if (patch.rate !== undefined) {
    if (!Number.isInteger(patch.rate) || patch.rate < MIN_RATE || patch.rate > MAX_RATE) {
      return `Taxa fora do intervalo (${MIN_RATE}–${MAX_RATE} Hz).`;
    }
  }
  return null;
}

/**
 * Aplica taxa e/ou buffer no servidor. Devolve o estado relido; em falha,
 * devolve `supported: false` com a mensagem para a interface mostrar.
 */
export async function applyPipewireClock(patch: {
  quantum?: number;
  rate?: number;
}): Promise<SystemAudioClock> {
  const invalid = validate(patch);
  if (invalid) return { ...(await readPipewireClock()), supported: false, error: invalid };
  if (process.platform !== 'linux') return emptyClock('Disponível apenas no Linux (PipeWire).');

  try {
    if (patch.rate !== undefined) {
      await run('pw-metadata', ['-n', 'settings', '0', 'clock.rate', String(patch.rate)], {
        timeout: METADATA_TIMEOUT_MS,
      });
    }
    if (patch.quantum !== undefined) {
      await run('pw-metadata', ['-n', 'settings', '0', 'clock.quantum', String(patch.quantum)], {
        timeout: METADATA_TIMEOUT_MS,
      });
    }
    return await readPipewireClock();
  } catch (error) {
    return { ...(await readPipewireClock()), error: describeError(error) };
  }
}
