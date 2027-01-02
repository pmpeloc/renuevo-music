'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Mic, RotateCw } from 'lucide-react';
import Button from '@/components/ui/Button';
import EmptyState from '@/components/ui/EmptyState';
import { parseChart, type Chart } from '@/lib/chart';
import { editHref, playHref } from '@/lib/chartLinks';
import { loadChart } from '@/lib/chartStore';
import { resolveRoute } from '@/lib/route';
import { arrange } from '@/lib/sing/arrange';
import { openingKey } from '@/lib/sing/choose';
import { loadMyKey, loadNextTime, loadTimeInService, type NextTime } from '@/lib/singStore';
import { supabase } from '@/lib/supabase';
import { loadTrack, type Track } from '@/lib/sing/video/store';
import { printOf } from '@/lib/sing/video/timeline';
import { loadTempo } from '@/lib/tempoStore';
import { toLocalDateKey } from '@/lib/utils';
import type { MusicalKey, Profile } from '@/types';
import type { HeaderStep } from '@/components/play/PlayHeader';
import SingFrame, { SingLoading, backText } from './SingFrame';
import type { SongInfo } from './SongSource';
import SingScreen, { type OnAir, type SavedTempo } from './SingScreen';

type SingSongProps = {
  songId: string;
  /** El tono que viene en la dirección. */
  asked: string | null;
  profile: Profile;
  /** La canción de un servicio desde donde se abrió. Con esto, el tono y lo que se confirma son los de ese servicio. */
  from?: { serviceId: string; itemId: string } | null;
  /** Empieza cantando, para sacar el tono. */
  finding?: boolean;
  /** La lista de donde vino. */
  backHref?: string;
  /** Con la banda del video, para tocar en el servicio y transmitir. */
  multitrack?: OnAir;
  /** La canción anterior y la siguiente del servicio. */
  step?: HeaderStep;
};

export type Loaded =
  | {
      /** Sin acordes, o con pocos, el piano no la puede acompañar. */
      status: 'ready' | 'no-chart' | 'short-chart';
      song: SongInfo;
      chart: Chart;
      original: MusicalKey;
      opening: MusicalKey;
      /** Abre en el tono del servicio de donde vino. */
      asInService: boolean;
      last: MusicalKey | null;
      keyFailed: boolean;
      next: NextTime | null;
      tempo: SavedTempo;
      track: Track | null;
    }
  | { status: 'no-song' }
  | { status: 'error' };

/** `null` si no se pudo leer. */
const orNull = <T,>(promise: Promise<T>) => promise.then((value) => ({ value }), () => null);

type Asked = Pick<SingSongProps, 'songId' | 'asked'> & { profileId: string; itemId: string | null };

export async function loadSong({ songId, asked, profileId, itemId }: Asked): Promise<Loaded> {
  const today = toLocalDateKey(new Date());
  const [song, row, tempo, service, last, track] = await Promise.all([
    supabase.from('songs').select('title, artist, youtube_url').eq('id', songId).maybeSingle(),
    loadChart(songId),
    // Sin los tiempos guardados la canción se canta igual.
    loadTempo(songId).catch((): SavedTempo => 'failed'),
    orNull(itemId ? loadTimeInService(itemId, songId, profileId) : loadNextTime(songId, profileId, today)),
    orNull(loadMyKey(profileId, songId)),
    // Sin las pistas del video queda el teclado.
    loadTrack(songId).catch(() => null),
  ]);
  if (song.error) return { status: 'error' };
  if (!song.data) return { status: 'no-song' };
  const { title, artist, youtube_url: youtubeUrl } = song.data;
  const info = { id: songId, title, artist, youtubeUrl };
  const time = service?.value ?? null;
  // De un servicio que ya pasó vale el tono, pero no hay nada que confirmar.
  const next = time && time.date >= today ? time : null;
  const asInService = (opening: MusicalKey) => Boolean(itemId) && opening === time?.key;
  if (!row) {
    // Sin acordes no se sabe el original: hasta que cante, el tono no se ve.
    const opening = time?.key ?? last?.value ?? 'C';
    return { status: 'no-chart', song: info, chart: { sections: [], route: [] }, original: opening, opening, asInService: asInService(opening), last: last?.value ?? null, keyFailed: false, next, tempo, track: null };
  }

  const { chart } = parseChart(row.body);
  const original = row.original_key;
  const status = arrange(chart, original, resolveRoute(chart, null), null) ? 'ready' : 'short-chart';
  // Cambiaron los acordes, el orden o los tiempos: los segundos medidos ya no valen.
  const measured = track?.signature === printOf(chart, resolveRoute(chart, null), tempo === 'failed' ? null : (tempo?.timing ?? null)) ? track : null;
  const opening = openingKey({ asked, next: time?.key ?? null, last: last?.value ?? null, original });
  const chosen = openingKey({ asked, next: null, last: null, original }) === asked;
  return { status, song: info, chart, original, opening, asInService: asInService(opening), last: last?.value ?? null, keyFailed: !chosen && (!service || !last), next, tempo, track: measured };
}

