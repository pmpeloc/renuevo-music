'use client';

import { useState } from 'react';
import KeyPicker from '@/components/songs/KeyPicker';
import Button from '@/components/ui/Button';
import Sheet from '@/components/ui/Sheet';
import { isMinor, type Notation } from '@/lib/chords';
import type { LiveState } from '@/lib/liveSongs';
import { keyName } from '@/lib/playView';
import type { MusicalKey } from '@/types';
import { CONNECTION_TEXT } from './ConnectionBar';

type KeySheetProps = {
  /** El de la lista. Puede cambiar con la hoja abierta. */
  current: MusicalKey | null;
  /** El de los acordes cargados: fija si se elige entre mayores o menores. */
  original: MusicalKey | null;
  notation: Notation;
  state: LiveState;
  /** `false` si la canción ya no está en la lista. Si no se pudo, falla. */
  onChange: (key: MusicalKey) => Promise<boolean>;
  onClose: () => void;
};

export default function KeySheet({ current, original, notation, state, onChange, onClose }: KeySheetProps) {
  const [picked, setPicked] = useState<MusicalKey | null>(null);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const reference = original ?? current;
  const value = picked ?? current;
  const chosen = picked && picked !== current ? picked : null;

  async function save(key: MusicalKey) {
    setSaving(true);
    setProblem(null);
    try {
      if (await onChange(key)) return onClose();
      setProblem('Ya no está en la lista.');
    } catch {
      setProblem('No se pudo cambiar. Revisá la conexión y probá de nuevo.');
    }
    setSaving(false);
  }

  return (
    <Sheet
      open
      title='Cambiar el tono'
      onClose={onClose}
      footer={
        <div className='flex flex-col gap-2'>
          {state !== 'live' && (
            <p role='status' className='text-sm text-warning'>
              {CONNECTION_TEXT[state]}. Para cambiarlo hace falta conexión.
            </p>
          )}
          {problem && (
            <p role='alert' className='text-sm text-danger'>
              {problem}
            </p>
          )}
          <Button
            variant='primary'
            className='w-full'
            loading={saving}
            disabled={state !== 'live' || !chosen}
            onClick={() => chosen && save(chosen)}>
            {chosen ? `Cambiar a ${keyName(chosen, notation)} para todos` : 'Elegí otro tono'}
          </Button>
        </div>
      }>
      <p className='mb-3 text-[15px] leading-relaxed text-muted'>
        {current ? `En la lista está en ${keyName(current, notation)}. ` : 'Todavía no tiene tono en la lista. '}
        Cambia solo en este servicio y lo ve todo el equipo.
      </p>
      <KeyPicker
        label='Tono'
        value={value}
        onChange={setPicked}
        disabled={state !== 'live' || saving}
        mode={reference ? (isMinor(reference) ? 'minor' : 'major') : undefined}
      />
    </Sheet>
  );
}
