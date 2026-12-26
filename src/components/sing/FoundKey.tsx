'use client';
import { useState } from 'react';
import { ChevronDown, Mic } from 'lucide-react';
import KeyPicker from '@/components/songs/KeyPicker';
import Button from '@/components/ui/Button';
import Chip from '@/components/ui/Chip';
import { useVoiceRange } from '@/hooks/useVoiceRange';
import type { Notation } from '@/lib/chords';
import { keyName } from '@/lib/playView';
import type { Found } from '@/lib/sing/find';
import { fitText } from '@/lib/sing/fit';
import type { MusicalKey, Profile } from '@/types';
import MeasureVoice from './MeasureVoice';
import SaveMelody from './SaveMelody';

type FoundKeyProps = {
  /** Mientras suena se esconde, sin perder lo que ya anotó. */
  hidden: boolean;
  songId: string;
  found: Found;
  /** De las opciones, en cuál se supone que cantó. */
  sungIn: MusicalKey;
  /** En el que suena ahora. */
  sounding: MusicalKey;
  notation: Notation;
  profile: Profile;
  onPick: (key: MusicalKey) => void;
  onMove: (key: MusicalKey) => void;
  /** El que dio un teclado de verdad. `true` si quedó guardado. */
  onReal: (key: MusicalKey | null) => Promise<boolean>;
  /** Guardó la melodía. `null`: todavía no hay dónde guardarla. */
  onMelody: (() => void) | null;
};

/** Lo que salió de cantar, arriba de la letra: el tono, cómo le queda, y con qué confirmarlo. */
export default function FoundKey({ hidden, songId, found, sungIn, sounding, notation, profile, onPick, onMove, onReal, onMelody }: FoundKeyProps) {
  const { range, changeRange } = useVoiceRange(profile);
  const [measuring, setMeasuring] = useState(false);
  const [real, setReal] = useState<MusicalKey | null>(null);
  const [noted, setNoted] = useState<'yes' | 'no' | null>(null);

  const name = (key: MusicalKey) => keyName(key, notation);
  const { text, suggested } = fitText(found, sungIn, sounding, range, name);
  const first = found.options[0].key;

  return (
    <section hidden={hidden} aria-label='El tono que sacamos' className='flex shrink-0 flex-col gap-3 rounded-[18px] border border-border bg-surface p-4'>
      <div className='flex flex-col gap-1'>
        <h2 className='font-display text-lg font-semibold text-text'>
          {found.clear ? `Cantaste en ${name(first)}` : `Puede ser ${name(first)}. Probalo con el piano`}
        </h2>
        <p className='text-[13px] text-muted'>Está en prueba: confirmalo antes del ensayo.</p>
      </div>

      {!found.clear && found.options.length > 1 && (
        <div role='group' aria-label='Otros tonos posibles' className='flex flex-wrap gap-2'>
          {found.options.map(({ key }) => (
            <Chip key={key} pressed={sungIn === key} onClick={() => onPick(key)}>
              {name(key)}
            </Chip>
          ))}
        </div>
      )}

      <p role='status' className='text-[15px] text-text'>
        {text}
      </p>
      {suggested && (
        <Button variant='secondary' onClick={() => onMove(suggested)} className='w-fit'>
          Probá en {name(suggested)}
        </Button>
      )}
      {!range && (
        <Button variant='secondary' icon={Mic} onClick={() => setMeasuring(true)} className='w-fit'>
          Medir mi voz
        </Button>
      )}

      {/* Con el tono en duda no se guarda para todos: anotada en otro, recomendaría cualquiera. */}
      {onMelody &&
        (found.clear || real ? (
          <SaveMelody songId={songId} profileId={profile.id} take={found.take} sungIn={real ?? sungIn} name={name} onSaved={onMelody} />
        ) : (
          <p className='border-t border-border pt-3 text-[13px] text-muted'>
            Para guardar la melodía y recomendar un tono para toda la iglesia, primero anotá acá abajo el tono real, con un teclado.
          </p>
        ))}

      <details className='group border-t border-border pt-1'>
        <summary className='flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 text-[15px] font-medium text-accent-text [&::-webkit-details-marker]:hidden'>
          ¿Alguien tiene un teclado? Anotá el tono real
          <ChevronDown size={20} aria-hidden='true' className='shrink-0 transition-transform group-open:rotate-180 motion-reduce:transition-none' />
        </summary>
        <div className='flex flex-col gap-2 pt-2'>
          <KeyPicker
            label='El tono real'
            value={real}
            onChange={async (key) => {
              setReal(key);
              setNoted(null);
              setNoted((await onReal(key)) ? 'yes' : 'no');
            }}
          />
          <p role='status' className='text-[13px] text-muted'>
            {noted === 'yes' ? 'Anotado. Nos ayuda a mejorar la prueba.' : noted === 'no' ? 'No se pudo anotar. No cambia nada de tu canción.' : ''}
          </p>
        </div>
      </details>

      {measuring && (
        <MeasureVoice
          profileId={profile.id}
          onClose={() => setMeasuring(false)}
          onSaved={(next) => {
            setMeasuring(false);
            changeRange(next);
          }}
        />
      )}
    </section>
  );
}
