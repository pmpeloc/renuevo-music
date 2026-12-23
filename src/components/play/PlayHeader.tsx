import type { ReactNode } from 'react';
import Link from 'next/link';
import { ArrowLeft, SkipBack, SkipForward, SlidersHorizontal } from 'lucide-react';
import IconButton from '@/components/ui/IconButton';

type PlayHeaderProps = {
  backHref: string;
  title: string;
  /** Tono, capo y comienzo. */
  details?: ReactNode;
  /** Sin esto no aparecen: hay una sola canción. */
  step?: { previous: string | null; next: string | null; onStep: (by: 1 | -1) => void };
  onView?: () => void;
  /** El recorrido: va debajo, o en el mismo renglón con el celular acostado. */
  children?: ReactNode;
};

const CHIP = 'rounded-lg border px-2 text-[13px] leading-[22px] font-bold whitespace-nowrap';

export function DetailChip({ children, tone = 'key' }: { children: ReactNode; tone?: 'key' | 'plain' | 'warning' }) {
  const tones = {
    key: 'border-tint-border bg-tint text-accent-soft',
    plain: 'border-border bg-surface text-muted',
    warning: 'border-border bg-surface text-warning',
  };
  return <span className={`${CHIP} ${tones[tone]}`}>{children}</span>;
}

export default function PlayHeader({ backHref, title, details, step, onView, children }: PlayHeaderProps) {
  return (
    <header className='flex shrink-0 flex-wrap items-center border-b border-border px-1 pt-[max(4px,env(safe-area-inset-top))]'>
      <Link
        href={backHref}
        aria-label='Volver'
        title='Volver'
        className='inline-flex size-11 shrink-0 items-center justify-center rounded-xl text-muted hover:bg-surface-2 hover:text-text'>
        <ArrowLeft size={22} aria-hidden='true' />
      </Link>
      <div className='min-w-0 flex-1 px-1 short:flex short:max-w-[46%] short:flex-none short:items-center short:gap-2 lg:flex lg:items-center lg:gap-3'>
        <h1 className='truncate font-display text-base font-semibold text-text'>{title}</h1>
        {details && <div className='flex flex-wrap gap-1 short:shrink-0 short:flex-nowrap lg:shrink-0'>{details}</div>}
      </div>
      {children && (
        <div className='order-last flex basis-full items-center px-2 short:order-none short:min-w-0 short:flex-1 short:basis-0'>
          {children}
        </div>
      )}
      <div className='flex shrink-0 short:ml-auto'>
        {step && (
          <>
            <IconButton
              label={step.previous ? `Anterior: ${step.previous}` : 'Es la primera canción'}
              icon={SkipBack}
              disabled={!step.previous}
              onClick={() => step.onStep(-1)}
            />
            <IconButton
              label={step.next ? `Siguiente: ${step.next}` : 'Es la última canción'}
              icon={SkipForward}
              disabled={!step.next}
              onClick={() => step.onStep(1)}
            />
          </>
        )}
        {onView && <IconButton label='Vista' icon={SlidersHorizontal} onClick={onView} />}
      </div>
    </header>
  );
}
