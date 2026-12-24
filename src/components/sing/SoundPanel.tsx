import { Timer } from 'lucide-react';
import Button from '@/components/ui/Button';
import Chip from '@/components/ui/Chip';
import type { Mix } from '@/lib/sing/band';
import { NOTATIONS, type ViewPrefs } from '@/lib/viewPrefs';

type ChordPrefs = Pick<ViewPrefs, 'notation' | 'singChords'>;
type SoundPanelProps = {
  chords: ChordPrefs;
  onChords: (change: Partial<ChordPrefs>) => void;
  mix: Mix;
  onMix: (mix: Mix) => void;
  onFix: () => void;
};

const LEVELS = [
  { field: 'pad', label: 'Pad' },
  { field: 'click', label: 'Metrónomo' },
] as const;

export default function SoundPanel({ chords: { notation, singChords }, onChords, mix, onMix, onFix }: SoundPanelProps) {
  return (
    <div className='flex flex-col gap-1'>
      <section aria-label='Acordes' className='mt-3 mb-3'>
        <h3 className='mb-2 text-[13px] font-semibold text-muted'>Acordes</h3>
        <div className='flex flex-wrap gap-2'>
          {NOTATIONS.map(([option, label]) => (
            <Chip
              key={option}
              size='lg'
              pressed={singChords && option === notation}
              onClick={() => onChords({ notation: option, singChords: true })}>
              {label}
            </Chip>
          ))}
          <Chip size='lg' pressed={!singChords} onClick={() => onChords({ singChords: false })}>
            Ocultos
          </Chip>
        </div>
      </section>
      <h3 className='text-[13px] font-semibold text-muted'>Sonido</h3>
      {LEVELS.map(({ field, label }) => (
        <label key={field} className='grid min-h-11 grid-cols-[104px_1fr] items-center gap-3.5 text-[15px] font-semibold text-text'>
          {label}
          <input
            type='range'
            min={0}
            max={10}
            step={1}
            value={mix[field]}
            onChange={(event) => onMix({ ...mix, [field]: Number(event.target.value) })}
            className='h-11 w-full min-w-0 text-base accent-brand'
          />
        </label>
      ))}
      <label className='flex min-h-11 cursor-pointer items-center gap-3 text-[15px] font-semibold text-text'>
        <input
          type='checkbox'
          checked={mix.clickAlways}
          onChange={(event) => onMix({ ...mix, clickAlways: event.target.checked })}
          className='size-6 shrink-0 text-base accent-brand'
        />
        Metrónomo durante toda la canción
      </label>
      <Button variant='secondary' icon={Timer} onClick={onFix} className='mt-1 w-full'>
        Corregir tiempos
      </Button>
      <p className='mt-1 text-[13px] text-muted'>Piano: Salamander Grand Piano, de Alexander Holm (CC BY 3.0)</p>
    </div>
  );
}
