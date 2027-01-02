'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { clockText, fractionAt, heightsOf, type Course } from '@/lib/sing/progress';

type SongProgressProps = {
  course: Course;
  /** El volumen de cada segundo del video. Sin esto es una línea pareja: la onda no se inventa. */
  wave: number[] | null;
  /** Por qué segundo va. Se pregunta seguido, sin volver a dibujar la pantalla. */
  position: () => number;
  /** Tocarla lleva a esa parte de la canción. Sin esto solo se mira. */
  onGo?: (fraction: number) => void;
};

const TICK = 200;
/** Lo que ocupa cada barra con su espacio, en píxeles. */
const SPACING = 4;

/** Cuánto va de la canción, con las subidas y bajadas de la grabación. El recorrido dice lo mismo con botones: por eso se oculta al lector. */
export default function SongProgress({ course, wave, position, onGo }: SongProgressProps) {
  const box = useRef<HTMLDivElement>(null);
  const passed = useRef<HTMLSpanElement>(null);
  const left = useRef<HTMLSpanElement>(null);
  const [count, setCount] = useState(0);
  const path = useMemo(() => wave && count > 0 && heightsOf(wave, course, count).map((height, i) => `M${i + 0.5} ${50 - height * 46}V${50 + height * 46}`).join(''), [wave, course, count]);

  useEffect(() => {
    const observer = new ResizeObserver(([{ contentRect }]) => setCount(Math.floor(contentRect.width / SPACING)));
    observer.observe(box.current!);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const show = () => {
      const at = Math.max(course.from, Math.min(course.to, position()));
      box.current!.style.setProperty('--p', `${fractionAt(course, at) * 100}%`);
      passed.current!.textContent = clockText(at - course.from);
      left.current!.textContent = `-${clockText(course.to - at)}`;
    };
    show();
    const timer = setInterval(show, TICK);
    return () => clearInterval(timer);
  }, [course, position]);

  const shape = (color: string) =>
    path ? (
      <svg viewBox={`0 0 ${count} 100`} preserveAspectRatio='none' className={`size-full ${color}`}>
        <path d={path} stroke='currentColor' strokeWidth={2} strokeLinecap='round' vectorEffect='non-scaling-stroke' fill='none' />
      </svg>
    ) : (
      <span className={`absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-current ${color}`} />
    );
  const time = 'w-9 shrink-0 text-xs font-semibold text-muted tabular-nums';

  return (
    <div aria-hidden='true' className='flex shrink-0 items-center gap-1.5 border-b border-border bg-surface-2 px-3'>
      <span ref={passed} className={time} />
      <div
        ref={box}
        onClick={onGo && (({ clientX, currentTarget }) => {
          const { left, width } = currentTarget.getBoundingClientRect();
          onGo((clientX - left) / width);
        })}
        className={`relative min-w-0 flex-1 py-1 short:h-7 ${wave ? 'h-10' : 'h-7'} ${onGo ? 'cursor-pointer' : ''}`}>
        <div className='relative h-full'>
          {shape('text-border-strong')}
          <div className='absolute inset-0 [clip-path:inset(0_calc(100%-var(--p))_0_0)]'>{shape('text-accent-text')}</div>
          <span className='absolute inset-y-0 left-[var(--p)] w-0.5 -translate-x-1/2 rounded-full bg-text' />
        </div>
      </div>
      <span ref={left} className={`${time} text-right`} />
    </div>
  );
}
