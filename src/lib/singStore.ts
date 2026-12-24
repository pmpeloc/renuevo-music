import type { SupabaseClient } from '@supabase/supabase-js';
import type { MusicalKey } from '../types/index.ts';
import { upcomingSongs, type SongRow, type UpcomingSong } from './sing/choose.ts';
import { supabase } from './supabase.ts';

// En los tests se pasa un cliente simulado.
type Client = Pick<SupabaseClient, 'from'>;

/** Las canciones que tiene cargadas esa persona en sus servicios, desde hoy. Solo lee. */
export async function loadMySongs(profileId: string, todayKey: string, client: Client = supabase): Promise<UpcomingSong[]> {
  const { data, error } = await client
    .from('service_songs')
    .select('key, order_index, song:songs(*), service:services!inner(date, type)')
    .eq('profile_id', profileId)
    .gte('service.date', todayKey);
  if (error) throw new Error(`No se pudieron leer las canciones: ${error.message}`);
  return upcomingSongs(data as unknown as SongRow[], todayKey);
}

/** El último tono que usó esa persona en esa canción. Solo lee. */
export async function loadMyKey(profileId: string, songId: string, client: Client = supabase): Promise<MusicalKey | null> {
  const { data, error } = await client
    .from('song_key_history')
    .select('key')
    .eq('profile_id', profileId)
    .eq('song_id', songId)
    .maybeSingle();
  if (error) throw new Error(`No se pudo leer el tono: ${error.message}`);
  return data?.key ?? null;
}
