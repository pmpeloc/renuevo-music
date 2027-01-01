import type { SupabaseClient } from '@supabase/supabase-js';
import type { KeyAttempt, Profile } from '../types/index.ts';
import { supabase } from './supabase.ts';
import type { VoiceRange } from './voice/advice.ts';
import { ANALYSIS_VERSION } from './voice/key.ts';
import { noteName, parseNote } from './voice/notes.ts';

// En los tests se pasa un cliente simulado.
type Client = Pick<SupabaseClient, 'from'>;

/** Hasta dónde canta cómoda esa persona, o `null` si no lo midió. */
export function rangeOf(profile: Pick<Profile, 'voice_low' | 'voice_high'> | null | undefined): VoiceRange | null {
  const low = parseNote(profile?.voice_low ?? '');
  const high = parseNote(profile?.voice_high ?? '');
  return low !== null && high !== null && low < high ? { low, high } : null;
}

export async function saveRange(profileId: string, range: VoiceRange, client: Client = supabase): Promise<boolean> {
  const { error } = await client
    .from('profiles')
    .update({ voice_low: noteName(range.low), voice_high: noteName(range.high), voice_measured_at: new Date().toISOString() })
    .eq('id', profileId);
  return !error;
}

export async function clearRange(profileId: string, client: Client = supabase): Promise<boolean> {
  const { error } = await client.from('profiles').update({ voice_low: null, voice_high: null, voice_measured_at: null }).eq('id', profileId);
  return !error;
}

type NewAttempt = Pick<KeyAttempt, 'profile_id' | 'song_id' | 'status' | 'take' | 'hints' | 'options'> & Partial<Pick<KeyAttempt, 'clear'>>;

const cents = (value: number) => Math.round(value * 100) / 100;

/**
 * Devuelve el `id` para completarlo después, o `null` si no se pudo guardar. Nunca falla: es para mejorar la prueba, y quien
 * está cantando no tiene por qué enterarse. Los campos van uno por uno para que del audio no salga nada.
 */
export async function saveAttempt({ profile_id, song_id, status, take, hints, options, clear = null }: NewAttempt, client: Client = supabase): Promise<string | null> {
  const notes = take?.notes.map(({ midi, start, duration }) => ({ midi: cents(midi), start: cents(start), duration: cents(duration) }));
  try {
    const { data, error } = await client
      .from('key_attempts')
      .insert({
        profile_id,
        song_id,
        status,
        take: take && { notes, voiced: cents(take.voiced), tuning: cents(take.tuning), drift: cents(take.drift) },
        hints,
        options,
        clear,
        version: ANALYSIS_VERSION,
      })
      .select('id')
      .single();
    return error ? null : (data.id as string);
  } catch {
    return null;
  }
}

/** De esto depende que le cuente como cantada: si no se pudo anotar, prueba una vez más. */
export async function keepAttempt(attempt: NewAttempt, client: Client = supabase, pause = 3000): Promise<string | null> {
  const id = await saveAttempt(attempt, client);
  if (id !== null) return id;
  await new Promise((resolve) => setTimeout(resolve, pause));
  return saveAttempt(attempt, client);
}

/** Con qué tono terminó cantando, o cuál era el de verdad. */
export async function updateAttempt(
  id: string,
  change: Partial<Pick<KeyAttempt, 'status' | 'used' | 'real_key'>>,
  client: Client = supabase,
): Promise<boolean> {
  try {
    const { error } = await client.from('key_attempts').update(change).eq('id', id);
    return !error;
  } catch {
    return false;
  }
}
