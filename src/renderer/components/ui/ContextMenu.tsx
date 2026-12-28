import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

export interface ContextMenuItem {
  label: string;
  /** Atalho mostrado à direita ("Ctrl+D"). */
  shortcut?: string;
  onSelect?: () => void;
  disabled?: boolean;
  danger?: boolean;
}

/** Item ou separador ('-'). */
export type ContextMenuEntry = ContextMenuItem | '-';

interface ContextMenuProps {
  x: number;
  y: number;
  items: ContextMenuEntry[];
  onClose: () => void;
}

/** Menu do botão direito: abre no ponteiro, fecha com Esc, clique fora ou ao escolher. */
export const ContextMenu: React.FC<ContextMenuProps> = ({ x, y, items, onClose }) => {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ left: x, top: y });

  useLayoutEffect(() => {
    const menu = ref.current;
    if (!menu) return;
    const { width, height } = menu.getBoundingClientRect();
    setPos({
      left: Math.max(4, Math.min(x, window.innerWidth - width - 4)),
      top: Math.max(4, Math.min(y, window.innerHeight - height - 4)),
    });
  }, [x, y]);

  useEffect(() => {
    const onPointer = (event: PointerEvent) => {
      if (!ref.current?.contains(event.target as Node)) onClose();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('pointerdown', onPointer, true);
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('blur', onClose);
    return () => {
      window.removeEventListener('pointerdown', onPointer, true);
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('blur', onClose);
    };
  }, [onClose]);

  // Portal: o canvas usa transform (zoom), que deslocaria um menu fixed.
  return createPortal(
    <div
      ref={ref}
      role="menu"
      className="fixed z-[100] min-w-[220px] rounded-lg border py-1 shadow-2xl"
      style={{ left: pos.left, top: pos.top, background: '#1C1C1E', borderColor: '#3A3A3C' }}
      onContextMenu={(event) => event.preventDefault()}
    >
      {items.map((entry, index) =>
        entry === '-' ? (
          <div key={`sep-${index}`} className="my-1 h-px" style={{ background: '#3A3A3C' }} />
        ) : (
          <button
            key={`${entry.label}-${index}`}
            role="menuitem"
            type="button"
            disabled={entry.disabled}
            className="flex w-full items-center justify-between gap-4 px-3 py-1.5 text-left text-xs hover:bg-[#2C2C2E] disabled:opacity-40 disabled:hover:bg-transparent"
            style={{ color: entry.danger ? '#FF6961' : '#EDEDEF' }}
            onClick={() => {
              onClose();
              entry.onSelect?.();
            }}
          >
            <span>{entry.label}</span>
            {entry.shortcut && <span className="font-mono text-[10px]" style={{ color: '#8E8E93' }}>{entry.shortcut}</span>}
          </button>
        )
      )}
    </div>,
    document.body
  );
};
