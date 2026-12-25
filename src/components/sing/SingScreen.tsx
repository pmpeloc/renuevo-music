'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { DetailChip } from '@/components/play/PlayHeader';
import RouteBar from '@/components/play/RouteBar';
import ReadingOptions from '@/components/settings/ReadingOptions';
import SettingsSheet from '@/components/settings/SettingsSheet';
import { useCapos } from '@/hooks/useCapos';
import { useWakeLock } from '@/hooks/useWakeLock';
import type { Chart } from '@/lib/chart';
import { editHref } from '@/lib/chartLinks';
import { shiftKey } from '@/lib/chords';
import { keyName } from '@/lib/playView';
import { resolveRoute } from '@/lib/route';
import { arrange, chordRows, signatureOf, type Timing } from '@/lib/sing/arrange';
import { createBand, type Band, type BandState, type Count, type Mix } from '@/lib/sing/band';
import { BPM_STEP, USUAL_BPM, nextBpm, tempoText } from '@/lib/sing/choose';
import { changeServiceKey, createKeySender } from '@/lib/serviceKey';
import { loadMix, saveMix } from '@/lib/sing/mix';
import { rememberKey, rememberedKey } from '@/lib/sing/myKey';
import type { NextTime } from '@/lib/singStore';
import { loadTempo, saveReady } from '@/lib/tempoStore';
import { formatDate } from '@/lib/utils';
import { SIZE_RANGE, loadPrefs, savePrefs, type ViewPrefs } from '@/lib/viewPrefs';
import type { MusicalKey, SongTempo } from '@/types';
import FixTiming from './FixTiming';
import LyricLines from './LyricLines';
import SingDock from './SingDock';
import SingFrame from './SingFrame';
import SongSource, { type SongInfo } from './SongSource';
import SoundPanel from './SoundPanel';

/** Lo guardado para todos: `null` si nadie guardó nada; `failed` si no se pudo leer. */
export type SavedTempo = (Pick<SongTempo, 'bpm' | 'timing'> & Partial<Pick<SongTempo, 'ready_at'>>) | null | 'failed';

type SingScreenProps = {
  song: SongInfo;
  chart: Chart;
  original: MusicalKey;
  /** El tono en que abre. */
  opening: MusicalKey;
  /** No se pudo ver en qué tono la canta esta persona. */
  keyFailed: boolean;
  /** El próximo servicio en que está. */
  next: NextTime | null;
  tempo: SavedTempo;
  profileId: string;
};

const CONTENT = [
  ['both', 'Letra y acordes'],
  ['lyrics', 'Solo letra'],
] as const;

const dayOf = (date: string) => formatDate(new Date(`${date}T12:00:00`)).toLowerCase();

const PROBLEMS = {
  load: 'No se pudo cargar el piano. Revisá la conexión y empezá de nuevo.',
  blocked: 'El navegador no dejó sonar el piano. Empezá de nuevo.',
};

