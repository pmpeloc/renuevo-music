import { AudioLines, AudioWaveform, Drum, Guitar, Mic, Piano, type LucideIcon } from 'lucide-react';
import type { Choice } from '@/lib/sing/video/choice';
import { STEM_NAMES, type StemName } from '@/lib/sing/video/file';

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
      <div className='mx-auto grid max-w-[640px] grid-cols-6 gap-1'>
        {STEM_NAMES.map((name) => {
          const [label, Icon] = STEMS[name];
          return (
            <button
              key={name}
              type='button'
              aria-pressed={stems[name].on}
              onClick={() => onStems(toggle(stems, name))}
              className={`flex h-14 min-w-0 flex-col items-center justify-center gap-[3px] rounded-xl font-semibold ${stems[name].on ? ON : OFF}`}>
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

/** Cada instrumento con su volumen: en Ajustes y, en la PC, al costado. */
export function StemRows({ stems, onStems }: MixProps) {
  return (
    <section aria-label='Instrumentos del video' className='flex flex-col'>
      <h3 className='mb-1 text-[13px] font-semibold text-muted'>Instrumentos del video</h3>
      {STEM_NAMES.map((name) => {
        const [label, Icon] = STEMS[name];
        const { on, level } = stems[name];
        return (
          <div key={name} className='grid min-h-13 grid-cols-[116px_1fr] items-center gap-3'>
            <button
              type='button'
              aria-pressed={on}
              onClick={() => onStems(toggle(stems, name))}
              className={`flex h-11 items-center gap-2.5 rounded-[10px] px-2.5 font-semibold ${on ? ON : OFF}`}>
              <Icon aria-hidden size={20} className='shrink-0' />
              <span className='text-[15px]'>{label}</span>
            </button>
            <input
              type='range'
              aria-label={`Volumen: ${label}`}
              min={0}
              max={10}
              step={1}
              value={level}
              disabled={!on}
              onChange={(event) =>
                onStems({
                  ...stems,
                  [name]: { on, level: Number(event.target.value) },
                })
              }
              className='h-11 w-full min-w-0 text-base accent-brand disabled:opacity-40'
            />
          </div>
        );
      })}
      <p className='mt-2 text-[13px] leading-normal text-muted'>Tocá un instrumento para sacarlo y tocarlo vos. Con la barra le subís o bajás el volumen.</p>
    </section>
  );
}
