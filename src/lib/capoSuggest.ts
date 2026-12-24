import type { Chart } from './chart.ts';
import { chordMode, interval, parseChord } from './chords.ts';
import type { MusicalKey } from '../types/index.ts';

/** Más arriba queda poco mástil: ahí no se sugiere aunque tenga menos cejillas. */
const HIGHEST = 7;
/** Lo que cuesta cada traste: entre dos posiciones parecidas gana la más baja. */
const PER_FRET = 0.02;

const OPEN_MAJOR = [0, 2, 4, 7, 9]; // C D E G A
const OPEN_MINOR = [2, 4, 9]; // Dm Em Am

/** 0: con cuerdas al aire. 1: con cejilla. F queda en el medio: tiene una forma fácil que se usa mucho. */
function effort(root: number, quality: string): number {
  const mode = chordMode(quality);
  if (mode === 'minor') return OPEN_MINOR.includes(root) ? 0 : 1;
  if (mode === 'diminished' || mode === 'augmented') return 1;
  if (OPEN_MAJOR.includes(root) || (root === 11 && quality === '7')) return 0;
  return root === 5 && mode === 'major' ? 0.5 : 1;
}

/** El capo con el que la canción se toca más cómoda en ese tono, según sus acordes. `null` si no tiene. */
export function suggestCapo(chart: Chart, original: MusicalKey, sounding: MusicalKey): number | null {
  const chords = chart.sections
    .flatMap(({ lines }) => lines.flat())
    .flatMap(({ chord }) => (chord && parseChord(chord)) || []);
  if (!chords.length) return null;
  const up = interval(original, sounding);
  const cost = (capo: number) =>
    chords.reduce((sum, { root, quality }) => sum + effort((root + up - capo + 12) % 12, quality), 0) / chords.length + capo * PER_FRET;
  let best = 0;
  for (let capo = 1; capo <= HIGHEST; capo++) if (cost(capo) < cost(best)) best = capo;
  return best;
}
