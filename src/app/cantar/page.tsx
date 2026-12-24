'use client';
import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import SingFrame, { SingLoading } from '@/components/sing/SingFrame';
import SingSong from '@/components/sing/SingSong';
import SongPicker from '@/components/sing/SongPicker';
import { useActiveProfile } from '@/hooks/useActiveProfile';

const loading = (
  <SingFrame>
    <SingLoading />
  </SingFrame>
);

// useSearchParams necesita un Suspense para que la página se pueda prerenderizar.
export default function CantarPage() {
  return (
    <Suspense fallback={loading}>
      <Cantar />
    </Suspense>
  );
}

function Cantar() {
  const params = useSearchParams();
  const { profile } = useActiveProfile();
  if (!profile) return loading;

  const songId = params.get('cancion');
  return songId ? (
    <SingSong key={songId} songId={songId} asked={params.get('tono')} profileId={profile.id} />
  ) : (
    <SongPicker profileId={profile.id} />
  );
}
