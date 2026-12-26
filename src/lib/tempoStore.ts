import type { SupabaseClient } from '@supabase/supabase-js';
import type { SongTempo } from '../types/index.ts';
import type { Rhythm } from './sing/arrange.ts';
import { supabase } from './supabase.ts';

// En los tests se pasa un cliente simulado.
type Client = Pick<SupabaseClient, 'from'>;

/** `null` si nadie cargó nada de esa canción. Si no se pudo leer, falla: no es lo mismo. */
export async function loadTempo(songId: string, client: Client = supabase): Promise<SongTempo | null> {
  const { data, error } = await client.from('song_tempo').select('*').eq('song_id', songId).maybeSingle();
  if (error) throw new Error(`No se pudo leer el tempo: ${error.message}`);
  return data;
}

/** Guarda para todos. Lo que no viene en `change` queda como estaba. */
export async function saveTempo(
  songId: string,
  change: Partial<Pick<SongTempo, 'bpm' | 'timing'>>,
  profileId: string | null,
  client: Client = supabase,
): Promise<boolean> {
  // Al guardar encima de una fila que ya existe, solo cambian las columnas que van acá.
  const { error } = await client.from('song_tempo').upsert(
    {
      song_id: songId,
      ...(change.bpm === undefined ? {} : { bpm: change.bpm }),
      ...(change.timing === undefined ? {} : { timing: change.timing }),
      updated_by: profileId,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'song_id' },
  );
  return !error;
}

/**
 * El ritmo de la percusión, para todos. Los tiempos van en la misma columna y se guardan enteros: se leen de nuevo justo antes, para no
 * pisar lo que otra persona corrigió recién.
 */
export async function saveRhythm(songId: string, signature: string, rhythm: Rhythm, profileId: string | null, client: Client = supabase): Promise<boolean> {
  try {
    const timing = (await loadTempo(songId, client))?.timing ?? { signature, beats: {} };
    return await saveTempo(songId, { timing: { ...timing, rhythm } }, profileId, client);
  } catch {
    return false;
  }
}

/** «Pista lista», para todos: alguien la cantó con el piano y está bien. No toca el tempo ni los tiempos. */
export async function saveReady(songId: string, ready: boolean, profileId: string | null, client: Client = supabase): Promise<boolean> {
  const { error } = await client
    .from('song_tempo')
    .upsert({ song_id: songId, ready_at: ready ? new Date().toISOString() : null, ready_by: ready ? profileId : null }, { onConflict: 'song_id' });
  return !error;
}

/** Las canciones con la pista lista. Vacío si no se pudo leer: es solo un dato más en la lista. */
export async function loadReadySongs(client: Client = supabase): Promise<Set<string>> {
  const { data } = await client.from('song_tempo').select('song_id').not('ready_at', 'is', null);
  return new Set((data ?? []).map((row) => row.song_id as string));
}
