'use client';

import { useState } from 'react';
import type { MusicalKey } from '@/types';

type KeyPickerProps = {
  label: string;
  value: MusicalKey | null;
  onChange: (key: MusicalKey | null) => void;
  hint?: string;
  disabled?: boolean;
};

// Tónicas en el orden de MUSICAL_KEYS; el menor es la tónica + «m».
const ROOTS = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'] as const;
type Root = (typeof ROOTS)[number];

const toKey = (root: Root, minor: boolean) => (minor ? `${root}m` : root) as MusicalKey;

const OPTION = 'h-11 rounded-xl border text-[15px] transition-colors';
const optionState = (pressed: boolean) =>
  pressed
    ? 'border-brand bg-tint font-semibold text-accent-soft'
    : 'border-field-border bg-transparent font-medium text-text hover:bg-surface-2';

export default function KeyPicker({ label, value, onChange, hint, disabled }: KeyPickerProps) {
  // Sin tono elegido, recuerda el modo para el próximo toque.
  const [minorDraft, setMinorDraft] = useState(false);
  const minor = value ? value.endsWith('m') : minorDraft;
  const root = value ? ((minor ? value.slice(0, -1) : value) as Root) : null;

  function setMode(nextMinor: boolean) {
    setMinorDraft(nextMinor);
    if (root) onChange(toKey(root, nextMinor));
  }

  return (
    <fieldset disabled={disabled} className='min-w-0 disabled:opacity-50'>
      <legend className='mb-2.5 text-sm font-semibold text-text'>{label}</legend>
      <div className='flex flex-col gap-2'>
        <div
          role='group'
          aria-label={`${label}: modo`}
          className='flex w-fit rounded-xl border border-field-border p-0.5'>
          {[false, true].map((isMinor) => (
            <button
              key={String(isMinor)}
              type='button'
              aria-pressed={minor === isMinor}
              onClick={() => setMode(isMinor)}
              className={`h-11 rounded-[10px] px-4 text-sm transition-colors ${
                minor === isMinor
                  ? 'bg-tint font-semibold text-accent-soft'
                  : 'font-medium text-muted hover:text-text'
              }`}>
              {isMinor ? 'Menor' : 'Mayor'}
            </button>
          ))}
        </div>
        <div className='grid grid-cols-6 gap-1.5'>
          {ROOTS.map((r) => (
            <button
              key={r}
              type='button'
              aria-pressed={root === r}
              onClick={() => onChange(toKey(r, minor))}
              className={`${OPTION} font-display ${optionState(root === r)}`}>
              {minor ? `${r}m` : r}
            </button>
          ))}
        </div>
        <button
          type='button'
          aria-pressed={value === null}
          onClick={() => onChange(null)}
          className={`${OPTION} px-3.5 ${optionState(value === null)}`}>
          Sin especificar
        </button>
        {hint && <p className='text-[13px] text-muted'>{hint}</p>}
      </div>
    </fieldset>
  );
}
