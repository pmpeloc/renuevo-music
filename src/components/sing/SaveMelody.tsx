'use client';
import { useState } from 'react';
import { Check, Users } from 'lucide-react';
import Button from '@/components/ui/Button';
import { saveMelody } from '@/lib/melodyStore';
import { pitches } from '@/lib/voice/key';
import type { Take } from '@/lib/voice/notes';
import type { MusicalKey } from '@/types';

type SaveMelodyProps = {
  songId: string;
  profileId: string;
  take: Take;
  /** El tono en que la cantó. */
  sungIn: MusicalKey;
  name: (key: MusicalKey) => string;
  onSaved: () => void;
};

/** Lo que cantó sirve para recomendarle un tono a toda la iglesia. Se guarda solo si lo pide: son las notas, no la voz. */
export default function SaveMelody({ songId, profileId, take, sungIn, name, onSaved }: SaveMelodyProps) {
  const [state, setState] = useState<{ in: MusicalKey; step: 'saving' | 'saved' | 'failed' } | null>(null);
  // Si después elige otro de los tonos posibles, hay que guardarla de nuevo.
  const step = state?.in === sungIn ? state.step : null;
  const notes = pitches(take);
  if (notes.length < 2) return null;

  async function save() {
    setState({ in: sungIn, step: 'saving' });
    const [low, high] = [notes[0][0], notes[notes.length - 1][0]];
    const done = await saveMelody({ song_id: songId, key: sungIn, low, high, notes, source: 'voice' }, profileId).catch(() => false);
    setState({ in: sungIn, step: done ? 'saved' : 'failed' });
    if (done) onSaved();
  }

  return (
    <div className='flex flex-col gap-2 border-t border-border pt-3'>
      <p className='text-[15px] text-text'>¿Cantaste también la parte más aguda, casi siempre el coro?</p>
      <p className='text-[13px] text-muted'>
        Guardá la melodía y la app recomienda un tono para que cante toda la iglesia. Queda anotada en {name(sungIn)}, para todos. Tu voz no se guarda.
      </p>
      <Button variant='secondary' icon={step === 'saved' ? Check : Users} loading={step === 'saving'} disabled={step === 'saved'} onClick={() => void save()} className='w-fit'>
        {step === 'saved' ? 'Melodía guardada' : 'Guardar la melodía'}
      </Button>
      <p role='status' className={step === 'failed' ? 'text-sm text-danger' : 'sr-only'}>
        {step === 'failed' ? 'No se pudo guardar. Revisá la conexión y probá de nuevo.' : step === 'saved' ? 'Melodía guardada.' : ''}
      </p>
    </div>
  );
}
