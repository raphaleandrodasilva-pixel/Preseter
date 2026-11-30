/**
 * Descarta trocas de patch que foram superadas por outra antes de começar.
 *
 * A carga que já está rodando termina (o engine não tem cancelamento seguro no
 * meio do stageLoad); só as que estavam na fila são puladas. O estado final é
 * sempre o último patch pedido, sem carregar os intermediários.
 */
export class PatchLoadDebounce {
  private lastRequested: string | null = null;

  /** Chamado na hora do pedido (antes de entrar na fila). */
  request (presetId: string): void {
    this.lastRequested = presetId;
  }

  /** A tarefa da fila só roda se ainda for o último pedido. */
  shouldRun (presetId: string): boolean {
    return this.lastRequested === presetId;
  }
}
