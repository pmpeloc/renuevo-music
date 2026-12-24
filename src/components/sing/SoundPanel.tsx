import { CircleCheck, Timer } from 'lucide-react';
import Button from '@/components/ui/Button';
import Chip from '@/components/ui/Chip';
import type { Mix } from '@/lib/sing/band';
import { NOTATIONS, VERSIONS, type ViewPrefs } from '@/lib/viewPrefs';

type ChordPrefs = Pick<ViewPrefs, 'notation' | 'chords' | 'singChords'>;
type SoundPanelProps = {
  chords: ChordPrefs;
  onChords: (change: Partial<ChordPrefs>) => void;
  mix: Mix;
  onMix: (mix: Mix) => void;
  onFix: () => void;
  /** Si alguien ya la probó. `failed`: no se pudo guardar. */
  ready: { on: boolean; saving: boolean; failed: boolean };
  onReady: (on: boolean) => void;
};

const LEVELS = [
  { field: 'pad', label: 'Pad' },
  { field: 'click', label: 'Metrónomo' },
] as const;

export default function SoundPanel({ chords: { notation, chords, singChords }, onChords, mix, onMix, onFix, ready, onReady }: SoundPanelProps) {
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
        <div className='mt-2 flex flex-wrap gap-2'>
          {VERSIONS.map(([option, label]) => (
            <Chip key={option} size='lg' pressed={singChords && option === chords} onClick={() => onChords({ chords: option, singChords: true })}>
              {label}
            </Chip>
          ))}
        </div>
        <p className='mt-2 text-[13px] text-muted'>La simple saca séptimas y bajos. La pista suena igual.</p>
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
      <Button
        variant='secondary'
        icon={ready.on ? CircleCheck : undefined}
        aria-pressed={ready.on}
        loading={ready.saving}
        onClick={() => onReady(!ready.on)}
        className={`mt-1 w-full ${ready.on ? 'text-accent-soft' : ''}`}>
        {ready.on ? 'Pista lista' : 'Marcar la pista como lista'}
      </Button>
      <p role='status' className={`text-[13px] ${ready.failed ? 'text-danger' : 'text-muted'}`}>
        {ready.failed
          ? 'No se pudo guardar. Probá de nuevo.'
          : ready.on
            ? 'Alguien la cantó y está bien. Tocá para sacarle la marca. Los acordes se revisan aparte.'
            : 'Cuando la cantaste entera y los tiempos, las partes y el orden están bien. Es para todos.'}
      </p>
      <p className='mt-1 text-[13px] text-muted'>Piano: Salamander Grand Piano, de Alexander Holm (CC BY 3.0)</p>
    </div>
  );
}
