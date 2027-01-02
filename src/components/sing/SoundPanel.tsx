import { CircleCheck, Timer } from 'lucide-react';
import Button from '@/components/ui/Button';
import Chip from '@/components/ui/Chip';
import Choice from '@/components/ui/Choice';
import type { Rhythm } from '@/lib/sing/arrange';
import type { Mix } from '@/lib/sing/band';

type SoundPanelProps = {
  mix: Mix;
  onMix: (mix: Mix) => void;
  /** Sin acordes cargados no hay partes que seguir. */
  percussion?: PercussionProps;
  /** Lo que se guarda de la canción para todos. Sin acordes cargados no hay nada que corregir. */
  pista?: {
    onFix: () => void;
    /** Si alguien ya la probó. `failed`: no se pudo guardar. */
    ready: { on: boolean; saving: boolean; failed: boolean };
    onReady: (on: boolean) => void;
  };
};

type PercussionProps = {
  /** Por qué no puede tocar en esta canción. */
  reason: string | null;
  load: 'loading' | 'ready' | 'failed' | null;
  onRetry: () => void;
  /** Lo eligió alguien, para todos, o es el que sugiere el tempo. `failed`: no se pudo guardar. */
  rhythm: { value: Rhythm; saving: boolean; failed: boolean };
  onRhythm: (rhythm: Rhythm) => void;
};

const CLICKS = [
  { field: 'clickStart', label: 'Metrónomo en la cuenta del inicio' },
  { field: 'clickAlways', label: 'Metrónomo durante toda la canción' },
] as const;

const LEVELS = [
  { field: 'pad', label: 'Pad' },
  { field: 'click', label: 'Metrónomo' },
] as const;

const INSTRUMENTS = [
  { field: 'cajon', label: 'Cajón' },
  { field: 'shaker', label: 'Shaker' },
] as const;

const REVERBS = [
  ['off', 'Sin'],
  ['soft', 'Suave'],
  ['more', 'Más'],
] as const;

const RHYTHMS = [
  ['slow', 'Lento'],
  ['medium', 'Medio'],
  ['fast', 'Movido'],
] as const;

export default function SoundPanel({ mix, onMix, percussion, pista }: SoundPanelProps) {
  return (
    <div className='flex flex-col gap-1'>
      {LEVELS.map(({ field, label }) => (
        <Level key={field} label={label} value={mix[field]} onChange={(value) => onMix({ ...mix, [field]: value })} />
      ))}
      <ClickToggles mix={mix} onMix={onMix} />
      {percussion && <Percussion {...percussion} mix={mix} onMix={onMix} />}
      {pista && <Pista {...pista} />}
      <p className='mt-1 text-[13px] text-muted'>Piano: Salamander Grand Piano, de Alexander Holm (CC BY 3.0)</p>
      {percussion && (
        <p className='text-[13px] text-muted'>Ritmos: Groove MIDI Dataset, de Google (CC BY 4.0), adaptados. Cajón: Karoryfer. Shaker: FreePats.</p>
      )}
    </div>
  );
}

/** Cuándo suena el metrónomo. Vale igual para el teclado y para la banda del video. */
export function ClickToggles({ mix, onMix }: Pick<SoundPanelProps, 'mix' | 'onMix'>) {
  return CLICKS.map(({ field, label }) => (
    <label key={field} className='flex min-h-11 cursor-pointer items-center gap-3 text-[15px] font-semibold text-text'>
      <input
        type='checkbox'
        checked={mix[field]}
        onChange={(event) => onMix({ ...mix, [field]: event.target.checked })}
        className='size-6 shrink-0 text-base accent-brand'
      />
      {label}
    </label>
  ));
}

function Level({ label, value, disabled, onChange }: { label: string; value: number; disabled?: boolean; onChange: (value: number) => void }) {
  return (
    <label className={`grid min-h-11 grid-cols-[104px_1fr] items-center gap-3.5 text-[15px] font-semibold text-text ${disabled ? 'opacity-50' : ''}`}>
      {label}
      <input
        type='range'
        min={0}
        max={10}
        step={1}
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(Number(event.target.value))}
        className='h-11 w-full min-w-0 text-base accent-brand'
      />
    </label>
  );
}

function Percussion({ mix, onMix, reason, load, onRetry, rhythm, onRhythm }: PercussionProps & Pick<SoundPanelProps, 'mix' | 'onMix'>) {
  const disabled = reason !== null;
  return (
    <section aria-label='Percusión' className='my-2 flex flex-col gap-3 border-y border-border py-4'>
      <h3 className='text-[13px] font-semibold text-muted'>Percusión</h3>
      <div className='flex flex-wrap gap-2'>
        {INSTRUMENTS.map(({ field, label }) => (
          <Chip key={field} size='lg' pressed={mix[field] && !disabled} disabled={disabled} onClick={() => onMix({ ...mix, [field]: !mix[field] })}>
            {label}
          </Chip>
        ))}
      </div>
      {reason && <p className='text-[13px] text-muted'>{reason}</p>}
      <p role='status' className={!disabled && load === 'loading' ? 'text-[13px] text-muted' : 'sr-only'}>
        {!disabled && load === 'loading' && 'Preparando la percusión…'}
      </p>
      {!disabled && load === 'failed' && (
        <div className='flex flex-wrap items-center gap-x-3'>
          <p role='alert' className='text-[13px] text-danger'>
            No se pudo cargar la percusión. El piano sigue igual.
          </p>
          <Button variant='ghost' onClick={onRetry}>
            Probar de nuevo
          </Button>
        </div>
      )}
      <Level label='Percusión' value={mix.percussion} disabled={disabled} onChange={(percussion) => onMix({ ...mix, percussion })} />
      <div role='group' aria-label='Reverb'>
        <p className='mb-2 text-[13px] font-semibold text-muted'>Reverb</p>
        <Choice options={REVERBS} value={mix.reverb} disabled={disabled} onPick={(reverb) => onMix({ ...mix, reverb })} />
      </div>
      <div role='group' aria-label='Ritmo, para todos'>
        <p className='mb-2 text-[13px] font-semibold text-muted'>Ritmo, para todos</p>
        <Choice options={RHYTHMS} value={rhythm.value} disabled={disabled || rhythm.saving} onPick={onRhythm} />
        {rhythm.failed && (
          <p role='alert' className='mt-2 text-[13px] text-danger'>
            No se pudo guardar el ritmo. Quedó el que estaba.
          </p>
        )}
      </div>
    </section>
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
