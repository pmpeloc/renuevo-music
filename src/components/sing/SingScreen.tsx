'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import RouteBar from '@/components/play/RouteBar';
import Sheet from '@/components/ui/Sheet';
import { useWakeLock } from '@/hooks/useWakeLock';
import type { Chart } from '@/lib/chart';
import { renderChord, shiftKey } from '@/lib/chords';
import { keyName } from '@/lib/playView';
import { resolveRoute } from '@/lib/route';
import { arrange, chordRows, entryChord, firstSung, signatureOf, type Timing } from '@/lib/sing/arrange';
import { createBand, type Band, type BandState, type Count, type Mix } from '@/lib/sing/band';
import { BPM_STEP, USUAL_BPM, nextBpm, tempoText } from '@/lib/sing/choose';
import { loadMix, saveMix } from '@/lib/sing/mix';
import { loadTempo, saveReady } from '@/lib/tempoStore';
import { loadPrefs, savePrefs, type ViewPrefs } from '@/lib/viewPrefs';
import type { MusicalKey, SongTempo } from '@/types';
import FixTiming from './FixTiming';
import LyricLines from './LyricLines';
import SingDock from './SingDock';
import SingFrame from './SingFrame';
import SoundPanel from './SoundPanel';

/** Lo guardado para todos: `null` si nadie guardó nada; `failed` si no se pudo leer. */
export type SavedTempo = (Pick<SongTempo, 'bpm' | 'timing'> & Partial<Pick<SongTempo, 'ready_at'>>) | null | 'failed';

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
  const [{ notation, singChords }, setPrefs] = useState(() => loadPrefs());

  const [phase, setPhase] = useState<'stopped' | 'loading' | 'playing'>('stopped');
  const [started, setStarted] = useState(false);
  const [line, setLine] = useState<number | null>(null);
  const [count, setCount] = useState<Count>(null);
  // Los compases de música que faltan para volver a cantar.
  const [rest, setRest] = useState<number | null>(null);
  const [problem, setProblem] = useState<keyof typeof PROBLEMS | null>(null);
  const [panel, setPanel] = useState<'sound' | 'fix' | null>(null);
  const bandRef = useRef<Band | null>(null);
  const entryLine = useRef(0);

  const known = saved === 'failed' ? null : saved;
  const route = useMemo(() => resolveRoute(chart, null), [chart]);
  const signature = useMemo(() => signatureOf(chart), [chart]);
  const arrangement = useMemo(() => arrange(chart, original, route, known?.timing ?? null)!, [chart, original, route, known]);

  const [ready, setReady] = useState({ on: tempo !== 'failed' && Boolean(tempo?.ready_at), saving: false, failed: false });
  // Suena la entrada: dos compases con el acorde del verso, y no la introducción.
  const [entering, setEntering] = useState(false);
  const entry = useMemo(() => entryChord(chart, route), [chart, route]);
  const rows = useMemo(() => chordRows(chart, route), [chart, route]);

  const songBpm = known?.bpm ?? USUAL_BPM;
  const bpm = chosenBpm ?? songBpm;
  const sounding = phase !== 'stopped';
  useWakeLock(sounding);

  useEffect(() => {
    const band = createBand({
      onStart() {
        setPhase('playing');
      },
      onLine(next) {
        setLine(next);
        setRest(null);
        // La banda avisa una vez al empezar y otra cuando entra la voz.
        setEntering((now) => now && next === entryLine.current);
      },
      onCount: setCount,
      onRest: setRest,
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
    setRest(null);
    entryLine.current = Math.max(0, firstSung(what.lines) - 1);
    setEntering(from === null);
    setLine(from ?? entryLine.current);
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

  function changePrefs(change: Partial<ViewPrefs>) {
    setPrefs((prefs) => ({ ...prefs, ...change }));
    savePrefs({ ...loadPrefs(), ...change });
  }

  async function changeReady(on: boolean) {
    setReady({ on: !on, saving: true, failed: false });
    const done = await saveReady(song.id, on, profileId).catch(() => false);
    setReady({ on: done ? on : !on, saving: false, failed: !done });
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
  const { lines } = arrangement;
  // El recorrido, con las repeticiones y las partes sin letra: cada una empieza en su primera línea.
  const parts = useMemo(() => lines.flatMap(({ part }, i) => (part ? [{ id: String(i), title: part, line: i, lines: [] }] : [])), [lines]);
  const active = line === null ? -1 : parts.findLastIndex((part) => part.line <= line);

  if (panel === 'fix') {
    return (
      <SingFrame title={song.title}>
        <Problem problem={problem} />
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
      </SingFrame>
    );
  }

  return (
    <SingFrame
      title={song.title}
      onSound={() => setPanel('sound')}
      strip={
        // La cuenta va en el lugar del recorrido, del mismo alto: la letra no se mueve.
        <>
          <div aria-live='polite' className={phase === 'loading' || count !== null ? 'min-w-0 flex-1' : 'sr-only'}>
            {(phase === 'loading' || count !== null) && (
              <p className='flex h-11 items-center gap-2.5 px-1 text-lg font-semibold text-text'>
                {phase === 'loading' ? (
                  'Preparando…'
                ) : count === 'listen' ? (
                  'Escuchá el tono…'
                ) : (
                  <>
                    Entrás en{' '}
                    <b className='inline-grid size-9 place-items-center rounded-full bg-button text-[22px] text-white tabular-nums'>{count}</b>
                  </>
                )}
              </p>
            )}
          </div>
          {phase !== 'loading' && count === null && (
            <RouteBar sections={parts} route={parts.map(({ id }) => id)} names='full' active={active} onGo={(i) => play(parts[i].line)} />
          )}
        </>
      }
      dock={
        <SingDock
          started={started}
          sounding={sounding}
          locked={phase === 'loading'}
          onToggle={() => (sounding ? stop() : play(null))}
          keyStep={{
            name: 'Tono',
            value: keyName(key, notation),
            less: { label: 'Me queda alto: bajar el tono', onClick: () => move(-1) },
            more: { label: 'Me queda bajo: subir el tono', onClick: () => move(1) },
          }}
          tempoStep={{
            name: 'BPM',
            value: String(bpm).replace('.', ','),
            less: { label: 'Más lento', disabled: nextBpm(bpm, songBpm, -BPM_STEP) === bpm, onClick: () => speed(-BPM_STEP) },
            more: { label: 'Más rápido', disabled: nextBpm(bpm, songBpm, BPM_STEP) === bpm, onClick: () => speed(BPM_STEP) },
          }}
        />
      }>
      <p role='status' className='sr-only'>
        {status}
      </p>
      <Problem problem={problem} />
      {!started && (
        <div className='shrink-0 px-1 text-[15px] leading-normal'>
          <p className='text-muted'>Escuchá el tono, esperá la cuenta y cantá. Para ir a una parte, tocala arriba o en la letra.</p>
          {keyFailed && <p className='mt-1 text-warning'>No pudimos ver en qué tono la cantás. Fijate que sea el tuyo.</p>}
        </div>
      )}
      <LyricLines
        // Con acordes cambia de alto: vuelve a acomodarse en la línea que toca.
        key={String(singChords)}
        chords={singChords ? { rows, view: { original, sounding: key, capo: 0, notation } } : null}
        lines={lines} current={line} rest={sounding ? rest : null}
        entry={sounding && entering && entry ? renderChord(entry, { original, sounding: key, capo: 0, notation }) : null} onSing={(from) => play(from)} />
      <Sheet open={panel === 'sound'} onClose={() => setPanel(null)} title='Acordes y sonido'>
        <p className='mb-1 text-[15px] text-muted'>{status}</p>
        <SoundPanel chords={{ notation, singChords }} onChords={changePrefs} mix={mix} onMix={changeMix} onFix={openFix} ready={ready} onReady={changeReady} />
      </Sheet>
    </SingFrame>
  );
}

function Problem({ problem }: { problem: keyof typeof PROBLEMS | null }) {
  if (!problem) return null;
  return (
    <p role='alert' className='shrink-0 px-1 text-[15px] text-danger'>
      {PROBLEMS[problem]}
    </p>
  );
}
