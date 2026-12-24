import Link from 'next/link';
import { Pencil } from 'lucide-react';
import Button from '@/components/ui/Button';
import Choice, { Group, type Options } from '@/components/ui/Choice';
import Stepper from '@/components/ui/Stepper';
import { suggestCapo } from '@/lib/capoSuggest';
import type { Chart } from '@/lib/chart';
import { NOTATIONS, SECTIONS, VERSIONS, type ViewPrefs } from '@/lib/viewPrefs';
import type { MusicalKey } from '@/types';
import CapoStepper from './CapoStepper';

type ReadingOptionsProps<T extends string> = {
  /** Lo que se puede mostrar cambia un poco: al cantar siempre está la letra. */
  content: { options: Options<T>; value: T; onPick: (value: T) => void };
  prefs: ViewPrefs;
  onPrefs: (change: Partial<ViewPrefs>) => void;
  chart: Chart;
  original: MusicalKey;
  sounding: MusicalKey;
  capo: number;
  onCapo: (capo: number) => void;
  /** El tamaño es de cada pantalla. Sin la función, el botón queda deshabilitado. */
  size: { value: number; onLess: (() => void) | false; onMore: (() => void) | false; onReset?: () => void; note?: string };
  editHref: string;
};

/** Cómo se lee una canción. Es lo mismo, y en el mismo orden, al tocar y al cantar con el piano. */
export default function ReadingOptions<T extends string>({ content, prefs, onPrefs, chart, original, sounding, capo, onCapo, size, editHref }: ReadingOptionsProps<T>) {
  return (
    <>
      <Group title='Qué se muestra'>
        <Choice {...content} />
      </Group>
      <Group title='Acordes'>
        <Choice options={VERSIONS} value={prefs.chords} onPick={(chords) => onPrefs({ chords })} />
        <p className='mt-2 text-[13px] text-muted'>Los simples van sin séptimas ni bajos.</p>
      </Group>
      <Group title='Cómo se escriben'>
        <Choice options={NOTATIONS} value={prefs.notation} onPick={(notation) => onPrefs({ notation })} />
      </Group>
      <Group title='Capo'>
        <CapoStepper sounding={sounding} capo={capo} suggested={suggestCapo(chart, original, sounding)} notation={prefs.notation} onCapo={onCapo} />
      </Group>
      <Group title='Tamaño de letra'>
        <div className='flex flex-wrap items-center gap-3'>
          <Stepper less='Achicar la letra' more='Agrandar la letra' value={size.value} onLess={size.onLess} onMore={size.onMore} />
          {size.onReset && (
            <Button variant='ghost' onClick={size.onReset}>
              Ajustar a la pantalla
            </Button>
          )}
        </div>
        {size.note && <p className='mt-2 text-[13px] text-muted'>{size.note}</p>}
      </Group>
      <Group title='Partes de la canción'>
        <Choice options={SECTIONS} value={prefs.sections} onPick={(sections) => onPrefs({ sections })} />
      </Group>
      <Link
        href={editHref}
        className='inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-border-strong px-4 text-[15px] font-semibold text-text hover:bg-surface-2'>
        <Pencil size={18} aria-hidden='true' />
        Editar acordes
      </Link>
    </>
  );
}
