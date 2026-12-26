import { CircleCheck, Timer } from 'lucide-react';
import Button from '@/components/ui/Button';
import type { Mix } from '@/lib/sing/band';

type SoundPanelProps = {
  mix: Mix;
  onMix: (mix: Mix) => void;
  /** Lo que se guarda de la canción para todos. Sin acordes cargados no hay nada que corregir. */
  pista?: {
    onFix: () => void;
    /** Si alguien ya la probó. `failed`: no se pudo guardar. */
    ready: { on: boolean; saving: boolean; failed: boolean };
    onReady: (on: boolean) => void;
  };
};

const CLICKS = [
  { field: 'clickStart', label: 'Metrónomo en la cuenta del inicio' },
  { field: 'clickAlways', label: 'Metrónomo durante toda la canción' },
] as const;

const LEVELS = [
  { field: 'pad', label: 'Pad' },
  { field: 'click', label: 'Metrónomo' },
] as const;

export default function SoundPanel({ mix, onMix, pista }: SoundPanelProps) {
  return (
    <div className='flex flex-col gap-1'>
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
      {CLICKS.map(({ field, label }) => (
        <label key={field} className='flex min-h-11 cursor-pointer items-center gap-3 text-[15px] font-semibold text-text'>
          <input
            type='checkbox'
            checked={mix[field]}
            onChange={(event) => onMix({ ...mix, [field]: event.target.checked })}
            className='size-6 shrink-0 text-base accent-brand'
          />
          {label}
        </label>
      ))}
      {pista && <Pista {...pista} />}
      <p className='mt-1 text-[13px] text-muted'>Piano: Salamander Grand Piano, de Alexander Holm (CC BY 3.0)</p>
    </div>
  );
}

function Pista({ onFix, ready, onReady }: NonNullable<SoundPanelProps['pista']>) {
  return (
    <>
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
    </>
  );
}
