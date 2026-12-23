import type { SupabaseClient } from '@supabase/supabase-js';
import type { ProfileSongCapo } from '../types/index.ts';

/** `pending`: todavía no llegó al servidor. */
type Saved = { capo: number; pending?: true };
export type Capos = Record<string, Saved>;
type Storage = Pick<globalThis.Storage, 'getItem' | 'setItem'>;

const CAPO_KEY = 'renuevo:capo';
export const MAX_CAPO = 11;

function readAll(storage: Storage): Record<string, Capos> {
  try {
    return Object(JSON.parse(storage.getItem(CAPO_KEY) ?? '{}'));
  } catch {
    return {};
  }
}

function write(profileId: string, capos: Capos, storage: Storage): void {
  try {
    storage.setItem(CAPO_KEY, JSON.stringify({ ...readAll(storage), [profileId]: capos }));
  } catch {
    // Sin lugar o en modo privado: vale hasta cerrar.
  }
}

/** Los capos de un perfil en este dispositivo, por canción. */
export function loadCapos(profileId: string, storage: Storage = localStorage): Capos {
  return Object(readAll(storage)[profileId]);
}

export function capoOf(capos: Capos, songId: string): number {
  const capo = capos[songId]?.capo;
  return Number.isInteger(capo) && capo >= 0 && capo <= MAX_CAPO ? capo : 0;
}

export function setCapo(profileId: string, songId: string, capo: number, storage: Storage = localStorage): Capos {
  const capos: Capos = { ...loadCapos(profileId, storage), [songId]: { capo, pending: true } };
  write(profileId, capos, storage);
  return capos;
}

/** Suma lo que hay en el servidor. Lo que falta mandar vale más: es lo último que se eligió acá. */
export function mergeCapos(
  profileId: string,
  rows: Pick<ProfileSongCapo, 'song_id' | 'capo'>[],
  storage: Storage = localStorage,
): Capos {
  const capos = { ...loadCapos(profileId, storage) };
  for (const { song_id, capo } of rows) if (!capos[song_id]?.pending) capos[song_id] = { capo };
  write(profileId, capos, storage);
  return capos;
}

/** Manda lo pendiente. Sin red queda para la próxima vez que se abra la vista. */
export async function syncCapos(
  profileId: string,
  client: Pick<SupabaseClient, 'from'>,
  storage: Storage = localStorage,
): Promise<void> {
  for (;;) {
    const [songId, saved] = Object.entries(loadCapos(profileId, storage)).find(([, { pending }]) => pending) ?? [];
    if (!songId || !saved) return;
    const { error } = await client
      .from('profile_song_capo')
      .upsert({ profile_id: profileId, song_id: songId, capo: saved.capo });
    // 23503: borraron la canción o el perfil. No va a entrar nunca y frenaría a los demás.
    if (error && error.code !== '23503') return;
    // Pudo cambiar mientras se mandaba: en ese caso sigue pendiente y va otra vuelta.
    const capos = loadCapos(profileId, storage);
    if (capos[songId]?.capo !== saved.capo) continue;
    write(profileId, { ...capos, [songId]: { capo: saved.capo } }, storage);
    if (loadCapos(profileId, storage)[songId]?.pending) return; // el teléfono no deja guardar
  }
}
