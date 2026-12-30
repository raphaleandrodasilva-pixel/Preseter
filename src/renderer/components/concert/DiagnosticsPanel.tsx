import React, { useEffect, useRef, useState } from 'react';
import type { EngineDiagnostics } from '@shared/types';
import { LIMITER_WARN_DB, LOAD_DANGER, LOAD_WARN, isRealtime, realtimeLabel, roleLabel, summarizeDiagnostics, type DiagnosticsSummary } from './diagnostics';

const POLL_MS = 1000;

const levelColor = { ok: '#34C759', warn: '#FFD60A', danger: '#FF453A' } as const;

function LoadBar({ value }: { value: number }) {
  const color = value >= LOAD_DANGER ? levelColor.danger : value >= LOAD_WARN ? levelColor.warn : levelColor.ok;
  return (
    <div className="h-2 w-full overflow-hidden rounded bg-black/40">
      <div className="h-full" style={{ width: `${Math.min(100, value * 100)}%`, background: color }} />
    </div>
  );
}

/**
 * Configurações > Áudio > Diagnóstico: lê o motor uma vez por segundo enquanto
 * está aberto (carga do áudio, falhas, latência, memória, vozes e cache).
 */
export const DiagnosticsPanel: React.FC = () => {
  const [data, setData] = useState<EngineDiagnostics | null>(null);
  const [summary, setSummary] = useState<DiagnosticsSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const previous = useRef<{ data: EngineDiagnostics; at: number } | null>(null);
  const [exporting, setExporting] = useState(false);
  const [exportNotice, setExportNotice] = useState<string | null>(null);
  const exportBundle = async () => {
    setExporting(true);
    setExportNotice(null);
    try {
      const result = await window.electronAPI.diagnosticsExport();
      if (result.ok) setExportNotice(`Salvo em ${result.path}`);
      else if (!result.canceled) setExportNotice(`Não foi possível exportar: ${result.error ?? 'erro desconhecido'}`);
    } catch (err) {
      setExportNotice(`Não foi possível exportar: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setExporting(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    const read = async () => {
      try {
        const next = await window.electronAPI.engineDiagnostics();
        if (cancelled) return;
        const now = Date.now();
        const before = previous.current;
        setSummary(summarizeDiagnostics(next, before?.data ?? null, before ? now - before.at : 0));
        setData(next);
        setError(null);
        previous.current = { data: next, at: now };
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : String(err));
      }
    };
    void read();
    const timer = window.setInterval(() => void read(), POLL_MS);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, []);

  // Perfil de energia da CPU: lido ao abrir (muda raramente).
  const [power, setPower] = useState<{ supported: boolean; profile: string | null; available: string[]; error?: string } | null>(null);
  useEffect(() => {
    void window.electronAPI.powerProfileGet?.().then(setPower).catch(() => setPower(null));
  }, []);
  const usePerformance = async () => {
    const next = await window.electronAPI.powerProfileSet?.('performance');
    if (next) setPower(next);
  };

  const audio = data?.running ? data.audio : null;
  const label = { color: '#9A9AA0' };

  return (
    <section className="hw-inset space-y-3 p-3" data-testid="diagnostics-panel">
      <div className="flex items-center justify-between">
        <h4 className="hw-label">Diagnóstico</h4>
        {summary && (
          <span className="text-[10px] font-semibold" style={{ color: levelColor[summary.level] }} data-testid="diagnostics-level">
            {summary.level === 'ok' ? 'Tudo certo' : summary.reasons.join(' · ')}
          </span>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          className="rounded px-2 py-1 text-[10px] font-semibold"
          style={{ background: '#2C2C2E', color: '#EDEDEF', border: '1px solid #3A3A3C' }}
          disabled={exporting}
          onClick={() => void exportBundle()}
          title="Grava um arquivo com versão, sistema, áudio, motor, plugins com falha e o log recente"
        >
          {exporting ? 'Exportando…' : 'Exportar diagnóstico…'}
        </button>
        {exportNotice && <span className="truncate text-[10px]" style={label} data-testid="diagnostics-export-notice">{exportNotice}</span>}
      </div>

      {error && <p className="text-[10px]" style={{ color: levelColor.danger }}>Motor sem resposta: {error}</p>}
      {!data && !error && <p className="text-[10px]" style={label}>Lendo o motor…</p>}

      {data && summary && (
        <>
          {audio ? (
            <div className="space-y-2 text-[11px] text-slate-200">
              <div className="grid grid-cols-[110px_1fr_56px] items-center gap-2">
                <span style={label}>Carga média</span>
                <LoadBar value={audio.load} />
                <span className="text-right">{summary.loadPct}%</span>
                <span style={label}>Pico</span>
                <LoadBar value={audio.peakLoad} />
                <span className="text-right">{summary.peakPct}%</span>
              </div>
              <div className="grid grid-cols-2 gap-x-4 gap-y-1">
                <span style={label}>Buffer</span>
                <span>{audio.bufferSize} samples · {audio.blockMs.toFixed(1)} ms</span>
                <span style={label}>Sample rate</span>
                <span>{audio.sampleRate} Hz</span>
                <span style={label}>Latência saída / entrada</span>
                <span>{audio.outputLatencyMs.toFixed(1)} / {audio.inputLatencyMs.toFixed(1)} ms</span>
                <span style={label}>Limitador de saída</span>
                <span style={{ color: (audio.limiterReductionDb ?? 0) >= LIMITER_WARN_DB ? levelColor.warn : undefined }}>
                  {(audio.limiterReductionDb ?? 0) > 0.05 ? `−${(audio.limiterReductionDb ?? 0).toFixed(1)} dB` : 'sem atuar'}
                </span>
                <span style={label}>Prioridade do áudio</span>
                <span data-testid="diagnostics-realtime" style={{ color: audio.realtime && !isRealtime(audio.realtime) && audio.realtime !== 'pending' && audio.realtime !== 'unknown' ? levelColor.warn : undefined }}>
                  {realtimeLabel(audio.realtime, audio.realtimePriority)}
                </span>
                <span style={label}>Falhas aprox.</span>
                <span style={{ color: summary.newXruns > 0 ? levelColor.danger : undefined }}>
                  {audio.xruns} · maior intervalo {audio.maxGapMs.toFixed(1)} ms
                </span>
              </div>
            </div>
          ) : (
            <p className="text-[10px]" style={label}>Áudio desligado.</p>
          )}

          <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-[11px] text-slate-200">
            {power?.supported && power.profile && (
              <>
                <span style={label}>Perfil de energia</span>
                <span className="flex items-center gap-2" data-testid="diagnostics-power">
                  <span style={{ color: power.profile === 'performance' ? undefined : levelColor.warn }}>{power.profile}</span>
                  {power.profile !== 'performance' && power.available.includes('performance') && (
                    <button type="button" className="rounded px-1.5 py-0.5 text-[10px] font-semibold" style={{ background: '#0A84FF', color: '#fff' }} onClick={() => void usePerformance()}>
                      Usar performance
                    </button>
                  )}
                  {power.error && <span className="text-[10px]" style={{ color: levelColor.danger }}>{power.error}</span>}
                </span>
              </>
            )}
            <span style={label}>Memória do motor</span>
            <span>{summary.rssMb !== null ? `${summary.rssMb} MB` : '—'}</span>
            <span style={label}>CPU do motor</span>
            <span>{summary.engineCpuPct !== null ? `${summary.engineCpuPct}% de um núcleo` : '—'}</span>
            <span style={label}>Vozes ativas</span>
            <span data-testid="diagnostics-voices">{data.totalVoices}</span>
            <span style={label}>Samples no cache</span>
            <span>
              {data.samplerCache.files}/{data.samplerCache.maxFiles} arquivos · {data.samplerCache.entries}/{data.samplerCache.maxEntries} programas
            </span>
            <span style={label}>Cache: acertos / carregados / descartes</span>
            <span>{data.samplerCache.hits} / {data.samplerCache.misses} / {data.samplerCache.evictions}</span>
            <span style={label}>MIDI recebidas / entregues</span>
            <span>{data.midi.received} / {data.midi.delivered}</span>
          </div>

          {data.layers.length > 0 && (
            <table className="w-full text-[11px] text-slate-200">
              <thead>
                <tr style={label}>
                  <th className="text-left font-normal">Camada</th>
                  <th className="text-left font-normal">Situação</th>
                  <th className="text-right font-normal">Vozes</th>
                </tr>
              </thead>
              <tbody>
                {data.layers.map((layer) => (
                  <tr key={layer.id}>
                    <td className="truncate pr-2">{layer.name || layer.pluginId || layer.id}</td>
                    <td style={label}>{roleLabel(layer.role, layer.pinned)}</td>
                    <td className="text-right">
                      {layer.kind === 'plugin' ? '—' : layer.maxVoices > 0 ? `${layer.voices}/${layer.maxVoices}` : layer.voices}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </>
      )}
    </section>
  );
};
