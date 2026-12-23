'use client';

import { useImperativeHandle, useRef, type MouseEvent, type Ref } from 'react';
import { ChevronsDown, Pause } from 'lucide-react';
import type { ChartView } from '@/components/chart/ChartLine';
import { useAutoScroll } from '@/hooks/useAutoScroll';
import type { Section } from '@/lib/chart';
import PlaySection from './PlaySection';

/** Lo que cada vista sabe hacer cuando se toca una sección del recorrido. */
export type ViewHandle = { goTo: (sectionId: string) => void };

type ListViewProps = {
  ref: Ref<ViewHandle>;
  sections: Section[];
  view: ChartView;
  size: number;
  speed: number;
  current: string | null;
  /** Avisa a qué sección se llegó bajando. */
  onReach: (sectionId: string) => void;
};

const STEP = 0.85;

const scrollBehavior = (): ScrollBehavior =>
  window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';

export default function ListView({ ref, sections, view, size, speed, current, onReach }: ListViewProps) {
  const box = useRef<HTMLDivElement>(null);
  const { running, setRunning } = useAutoScroll(box, speed);
  // El toque que frena el desplazamiento no baja además una pantalla.
  const stopped = useRef(false);
  // Mientras va hacia una sección pasa por otras, que no hay que marcar.
  const heading = useRef<string | null>(null);

  useImperativeHandle(ref, () => ({
    goTo(id) {
      setRunning(false);
      heading.current = id;
      box.current
        ?.querySelector(`[data-section="${CSS.escape(id)}"]`)
        ?.scrollIntoView({ block: 'start', behavior: scrollBehavior() });
    },
  }));

  function handleScroll() {
    const el = box.current;
    if (!el) return;
    const line = el.getBoundingClientRect().top + el.clientHeight / 4;
    let reached: string | undefined;
    for (const section of el.querySelectorAll<HTMLElement>('[data-section]')) {
      if (reached && section.getBoundingClientRect().top > line) break;
      reached = section.dataset.section;
    }
    if (heading.current && heading.current !== reached) return;
    heading.current = null;
    if (reached) onReach(reached);
  }

  function handleTap(event: MouseEvent<HTMLDivElement>) {
    if (stopped.current) return;
    const { top, height } = event.currentTarget.getBoundingClientRect();
    const down = event.clientY - top > height / 2;
    event.currentTarget.scrollBy({ top: (down ? STEP : -STEP) * height, behavior: scrollBehavior() });
  }

  function interrupt() {
    heading.current = null;
    setRunning(false);
  }

  return (
    <div className='relative h-full'>
      <div
        ref={box}
        tabIndex={0}
        role='region'
        aria-label='Letra y acordes'
        onScroll={handleScroll}
        onPointerDown={() => {
          stopped.current = running;
          interrupt();
        }}
        onWheel={interrupt}
        onKeyDown={interrupt}
        onClick={handleTap}
        className='h-full overflow-x-hidden overflow-y-auto px-3 focus-visible:outline-offset-[-2px]'>
        <div className='mx-auto max-w-[760px] pb-[45dvh] whitespace-pre-wrap text-text' style={{ fontSize: size }}>
          {sections.map((section) => (
            <PlaySection key={section.id} section={section} view={view} current={section.id === current} />
          ))}
        </div>
      </div>
      <button
        type='button'
        aria-label={running ? 'Frenar el desplazamiento' : 'Bajar solo'}
        title={running ? 'Frenar el desplazamiento' : 'Bajar solo'}
        aria-pressed={running}
        onClick={() => setRunning(!running)}
        className='absolute right-3 bottom-[max(12px,env(safe-area-inset-bottom))] inline-flex size-13 items-center justify-center rounded-full border border-tint-border bg-tint text-accent-soft shadow-[0_16px_40px_rgba(0,0,0,0.2)]'>
        {running ? <Pause size={24} aria-hidden='true' /> : <ChevronsDown size={24} aria-hidden='true' />}
      </button>
    </div>
  );
}
