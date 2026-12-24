import Chip from '@/components/ui/Chip';
import Stepper from '@/components/ui/Stepper';
import { MAX_CAPO } from '@/lib/capo';
import { shiftKey, type Notation } from '@/lib/chords';
import { capoText, keyName } from '@/lib/playView';
import type { MusicalKey } from '@/types';

type CapoStepperProps = {
  sounding: MusicalKey;
  capo: number;
  /** El más cómodo para esta canción en este tono. `null`: no hay acordes para saberlo. */
  suggested: number | null;
  notation: Notation;
  onCapo: (capo: number) => void;
};

/** El traste del capo, con el tono en que se toca y el que suena, y el que conviene. */
export default function CapoStepper({ sounding, capo, suggested, notation, onCapo }: CapoStepperProps) {
  return (
    <>
      <div className='flex flex-wrap items-center gap-x-3 gap-y-2'>
        <Stepper
          less='Bajar el capo'
          more='Subir el capo'
          value={capo}
          onLess={capo > 0 && (() => onCapo(capo - 1))}
          onMore={capo < MAX_CAPO && (() => onCapo(capo + 1))}
        />
        {suggested !== null && (
          <Chip size='lg' pressed={capo === suggested} onClick={() => onCapo(suggested)}>
            {suggested ? `Sugerido: ${suggested}` : 'Sugerido: sin capo'}
          </Chip>
        )}
      </div>
      <p className='mt-2 text-[15px] text-text'>{capoText(sounding, capo, notation)}</p>
      {suggested !== null && (
        <p className='mt-1 text-[13px] text-muted'>
          {suggested
            ? `En el ${suggested} tocás en ${keyName(shiftKey(sounding, -suggested), notation)}, con menos cejillas que sin capo.`
            : 'En este tono, sin capo es lo más cómodo.'}
        </p>
      )}
    </>
  );
}
