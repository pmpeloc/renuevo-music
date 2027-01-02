'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { Mic } from 'lucide-react';
import { DetailChip, type HeaderStep } from '@/components/play/PlayHeader';
import RouteBar from '@/components/play/RouteBar';
import ReadingOptions from '@/components/settings/ReadingOptions';
import SettingsSheet from '@/components/settings/SettingsSheet';
import KeyAdvice from '@/components/songs/KeyAdvice';
import Button from '@/components/ui/Button';
import Sheet from '@/components/ui/Sheet';
import { useCapos } from '@/hooks/useCapos';
import { useKeyFacts } from '@/hooks/useKeyFacts';
import { useSings } from '@/hooks/useSings';
import { useSettingsArrived } from '@/hooks/useSettingsArrived';
import { useLeaveGuard } from '@/hooks/useLeaveGuard';
import { useWakeLock } from '@/hooks/useWakeLock';
import { saveAudioHealth, type AudioHealth } from '@/lib/audioHealth';
import type { Chart } from '@/lib/chart';
import { editHref, type ChartPlace } from '@/lib/chartLinks';
import { isMinor, shiftKey } from '@/lib/chords';
import type { Air, Given, ServiceAir } from '@/lib/live/air';
import { slideAt, slidesOf } from '@/lib/live/state';
import { notifyTeam } from '@/lib/notifyTeam';
import { bothNames, keyName } from '@/lib/playView';
import { resolveRoute } from '@/lib/route';
import { arrange, chordRows, practice, signatureOf, type Rhythm, type Timing } from '@/lib/sing/arrange';
import { createBand, type Band, type BandState, type Count, type Mix, type PercussionNow } from '@/lib/sing/band';
import { BPM_STEP, USUAL_BPM, nextBpm, tempoText } from '@/lib/sing/choose';
import { hintsOf, notebook, type Found } from '@/lib/sing/find';
import { changeServiceKey } from '@/lib/serviceKey';
import { loadMix, saveMix } from '@/lib/sing/mix';
import { rememberKey, rememberedKey } from '@/lib/sing/myKey';
import { courseOf, guessAt, partAt } from '@/lib/sing/progress';
import { rhythmOf } from '@/lib/sing/percussion';
import { createVideoBand, type VideoBand } from '@/lib/sing/video/band';
import { levelsOf, loadChoice, saveChoice, type Choice } from '@/lib/sing/video/choice';
import type { Track } from '@/lib/sing/video/store';
import { printOf } from '@/lib/sing/video/timeline';
import type { NextTime } from '@/lib/singStore';
import { loadTempo, saveReady, saveRhythm } from '@/lib/tempoStore';
import { firstName, formatDate } from '@/lib/utils';
import { SIZE_RANGE, loadPrefs, savePrefs, type ViewPrefs } from '@/lib/viewPrefs';
import { updateAttempt } from '@/lib/voiceStore';
import type { MusicalKey, Profile, SongTempo } from '@/types';
import AirBar from './AirBar';
import FindKey from './FindKey';
import FixTiming from './FixTiming';
import FoundKey from './FoundKey';
import LyricLines, { type Painter } from './LyricLines';
import PercussionBar from './PercussionBar';
import SingDock from './SingDock';
import SingFrame from './SingFrame';
import SingKeyBar from './SingKeyBar';
import SongProgress from './SongProgress';
import SongSource, { type SongInfo } from './SongSource';
import SoundPanel from './SoundPanel';
import { SourcePicker, StemBar, StemRows } from './VideoMix';

/** Lo guardado para todos: `null` si nadie guardó nada; `failed` si no se pudo leer. */
export type SavedTempo = (Pick<SongTempo, 'bpm' | 'timing'> & Partial<Pick<SongTempo, 'ready_at'>>) | null | 'failed';

/** La transmisión del servicio. `onSolo`: está sonando acá sin transmitir. */
export type OnAir = { air: Air; control: ServiceAir; onSolo: (solo: boolean) => void };

