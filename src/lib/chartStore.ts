import type { SupabaseClient } from '@supabase/supabase-js';
import type { Song, SongChart, SongChartVersion } from '../types/index.ts';
import type { ChartStatus } from './completion.ts';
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

/** «Está bien»: guarda lo mismo como revisado, si nadie guardó otra cosa después. Con 'saved', `chart` es lo que quedó. */
export async function markReviewed<T extends ChartDraft & { version: number }>(
  chart: T,
  profileId: string | null,
  client: Client = supabase,
): Promise<{ result: 'saved' | 'conflict' | 'error'; chart: T }> {
  const reviewed = { ...chart, reviewed: true, updated_by: profileId };
  const result = await saveChart(reviewed, chart.version, client);
  return { result, chart: result === 'saved' ? { ...reviewed, version: chart.version + 1 } : chart };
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

/** Los acordes de esas canciones. De los que ya se tienen, solo baja los que cambiaron. */
export async function loadCharts(
  songIds: string[],
  known: Map<string, SongChart> = new Map(),
  client: Client = supabase,
): Promise<Map<string, SongChart>> {
  const read = async (columns: string, ids: string[]) => {
    const { data, error } = await client.from('song_charts').select(columns).in('song_id', ids);
    if (error) throw new Error(`No se pudieron leer los acordes: ${error.message}`);
    return (data ?? []) as unknown as SongChart[];
  };
  if (!songIds.length) return new Map();
  if (!known.size) return new Map((await read('*', songIds)).map((chart) => [chart.song_id, chart]));

  const versions = await read('song_id, version', songIds);
  const changed = versions.filter(({ song_id, version }) => known.get(song_id)?.version !== version);
  const fresh = changed.length ? await read('*', changed.map(({ song_id }) => song_id)) : [];
  const charts = new Map([...known, ...fresh.map((chart) => [chart.song_id, chart] as const)]);
  const alive = new Set(versions.map(({ song_id }) => song_id));
  return new Map([...charts].filter(([songId]) => alive.has(songId)));
}

/** Canciones que ya tienen acordes. `null` si no se sabe: sin red, o con la tabla todavía sin crear. */
export async function loadChartedSongs(client: Client = supabase): Promise<Set<string> | null> {
  const { data, error } = await client.from('song_charts').select('song_id');
  return error ? null : new Set((data ?? []).map((row) => row.song_id as string));
}

/** De dónde es lo de cada canción y si alguien lo revisó, con cuántas veces se usó cada una. */
export async function loadCompletion(
  client: Client = supabase,
): Promise<{ songs: Song[]; uses: Map<string, number>; charts: Map<string, ChartStatus> }> {
  const [songs, usages, charts] = await Promise.all([
    client.from('songs').select('*').order('title'),
    client.from('service_songs').select('song_id'),
    client.from('song_charts').select('song_id, source, reviewed'),
  ]);
  const error = songs.error ?? usages.error ?? charts.error;
  if (error) throw new Error(`No se pudo leer el catálogo: ${error.message}`);
  const uses = new Map<string, number>();
  for (const { song_id } of usages.data ?? []) uses.set(song_id, (uses.get(song_id) ?? 0) + 1);
  return { songs: songs.data ?? [], uses, charts: new Map((charts.data ?? []).map((chart) => [chart.song_id, chart])) };
}

export async function loadAuthorName(profileId: string | null, client: Client = supabase): Promise<string | null> {
  if (!profileId) return null;
  const { data } = await client.from('profiles').select('name').eq('id', profileId).maybeSingle();
  return data?.name ?? null;
}
