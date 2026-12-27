import type { SupabaseClient } from '@supabase/supabase-js';
import type { MusicalKey, ServiceType } from '../types/index.ts';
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

/** Una canción en un servicio. `mine`: la dirige esta persona, y es quien confirma el tono. */
export type NextTime = { id: string; key: MusicalKey | null; date: string; mine: boolean; service: { id: string; type: ServiceType } };

const TIME = 'id, key, profile_id, service:services!inner(id, date, type)';
type TimeRow = { id: string; key: MusicalKey | null; profile_id: string; service: { id: string; date: string; type: ServiceType } };
const timeOf = ({ id, key, profile_id, service }: TimeRow, profileId: string): NextTime => ({
  id,
  key,
  date: service.date,
  mine: profile_id === profileId,
  service: { id: service.id, type: service.type },
});

/** La canción en el servicio desde donde se abrió (`service_songs.id`), aunque ya haya pasado. `null` si la sacaron. Solo lee. */
export async function loadTimeInService(itemId: string, songId: string, profileId: string, client: Client = supabase): Promise<NextTime | null> {
  const { data, error } = await client.from('service_songs').select(TIME).eq('id', itemId).eq('song_id', songId).maybeSingle();
  if (error) throw new Error(`No se pudo leer el servicio: ${error.message}`);
  return data && timeOf(data as unknown as TimeRow, profileId);
}

/** Dónde se canta la próxima vez, desde hoy. Primero las que dirige esta persona. Solo lee. */
export async function loadNextTime(songId: string, profileId: string, todayKey: string, client: Client = supabase): Promise<NextTime | null> {
  const { data, error } = await client
    .from('service_songs')
    .select(TIME)
    .eq('song_id', songId)
    .gte('service.date', todayKey);
  if (error) throw new Error(`No se pudieron leer los servicios: ${error.message}`);
  return (
    (data as unknown as TimeRow[])
      .map((row) => timeOf(row, profileId))
      .sort((a, b) => Number(b.mine) - Number(a.mine) || a.date.localeCompare(b.date) || a.id.localeCompare(b.id))[0] ?? null
  );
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
