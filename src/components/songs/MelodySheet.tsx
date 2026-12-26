'use client';
import { useState, type ReactNode } from 'react';
import Button from '@/components/ui/Button';
import Sheet from '@/components/ui/Sheet';
import Stepper from '@/components/ui/Stepper';
import { saveMelody } from '@/lib/melodyStore';
import { keyName } from '@/lib/playView';
import type { Melody } from '@/lib/sing/congregation';
import { noteText } from '@/lib/sing/fit';
import type { MusicalKey } from '@/types';
import KeyPicker from './KeyPicker';

type MelodySheetProps = {
  songId: string;
  profileId: string;
  /** La que ya está guardada, para corregirla. */
  melody: Melody | null;
  /** El tono elegido en la pantalla, como punto de partida. */
  suggested: MusicalKey | null;
  onClose: () => void;
  onSaved: () => void;
};

/** De Do 2 a Do 7: más allá no canta nadie. */
const RANGE = { low: 36, high: 96 };
/** Una octava, de Do a Do: un punto de partida. */
const START = { low: 60, high: 72 };

const name = (key: MusicalKey) => keyName(key, 'latin');

/** Para quien conoce la melodía: en qué tono está, y su nota más grave y más aguda. */
export default function MelodySheet({ songId, profileId, melody, suggested, onClose, onSaved }: MelodySheetProps) {
  const [key, setKey] = useState<MusicalKey | null>(melody?.key ?? suggested);
  const [low, setLow] = useState(melody?.low ?? START.low);
  const [high, setHigh] = useState(melody?.high ?? START.high);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);

  async function save() {
    if (!key) return;
    setSaving(true);
    setFailed(false);
    const done = await saveMelody({ song_id: songId, key, low, high, notes: null, source: 'hand' }, profileId).catch(() => false);
    setSaving(false);
    setFailed(!done);
    if (done) onSaved();
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title='La melodía'
      footer={
        <div className='flex flex-col gap-2'>
          {failed && (
            <p role='alert' className='text-sm text-danger'>
              No se pudo guardar. Revisá la conexión y probá de nuevo.
            </p>
          )}
          <Button variant='primary' size='lg' disabled={!key} loading={saving} onClick={() => void save()}>
            Guardar para todos
          </Button>
        </div>
      }>
      <div className='flex flex-col gap-5'>
        <p className='text-[15px] text-muted'>Elegí un tono y decinos, en ese tono, cuál es la nota más grave y cuál la más aguda de la melodía.</p>
        <KeyPicker label='Tono' value={key} onChange={setKey} />
        <Row label='La más grave'>
          <Stepper
            less='Más grave'
            more='Más aguda'
            value={noteText(low, name)}
            onLess={low > RANGE.low && (() => setLow(low - 1))}
            onMore={low < high - 1 && (() => setLow(low + 1))}
          />
        </Row>
        <Row label='La más aguda'>
          <Stepper
            less='Más grave'
            more='Más aguda'
            value={noteText(high, name)}
            onLess={high > low + 1 && (() => setHigh(high - 1))}
            onMore={high < RANGE.high && (() => setHigh(high + 1))}
          />
        </Row>
        <p className='text-[13px] text-muted'>Da lo mismo si la pensás en la voz de un varón o de una mujer.</p>
      </div>
    </Sheet>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div role='group' aria-label={label} className='flex flex-wrap items-center justify-between gap-3'>
      <span className='text-[15px] font-medium text-text'>{label}</span>
      {children}
    </div>
  );
}
