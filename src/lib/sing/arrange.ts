import type { MusicalKey } from '../../types/index.ts';
import { hasWords, type Chart, type Segment } from '../chart.ts';
import { interval, parseChord } from '../chords.ts';
import { triad } from '../voice/key.ts';

/** `root` y `bass`, en semitonos desde la tónica. `steps`: las tres notas, desde la raíz. */
export type SingChord = { root: number; steps: number[]; bass: number };
/** En qué pulso del compás se empieza a cantar una línea; con decimales. */
export type Entry = { line: number; beat: number };
/** Lo que dura un acorde, sea o no un compás de los de la partitura. */
/** `held`: el piano sostiene el acorde, sin ritmo. */
export type Bar = { chord: SingChord; beats: number; entries: Entry[]; held?: true };
/** `part`: el nombre de la sección, solo en su primera línea. `music`: suena y no se canta; ahí `part` dice qué es. */
export type SingLine = { text: string; part: string | null; music?: true };
export type Arrangement = { bars: Bar[]; lines: SingLine[]; signature: string };
/** Cuántos pulsos dura cada acorde, de 1 a 32. La clave es su lugar entre los acordes del texto guardado. */
export type Timing = { signature: string; beats: Record<string, number> };

export const USUAL_BEATS = 4;
export const BEATS_RANGE = { min: 1, max: 32 };
const FEWEST_CHORDS = 4;
/** Pulsos de cuenta al empezar desde una línea. */
const COUNT = 3;
/** Lo que se escucha al empezar la canción, en pulsos: dos compases. Una introducción larga se saltea. */
const ENTRY = 8;
/** Pulsos por sílaba: los que se adelantan al acorde, y los que ocupa lo que se está terminando de cantar. */
const EARLY = 0.4;
const LATE = 0.3;
/** Para que una cuenta con decimales que da justo un pulso no se pase al siguiente. */
const HAIR = 0.001;

/** Un renglón del recorrido. `index` es el lugar de cada acorde en el texto guardado. */
export type RouteLine = {
  part: string;
  first: boolean;
  segments: (Segment & { index: number })[];
  /** Qué línea es al cantar; `null` si no se muestra. */
  line: number | null;
  /** Si es la primera de una parte sin letra, cómo se llama. */
  music: string | null;
};

/** Los acordes del texto guardado, en orden: si cambian, los tiempos corregidos ya no sirven. */
export function signatureOf(chart: Chart): string {
  return chart.sections
    .flatMap(({ lines }) => lines.flat())
    .flatMap(({ chord }) => (chord === null ? [] : [chord]))
    .join('\n');
}

/** Los renglones en el orden en que se cantan. Una sección repetida trae los mismos `index`. */
export function routeLines(chart: Chart, route: string[]): RouteLine[] {
  let index = 0;
  const sections = new Map(
    chart.sections.map(({ id, title, lines }) => [
      id,
      lines.map((line, i) => ({
        part: title,
        first: i === 0,
        segments: line.map((segment) => ({ ...segment, index: segment.chord === null ? -1 : index++ })),
      })),
    ]),
  );
  let line = 0;
  return route.flatMap((id) => {
    const rows = sections.get(id) ?? [];
    const sung = rows.some(({ segments }) => hasWords(segments));
    let running = false;
    return rows.map((row, i): RouteLine => {
      if (hasWords(row.segments)) {
        running = false;
        return { ...row, line: line++, music: null };
      }
      if (running || !chordsIn(row.segments)) return { ...row, line: null, music: null };
      running = true;
      const end = rows.findIndex(({ segments }, j) => j > i && hasWords(segments));
      const chords = rows.slice(i, end < 0 ? undefined : end).reduce((sum, { segments }) => sum + chordsIn(segments), 0);
      // Entre lo cantado, un acorde suelto es el final de la frase y no una parte.
      if (sung && chords < 2) return { ...row, line: null, music: null };
      return { ...row, line: line++, music: sung ? 'Instrumental' : row.part };
    });
  });
}

const chordsIn = (segments: Segment[]) => segments.filter(({ chord }) => chord !== null).length;

/** La primera línea que se canta. */
export const firstSung = (lines: SingLine[]) => Math.max(0, lines.findIndex(({ music }) => !music));

/** Lo corregido, si es de estos acordes. Lo que no se entiende vale 4 pulsos. */
export function beatsOf(timing: Timing | null, signature: string, index: number): number {
  const beats = timing?.signature === signature ? timing.beats?.[index] : undefined;
  return Number.isInteger(beats) && beats! >= BEATS_RANGE.min && beats! <= BEATS_RANGE.max ? beats! : USUAL_BEATS;
}

/** Las sílabas de lo que se canta de un texto. Una palabra cortada por un acorde cuenta por partes. */
function syllables(text: string): number {
  const plain = text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  const words = plain.match(/[\p{L}\p{N}]+/gu) ?? [];
  return words.reduce((sum, word) => sum + (word === 'y' ? 1 : word.match(/[aeiou]+/g)?.length || LATE), 0);
}

/** Lo que se lee de un renglón, sin los acordes. */
export const lineText = (segments: Segment[]) => segments.map(({ text }) => text).join('').replace(/\s+/g, ' ').trim();

/** Lo que se canta mientras suena un acorde: el resto de su renglón y, si se adelantan, comienzos de los que siguen. */
type Slot = { chord: SingChord | null; beats: number; own: number; early: { line: number | null; syllables: number }[]; starts: number | null };

