'use client';
import { useEffect, useRef } from 'react';
import ChartLine, { type ChartView } from '@/components/chart/ChartLine';
import type { Segment } from '@/lib/chart';
import { scrollBehavior } from '@/lib/scroll';
import type { SingLine } from '@/lib/sing/arrange';

type LyricLinesProps = {
  lines: SingLine[];
  /** La que hay que cantar. */
  current: number | null;
  /** Los acordes de cada línea y cómo se escriben; `null`: ocultos. */
  chords: { rows: Segment[][][]; view: Omit<ChartView, 'content'> } | null;
  /** Si es de solo música, los compases que faltan para cantar. */
  rest: number | null;
  /** El acorde de la entrada, mientras suena: la parte de antes de la voz no se toca entera. */
  entry: string | null;
  onSing: (line: number) => void;
};

export default function LyricLines({ lines, current, chords, rest, entry, onSing }: LyricLinesProps) {
  const box = useRef<HTMLDivElement>(null);

  // Se puede desplazar con el dedo; al cambiar de línea vuelve a la que toca, un poco más abajo del borde.
  // También cuando la lista cambia de alto, por ejemplo al abrir «Sonido».
  useEffect(() => {
    const list = box.current;
    const line = current === null ? null : (list?.children[current] as HTMLElement | undefined);
    if (!list || !line) return;
    const show = () => list.scrollTo({ top: Math.max(0, line.offsetTop - list.clientHeight * 0.3), behavior: scrollBehavior() });
    show();
    let height = list.clientHeight;
    const observer = new ResizeObserver(() => {
      if (list.clientHeight === height) return;
      height = list.clientHeight;
      show();
    });
    observer.observe(list);
    return () => observer.disconnect();
  }, [current]);

  return (
    <div ref={box} role='group' aria-label='Letra: tocá una línea para cantar desde ahí' className='no-scrollbar relative min-h-[140px] flex-1 overflow-y-auto pb-[30%]'>
      {lines.map(({ text, part, music }, i) => (
        <button
          key={i}
          type='button'
          aria-label={chords && !music ? [part, text].filter(Boolean).join(': ') : undefined}
          aria-current={i === current ? 'true' : undefined}
          onClick={() => onSing(i)}
          className={`my-[3px] block w-full rounded-[14px] border-2 px-3 py-[7px] text-left transition-colors focus-visible:-outline-offset-2 motion-reduce:transition-none ${
            i === current ? 'border-brand bg-tint text-text' : 'border-transparent text-muted hover:bg-surface'
          }`}>
          {part && <span className='block text-sm leading-[1.3] font-semibold text-accent-text'>{part}</span>}
          {/* El tamaño va acá: `globals.css` hace que los botones hereden la letra, y en el botón no se aplica. */}
          {music ? (
            <span className='block text-lg leading-[1.45] tabular-nums'>
              {i === current && entry !== null ? `Entrada corta: 2 compases en ${entry}. Para hacerla entera, tocá acá.` : i === current && rest !== null ? `Solo música: ${rest === 1 ? 'falta 1 compás' : `faltan ${rest} compases`}` : 'Solo música, no se canta'}
            </span>
          ) : (
            !chords && <span className='block text-[26px] leading-[1.45]'>{text}</span>
          )}
          {chords && !(music && i === current && entry !== null) && (
            <span className={`block leading-[1.22] ${music ? 'text-base' : 'text-[22px]'}`}>
              {chords.rows[i].map((row, j) => (
                <ChartLine key={j} line={row} content={music ? 'chords' : 'both'} {...chords.view} />
              ))}
            </span>
          )}
        </button>
      ))}
    </div>
  );
}
