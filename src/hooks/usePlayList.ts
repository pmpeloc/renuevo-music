'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLiveService } from '@/hooks/useLiveService';
import { capoOf, loadCapos, mergeCapos, setCapo, syncCapos } from '@/lib/capo';
import { loadCharts, markReviewed } from '@/lib/chartStore';
import { songsInOrder } from '@/lib/serviceOrder';
import { readSnapshot, saveSnapshot } from '@/lib/serviceCache';
import { supabase } from '@/lib/supabase';
import type { MusicalKey, ServiceMember, ServiceSong, Song, SongChart } from '@/types';

export type PlayItem = {
  /** El `service_songs.id`, o el de la canción si se abrió desde el catálogo. */
  id: string;
  song: Song;
  key: MusicalKey | null;
  startsIn: MusicalKey | null;
  route: string | null;
};

const EXTRAS_LIMIT = 10_000;

/** Lo que acompaña a las canciones. */
type Extras = {
  /** La canción, si se abrió desde el catálogo. */
  song: Song | null;
  members: Pick<ServiceMember, 'profile_id' | 'role'>[];
  names: Record<string, string>;
  charts: Map<string, SongChart>;
};

async function loadMembers(serviceId: string): Promise<Pick<Extras, 'members' | 'names'>> {
  const [members, profiles] = await Promise.all([
    supabase.from('service_members').select('profile_id, role').eq('service_id', serviceId),
    supabase.from('profiles').select('id, name'),
  ]);
  if (members.error) throw members.error;
  // Sin los nombres se puede tocar igual: los avisos salen sin decir quién fue.
  return { members: members.data, names: Object.fromEntries((profiles.data ?? []).map(({ id, name }) => [id, name])) };
}

async function loadSong(songId: string): Promise<Song | null> {
  const { data, error } = await supabase.from('songs').select('*').eq('id', songId).maybeSingle();
  if (error) throw error;
  return data;
}

/** Lo que quedó en el teléfono de la última vez. */
function savedExtras(serviceId: string | null): Extras | null {
  const saved = serviceId ? readSnapshot(serviceId) : null;
  if (!saved) return null;
  const { members, names, charts } = saved;
  return { song: null, members, names, charts: new Map(charts.map((chart) => [chart.song_id, chart])) };
}

/**
 * Todas las canciones del servicio, con sus acordes, de una vez: pasar a la siguiente no espera a la red. El tono y la
 * lista se mantienen al día solos; `state` dice si están confirmados. Sin internet abre con lo último que se guardó.
 */
export function usePlayList(serviceId: string | null, songId: string | null, profileId: string) {
  const [extras, setExtras] = useState(() => savedExtras(serviceId));
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const known = useRef(extras);
  const turn = useRef(0);
  const songIds = useRef<string[]>([]);

  const reload = useCallback(() => setAttempt((n) => n + 1), []);
  const onChart = useCallback(
    (changed: string) => {
      if (songIds.current.includes(changed)) reload();
    },
    [reload],
  );
  const live = useLiveService(serviceId, onChart);
  const { songs, state, loaded } = live;
  const ids = serviceId ? [...new Set(songs.map((song) => song.song_id))].sort().join() : (songId ?? '');
  const ready = !serviceId || loaded;
  // Al volver a estar confirmado se revisan también los acordes: pudieron cambiar sin que llegara el aviso.
  const confirmed = state === 'live';

  const update = useCallback((next: Extras) => {
    known.current = next;
    setExtras(next);
  }, []);

  useEffect(() => {
    songIds.current = ids ? ids.split(',') : [];
    if (!ready) return;
    const mine = ++turn.current;
    // Una red que ni anda ni avisa: después de un rato se puede reintentar. Si al final llega, sirve igual.
    const limit = setTimeout(() => mine === turn.current && setFailed(true), EXTRAS_LIMIT);
    (async () => {
      const [around, song, charts] = await Promise.all([
        serviceId ? loadMembers(serviceId) : { members: [], names: {} },
        !serviceId && songId ? loadSong(songId) : null,
        loadCharts(songIds.current, known.current?.charts),
      ]);
      if (mine !== turn.current) return;
      setFailed(false);
      update({ ...around, song, charts });
    })()
      .catch(() => {
        if (mine === turn.current) setFailed(true); // con algo cargado se sigue con eso
      })
      .finally(() => clearTimeout(limit));
    return () => clearTimeout(limit);
  }, [serviceId, songId, ids, ready, confirmed, attempt, update]);

  useEffect(() => {
    if (!serviceId || !loaded || !extras) return;
    const { members, names, charts } = extras;
    saveSnapshot(serviceId, { songs, members, names, charts: [...charts.values()] });
  }, [serviceId, loaded, songs, extras]);

  const items = useMemo<PlayItem[] | null>(() => {
    if (!extras || !ready) return null;
    if (!serviceId) {
      const { song } = extras;
      return song ? [{ id: song.id, song, key: null, startsIn: null, route: null }] : [];
    }
    return songsInOrder(songs, extras.members, profileId).flatMap((row) =>
      row.song ? [{ id: row.id, song: row.song, key: row.key, startsIn: row.starts_in, route: row.route ?? null }] : [],
    );
  }, [extras, ready, serviceId, songs, profileId]);

  function retry() {
    setFailed(false);
    reload();
    live.retry();
  }

  /** Guarda el orden de una canción para este servicio; `null` es el habitual. Devuelve si se pudo. */
  async function saveRoute(itemId: string, route: string | null): Promise<boolean> {
    try {
      const { data, error } = await supabase.from('service_songs').update({ route }).eq('id', itemId).select('*');
      if (error || !data.length) return false;
      live.apply(data[0] as ServiceSong);
      return true;
    } catch {
      return false;
    }
  }

  /** «Está bien». Si alguien guardó otros mientras tanto, los trae para que se vean. */
  async function approve(chart: SongChart): Promise<'saved' | 'conflict' | 'error'> {
    const marked = await markReviewed(chart, profileId).catch(() => null);
    if (marked?.result === 'saved' && known.current) {
      turn.current++; // lo que se estaba leyendo es de antes
      update({ ...known.current, charts: new Map(known.current.charts).set(chart.song_id, marked.chart) });
    } else if (marked?.result === 'conflict') {
      reload();
    }
    return marked?.result ?? 'error';
  }

  return {
    list: items && extras ? { items, charts: extras.charts, names: extras.names } : null,
    failed: failed || (!!serviceId && !loaded && state === 'offline'),
    retry,
    saveRoute,
    approve,
    live,
  };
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