type SingScreenProps = {
  song: SongInfo;
  /** Si no alcanza para acompañar, el tono sale de cantar y el piano toca una vuelta de acordes. */
  chart: Chart;
  original: MusicalKey;
  /** El tono en que abre. */
  opening: MusicalKey;
  /** Es el del servicio de donde vino: no vale el que dejó puesto otra vez. */
  asInService: boolean;
  /** De dónde se abrió: después de editar los acordes se vuelve ahí. */
  place: ChartPlace;
  /** El último tono en que la cantó esta persona. */
  last: MusicalKey | null;
  /** No se pudo ver en qué tono la canta esta persona. */
  keyFailed: boolean;
  /** El servicio de donde vino o, si no, el próximo en que está. */
  next: NextTime | null;
  tempo: SavedTempo;
  /** Los instrumentos del video por separado, si la canción los tiene. */
  track?: Track | null;
  profile: Profile;
  /** Empieza cantando, para sacar el tono. */
  finding?: boolean;
  backHref?: string;
  /** En un servicio, con la banda del video y nada más. */
  multitrack?: OnAir;
  /** La canción anterior y la siguiente del servicio. */
  step?: HeaderStep;
};

/** Cuándo se nota un cambio de velocidad: lo que ya está calculado sale igual. */
const SPEED_HEARD = 900;

const CONTENT = [
  ['both', 'Letra y acordes'],
  ['lyrics', 'Solo letra'],
] as const;

const dayOf = (date: string) => formatDate(new Date(`${date}T12:00:00`)).toLowerCase();

/** «sábado 26» */
const shortDay = (date: string) =>
  new Date(`${date}T12:00:00`).toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric' }).replace(',', '');

const PROBLEMS = {
  load: 'No se pudo cargar el piano. Revisá la conexión y empezá de nuevo.',
  blocked: 'El navegador no dejó sonar el piano. Empezá de nuevo.',
  tracks: 'No se pudo bajar la banda del video. Revisá la conexión y empezá de nuevo, o elegí «Teclado y cajón» en Ajustes.',
  noTracks: 'El navegador no dejó sonar la banda del video. Empezá de nuevo, o elegí «Teclado y cajón» en Ajustes.',
};

/** Por qué no puede haber percusión. */
const NO_PERCUSSION = {
  failed: 'No se pudo leer el tempo. Volvé a abrir la canción.',
  meter: 'Por ahora la percusión toca solo en 4/4.',
  tempo: 'Para sumar percusión, marcá el tempo en «Corregir tiempos».',
};

