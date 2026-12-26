import Button from '@/components/ui/Button';
import type { PercussionNow } from '@/lib/sing/band';

type PercussionBarProps = {
  cajon: boolean;
  shaker: boolean;
  /** El compás que se escucha. `null` hasta que entra el primero. */
  now: PercussionNow | null;
  loading: boolean;
  /** Lo que se pidió: hace efecto en el compás siguiente. */
  muted: boolean;
  onMute: (muted: boolean) => void;
};

/** Mientras suena la canción con percusión: en qué parte va, y callarla o hacerla volver con un toque. */
export default function PercussionBar({ cajon, shaker, now, loading, muted, onMute }: PercussionBarProps) {
  const waiting = now !== null && now.muted !== muted;
  const next = muted ? 'Calla en el próximo compás' : 'Vuelve en el próximo compás';
  const before = loading ? 'Preparando la percusión…' : muted ? 'En silencio' : 'Ya entra';
  return (
    <div className='shrink-0 border-t border-border bg-surface-2 px-3 py-1.5'>
      <div className='mx-auto flex min-h-11 max-w-[640px] items-center justify-between gap-3'>
        <p className='min-w-0 leading-tight'>
          <span className='block text-[15px] font-semibold text-text'>{cajon && shaker ? 'Cajón y shaker' : cajon ? 'Cajón' : 'Shaker'}</span>
          <span className='block truncate text-[13px] text-muted'>{waiting ? next : (now?.part ?? before)}</span>
        </p>
        <Button variant='secondary' aria-pressed={muted} onClick={() => onMute(!muted)} className={`shrink-0 whitespace-nowrap ${muted ? 'text-accent-soft' : ''}`}>
          {muted ? 'Que vuelva' : 'Callar'}
        </Button>
      </div>
    </div>
  );
}
