'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { capoOf, loadCapos, mergeCapos, setCapo, syncCapos } from '@/lib/capo';
import { markReviewed } from '@/lib/chartStore';
import { songsInOrder } from '@/lib/serviceOrder';
import { supabase } from '@/lib/supabase';
import type { MusicalKey, ServiceSong, Song, SongChart } from '@/types';

export type PlayItem = {
  /** El `service_songs.id`, o el de la canción si se abrió desde el catálogo. */
  id: string;
  song: Song;
  key: MusicalKey | null;
  startsIn: MusicalKey | null;
  route: string | null;
};

type List = { items: PlayItem[]; charts: Map<string, SongChart> };

async function loadItems(serviceId: string | null, songId: string | null, profileId: string): Promise<PlayItem[]> {
  if (serviceId) {
    const [songs, members] = await Promise.all([
      supabase.from('service_songs').select('*, song:songs(*)').eq('service_id', serviceId),
      supabase.from('service_members').select('profile_id, role').eq('service_id', serviceId),
    ]);
    if (songs.error || members.error) throw songs.error ?? members.error;
    return songsInOrder((songs.data ?? []) as ServiceSong[], members.data ?? [], profileId).flatMap((row) =>
      row.song ? [{ id: row.id, song: row.song, key: row.key, startsIn: row.starts_in, route: row.route ?? null }] : [],
    );
  }
  if (!songId) return [];
  const { data, error } = await supabase.from('songs').select('*').eq('id', songId).maybeSingle();
  if (error) throw error;
  return data ? [{ id: data.id, song: data, key: null, startsIn: null, route: null }] : [];
}

/** Todas las canciones del servicio, con sus acordes, de una vez: pasar a la siguiente no espera a la red. */
export function usePlayList(serviceId: string | null, songId: string | null, profileId: string) {
  const [list, setList] = useState<List | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const items = await loadItems(serviceId, songId, profileId);
      const ids = [...new Set(items.map((item) => item.song.id))];
      const { data, error } = await supabase.from('song_charts').select('*').in('song_id', ids);
      if (error) throw error;
      if (!cancelled) setList({ items, charts: new Map((data as SongChart[]).map((chart) => [chart.song_id, chart])) });
    })().catch(() => {
      if (!cancelled) setFailed(true);
    });
    return () => {
      cancelled = true;
    };
  }, [serviceId, songId, profileId, attempt]);

  function retry() {
    setFailed(false);
    setAttempt((n) => n + 1);
  }

  /** Guarda el orden de una canción para este servicio; `null` es el habitual. Devuelve si se pudo. */
  async function saveRoute(itemId: string, route: string | null): Promise<boolean> {
    try {
      const { data, error } = await supabase.from('service_songs').update({ route }).eq('id', itemId).select('id');
      if (error || !data.length) return false;
    } catch {
      return false;
    }
    setList(
      (current) =>
        current && {
          ...current,
          items: current.items.map((item) => (item.id === itemId ? { ...item, route } : item)),
        },
    );
    return true;
  }

  /** «Está bien». Si alguien guardó otros mientras tanto, los trae para que se vean. */
  async function approve(chart: SongChart): Promise<'saved' | 'conflict' | 'error'> {
    const marked = await markReviewed(chart, profileId).catch(() => null);
    if (marked?.result === 'saved') {
      setList((current) => current && { ...current, charts: new Map(current.charts).set(chart.song_id, marked.chart) });
    } else if (marked?.result === 'conflict') {
      retry();
    }
    return marked?.result ?? 'error';
  }

  return { list, failed, retry, saveRoute, approve };
}

/** El capo de cada canción para este perfil: primero el del teléfono, después el del servidor. */
export function useCapos(profileId: string) {
  const [capos, setCapos] = useState(() => loadCapos(profileId));
  // Los envíos van de a uno: si dos se cruzan, podría quedar guardado el más viejo.
  const queue = useRef(Promise.resolve());

  const sync = useCallback(() => {
    queue.current = queue.current.then(() => syncCapos(profileId, supabase)).catch(() => {});
    return queue.current;
  }, [profileId]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      await sync();
      const { data } = await supabase.from('profile_song_capo').select('song_id, capo').eq('profile_id', profileId);
      if (data && !cancelled) setCapos(mergeCapos(profileId, data));
    })();
    return () => {
      cancelled = true;
    };
  }, [profileId, sync]);

  return {
    capoFor: (songId: string) => capoOf(capos, songId),
    changeCapo(songId: string, capo: number) {
      setCapos((current) => ({ ...current, ...setCapo(profileId, songId, capo), [songId]: { capo } }));
      void sync();
    },
  };
}
