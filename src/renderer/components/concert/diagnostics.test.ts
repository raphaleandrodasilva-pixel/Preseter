import { describe, expect, it } from 'vitest';
import type { EngineDiagnostics } from '@shared/types';
import { isRealtime, realtimeLabel, roleLabel, summarizeDiagnostics } from './diagnostics';

function snapshot(overrides: Partial<EngineDiagnostics> = {}, audio: Partial<NonNullable<EngineDiagnostics['audio']>> = {}): EngineDiagnostics {
  return {
    running: true,
    audio: {
      type: 'ALSA', device: 'onboard', sampleRate: 48000, bufferSize: 256, blockMs: 5.33,
      outputLatencyMs: 10, inputLatencyMs: 0, load: 0.2, peakLoad: 0.3, xruns: 0, maxGapMs: 6,
      ...audio,
    },
    process: { rssBytes: 512 * 1024 * 1024, cpuSeconds: 10 },
    layers: [],
    totalVoices: 0,
    samplerCache: { files: 0, entries: 0, maxFiles: 16, maxEntries: 128, hits: 0, misses: 0, evictions: 0 },
    midi: { received: 0, delivered: 0 },
    ...overrides,
  };
}

describe('prioridade de tempo real', () => {
  it('avisa quando o áudio roda sem tempo real', () => {
    const summary = summarizeDiagnostics(snapshot({}, { realtime: 'normal' }), null, 1000);
    expect(summary.level).toBe('warn');
    expect(summary.reasons).toContain('áudio sem prioridade de tempo real');
    expect(summarizeDiagnostics(snapshot({}, { realtime: 'rtkit', realtimePriority: 20 }), null, 1000).level).toBe('ok');
  });

  it('descreve cada estado', () => {
    expect(realtimeLabel('rtkit', 20)).toContain('prioridade 20');
    expect(realtimeLabel('demoted')).toMatch(/Rebaixada/);
    expect(isRealtime('host')).toBe(true);
    expect(isRealtime('pending')).toBe(false);
  });
});

describe('summarizeDiagnostics', () => {
  it('fica ok com carga baixa e sem falhas', () => {
    const summary = summarizeDiagnostics(snapshot(), null, 1000);
    expect(summary.level).toBe('ok');
    expect(summary.loadPct).toBe(20);
    expect(summary.peakPct).toBe(30);
    expect(summary.rssMb).toBe(512);
    expect(summary.engineCpuPct).toBeNull();
    expect(summary.reasons).toEqual([]);
  });

  it('calcula a CPU do motor entre duas leituras', () => {
    const before = snapshot({ process: { cpuSeconds: 10 } });
    const after = snapshot({ process: { cpuSeconds: 10.25 } });
    expect(summarizeDiagnostics(after, before, 1000).engineCpuPct).toBe(25);
  });

  it('marca falhas novas como perigo', () => {
    const before = snapshot({}, { xruns: 2 });
    const after = snapshot({}, { xruns: 5 });
    const summary = summarizeDiagnostics(after, before, 1000);
    expect(summary.newXruns).toBe(3);
    expect(summary.level).toBe('danger');
    expect(summary.reasons[0]).toBe('3 falhas de áudio agora');
  });

  it('não conta falha quando o contador zera (áudio reiniciado)', () => {
    const summary = summarizeDiagnostics(snapshot({}, { xruns: 0 }), snapshot({}, { xruns: 7 }), 1000);
    expect(summary.newXruns).toBe(0);
    expect(summary.level).toBe('ok');
  });

  it('avisa com carga média alta e acusa pico perto do bloco inteiro', () => {
    expect(summarizeDiagnostics(snapshot({}, { load: 0.75, peakLoad: 0.8 }), null, 1000).level).toBe('warn');
    const peak = summarizeDiagnostics(snapshot({}, { load: 0.5, peakLoad: 0.95 }), null, 1000);
    expect(peak.level).toBe('danger');
    expect(peak.reasons).toEqual(['pico de carga 95%']);
  });

  it('avisa quando uma camada chega ao limite de vozes', () => {
    const summary = summarizeDiagnostics(snapshot({
      layers: [{ id: 'a', pluginId: 'preseter.sampler', name: 'Piano', kind: 'sampler', role: 'active', pinned: false, voices: 64, maxVoices: 64 }],
    }), null, 1000);
    expect(summary.level).toBe('warn');
    expect(summary.reasons).toEqual(['Piano: vozes no limite (64)']);
  });

  it('avisa quando o limitador de saída segura mais de 3 dB', () => {
    expect(summarizeDiagnostics(snapshot({}, { limiterReductionDb: 1 }), null, 1000).level).toBe('ok');
    const loud = summarizeDiagnostics(snapshot({}, { limiterReductionDb: 6.4 }), null, 1000);
    expect(loud.level).toBe('warn');
    expect(loud.reasons).toEqual(['limitador segurando 6 dB: baixe o volume']);
  });

  it('sem áudio ligado não mostra carga', () => {
    const summary = summarizeDiagnostics(snapshot({ running: false }), null, 1000);
    expect(summary.loadPct).toBeNull();
    expect(summary.xruns).toBeNull();
    expect(summary.level).toBe('ok');
  });
});

describe('roleLabel', () => {
  it('traduz os papéis da troca de patch', () => {
    expect(roleLabel('active', false)).toBe('atual');
    expect(roleLabel('lingering', false)).toBe('anterior (caudas)');
    expect(roleLabel('staged', false)).toBe('preparado');
    expect(roleLabel('active', true)).toBe('fixo');
  });
});
