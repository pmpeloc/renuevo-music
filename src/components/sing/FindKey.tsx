'use client';
import { useEffect, useRef, useState } from 'react';
import { Mic, Square } from 'lucide-react';
import Button from '@/components/ui/Button';
import { useListener } from '@/hooks/useListener';
import { hasWords, type Chart } from '@/lib/chart';
import { loadLine } from '@/lib/lineStore';
import { lineText } from '@/lib/sing/arrange';
import { FIND, TROUBLE, hearKey, type Found } from '@/lib/sing/find';
import type { Hints } from '@/lib/voice/key';
import type { Line } from '@/lib/voice/line';
import { keepAttempt } from '@/lib/voiceStore';
import SingFrame from './SingFrame';
import VoiceMeter from './VoiceMeter';

type FindKeyProps = {
  songId: string;
  title: string;
  profileId: string;
  /** Los acordes cargados, para decidir mejor. */
  hints: Hints;
  /** La letra, para tenerla a la vista. Puede estar vacía. */
  chart: Chart;
  /** A dónde vuelve la flecha. */
  backHref: string;
  onFound: (found: Found) => void;
  /** Elegir el tono a mano. Sin acordes cargados no está. */
  onSkip?: () => void;
};

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds) % 60).padStart(2, '0')}`;

/** Canta una parte sin música y sale el tono. Lo grabado no sale de acá: ver `useListener`. */
export default function FindKey({ songId, title, profileId, hints, chart, backHref, onFound, onSkip }: FindKeyProps) {
  const [trouble, setTrouble] = useState<keyof typeof TROUBLE | null>(null);

  // Se pide al entrar: mientras canta, llega.
  const line = useRef<Promise<Line | null>>(Promise.resolve(null));
  useEffect(() => {
    line.current = loadLine(songId);
  }, [songId]);

  const { state, begin, finish } = useListener({
    maxSeconds: FIND.longest,
    analyze: (samples, sampleRate) => hearKey(samples, sampleRate, hints, line.current),
    onResult({ take, reading }) {
      // No se espera: si no se puede guardar, la prueba sigue igual.
      const attempt = keepAttempt({
        profile_id: profileId,
        song_id: songId,
        status: reading.ok ? 'listened' : reading.reason,
        take,
        hints,
        options: reading.ok ? reading.options : null,
        clear: reading.ok ? reading.clear : null,
      });
      if (reading.ok) onFound({ ...reading, take, attempt });
      else setTrouble(reading.reason);
    },
    onProblem: setTrouble,
  });

  const listening = state.step === 'listening';
  const enough = listening && state.voiced >= FIND.enough;

  return (
    <SingFrame
      title={title}
      backHref={backHref}
      dock={
        <div className='shrink-0 border-t border-border bg-surface px-3 pt-3 pb-[max(12px,env(safe-area-inset-bottom))]'>
          <div className='mx-auto flex max-w-[640px] flex-col gap-2'>
            {listening && (
              <div className='flex items-center justify-center gap-4'>
                <VoiceMeter level={state.level} />
                <span className='font-display text-2xl font-bold text-text tabular-nums'>{clock(state.elapsed)}</span>
              </div>
            )}
            {/* Siempre está: un aviso que aparece junto con su texto no siempre se lee. */}
            <p role='status' className='text-center text-[15px] text-muted'>
              {state.step === 'asking' && 'Tu celular te va a pedir permiso para usar el micrófono.'}
              {state.step === 'thinking' && 'Buscando tu tono…'}
              {listening && (enough ? 'Ya alcanza. Podés seguir o tocar «Listo».' : 'Te estamos escuchando. Seguí cantando un poco más.')}
            </p>
            {listening ? (
              <Button variant='primary' size='lg' icon={Square} disabled={!enough} onClick={finish} className='w-full'>
                Listo
              </Button>
            ) : (
              <Button
                variant='primary'
                size='lg'
                icon={Mic}
                loading={state.step !== 'idle'}
                onClick={() => {
                  setTrouble(null);
                  begin();
                }}
                className='w-full'>
                {trouble ? 'Cantar de nuevo' : 'Empezar a cantar'}
              </Button>
            )}
            {onSkip && state.step === 'idle' && (
              <Button variant='ghost' onClick={onSkip} className='w-full'>
                Elegir el tono a mano
              </Button>
            )}
          </div>
        </div>
      }>
      {trouble && (
        <p role='alert' className='shrink-0 rounded-[14px] border border-border bg-surface px-4 py-3 text-[15px] text-warning'>
          {TROUBLE[trouble]}
        </p>
      )}
      {state.step === 'idle' && (
        <div className='flex shrink-0 flex-col gap-3 px-1 pt-1'>
          <h2 className='font-display text-xl font-bold text-text'>Cantá una estrofa y el coro, sin música</h2>
          <ol className='list-decimal pl-5 text-[15px] leading-relaxed text-muted'>
            <li>Buscá un lugar tranquilo.</li>
            <li>Cantá como te salga cómodo.</li>
            <li>Con 30 segundos suele alcanzar.</li>
          </ol>
          <p className='text-[15px] text-text'>Se analiza en tu celular. Tu voz no se guarda ni se envía.</p>
          <p className='text-[13px] text-muted'>
            Guardamos las notas que cantaste para mejorar la prueba, no tu voz. Está en prueba: confirmalo antes del ensayo.
          </p>
        </div>
      )}
      <div className='shrink-0 px-1 pb-6 text-lg leading-[1.5] text-text'>
        {chart.sections.filter(({ lines }) => lines.some(hasWords)).map(({ id, title, lines }) => (
          <section key={id} className='mt-4'>
            <h3 className='text-sm font-semibold text-accent-text'>{title}</h3>
            {lines.filter(hasWords).map((line, i) => (
              <p key={i}>{lineText(line)}</p>
            ))}
          </section>
        ))}
      </div>
    </SingFrame>
  );
}
