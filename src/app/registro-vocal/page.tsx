'use client';
import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import AppShell from '@/components/AppShell';
import ChurchVoice from '@/components/sing/ChurchVoice';
import MyVoice from '@/components/sing/MyVoice';
import SingFrame, { SingLoading } from '@/components/sing/SingFrame';
import SingSong from '@/components/sing/SingSong';
import SongList from '@/components/sing/SongList';
import PageHeader from '@/components/ui/PageHeader';
import { useActiveProfile } from '@/hooks/useActiveProfile';

const PATH = '/registro-vocal';
const hrefFor = (songId: string) => `${PATH}?${new URLSearchParams({ cancion: songId })}`;

const loading = (
  <SingFrame backHref={PATH}>
    <SingLoading />
  </SingFrame>
);

// useSearchParams necesita un Suspense para que la página se pueda prerenderizar.
export default function RegistroVocalPage() {
  return (
    <Suspense fallback={loading}>
      <RegistroVocal />
    </Suspense>
  );
}

function RegistroVocal() {
  const params = useSearchParams();
  const { profile } = useActiveProfile();
  if (!profile) return loading;

  // Canta y sigue en Modo ensayo, en el tono que salió.
  const songId = params.get('cancion');
  if (songId) return <SingSong key={songId} songId={songId} asked={null} profile={profile} finding backHref={params.get('desde') === 'perfil' ? '/perfil' : PATH} />;

  return (
    <AppShell>
      <div className='h-full overflow-y-auto'>
        <div className='mx-auto flex max-w-[1200px] flex-col gap-6 px-4 pt-3 pb-8 lg:px-8 lg:pt-8'>
          <PageHeader title='Registro vocal' subtitle='Medí tu voz y sacá tu tono cantando. En prueba: confirmalo antes del ensayo.' />

          <section aria-labelledby='mi-voz-titulo' className='flex flex-col gap-3 rounded-[18px] border border-border bg-surface p-4'>
            <h2 id='mi-voz-titulo' className='font-display text-lg font-semibold text-text'>
              Mi voz
            </h2>
            <MyVoice profile={profile} />
          </section>

          <ChurchVoice hrefFor={hrefFor} />

          <section aria-labelledby='mi-tono-titulo' className='flex flex-col gap-4'>
            <div className='flex flex-col gap-1'>
              <h2 id='mi-tono-titulo' className='font-display text-xl font-semibold text-text'>
                Sacar mi tono
              </h2>
              <p className='text-[15px] text-muted'>Elegí una canción, cantá una estrofa y el coro sin música, y probá el tono con el piano.</p>
            </div>
            <SongList profileId={profile.id} hrefFor={hrefFor} />
          </section>
        </div>
      </div>
    </AppShell>
  );
}
