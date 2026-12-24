'use client';
import { useEffect, useRef } from 'react';
import { scrollBehavior } from '@/lib/scroll';
import type { SingLine } from '@/lib/sing/arrange';

type LyricLinesProps = {
  lines: SingLine[];
  /** La que hay que cantar. */
  current: number | null;
  onSing: (line: number) => void;
};

export default function LyricLines({ lines, current, onSing }: LyricLinesProps) {
  const box = useRef<HTMLDivElement>(null);

  // Se puede desplazar con el dedo; al cambiar de línea vuelve a la que toca, un poco más abajo del borde.
  useEffect(() => {
    const line = current === null ? null : (box.current?.children[current] as HTMLElement | undefined);
    if (!box.current || !line) return;
    box.current.scrollTo({ top: Math.max(0, line.offsetTop - box.current.clientHeight * 0.3), behavior: scrollBehavior() });
  }, [current]);

  return (
    <div ref={box} role='group' aria-label='Letra: tocá una línea para cantar desde ahí' className='no-scrollbar relative min-h-[140px] flex-1 overflow-y-auto'>
      {lines.map(({ text, part }, i) => (
        <button
          key={i}
          type='button'
          aria-current={i === current ? 'true' : undefined}
          onClick={() => onSing(i)}
          className={`my-[3px] block w-full rounded-[14px] border-2 px-3 py-[7px] text-left text-[26px] leading-[1.45] transition-colors focus-visible:-outline-offset-2 motion-reduce:transition-none ${
            i === current ? 'border-brand bg-tint text-text' : 'border-transparent text-muted hover:bg-surface'
          }`}>
          {part && <span className='block text-sm leading-[1.3] font-semibold text-accent-text'>{part}</span>}
          {text}
        </button>
      ))}
    </div>
  );
}
