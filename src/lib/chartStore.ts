import type { SupabaseClient } from '@supabase/supabase-js';
import type { SongChart, SongChartVersion } from '../types/index.ts';
import { supabase } from './supabase.ts';

/** Lo que elige quien edita. La versión y la fecha las pone la base. */
export type ChartDraft = Pick<
  SongChart,
  'song_id' | 'body' | 'original_key' | 'source' | 'source_url' | 'reviewed' | 'updated_by'
>;
export type ChartVersion = SongChartVersion & { author: { name: string } | null };

// En los tests se pasa un cliente simulado.
type Client = Pick<SupabaseClient, 'from'>;

/** `null` si la canción no tiene acordes. Si no se pudo leer, falla: no es lo mismo. */
export async function loadChart(songId: string, client: Client = supabase): Promise<SongChart | null> {
  const { data, error } = await client.from('song_charts').select('*').eq('song_id', songId).maybeSingle();
  if (error) throw new Error(`No se pudieron leer los acordes: ${error.message}`);
  return data;
}

/**
 * Guarda solo si nadie guardó después de `expectedVersion`; `null` es «todavía no tenía acordes».
 * Con 'saved', la versión nueva es la siguiente a la esperada, o 1.
 */
export async function saveChart(
  chart: ChartDraft,
  expectedVersion: number | null,
  client: Client = supabase,
): Promise<'saved' | 'conflict' | 'error'> {
  const { song_id, body, original_key, source, source_url, reviewed, updated_by } = chart;
  const row = { body, original_key, source, source_url, reviewed, updated_by };

  if (expectedVersion === null) {
    const { error } = await client.from('song_charts').insert({ song_id, ...row });
    if (!error) return 'saved';
    return error.code === '23505' ? 'conflict' : 'error'; // clave repetida: alguien los cargó antes
  }

  const { data, error } = await client
    .from('song_charts')
    .update(row)
    .eq('song_id', song_id)
    .eq('version', expectedVersion)
    .select('song_id');
  if (error) return 'error';
  return data?.length ? 'saved' : 'conflict';
}

/** Las anteriores, de la más nueva a la más vieja. */
export async function loadVersions(songId: string, client: Client = supabase): Promise<ChartVersion[]> {
  const { data, error } = await client
    .from('song_chart_versions')
    .select('*, author:profiles(name)')
    .eq('song_id', songId)
    .order('version', { ascending: false });
  if (error) throw new Error(`No se pudieron leer las versiones: ${error.message}`);
  return (data ?? []) as unknown as ChartVersion[];
}

/** Canciones que ya tienen acordes. `null` si no se sabe: sin red, o con la tabla todavía sin crear. */
export async function loadChartedSongs(client: Client = supabase): Promise<Set<string> | null> {
  const { data, error } = await client.from('song_charts').select('song_id');
  return error ? null : new Set((data ?? []).map((row) => row.song_id as string));
}

export async function loadAuthorName(profileId: string | null, client: Client = supabase): Promise<string | null> {
  if (!profileId) return null;
  const { data } = await client.from('profiles').select('name').eq('id', profileId).maybeSingle();
  return data?.name ?? null;
}
