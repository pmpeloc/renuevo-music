import type { SupabaseClient } from '@supabase/supabase-js';
import type { ServiceMember, ServiceSong } from '../types/index.ts';
import { songsInOrder } from './serviceOrder.ts';
import { loadTracked } from './sing/video/store.ts';
import { supabase } from './supabase.ts';

export type Stop = { itemId: string; songId: string; title: string };

// En los tests se pasa un cliente simulado.
type Client = Pick<SupabaseClient, 'from'>;
type Row = Pick<ServiceSong, 'id' | 'song_id' | 'profile_id' | 'order_index'> & { song: { title: string } | null };

/** Las canciones de un servicio que tienen pistas, en el orden en que se ven. Si no se puede leer, ninguna. */
export async function loadSetlist(serviceId: string, profileId: string, client: Client = supabase): Promise<Stop[]> {
  const [songs, members] = await Promise.all([
    client.from('service_songs').select('id, song_id, profile_id, order_index, song:songs(title)').eq('service_id', serviceId),
    client.from('service_members').select('profile_id, role, created_at').eq('service_id', serviceId),
  ]);
  if (songs.error || members.error) return [];
  const rows = songsInOrder(songs.data as unknown as Row[], members.data as Pick<ServiceMember, 'profile_id' | 'role'>[], profileId);
  const tracked = await loadTracked(rows.map(({ song_id }) => song_id), client);
  return rows.flatMap(({ id, song_id, song }) => (song && tracked.has(song_id) ? [{ itemId: id, songId: song_id, title: song.title }] : []));
}

/** La anterior y la siguiente. `null`: no hay a dónde ir. */
export function stepsAt(list: Stop[], itemId: string): { previous: Stop | null; next: Stop | null } | null {
  const at = list.findIndex((stop) => stop.itemId === itemId);
  return at < 0 || list.length < 2 ? null : { previous: list[at - 1] ?? null, next: list[at + 1] ?? null };
}
