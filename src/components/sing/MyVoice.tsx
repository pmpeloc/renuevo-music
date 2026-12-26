'use client';
import { useState } from 'react';
import { Mic, RotateCw, Trash2 } from 'lucide-react';
import Button from '@/components/ui/Button';
import { useVoiceRange } from '@/hooks/useVoiceRange';
import { noteName } from '@/lib/voice/notes';
import { clearRange } from '@/lib/voiceStore';
import type { Profile } from '@/types';
import MeasureVoice from './MeasureVoice';

/** Hasta dónde canta cómoda la persona. La misma en «Registro vocal» y en Perfil. */
export default function MyVoice({ profile }: { profile: Profile }) {
  const { range, changeRange } = useVoiceRange(profile);
  const [measuring, setMeasuring] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [failed, setFailed] = useState(false);

  async function clear() {
    setClearing(true);
    const done = await clearRange(profile.id).catch(() => false);
    setClearing(false);
    setFailed(!done);
    if (done) changeRange(null);
  }

  return (
    <>
      {range ? (
        <>
          <p className='text-[15px] text-muted'>
            Tu voz cómoda va de <b className='font-display text-xl text-text'>{noteName(range.low)}</b> a{' '}
            <b className='font-display text-xl text-text'>{noteName(range.high)}</b>
          </p>
          <div className='flex flex-wrap gap-2'>
            <Button variant='secondary' icon={RotateCw} disabled={clearing} onClick={() => setMeasuring(true)}>
              Medir de nuevo
            </Button>
            <Button variant='ghost' icon={Trash2} loading={clearing} onClick={() => void clear()}>
              Borrar
            </Button>
          </div>
        </>
      ) : (
        <>
          <p className='text-[15px] text-muted'>Todavía no la mediste. Es un minuto, una sola vez, y sirve para recomendarte un tono.</p>
          <Button variant='secondary' icon={Mic} onClick={() => setMeasuring(true)} className='w-fit'>
            Medir mi voz
          </Button>
        </>
      )}
      {failed && (
        <p role='alert' className='text-sm text-danger'>
          No se pudo borrar. Revisá la conexión y probá de nuevo.
        </p>
      )}
      {measuring && (
        <MeasureVoice
          profileId={profile.id}
          onClose={() => setMeasuring(false)}
          onSaved={(next) => {
            setMeasuring(false);
            setFailed(false);
            changeRange(next);
          }}
        />
      )}
    </>
  );
}
