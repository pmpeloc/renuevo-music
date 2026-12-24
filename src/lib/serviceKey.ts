import type { SupabaseClient } from '@supabase/supabase-js';
import type { MusicalKey } from '../types/index.ts';
import { READ_LIMIT } from './liveSongs.ts';
import { supabase } from './supabase.ts';

/** Cambia el tono de una canción en un servicio, para todos. `false`: ya no está en la lista. Sin conexión, falla. */
export async function changeServiceKey(itemId: string, key: MusicalKey, profileId: string, client: Pick<SupabaseClient, 'rpc'> = supabase): Promise<boolean> {
  const { data, error } = await client
    .rpc('change_service_song_key', { p_id: itemId, p_key: key, p_profile: profileId })
    .abortSignal(AbortSignal.timeout(READ_LIMIT));
  if (error) throw error;
  return (data as unknown[]).length > 0;
}

type SenderOptions = {
  send: (key: MusicalKey) => Promise<boolean>;
  /** Cómo salió lo último que se mandó. */
  onResult: (problem: 'gone' | 'failed' | null) => void;
  wait?: number;
};

/** Espera a que se dejen de tocar los botones: al equipo le llega el tono elegido, no cada paso. Manda de a uno, en orden. */
export function createKeySender({ send, onResult, wait = 1000 }: SenderOptions) {
  let next: MusicalKey | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let queue = Promise.resolve();

  function flush(): Promise<void> {
    clearTimeout(timer);
    const key = next;
    next = null;
    if (key)
      queue = queue.then(async () => {
        const problem = await send(key).then((done) => (done ? null : ('gone' as const)), () => 'failed' as const);
        if (next === null) onResult(problem);
      });
    return queue;
  }

  return {
    change(key: MusicalKey) {
      next = key;
      clearTimeout(timer);
      timer = setTimeout(flush, wait);
    },
    /** Al salir: lo que falta mandar va ya. */
    flush,
  };
}
