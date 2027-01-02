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

const sinceRoles = (today: string) => toLocalDateKey(addDays(new Date(`${today}T12:00:00`), -ROLE_DAYS));

const rolesQuery = (profileId: string, today: string, client: Client) =>
  client.from('service_members').select('role, service:services!inner(date)').eq('profile_id', profileId).gte('service.date', sinceRoles(today));

/** Los roles que tuvo en los últimos `ROLE_DAYS` días o va a tener. Falla si no se pudo leer. */
export const loadRoles = async (profileId: string, today: string, client: Client = supabase): Promise<MemberRole[]> =>
  rows<{ role: MemberRole }>(await rolesQuery(profileId, today, client)).map(({ role }) => role);

/** Todo lo que hace falta para saber qué le falta completar. Falla si algo no se pudo leer: no es lo mismo que «le falta». */
export async function loadFacts(profile: Profile, today: string, client: Client = supabase): Promise<Facts> {
  const [devices, members, listed, attempts] = await Promise.all([
    client.from('push_subscriptions').select('id').eq('profile_id', profile.id).limit(1),
    rolesQuery(profile.id, today, client),
    client.from('service_songs').select('song_id, song:songs(title)').eq('profile_id', profile.id),
    client.from('key_attempts').select('song_id, clear').eq('profile_id', profile.id).in('status', ['listened', 'sung']),
  ]);

  const songs = new Map<string, { title: string; times: number }>();
  for (const { song_id, song } of rows<{ song_id: string; song: { title: string } | null }>(listed)) {
    songs.set(song_id, { title: song?.title ?? 'Sin título', times: (songs.get(song_id)?.times ?? 0) + 1 });
  }
  // Con un solo intento dudoso ya cumplió: cantarla de nuevo no se lo saca.
  const doubted = new Map<string, boolean>();
  for (const { song_id, clear } of rows<Pick<KeyAttempt, 'song_id' | 'clear'>>(attempts)) {
    doubted.set(song_id, Boolean(doubted.get(song_id) || !clear));
  }

  const ids = [...songs.keys()];
  const [charts, melodies] = ids.length
    ? await Promise.all([loadCharts(ids, new Map(), client), client.from('song_melodies').select('song_id, updated_by').in('song_id', ids)])
    : [new Map<string, SongChart>(), { data: [], error: null }];
  // De quién es la melodía de cada canción.
  const saved = new Map(rows<{ song_id: string; updated_by: string | null }>(melodies).map(({ song_id, updated_by }) => [song_id, updated_by]));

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
        // Si guardó la melodía, la cantó, aunque un corte no haya dejado anotar el intento.
        sung: doubted.has(id) || saved.get(id) === profile.id,
        unsure: doubted.get(id) ?? false,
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

/** Cuando los avisos se activan de nuevo, lo que confirmó antes ya no vale. */
export async function unconfirmPush(profileId: string, client: Client = supabase): Promise<boolean> {
  const { error } = await client.from('profiles').update({ push_confirmed_at: null }).eq('id', profileId);
  return !error;
}
