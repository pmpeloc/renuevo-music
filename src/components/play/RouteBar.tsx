'use client';

import { useEffect, useRef } from 'react';
import { ListOrdered } from 'lucide-react';
import IconButton from '@/components/ui/IconButton';
import type { Section } from '@/lib/chart';

type RouteBarProps = {
  sections: Section[];
  route: string[];
  /** Qué lugar del recorrido se está tocando. */
  active: number;
  onGo: (index: number) => void;
  /** Cambiar el orden solo para este servicio. Desde el catálogo no hay servicio y no aparece. */
  onEdit?: () => void;
};

/** El recorrido completo, con las repeticiones. Los botones miden 28 px; el área táctil llega a 44. */
export default function RouteBar({ sections, route, active, onGo, onEdit }: RouteBarProps) {
  const activeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    activeRef.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [active]);

  return (
    <>
      <nav aria-label='Recorrido' className='no-scrollbar min-w-0 flex-1 overflow-x-auto py-2'>
        <ol className='flex gap-1'>
          {route.map((id, i) => {
            const title = sections.find((section) => section.id === id)?.title ?? id;
            return (
              <li key={i} className='flex min-w-8 flex-1'>
                <button
                  ref={i === active ? activeRef : undefined}
                  type='button'
                  aria-label={title}
                  aria-current={i === active ? 'true' : undefined}
                  title={title}
                  onClick={() => onGo(i)}
                  className={`relative h-7 w-full rounded-[7px] border px-1 text-xs font-semibold whitespace-nowrap after:absolute after:-inset-x-0.5 after:-inset-y-2 after:content-[''] ${
                    i === active ? 'border-button bg-button text-white' : 'border-border bg-surface text-muted hover:text-text'
                  }`}>
                  {id}
                </button>
              </li>
            );
          })}
        </ol>
      </nav>
      {onEdit && <IconButton label='Cambiar el orden solo para este servicio' icon={ListOrdered} onClick={onEdit} />}
    </>
  );
}
