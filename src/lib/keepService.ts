import type { SupabaseClient } from '@supabase/supabase-js';
import type { ServiceMember, ServiceSong } from '../types/index.ts';
import { mergeCapos } from './capo.ts';
import { loadCharts } from './chartStore.ts';
import { readSnapshot, saveSnapshot, type Snapshot } from './serviceCache.ts';
import { supabase } from './supabase.ts';

type Loaded = { songs: ServiceSong[]; members: ServiceMember[]; names: Snapshot['names'] };
type Tools = { client?: Pick<SupabaseClient, 'from'>; storage?: globalThis.Storage };

/**
 * Deja un servicio listo para tocarlo sin internet: baja los acordes y los capos que falten y guarda todo en el
 * teléfono. Con lo que no se pudo bajar, queda lo que había.
 */
export async function keepService(
  serviceId: string,
  profileId: string | null,
  { songs, members, names }: Loaded,
  { client = supabase, storage = localStorage }: Tools = {},
): Promise<void> {
  const before = readSnapshot(serviceId, storage)?.charts ?? [];
  const known = new Map(before.map((chart) => [chart.song_id, chart]));
  const ids = [...new Set(songs.map(({ song_id }) => song_id))];
  const charts = await loadCharts(ids, known, client).catch(() => known);
  saveSnapshot(
    serviceId,
    {
      // Sin el perfil de quien la propuso, que para tocar no hace falta.
      songs: songs.map((song) => ({ ...song, profile: undefined })),
      members: members.map(({ profile_id, role }) => ({ profile_id, role })),
      names,
      charts: [...charts.values()],
    },
    storage,
  );
  if (!profileId) return;
  const { data } = await client.from('profile_song_capo').select('song_id, capo').eq('profile_id', profileId);
  if (data) mergeCapos(profileId, data, storage);
}

/** Le pide al service worker que guarde la pantalla de «Tocar» de esta versión. */
export function keepPlayPage(): void {
  if (!('serviceWorker' in navigator)) return;
  void navigator.serviceWorker.ready.then(({ active }) => active?.postMessage({ type: 'GUARDAR_TOCAR' })).catch(() => {});
}
