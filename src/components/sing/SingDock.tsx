import { Loader2, Minus, Play, Plus, RotateCcw, Square } from 'lucide-react';

type Step = { label: string; disabled?: boolean; onClick: () => void };
/** `reset`: solo cuando el valor no es el original. Su `text` es el valor al que vuelve. */
type StepperProps = { name: string; value: string; less: Step; more: Step; reset?: Step & { text: string } };

type SingDockProps = {
  started: boolean;
  sounding: boolean;
  /** Todavía no suena. */
  busy: boolean;
  /** Un toque ahora lo cortaría sin querer. Si la espera puede ser larga, no: tiene que poder pararse. */
  locked: boolean;
  onToggle: () => void;
  keyStep: StepperProps;
  tempoStep: StepperProps;
};

const STEP =
  'inline-flex h-13 w-10 shrink-0 short:h-11 items-center justify-center rounded-xl text-muted transition-colors hover:bg-surface hover:text-text active:bg-tint active:text-accent-soft disabled:opacity-40 min-[350px]:w-11';

function Stepper({ name, value, less, more, reset }: StepperProps) {
  const number = <span className='text-[17px] leading-tight font-bold whitespace-nowrap text-text tabular-nums'>{value}</span>;
  return (
    <div role='group' aria-label={name} className='flex min-w-0 items-center justify-center'>
      <button type='button' aria-label={less.label} title={less.label} disabled={less.disabled} onClick={less.onClick} className={STEP}>
        <Minus size={20} aria-hidden='true' />
      </button>
      {reset ? (
        <button
          type='button'
          aria-label={reset.label}
          title={reset.label}
          onClick={reset.onClick}
          className='flex h-13 min-w-11 short:h-11 shrink-0 flex-col items-center justify-center rounded-xl bg-tint transition-[filter] hover:brightness-110 active:brightness-125'>
          {number}
          <span className='flex items-center gap-0.5 text-xs leading-tight font-semibold whitespace-nowrap text-accent-soft tabular-nums'>
            <RotateCcw size={11} strokeWidth={2.5} aria-hidden='true' />
            {reset.text}
          </span>
        </button>
      ) : (
        <span className='flex min-w-9 flex-col items-center'>
          {number}
          <span className='text-xs leading-tight text-muted'>{name}</span>
        </span>
      )}
      <button type='button' aria-label={more.label} title={more.label} disabled={more.disabled} onClick={more.onClick} className={STEP}>
        <Plus size={20} aria-hidden='true' />
      </button>
    </div>
  );
}

/** Todo lo que se toca mientras se canta, en un solo renglón. Está desde antes de empezar: el tono y el tempo se eligen primero. */
export default function SingDock({ started, sounding, busy, locked, onToggle, keyStep, tempoStep }: SingDockProps) {
  const label = sounding ? 'Parar' : started ? 'Empezar de nuevo' : 'Empezar';
  const Icon = locked ? Loader2 : sounding ? Square : Play;
  return (
    <div className='shrink-0 border-t border-border bg-surface-2 px-2 pt-1.5 pb-[max(6px,env(safe-area-inset-bottom))]'>
      <div className='mx-auto max-w-[640px]'>
        <div className='grid grid-cols-[1fr_auto_1fr] items-center gap-1 short:grid-cols-[1fr_auto]'>
          <Stepper {...keyStep} />
          <button
            type='button'
            aria-label={label}
            title={label}
            disabled={locked}
            aria-busy={busy || undefined}
            onClick={onToggle}
            className='relative inline-flex h-13 w-16 items-center short:col-start-2 short:row-span-2 short:row-start-1 short:h-full justify-center rounded-2xl bg-button text-white transition-[filter] hover:brightness-110 disabled:opacity-60 disabled:hover:brightness-100'>
            {busy && !locked && <Loader2 size={40} strokeWidth={1.5} aria-hidden='true' className='absolute animate-spin motion-reduce:animate-none' />}
            <Icon
              size={busy && !locked ? 14 : 24}
              fill={locked ? 'none' : 'currentColor'}
              aria-hidden='true'
              className={locked ? 'animate-spin motion-reduce:animate-none' : undefined}
            />
          </button>
          <Stepper {...tempoStep} />
        </div>
      </div>
    </div>
  );
}
