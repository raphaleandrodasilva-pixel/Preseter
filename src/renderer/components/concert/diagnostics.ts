import type { EngineDiagnostics } from '@shared/types';

/** Carga média acima disto fica amarela; o pico acima de `LOAD_DANGER` conta como sobrecarga. */
export const LOAD_WARN = 0.7;
export const LOAD_DANGER = 0.9;
/** Redução do limitador de saída (dB) a partir da qual o som está alto demais. */
export const LIMITER_WARN_DB = 3;

export type DiagnosticsLevel = 'ok' | 'warn' | 'danger';

export interface DiagnosticsSummary {
  /** Carga média e pico do áudio em % (null sem áudio ligado). */
  loadPct: number | null;
  peakPct: number | null;
  /** CPU do processo do motor em % de um núcleo, entre duas leituras. */
  engineCpuPct: number | null;
  rssMb: number | null;
  xruns: number | null;
  /** Falhas novas desde a leitura anterior. */
  newXruns: number;
  level: DiagnosticsLevel;
  /** Motivos do alerta, já em texto para a tela. */
  reasons: string[];
}

const pct = (value: number) => Math.round(value * 1000) / 10;

type RealtimeState = NonNullable<NonNullable<EngineDiagnostics['audio']>['realtime']>;

/** Texto da prioridade da thread de áudio para a tela. */
export function realtimeLabel(state: RealtimeState | undefined, priority = 0): string {
  switch (state) {
    case 'rtkit': return `Tempo real (rtkit, prioridade ${priority})`;
    case 'limits': return `Tempo real (prioridade ${priority})`;
    case 'host': return `Tempo real pelo servidor de áudio (prioridade ${priority})`;
    case 'pending': return 'Pedindo tempo real…';
    case 'demoted': return 'Rebaixada: o motor passou do limite de CPU contínua';
    case 'normal': return 'Sem tempo real: o sistema recusou (rtkit ausente?)';
    default: return '—';
  }
}

export const isRealtime = (state: RealtimeState | undefined) =>
  state === 'rtkit' || state === 'limits' || state === 'host';

/**
 * Resume uma leitura do motor. `previous` e `elapsedMs` vêm da leitura anterior e
 * servem para a CPU do processo e para as falhas novas.
 */
export function summarizeDiagnostics(
  current: EngineDiagnostics,
  previous: EngineDiagnostics | null,
  elapsedMs: number
): DiagnosticsSummary {
  const audio = current.running ? current.audio ?? null : null;
  const loadPct = audio ? pct(audio.load) : null;
  const peakPct = audio ? pct(audio.peakLoad) : null;
  const xruns = audio ? audio.xruns : null;
  const previousXruns = previous?.audio?.xruns;
  // O contador zera quando o áudio reinicia: aí não há falha nova a contar.
  const newXruns = xruns !== null && previousXruns !== undefined && xruns > previousXruns
    ? xruns - previousXruns
    : 0;

  const cpuNow = current.process.cpuSeconds;
  const cpuBefore = previous?.process.cpuSeconds;
  const engineCpuPct = cpuNow !== undefined && cpuBefore !== undefined && elapsedMs > 0 && cpuNow >= cpuBefore
    ? Math.round(((cpuNow - cpuBefore) * 1000 / elapsedMs) * 1000) / 10
    : null;

  const rssMb = current.process.rssBytes ? Math.round(current.process.rssBytes / (1024 * 1024)) : null;

  const reasons: string[] = [];
  let level: DiagnosticsLevel = 'ok';
  if (newXruns > 0) {
    level = 'danger';
    reasons.push(newXruns === 1 ? '1 falha de áudio agora' : `${newXruns} falhas de áudio agora`);
  }
  if (audio && audio.peakLoad >= LOAD_DANGER) {
    level = 'danger';
    reasons.push(`pico de carga ${peakPct}%`);
  } else if (audio && audio.load >= LOAD_WARN) {
    if (level === 'ok') level = 'warn';
    reasons.push(`carga média ${loadPct}%`);
  }
  if (audio && (audio.realtime === 'normal' || audio.realtime === 'demoted')) {
    if (level === 'ok') level = 'warn';
    reasons.push('áudio sem prioridade de tempo real');
  }
  const limiterDb = audio?.limiterReductionDb ?? 0;
  if (limiterDb >= LIMITER_WARN_DB) {
    if (level === 'ok') level = 'warn';
    reasons.push(`limitador segurando ${Math.round(limiterDb)} dB: baixe o volume`);
  }
  for (const layer of current.layers) {
    if (layer.maxVoices > 0 && layer.voices >= layer.maxVoices) {
      if (level === 'ok') level = 'warn';
      reasons.push(`${layer.name || layer.id}: vozes no limite (${layer.voices})`);
    }
  }

  return { loadPct, peakPct, engineCpuPct, rssMb, xruns, newXruns, level, reasons };
}

/** Papel da camada na troca de patch, em texto curto. */
export function roleLabel(role: EngineDiagnostics['layers'][number]['role'], pinned: boolean): string {
  if (pinned) return 'fixo';
  switch (role) {
    case 'active': return 'atual';
    case 'lingering': return 'anterior (caudas)';
    case 'adopted': return 'chegando';
    case 'staged': return 'preparado';
    default: return role;
  }
}
