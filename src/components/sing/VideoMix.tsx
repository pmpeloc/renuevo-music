import { AudioLines, AudioWaveform, Drum, Guitar, Mic, Piano, type LucideIcon } from 'lucide-react';
import type { Mix } from '@/lib/sing/band';
import type { Choice } from '@/lib/sing/video/choice';
import type { Side } from '@/lib/sing/video/engine';
import { STEM_NAMES, type StemName } from '@/lib/sing/video/file';
import { ClickToggles } from './SoundPanel';

const STEMS: Record<StemName, [label: string, icon: LucideIcon]> = {
  voz: ['Voz', Mic],
  bateria: ['Batería', Drum],
  bajo: ['Bajo', AudioWaveform],
  guitarra: ['Guitarra', Guitar],
  teclado: ['Teclado', Piano],
  otros: ['Otros', AudioLines],
};
const SOURCES = [
  ['video', 'Banda del video'],
  ['piano', 'Teclado y cajón'],
] as const;

const ON = 'bg-tint text-accent-soft';
// Apagado se ve sin depender del color: borde cortado y tachado.
const OFF = 'border border-dashed border-border-strong text-muted line-through';

type MixProps = {
  stems: Choice['stems'];
  onStems: (stems: Choice['stems']) => void;
};

/** Con qué se ensaya. */
export function SourcePicker({ value, onPick }: { value: Choice['source']; onPick: (source: Choice['source']) => void }) {
  return (
    <div role='group' aria-label='Con qué ensayar' className='grid shrink-0 grid-cols-2 gap-1 rounded-[14px] border border-border bg-surface-2 p-1'>
      {SOURCES.map(([source, label]) => (
        <button
          key={source}
          type='button'
          aria-pressed={value === source}
          onClick={() => onPick(source)}
          className={`min-h-11 rounded-[10px] px-1.5 font-semibold whitespace-nowrap ${value === source ? 'bg-button text-white' : 'text-muted'}`}>
          <span className='text-[15px]'>{label}</span>
        </button>
      ))}
    </div>
  );
}

const toggle = (stems: Choice['stems'], name: StemName) => ({
  ...stems,
  [name]: { ...stems[name], on: !stems[name].on },
});

/** En el celular, arriba de los controles: sacar o traer un instrumento con un toque. */
export function StemBar({ stems, onStems }: MixProps) {
  return (
    <div role='group' aria-label='Instrumentos del video' className='shrink-0 border-t border-border bg-surface-2 px-2 py-1.5 lg:hidden'>
      <div className='mx-auto grid max-w-[640px] grid-cols-6 gap-1 short:grid-cols-3'>
        {STEM_NAMES.map((name) => {
          const [label, Icon] = STEMS[name];
          return (
            <button
              key={name}
              type='button'
              aria-pressed={stems[name].on}
              onClick={() => onStems(toggle(stems, name))}
              className={`flex h-14 min-w-0 flex-col items-center justify-center gap-[3px] rounded-xl short:h-11 short:gap-0 font-semibold ${stems[name].on ? ON : OFF}`}>
              <Icon aria-hidden size={22} />
              {/* Los botones tienen un tamaño de letra general: el chico va adentro. */}
              <span className='text-[12px] leading-4'>{label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

type RowsProps = MixProps & {
  sides: Choice['sides'];
  onSides: (sides: Choice['sides']) => void;
  /** El metrónomo es el mismo que con el teclado. */
  mix: Mix;
  onMix: (mix: Mix) => void;
};

const SIDES: [side: Side, label: string][] = [
  ['left', 'Izq.'],
  ['both', 'Ambos'],
  ['right', 'Der.'],
];

const ROW = 'grid min-h-13 grid-cols-[112px_1fr_78px] items-center gap-2';

/** El volumen y por qué lado sale. */
function Output({ label, level, side, disabled, onLevel, onSide }: { label: string; level: number; side: Side; disabled: boolean; onLevel: (level: number) => void; onSide: (side: Side) => void }) {
  return (
    <>
      <input
        type='range'
        aria-label={`Volumen: ${label}`}
        min={0}
        max={10}
        step={1}
        value={level}
        disabled={disabled}
        onChange={(event) => onLevel(Number(event.target.value))}
        className='h-11 w-full min-w-0 text-base accent-brand disabled:opacity-40'
      />
      <select
        aria-label={`Por dónde sale: ${label}`}
        value={side}
        disabled={disabled}
        onChange={(event) => onSide(event.target.value as Side)}
        className='h-11 w-full min-w-0 rounded-[10px] border border-field-border bg-surface px-1 text-base font-semibold text-text disabled:opacity-40'>
        {SIDES.map(([value, name]) => (
          <option key={value} value={value}>
            {name}
          </option>
        ))}
      </select>
    </>
  );
}

/** Cada instrumento y el metrónomo, con su volumen y su lado: en Ajustes y, en la PC, al costado. */
export function StemRows({ stems, onStems, sides, onSides, mix, onMix }: RowsProps) {
  return (
    <div className='flex flex-col gap-4'>
      <section aria-label='Instrumentos del video' className='flex flex-col'>
        <div className='mb-1 flex justify-between text-[13px] font-semibold text-muted'>
          <h3>Instrumentos del video</h3>
          <span aria-hidden className='w-[78px]'>
            Sale por
          </span>
        </div>
        {STEM_NAMES.map((name) => {
          const [label, Icon] = STEMS[name];
          const { on, level } = stems[name];
          return (
            <div key={name} className={ROW}>
              <button
                type='button'
                aria-pressed={on}
                onClick={() => onStems(toggle(stems, name))}
                className={`flex h-11 items-center gap-2 rounded-[10px] px-2.5 font-semibold ${on ? ON : OFF}`}>
                <Icon aria-hidden size={20} className='shrink-0' />
                <span className='text-[15px]'>{label}</span>
              </button>
              <Output
                label={label}
                level={level}
                side={sides[name]}
                disabled={!on}
                onLevel={(level) => onStems({ ...stems, [name]: { on, level } })}
                onSide={(side) => onSides({ ...sides, [name]: side })}
              />
            </div>
          );
        })}
        <p className='mt-2 text-[13px] leading-normal text-muted'>
          Tocá un instrumento para sacarlo y tocarlo vos. «Izq.» y «Der.» son los lados de los auriculares o de la consola.
        </p>
      </section>
      <section aria-label='Metrónomo' className='flex flex-col border-t border-border pt-3'>
        <div className={ROW}>
          <h3 className='text-[15px] font-semibold text-text'>Metrónomo</h3>
          <Output
            label='Metrónomo'
            level={mix.click}
            side={sides.click}
            disabled={!mix.clickStart && !mix.clickAlways}
            onLevel={(click) => onMix({ ...mix, click })}
            onSide={(click) => onSides({ ...sides, click })}
          />
        </div>
        <ClickToggles mix={mix} onMix={onMix} />
      </section>
    </div>
  );
}
