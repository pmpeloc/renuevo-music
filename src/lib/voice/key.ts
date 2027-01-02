import type { MusicalKey } from '../../types/index.ts';
import { MUSICAL_KEYS } from '../../types/index.ts';
import { chordMode, interval, isMinor, parseChord } from '../chords.ts';
import { farFrom } from './line.ts';
import type { SungNote, Take } from './notes.ts';

/** Cambia con cada ajuste del cálculo: los intentos guardados dicen con cuál se hicieron. */
export const ANALYSIS_VERSION: string = '2';

/** De los acordes cargados: en qué tono están escritos y cuáles son. */
export type Hints = { original: MusicalKey; chords: string[] } | null;
/** De mayor a menor, de 0 a 1. */
export type KeyOption = { key: MusicalKey; score: number };

/** De 1 a 3 opciones. `clear`: la primera le saca ventaja clara a las demás. `low` y `high`, en midi redondeado. */
export type Reading =
  | { ok: true; options: KeyOption[]; clear: boolean; low: number; high: number }
  | { ok: false; reason: 'quiet' | 'short' | 'drift' };

// Cuánto se canta cada nota según su distancia a la tónica, en una melodía mayor y en una menor.
const SUNG = {
  major: [0.2, 0.004, 0.15, 0.004, 0.19, 0.09, 0.008, 0.2, 0.004, 0.09, 0.008, 0.052],
  minor: [0.2, 0.006, 0.13, 0.17, 0.006, 0.12, 0.008, 0.19, 0.05, 0.014, 0.08, 0.026],
};
// En qué nota se termina la canción, y en cuál cada frase.
const LAST = {
  major: [0.6, 0.003, 0.07, 0.003, 0.14, 0.02, 0.003, 0.12, 0.003, 0.025, 0.003, 0.01],
  minor: [0.6, 0.003, 0.06, 0.12, 0.003, 0.03, 0.003, 0.13, 0.02, 0.005, 0.02, 0.006],
};
const PHRASE = {
  major: [0.3, 0.005, 0.16, 0.005, 0.18, 0.05, 0.005, 0.2, 0.005, 0.05, 0.005, 0.035],
  minor: [0.3, 0.005, 0.12, 0.15, 0.005, 0.07, 0.005, 0.2, 0.04, 0.01, 0.06, 0.035],
};
/** Cuánto pesa cada pista. Las notas de una melodía dependen unas de otras: no valen como pruebas separadas. */
const WEIGHT = { sung: 0.4, last: 0.8, phrase: 0.15 };
const MOST_NOTES = 45;
/** Con acordes cargados, cuánto se mira en ellos y cuánto en una melodía cualquiera. */
const FROM_CHORDS = 0.5;
/** Una canción mayor es más común que una menor. */
const MAJOR_ODDS = Math.log(1.3);

/**
 * Cuánto pesa parecerse, en orden, a la melodía de la grabación: por cada semitono de diferencia. Medido con tramos cantados de 66
 * canciones, cambiados de tono: sin esto acertaba 100 de 132, y con esto 122. Entre 40 y 60 da lo mismo.
 */
const FROM_LINE = 50;
/** Con la melodía, para decirlo seguro, cuánto más lejos tiene que quedar el segundo. Con esa ventaja acertó las 77 veces. */
const LINE_LEAD = 0.1;

/** «El más probable» se muestra solo si pasa todo esto. Ver `isClear`. */
const SURE = { score: 0.97, lead: 1, notes: 5, steady: 0.25, tuning: 0.42 };

const ENOUGH = { quiet: 3, short: 10 };
const MOST_DRIFT = 0.7;

const mod12 = (n: number) => ((n % 12) + 12) % 12;
const modeOf = (key: MusicalKey) => (isMinor(key) ? 'minor' : 'major');

/** Las notas como si hubiera cantado afinado y sin correrse. */
function straighten({ notes, tuning, drift }: Take): SungNote[] {
  const weight = notes.reduce((sum, note) => sum + note.duration, 0) || 1;
  const middle = notes.reduce((sum, note) => sum + note.start * note.duration, 0) / weight;
  const length = notes.length > 1 ? notes.at(-1)!.start - notes[0].start : 0;
  return notes.map((note) => ({
    ...note,
    midi: note.midi - tuning - (length ? (drift * (note.start - middle)) / length : 0),
  }));
}

