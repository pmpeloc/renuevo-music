'use client';
import { useId, useMemo, useState } from 'react';
import { Minus, Play, Plus, RotateCw, Square } from 'lucide-react';
import ConfirmDialog from '@/components/ConfirmDialog';
import Button from '@/components/ui/Button';
import IconButton from '@/components/ui/IconButton';
import { useLeaveGuard } from '@/hooks/useLeaveGuard';
import type { Chart } from '@/lib/chart';
import { renderChord } from '@/lib/chords';
import { barOf, BEATS_RANGE, type Timing } from '@/lib/sing/arrange';
import { USUAL_BPM } from '@/lib/sing/choose';
import { BPM_RANGE, fixRows, readBpm, savedBeats, tempoChange } from '@/lib/sing/fix';
import { saveTempo } from '@/lib/tempoStore';
import type { SavedTempo } from './SingScreen';

type FixTimingProps = {
  songId: string;
  profileId: string;
  chart: Chart;
  route: string[];
  signature: string;
  saved: SavedTempo;
  chordView: Parameters<typeof renderChord>[1];
  /** La línea que está sonando. */
  current: number | null;
  onListen: (line: number, timing: Timing, bpm: number) => void;
  onStop: () => void;
  onRetry: () => Promise<void>;
  onSaved: (saved: Exclude<SavedTempo, 'failed'>) => void;
  onClose: () => void;
};

const bpmText = (bpm: number | null) => (bpm === null ? '' : String(Math.round(bpm * 10) / 10).replace('.', ','));

export default function FixTiming(props: FixTimingProps) {
  const [retrying, setRetrying] = useState(false);
  if (props.saved !== 'failed') return <Editor {...props} saved={props.saved} />;
  // Guardar sin saber lo que ya había podría borrar lo que corrigió otra persona.
  return (
    <div role='alert' className='flex flex-col items-start gap-3 rounded-[18px] border border-border bg-surface p-4'>
      <p className='text-[15px] text-muted'>No pudimos leer los tiempos guardados, así que por ahora no se pueden corregir.</p>
      <div className='flex flex-wrap gap-3'>
        <Button
          variant='primary'
          icon={RotateCw}
          loading={retrying}
          onClick={async () => {
            setRetrying(true);
            await props.onRetry();
            setRetrying(false);
          }}>
          Reintentar
        </Button>
        <Button variant='secondary' onClick={props.onClose}>
          Volver a cantar
        </Button>
      </div>
    </div>
  );
}

type EditorProps = Omit<FixTimingProps, 'saved' | 'onRetry'> & { saved: Exclude<SavedTempo, 'failed'> };

