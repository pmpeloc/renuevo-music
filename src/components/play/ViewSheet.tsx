'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import { Minus, Pencil, Plus } from 'lucide-react';
import Button from '@/components/ui/Button';
import Chip from '@/components/ui/Chip';
import IconButton from '@/components/ui/IconButton';
import Sheet from '@/components/ui/Sheet';
import { MAX_CAPO } from '@/lib/capo';
import { capoText } from '@/lib/playView';
import { NOTATIONS, SIZE_RANGE, SPEED_RANGE, VERSIONS, type ViewPrefs } from '@/lib/viewPrefs';
import type { MusicalKey } from '@/types';
import type { FullFit } from './FullView';

type ViewSheetProps = {
  open: boolean;
  onClose: () => void;
  prefs: ViewPrefs;
  layout: 'list' | 'full';
  fit: FullFit | null;
  onChange: (change: Partial<ViewPrefs>) => void;
  sounding: MusicalKey;
  capo: number;
  onCapo: (capo: number) => void;
  editHref: string;
};

const CONTENT = [
  ['both', 'Letra y acordes'],
  ['chords', 'Solo acordes'],
  ['lyrics', 'Solo letra'],
] as const;
const SECTIONS = [
  ['full', 'Nombre completo'],
  ['short', 'Abreviatura'],
] as const;
const LAYOUT = [
  ['list', 'Lista'],
  ['full', 'Entera'],
] as const;

const LIST_STEP = 2;
const clamp = (value: number, { min, max }: { min: number; max: number }) => Math.min(max, Math.max(min, value));

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title}>
      <h3 className='mb-2 text-[13px] font-semibold text-muted'>{title}</h3>
      {children}
    </section>
  );
}

function Choice<T extends string>({
  options,
  value,
  onPick,
}: {
  options: readonly (readonly [T, string])[];
  value: T;
  onPick: (value: T) => void;
}) {
  return (
    <div className='flex flex-wrap gap-2'>
      {options.map(([option, label]) => (
        <Chip key={option} size='lg' pressed={option === value} onClick={() => onPick(option)}>
          {label}
        </Chip>
      ))}
    </div>
  );
}

function Stepper({
  less,
  more,
  value,
  onLess,
  onMore,
}: {
  less: string;
  more: string;
  value: ReactNode;
  /** Sin la función, el botón queda deshabilitado: se llegó al límite. */
  onLess: (() => void) | false;
  onMore: (() => void) | false;
}) {
  return (
    <div className='inline-flex items-center rounded-xl border border-field-border'>
      <IconButton label={less} icon={Minus} disabled={!onLess} onClick={onLess || undefined} />
      <span aria-live='polite' className='min-w-14 text-center text-[15px] font-semibold text-text'>
        {value}
      </span>
      <IconButton label={more} icon={Plus} disabled={!onMore} onClick={onMore || undefined} />
    </div>
  );
}

export default function ViewSheet({
  open,
  onClose,
  prefs,
  layout,
  fit,
  onChange,
  sounding,
  capo,
  onCapo,
  editHref,
}: ViewSheetProps) {
  const full = layout === 'full';
  const size = full ? (fit?.size ?? prefs.fullSize ?? SIZE_RANGE.min) : prefs.listSize;
  const step = full ? 1 : LIST_STEP;
  const resize = (by: number) => {
    const next = clamp(size + by, SIZE_RANGE);
    onChange(full ? { fullSize: next } : { listSize: next });
  };

  return (
    <Sheet open={open} onClose={onClose} title='Vista'>
      <div className='flex flex-col gap-5'>
        <Group title='Cómo se ve'>
          <Choice options={LAYOUT} value={layout} onPick={(value) => onChange({ layout: value })} />
        </Group>
        <Group title='Tamaño de letra'>
          <div className='flex flex-wrap items-center gap-3'>
            <Stepper
              less='Achicar la letra'
              more='Agrandar la letra'
              value={size}
              // Entera ya usa la letra más grande con la que entra todo: más chica no suma nada.
              onLess={size > SIZE_RANGE.min && !(full && fit?.whole) && (() => resize(-step))}
              onMore={size < SIZE_RANGE.max && (() => resize(step))}
            />
            {full && prefs.fullSize !== null && (
              <Button variant='ghost' onClick={() => onChange({ fullSize: null })}>
                Ajustar a la pantalla
              </Button>
            )}
          </div>
          {full && fit && !fit.whole && (
            <p className='mt-2 text-[13px] text-muted'>Con esta letra la canción va en páginas.</p>
          )}
        </Group>
        <Group title='Capo'>
          <div className='flex flex-wrap items-center gap-x-3 gap-y-2'>
            <Stepper
              less='Bajar el capo'
              more='Subir el capo'
              value={capo}
              onLess={capo > 0 && (() => onCapo(capo - 1))}
              onMore={capo < MAX_CAPO && (() => onCapo(capo + 1))}
            />
            <p className='text-[15px] text-text'>{capoText(sounding, capo, prefs.notation)}</p>
          </div>
        </Group>
        <Group title='Qué se muestra'>
          <Choice options={CONTENT} value={prefs.content} onPick={(content) => onChange({ content })} />
        </Group>
        <Group title='Acordes'>
          <Choice options={NOTATIONS} value={prefs.notation} onPick={(notation) => onChange({ notation })} />
          <div className='mt-2'>
            <Choice options={VERSIONS} value={prefs.chords} onPick={(chords) => onChange({ chords })} />
          </div>
        </Group>
        <Group title='Partes de la canción'>
          <Choice options={SECTIONS} value={prefs.sections} onPick={(sections) => onChange({ sections })} />
        </Group>
        {!full && (
          <Group title='Velocidad al bajar solo'>
            <Stepper
              less='Más lento'
              more='Más rápido'
              value={prefs.speed}
              onLess={prefs.speed > SPEED_RANGE.min && (() => onChange({ speed: prefs.speed - 1 }))}
              onMore={prefs.speed < SPEED_RANGE.max && (() => onChange({ speed: prefs.speed + 1 }))}
            />
          </Group>
        )}
        <Link
          href={editHref}
          className='inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-border-strong px-4 text-[15px] font-semibold text-text hover:bg-surface-2'>
          <Pencil size={18} aria-hidden='true' />
          Editar acordes
        </Link>
      </div>
    </Sheet>
  );
}