/** Cuánto de una nota le toca a cada una de las 12: la que quedó entre dos teclas se reparte. */
function spread(midi: number): number[] {
  const parts = new Array<number>(12).fill(0);
  const under = Math.floor(midi);
  const near = [under, under + 1].map((note) => Math.exp(-((midi - note) ** 2) / 0.18));
  parts[mod12(under)] += near[0] / (near[0] + near[1]);
  parts[mod12(under + 1)] += near[1] / (near[0] + near[1]);
  return parts;
}

/** `off`: cuánto le falta o le sobra para la tecla más cercana. `closes`: con ella se cierra una frase. */
type Heard = { parts: number[]; off: number; weight: number; closes: boolean };

function hear(notes: SungNote[]): Heard[] {
  const typical = [...notes].sort((a, b) => a.duration - b.duration)[notes.length >> 1].duration;
  return notes.map((note, i) => {
    const next = notes[i + 1];
    return {
      parts: spread(note.midi),
      off: note.midi - Math.round(note.midi),
      weight: Math.min(note.duration / typical, 2.5),
      closes: !next || next.start - note.start - note.duration > 0.3 || note.duration > 2.2 * typical,
    };
  });
}

/** Una de cada tantas notas sale mal cantada o mal detectada, y puede ser cualquiera. */
const STRAY = 0.04;

/** Qué tan esperable es una nota en un tono, en logaritmo. */
function expect(parts: number[], table: number[], tonic: number): number {
  let chance = 0;
  for (let note = 0; note < 12; note++) chance += parts[note] * table[mod12(note - tonic)];
  return Math.log((1 - STRAY) * chance + STRAY / 12);
}

function weigh(heard: Heard[], key: MusicalKey, sung: number[], whole: boolean): number {
  const tonic = MUSICAL_KEYS.indexOf(key) % 12;
  const mode = modeOf(key);
  const total = heard.reduce((sum, note) => sum + note.weight, 0);
  const count = Math.min(heard.length, MOST_NOTES);
  let sum = 0;
  for (const note of heard) sum += (note.weight / total) * count * expect(note.parts, sung, tonic);
  let value = WEIGHT.sung * sum;
  if (whole) {
    for (const note of heard.slice(0, -1)) {
      if (note.closes) value += WEIGHT.phrase * expect(note.parts, PHRASE[mode], tonic);
    }
    value += WEIGHT.last * expect(heard.at(-1)!.parts, LAST[mode], tonic) + (mode === 'major' ? MAJOR_ODDS : 0);
  }
  return value;
}

/** Las tres notas de un acorde, contadas desde su raíz. Séptimas y agregados no cambian nada acá. */
export function triad(quality: string): number[] {
  const mode = chordMode(quality);
  if (mode === 'open') return [0, quality.includes('sus2') ? 2 : quality.includes('sus') ? 5 : 0, 7];
  return [
    0,
    mode === 'minor' || mode === 'diminished' ? 3 : 4,
    mode === 'diminished' ? 6 : mode === 'augmented' ? 8 : 7,
  ];
}

/** Las notas que piden los acordes de la canción, contadas desde su tónica. */
function sungOver({ original, chords }: NonNullable<Hints>): number[] {
  const usual = SUNG[modeOf(original)];
  const table = new Array<number>(12).fill(0);
  let count = 0;
  for (const text of chords) {
    const chord = parseChord(text);
    if (!chord) continue;
    count++;
    for (const step of triad(chord.quality)) table[mod12(chord.root + step + interval(original, 'C'))] += 1 / 3;
  }
  return count ? usual.map((chance, i) => (1 - FROM_CHORDS) * chance + (FROM_CHORDS * table[i]) / count) : usual;
}

/**
 * Si se puede decir cuál es el más probable. Un puntaje alto no alcanza: también tiene que sostenerse con otras cuentas,
 * porque un tono equivocado dado por seguro es peor que ninguno.
 */
