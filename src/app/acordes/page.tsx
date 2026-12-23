'use client';
import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { RotateCw } from 'lucide-react';
import AppShell from '@/components/AppShell';
import ChartEditor from '@/components/chart/ChartEditor';
import LaCuerdaPicker from '@/components/chart/LaCuerdaPicker';
import Button from '@/components/ui/Button';
import EmptyState from '@/components/ui/EmptyState';
import Skeleton from '@/components/ui/Skeleton';
import { loadChart } from '@/lib/chartStore';
import { supabase } from '@/lib/supabase';
import type { Song, SongChart } from '@/types';

type Loaded = { song: Song; chart: SongChart | null } | 'missing' | 'error';

// useSearchParams necesita un Suspense para que la página se pueda prerenderizar.
export default function AcordesPage() {
  return (
    <AppShell>
      <Suspense fallback={<Loading />}>
        <AcordesScreen />
      </Suspense>
    </AppShell>
  );
}

function AcordesScreen() {
  const params = useSearchParams();
  const songId = params.get('cancion');
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!songId) return;
    let cancelled = false;
    Promise.all([supabase.from('songs').select('*').eq('id', songId).maybeSingle(), loadChart(songId)]).then(
      ([{ data: song, error }, chart]) => {
        if (!cancelled) setLoaded(error ? 'error' : song ? { song, chart } : 'missing');
      },
      () => {
        if (!cancelled) setLoaded('error');
      },
    );
    return () => {
      cancelled = true;
    };
  }, [songId, attempt]);

  function reload() {
    setLoaded(null);
    setAttempt((n) => n + 1);
  }

  if (!songId || loaded === 'missing') {
    return (
      <EmptyState
        title='No encontramos esa canción'
        description='Puede que la hayan borrado del catálogo.'
        action={
          <Link
            href='/canciones'
            className='inline-flex h-11 items-center justify-center rounded-xl bg-button px-4 text-[15px] font-semibold text-white hover:brightness-110'>
            Ir a Canciones
          </Link>
        }
      />
    );
  }
  if (loaded === 'error') {
    return (
      <EmptyState
        title='No se pudo cargar'
        description='Revisá la conexión y probá de nuevo.'
        action={
          <Button variant='primary' icon={RotateCw} onClick={reload}>
            Reintentar
          </Button>
        }
      />
    );
  }
  if (!loaded) return <Loading />;
  return (
    <ChartEditor
      key={songId}
      song={loaded.song}
      initial={loaded.chart}
      place={{ songId, serviceId: params.get('servicio'), itemId: params.get('item') }}
      suggestions={!loaded.chart && <LaCuerdaPicker song={loaded.song} onSaved={reload} />}
    />
  );
}

function Loading() {
  return (
    <div
      role='status'
      aria-label='Cargando acordes'
      className='mx-auto flex max-w-[1200px] flex-col gap-4 px-4 pt-4 pb-8 lg:px-8 lg:pt-8'>
      <Skeleton className='h-16 rounded-[14px]' />
      <Skeleton className='h-11 rounded-[14px]' />
      <Skeleton className='h-80 rounded-[14px]' />
    </div>
  );
}
