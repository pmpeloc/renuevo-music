import type { SupabaseClient } from '@supabase/supabase-js';
import type { KeyAttempt, MemberRole, Profile, SongChart } from '../types/index.ts';
import { parseChart } from './chart.ts';
import { loadCharts } from './chartStore.ts';
import { ROLE_DAYS, type DirectedSong, type Facts } from './registration.ts';
import { resolveRoute } from './route.ts';
import { arrange } from './sing/arrange.ts';
import { supabase } from './supabase.ts';
import { addDays, toLocalDateKey } from './utils.ts';

// En los tests se pasa un cliente simulado.
type Client = Pick<SupabaseClient, 'from'>;

function rows<T>({ data, error }: { data: unknown; error: { message: string } | null }): T[] {
  if (error) throw new Error(`No se pudo leer lo que falta completar: ${error.message}`);
  return (data ?? []) as T[];
}

/** Lo mismo que pide Modo ensayo para abrir una canción. */
function isSingable({ body, original_key }: SongChart): boolean {
  const { chart } = parseChart(body);
  return Boolean(arrange(chart, original_key, resolveRoute(chart, null), null));
}

/** Todo lo que hace falta para saber qué le falta completar. Falla si algo no se pudo leer: no es lo mismo que «le falta». */
export async function loadFacts(profile: Profile, today: string, client: Client = supabase): Promise<Facts> {
  const since = toLocalDateKey(addDays(new Date(`${today}T12:00:00`), -ROLE_DAYS));
  const [devices, members, listed, attempts] = await Promise.all([
    client.from('push_subscriptions').select('id').eq('profile_id', profile.id).limit(1),
    client.from('service_members').select('role, service:services!inner(date)').eq('profile_id', profile.id).gte('service.date', since),
    client.from('service_songs').select('song_id, song:songs(title)').eq('profile_id', profile.id),
    client.from('key_attempts').select('song_id, clear, real_key').eq('profile_id', profile.id).in('status', ['listened', 'sung']),
  ]);

  const songs = new Map<string, { title: string; times: number }>();
  for (const { song_id, song } of rows<{ song_id: string; song: { title: string } | null }>(listed)) {
    songs.set(song_id, { title: song?.title ?? 'Sin título', times: (songs.get(song_id)?.times ?? 0) + 1 });
  }
  // Con un solo intento claro ya se le ofreció guardar la melodía.
  const sung = new Map<string, boolean>();
  for (const { song_id, clear, real_key } of rows<Pick<KeyAttempt, 'song_id' | 'clear' | 'real_key'>>(attempts)) {
    sung.set(song_id, Boolean(sung.get(song_id) || clear || real_key));
  }

  const ids = [...songs.keys()];
  const [charts, melodies] = ids.length
    ? await Promise.all([loadCharts(ids, new Map(), client), client.from('song_melodies').select('song_id').in('song_id', ids)])
    : [new Map<string, SongChart>(), { data: [], error: null }];
  const saved = new Set(rows<{ song_id: string }>(melodies).map(({ song_id }) => song_id));

  return {
    profile,
    subscribed: rows(devices).length > 0,
    roles: rows<{ role: MemberRole }>(members).map(({ role }) => role),
    songs: ids.map((id): DirectedSong => {
      const chart = charts.get(id);
      return {
        id,
        ...songs.get(id)!,
        singable: Boolean(chart && isSingable(chart)),
        sung: sung.has(id),
        unsure: sung.get(id) === false,
        melody: saved.has(id),
      };
    }),
  };
}

/** Dijo que le llegó el aviso de prueba. */
export async function confirmPush(profileId: string, client: Client = supabase): Promise<boolean> {
  const { error } = await client.from('profiles').update({ push_confirmed_at: new Date().toISOString() }).eq('id', profileId);
  return !error;
}
