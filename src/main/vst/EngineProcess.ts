import { app } from 'electron';
import { ChildProcessWithoutNullStreams, spawn, spawnSync } from 'child_process';
import { EventEmitter } from 'events';
import * as fs from 'fs';
import * as path from 'path';
import { createInterface } from 'readline';
import type { EngineCommandName, EngineCommands } from '../../shared/engine-protocol';
import { ensurePipewireClientConfig } from './pipewire-config';
import { validateEngineResult } from '../../shared/engine-validate';

type PendingRequest = {
  command: string;
  resolve: (result: unknown) => void;
  reject: (error: Error) => void;
  timeout: NodeJS.Timeout;
};

export class EngineProcess extends EventEmitter {
  private child: ChildProcessWithoutNullStreams | null = null;
  private pending = new Map<number, PendingRequest>();
  /** Problemas de formato já avisados (cada um aparece uma vez por sessão). */
  private reportedProblems = new Set<string>();
  /** Respostas com formato inesperado nesta sessão (vai para o diagnóstico). */
  invalidResults = 0;

  /** Só avisa: a validação nunca bloqueia a resposta (ver shared/engine-validate.ts). */
  private reportInvalidResult(command: string, result: unknown): void {
    let problems: string[];
    try {
      problems = validateEngineResult(command, result);
    } catch {
      return;
    }
    if (problems.length === 0) return;
    this.invalidResults += 1;
    const key = `${command}:${problems.join('|')}`;
    if (this.reportedProblems.has(key) || this.reportedProblems.size > 200) return;
    this.reportedProblems.add(key);
    console.warn(`[Preseter] Resposta do motor fora do formato esperado (${command}): ${problems.slice(0, 5).join('; ')}`);
  }
  private nextId = 1;
  private startup: Promise<void> | null = null;
  private stopping: Promise<void> | null = null;
  /** true quando o encerramento foi pedido por nós (não é uma queda). */
  private intentionalStop = false;

  /** PID do processo do motor, quando estiver rodando. */
  getPid(): number | null {
    return this.child?.pid ?? null;
  }

  constructor() {
    super();
  }

  /** O processo do motor está de pé (sem iniciar um novo). */
  isRunning(): boolean {
    return this.child !== null && this.child.exitCode === null && this.child.stdin.writable;
  }