export default function SingSong(props: SingSongProps) {
  const { songId, asked, profile, from = null, finding = false, backHref = '/cantar', multitrack, step } = props;
  const itemId = from?.itemId ?? null;
  const place = { songId, ...from };
  const profileId = profile.id;
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [singing, setSinging] = useState(finding);

  useEffect(() => {
    let cancelled = false;
    loadSong({ songId, asked, profileId, itemId })
      .catch((): Loaded => ({ status: 'error' }))
      .then((result) => {
        if (!cancelled) setLoaded(result);
      });
    return () => {
      cancelled = true;
    };
  }, [songId, asked, profileId, itemId, attempt]);

  if (multitrack && loaded && 'song' in loaded && !loaded.track)
    return (
      <SingFrame title={loaded.song.title} backHref={backHref} step={step}>
        <EmptyState
          title='Ahora no se puede usar Multitrack'
          description='No se pudieron leer sus pistas, o alguien cambió los acordes después de medirlas. Tocala en Modo Manual.'
          action={
            <Link href={playHref(place)} className='inline-flex h-11 items-center justify-center rounded-xl bg-button px-4 text-[15px] font-semibold text-white hover:brightness-110'>
              Modo Manual
            </Link>
          }
        />
      </SingFrame>
    );

  if (loaded && 'song' in loaded && (loaded.status === 'ready' || singing)) {
    const { song, chart, original, opening, asInService, last, keyFailed, next, tempo, track } = loaded;
    return (
      <SingScreen
        song={song}
        chart={chart}
        original={original}
        opening={opening}
        asInService={asInService}
        place={place}
        last={last}
        keyFailed={keyFailed}
        next={next}
        tempo={tempo}
        track={track}
        profile={profile}
        finding={singing}
        backHref={backHref}
        multitrack={multitrack}
        step={step}
      />
    );
  }

  return (
    <SingFrame title={loaded && 'song' in loaded ? loaded.song.title : ''} backHref={backHref} step={step}>
      {!loaded ? (
        <SingLoading />
      ) : loaded.status === 'error' ? (
        <EmptyState
          title='No se pudo abrir la canción'
          description='Revisá la conexión e intentá de nuevo.'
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
      ) : loaded.status === 'no-song' ? (
        <EmptyState title='No encontramos esa canción' description='Puede que la hayan borrado.' action={<Another href={backHref} />} />
      ) : (
        <>
          <EmptyState
            title={loaded.status === 'no-chart' ? 'Esta canción todavía no tiene acordes' : 'A esta canción le faltan acordes o letra'}
            description={
              loaded.status === 'no-chart'
                ? 'El piano toca los acordes de la canción. Cargalos y vas a poder cantarla.'
                : 'Para Modo ensayo hacen falta la letra y al menos cuatro acordes.'
            }
            action={
              <div className='flex flex-wrap justify-center gap-3'>
                <Link
                  href={editHref({ songId, ...from })}
                  className='inline-flex h-11 items-center justify-center rounded-xl bg-button px-4 text-[15px] font-semibold text-white hover:brightness-110'>
                  {loaded.status === 'no-chart' ? 'Cargar los acordes' : 'Completar los acordes'}
                </Link>
                <Button variant='secondary' icon={Mic} onClick={() => setSinging(true)}>
                  Sacar mi tono cantando
                </Button>
                <Another href={backHref} />
              </div>
            }
          />
        </>
      )}
    </SingFrame>
  );
}

function Another({ href }: { href: string }) {
  return (
    <Link
      href={href}
      className='inline-flex h-11 items-center justify-center rounded-xl border border-border-strong px-4 text-[15px] font-semibold text-text hover:bg-surface-2'>
      {backText(href)}
    </Link>
  );
}
