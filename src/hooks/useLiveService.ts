'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  createLiveWatch,
  READ_EVERY,
  READ_LIMIT,
  type KeyChange,
  type LiveSnapshot,
  type LiveWatch,
} from '@/lib/liveSongs';
import { readSnapshot } from '@/lib/serviceCache';
import { supabase } from '@/lib/supabase';
import { getActiveProfileId } from '@/lib/utils';
import type { MusicalKey, ServiceSong } from '@/types';

/** `n` distingue dos cambios iguales de la misma canción. */
export type PendingChange = KeyChange & { n: number };

const EMPTY: LiveSnapshot = { songs: [], state: 'confirming', loaded: false };

async function readSongs(serviceId: string, signal: AbortSignal): Promise<ServiceSong[]> {
  const { data, error } = await supabase
    .from('service_songs')
    .select('*, song:songs(*)')
    .eq('service_id', serviceId)
    .abortSignal(signal);
  if (error) throw error;
  return data as ServiceSong[];
}

/**
 * Un latido de ida y vuelta por la conexión de los avisos. Al volver a la app puede estar muerta sin que nadie avise, y
 * las lecturas, que van por otro lado, andan igual.
 */
function pingRealtime(signal: AbortSignal): Promise<void> {
  const { realtime } = supabase;
  return new Promise((resolve, reject) => {
    // Si ya había uno esperando, su respuesta puede ser de antes: hace falta uno propio.
    let missing = realtime.pendingHeartbeatRef ? 2 : 1;
    const beat = () => {
      if (realtime.isConnected()) void realtime.sendHeartbeat();
      else reject(new Error('Sin conexión'));
    };
    realtime.onHeartbeat((status) => {
      if (status === 'sent') return;
      if (status !== 'ok') reject(new Error('Sin respuesta'));
      else if (--missing === 0) resolve();
      else setTimeout(beat); // recién cuando termina de anotar la respuesta anterior
    });
    signal.addEventListener('abort', () => reject(new Error('Cancelado')));
    if (missing === 1) beat();
  });
}

let channels = 0;
let announced = 0;

/**
 * Las canciones de un servicio, al día en todos los teléfonos. Qué quiere decir cada estado y cuándo se confirma está en
 * `liveSongs.ts`; acá solo se conecta con Supabase y con el navegador. Sin servicio no se conecta a nada.
 */
