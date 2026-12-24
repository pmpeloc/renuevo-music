'use client';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Play, Square } from 'lucide-react';
import Button from '@/components/ui/Button';
import { useWakeLock } from '@/hooks/useWakeLock';
import type { Chart } from '@/lib/chart';
import { shiftKey } from '@/lib/chords';
import { keyName } from '@/lib/playView';
import { resolveRoute } from '@/lib/route';
import { arrange, firstSung, signatureOf, type Timing } from '@/lib/sing/arrange';
import { createBand, type Band, type BandState, type Count, type Mix } from '@/lib/sing/band';
import { BPM_STEP, USUAL_BPM, nextBpm, tempoText } from '@/lib/sing/choose';
import { loadMix, saveMix } from '@/lib/sing/mix';
import { loadTempo } from '@/lib/tempoStore';
import { loadPrefs } from '@/lib/viewPrefs';
import type { MusicalKey, SongTempo } from '@/types';
import FixTiming from './FixTiming';
import LyricLines from './LyricLines';
import SingFrame from './SingFrame';
import SoundPanel from './SoundPanel';

/** Lo guardado para todos: `null` si nadie guardó nada; `failed` si no se pudo leer. */
export type SavedTempo = Pick<SongTempo, 'bpm' | 'timing'> | null | 'failed';

type SingScreenProps = {
  song: { id: string; title: string };
  chart: Chart;
  original: MusicalKey;
  /** El tono en que abre. */
  opening: MusicalKey;
  /** No se pudo ver en qué tono la canta esta persona. */
  keyFailed: boolean;
  tempo: SavedTempo;
  profileId: string;
};

const PROBLEMS = {
  load: 'No se pudo cargar el piano. Revisá la conexión y empezá de nuevo.',
  blocked: 'El navegador no dejó sonar el piano. Empezá de nuevo.',
};

