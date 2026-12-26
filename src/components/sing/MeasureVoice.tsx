'use client';
import { useState } from 'react';
import { Mic } from 'lucide-react';
import Button from '@/components/ui/Button';
import Sheet from '@/components/ui/Sheet';
import { useListener } from '@/hooks/useListener';
import { TROUBLE, rangeProblem } from '@/lib/sing/find';
import type { VoiceRange } from '@/lib/voice/advice';
import { heldNote, noteName } from '@/lib/voice/notes';
import { saveRange } from '@/lib/voiceStore';
import VoiceMeter from './VoiceMeter';

type MeasureVoiceProps = {
  profileId: string;
  onClose: () => void;
  onSaved: (range: VoiceRange) => void;
};

const STEPS = {
  low: { count: '1 de 2', title: 'Cantá la nota más grave que te sale cómoda', hint: 'Sostenela 2 segundos con una «a».' },
  high: { count: '2 de 2', title: 'Cantá la nota más aguda que te sale cómoda, sin forzar', hint: 'Sostenela 2 segundos con una «a».' },
};

const CLOSE = 'Las dos notas quedaron muy cerca. Cantá la aguda más arriba, sin forzar.';
const FAILED = 'No se pudo guardar. Revisá la conexión y probá de nuevo.';

/** Se monta al abrirla y se desmonta al cerrarla: así, cerrar apaga el micrófono y empieza de cero la próxima vez. */
export default function MeasureVoice({ profileId, onClose, onSaved }: MeasureVoiceProps) {
  const [low, setLow] = useState<number | null>(null);
  // La que se acaba de cantar, hasta que diga que está bien.
  const [note, setNote] = useState<number | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const { state, begin } = useListener({
    maxSeconds: 10,
    enough: 3,
    analyze: heldNote,
    onResult(next) {
      const what = rangeProblem(low, next);
      setNote(what ? null : next);
      setProblem(what && (what === 'close' ? CLOSE : TROUBLE.quiet));
    },
    onProblem: (what) => setProblem(TROUBLE[what]),
  });

  const { count, title, hint } = STEPS[low === null ? 'low' : 'high'];
  const busy = state.step !== 'idle';

  function listen() {
    setNote(null);
    setProblem(null);
    begin();
  }

  async function accept() {
    if (note === null) return;
    if (low === null) {
      setLow(note);
      setNote(null);
      return;
    }
    const range = { low, high: note };
    setSaving(true);
    setProblem(null);
    const saved = await saveRange(profileId, range).catch(() => false);
    setSaving(false);
    if (saved) onSaved(range);
    else setProblem(FAILED);
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title='Medir mi voz'
      footer={
        note === null ? (
          <Button variant='primary' size='lg' icon={Mic} loading={busy} onClick={listen} className='w-full'>
            {busy ? 'Escuchando' : problem ? 'Cantar de nuevo' : 'Empezar'}
          </Button>
        ) : (
          <div className='flex flex-col gap-2'>
            <Button variant='primary' size='lg' loading={saving} onClick={() => void accept()} className='w-full'>
              {low === null ? 'Seguir con la aguda' : 'Guardar'}
            </Button>
            <Button variant='secondary' size='lg' disabled={saving} onClick={listen} className='w-full'>
              Repetir
            </Button>
          </div>
        )
      }>
      <div className='flex min-h-44 flex-col items-center justify-center gap-2 text-center'>
        {note !== null ? (
          <p role='status' className='font-display text-xl font-bold text-text'>
            {low === null ? `Tu nota más grave es ${noteName(note)}` : `Tu voz cómoda va de ${noteName(low)} a ${noteName(note)}`}
          </p>
        ) : (
          <>
            <p className='text-sm font-semibold text-accent-text'>{count}</p>
            <p className='font-display text-xl font-bold text-text'>{title}</p>
            <p className='text-[15px] text-muted'>{hint}</p>
          </>
        )}
        {busy && <VoiceMeter level={state.step === 'listening' ? state.level : 0} />}
        {problem && (
          <p role='alert' className='text-[15px] text-warning'>
            {problem}
          </p>
        )}
        <p className='mt-2 text-[13px] text-muted'>Se analiza en tu celular. Tu voz no se guarda ni se envía.</p>
      </div>
    </Sheet>
  );
}
