'use client';
import { useState } from 'react';
import { Users } from 'lucide-react';
import Button from '@/components/ui/Button';
import type { KeyFacts } from '@/lib/melodyStore';
import { keyName } from '@/lib/playView';
import { keyAdvice } from '@/lib/sing/congregationText';
import type { MusicalKey } from '@/types';
import MelodySheet from './MelodySheet';

type KeyAdviceProps = {
  songId: string;
  facts: KeyFacts;
  /** El elegido hasta ahora. */
  value: MusicalKey | null;
  /** El último tono en que la cantó quien mira, si se sabe. */
  last?: MusicalKey | null;
  /** Quien mira es quien la dirige. */
  own: boolean;
  profileId: string;
  name: (key: MusicalKey) => string;
  onUse: (key: MusicalKey) => void;
  /** Cambió la melodía: hay que leer de nuevo. */
  onMelody: () => void;
};

const latin = (key: MusicalKey) => keyName(key, 'latin');

/** En qué tono canta más fuerte toda la iglesia. Recomienda: el tono lo cambia la persona. */
export default function KeyAdvice({ songId, facts, value, last, own, profileId, name, onUse, onMelody }: KeyAdviceProps) {
  const [editing, setEditing] = useState(false);
  const { title, lines, current, use, missing } = keyAdvice({ ...facts, chosen: value, last, own, name, note: latin });

  return (
    <section aria-label='Tono recomendado' className='flex shrink-0 flex-col gap-3 rounded-[18px] border border-tint-border bg-tint p-4'>
      <div role='status' className='flex items-start gap-2.5'>
        <Users size={18} aria-hidden='true' className='mt-0.5 shrink-0 text-accent-text' />
        <div className='flex min-w-0 flex-col gap-1 text-[15px] text-accent-soft'>
          <p className='font-semibold text-text'>{title}</p>
          {lines.map((line) => (
            <p key={line}>{line}</p>
          ))}
          {current && (
            <p>
              <b className='font-semibold text-text'>{current.title}</b> {current.text}
            </p>
          )}
        </div>
      </div>
      <div className='flex flex-wrap gap-2'>
        {use && (
          <Button variant='secondary' onClick={() => onUse(use)}>
            Usar {name(use)}
          </Button>
        )}
        <Button variant='ghost' onClick={() => setEditing(true)}>
          {missing ? 'Cargar la melodía' : 'Corregir la melodía'}
        </Button>
      </div>
      {editing && (
        <MelodySheet
          songId={songId}
          profileId={profileId}
          melody={facts.melody}
          suggested={value}
          onClose={() => setEditing(false)}
          onSaved={() => {
            setEditing(false);
            onMelody();
          }}
        />
      )}
    </section>
  );
}
