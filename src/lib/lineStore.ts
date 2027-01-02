import type { SupabaseClient } from '@supabase/supabase-js';
import { supabase } from './supabase.ts';
import type { Line } from './voice/line.ts';

// En los tests se pasa un cliente simulado.
type Client = Pick<SupabaseClient, 'from'>;

/** La melodía cantada de la grabación. `null` si no está, no se pudo leer o tarda: el tono se busca igual, como antes. */
export async function loadLine(songId: string, client: Client = supabase, patience = 4000): Promise<Line | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const late = new Promise<null>((resolve) => (timer = setTimeout(() => resolve(null), patience)));
    const answer = await Promise.race([client.from('song_voice_lines').select('line').eq('song_id', songId).maybeSingle(), late]);
    return answer && !answer.error ? ((answer.data?.line as Line | undefined) ?? null) : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
