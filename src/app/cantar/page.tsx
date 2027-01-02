'use client';
import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import Multitrack from '@/components/sing/Multitrack';
import SingFrame, { SingLoading } from '@/components/sing/SingFrame';
import SingSong from '@/components/sing/SingSong';
import SongPicker from '@/components/sing/SongPicker';
import { useActiveProfile } from '@/hooks/useActiveProfile';

const loading = (backHref?: string) => (
  <SingFrame backHref={backHref}>
    <SingLoading />
  </SingFrame>
);

// useSearchParams necesita un Suspense para que la página se pueda prerenderizar.
export default function CantarPage() {
  return (
    <Suspense fallback={loading()}>
      <Cantar />
    </Suspense>
  );
}

function Cantar() {
  const params = useSearchParams();
  const { profile } = useActiveProfile();
  const songId = params.get('cancion');
  const serviceId = params.get('servicio');
  const itemId = params.get('item');
  // Desde la lista de un servicio, vuelve a esa lista.
  const from = serviceId && itemId ? { serviceId, itemId } : null;
  const backHref = from ? `/service/${encodeURIComponent(from.serviceId)}` : undefined;
  if (!profile) return loading(backHref);

  if (songId && backHref && from && params.get('modo') === 'multitrack') return <Multitrack songId={songId} from={from} profile={profile} backHref={backHref} />;
  return songId ? (
    <SingSong key={songId} songId={songId} asked={params.get('tono')} profile={profile} from={from} backHref={backHref} />
  ) : (
    <SongPicker profileId={profile.id} />
  );
}
