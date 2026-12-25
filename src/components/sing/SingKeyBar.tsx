import { Check } from 'lucide-react';
import Button from '@/components/ui/Button';
import { bothNames } from '@/lib/playView';
import type { MusicalKey } from '@/types';

type SingKeyBarProps = {
  /** «sábado 26» */
  day: string;
  /** El que está probando. */
  trying: MusicalKey;
  /** El que ya ve el equipo. */
  confirmed: MusicalKey | null;
  saving: boolean;
  problem: 'gone' | 'failed' | null;
  onConfirm: () => void;
};

/** Solo para quien dirige la canción: probar tonos es privado; al equipo le llega el que confirma acá. */
export default function SingKeyBar({ day, trying, confirmed, saving, problem, onConfirm }: SingKeyBarProps) {
  return (
    <div className='shrink-0 border-t border-border bg-surface-2 px-3 py-1.5'>
      <div className='mx-auto flex min-h-11 max-w-[640px] items-center justify-between gap-3'>
        {problem === 'gone' ? (
          <p role='alert' className='text-[15px] text-warning'>
            Esta canción ya no está en tu servicio.
          </p>
        ) : trying === confirmed ? (
          <p role='status' className='flex items-center gap-2 text-[15px] font-semibold text-text'>
            <Check size={20} aria-hidden='true' className='shrink-0 text-accent-text' />
            Cantás en {bothNames(confirmed)} el {day}
          </p>
        ) : (
          <>
            {problem === 'failed' ? (
              <p role='alert' className='min-w-0 text-[13px] leading-tight text-warning'>
                No se guardó. Probá de nuevo.
              </p>
            ) : (
              <p className='min-w-0 text-[13px] leading-tight text-muted'>
                <span className='block first-letter:uppercase'>{day}:</span>
                <span className='text-text'>{confirmed ? bothNames(confirmed) : 'sin tono'}</span>
              </p>
            )}
            <Button variant='primary' className='shrink-0 whitespace-nowrap' loading={saving} onClick={onConfirm}>
              {confirmed ? 'Cambiar a' : 'Voy a cantar en'} {bothNames(trying)}
            </Button>
          </>
        )}
      </div>
    </div>
  );
}
