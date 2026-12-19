/**
 * Proteção contra loop de quedas do motor (roteiro P3).
 *
 * Depois de uma queda o app reinicia o motor e recarrega o último patch. Se o
 * próprio patch derruba o motor (plugin com defeito), isso vira um loop: cai,
 * recarrega, cai... Com `maxCrashes` quedas dentro de `windowMs`, a recuperação
 * volta o motor sem recarregar o patch.
 */
export class CrashLoopGuard {
  private crashes: number[] = [];

  constructor(private readonly maxCrashes = 3, private readonly windowMs = 60_000) {}

  /** Registra uma queda e diz se ainda é seguro recarregar o patch. */
  recordCrash(now = Date.now()): boolean {
    this.crashes = this.crashes.filter((time) => now - time < this.windowMs);
    this.crashes.push(now);
    return this.crashes.length < this.maxCrashes;
  }

  /** Quedas dentro da janela (para a mensagem ao usuário). */
  get recentCrashes(): number {
    return this.crashes.length;
  }

  /** O usuário escolheu outro patch: o histórico de quedas recomeça. */
  reset(): void {
    this.crashes = [];
  }
}
