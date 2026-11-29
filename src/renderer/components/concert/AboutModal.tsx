import React, { useEffect, useState } from 'react';
import { CREDITS } from '@shared/credits';
import { ModalShell } from '../ui/ModalShell';

interface AboutModalProps {
  onClose: () => void;
}

/** Janela "Sobre o Preseter" aberta pelo menu Ajuda. */
export const AboutModal: React.FC<AboutModalProps> = ({ onClose }) => {
  const [version, setVersion] = useState('');

  useEffect(() => {
    void window.electronAPI.getAppVersion().then(setVersion).catch(() => setVersion(''));
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <ModalShell label="Sobre" title="Preseter" onClose={onClose} maxWidth="max-w-2xl">
      <div className="max-h-[75vh] space-y-5 overflow-y-auto p-5 text-xs" style={{ color: '#C6C6CB' }}>
        <div className="space-y-2">
          <p className="text-sm font-semibold text-white">Performance ao vivo para tecladistas</p>
          <p>
            Aplicativo de performance ao vivo estilo Mainstage e Gig Performer: organize patches,
            sets e concerts, carregue VST3/LV2, use o sampler, o MIDI externo e os instrumentos
            nativos do Preseter.
          </p>
          {version && (
            <p className="font-mono text-[10px]" style={{ color: '#8E8E93' }}>
              Versão {version}
            </p>
          )}
        </div>

        {CREDITS.map((group) => (
          <section key={group.title} className="hw-inset p-3">
            <h4 className="hw-label mb-1">{group.title}</h4>
            {group.note && (
              <p className="mb-2 text-[10px]" style={{ color: '#8E8E93' }}>{group.note}</p>
            )}
            <ul className="space-y-1.5">
              {group.entries.map((entry) => (
                <li key={entry.name} className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className="font-semibold text-white">
                    {entry.name}
                    <span className="ml-2 font-normal" style={{ color: '#8E8E93' }}>
                      {entry.use}
                    </span>
                  </span>
                  <span className="font-mono text-[10px]" style={{ color: '#8E8E93' }}>
                    {entry.license}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ))}

        <p className="text-[10px]" style={{ color: '#8E8E93' }}>
          O Preseter é distribuído sob AGPL-3.0-or-later. As licenças completas dos projetos de
          terceiros acompanham o instalador na pasta <span className="font-mono">licenses</span>.
          O código-fonte de cada componente está disponível no repositório de origem de cada
          projeto; os ports e alterações do Preseter estão neste repositório.
        </p>
      </div>
    </ModalShell>
  );
};
