import type { SingChord } from './arrange.ts';

/** De dónde parten las voces: la, do y fa. */
const START = [57, 60, 65];
/** La voz más grave puede estar en cualquiera de las doce notas desde acá. */
const LOWEST = { bass: 40, upper: 54 };

/** Las teclas de un acorde, en midi, con `tonic` en semitonos desde do. Las voces se mueven lo menos posible. */
export function voicing(chord: SingChord, tonic: number, previous: number[] | null): { bass: number; upper: number[] } {
  const from = previous ?? START;
  const notes = chord.steps.map((step) => (tonic + chord.root + step) % 12);
  let upper: number[] = [];
  let least = Infinity;
  for (let low = LOWEST.upper; low < LOWEST.upper + 12; low++) {
    if (!notes.includes(low % 12)) continue;
    const voices = [low];
    for (let midi = low + 1; voices.length < 3; midi++) if (notes.includes(midi % 12)) voices.push(midi);
    const moved = voices.reduce((sum, midi, i) => sum + Math.abs(midi - from[i]), 0);
    if (moved < least) {
      least = moved;
      upper = voices;
    }
  }
  const bass = (tonic + chord.bass) % 12;
  return { bass: LOWEST.bass + ((bass - LOWEST.bass) % 12 + 12) % 12, upper };
}
