'use client';
import { useEffect, useState } from 'react';
import ConfirmDialog from '@/components/ConfirmDialog';
import { useAir } from '@/hooks/useAir';
import { multitrackHref } from '@/lib/chartLinks';
import { loadSetlist, stepsAt, type Stop } from '@/lib/setlist';
import { firstName } from '@/lib/utils';
import type { Profile } from '@/types';
import FollowScreen from './FollowScreen';
import SingSong from './SingSong';

type MultitrackProps = { songId: string; from: { serviceId: string; itemId: string }; profile: Profile; backHref: string };

/**
 * La banda del video en un servicio. Si otro dispositivo está transmitiendo, esta pantalla lo sigue sin sonido; si no, suena acá y desde
 * acá se puede transmitir.
 */
export default function Multitrack({ songId, from, profile, backHref }: MultitrackProps) {
  const { air, control } = useAir(from.serviceId);
  // Está sonando acá sin transmitir: que otro empiece no lo corta.
  const [solo, setSolo] = useState(false);
  const [taking, setTaking] = useState(false);
  const { live, mine } = air;
  const [list, setList] = useState<Stop[]>([]);
  const { serviceId, itemId } = from;

  // Se relee en cada canción: pudieron cambiar la lista.
  useEffect(() => {
    let cancelled = false;
    loadSetlist(serviceId, profile.id)
      .then((next) => {
        if (!cancelled && next.length) setList(next);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [serviceId, itemId, profile.id]);

  const around = stepsAt(list, itemId);
  const hrefTo = (stop: Stop | null) => stop && multitrackHref({ songId: stop.songId, serviceId, itemId: stop.itemId });
  const step = around
    ? {
        previous: around.previous?.title ?? null,
        next: around.next?.title ?? null,
        hrefs: { previous: hrefTo(around.previous), next: hrefTo(around.next) },
        // Next sigue los cambios de la dirección. Sin recargar: si no, se corta la transmisión.
        onStep(by: 1 | -1) {
          const stop = by < 0 ? around.previous : around.next;
          if (stop) window.history.replaceState(null, '', multitrackHref({ songId: stop.songId, serviceId, itemId: stop.itemId }));
        },
      }
    : undefined;

  if (!live || mine || solo)
    return <SingSong key={`${songId}-${from.itemId}`} songId={songId} asked={null} profile={profile} from={from} backHref={backHref} step={step} multitrack={{ air, control, onSolo: setSolo }} />;

  const other = firstName(live.name) || 'otro dispositivo';
  function take() {
    if (!live) return;
    const { itemId, title, key, bpm } = live;
    const song = { songId: live.songId, itemId, title, key, bpm, playing: false, at: 0, speed: 1, line: null, slide: null };
    control.start(firstName(profile.name), () => song);
    setTaking(false);
    // Next sigue los cambios de la dirección: abre la canción que se estaba siguiendo.
    window.history.replaceState(null, '', multitrackHref({ songId: live.songId, serviceId: from.serviceId, itemId }));
  }

  return (
    <>
      <FollowScreen key={live.itemId} live={live} quiet={air.quiet} me={control.me} profile={profile} backHref={backHref} onTake={() => setTaking(true)} />
      {taking && (
        <ConfirmDialog
          title='¿Transmitir desde acá?'
          description={`Deja de sonar en el dispositivo de ${other}, y todos pasan a seguir este.`}
          cancelLabel='Cancelar'
          confirmLabel='Transmitir'
          pendingLabel='Transmitir'
          pending={false}
          onCancel={() => setTaking(false)}
          onConfirm={take}
        />
      )}
    </>
  );
}
