import Stepper from '@/components/ui/Stepper';
import { MAX_CAPO } from '@/lib/capo';
import type { Notation } from '@/lib/chords';
import { capoText } from '@/lib/playView';
import type { MusicalKey } from '@/types';

type CapoStepperProps = { sounding: MusicalKey; capo: number; notation: Notation; onCapo: (capo: number) => void };

/** El traste del capo, con el tono en que se toca y el que suena. */
export default function CapoStepper({ sounding, capo, notation, onCapo }: CapoStepperProps) {
  return (
    <div className='flex flex-wrap items-center gap-x-3 gap-y-2'>
      <Stepper
        less='Bajar el capo'
        more='Subir el capo'
        value={capo}
        onLess={capo > 0 && (() => onCapo(capo - 1))}
        onMore={capo < MAX_CAPO && (() => onCapo(capo + 1))}
      />
      <p className='text-[15px] text-text'>{capoText(sounding, capo, notation)}</p>
    </div>
  );
}
