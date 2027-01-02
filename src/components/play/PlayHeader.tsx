import type { ReactNode } from 'react';
import Link from 'next/link';
import { ArrowLeft, ChevronDown, SkipBack, SkipForward, SlidersHorizontal } from 'lucide-react';
import IconButton from '@/components/ui/IconButton';

export type HeaderStep = {
  previous: string | null;
  next: string | null;
  onStep: (by: 1 | -1) => void;
  /** A dónde va cada una. Con esto son enlaces, y `useLeaveGuard` puede preguntar antes de salir. */
  hrefs?: { previous: string | null; next: string | null };
  /** Está sonando: un toque sin querer la cortaría. */
  locked?: boolean;
};

type PlayHeaderProps = {
  backHref: string;
  backLabel?: string;
  title: string;
  /** Tono, capo y comienzo. */
  details?: ReactNode;
  /** Sin esto no aparecen: hay una sola canción. */
  step?: HeaderStep;
  onView?: () => void;
  /** El recorrido: va debajo, o en el mismo renglón con el celular acostado. */
  children?: ReactNode;
};

const CHIP = 'rounded-lg border px-2 text-[13px] leading-[22px] font-bold whitespace-nowrap';

type DetailChipProps = {
  children: ReactNode;
  tone?: 'key' | 'original' | 'plain' | 'warning';
  /** Con esto es un botón que abre una hoja. */
  onClick?: () => void;
};

export function DetailChip({ children, tone = 'key', onClick }: DetailChipProps) {
  const tones = {
    key: 'border-tint-border bg-tint text-accent-soft',
    original: 'border-original-border bg-original-tint text-original',
    plain: 'border-border bg-surface text-muted',
    warning: 'border-border bg-surface text-warning',
  };
  if (!onClick) return <span className={`${CHIP} ${tones[tone]}`}>{children}</span>;
  // El área táctil llega a 44 px con ::after: crece hacia el título, que no se toca, y no hacia el recorrido.
  return (
    <button
      type='button'
      aria-haspopup='dialog'
      onClick={onClick}
      className={`relative inline-flex items-center gap-1 after:absolute after:-top-4 after:-bottom-1 after:inset-x-0 after:content-[''] hover:brightness-110 ${CHIP} ${tones[tone]}`}>
      {/* `globals.css` hace que los botones hereden la letra: el tamaño va adentro. */}
      <span className='inline-flex min-h-[22px] items-center text-[13px] leading-[22px] font-bold'>{children}</span>
      <ChevronDown size={14} aria-hidden='true' />
    </button>
  );
}

function StepButton({ step, by }: { step: HeaderStep; by: 1 | -1 }) {
  const side = by < 0 ? 'previous' : 'next';
  const Icon = by < 0 ? SkipBack : SkipForward;
  const title = step[side];
  const href = step.hrefs?.[side];
  const label = !title
    ? by < 0 ? 'Es la primera canción' : 'Es la última canción'
    : step.locked ? 'Para cambiar de canción, parala' : `${by < 0 ? 'Anterior' : 'Siguiente'}: ${title}`;
  if (!href || step.locked) return <IconButton label={label} icon={Icon} disabled={!title || step.locked} onClick={() => step.onStep(by)} />;
  return (
    <a
      href={href}
      aria-label={label}
      title={label}
      onClick={(event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        step.onStep(by);
      }}
      className='inline-flex size-11 shrink-0 items-center justify-center rounded-xl text-muted transition-colors hover:bg-surface-2 hover:text-text'>
      <Icon size={22} aria-hidden='true' />
    </a>
  );
}

export default function PlayHeader({ backHref, backLabel = 'Volver', title, details, step, onView, children }: PlayHeaderProps) {
  return (
    <header className='flex shrink-0 flex-wrap items-center border-b border-border px-1 pt-[max(4px,env(safe-area-inset-top))]'>
      <Link
        href={backHref}
        aria-label={backLabel}
        title={backLabel}
        className='inline-flex size-11 shrink-0 items-center justify-center rounded-xl text-muted hover:bg-surface-2 hover:text-text'>
        <ArrowLeft size={22} aria-hidden='true' />
      </Link>
      <div className='min-w-0 flex-1 px-1 short:flex short:max-w-[46%] short:flex-none short:items-center short:gap-2 lg:flex lg:items-center lg:gap-3'>
        <h1 className='truncate font-display text-base font-semibold text-text'>{title}</h1>
        {details && <div className='flex flex-wrap gap-1 short:shrink-0 short:flex-nowrap lg:shrink-0'>{details}</div>}
      </div>
      {children && (
        <div className='order-last flex min-w-0 basis-full items-center px-2 short:order-none short:flex-1 short:basis-0'>
          {children}
        </div>
      )}
      <div className='flex shrink-0 short:ml-auto'>
        {step && (
          <>
            <StepButton step={step} by={-1} />
            <StepButton step={step} by={1} />
          </>
        )}
        {onView && <IconButton label='Ajustes' icon={SlidersHorizontal} onClick={onView} />}
      </div>
    </header>
  );
}
