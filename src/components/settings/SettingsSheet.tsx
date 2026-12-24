'use client';

import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import Sheet from '@/components/ui/Sheet';

type SettingsSheetProps = {
  open: boolean;
  onClose: () => void;
  /** Igual en todas las pantallas: `ReadingOptions`. */
  reading: ReactNode;
  /** Lo propio de cada pantalla. */
  own: { label: string; content: ReactNode };
};

/** Los ajustes de una canción, al tocar y al cantar. Vuelve a abrir en la solapa que quedó. */
export default function SettingsSheet({ open, onClose, reading, own }: SettingsSheetProps) {
  const [tab, setTab] = useState(0);
  const id = useId();
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const tabs = [{ label: 'Lectura', content: reading }, own];

  function move(event: KeyboardEvent) {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    const next = 1 - tab;
    setTab(next);
    buttons.current[next]?.focus();
  }

  return (
    <Sheet open={open} onClose={onClose} title='Ajustes'>
      {/* Las dos solapas ocupan lo mismo: al pasar de una a otra la hoja no salta. */}
      <div className='flex min-h-[calc(90dvh-94px)] lg:min-h-[calc(90dvh-120px)] flex-col'>
        <div role='tablist' aria-label='Ajustes' onKeyDown={move} className='sticky top-0 z-10 mb-4 grid grid-cols-2 border-b border-border bg-surface'>
          {tabs.map(({ label }, i) => (
            <button
              key={label}
              ref={(node) => {
                buttons.current[i] = node;
              }}
              type='button'
              role='tab'
              id={`${id}-tab-${i}`}
              aria-selected={i === tab}
              aria-controls={`${id}-panel`}
              tabIndex={i === tab ? 0 : -1}
              onClick={() => setTab(i)}
              className={`-mb-px h-11 border-b-2 text-[15px] font-semibold transition-colors focus-visible:-outline-offset-2 ${
                i === tab ? 'border-brand text-text' : 'border-transparent text-muted hover:text-text'
              }`}>
              {label}
            </button>
          ))}
        </div>
        <div key={tab} role='tabpanel' id={`${id}-panel`} aria-labelledby={`${id}-tab-${tab}`} className='flex flex-col gap-5'>
          {tabs[tab].content}
        </div>
      </div>
    </Sheet>
  );
}