function Editor({ songId, profileId, chart, route, signature, saved, chordView, current, onListen, onStop, onSaved, onClose }: EditorProps) {
  const rows = useMemo(() => fixRows(chart, route), [chart, route]);
  const [beats, setBeats] = useState(() => savedBeats(saved?.timing ?? null, signature));
  // Se guarda lo tecleado: a medio escribir puede no ser un número.
  const [typed, setTyped] = useState(() => bpmText(saved?.bpm ?? null));
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<'saved' | 'error' | null>(null);
  const bpmId = useId();
  const usual = barOf(saved?.timing);
  const hintId = useId();

  // Vacío vale mientras nadie haya cargado el tempo.
  const unknown = typed.trim() === '' && (saved?.bpm ?? null) === null;
  const bpm = readBpm(typed);
  const badBpm = !unknown && bpm === null;
  const change = badBpm ? null : tempoChange(saved, signature, { bpm, beats });
  const dirty = badBpm || change !== null;
  const guard = useLeaveGuard(dirty);
  const outdated = saved?.timing != null && saved.timing.signature !== signature;

  function edit() {
    onStop();
    setMessage(null);
  }

  function changeBeats(index: number, next: number) {
    edit();
    setBeats({ ...beats, [index]: next });
  }

  function type(text: string) {
    edit();
    setTyped(text);
  }

  function discard() {
    edit();
    setBeats(savedBeats(saved?.timing ?? null, signature));
    setTyped(bpmText(saved?.bpm ?? null));
  }

  async function save() {
    if (!change) return;
    setSaving(true);
    setMessage(null);
    let done = false;
    try {
      done = await saveTempo(songId, change, profileId);
    } catch {
      // Sin red: es lo mismo que si la base dijera que no.
    }
    setSaving(false);
    setMessage(done ? 'saved' : 'error');
    if (done) onSaved({ bpm: null, timing: null, ...saved, ...change });
  }

  const step = (by: number) =>
    type(bpmText(Math.max(BPM_RANGE.min, Math.min(BPM_RANGE.max, (bpm ?? saved?.bpm ?? USUAL_BPM) + by))));

  return (
    <>
      <div role='group' aria-label='Tiempos de cada línea' className='relative flex min-h-[200px] flex-1 flex-col gap-3 overflow-y-auto'>
        <p className='text-[15px] text-muted'>
          Cada acorde dura {usual === 6 ? 'seis' : 'cuatro'} pulsos si nadie dijo otra cosa. Lo que guardes acá les queda a todos.
        </p>
        {outdated && (
          <p className='text-[15px] text-warning'>
            Cambiaron los acordes desde que se corrigieron estos tiempos: hay que corregirlos de nuevo.
          </p>
        )}

        <div className='rounded-[18px] border border-border bg-surface p-3'>
          <label htmlFor={bpmId} className='text-[15px] font-semibold text-text'>
            Tempo original
          </label>
          <div className='mt-1 flex items-center gap-1'>
            <IconButton label='Tempo más lento' icon={Minus} disabled={saving} onClick={() => step(-1)} />
            <input
              id={bpmId}
              inputMode='decimal'
              autoComplete='off'
              value={typed}
              placeholder={String(USUAL_BPM)}
              disabled={saving}
              aria-invalid={badBpm || undefined}
              aria-describedby={hintId}
              onChange={(event) => type(event.target.value)}
              className='input-ring h-11 w-20 rounded-xl border border-field-border bg-bg px-2 text-center text-base text-text tabular-nums placeholder:text-muted'
            />
            <IconButton label='Tempo más rápido' icon={Plus} disabled={saving} onClick={() => step(1)} />
            <span className='text-[15px] text-muted'>BPM</span>
          </div>
          <p id={hintId} className={`mt-1 text-[13px] ${badBpm ? 'text-danger' : 'text-muted'}`}>
            {badBpm
              ? `Tiene que ser un número de ${BPM_RANGE.min} a ${BPM_RANGE.max}.`
              : unknown
                ? `Nadie lo cargó: por ahora va a ${USUAL_BPM}, estimado.`
                : 'Pulsos por minuto de la grabación.'}
          </p>
        </div>

        {rows.map(({ part, text, line, chords }, i) => (
          <section
            key={i}
            aria-label={text || 'Sin letra'}
            className={`rounded-[18px] border bg-surface p-3 ${line !== null && line === current ? 'border-brand' : 'border-border'}`}>
            {part && <p className='text-sm font-semibold text-accent-text'>{part}</p>}
            <p className={text ? 'text-base text-text' : 'text-[15px] text-muted'}>{text || 'Sin letra'}</p>
            {chords.length > 0 && (
              <div className='mt-2 flex flex-wrap gap-2'>
                {chords.map(({ chord, index }) => {
                  const name = renderChord(chord, chordView);
                  const value = beats[index] ?? usual;
                  return (
                    <div
                      key={index}
                      role='group'
                      aria-label={`${name}, en pulsos`}
                      className={`flex flex-col items-center rounded-xl border ${value === usual ? 'border-border' : 'border-tint-border bg-tint'}`}>
                      <span className='max-w-32 truncate px-2 pt-1 text-[15px] font-semibold text-accent-soft'>{name}</span>
                      <div className='flex items-center'>
                        <IconButton
                          label={`${name}: un pulso menos`}
                          icon={Minus}
                          disabled={saving || value <= BEATS_RANGE.min}
                          onClick={() => changeBeats(index, value - 1)}
                        />
                        <span aria-live='polite' className='min-w-6 text-center text-base font-semibold text-text tabular-nums'>
                          {value}
                        </span>
                        <IconButton
                          label={`${name}: un pulso más`}
                          icon={Plus}
                          disabled={saving || value >= BEATS_RANGE.max}
                          onClick={() => changeBeats(index, value + 1)}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
            {line !== null && (
              <Button
                variant='ghost'
                icon={Play}
                disabled={badBpm}
                className='mt-1 -ml-2 px-2'
                onClick={() => onListen(line, { ...saved?.timing, signature, beats }, bpm ?? USUAL_BPM)}>
                Escuchar desde acá
              </Button>
            )}
          </section>
        ))}
      </div>

      <div className='flex shrink-0 flex-col gap-2.5'>
        <p role='status' className='text-[15px] text-accent-soft empty:hidden'>
          {message === 'saved' && 'Listo: quedó guardado para todos.'}
        </p>
        {message === 'error' && (
          <p role='alert' className='text-[15px] text-danger'>
            No se pudo guardar. Lo que cambiaste sigue acá: revisá la conexión e intentá de nuevo.
          </p>
        )}
        {current !== null && (
          <Button variant='secondary' icon={Square} onClick={onStop}>
            Parar
          </Button>
        )}
        <div className='grid grid-cols-2 gap-2.5'>
          {dirty ? (
            <Button variant='secondary' className='h-12 px-2' disabled={saving} onClick={discard}>
              Descartar cambios
            </Button>
          ) : (
            <Button variant='secondary' className='h-12 px-2' onClick={onClose}>
              Volver a cantar
            </Button>
          )}
          <Button variant='primary' className='h-12 px-2' disabled={!change} loading={saving} onClick={save}>
            Guardar para todos
          </Button>
        </div>
      </div>

      {guard.leaving && (
        <ConfirmDialog
          title='¿Salir sin guardar?'
          description='Los tiempos que cambiaste se van a perder.'
          cancelLabel='Seguir corrigiendo'
          confirmLabel='Salir'
          pendingLabel='Saliendo…'
          pending={false}
          onCancel={guard.stay}
          onConfirm={guard.leave}
        />
      )}
    </>
  );
}