export default function SingScreen({ song, chart, original, opening, asInService, place, last, keyFailed, next, tempo, track = null, profile, finding = false, backHref = '/cantar', multitrack, step }: SingScreenProps) {
  const profileId = profile.id;
  const sings = useSings(profile);
  // La dirige esta persona: su capo es el mismo acá y en el servicio, y el tono lo confirma acá.
  const mine = next?.mine ? next : null;
  const guestItem = next && !next.mine ? next.id : null;

  const [saved, setSaved] = useState(tempo);
  const [key, setKey] = useState(() => (mine || asInService || multitrack ? opening : rememberedKey(profileId, song.id, opening)));
  // El que ya ve el equipo. Mientras prueba otros, no cambia.
  const [confirmed, setConfirmed] = useState(mine?.key ?? null);
  const [keySave, setKeySave] = useState<'saving' | 'gone' | 'failed' | null>(null);
  // `null`: el de la canción.
  const [chosenBpm, setChosenBpm] = useState<number | null>(null);
  const [mix, setMix] = useState(() => loadMix(profileId));
  const [choice, setChoice] = useState(() => loadChoice(profileId));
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
  // El compás de percusión que se escucha, y si pidieron que calle: se olvida al parar.
  const [percussion, setPercussion] = useState<PercussionNow | null>(null);
  const [muted, setMuted] = useState(false);
  const [percussionLoad, setPercussionLoad] = useState<'loading' | 'ready' | 'failed' | null>(null);
  const [rhythmSave, setRhythmSave] = useState<'saving' | 'failed' | null>(null);
  const [panel, setPanel] = useState<'settings' | 'key' | 'fix' | 'find' | null>(finding ? 'find' : null);
  // Lo que salió de cantar, y en cuál de las opciones se supone que cantó.
  const [found, setFound] = useState<Found | null>(null);
  const [sungIn, setSungIn] = useState<MusicalKey | null>(null);
  const note = useMemo(() => found && notebook(found.attempt, updateAttempt), [found]);
  // Para recomendar un tono en que cante toda la iglesia.
  const { facts, reload: reloadFacts } = useKeyFacts(song.id, profileId);
  const bandRef = useRef<Band | null>(null);
  const videoRef = useRef<VideoBand | null>(null);
  const painter = useRef<Painter>(null);
  // Cuándo entró la línea que suena. `null`: todavía está contando.
  const entered = useRef<number | null>(null);

  const known = saved === 'failed' ? null : saved;
  const route = useMemo(() => resolveRoute(chart, null), [chart]);
  const signature = useMemo(() => signatureOf(chart), [chart]);
  const written = useMemo(() => arrange(chart, original, route, known?.timing ?? null), [chart, original, route, known]);
  const print = useMemo(() => printOf(chart, route, known?.timing ?? null), [chart, route, known]);
  // La letra va por los tiempos medidos en el video: si cambiaron los acordes, su duración o el orden, ya no coinciden.
  const video = track && written && track.signature === print ? track : null;
  const onVideo = video !== null && (Boolean(multitrack) || choice.source === 'video');
  const minor = isMinor(key);
  const arrangement = useMemo(() => written ?? practice(minor), [written, minor]);
  const hints = useMemo(() => hintsOf(chart, original), [chart, original]);

  const [ready, setReady] = useState({ on: tempo !== 'failed' && Boolean(tempo?.ready_at), saving: false, failed: false });
  const rows = useMemo(() => chordRows(chart, route), [chart, route]);

  const songBpm = known?.bpm ?? USUAL_BPM;
  const bpm = chosenBpm ?? songBpm;
  const sounding = phase !== 'stopped';
  const noPercussion = saved === 'failed' ? NO_PERCUSSION.failed : known?.timing?.meter === 6 ? NO_PERCUSSION.meter : known?.bpm == null ? NO_PERCUSSION.tempo : null;
  // Con el tempo de la canción, y no el que está probando.
  const rhythm = known?.timing?.rhythm ?? rhythmOf(songBpm, known?.timing?.feel, known?.timing?.quick).rhythm;
  useWakeLock(sounding);

  useEffect(() => {
    const shared = {
      onStart() {
        setPhase('playing');
      },
      onLine(next: number) {
        if (entered.current !== null) entered.current = performance.now();
        setLine(next);
        setRest(null);
      },
      onSung(at: number, index: number, seconds: number) {
        // Si la voz se adelanta a la marca, la marca la sigue.
        setLine((line) => (line === null || line < at ? at : line));
        painter.current?.sing(at, index, seconds);
      },
      onChord: (at: number, index: number, seconds: number) => painter.current?.chord(at, index, seconds),
      onCount(next: Count) {
        setCount(next);
        if (next === null) entered.current ??= performance.now();
      },
      onRest: setRest,
      onEnd() {
        setPhase('stopped');
        setCount(null);
        setMuted(false);
      },
      onHealth: (health: AudioHealth) => void saveAudioHealth(health, { profileId, songId: song.id }),
    };
    const fail = (what: keyof typeof PROBLEMS) => {
      shared.onEnd();
      setProblem(what);
    };
    const band = createBand({ ...shared, onProblem: fail, onPercussion: setPercussion, onPercussionLoad: setPercussionLoad });
    const video = track && createVideoBand({ ...shared, onProblem: (what) => fail(what === 'load' ? 'tracks' : 'noTracks'), onWait: () => setPhase('loading') }, track, levelsOf(loadChoice(profileId), loadMix(profileId)));
    bandRef.current = band;
    videoRef.current = video;
    return () => {
      band.close();
      video?.close();
    };
  }, [profileId, song.id, track]);

  // ── Transmisión ── Lo que ven los demás: dónde va lo que se escucha acá, la línea y la diapositiva.
  const control = multitrack?.control;
  const onSolo = multitrack?.onSolo;
  const sending = Boolean(multitrack?.air.mine);
  const itemId = place.itemId ?? '';
  const slides = useMemo(() => slidesOf(arrangement), [arrangement]);
  const feed = useRef<() => Given>(null);
  useEffect(() => {
    feed.current = () => {
      const heard = videoRef.current?.position() ?? null;
      return {
        itemId, songId: song.id, title: song.title, key, bpm, line,
        playing: heard !== null, at: heard?.at ?? 0, speed: heard?.speed ?? 1,
        slide: heard && slideAt(slides, line),
      };
    };
    if (sending) control?.tell();
  }, [control, sending, itemId, song.id, song.title, key, bpm, line, phase, slides]);
  // También al pasar a otra canción: sigue transmitiendo la que se abre.
  useEffect(() => {
    if (!sending || !control) return;
    control.start(firstName(profile.name), () => feed.current!());
    return () => control.pause();
  }, [control, sending, profile.name]);
  useEffect(() => onSolo?.(sounding && !sending), [onSolo, sounding, sending]);

  useSettingsArrived(() => {
    setPrefs(loadPrefs());
    const [nextMix, nextChoice] = [loadMix(profileId), loadChoice(profileId)];
    setMix(nextMix);
    // Mientras suena no se cambia de banda.
    setChoice((now) => (sounding ? { ...nextChoice, source: now.source } : nextChoice));
    tell({ mix: nextMix });
    videoRef.current?.levels(levelsOf(nextChoice, nextMix));
    if (!started && !mine && !asInService && !multitrack) setKey(rememberedKey(profileId, song.id, opening));
  });

  /** `measured`: el tempo de la canción. Sin él no hay percusión. */
  function play(from: number, what = arrangement, tempo = bpm, measured: number | null = known?.bpm ?? null, source: Choice['source'] = onVideo ? 'video' : 'piano') {
    setPhase('loading');
    setStarted(true);
    setCount(null);
    setProblem(null);
    setRest(null);
    setPercussion(null);
    setLine(from);
    entered.current = null;
    painter.current?.clear();
    void note?.({ status: 'sung', used: key });
    const [band, other] = source === 'video' ? [videoRef.current, bandRef.current] : [bandRef.current, videoRef.current];
    other?.stop();
    void band?.play(what, from, { key, bpm: tempo, mix }, source === 'video' ? songBpm : (measured ?? undefined));
  }

  function stop() {
    painter.current?.clear();
    bandRef.current?.stop();
    videoRef.current?.stop();
    setPhase('stopped');
    setCount(null);
    setMuted(false);
  }

  /** Con la banda parada no cambia nada: lo recibe todo al empezar. */
  function tell(change: Partial<BandState & { rhythm: Rhythm }>) {
    bandRef.current?.update(change);
    videoRef.current?.update(change);
  }

  function changeKey(next: MusicalKey) {
    setKey(next);
    if (keySave === 'failed') setKeySave(null);
    if (!mine && !multitrack) rememberKey(profileId, song.id, { key: next, from: opening });
    tell({ key: next });
    if (sounding) void note?.({ used: next });
  }

  const move = (semitones: number) => changeKey(shiftKey(key, semitones));

  function find() {
    stop();
    setProblem(null);
    setLine(null);
    setPanel('find');
  }

  function openFound(next: Found) {
    setFound(next);
    setSungIn(next.options[0].key);
    changeKey(next.options[0].key);
    setPanel(null);
  }

  /** Recién acá lo ve el equipo. `true` si quedó guardado. */
  async function confirmKey(): Promise<boolean> {
    if (!mine) return false;
    setKeySave('saving');
    const result = await changeServiceKey(mine.id, key, profileId).then((done) => (done ? null : ('gone' as const)), () => 'failed' as const);
    setKeySave(result);
    if (result) return false;
    setConfirmed(key);
    void notifyTeam({
      profile,
      service: { id: mine.service.id, type: mine.service.type },
      body: `${firstName(profile.name)} va a cantar "${song.title}" en ${bothNames(key)}`,
      tag: `tono-${mine.id}`,
    });
    return true;
  }

  // Solo si probó otro tono: quien entró a escuchar sale sin preguntas.
  const undecided = Boolean(mine) && keySave !== 'gone' && key !== (confirmed ?? opening);
  const guard = useLeaveGuard(undecided && panel !== 'fix', { closing: false });

  function speed(by: number) {
    const next = nextBpm(bpm, songBpm, by);
    setChosenBpm(next === songBpm ? null : next);
    tell({ bpm: next });
    setTimeout(() => control?.tell(), SPEED_HEARD);
  }

  function originalSpeed() {
    setChosenBpm(null);
    tell({ bpm: songBpm });
    setTimeout(() => control?.tell(), SPEED_HEARD);
  }

  function changeMix(next: Mix) {
    setMix(next);
    saveMix(profileId, next);
    tell({ mix: next });
    videoRef.current?.levels(levelsOf(choice, next));
    if (!next.cajon && !next.shaker) setPercussion(null);
    // Así ya está lista al empezar.
    if ((next.cajon && !mix.cajon) || (next.shaker && !mix.shaker)) bandRef.current?.loadPercussion();
  }

  function choose(next: Choice) {
    setChoice(next);
    saveChoice(profileId, next);
    videoRef.current?.levels(levelsOf(next, mix));
  }

  /** Si estaba sonando, sigue con la otra banda desde la misma línea. */
  function changeSource(source: Choice['source']) {
    if (source === choice.source) return;
    choose({ ...choice, source });
    setMuted(false);
    if (sounding) play(line ?? 0, arrangement, bpm, known?.bpm ?? null, source);
  }

  function mute(next: boolean) {
    setMuted(next);
    bandRef.current?.mute(next);
  }

  /** El ritmo es para todos. Se escucha ya; si no se pudo guardar, vuelve el que estaba. */
  async function changeRhythm(next: Rhythm) {
    const before = known?.timing?.rhythm;
    if (next === before) return;
    const put = (value: Rhythm | undefined) =>
      setSaved((saved) => (saved && saved !== 'failed' ? { ...saved, timing: { ...(saved.timing ?? { signature, beats: {} }), rhythm: value } } : saved));
    put(next);
    tell({ rhythm: next });
    setRhythmSave('saving');
    const done = await saveRhythm(song.id, signature, next, profileId);
    setRhythmSave(done ? null : 'failed');
    if (done) return;
    put(before);
    tell({ rhythm });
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
    // Acá se corrigen los acordes: solo el piano y el metrónomo.
    if (draft) play(from, draft, tempo, null, 'piano');
  }

  const status = `Tono: ${keyName(key, notation)} · Tempo: ${tempoText(bpm, songBpm, known?.bpm != null)}`;
  const { lines } = arrangement;
  // El recorrido, con las repeticiones y las partes sin letra: cada una empieza en su primera línea.
  const parts = useMemo(() => lines.flatMap(({ part }, i) => (part ? [{ id: String(i), title: part, line: i, lines: [] }] : [])), [lines]);
  const active = line === null ? -1 : parts.findLastIndex((part) => part.line <= line);

  const course = useMemo(() => courseOf(arrangement, onVideo ? video : null, songBpm), [arrangement, onVideo, video, songBpm]);
  const position = useCallback(() => {
    const heard = videoRef.current?.position();
    if (heard) return heard.at;
    const since = sounding && !onVideo && entered.current !== null ? (performance.now() - entered.current) / 1000 : 0;
    return guessAt(course, line, since * (bpm / songBpm));
  }, [course, line, sounding, onVideo, bpm, songBpm]);

  const picker = video && !multitrack && <SourcePicker value={choice.source} onPick={changeSource} />;
  const stems = { stems: choice.stems, onStems: (stems: Choice['stems']) => choose({ ...choice, stems }) };
  const outlets = { sides: choice.sides, onSides: (sides: Choice['sides']) => choose({ ...choice, sides }), mix, onMix: changeMix };
  const drumming = !onVideo && sounding && Boolean(written) && !noPercussion && (mix.cajon || mix.shaker) && percussionLoad !== 'failed';
  // Cuando solo dice en qué tono la canta, le deja su lugar a la percusión, y en Multitrack a los instrumentos.
  const keySettled = key === confirmed && keySave === null;

  const leaving = (
    <Sheet
      open={guard.leaving}
      onClose={guard.stay}
      title={`¿Vas a cantar en ${bothNames(key)}?`}
      footer={
        <div className='flex flex-col gap-2'>
          <Button
            variant='primary'
            size='lg'
            loading={keySave === 'saving'}
            onClick={async () => {
              if (await confirmKey()) guard.leave();
              else guard.stay();
            }}>
            Sí, cantar en {bothNames(key)}
          </Button>
          <Button variant='secondary' size='lg' disabled={keySave === 'saving'} onClick={guard.leave}>
            No, solo estaba probando
          </Button>
        </div>
      }>
      <p className='text-[15px] text-muted'>
        {mine && `Por ahora, para el ${shortDay(mine.date)} el equipo ve ${confirmed ? bothNames(confirmed) : 'la canción sin tono'}.`}
      </p>
    </Sheet>
  );

  if (panel === 'find' || (!written && !found)) {
    return (
      <>
        <FindKey
          songId={song.id}
          title={song.title}
          profileId={profileId}
          hints={hints}
          chart={chart}
          backHref={backHref}
          onFound={openFound}
          onSkip={written || found ? () => setPanel(null) : undefined}
        />
        {leaving}
      </>
    );
  }

  if (panel === 'fix') {
    return (
      <SingFrame title={song.title} backHref={backHref}>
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
      backHref={backHref}
      onSettings={() => setPanel('settings')}
      step={step && { ...step, locked: sounding }}
      details={
        <>
          {/* Sin acordes no se sabe cuál es. */}
          {chart.sections.length > 0 && <DetailChip tone='original'>Tono original {keyName(original, notation)}</DetailChip>}
          {/* Al tocarlo, el consejo de tono y «No sé mi tono»: solo para quien canta. */}
          <DetailChip onClick={multitrack || !sings ? undefined : () => setPanel('key')}>Tono elegido {keyName(key, notation)}</DetailChip>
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
          {written && phase !== 'loading' && count === null && (
            <RouteBar sections={parts} route={parts.map(({ id }) => id)} names={prefs.sections} active={active} onGo={(i) => play(parts[i].line)} />
          )}
        </>
      }
      progress={
        written && <SongProgress course={course} wave={onVideo ? video.wave : null} position={position} onGo={phase === 'loading' ? undefined : (fraction) => play(parts[partAt(course, parts.map((part) => part.line), fraction)].line)} />
      }
      aside={
        video && (
          <div className='flex flex-col gap-5'>
            {picker}
            {onVideo && <StemRows {...stems} {...outlets} />}
          </div>
        )
      }
      dock={
        <>
          {onVideo && <StemBar {...stems} />}
          {drumming && <PercussionBar cajon={mix.cajon} shaker={mix.shaker} now={percussion} loading={percussionLoad === 'loading'} muted={muted} onMute={mute} />}
          {multitrack && <OnAirBar {...multitrack} onStart={() => control?.start(firstName(profile.name), () => feed.current!())} onFollow={stop} />}
          {mine && !((drumming || (multitrack && sounding)) && keySettled) && (
            <SingKeyBar
              day={shortDay(mine.date)}
              trying={key}
              confirmed={confirmed}
              saving={keySave === 'saving'}
              problem={keySave === 'saving' ? null : keySave}
              onConfirm={() => void confirmKey()}
            />
          )}
          <SingDock
            started={started}
            sounding={sounding}
            busy={phase === 'loading'}
            locked={phase === 'loading' && !onVideo}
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
        </>
      }>
      <p role='status' className='sr-only'>
        {status}
      </p>
      <Problem problem={problem} />
      {found && sungIn && (
        <FoundKey
          hidden={sounding}
          found={found}
          sungIn={sungIn}
          sounding={key}
          notation={notation}
          profile={profile}
          onPick={(next) => {
            setSungIn(next);
            changeKey(next);
          }}
          onMove={changeKey}
          onMelody={facts && reloadFacts}
          songId={song.id}
          onReal={async (real) => (await note?.({ real_key: real })) ?? false}
        />
      )}
      {!started && written && !multitrack && keyFailed && !found && (
        <p className='shrink-0 px-1 text-[15px] leading-normal text-warning'>No pudimos ver en qué tono la cantás. Fijate que sea el tuyo.</p>
      )}
      <Sheet open={panel === 'key'} onClose={() => setPanel(null)} title='Tono'>
        <div className='flex flex-col gap-4 pb-2'>
          {facts && (
            <KeyAdvice songId={song.id} facts={facts} value={key} own last={confirmed ?? last} profileId={profileId} name={(key) => keyName(key, notation)} onUse={changeKey} onMelody={reloadFacts} />
          )}
          <Button variant='secondary' size='lg' icon={Mic} onClick={find}>
            {found ? 'Cantar de nuevo' : 'No sé mi tono'}
          </Button>
          {next && (
            <p className='text-[15px] leading-normal text-muted'>
              {next.mine
                ? `La dirigís el ${dayOf(next.date)}. El equipo ve el tono recién cuando lo confirmás.`
                : `Está en el servicio del ${dayOf(next.date)}: el tono que elijas acá queda solo para vos.`}
            </p>
          )}
        </div>
      </Sheet>
      {written ? (
        <>
          <LyricLines
            painter={painter}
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
                editHref={editHref(place)}
              />
            }
            own={{
              label: 'Sonido',
              content: (
                <div className='flex flex-col gap-4'>
                  {picker}
                  {onVideo ? (
                    <StemRows {...stems} {...outlets} />
                  ) : (
                    <SoundPanel
                      mix={mix}
                      onMix={changeMix}
                      percussion={{
                        reason: noPercussion,
                        load: percussionLoad,
                        onRetry: () => bandRef.current?.loadPercussion(),
                        rhythm: { value: rhythm, saving: rhythmSave === 'saving', failed: rhythmSave === 'failed' },
                        onRhythm: changeRhythm,
                      }}
                      pista={{ onFix: openFix, ready, onReady: changeReady }}
                    />
                  )}
                  <SongSource song={song} />
                </div>
              ),
            }}
          />
        </>
      ) : (
        <>
          <div className='shrink-0 px-1 text-[15px] leading-normal text-text'>
            <p>Esta canción no tiene los acordes completos: el piano toca una vuelta de acordes comunes en ese tono. Cantá encima.</p>
            <Link href={editHref(place)} className='inline-flex min-h-11 items-center font-semibold text-accent-text hover:underline'>
              Cargar los acordes
            </Link>
          </div>
          <Sheet open={panel === 'settings'} onClose={() => setPanel(null)} title='Sonido'>
            <div className='flex flex-col gap-4'>
              <SoundPanel mix={mix} onMix={changeMix} />
              <SongSource song={song} />
            </div>
          </Sheet>
        </>
      )}
      {leaving}
    </SingFrame>
  );
}

/** Transmitir desde acá, o dejar de hacerlo. */
function OnAirBar({ air: { live, mine, quiet }, control, onStart, onFollow }: OnAir & { onStart: () => void; onFollow: () => void }) {
  // Otro empezó mientras acá sonaba sin transmitir.
  if (live && !mine)
    return (
      <AirBar
        on
        text={`${firstName(live.name) || 'Otro dispositivo'} está transmitiendo`}
        action={
          <Button variant='ghost' className='shrink-0' onClick={onFollow}>
            Parar y seguir
          </Button>
        }
      />
    );
  return (
    <AirBar
      on={mine}
      text={mine ? (quiet ? 'Sin conexión: los demás siguen solos' : 'Transmitiendo a los demás') : 'Suena solo acá'}
      action={
        <Button variant={mine ? 'ghost' : 'secondary'} className='shrink-0' onClick={mine ? control.stop : onStart}>
          {mine ? 'Terminar' : 'Transmitir'}
        </Button>
      }
    />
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
