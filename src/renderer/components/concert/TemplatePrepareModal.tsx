import React, { useMemo, useState } from 'react';
import type { TemplateReadiness } from '@shared/template-requirements';
import { useAppContext } from '../../context/AppContext';

interface TemplatePrepareModalProps {
  templateId: string;
  templateName?: string;
  readiness: TemplateReadiness;
  onClose: () => void;
  /** Cria o concert mesmo com itens faltando. */
  onProceed: () => void;
}

const formatBytes = (bytes: number): string => {
  if (!Number.isFinite(bytes) || bytes <= 0) return 'tamanho desconhecido';
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(1)} GB`;
  return `${Math.max(1, Math.round(bytes / 1024 ** 2))} MB`;
};

/** Prepara um template: mostra e baixa as dependências da Loja antes de criar. */
export const TemplatePrepareModal: React.FC<TemplatePrepareModalProps> = ({
  templateId,
  templateName,
  readiness: initial,
  onClose,
  onProceed,
}) => {
  const { downloadCollection, rescanVstPlugins, openCollectionInstaller, collectionStatus, collectionProgress } =
    useAppContext();
  const [readiness, setReadiness] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** Caminho do instalador baixado (itens instaláveis da Loja). */
  const [installers, setInstallers] = useState<Record<string, string>>({});

  // Progresso do lote: só vale quando o evento é de um item que este modal está baixando.
  const batchIds = useMemo(() => new Set(readiness.missingIds), [readiness.missingIds]);
  const liveProgress = collectionProgress && batchIds.has(collectionProgress.item.id) ? collectionProgress : null;
  const overall = busy ? liveProgress?.overall ?? null : null;
  const percent = busy
    ? overall?.percent ?? liveProgress?.item.percent
    : undefined;
  const statusPercent = (id: string): number | undefined =>
    collectionStatus.find((item) => item.id === id)?.percent;

  const download = async () => {
    setBusy(true);
    setError(null);
    try {
      const result = await downloadCollection(readiness.missingIds);
      if (result) {
        const downloaded: Record<string, string> = {};
        for (const status of result.statuses) {
          if (status.filePath) downloaded[status.id] = status.filePath;
        }
        setInstallers(downloaded);
        if (!result.ok) setError('Alguns itens não foram baixados. Veja a lista abaixo.');
      }
      // Plugins novos só aparecem depois de um novo scan.
      await rescanVstPlugins();
      setReadiness(await window.electronAPI.templateReadiness(templateId));
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Falha ao baixar o que falta.');
    } finally {
      setBusy(false);
    }
  };

  const complete = readiness.missing.length === 0;

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/60 p-4" role="presentation" onMouseDown={onClose}>
      <div
        role="dialog"
        aria-label="Preparar template"
        className="w-full max-w-[520px] rounded-xl p-4 shadow-2xl"
        style={{ background: '#1C1C1E', border: '1px solid #3A3A3C' }}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-sm font-semibold text-white">Preparar template</div>
            <div className="text-[11px]" style={{ color: '#9A9AA0' }}>
              {templateName ?? templateId} · confere os itens da Loja antes de criar o concert.
            </div>
          </div>
          <button className="px-1 text-xs" style={{ color: '#9A9AA0' }} onClick={onClose} aria-label="Fechar">✕</button>
        </div>

        {complete ? (
          <p className="mt-3 text-[11px]" style={{ color: '#7BE38F' }}>
            Tudo instalado. Pode criar o concert.
          </p>
        ) : (
          <>
            <p className="mt-3 text-[11px]" style={{ color: '#C6C6CB' }}>
              Faltam <strong>{readiness.missing.length}</strong> de {readiness.total} item(ns)
              {' '}(~{formatBytes(readiness.approxBytes)}).
            </p>
            <ul className="mt-2 max-h-56 space-y-1 overflow-y-auto rounded-lg p-2" style={{ background: '#111113' }}>
              {readiness.missing.map((item) => {
                const itemPercent = busy ? statusPercent(item.id) : undefined;
                return (
                  <li key={item.id} className="flex flex-col gap-1 text-[11px] text-slate-200">
                    <span className="flex items-center justify-between gap-2">
                      <span className="min-w-0 truncate" title={item.name}>
                        {item.name}
                        <span className="ml-1 text-[9px]" style={{ color: '#6E6E73' }}>{item.kind}</span>
                      </span>
                      <span className="flex shrink-0 items-center gap-2">
                        <span className="text-[9px]" style={{ color: '#8E8E93' }}>
                          {itemPercent !== undefined ? `${Math.round(itemPercent)}%` : formatBytes(item.approxBytes)}
                        </span>
                        {installers[item.id] && (
                          <button
                            type="button"
                            className="rounded px-1.5 py-0.5 text-[9px]"
                            style={{ background: '#3A3A3C', color: '#E5E5EA' }}
                            onClick={() => void openCollectionInstaller(installers[item.id])}
                          >
                            Abrir instalador
                          </button>
                        )}
                      </span>
                    </span>
                    {itemPercent !== undefined && itemPercent < 100 && (
                      <span className="block h-0.5 overflow-hidden rounded-full" style={{ background: '#242426' }}>
                        <span
                          className="block h-full rounded-full transition-[width] duration-200"
                          style={{ width: `${itemPercent}%`, background: '#0A84FF' }}
                        />
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
            {busy && (
              <div className="mt-3" aria-live="polite">
                <div className="flex items-center justify-between gap-2 text-[10px]" style={{ color: '#9A9AA0' }}>
                  <span>
                    {overall
                      ? `Baixando ${Math.min(overall.completed + 1, overall.total)} de ${overall.total} item(ns)`
                      : 'Preparando download…'}
                  </span>
                  <span>{percent !== undefined ? `${Math.round(percent)}%` : ''}</span>
                </div>
                <div
                  role="progressbar"
                  aria-label="Progresso do download"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={percent !== undefined ? Math.round(percent) : undefined}
                  className="mt-1 h-1.5 overflow-hidden rounded-full"
                  style={{ background: '#242426' }}
                >
                  <div
                    className="h-full rounded-full transition-[width] duration-200"
                    style={{ width: `${percent ?? 15}%`, background: '#0A84FF' }}
                  />
                </div>
                {overall && overall.totalBytes > 0 && (
                  <div className="mt-1 text-right text-[9px]" style={{ color: '#6E6E73' }}>
                    {formatBytes(overall.receivedBytes)} de {formatBytes(overall.totalBytes)}
                  </div>
                )}
              </div>
            )}
            {error && <div className="mt-2 text-[10px]" style={{ color: '#FF8A80' }}>{error}</div>}
            <p className="mt-2 text-[10px] leading-relaxed" style={{ color: '#8E8E93' }}>
              Os instaladores baixados precisam ser executados manualmente. Itens manuais abrem na Loja.
              O template cria os patches; alguns instrumentos ainda podem precisar ser adicionados ao patch.
            </p>
          </>
        )}

        <div className="mt-4 flex flex-wrap justify-end gap-2">
          <button
            type="button"
            className="rounded-lg px-3 py-1.5 text-[11px]"
            style={{ background: 'rgba(255,255,255,0.06)', color: '#EDEDEF', border: '1px solid #3A3A3C' }}
            onClick={onClose}
          >
            Cancelar
          </button>
          {!complete && (
            <button
              type="button"
              className="rounded-lg px-3 py-1.5 text-[11px] font-semibold disabled:opacity-40"
              style={{ background: '#0A84FF', color: '#fff' }}
              disabled={busy || readiness.missingIds.length === 0}
              onClick={() => void download()}
            >
              {busy ? 'Baixando…' : 'Baixar o que falta'}
            </button>
          )}
          {complete && (
            <button
              type="button"
              className="rounded-lg px-3 py-1.5 text-[11px] font-semibold disabled:opacity-40"
              style={{ background: '#30D158', color: '#0B1A10' }}
              disabled={busy}
              onClick={onProceed}
            >
              Criar concert
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
