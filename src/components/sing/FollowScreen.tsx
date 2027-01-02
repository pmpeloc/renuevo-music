'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { RotateCw } from 'lucide-react';
import { DetailChip } from '@/components/play/PlayHeader';
import RouteBar from '@/components/play/RouteBar';
import ReadingOptions from '@/components/settings/ReadingOptions';
import Button from '@/components/ui/Button';
import EmptyState from '@/components/ui/EmptyState';
import Sheet from '@/components/ui/Sheet';
import { useCapos } from '@/hooks/useCapos';
import { useSettingsArrived } from '@/hooks/useSettingsArrived';
import { useWakeLock } from '@/hooks/useWakeLock';
import { editHref } from '@/lib/chartLinks';
import { createFollower } from '@/lib/live/follower';
import type { LiveState } from '@/lib/live/state';
import { keyName } from '@/lib/playView';
import { resolveRoute } from '@/lib/route';
import { arrange, chordRows } from '@/lib/sing/arrange';
import type { Count } from '@/lib/sing/band';
import { courseOf, guessAt } from '@/lib/sing/progress';
import { firstName } from '@/lib/utils';
import { SIZE_RANGE, loadPrefs, savePrefs, type ViewPrefs } from '@/lib/viewPrefs';
import type { Profile } from '@/types';
import AirBar from './AirBar';
import LyricLines, { type Painter } from './LyricLines';
import SingFrame, { SingLoading } from './SingFrame';
import SongProgress from './SongProgress';
import { loadSong, type Loaded } from './SingSong';

type FollowScreenProps = {
  /** Lo último que mandó quien transmite. */
  live: LiveState;
  quiet: boolean;
  me: string;
  profile: Profile;
  backHref: string;
  onTake: () => void;
};
type Song = Extract<Loaded, { song: unknown }>;

/** La canción que suena en otro dispositivo: la letra y los acordes avanzan solos, sin sonido. */
export default function FollowScreen(props: FollowScreenProps) {
  const { live, backHref, profile } = props;
  const { songId, itemId } = live;
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [attempt, setAttempt] = useState(0);
  useWakeLock();

  useEffect(() => {
    let cancelled = false;
    loadSong({ songId, asked: null, profileId: profile.id, itemId })
      .catch((): Loaded => ({ status: 'error' }))
      .then((result) => {
        if (!cancelled) setLoaded(result);
      });
    return () => {
      cancelled = true;
    };
  }, [songId, itemId, profile.id, attempt]);

  if (loaded && 'song' in loaded && loaded.status === 'ready' && loaded.track) return <Following {...props} loaded={loaded} />;
  return (
    <SingFrame slim title={live.title} backHref={backHref} dock={<FollowBar {...props} />}>
      {loaded ? (
        <EmptyState
          title='No se pudo abrir la canción'
          description='Revisá la conexión y probá de nuevo.'
          action={
            <Button
              variant='primary'
              icon={RotateCw}
              onClick={() => {
                setLoaded(null);
                setAttempt((n) => n + 1);
              }}>
              Reintentar
            </Button>
          }
        />
      ) : (
        <SingLoading />
      )}
    </SingFrame>
  );
}

function FollowBar({ live, quiet, onTake }: FollowScreenProps) {
  const name = firstName(live.name) || 'otro dispositivo';
  const text = quiet ? `Sin señal de ${name}: la pantalla sigue sola` : live.playing ? `Siguiendo a ${name}` : `Esperando a ${name}`;
  return (
    <div className='pb-[env(safe-area-inset-bottom)] bg-surface-2'>
      <AirBar
        on={!quiet}
        text={text}
        action={
          <Button variant='ghost' className='shrink-0' onClick={onTake}>
            Transmitir yo
          </Button>
        }
      />
    </div>
  );
}

