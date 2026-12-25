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
