import type { MusicalKey } from '../../types/index.ts';
import { shiftKey } from '../chords.ts';

/** Las notas más grave y más aguda que alguien canta cómodo. */
export type VoiceRange = { low: number; high: number };

export type Advice =
  | { fit: 'ok'; key: MusicalKey }
  | { fit: 'high' | 'low' | 'both'; key: MusicalKey; suggested: MusicalKey; shift: number; fits: boolean }
  | { fit: 'unknown'; key: MusicalKey };

const SHIFTS = [0, -1, 1, -2, 2, -3, 3, -4, 4, -5, 5, -6, 6];

/**
 * El tono más cercano en el que entra lo que cantó, y si no entra en ninguno, el que menos se pasa: primero arriba y
 * después abajo. Nunca hay dos a la misma distancia: si se pasó de un lado, solo sirve moverse para el otro.
 */
export function advise(key: MusicalKey, sung: { low: number; high: number }, range: VoiceRange | null): Advice {
  if (!range) return { fit: 'unknown', key };
  const above = (shift: number) => Math.max(0, sung.high + shift - range.high);
  const below = (shift: number) => Math.max(0, range.low - sung.low - shift);
  if (!above(0) && !below(0)) return { fit: 'ok', key };

  const shift = SHIFTS.reduce((best, next) => (above(next) - above(best) || below(next) - below(best)) < 0 ? next : best);
  return {
    fit: above(0) && below(0) ? 'both' : above(0) ? 'high' : 'low',
    key,
    suggested: shiftKey(key, shift),
    shift,
    fits: !above(shift) && !below(shift),
  };
}
