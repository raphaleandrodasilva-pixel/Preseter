/**
 * Conversões de valor (normalizado 0..1 → texto na unidade do instrumento) e
 * tabelas compartilhadas pelas janelas dos instrumentos nativos (visual novo e
 * clássico).
 */

/** % com casas decimais opcionais. */
export const pct = (value: number, decimals = 0) => `${(value * 100).toFixed(decimals)}%`;

/** Valor bipolar (-50..50) em %. */
export const bipolar = (value: number, decimals = 0) => `${(value * 100 - 50).toFixed(decimals)}%`;

export const pctOrOff = (value: number, decimals = 0) =>
  value < 0.05 ? 'desligado' : `${(200 * value - 100).toFixed(decimals)}%`;

/** Segundos a partir de uma constante de tempo; abaixo de 1 s mostra ms. */
export const timeFromTau = (tau: number): string => {
  if (!Number.isFinite(tau) || tau > 60) return 'infinito';
  return tau >= 1 ? `${tau.toFixed(2)} s` : `${Math.max(0.1, tau * 1000).toFixed(1)} ms`;
};

export const dxTime = (coefficient: number): string => {
  // O MDA guarda o coeficiente exp(-1/(sr*tau)); só o tau interessa na tela.
  const tau = 1 / Math.exp(coefficient);
  return timeFromTau(tau);
};

export const JX_MODES: Array<{ label: string; mode: number }> = [
  { label: 'POLY', mode: 0 },
  { label: 'P-LEGATO', mode: 2 },
  { label: 'P-GLIDE', mode: 3 },
  { label: 'MONO', mode: 4 },
  { label: 'M-LEGATO', mode: 6 },
  { label: 'M-GLIDE', mode: 7 },
];

export const jxModeOf = (value: number) => Math.min(7, Math.floor(7.9 * value));

export const jxModeActive = (current: number, mode: number) =>
  mode === 0 ? current <= 1 : mode === 4 ? (current === 4 || current === 5) : current === mode;

export const DRAW_BARS: Array<[string, string]> = [
  ["Drawbar 16'", "16'"],
  ["Drawbar 5 1/3'", "5⅓'"],
  ["Drawbar 8'", "8'"],
  ["Drawbar 4'", "4'"],
  ["Drawbar 2 2/3'", "2⅔'"],
  ["Drawbar 2'", "2'"],
  ["Drawbar 1 3/5'", "1⅗'"],
  ["Drawbar 1 1/3'", "1⅓'"],
  ["Drawbar 1'", "1'"],
];

/** Cor do puxador de cada drawbar (marrom = sub/fundamental, branco = harmônicos, preto = quintas). */
export const DRAW_BAR_CAPS = ['#8a5a3c', '#8a5a3c', '#e8e3d8', '#e8e3d8', '#2a2d33', '#e8e3d8', '#2a2d33', '#2a2d33', '#e8e3d8'];

/** Tipos de filtro do rotativo do setBfree (eqcomp: 0..8). */
export const ORGAN_FILTER_TYPES = ['LPF', 'HPF', 'BPF 0', 'BPF 1', 'Notch', 'Allpass', 'Peaking', 'Low shelf', 'High shelf'];

export const LESLIE_PARAM = 'Leslie (0 parado, 1 lento, 2 rapido, 3 freio)';

export interface EnvelopeShape {
  /** 0..1 — ataque. */
  attack: number;
  /** 0..1 — decaimento. */
  decay: number;
  /** 0..1 — nível de sustain. */
  sustain: number;
  /** 0..1 — release. */
  release: number;
}

/** Caminho SVG (viewBox 100x40) desenhado a partir dos próprios parâmetros. */
export function envelopePath ({ attack, decay, sustain, release }: EnvelopeShape): string {
  const top = 4;
  const bottom = 36;
  const sustainY = bottom - Math.max(0, Math.min(1, sustain)) * (bottom - top);
  const attackWidth = 5 + 18 * attack;
  const decayWidth = 8 + 24 * decay;
  const holdWidth = 14;
  const releaseWidth = 5 + 18 * release;
  const total = attackWidth + decayWidth + holdWidth + releaseWidth;
  const x = (width: number) => ((width / total) * 100).toFixed(2);
  const curve = (from: number, to: number, steps: number): string[] => {
    const points: string[] = [];
    const span = 1 - Math.exp(-4);
    for (let step = 1; step <= steps; step += 1) {
      const t = step / steps;
      const level = from + (to - from) * ((1 - Math.exp(-4 * t)) / span);
      points.push(level.toFixed(2));
    }
    return points;
  };

  const parts: string[] = [`M 0 ${bottom}`];
  curve(bottom, top, 6).forEach((level, index) => {
    parts.push(`L ${x((attackWidth * (index + 1)) / 6)} ${level}`);
  });
  let offset = attackWidth;
  curve(top, sustainY, 10).forEach((level, index) => {
    parts.push(`L ${x(offset + (decayWidth * (index + 1)) / 10)} ${level}`);
  });
  offset += decayWidth;
  parts.push(`L ${x(offset + holdWidth)} ${sustainY.toFixed(2)}`);
  offset += holdWidth;
  curve(sustainY, bottom, 8).forEach((level, index) => {
    parts.push(`L ${x(offset + (releaseWidth * (index + 1)) / 8)} ${level}`);
  });
  return parts.join(' ');
}
