import type { SupabaseClient } from '@supabase/supabase-js';
import type { SongCategory } from '../types/index.ts';
import { supabase } from './supabase.ts';
import { extractYoutubeId } from './utils.ts';

export type ListenJob = {
  id: string;
  title: string;
  category: SongCategory | null;
  status: 'waiting' | 'working' | 'done' | 'failed';
  /** Lo que está haciendo la computadora, o por qué no se pudo. */
  step: string | null;
  song_id: string | null;
  created_at: string;
};

// En los tests se pasa un cliente simulado.
type Client = Pick<SupabaseClient, 'from' | 'storage'>;

export const BUCKET = 'escucha';
/** Lo que admite el espacio de los audios. */
export const MAX_BYTES = 50 * 1024 * 1024;
export const MAX_MINUTES = 12;
const COLUMNS = 'id, title, category, status, step, song_id, created_at';

/** El id del video, también de los links de «Compartir», Shorts y vivos. */
export const listenLink = (text: string): string | null =>
  extractYoutubeId(text) ??
  text.match(/youtube\.com\/(?:shorts\/|live\/|watch\?(?:[^#\s]*&)?v=)([\w-]{11})/)?.[1] ??
  null;

/** Un WAV de un canal y 16 bits. */
export function wavOf(samples: Float32Array, rate: number): Blob {
  const view = new DataView(new ArrayBuffer(44 + samples.length * 2));
  const text = (at: number, word: string) => [...word].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  text(0, 'RIFF');
  view.setUint32(4, 36 + samples.length * 2, true);
  text(8, 'WAVEfmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  text(36, 'data');
  view.setUint32(40, samples.length * 2, true);
  samples.forEach((s, i) => view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, s)) * 32767, true));
  return new Blob([view], { type: 'audio/wav' });
}

/** De un video pesado manda solo el sonido. Si el navegador no lo puede leer, falla. */
export async function lightAudio(file: Blob): Promise<Blob> {
  if (file.size <= MAX_BYTES) return file;
  const rate = 32000;
  const audio = await new OfflineAudioContext(1, 1, rate).decodeAudioData(await file.arrayBuffer());
  const mono = new Float32Array(audio.length);
  for (let c = 0; c < audio.numberOfChannels; c++) {
    const channel = audio.getChannelData(c);
    for (let i = 0; i < mono.length; i++) mono[i] += channel[i] / audio.numberOfChannels;
  }
  const wav = wavOf(mono, rate);
  if (wav.size > MAX_BYTES) throw new Error('Dura demasiado');
  return wav;
}

/** Deja el audio o el link en la fila. Si no se pudo, no queda nada a medias. */
export async function sendListen(
  job: { title: string; category: SongCategory; from: Blob | string; profileId: string | null },
  client: Client = supabase,
): Promise<boolean> {
  const link = typeof job.from === 'string';
  const path = link ? null : crypto.randomUUID();
  if (path) {
    const { error } = await client.storage.from(BUCKET).upload(path, job.from as Blob);
    if (error) return false;
  }
  const { error } = await client.from('listen_jobs').insert({
    title: job.title.trim(),
    category: job.category,
    audio_path: path,
    youtube_id: link ? job.from : null,
    created_by: job.profileId,
  });
  if (error && path) await client.storage.from(BUCKET).remove([path]);
  return !error;
}

/** Los últimos pedidos, del más nuevo al más viejo. `null` si no se pudo leer. */
export async function loadListens(client: Client = supabase): Promise<ListenJob[] | null> {
  const { data, error } = await client.from('listen_jobs').select(COLUMNS).order('created_at', { ascending: false }).limit(20);
  return error ? null : ((data ?? []) as ListenJob[]);
}

/** Vuelve a la fila uno que falló y conserva el audio. */
export async function retryListen(id: string, client: Client = supabase): Promise<boolean> {
  const { error } = await client.from('listen_jobs').update({ status: 'waiting', step: null }).eq('id', id).eq('status', 'failed');
  return !error;
}

/** Qué decirle a quien espera. */
export function listenStatus(job: Pick<ListenJob, 'status' | 'step' | 'created_at'>, now: number): string {
  if (job.status === 'done') return 'Lista para corregir';
  if (job.status === 'failed') return job.step ?? 'No se pudo.';
  if (job.status === 'working') return job.step ?? 'Escuchando…';
  return now - Date.parse(job.created_at) > 2 * 60_000
    ? 'En espera. La computadora que la escucha está ocupada o apagada; sigue sola cuando pueda.'
    : 'En espera…';
}
