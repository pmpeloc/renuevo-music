import { Loader2, Minus, Play, Plus, Square } from 'lucide-react';
import Button from '@/components/ui/Button';

type Step = { label: string; disabled?: boolean; onClick: () => void };
type StepperProps = { name: string; value: string; less: Step; more: Step };

type SingDockProps = {
  started: boolean;
  sounding: boolean;
  /** Todavía no suena: un toque ahora lo cortaría sin querer. */
  locked: boolean;
  onToggle: () => void;
  keyStep: StepperProps;
  tempoStep: StepperProps;
};

const STEP =
  'inline-flex h-13 w-10 shrink-0 items-center justify-center rounded-xl text-muted transition-colors hover:bg-surface hover:text-text active:bg-tint active:text-accent-soft disabled:opacity-40 min-[350px]:w-11';

function Stepper({ name, value, less, more }: StepperProps) {
  return (
    <div role='group' aria-label={name} className='flex min-w-0 items-center justify-center'>
      <button type='button' aria-label={less.label} title={less.label} disabled={less.disabled} onClick={less.onClick} className={STEP}>
        <Minus size={20} aria-hidden='true' />
      </button>
      <span className='flex min-w-9 flex-col items-center'>
        <span className='text-[17px] leading-tight font-bold whitespace-nowrap text-text tabular-nums'>{value}</span>
        <span className='text-xs leading-tight text-muted'>{name}</span>
      </span>
      <button type='button' aria-label={more.label} title={more.label} disabled={more.disabled} onClick={more.onClick} className={STEP}>
        <Plus size={20} aria-hidden='true' />
      </button>
    </div>
  );
}

/** Todo lo que se toca mientras se canta, en un solo renglón. */
export default function SingDock({ started, sounding, locked, onToggle, keyStep, tempoStep }: SingDockProps) {
  const label = sounding ? 'Parar' : started ? 'Empezar de nuevo' : 'Empezar';
  const Icon = locked ? Loader2 : sounding ? Square : Play;
  return (
    <div className='shrink-0 border-t border-border bg-surface-2 px-2 pt-1.5 pb-[max(6px,env(safe-area-inset-bottom))]'>
      <div className='mx-auto max-w-[640px]'>
        {started ? (
          <div className='grid grid-cols-[1fr_auto_1fr] items-center gap-1'>
            <Stepper {...keyStep} />
            <button
              type='button'
              aria-label={label}
              title={label}
              disabled={locked}
              aria-busy={locked || undefined}
              onClick={onToggle}
              className='inline-flex h-13 w-16 items-center justify-center rounded-2xl bg-button text-white transition-[filter] hover:brightness-110 disabled:opacity-60 disabled:hover:brightness-100'>
              <Icon
                size={24}
                fill={locked ? 'none' : 'currentColor'}
                aria-hidden='true'
                className={locked ? 'animate-spin motion-reduce:animate-none' : undefined}
              />
            </button>
            <Stepper {...tempoStep} />
          </div>
        ) : (
          <Button variant='primary' size='lg' icon={Play} className='w-full' onClick={onToggle}>
            {label}
          </Button>
        )}
      </div>
    </div>
  );
}
