import type { SupabaseClient } from '@supabase/supabase-js';
import type { MusicalKey, SongAnswer, SongMelody } from '../types/index.ts';
import { learnedLimits, strongKeyOf, usualKeys, type Answer, type Melody, type StrongKey } from './sing/congregation.ts';
import { supabase } from './supabase.ts';
import type { VoiceRange } from './voice/advice.ts';
import { rangeOf } from './voiceStore.ts';

// En los tests se pasa un cliente simulado.
type Client = Pick<SupabaseClient, 'from'>;

/** Con cuántas filas alcanza, de las más nuevas: la congregación y la banda van cambiando. */
const LATEST = 500;

type Known = Omit<Melody, 'notes'>;

function rows<T>({ data, error }: { data: unknown; error: { message: string } | null }): T[] {
  if (error) throw new Error(`No se pudo leer para recomendar un tono: ${error.message}`);
  return (data ?? []) as T[];
}

const loadAnswers = async (client: Client) =>
  rows<Answer>(await client.from('song_answers').select('song_id, key, answer, side').order('answered_at', { ascending: false }).limit(LATEST));

const loadKnown = async (client: Client) =>
  new Map(rows<Known & { song_id: string }>(await client.from('song_melodies').select('song_id, key, low, high')).map(({ song_id, ...melody }) => [song_id, melody]));

/** Todo lo que hace falta para recomendar un tono. */
export type KeyFacts = {
  melody: Melody | null;
  limits: VoiceRange;
  team: MusicalKey[];
  voice: VoiceRange | null;
  strong: StrongKey | null;
};

/** Falla si no se puede leer lo de la gente, por ejemplo sin la migración: ahí no se recomienda nada. Solo lee. */
export async function loadKeyFacts(songId: string, leaderId: string | null, client: Client = supabase): Promise<KeyFacts> {
  const [melody, answers, known, used, leader] = await Promise.all([
    client.from('song_melodies').select('key, low, high, notes').eq('song_id', songId).maybeSingle(),
    loadAnswers(client),
    loadKnown(client),
    client.from('service_songs').select('key').not('key', 'is', null).order('created_at', { ascending: false }).limit(LATEST),
    leaderId ? client.from('profiles').select('voice_low, voice_high').eq('id', leaderId).maybeSingle() : null,
  ]);
  if (melody.error) throw new Error(`No se pudo leer la melodía: ${melody.error.message}`);
  return {
    melody: melody.data as Melody | null,
    limits: learnedLimits(answers, known),
    // Sin estos dos se recomienda igual: solo cambian los empates y lo que se dice de su voz.
    team: usualKeys(((used.data ?? []) as { key: MusicalKey | null }[]).map(({ key }) => key)),
    voice: rangeOf(leader?.data),
    strong: strongKeyOf(songId, answers),
  };
}

/** Hasta dónde llega la congregación con lo que contaron hasta ahora. Falla si no se puede leer. */
export async function loadLimits(client: Client = supabase): Promise<VoiceRange> {
  const [answers, known] = await Promise.all([loadAnswers(client), loadKnown(client)]);
  return learnedLimits(answers, known);
}

type NewMelody = Pick<SongMelody, 'song_id' | 'key' | 'low' | 'high' | 'notes' | 'source'>;

/** Para todos: reemplaza a la que había. Los campos van uno por uno para que del audio no salga nada. */
export async function saveMelody({ song_id, key, low, high, notes, source }: NewMelody, profileId: string, client: Client = supabase): Promise<boolean> {
  const { error } = await client
    .from('song_melodies')
    .upsert({ song_id, key, low, high, notes, source, updated_by: profileId, updated_at: new Date().toISOString() }, { onConflict: 'song_id' });
  return !error;
}

/** Lo que contaron de esas canciones de un servicio, por `service_songs.id`. Falla si no se puede leer. */
export async function loadServiceAnswers(itemIds: string[], client: Client = supabase): Promise<Map<string, SongAnswer>> {
  const found = rows<SongAnswer>(await client.from('song_answers').select('*').in('service_song_id', itemIds));
  return new Map(found.map((row) => [row.service_song_id, row]));
}

export type NewAnswer = Pick<SongAnswer, 'service_song_id' | 'song_id' | 'key' | 'answer' | 'side'>;

export async function saveAnswer({ service_song_id, song_id, key, answer, side }: NewAnswer, profileId: string, client: Client = supabase): Promise<boolean> {
  const { error } = await client
    .from('song_answers')
    .upsert({ service_song_id, song_id, key, answer, side, answered_by: profileId, answered_at: new Date().toISOString() }, { onConflict: 'service_song_id' });
  return !error;
}

/** Se tocó sin querer: queda como si nadie hubiera contestado. */
export async function clearAnswer(itemId: string, client: Client = supabase): Promise<boolean> {
  const { error } = await client.from('song_answers').delete().eq('service_song_id', itemId);
  return !error;
}

/** Las canciones que más se usan, y cuáles todavía no tienen melodía. */
export type Learning = { most: number; known: number; missing: { id: string; title: string }[] };

/** Por dónde empezar: con estas se cubre casi todo lo que se canta. */
export const FIRST_SONGS = 20;

/** Falla si no se puede leer. Solo lee. */
export async function loadLearning(client: Client = supabase): Promise<Learning> {
  type Used = { song_id: string; song: { title: string } | null };
  const [used, known] = await Promise.all([
    client.from('service_songs').select('song_id, song:songs(title)').order('created_at', { ascending: false }).limit(LATEST),
    loadKnown(client),
  ]);
  const count = new Map<string, { id: string; title: string; times: number }>();
  for (const { song_id: id, song } of rows<Used>(used)) {
    if (!song) continue;
    const row = count.get(id) ?? { id, title: song.title, times: 0 };
    row.times++;
    count.set(id, row);
  }
  const most = [...count.values()].sort((a, b) => b.times - a.times || a.title.localeCompare(b.title)).slice(0, FIRST_SONGS);
  const missing = most.filter(({ id }) => !known.has(id)).map(({ id, title }) => ({ id, title }));
  return { most: most.length, known: most.length - missing.length, missing };
}
