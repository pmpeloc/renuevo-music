import type { MusicalKey } from '../../types/index.ts';
import { interval, isMinor, parseChord } from '../chords.ts';
import type { Hints } from './key.ts';
import { triad } from './key.ts';
import type { SungNote } from './notes.ts';

/** `midis` lleva decimales: ya tiene la afinación de quien cantó. `start` y `duration`, en segundos. */
export type BackingChord = { midis: number[]; start: number; duration: number };

/** Raíz y bajo como alturas, 0 = C … 11 = B. `steps`, desde la raíz. */
type Shape = { root: number; steps: number[]; bass: number };

const CHORD_SECONDS = 2;
const PRACTICE_CHORDS = 8;
const FEWEST_KNOWN = 4;

// Desde la tónica. Primero la tónica: en un empate gana el que está antes.
const BASIC = {
  major: [[0, ''], [5, ''], [7, ''], [9, 'm']],
  minor: [[0, 'm'], [5, 'm'], [7, 'm'], [8, '']],
} as const;
// I–V–vi–IV, y en menor i–VI–III–VII.
const COMMON = {
  major: [[0, ''], [7, ''], [9, 'm'], [5, '']],
  minor: [[0, 'm'], [8, ''], [3, ''], [10, '']],
} as const;

const mod12 = (n: number) => ((n % 12) + 12) % 12;
const modeOf = (key: MusicalKey) => (isMinor(key) ? 'minor' : 'major');

function shapesIn(key: MusicalKey, degrees: readonly (readonly [number, string])[]): Shape[] {
  const tonic = interval(isMinor(key) ? 'Cm' : 'C', key);
  return degrees.map(([step, quality]) => ({ root: mod12(tonic + step), steps: triad(quality), bass: mod12(tonic + step) }));
}

/** El bajo entre E2 y D#3, y el acorde encima, entre E3 y D#4: un parlante de celular no da mucho más grave. */
function voiced({ root, steps, bass }: Shape, tuning: number): number[] {
  const upper = [...new Set(steps.map((step) => 52 + mod12(root + step - 52)))].sort((a, b) => a - b);
  return [40 + mod12(bass - 40), ...upper].map((midi) => midi + tuning);
}

/** Tramos parejos de unos 2 s. Cada corte se corre hasta el comienzo de una nota, si hay una cerca. */
function cutsOf(notes: SungNote[]): number[] {
  const end = Math.max(...notes.map((note) => note.start + note.duration));
  const count = Math.max(1, Math.round(end / CHORD_SECONDS));
  return Array.from({ length: count + 1 }, (_, i) => {
    const cut = (end * i) / count;
    if (i === 0 || i === count) return cut;
    const near = notes.reduce((best, { start }) => (Math.abs(start - cut) < Math.abs(best - cut) ? start : best), Infinity);
    return Math.abs(near - cut) <= 0.4 ? near : cut;
  });
}

/** Los acordes para poner debajo de la grabación: en cada tramo, el básico del tono que más coincide con lo que cantó. */
export function backing(notes: SungNote[], key: MusicalKey, tuning: number): BackingChord[] {
  if (!notes.length) return [];
  const shapes = shapesIn(key, BASIC[modeOf(key)]);
  const cuts = cutsOf(notes);
  let current = shapes[0];

  return cuts.slice(0, -1).map((start, i) => {
    const end = cuts[i + 1];
    const agreement = ({ root, steps }: Shape) => notes.reduce((sum, note) => {
      const shared = Math.min(end, note.start + note.duration) - Math.max(start, note.start);
      const fits = steps.includes(mod12(Math.round(note.midi - tuning) - root));
      return shared > 0 && fits ? sum + shared : sum;
    }, 0);
    // Al empezar y al terminar, la tónica. Si ninguno coincide más, sigue el que venía sonando.
    if (i === 0 || i === cuts.length - 2) current = shapes[0];
    else current = shapes.reduce((best, shape) => (agreement(shape) > agreement(best) + 1e-9 ? shape : best), current);
    return { midis: voiced(current, tuning), start, duration: end - start };
  });
}

/** Los primeros acordes de la canción que se entienden, en el tono pedido. `null` si no alcanzan. */
function fromChart(key: MusicalKey, chart: Hints): Shape[] | null {
  // Entre un tono mayor y uno menor no se puede transportar.
  if (!chart || isMinor(chart.original) !== isMinor(key)) return null;
  const up = interval(chart.original, key);
  const shapes = chart.chords.flatMap((text) => {
    const chord = parseChord(text);
    return chord
      ? [{ root: mod12(chord.root + up), steps: triad(chord.quality), bass: mod12((chord.bass ?? chord.root) + up) }]
      : [];
  }).slice(0, PRACTICE_CHORDS);
  return shapes.length < FEWEST_KNOWN ? null : shapes;
}

/** Una vuelta de 8 acordes de 2 s, para probar un tono cantando encima. */
export function practice(key: MusicalKey, chart: Hints): BackingChord[] {
  const shapes = fromChart(key, chart) ?? shapesIn(key, COMMON[modeOf(key)]);
  return Array.from({ length: PRACTICE_CHORDS }, (_, i) => ({
    midis: voiced(shapes[i % shapes.length], 0), start: i * CHORD_SECONDS, duration: CHORD_SECONDS,
  }));
}