export default function SingScreen({ song, chart, original, opening, keyFailed, tempo, profileId }: SingScreenProps) {
  const [saved, setSaved] = useState(tempo);
  const [key, setKey] = useState(opening);
  // `null`: el de la canción.
  const [chosenBpm, setChosenBpm] = useState<number | null>(null);
  const [mix, setMix] = useState(() => loadMix());
  const [notation] = useState(() => loadPrefs().notation);

  const [phase, setPhase] = useState<'stopped' | 'loading' | 'playing'>('stopped');
  const [started, setStarted] = useState(false);
  const [line, setLine] = useState<number | null>(null);
  const [count, setCount] = useState<Count>(null);
  const [problem, setProblem] = useState<keyof typeof PROBLEMS | null>(null);
  const [panel, setPanel] = useState<'sound' | 'fix' | null>(null);
  const soundId = useId();
  const bandRef = useRef<Band | null>(null);

  const known = saved === 'failed' ? null : saved;
  const route = useMemo(() => resolveRoute(chart, null), [chart]);
  const signature = useMemo(() => signatureOf(chart), [chart]);
  const arrangement = useMemo(() => arrange(chart, original, route, known?.timing ?? null)!, [chart, original, route, known]);

  const songBpm = known?.bpm ?? USUAL_BPM;
  const bpm = chosenBpm ?? songBpm;
  const sounding = phase !== 'stopped';
  useWakeLock(sounding);

  useEffect(() => {
    const band = createBand({
      onLine(next) {
        setPhase('playing');
        setLine(next);
      },
      onCount: setCount,
      onEnd() {
        setPhase('stopped');
        setCount(null);
      },
      onProblem(what) {
        setPhase('stopped');
        setCount(null);
        setProblem(what);
      },
    });
    bandRef.current = band;
    return () => band.close();
  }, []);

  function play(from: number | null, what = arrangement, tempo = bpm) {
    setPhase('loading');
    setStarted(true);
    setCount(null);
    setProblem(null);
    setLine(from ?? firstSung(what.lines));
    void bandRef.current?.play(what, from, { key, bpm: tempo, mix });
  }

  function stop() {
    bandRef.current?.stop();
    setPhase('stopped');
    setCount(null);
  }

  /** Con la banda parada no hace falta avisarle: lo recibe todo al empezar. */
  function tell(change: Partial<BandState>) {
    if (sounding) bandRef.current?.update(change);
  }

  function move(semitones: number) {
    const next = shiftKey(key, semitones);
    setKey(next);
    tell({ key: next });
  }

  function speed(by: number) {
    const next = nextBpm(bpm, songBpm, by);
    setChosenBpm(next === songBpm ? null : next);
    tell({ bpm: next });
  }

  function changeMix(next: Mix) {
    setMix(next);
    saveMix(next);
    tell({ mix: next });
  }

  function openFix() {
    stop();
    setProblem(null);
    setLine(null);
    setPanel('fix');
  }

  function closeFix() {
    stop();
    setLine(null);
    setPanel('sound');
  }

  /** Para escuchar lo que se está corrigiendo, todavía sin guardar. */
  function listen(from: number, timing: Timing, tempo: number) {
    const draft = arrange(chart, original, route, timing);
    if (draft) play(from, draft, tempo);
  }

  const status = `Tono: ${keyName(key, notation)} · Tempo: ${tempoText(bpm, songBpm, known?.bpm != null)}`;

  return (
    <SingFrame>
      <div className='shrink-0'>
        <h1 className='font-display text-2xl leading-tight font-bold text-text'>{song.title}</h1>
        {panel !== 'fix' && (
          <p role='status' className='mt-1 text-[15px] text-muted'>
            {status}
          </p>
        )}
        {!started && panel !== 'fix' && (
          <p className='mt-2 text-base leading-normal text-muted'>
            Escuchá el tono, esperá la cuenta 3, 2, 1 y cantá con el piano. Para repetir una parte, tocá esa línea.
          </p>
        )}
        {keyFailed && !started && (
          <p className='mt-2 text-[15px] text-warning'>No pudimos ver en qué tono la cantás. Fijate que sea el tuyo.</p>
        )}
        {problem && (
          <p role='alert' className='mt-2 text-[15px] text-danger'>
            {PROBLEMS[problem]}
          </p>
        )}
        <div aria-live='polite'>
          {(phase === 'loading' || count !== null) && (
            <p className='mt-2 flex min-h-11 items-center gap-3 text-[22px] font-semibold text-text'>
              {phase === 'loading' ? (
                'Cargando el piano…'
              ) : count === 'listen' ? (
                'Escuchá el tono…'
              ) : (
                <>
                  Entrás en{' '}
                  <b className='inline-grid size-11 place-items-center rounded-full bg-button text-[26px] text-white'>{count}</b>
                </>
              )}
            </p>
          )}
        </div>
      </div>

      {panel === 'fix' ? (
        <FixTiming
          songId={song.id}
          profileId={profileId}
          chart={chart}
          route={route}
          signature={signature}
          saved={saved}
          chordView={{ original, sounding: key, capo: 0, notation }}
          current={sounding ? line : null}
          onListen={listen}
          onStop={stop}
          onRetry={async () => setSaved(await loadTempo(song.id).catch((): SavedTempo => 'failed'))}
          onSaved={(next) => {
            setSaved(next);
            setChosenBpm(null);
          }}
          onClose={closeFix}
        />
      ) : (
        <>
          <LyricLines lines={arrangement.lines} current={line} onSing={(from) => play(from)} />
          <div className='flex shrink-0 flex-col gap-2.5'>
            <Button variant='primary' size='lg' icon={sounding ? Square : Play} onClick={() => (sounding ? stop() : play(null))}>
              {sounding ? 'Parar' : started ? 'Empezar de nuevo' : 'Empezar'}
            </Button>
            {started && (
              <>
                <div className='grid grid-cols-2 gap-2.5'>
                  <Button variant='secondary' className='h-12' onClick={() => move(-1)}>
                    Me queda alto
                  </Button>
                  <Button variant='secondary' className='h-12' onClick={() => move(1)}>
                    Me queda bajo
                  </Button>
                  <Button
                    variant='secondary'
                    className='h-12'
                    disabled={nextBpm(bpm, songBpm, -BPM_STEP) === bpm}
                    onClick={() => speed(-BPM_STEP)}>
                    Más lento
                  </Button>
                  <Button
                    variant='secondary'
                    className='h-12'
                    disabled={nextBpm(bpm, songBpm, BPM_STEP) === bpm}
                    onClick={() => speed(BPM_STEP)}>
                    Más rápido
                  </Button>
                </div>
                <Button
                  variant='secondary'
                  aria-expanded={panel === 'sound'}
                  aria-controls={soundId}
                  onClick={() => setPanel(panel === 'sound' ? null : 'sound')}>
                  {panel === 'sound' ? 'Cerrar sonido' : 'Sonido'}
                </Button>
                {panel === 'sound' && <SoundPanel id={soundId} mix={mix} onMix={changeMix} onFix={openFix} />}
              </>
            )}
          </div>
        </>
      )}
    </SingFrame>
  );
}