export function useLiveService(serviceId: string | null, onChart?: (songId: string) => void) {
  const [live, setLive] = useState<{ serviceId: string | null; snapshot: LiveSnapshot }>({ serviceId, snapshot: EMPTY });
  const [changes, setChanges] = useState<PendingChange[]>([]);
  const watchRef = useRef<LiveWatch | null>(null);
  const songsRef = useRef<ServiceSong[]>([]);
  const onChartRef = useRef(onChart);

  useEffect(() => {
    onChartRef.current = onChart;
  }, [onChart]);

  useEffect(() => {
    if (!serviceId) return;
    const watch = createLiveWatch({
      initial: readSnapshot(serviceId)?.songs,
      read: (signal) => readSongs(serviceId, signal),
      ping: pingRealtime,
      onChange(snapshot) {
        songsRef.current = snapshot.songs;
        setLive({ serviceId, snapshot });
      },
      onKeys(list) {
        const ids = new Set(list.map(({ id }) => id));
        const fresh = list.map((change) => ({ ...change, n: ++announced }));
        setChanges((current) => [...current.filter(({ id }) => !ids.has(id)), ...fresh]);
      },
    });
    watchRef.current = watch;

    let channel: ReturnType<typeof supabase.channel> | null = null;
    let retry: ReturnType<typeof setTimeout> | undefined;

    function connect() {
      const table = { schema: 'public', table: 'service_songs' } as const;
      const filter = `service_id=eq.${serviceId}`;
      // Con otro nombre cada vez: si el anterior todavía se está cerrando, Supabase devuelve ese y no conecta.
      const mine = supabase.channel(`tocar-${serviceId}-${++channels}`);
      channel = mine;
      mine
        .on('postgres_changes', { ...table, event: 'UPDATE', filter }, ({ new: row, errors }) => {
          if (errors?.length) watch.relist();
          else watch.notice(row as ServiceSong);
        })
        .on('postgres_changes', { ...table, event: 'INSERT', filter }, () => watch.relist())
        // Los borrados no se pueden filtrar por servicio: solo traen el id.
        .on('postgres_changes', { ...table, event: 'DELETE' }, ({ old }) => {
          if (songsRef.current.some(({ id }) => id === old.id)) watch.relist();
        })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'song_charts' }, (payload) => {
          const { song_id } = (payload.eventType === 'DELETE' ? payload.old : payload.new) as { song_id?: string };
          if (song_id) onChartRef.current?.(song_id);
        })
        .on('system', {}, ({ extension, status }: { extension?: string; status?: string }) => {
          if (mine !== channel || extension !== 'postgres_changes') return;
          if (status === 'ok') watch.streaming();
          else watch.dropped();
        })
        .subscribe((status) => {
          if (mine !== channel) return;
          if (status === 'SUBSCRIBED') return watch.subscribed();
          watch.dropped();
          // De los otros cortes se recupera solo; de este no.
          if (status === 'CLOSED') {
            channel = null;
            retry = setTimeout(connect, READ_EVERY);
          }
        });
    }

    const onVisibility = () => {
      if (document.visibilityState === 'visible') return watch.show();
      watch.hide();
      setChanges([]); // al volver, «Ahora en A» puede ser viejo
    };
    if (document.visibilityState !== 'visible') watch.hide();
    watch.start();
    connect();
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('online', watch.online);
    window.addEventListener('offline', watch.offline);

    return () => {
      watch.stop();
      watchRef.current = null;
      clearTimeout(retry);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('online', watch.online);
      window.removeEventListener('offline', watch.offline);
      supabase.realtime.onHeartbeat(() => {});
      const closing = channel;
      channel = null;
      if (closing) void supabase.removeChannel(closing);
      setChanges([]);
    };
  }, [serviceId]);

  /** Lo que ya guardó la base desde este teléfono: se ve sin esperar el aviso. */
  const apply = useCallback((row: ServiceSong) => watchRef.current?.notice(row), []);

  /** `false` si la base no cambió nada. Si no se pudo saber, falla. */
  async function change(id: string, key: MusicalKey | null, expectedRev?: number): Promise<boolean> {
    const controller = new AbortController();
    const limit = setTimeout(() => controller.abort(), READ_LIMIT);
    const { data, error } = await supabase
      .rpc('change_service_song_key', {
        p_id: id,
        p_key: key,
        p_profile: getActiveProfileId(),
        ...(expectedRev === undefined ? {} : { p_expected_rev: expectedRev }),
      })
      .abortSignal(controller.signal);
    clearTimeout(limit);
    const [row] = (data ?? []) as ServiceSong[];
    if (error) {
      watchRef.current?.online(); // pudo haber llegado igual: hasta leer de nuevo, el tono no está confirmado
      throw error;
    }
    if (row) apply(row);
    else watchRef.current?.relist();
    return !!row;
  }

  const snapshot = live.serviceId === serviceId ? live.snapshot : EMPTY;
  return {
    ...snapshot,
    /** Los cambios de tono que todavía no se mostraron. */
    changes,
    dismissChanges: useCallback(() => setChanges([]), []),
    /** Devuelve si se cambió: `false` es que ya no está en la lista. Sin conexión, falla. */
    changeKey: (id: string, key: MusicalKey) => change(id, key),
    /** Vuelve al tono anterior, si nadie tocó la canción después: si la tocaron, `false`. Sin conexión, falla. */
    async undo(id: string): Promise<boolean> {
      const song = songsRef.current.find((candidate) => candidate.id === id);
      return !!song && change(id, song.previous_key as MusicalKey | null, song.rev);
    },
    apply,
    retry: useCallback(() => watchRef.current?.online(), []),
  };
}
