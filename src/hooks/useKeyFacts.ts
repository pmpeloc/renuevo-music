'use client';
import { useCallback, useEffect, useState } from 'react';
import { loadKeyFacts, type KeyFacts } from '@/lib/melodyStore';

/** Lo que hace falta para recomendar un tono en esa canción. `null` mientras carga o si no se pudo leer: ahí no se recomienda nada. */
export function useKeyFacts(songId: string | null, leaderId: string | null): { facts: KeyFacts | null; reload: () => void } {
  const [loaded, setLoaded] = useState<{ songId: string; facts: KeyFacts } | null>(null);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (!songId) return;
    let cancelled = false;
    loadKeyFacts(songId, leaderId).then(
      (facts) => {
        if (!cancelled) setLoaded({ songId, facts });
      },
      () => {
        if (!cancelled) setLoaded(null);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [songId, leaderId, version]);

  const reload = useCallback(() => setVersion((n) => n + 1), []);
  // Al cambiar de canción no se muestra ni un momento lo de la anterior.
  return { facts: loaded && loaded.songId === songId ? loaded.facts : null, reload };
}
