import * as fs from 'fs';

/**
 * Pacote de diagnóstico: um arquivo JSON com o que costuma faltar quando algo
 * dá errado no palco (versão, sistema, áudio, motor, plugins que falharam e o
 * log recente). Só lê informação; nunca muda o estado do app.
 */

const MAX_LOG_LINES = 1500;
const MAX_LINE_LENGTH = 600;
const logLines: string[] = [];
let captureInstalled = false;

const stringify = (value: unknown): string => {
  if (typeof value === 'string') return value;
  if (value instanceof Error) return value.stack ?? value.message;
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
};

/** Guarda as últimas linhas do console do processo principal (inclui a saída do motor). */
export function installConsoleCapture(): void {
  if (captureInstalled) return;
  captureInstalled = true;
  for (const level of ['log', 'info', 'warn', 'error'] as const) {
    const original = console[level].bind(console);
    console[level] = (...args: unknown[]) => {
      try {
        recordLogLine(level, args.map(stringify).join(' '));
      } catch {
        // O log nunca pode derrubar o app.
      }
      original(...args);
    };
  }
}

export function recordLogLine(level: string, text: string): void {
  const line = `${new Date().toISOString()} [${level}] ${text}`;
  logLines.push(line.length > MAX_LINE_LENGTH ? `${line.slice(0, MAX_LINE_LENGTH)}…` : line);
  if (logLines.length > MAX_LOG_LINES) logLines.splice(0, logLines.length - MAX_LOG_LINES);
}

export function recentLogLines(): string[] {
  return [...logLines];
}

/** Espera no máximo `ms`; um motor travado não pode travar a exportação. */
export async function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T | { error: string }> {
  let timer: NodeJS.Timeout | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<{ error: string }>((resolve) => {
        timer = setTimeout(() => resolve({ error: `sem resposta em ${ms} ms` }), ms);
      }),
    ]);
  } catch (error) {
    return { error: error instanceof Error ? error.message : String(error) };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/** Nome da distribuição Linux (PRETTY_NAME de /etc/os-release). */
export function readDistroName(osReleasePath = '/etc/os-release'): string | null {
  try {
    const text = fs.readFileSync(osReleasePath, 'utf8');
    const match = /^PRETTY_NAME="?([^"\n]*)"?/m.exec(text);
    return match ? match[1] : null;
  } catch {
    return null;
  }
}

/** Últimas linhas de um arquivo de log (sem carregar arquivos enormes inteiros). */
export function tailFile(filePath: string, maxLines = 300, maxBytes = 256 * 1024): string[] {
  try {
    const stat = fs.statSync(filePath);
    const start = Math.max(0, stat.size - maxBytes);
    const fd = fs.openSync(filePath, 'r');
    try {
      const buffer = Buffer.alloc(stat.size - start);
      fs.readSync(fd, buffer, 0, buffer.length, start);
      const lines = buffer.toString('utf8').split('\n').filter((line) => line.trim().length > 0);
      return lines.slice(-maxLines);
    } finally {
      fs.closeSync(fd);
    }
  } catch {
    return [];
  }
}

export interface DiagnosticsSources {
  app: Record<string, unknown>;
  system: Record<string, unknown>;
  audio: () => Promise<unknown>;
  engine: () => Promise<unknown>;
  plugins: () => unknown;
  concert: () => unknown;
  audioLogPath?: string;
}

export interface DiagnosticsBundle {
  format: 'preseter.diagnostics';
  version: 1;
  createdAt: string;
  app: Record<string, unknown>;
  system: Record<string, unknown>;
  audio: unknown;
  engine: unknown;
  plugins: unknown;
  concert: unknown;
  audioLog: string[];
  log: string[];
}

const safe = (read: () => unknown): unknown => {
  try {
    return read();
  } catch (error) {
    return { error: error instanceof Error ? error.message : String(error) };
  }
};

export async function buildDiagnosticsBundle(sources: DiagnosticsSources, timeoutMs = 3000): Promise<DiagnosticsBundle> {
  const [audio, engine] = await Promise.all([
    withTimeout(Promise.resolve().then(sources.audio), timeoutMs),
    withTimeout(Promise.resolve().then(sources.engine), timeoutMs),
  ]);
  return {
    format: 'preseter.diagnostics',
    version: 1,
    createdAt: new Date().toISOString(),
    app: sources.app,
    system: sources.system,
    audio,
    engine,
    plugins: safe(sources.plugins),
    concert: safe(sources.concert),
    audioLog: sources.audioLogPath ? tailFile(sources.audioLogPath) : [],
    log: recentLogLines(),
  };
}

/** Nome sugerido: preseter-diagnostico-AAAAMMDD-HHMM.json */
export function diagnosticsFileName(date = new Date()): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `preseter-diagnostico-${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}.json`;
}