function isClear(take: Take, heard: Heard[], keys: MusicalKey[], best: KeyOption, sungIn: (key: MusicalKey) => number[], far: number[] | null): boolean {
  if (best.score < SURE.score) return false;
  // La melodía de la grabación tiene que decir lo mismo, y con ventaja.
  if (far) {
    const tonic = MUSICAL_KEYS.indexOf(best.key) % 12;
    if (Math.min(...far.filter((_, i) => i !== tonic)) - far[tonic] < LINE_LEAD) return false;
  }
  // Justo entre dos tonos: cualquiera de los dos nombres vale.
  if (Math.abs(take.tuning) > SURE.tuning) return false;
  // Habló en vez de cantar, o las notas caen en cualquier lado.
  const [east, north, total] = heard.reduce(([x, y, sum], { off, weight }) => [
    x + weight * Math.cos(2 * Math.PI * off), y + weight * Math.sin(2 * Math.PI * off), sum + weight,
  ], [0, 0, 0]);
  if (Math.hypot(east, north) / total < SURE.steady) return false;
  // Con pocas notas distintas entran varios tonos.
  const used = Array.from({ length: 12 }, (_, i) => heard.reduce((sum, note) => sum + note.parts[i] * note.weight, 0));
  if (used.filter((weight) => weight > total * 0.04).length < SURE.notes) return false;
  // Sin mirar cómo terminan las frases tiene que ganar el mismo, y también en cada mitad por separado: si cambió de
  // tono en el medio, una de las dos da otro.
  const lead = (part: Heard[]) => {
    const value = (key: MusicalKey) => weigh(part, key, sungIn(key), false);
    return value(best.key) - Math.max(...keys.filter((key) => key !== best.key).map(value));
  };
  const middle = heard.length >> 1;
  return lead(heard) > SURE.lead && lead(heard.slice(0, middle)) > 0 && lead(heard.slice(middle)) > 0;
}

/** `line`: la melodía de la grabación, si está cargada. Solo por las notas sueltas, una canción que se apoya en la quinta se confunde. */
export function readKey(take: Take, hints: Hints = null, line: unknown = null): Reading {
  if (take.voiced < ENOUGH.quiet || !take.notes.length) return { ok: false, reason: 'quiet' };
  if (take.voiced < ENOUGH.short) return { ok: false, reason: 'short' };
  if (Math.abs(take.drift) > MOST_DRIFT) return { ok: false, reason: 'drift' };

  const notes = straighten(take);
  const heard = hear(notes);
  // Con otro modo que el de los acordes, la app no los puede transportar.
  const keys = MUSICAL_KEYS.filter((key) => !hints || isMinor(key) === isMinor(hints.original));
  const known = hints && sungOver(hints);
  const sungIn = (key: MusicalKey) => known ?? SUNG[modeOf(key)];
  const far = farFrom(notes, line);
  const values = keys.map((key) => weigh(heard, key, sungIn(key), true) - (far ? FROM_LINE * far[MUSICAL_KEYS.indexOf(key) % 12] : 0));
  const top = Math.max(...values);
  const all = values.reduce((sum, value) => sum + Math.exp(value - top), 0);
  const options = keys
    .map((key, i) => ({ key, score: Math.exp(values[i] - top) / all }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);
  return { ok: true, options, clear: isClear(take, heard, keys, options[0], sungIn, far), ...reach(notes) };
}

/** La más grave y la más aguda que sumó 0,3 s o más: un grito o un error suelto no cuentan. */
function reach(notes: SungNote[]): { low: number; high: number } {
  const held = new Map<number, number>();
  for (const { midi, duration } of notes) held.set(Math.round(midi), (held.get(Math.round(midi)) ?? 0) + duration);
  const long = [...held].filter(([, seconds]) => seconds >= 0.3 - 1e-9).map(([midi]) => midi);
  const from = long.length ? long : [...held.keys()];
  return { low: Math.min(...from), high: Math.max(...from) };
}

/** Cuántos segundos dura en total cada nota de lo que cantó, de la más grave a la más aguda. Las sueltas de los bordes no van. */
export function pitches(take: Take): [midi: number, seconds: number][] {
  const notes = straighten(take);
  const { low, high } = reach(notes);
  const held = new Map<number, number>();
  for (const { midi, duration } of notes) {
    const note = Math.round(midi);
    if (note >= low && note <= high) held.set(note, (held.get(note) ?? 0) + duration);
  }
  return [...held].sort(([a], [b]) => a - b).map(([midi, seconds]) => [midi, Math.round(seconds * 10) / 10]);
}
