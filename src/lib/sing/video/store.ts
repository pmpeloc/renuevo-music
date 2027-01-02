import type { SupabaseClient } from '@supabase/supabase-js';
import type { MusicalKey } from '../../../types/index.ts';
import { supabase } from '../../supabase.ts';

/**
 * Las pistas de una canción. `name`: con qué nombre queda guardada en el celular; la dirección cambia cada vez. `key`: el tono en que está
 * grabada. `grid`: en qué segundo del video cae cada compás del arreglo. `signature`: con qué acordes, orden y tiempos se midió (`printOf`). `wave`: el volumen
 * de cada segundo del video, de 0 a 100, si se midió.
 */
export type Track = { name: string; url: string; size: number; seconds: number; key: MusicalKey; signature: string; grid: number[]; wave: number[] | null };

// En los tests se pasa un cliente simulado.
type Client = Pick<SupabaseClient, 'from' | 'storage'>;
/** Cuánto vale la dirección, en segundos: un ensayo largo. */
const VALID = 12 * 3600;
/** Lo que se espera a saber si tiene pistas: la canción no se abre más tarde por esto. */
const PATIENCE = 4000;

/** `null` si la canción no tiene pistas o no se pudo leer: queda la versión de teclado, que no las necesita. */
export function loadTrack(songId: string, client: Client = supabase, patience = PATIENCE): Promise<Track | null> {
  return Promise.race([read(songId, client), new Promise<null>((done) => setTimeout(done, patience, null))]);
}

/** Cuáles de estas canciones tienen pistas. Si no se puede saber, ninguna: se tocan como siempre. */
export async function loadTracked(songIds: string[], client: Pick<SupabaseClient, 'from'> = supabase): Promise<Set<string>> {
  if (!songIds.length) return new Set();
  const { data } = await client.from('song_stems').select('song_id').in('song_id', songIds);
  return new Set((data ?? []).map(({ song_id }) => song_id as string));
}

async function read(songId: string, client: Client): Promise<Track | null> {
  const { data, error } = await client.from('song_stems').select('*').eq('song_id', songId).maybeSingle();
  if (error || !data || !Array.isArray(data.grid) || data.grid.length < 2) return null;
  const { path, size, seconds, key, signature, grid, wave } = data;
  const signed = await client.storage.from('pistas').createSignedUrl(path, VALID);
  if (!signed.data) return null;
  return { name: path, url: signed.data.signedUrl, size, seconds: Number(seconds), key, signature, grid, wave: Array.isArray(wave) && wave.length > 0 && wave.every(Number.isFinite) ? wave : null };
}