function Following({ loaded, ...props }: FollowScreenProps & { loaded: Song }) {
  const { live, me, profile, backHref } = props;
  const { song, chart, original, tempo, track, next } = loaded;
  const [line, setLine] = useState<number | null>(null);
  const [count, setCount] = useState<Count>(null);
  const [rest, setRest] = useState<number | null>(null);
  const [prefs, setPrefs] = useState(() => loadPrefs());
  const [settings, setSettings] = useState(false);
  const painter = useRef<Painter>(null);
  const follower = useRef<ReturnType<typeof createFollower>>(null);
  useSettingsArrived(() => setPrefs(loadPrefs()));

  const { notation, singChords, singSize } = prefs;
  const guestItem = next && !next.mine ? next.id : null;
  const { capoFor, changeCapo } = useCapos(profile.id);
  const capo = capoFor(song.id, guestItem);

  const route = useMemo(() => resolveRoute(chart, null), [chart]);
  const rows = useMemo(() => chordRows(chart, route), [chart, route]);
  // `loadSong` ya vio que alcanza para acompañar.
  const arrangement = useMemo(() => arrange(chart, original, route, tempo === 'failed' ? null : (tempo?.timing ?? null))!, [chart, original, route, tempo]);
  const { lines } = arrangement;
  const parts = useMemo(() => lines.flatMap(({ part }, i) => (part ? [{ id: String(i), title: part, line: i, lines: [] }] : [])), [lines]);
  const course = useMemo(() => courseOf(arrangement, track!, 60), [arrangement, track]);
  // Parado, queda donde está la letra.
  const position = useCallback(() => follower.current?.position() ?? guessAt(course, line, 0), [course, line]);
  const active = line === null ? -1 : parts.findLastIndex((part) => part.line <= line);

  useEffect(() => {
    const made = createFollower(
      {
        onStart() {},
        onLine(next) {
          setLine(next);
          setRest(null);
        },
        onSung(at, index, seconds) {
          setLine((line) => (line === null || line < at ? at : line));
          painter.current?.sing(at, index, seconds);
        },
        onChord: (at, index, seconds) => painter.current?.chord(at, index, seconds),
        onCount: setCount,
        onRest: setRest,
        onEnd() {
          setCount(null);
          setRest(null);
        },
        onSeek: () => painter.current?.clear(),
      },
      track!,
      me,
    );
    follower.current = made;
    return () => made.close();
  }, [track, me]);

  useEffect(() => follower.current?.follow(arrangement, live), [arrangement, live]);

  function changePrefs(change: Partial<ViewPrefs>) {
    setPrefs((prefs) => ({ ...prefs, ...change }));
    savePrefs({ ...loadPrefs(), ...change });
  }

  return (
    <SingFrame
      slim
      title={song.title}
      backHref={backHref}
      onSettings={() => setSettings(true)}
      details={
        <>
          <DetailChip tone='original'>Tono original {keyName(original, notation)}</DetailChip>
          <DetailChip>Tono elegido {keyName(live.key, notation)}</DetailChip>
          {capo > 0 && <DetailChip>Capo {capo}</DetailChip>}
        </>
      }
      strip={
        <>
          <div aria-live='polite' className={count !== null ? 'min-w-0 flex-1' : 'sr-only'}>
            {count !== null && (
              <p className='flex h-11 items-center gap-2.5 px-1 text-lg font-semibold text-text'>
                {lines[line ?? 0]?.music && rest === null ? 'Arranca en' : 'Entrás en'}{' '}
                <b className='inline-grid size-9 place-items-center rounded-full bg-button text-[22px] text-white tabular-nums'>{count}</b>
              </p>
            )}
          </div>
          {/* Solo muestra por dónde va: el lugar lo elige quien transmite. */}
          {count === null && <RouteBar sections={parts} route={parts.map(({ id }) => id)} names={prefs.sections} active={active} />}
        </>
      }
      progress={<SongProgress course={course} wave={track!.wave} position={position} />}
      dock={<FollowBar {...props} />}>
      <LyricLines
        painter={painter}
        key={`${singChords}-${singSize}`}
        size={singSize}
        chords={singChords ? { rows, view: { original, sounding: live.key, capo, notation, simple: prefs.chords === 'simple' } } : null}
        lines={lines}
        current={line}
        rest={live.playing ? rest : null}
      />
      <Sheet open={settings} onClose={() => setSettings(false)} title='Ajustes'>
        <div className='flex flex-col gap-5'>
          <ReadingOptions
            content={{
              options: [
                ['both', 'Letra y acordes'],
                ['lyrics', 'Solo letra'],
              ] as const,
              value: singChords ? 'both' : 'lyrics',
              onPick: (content) => changePrefs({ singChords: content === 'both' }),
            }}
            prefs={prefs}
            onPrefs={changePrefs}
            chart={chart}
            original={original}
            sounding={live.key}
            capo={capo}
            onCapo={(next) => changeCapo(song.id, next, guestItem)}
            size={{
              value: singSize,
              onLess: singSize > SIZE_RANGE.min && (() => changePrefs({ singSize: singSize - 2 })),
              onMore: singSize < SIZE_RANGE.max && (() => changePrefs({ singSize: singSize + 2 })),
            }}
            editHref={editHref({ songId: song.id, serviceId: live.serviceId, itemId: live.itemId })}
          />
        </div>
      </Sheet>
    </SingFrame>
  );
}
