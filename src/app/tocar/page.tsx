'use client';
import { Suspense, useEffect, useSyncExternalStore } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import PlayScreen, { PlayFrame, PlayLoading } from '@/components/play/PlayScreen';
import { getActiveProfileId } from '@/lib/utils';

const noopSubscribe = () => () => {};

// Sin el menú y con el perfil que recuerda el teléfono: el resto de la app vuelve al inicio cuando falla la red, y en
// plena reunión no puede pasar.
export default function TocarPage() {
  const loading = (
    <PlayFrame>
      <PlayLoading />
    </PlayFrame>
  );
  return (
    <Suspense fallback={loading}>
      <Tocar />
    </Suspense>
  );
}

function Tocar() {
  const router = useRouter();
  const params = useSearchParams();
  // `undefined`: todavía no se puede leer el teléfono.
  const profileId = useSyncExternalStore(noopSubscribe, () => getActiveProfileId(), () => undefined);

  useEffect(() => {
    if (profileId === null) router.replace('/');
  }, [profileId, router]);

  if (!profileId) {
    return (
      <PlayFrame>
        <PlayLoading />
      </PlayFrame>
    );
  }
  const serviceId = params.get('servicio');
  const songId = params.get('cancion');
  return (
    <PlayScreen
      key={serviceId ?? songId} // al pasar de canción dentro del servicio sigue siendo la misma
      profileId={profileId}
      serviceId={serviceId}
      itemId={params.get('item')}
      songId={songId}
    />
  );
}
