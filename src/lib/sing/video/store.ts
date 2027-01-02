import type { SupabaseClient } from '@supabase/supabase-js';
import type { MusicalKey } from '../../../types/index.ts';
import { supabase } from '../../supabase.ts';

/**
 * Las pistas de una canción. `name`: con qué nombre queda guardada en el celular; la dirección cambia cada vez. `key`: el tono en que está
 * grabada. `grid`: en qué segundo del video cae cada compás del arreglo. `signature`: los acordes con que se midió.
 */
export type Track = { name: string; url: string; size: number; seconds: number; key: MusicalKey; signature: string; grid: number[] };

// En los tests se pasa un cliente simulado.
type Client = Pick<SupabaseClient, 'from' | 'storage'>;
/** Cuánto vale la dirección, en segundos: un ensayo largo. */
const VALID = 12 * 3600;

/** `null` si la canción no tiene pistas o no se pudo leer: queda la versión de teclado, que no las necesita. */
export async function loadTrack(songId: string, client: Client = supabase): Promise<Track | null> {
  const { data, error } = await client.from('song_stems').select('*').eq('song_id', songId).maybeSingle();
  if (error || !data || !Array.isArray(data.grid) || data.grid.length < 2) return null;
  const { path, size, seconds, key, signature, grid } = data;
  const signed = await client.storage.from('pistas').createSignedUrl(path, VALID);
  if (!signed.data) return null;
  return { name: path, url: signed.data.signedUrl, size, seconds: Number(seconds), key, signature, grid };
}