  async request<K extends EngineCommandName>(
    command: K,
    args: EngineCommands[K]['args'],
    timeoutMs = 20_000
  ): Promise<EngineCommands[K]['result']> {
    await this.start();
    const child = this.child;
    if (!child || !child.stdin.writable) {
      throw new Error('O processo do engine JUCE não está disponível.');
    }

    const id = this.nextId++;
    return new Promise<EngineCommands[K]['result']>((resolve, reject) => {
      const timeout = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`Tempo esgotado ao executar "${command}" no engine JUCE.`));
      }, timeoutMs);

      this.pending.set(id, {
        command,
        resolve: (result) => resolve(result as EngineCommands[K]['result']),
        reject,
        timeout,
      });

      try {
        child.stdin.write(`${JSON.stringify({ id, cmd: command, ...args })}\n`, (error) => {
          if (!error) return;
          const pending = this.pending.get(id);
          if (!pending) return;
          clearTimeout(pending.timeout);
          this.pending.delete(id);
          pending.reject(error);
        });
      } catch (error) {
        clearTimeout(timeout);
        this.pending.delete(id);
        reject(error instanceof Error ? error : new Error(String(error)));
      }
    });
  }

  /**
   * Motor travado (ex.: o JACK não responde ao reabrir o áudio no boot):
   * derruba o processo para a recuperação normal de queda assumir.
   */
  killHung(): boolean {
    const child = this.child;
    if (!child || child.exitCode !== null || this.intentionalStop) return false;
    child.kill('SIGKILL');
    return true;
  }

  async shutdown(): Promise<void> {
    if (this.stopping) return this.stopping;
    const child = this.child;
    if (!child) return;

    this.stopping = (async () => {
      this.intentionalStop = true;
      child.stdin.end();
      if (child.exitCode === null) {
        await new Promise<void>((resolve) => {
          const timeout = setTimeout(resolve, 2_000);
          child.once('exit', () => {
            clearTimeout(timeout);
            resolve();
          });
        });
      }
      if (child.exitCode === null) child.kill();
      if (child.exitCode === null) {
        await new Promise<void>((resolve) => {
          const timeout = setTimeout(resolve, 1_000);
          child.once('exit', () => {
            clearTimeout(timeout);
            resolve();
          });
        });
      }
      if (child.exitCode === null && child.pid && process.platform === 'win32') {
        // Alguns drivers ASIO seguram o processo; força a árvore inteira no Windows.
        spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { windowsHide: true });
      }
      this.child = null;
      this.startup = null;
    })();

    return this.stopping;
  }

  private async start(): Promise<void> {
    if (this.child && this.child.exitCode === null) {
      if (this.startup) await this.startup;
      return;
    }
    if (this.startup) return this.startup;

    const enginePath = this.findEngine();
    if (!enginePath) {
      throw new Error(
        'Não encontrei PreseterEngine. Compile o engine com CMake (Visual Studio no Windows, ' +
          'build-essential no Linux); em desenvolvimento, o executável esperado fica em ' +
          'engine/build/PreseterEngine_artefacts/Release.'
      );
    }

    // Linux: sobe o motor com os .conf do PipeWire sem module-rt. Sem isso, o
    // RLIMIT_RTTIME (200 ms) do thread de áudio mata o processo com SIGKILL ao
    // carregar plugins pesados (Odin2, Vital) ou ao mexer no grafo.
    let pipewireConfigDir: string | null = null;
    if (process.platform === 'linux' && !process.env.PIPEWIRE_CONFIG_DIR) {
      pipewireConfigDir = ensurePipewireClientConfig(app.getPath('userData'));
    }

    const engineEnv = process.platform === 'win32'
      ? { ...process.env, __COMPAT_LAYER: 'DPIUNAWARE' }
      : {
          ...process.env,
          ...(pipewireConfigDir ? { PIPEWIRE_CONFIG_DIR: pipewireConfigDir } : {}),
        };
    const child = spawn(enginePath, [], {
      stdio: ['pipe', 'pipe', 'pipe'],
      windowsHide: true,
      env: engineEnv,
    });
    this.child = child;
    this.intentionalStop = false;

    this.startup = new Promise<void>((resolve, reject) => {
      let ready = false;
      const readyTimeout = setTimeout(() => {
        if (ready) return;
        const error = new Error('O engine JUCE não enviou o evento ready em 10 segundos.');
        this.failPending(error);
        child.kill();
        reject(error);
      }, 10_000);

      createInterface({ input: child.stdout }).on('line', (line) => {
        let message: Record<string, unknown>;
        try {
          message = JSON.parse(line) as Record<string, unknown>;
        } catch {
          console.warn('[Preseter] Saída não JSON do engine:', line);
          return;
        }

        if (message.event === 'ready') {
          ready = true;
          clearTimeout(readyTimeout);
          resolve();
          return;
        }
        if (message.event === 'scan-progress') {
          this.emit('scan-progress', typeof message.plugin === 'string' ? message.plugin : '');
          return;
        }

        const id = message.id;
        if (typeof id !== 'number') return;
        const pending = this.pending.get(id);
        if (!pending) return;
        clearTimeout(pending.timeout);
        this.pending.delete(id);
        if (message.ok === true) {
          this.reportInvalidResult(pending.command, message.result);
          pending.resolve(message.result);
        }
        else pending.reject(new Error(typeof message.error === 'string' ? message.error : 'Erro sem detalhe retornado pelo engine.'));
      });

      child.stderr.on('data', (chunk: Buffer) => {
        const output = chunk.toString().trim();
        if (output) console.warn(`[Preseter engine] ${output}`);
      });

      child.on('error', (error) => {
        clearTimeout(readyTimeout);
        this.failPending(error);
        if (!ready) reject(error);
      });

      child.on('exit', (code, signal) => {
        clearTimeout(readyTimeout);
        this.child = null;
        const error = new Error(`O engine JUCE encerrou (código ${code ?? 'null'}, sinal ${signal ?? 'null'}).`);
        this.failPending(error);
        if (!ready) reject(error);
        // Só é "queda" se o motor chegou a subir; falha de inicialização é tratada pelo request.
        if (ready && !this.intentionalStop) this.emit('crashed', error);
      });
    }).finally(() => {
      this.startup = null;
    });

    await this.startup;
  }

  private findEngine(): string | null {
    const executable = process.platform === 'win32' ? 'PreseterEngine.exe' : 'PreseterEngine';
    const candidates = [
      path.join(app.getAppPath(), 'engine', 'build', 'PreseterEngine_artefacts', 'Release', executable),
      path.join(app.getAppPath(), 'engine', 'build', 'PreseterEngine_artefacts', 'Debug', executable),
      path.join(process.resourcesPath, 'engine', executable),
    ];
    const explicitPath = process.env.PRESETER_ENGINE;
    if (explicitPath) candidates.unshift(explicitPath);
    return candidates.find((candidate) => fs.existsSync(candidate)) ?? null;
  }

  private failPending(error: Error): void {
    for (const request of this.pending.values()) {
      clearTimeout(request.timeout);
      request.reject(error);
    }
    this.pending.clear();
  }
}
