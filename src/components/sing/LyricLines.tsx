'use client';
import { useEffect, useImperativeHandle, useRef, type Ref } from 'react';
import ChartLine, { Syllables, type ChartView } from '@/components/chart/ChartLine';
import { useFollower } from '@/hooks/useFollower';
import { hasWords, type Segment } from '@/lib/chart';
import { scrollBehavior } from '@/lib/scroll';
import type { SingLine } from '@/lib/sing/arrange';

/** Pinta una sílaba mientras se canta y un acorde cuando suena; `clear` despinta todo. */
export type Painter = { sing(line: number, index: number, seconds: number): void; chord(line: number, index: number, seconds: number): void; clear(): void };

type LyricLinesProps = {
  lines: SingLine[];
  /** La que hay que cantar. */
  current: number | null;
  /** Los acordes de cada línea y cómo se escriben; `null`: ocultos. */
  chords: { rows: Segment[][][]; view: Omit<ChartView, 'content'> } | null;
  /** La letra, en px. */
  size: number;
  /** Si es de solo música, los compases que le quedan. */
  rest: number | null;
  /** Sin esto solo se mira. */
  onSing?: (line: number) => void;
  painter: Ref<Painter>;
};

/** En una ministración se canta o se ora libre: no hay letra que seguir, pero tampoco es solo música. */
const free = (part: string | null) => /^ministraci[oó]n/i.test(part ?? '');

export default function LyricLines({ lines, current, chords, size, rest, onSing, painter }: LyricLinesProps) {
  const box = useRef<HTMLDivElement>(null);
  const follower = useFollower(box);

  // Se pinta sin pasar por React: son varias sílabas por segundo.
  useImperativeHandle(painter, () => {
    const wash = (within: Element | null | undefined) =>
      within?.querySelectorAll<HTMLElement>('[data-painted]').forEach((piece) => {
        piece.getAnimations().forEach((animation) => animation.cancel());
        delete piece.dataset.painted;
      });
    // Solo las de antes: el primer acorde de la que sigue puede sonar mientras todavía se canta esta.
    const before = (line: number) => [...(box.current?.children ?? [])].slice(0, line).forEach(wash);
    const paint = (pieces: HTMLElement[], seconds: number) => {
      const letters = pieces.reduce((sum, { textContent }) => sum + textContent!.length, 0);
      const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
      let delay = 0;
      for (const piece of pieces) {
        const duration = (seconds * 1000 * piece.textContent!.length) / letters;
        piece.dataset.painted = '';
        piece.animate({ backgroundSize: ['0% 100%, auto', '100% 100%, auto'] }, { duration: still ? 0 : duration, delay, fill: 'both' });
        delay += duration;
      }
    };
    return {
      clear: () => wash(box.current),
      sing(line, index, seconds) {
        // La línea de antes se despinta recién cuando empieza la voz de esta. Un acorde de esta que ya sonó queda pintado.
        before(line);
        // Un acorde puede partir una sílaba en dos: cada pedazo se lleva su parte del tiempo.
        paint([...(box.current?.children[line]?.querySelectorAll<HTMLElement>(`[data-sung="${index}"]`) ?? [])], seconds);
      },
      chord(line, index, seconds) {
        const now = box.current?.children[line];
        // Si no tiene voz medida, la línea de antes se despinta con el primer acorde de esta.
        if (now && !now.querySelector('[data-sung]')) before(line);
        const chord = now?.querySelectorAll<HTMLElement>('[data-chord]')[index];
        if (chord) paint([chord], seconds);
      },
    };
  }, []);

  // Se puede desplazar con el dedo; un rato después de soltarla vuelve a la línea que toca, un poco más abajo del borde.
  // También cuando la lista cambia de alto, por ejemplo al girar el celular.
  useEffect(() => {
    const list = box.current;
    const line = current === null ? null : (list?.children[current] as HTMLElement | undefined);
    if (!list || !line) return;
    const show = () => list.scrollTo({ top: Math.max(0, line.offsetTop - list.clientHeight * 0.3), behavior: scrollBehavior() });
    follower.current?.follow(show);
    let height = list.clientHeight;
    const observer = new ResizeObserver(() => {
      if (list.clientHeight === height) return;
      height = list.clientHeight;
      show();
    });
    observer.observe(list);
    return () => observer.disconnect();
  }, [current, follower]);

  return (
    <div ref={box} role='group' aria-label={onSing ? 'Letra: tocá una línea para cantar desde ahí' : 'Letra'} className='no-scrollbar relative min-h-[140px] flex-1 overflow-y-auto pb-[30%]'>
      {lines.map(({ text, part, music, cuts }, i) => (
        <button
          key={i}
          type='button'
          aria-label={chords && !music ? [part, text].filter(Boolean).join(': ') : undefined}
          aria-current={i === current ? 'true' : undefined}
          disabled={!onSing}
          onClick={() => onSing?.(i)}
          className={`my-[3px] block w-full rounded-[14px] border-2 px-3 py-[7px] text-left transition-colors focus-visible:-outline-offset-2 motion-reduce:transition-none ${
            i === current ? 'border-brand bg-tint text-text' : 'border-transparent text-muted hover:bg-surface'
          }`}>
          {part && <span className='block text-sm leading-[1.3] font-semibold text-accent-text'>{part}</span>}
          {/* El tamaño va acá: `globals.css` hace que los botones hereden la letra, y en el botón no se aplica. */}
          {music ? (
            <span className='block text-lg leading-[1.45] tabular-nums'>
              {i === current && rest !== null ? `${free(part) ? 'Libre' : 'Solo música'}: ${rest === 1 ? 'falta 1 compás' : `faltan ${rest} compases`}` : free(part) ? 'Libre' : 'Solo música'}
            </span>
          ) : (
            // Sin acordes entra más grande.
            !chords && <span className='block leading-[1.45]' style={{ fontSize: size * 1.18 }}>{cuts ? <Syllables text={text} from={0} cuts={cuts} /> : text}</span>
          )}
          {chords && (
            <span className='block leading-[1.22]' style={{ fontSize: music ? 16 : size }}>
              {chords.rows[i].map((row, j) => (
                <ChartLine key={j} line={row} cuts={hasWords(row) ? cuts : undefined} content={music ? 'chords' : 'both'} {...chords.view} />
              ))}
            </span>
          )}
        </button>
      ))}
    </div>
  );
}