/**
 * Pasa los acordes a compases. Las palabras que siguen a un acorde en su renglón arrancan con él; las del renglón
 * siguiente que van antes de su primer acorde se cantan al final, justo antes del cambio.
 * `null` si tiene menos de 4 acordes o no tiene letra.
 */
export function arrange(chart: Chart, original: MusicalKey, route: string[], timing: Timing | null): Arrangement | null {
  const signature = signatureOf(chart);
  const lines: SingLine[] = [];
  const intro: Slot = { chord: null, beats: USUAL_BEATS, own: 0, early: [], starts: null };
  const slots = [intro];
  let named = false;

  for (const { part, first, segments, music } of routeLines(chart, route)) {
    if (first) named = false;
    const shown = hasWords(segments);
    let opens = music !== null;
    if (music !== null) lines.push({ text: '', part: music, music: true });
    let started = !shown;
    if (shown) {
      lines.push({ text: lineText(segments), part: named ? null : part });
      named = true;
    }
    let own = false;
    for (const { chord, text, index } of segments) {
      if (chord !== null) {
        own = true;
        slots.push({ chord: readChord(chord, original), beats: beatsOf(timing, signature, index), own: 0, early: [], starts: opens ? lines.length - 1 : null });
        opens = false;
      }
      const count = syllables(text);
      if (!count) continue;
      const slot = slots.at(-1)!;
      const line = started ? null : lines.length - 1;
      started = true;
      if (!own) slot.early.push({ line, syllables: count });
      else {
        slot.own += count;
        if (line !== null) slot.starts = line;
      }
    }
  }

  const chords = slots.filter(({ chord }) => chord);
  if (chords.length < FEWEST_CHORDS || lines.every(({ music }) => music)) return null;

  const opening = chords[0].chord!;
  const bars: Bar[] = [{ chord: opening, beats: USUAL_BEATS, entries: [] }];
  slots.forEach((slot, i) => {
    const entries = slotEntries(slot);
    if (slot.chord || i === 0) {
      bars.push({ chord: slot.chord ?? opening, beats: slot.beats, entries });
    } else {
      // No se entiende: sigue sonando el anterior.
      const bar = bars.at(-1)!;
      bar.entries.push(...entries.map(({ line, beat }) => ({ line, beat: bar.beats + beat })));
      bar.beats += slot.beats;
    }
  });
  return { bars, lines, signature };
}

function readChord(text: string, original: MusicalKey): SingChord | null {
  const chord = parseChord(text);
  if (!chord) return null;
  const tonic = interval('C', original);
  const root = (chord.root - tonic + 12) % 12;
  return { root, steps: triad(chord.quality), bass: chord.bass === null ? root : (chord.bass - tonic + 12) % 12 };
}

function slotEntries({ beats, own, early, starts }: Slot): Entry[] {
  const entries: Entry[] = starts === null ? [] : [{ line: starts, beat: 0 }];
  let left = early.reduce((sum, { syllables }) => sum + syllables, 0);
  // Si no entran a su paso, van más rápido; y la mitad del compás es siempre para ellas.
  const step = left && Math.min(EARLY, (beats - Math.min(own * LATE, beats / 2)) / left);
  for (const { line, syllables } of early) {
    if (line !== null) entries.push({ line, beat: beats - left * step });
    left -= syllables;
  }
  return entries;
}

/**
 * La canción desde el comienzo, sin la introducción: dos compases con el acorde donde entra la voz, sostenido. Con el final de la
 * introducción y el ritmo del verso no se entendía cuándo empezar. `beat`: el pulso de la canción en que arranca, para el acento.
 */
export function opening(arrangement: Arrangement): { arrangement: Arrangement; beat: number } {
  const { bars, lines } = arrangement;
  const voice = firstSung(lines);
  const first = bars.findIndex(({ entries }) => entries.some(({ line }) => line === voice));
  if (first < 0) return { arrangement, beat: 0 };
  const entry = Math.ceil(bars[first].entries.find(({ line }) => line === voice)!.beat - HAIR);
  const held: Bar[] = [];
  // De a un compás, para que un cambio de tono no espere a que terminen los dos. Menos de dos van juntos: no queda un pulso suelto.
  for (let left = ENTRY - entry; left > 0; left -= held[0].beats) {
    held.unshift({ chord: bars[first].chord, beats: left < 2 * USUAL_BEATS ? left : USUAL_BEATS, entries: [], held: true });
  }
  const before = bars.slice(0, first).reduce((sum, { beats }) => sum + beats, 0);
  return { arrangement: { ...arrangement, bars: [...held, ...bars.slice(first)] }, beat: before - Math.max(0, ENTRY - entry) };
}

/**
 * Desde dónde suena. `null`: dos compases antes de la primera línea, para escuchar el tono. Una línea: 3 pulsos enteros antes.
 * `skip`: pulsos que se saltean de ese compás. `lead`: pulsos de cuenta.
 */
export function startAt({ bars, lines }: Arrangement, line: number | null): { bar: number; skip: number; lead: number } {
  const target = line ?? firstSung(lines);
  let bar = bars.findIndex(({ entries }) => entries.some((entry) => entry.line === target));
  if (bar < 0) return { bar: 0, skip: 0, lead: 0 };
  const beat = Math.ceil(bars[bar].entries.find((entry) => entry.line === target)!.beat - HAIR);
  const before = bars.slice(0, bar).reduce((sum, { beats }) => sum + beats, 0) + beat;
  const lead = Math.min(before, line === null ? ENTRY : COUNT);
  let skip = beat - lead;
  while (skip < 0) {
    bar--;
    skip += bars[bar].beats;
  }
  return { bar, skip, lead };
}
