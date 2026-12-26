import type { MusicalKey, SongAnswer } from '../../types/index.ts';

/** Lo que se contó de una canción en un servicio. */
export type Given = Pick<SongAnswer, 'key' | 'answer' | 'side'>;

/**
 * En qué tono se cantó y qué se contó. `confirmed` es el del servicio y manda: si después lo cambiaron, lo que se contó era de otro.
 * Sin ese vale el que se contó o, si todavía no contestaron, el recién elegido.
 */
export function heardIn(confirmed: MusicalKey | null, found: Given | undefined, picked: MusicalKey | undefined): { key: MusicalKey | null; given: Given | null } {
  if (confirmed) return { key: confirmed, given: found?.key === confirmed ? found : null };
  return { key: found?.key ?? picked ?? null, given: found ?? null };
}
