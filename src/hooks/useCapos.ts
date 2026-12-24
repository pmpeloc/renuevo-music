'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { capoOf, loadCapos, mergeCapos, setCapo, syncCapos } from '@/lib/capo';
import { supabase } from '@/lib/supabase';

/** El capo de cada canción para este perfil: primero el del teléfono, después el del servidor. */
export function useCapos(profileId: string) {
  const [capos, setCapos] = useState(() => loadCapos(profileId));
  // Los envíos van de a uno: si dos se cruzan, podría quedar guardado el más viejo.
  const queue = useRef(Promise.resolve());

  const sync = useCallback(() => {
    queue.current = queue.current.then(() => syncCapos(profileId, supabase)).catch(() => {});
    return queue.current;
  }, [profileId]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      await sync();
      const { data } = await supabase.from('profile_song_capo').select('song_id, capo').eq('profile_id', profileId);
      if (data && !cancelled) setCapos(mergeCapos(profileId, data));
    })();
    return () => {
      cancelled = true;
    };
  }, [profileId, sync]);

  return {
    capoFor: (songId: string) => capoOf(capos, songId),
    changeCapo(songId: string, capo: number) {
      setCapos((current) => ({ ...current, ...setCapo(profileId, songId, capo), [songId]: { capo } }));
      void sync();
    },
  };
}
