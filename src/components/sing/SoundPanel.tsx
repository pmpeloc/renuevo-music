import { Timer } from 'lucide-react';
import Button from '@/components/ui/Button';
import type { Mix } from '@/lib/sing/band';

type SoundPanelProps = { id: string; mix: Mix; onMix: (mix: Mix) => void; onFix: () => void };

const LEVELS = [
  { field: 'pad', label: 'Pad' },
  { field: 'click', label: 'Metrónomo' },
] as const;

export default function SoundPanel({ id, mix, onMix, onFix }: SoundPanelProps) {
  return (
    <div id={id} className='flex flex-col gap-1'>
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
