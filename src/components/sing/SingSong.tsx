'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Mic, RotateCw } from 'lucide-react';
import Button from '@/components/ui/Button';
import EmptyState from '@/components/ui/EmptyState';
import { parseChart, type Chart } from '@/lib/chart';
import { editHref } from '@/lib/chartLinks';
import { loadChart } from '@/lib/chartStore';
import { resolveRoute } from '@/lib/route';
import { arrange } from '@/lib/sing/arrange';
import { openingKey } from '@/lib/sing/choose';
import { loadMyKey, loadNextTime, type NextTime } from '@/lib/singStore';
import { supabase } from '@/lib/supabase';
import { loadTempo } from '@/lib/tempoStore';
import { toLocalDateKey } from '@/lib/utils';
import type { MusicalKey, Profile } from '@/types';
import SingFrame, { SingLoading } from './SingFrame';
import type { SongInfo } from './SongSource';
import SingScreen, { type SavedTempo } from './SingScreen';

type SingSongProps = {
  songId: string;
  /** El tono que viene en la dirección. */
  asked: string | null;
  profile: Profile;
  /** Empieza cantando, para sacar el tono. */
  finding?: boolean;
  /** La lista de donde vino. */
  backHref?: string;
};

type Loaded =
  | {
      /** Sin acordes, o con pocos, el piano no la puede acompañar. */
      status: 'ready' | 'no-chart' | 'short-chart';
      song: SongInfo;
      chart: Chart;
      original: MusicalKey;
      opening: MusicalKey;
      last: MusicalKey | null;
      keyFailed: boolean;
      next: NextTime | null;
      tempo: SavedTempo;
    }
  | { status: 'no-song' }
  | { status: 'error' };

/** `null` si no se pudo leer. */
const orNull = <T,>(promise: Promise<T>) => promise.then((value) => ({ value }), () => null);

async function load({ songId, asked, profileId }: Pick<SingSongProps, 'songId' | 'asked'> & { profileId: string }): Promise<Loaded> {
  const [song, row, tempo, service, last] = await Promise.all([
    supabase.from('songs').select('title, artist, youtube_url').eq('id', songId).maybeSingle(),
    loadChart(songId),
    // Sin los tiempos guardados la canción se canta igual.
    loadTempo(songId).catch((): SavedTempo => 'failed'),
    orNull(loadNextTime(songId, profileId, toLocalDateKey(new Date()))),
    orNull(loadMyKey(profileId, songId)),
  ]);
  if (song.error) return { status: 'error' };
  if (!song.data) return { status: 'no-song' };
  const { title, artist, youtube_url: youtubeUrl } = song.data;
  const info = { id: songId, title, artist, youtubeUrl };
  const next = service?.value ?? null;
  if (!row) {
    // Sin acordes no se sabe el original: hasta que cante, el tono no se ve.
    const opening = next?.key ?? last?.value ?? 'C';
    return { status: 'no-chart', song: info, chart: { sections: [], route: [] }, original: opening, opening, last: last?.value ?? null, keyFailed: false, next, tempo };
  }

  const { chart } = parseChart(row.body);
  const original = row.original_key;
  const status = arrange(chart, original, resolveRoute(chart, null), null) ? 'ready' : 'short-chart';
  const opening = openingKey({ asked, next: next?.key ?? null, last: last?.value ?? null, original });
  const chosen = openingKey({ asked, next: null, last: null, original }) === asked;
  return { status, song: info, chart, original, opening, last: last?.value ?? null, keyFailed: !chosen && (!service || !last), next, tempo };
}

export default function SingSong(props: SingSongProps) {
  const { songId, asked, profile, finding = false, backHref = '/cantar' } = props;
  const profileId = profile.id;
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [singing, setSinging] = useState(finding);

  useEffect(() => {
    let cancelled = false;
    load({ songId, asked, profileId })
      .catch((): Loaded => ({ status: 'error' }))
      .then((result) => {
        if (!cancelled) setLoaded(result);
      });
    return () => {
      cancelled = true;
    };
  }, [songId, asked, profileId, attempt]);

  if (loaded && 'song' in loaded && (loaded.status === 'ready' || singing)) {
    const { song, chart, original, opening, last, keyFailed, next, tempo } = loaded;
    return (
      <SingScreen
        song={song}
        chart={chart}
        original={original}
        opening={opening}
        last={last}
        keyFailed={keyFailed}
        next={next}
        tempo={tempo}
        profile={profile}
        finding={singing}
        backHref={backHref}
      />
    );
  }

  return (
    <SingFrame title={loaded && 'song' in loaded ? loaded.song.title : ''} backHref={backHref}>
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
                  href={editHref({ songId })}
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
      Elegir otra canción
    </Link>
  );
}