export default function SingScreen({ song, chart, original, opening, keyFailed, next, tempo, profileId }: SingScreenProps) {
  // La dirige esta persona: su tono y su capo son los mismos acá y en el servicio.
  const mine = next?.mine ? next : null;
  const guestItem = next && !next.mine ? next.id : null;

  const [saved, setSaved] = useState(tempo);
  const [key, setKey] = useState(() => (mine ? opening : rememberedKey(profileId, song.id, opening)));
  // Lo que no llegó al servicio.
  const [unsent, setUnsent] = useState<'gone' | 'failed' | null>(null);
  const senderRef = useRef<ReturnType<typeof createKeySender> | null>(null);
  // `null`: el de la canción.
  const [chosenBpm, setChosenBpm] = useState<number | null>(null);
  const [mix, setMix] = useState(() => loadMix());
  const [prefs, setPrefs] = useState(() => loadPrefs());
  const { notation, singChords, singSize } = prefs;

  // El mismo de la vista para tocar: se elige una sola vez. Si la dirige otra persona, vale solo en ese servicio.
  const { capoFor, changeCapo } = useCapos(profileId);
  const capo = capoFor(song.id, guestItem);

  const [phase, setPhase] = useState<'stopped' | 'loading' | 'playing'>('stopped');
  const [started, setStarted] = useState(false);
  const [line, setLine] = useState<number | null>(null);
  const [count, setCount] = useState<Count>(null);
  // Los compases de música que faltan para volver a cantar.
  const [rest, setRest] = useState<number | null>(null);
  const [problem, setProblem] = useState<keyof typeof PROBLEMS | null>(null);
  const [panel, setPanel] = useState<'settings' | 'fix' | null>(null);
  const bandRef = useRef<Band | null>(null);

  const known = saved === 'failed' ? null : saved;
  const route = useMemo(() => resolveRoute(chart, null), [chart]);
  const signature = useMemo(() => signatureOf(chart), [chart]);
  const arrangement = useMemo(() => arrange(chart, original, route, known?.timing ?? null)!, [chart, original, route, known]);

  const [ready, setReady] = useState({ on: tempo !== 'failed' && Boolean(tempo?.ready_at), saving: false, failed: false });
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

  const itemId = mine?.id;
  useEffect(() => {
    if (!itemId) return;
    const sender = createKeySender({ send: (key) => changeServiceKey(itemId, key, profileId), onResult: setUnsent });
    senderRef.current = sender;
    const onHide = () => document.visibilityState === 'hidden' && void sender.flush();
    document.addEventListener('visibilitychange', onHide);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      void sender.flush();
    };
  }, [itemId, profileId]);

  function play(from: number, what = arrangement, tempo = bpm) {
    setPhase('loading');
    setStarted(true);
    setCount(null);
    setProblem(null);
    setRest(null);
    setLine(from);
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
    if (mine) senderRef.current?.change(next);
    else rememberKey(profileId, song.id, { key: next, from: opening });
    tell({ key: next });
  }

  function speed(by: number) {
    const next = nextBpm(bpm, songBpm, by);
    setChosenBpm(next === songBpm ? null : next);
    tell({ bpm: next });
  }

  function originalSpeed() {
    setChosenBpm(null);
    tell({ bpm: songBpm });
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
    setPanel('settings');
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
      onSettings={() => setPanel('settings')}
      details={
        <>
          <DetailChip>Suena en {keyName(key, notation)}</DetailChip>
          {capo > 0 && <DetailChip>Capo {capo}</DetailChip>}
        </>
      }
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
                    {/* Antes de una introducción todavía no hay que cantar. */}
                    {arrangement?.lines[line ?? 0]?.music && rest === null ? 'Arranca en' : 'Entrás en'}{' '}
                    <b className='inline-grid size-9 place-items-center rounded-full bg-button text-[22px] text-white tabular-nums'>{count}</b>
                  </>
                )}
              </p>
            )}
          </div>
          {phase !== 'loading' && count === null && (
            <RouteBar sections={parts} route={parts.map(({ id }) => id)} names={prefs.sections} active={active} onGo={(i) => play(parts[i].line)} />
          )}
        </>
      }
      dock={
        <SingDock
          started={started}
          sounding={sounding}
          locked={phase === 'loading'}
          onToggle={() => (sounding ? stop() : play(0))}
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
            ...(bpm !== songBpm && {
              reset: { label: `Volver a la velocidad original: ${String(songBpm).replace('.', ',')}`, text: String(songBpm).replace('.', ','), onClick: originalSpeed },
            }),
          }}
        />
      }>
      <p role='status' className='sr-only'>
        {status}
      </p>
      <Problem problem={problem} />
      {unsent && (
        <p role='alert' className='shrink-0 px-1 text-[15px] text-warning'>
          {unsent === 'gone' ? (
            'Esta canción ya no está en tu servicio: el tono cambió solo acá.'
          ) : (
            <>
              No se pudo cambiar el tono en el servicio.{' '}
              <button type='button' onClick={() => senderRef.current?.change(key)} className='min-h-11 font-semibold text-accent-text'>
                Reintentar
              </button>
            </>
          )}
        </p>
      )}
      {/* Con el piano parado: mientras suena, el lugar es de la letra. */}
      {!sounding && <SongSource song={song} />}
      {!started && (
        <div className='shrink-0 px-1 text-[15px] leading-normal'>
          <p className='text-muted'>Escuchá el tono, esperá la cuenta y cantá. Para ir a una parte, tocala arriba o en la letra.</p>
          {next && (
            <p className='mt-1 text-text'>
              {next.mine
                ? `La dirigís el ${dayOf(next.date)}: el tono que elijas cambia también en el servicio.`
                : `Está en el servicio del ${dayOf(next.date)}: el tono que elijas acá queda solo para vos.`}
            </p>
          )}
          {keyFailed && <p className='mt-1 text-warning'>No pudimos ver en qué tono la cantás. Fijate que sea el tuyo.</p>}
        </div>
      )}
      <LyricLines
        // Con acordes cambia de alto: vuelve a acomodarse en la línea que toca.
        key={`${singChords}-${singSize}`}
        size={singSize}
        chords={singChords ? { rows, view: { original, sounding: key, capo, notation, simple: prefs.chords === 'simple' } } : null}
        lines={lines} current={line} rest={sounding ? rest : null} onSing={(from) => play(from)} />
      <SettingsSheet
        open={panel === 'settings'}
        onClose={() => setPanel(null)}
        reading={
          <ReadingOptions
            content={{ options: CONTENT, value: singChords ? 'both' : 'lyrics', onPick: (content) => changePrefs({ singChords: content === 'both' }) }}
            prefs={prefs}
            onPrefs={changePrefs}
            chart={chart}
            original={original}
            sounding={key}
            capo={capo}
            onCapo={(next) => changeCapo(song.id, next, guestItem)}
            size={{
              value: singSize,
              onLess: singSize > SIZE_RANGE.min && (() => changePrefs({ singSize: singSize - 2 })),
              onMore: singSize < SIZE_RANGE.max && (() => changePrefs({ singSize: singSize + 2 })),
            }}
            editHref={editHref({ songId: song.id })}
          />
        }
        own={{
          label: 'Sonido',
          content: <SoundPanel mix={mix} onMix={changeMix} onFix={openFix} ready={ready} onReady={changeReady} />,
        }}
      />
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
