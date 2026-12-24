'use client';

import SettingsSheet from '@/components/settings/SettingsSheet';
import ReadingOptions from '@/components/settings/ReadingOptions';
import Choice, { Group } from '@/components/ui/Choice';
import Stepper from '@/components/ui/Stepper';
import type { Chart } from '@/lib/chart';
import { SIZE_RANGE, SPEED_RANGE, type ViewPrefs } from '@/lib/viewPrefs';
import type { MusicalKey } from '@/types';
import type { FullFit } from './FullView';

type ViewSheetProps = {
  open: boolean;
  onClose: () => void;
  prefs: ViewPrefs;
  layout: 'list' | 'full';
  fit: FullFit | null;
  onChange: (change: Partial<ViewPrefs>) => void;
  chart: Chart;
  original: MusicalKey;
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
const LAYOUT = [
  ['list', 'Lista'],
  ['full', 'Entera'],
] as const;

const LIST_STEP = 2;
const clamp = (value: number, { min, max }: { min: number; max: number }) => Math.min(max, Math.max(min, value));

export default function ViewSheet({
  open,
  onClose,
  prefs,
  layout,
  fit,
  onChange,
  chart,
  original,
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
    <SettingsSheet
      open={open}
      onClose={onClose}
      reading={
        <ReadingOptions
          content={{ options: CONTENT, value: prefs.content, onPick: (content) => onChange({ content }) }}
          prefs={prefs}
          onPrefs={onChange}
          chart={chart}
          original={original}
          sounding={sounding}
          capo={capo}
          onCapo={onCapo}
          size={{
            value: size,
            // Entera ya usa la letra más grande con la que entra todo: más chica no suma nada.
            onLess: size > SIZE_RANGE.min && !(full && fit?.whole) && (() => resize(-step)),
            onMore: size < SIZE_RANGE.max && (() => resize(step)),
            onReset: full && prefs.fullSize !== null ? () => onChange({ fullSize: null }) : undefined,
            note: full && fit && !fit.whole ? 'Con esta letra la canción va en páginas.' : undefined,
          }}
          editHref={editHref}
        />
      }
      own={{
        label: 'Pantalla',
        content: (
          <>
            <Group title='Cómo se ve'>
              <Choice options={LAYOUT} value={layout} onPick={(value) => onChange({ layout: value })} />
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
          </>
        ),
      }}
    />
  );
}
