'use client';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ChevronRight, RotateCw } from 'lucide-react';
import AppShell from '@/components/AppShell';
import SongSearch from '@/components/songs/SongSearch';
import Button from '@/components/ui/Button';
import KeyChip from '@/components/ui/KeyChip';
import PageHeader from '@/components/ui/PageHeader';
import Skeleton from '@/components/ui/Skeleton';
import { loadChartedSongs } from '@/lib/chartStore';
import type { UpcomingSong } from '@/lib/sing/choose';
import { loadMySongs } from '@/lib/singStore';
import { supabase } from '@/lib/supabase';
import { loadReadySongs } from '@/lib/tempoStore';
import { formatDate, searchSongs, toLocalDateKey } from '@/lib/utils';
import type { Song } from '@/types';

type Loaded = {
  /** `null`: no se pudo leer. */
  mine: UpcomingSong[] | null;
  songs: Song[] | null;
  /** Las que tienen acordes; `null`: no se sabe. */
  charted: Set<string> | null;
  /** Las que alguien ya probó cantando. */
  ready: Set<string>;
};

const LIST = 'overflow-hidden rounded-[18px] border border-border bg-surface';

export default function SongPicker({ profileId }: { profileId: string }) {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [search, setSearch] = useState('');

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [mine, songs, charted, ready] = await Promise.all([
        loadMySongs(profileId, toLocalDateKey(new Date())).catch(() => null),
        supabase.from('songs').select('*').order('title'),
        loadChartedSongs(),
        loadReadySongs().catch(() => new Set<string>()),
      ]);
      if (!cancelled) setLoaded({ mine, songs: songs.error ? null : songs.data, charted, ready });
    })();
    return () => {
      cancelled = true;
    };
  }, [profileId, attempt]);

  const found = useMemo(() => {
    const songs = loaded?.songs ?? [];
    return search.trim() ? searchSongs(songs, search) : songs;
  }, [loaded, search]);

  const missing = (song: Song) => loaded?.charted?.has(song.id) === false;

  function retry() {
    setLoaded(null);
    setAttempt((n) => n + 1);
  }

  return (
    <AppShell>
      <div className='h-full overflow-y-auto'>
        <div className='mx-auto flex max-w-[1200px] flex-col gap-6 px-4 pt-3 pb-8 lg:px-8 lg:pt-8'>
          <PageHeader
            title='Cantar con el piano'
            subtitle='Elegí una canción y encontrá tu tono. En prueba: no cambia nada de tus servicios.'
            back={{ href: '/home', label: 'Inicio' }}
          />

          {!loaded ? (
            <div role='status' aria-label='Cargando canciones' className='flex flex-col gap-2'>
              {Array.from({ length: 5 }, (_, i) => (
                <Skeleton key={i} className='h-[60px] rounded-[14px]' />
              ))}
            </div>
          ) : (
            <>
              {(!loaded.mine || !loaded.songs) && (
                <div
                  role='alert'
                  className='flex items-center justify-between gap-3 rounded-[18px] border border-border bg-surface p-4'>
                  <p className='text-[15px] text-muted'>
                    {loaded.songs ? 'No pudimos cargar tus próximas canciones.' : 'No pudimos cargar las canciones.'}
                  </p>
                  <Button variant='ghost' icon={RotateCw} onClick={retry}>
                    Reintentar
                  </Button>
                </div>
              )}

              {loaded.mine && (
                <section aria-labelledby='proximas-titulo' className='flex flex-col gap-3'>
                  <h2 id='proximas-titulo' className='font-display text-lg font-semibold text-text'>
                    Tus próximas canciones
                  </h2>
                  {loaded.mine.length ? (
                    <ul className={LIST}>
                      {loaded.mine.map(({ song, key, date }) => (
                        <SongLink
                          key={song.id}
                          song={song}
                          detail={formatDate(new Date(`${date}T12:00:00`))}
                          musicalKey={key}
                          missing={missing(song)}
                          ready={loaded.ready.has(song.id)}
                        />
                      ))}
                    </ul>
                  ) : (
                    <p className='text-[15px] text-muted'>
                      Todavía no tenés canciones cargadas en los servicios que vienen. Buscá una acá abajo.
                    </p>
                  )}
                </section>
              )}

              {loaded.songs && (
                <section aria-labelledby='todas-titulo' className='flex flex-col gap-3'>
                  <h2 id='todas-titulo' className='font-display text-lg font-semibold text-text'>
                    Todas las canciones
                  </h2>
                  <SongSearch value={search} onChange={setSearch} />
                  {found.length ? (
                    <ul className={LIST}>
                      {found.map((song) => (
                        <SongLink key={song.id} song={song} detail={song.artist || 'Sin artista'} missing={missing(song)} ready={loaded.ready.has(song.id)} />
                      ))}
                    </ul>
                  ) : (
                    <p role='status' className='text-[15px] text-muted'>
                      {search.trim() ? `No encontramos canciones con «${search.trim()}».` : 'Todavía no hay canciones.'}
                    </p>
                  )}
                </section>
              )}
            </>
          )}
        </div>
      </div>
    </AppShell>
  );
}

type SongLinkProps = { song: Song; detail: string; musicalKey?: string | null; missing: boolean; ready: boolean };

function SongLink({ song, detail, musicalKey, missing, ready }: SongLinkProps) {
  return (
    <li className='border-t border-border first:border-t-0'>
      <Link
        href={`/cantar?${new URLSearchParams({ cancion: song.id })}`}
        className='flex min-h-[60px] items-center gap-3 px-4 py-2.5 transition-colors hover:bg-surface-2'>
        <span className='flex min-w-0 flex-1 flex-col'>
          <span className='truncate text-[15px] font-semibold text-text'>{song.title}</span>
          <span className='flex min-w-0 gap-1 text-[13px] text-muted'>
            <span className='truncate first-letter:uppercase'>{detail}</span>
            {missing && <span className='shrink-0'>· Sin acordes</span>}
            {ready && !missing && <span className='shrink-0 text-accent-text'>· Pista lista</span>}
          </span>
        </span>
        {musicalKey && <KeyChip value={musicalKey} />}
        <ChevronRight size={20} aria-hidden='true' className='shrink-0 text-muted' />
      </Link>
    </li>
  );
}
