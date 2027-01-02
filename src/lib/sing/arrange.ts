import type { MusicalKey } from '../../types/index.ts';
import { hasWords, lettersIn, type Chart, type Segment } from '../chart.ts';
import { interval, parseChord } from '../chords.ts';
import { triad } from '../voice/key.ts';

/** `root` y `bass`, en semitonos desde la tónica. `steps`: las tres notas, desde la raíz. */
export type SingChord = { root: number; steps: number[]; bass: number };
/**
 * En qué pulso del compás se empieza a cantar una línea; con decimales. `ahead`: cuántos pulsos antes suena su primer acorde, si va
 * antes que la voz.
 */
export type Entry = { line: number; beat: number; ahead?: number };
/**
 * Lo que dura un acorde, sea o no un compás de los de la partitura. `quiet`: sin piano, solo el
 * pad.
 */
/** Una nota escrita: pulso, duración, semitonos desde la tónica de la canción y fuerza, de 0 a 1. */
export type RiffNote = [beat: number, length: number, step: number, strength?: number];
/** `riff`: lo que toca el piano en lugar del acorde; vacío, calla. `over`: lo toca encima del acorde. `force`: con cuánta fuerza, si no es la de siempre. `down`: acá empieza una parte, y con ella un compás; con `half`, la mitad de uno. `part`: cómo se llama esa parte. */
/** Una sílaba cantada: `index`, cuál de su línea; `beat`, en qué pulso del compás empieza, y cuánto se la estira. */
/** En `shown`, un acorde escrito que empieza a sonar: cuál de los de su línea. */
export type Sung = { line: number; index: number; beat: number; length: number };
export type Bar = { chord: SingChord; beats: number; entries: Entry[]; quiet?: true; riff?: RiffNote[]; over?: true; force?: Force; down?: true; part?: string; half?: true; rise?: [from: number, to: number]; sung?: Sung[]; shown?: Sung[] };
/** `part`: el nombre de la sección, solo en su primera línea. `music`: suena y no se canta; ahí `part` dice qué es. */
/** `cuts`: en qué letra empieza cada sílaba, sin contar los espacios, si se midió cuándo se canta. */
export type SingLine = { text: string; part: string | null; music?: true; cuts?: number[] };
export type Arrangement = { bars: Bar[]; lines: SingLine[]; signature: string; meter?: 6; feel?: Feel; sound?: 'organ'; rhythm?: Rhythm; quick?: true };
/** Cuántos pulsos dura cada acorde, de 1 a 32. La clave es su lugar entre los acordes del texto guardado. */
/** `meter: 6`: va en 6/8 y el pulso es la corchea; el tempo se da en negras. Es de la canción, no de sus acordes: vale aunque cambien. */
/** `voice`: cuántos pulsos antes de su primer acorde se empieza a cantar cada línea, medido en la grabación; negativo, después. Sin eso se calcula por las sílabas. */
/** `drive`: el piano empuja en corcheas, como una banda de rock, y no como en una balada. `steady`: toca como en una balada, pero un acorde largo se vuelve a marcar en cada compás. Es de la canción, como `meter`. */
export type Feel = 'drive' | 'steady';
/** Con qué frases toca la percusión, si alguien eligió otras que las que salen del tempo. */
export type Rhythm = 'slow' | 'medium' | 'fast';
/** Cuánto toca la banda: 0, sin percusión y un acorde muy suave por compás; 1, dos acordes suaves por compás; 2, lo de siempre; 3, el acorde lleno en cada pulso. */
export type Force = 0 | 1 | 2 | 3;
/** `force`: desde qué pulso de la canción cambia la fuerza, medido en la grabación. Es de ese orden: con otro no se usa. */
/** `riffs`: melodías de la grabación, y en qué acordes empieza cada una. Siguen por los acordes que haga falta, hasta su última nota o los pulsos que digan: ahí entran los silencios. Con `over` suenan encima del acompañamiento: son golpes de la banda, y no una melodía sola. Con `swell` siguen la fuerza de la banda (`force`): es el acompañamiento, escrito con las entradas de la grabación. */
export type Timing = {
  signature: string;
  beats: Record<string, number>;
  meter?: 6;
  feel?: Feel;
  rhythm?: Rhythm;
  /** Rápida y ya revisada: la percusión va a tempo con el piano. Sin esto, a más de 112 cuenta a la mitad. */
  quick?: true;
  voice?: Record<string, number>;
  riffs?: { notes: RiffNote[]; at: number[]; beats?: number; over?: true; swell?: true }[];
  force?: { route: string; from: [pulse: number, force: Force][] };
  /** Con qué suena lo que toca el piano, si en la grabación es otro teclado. */
  sound?: 'organ';
  /** Dónde el órgano entra suave y crece hasta su volumen: del primer acorde al último. */
  rise?: [first: number, last: number][];
  /** Las partes que empiezan en la mitad de un compás, por su primer acorde. */
  half?: number[];
  /**
   * Cuándo se canta cada sílaba en la grabación, por línea del recorrido: letra donde empieza, comienzo y final, de a tres. Los pulsos
   * van desde el primer acorde de esa línea. Es de ese orden: con otro no se usa.
   */
  words?: { route: string; lines: Record<string, number[]> };
};

export const USUAL_BEATS = 4;
/** Los pulsos de un compás, que es lo que dura un acorde si nadie dijo otra cosa. */
export const barOf = (of: { meter?: 6 } | null | undefined): 4 | 6 => (of?.meter === 6 ? 6 : USUAL_BEATS);
export const BEATS_RANGE = { min: 1, max: 32 };
const FEWEST_CHORDS = 4;
/** Pulsos de cuenta al empezar desde una línea. En 6/8 tres corcheas no alcanzan: va el compás entero. */
const countOf = (of: Arrangement) => (of.meter === 6 ? 6 : 3);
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

/** Los renglones con acordes de cada línea que se muestra. Los que no tienen línea propia van con la suya. */
export function chordRows(chart: Chart, route: string[]): Segment[][][] {
  const rows: Segment[][][] = [];
  // Al comenzar una parte, un acorde suelto es de la línea que sigue; después, de la que pasó.
  let waiting: Segment[][] = [];
  let opening = true;
  for (const { first, segments, line } of routeLines(chart, route)) {
    if (first) opening = true;
    if (line !== null) {
      rows[line] = [...waiting, segments];
      waiting = [];
      opening = false;
    } else if (chordsIn(segments)) (opening ? waiting : rows.at(-1)!).push(segments);
  }
  return rows;
}

const chordsIn = (segments: Segment[]) => segments.filter(({ chord }) => chord !== null).length;

/** Lo corregido, si es de estos acordes. Lo que no se entiende vale un compás. */
export function beatsOf(timing: Timing | null, signature: string, index: number): number {
  const beats = timing?.signature === signature ? timing.beats?.[index] : undefined;
  return Number.isInteger(beats) && beats! >= BEATS_RANGE.min && beats! <= BEATS_RANGE.max ? beats! : barOf(timing);
}

/** Las sílabas de lo que se canta de un texto. Una palabra cortada por un acorde cuenta por partes. */
function syllables(text: string): number {
  const plain = text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  const words = plain.match(/[\p{L}\p{N}]+/gu) ?? [];
  return words.reduce((sum, word) => sum + (word === 'y' ? 1 : word.match(/[aeiou]+/g)?.length || LATE), 0);
}

/** Lo que se lee de un renglón, sin los acordes. */
export const lineText = (segments: Segment[]) => segments.map(({ text }) => text).join('').replace(/\s+/g, ' ').trim();

/**
 * Lo que se canta mientras suena un acorde: el resto de su renglón y, si se adelantan, comienzos de los que siguen. `before`: pulsos
 * desde el primer acorde de la línea que empieza hasta este; -1 si la voz va antes que sus acordes.
 */
type Slot = { chord: SingChord | null; beats: number; own: number; early: { line: number | null; syllables: number; before: number }[]; starts: number | null; before: number; riff?: RiffNote[]; over?: true; force?: Force; down?: true; part?: string; half?: true; rise?: [from: number, to: number] };

/**
 * Pasa los acordes a compases. Las palabras que siguen a un acorde en su renglón arrancan con él; las del renglón
 * siguiente que van antes de su primer acorde se cantan al final, justo antes del cambio.
 * `null` si tiene menos de 4 acordes o no tiene letra.
 */
export function arrange(chart: Chart, original: MusicalKey, route: string[], timing: Timing | null): Arrangement | null {
  const signature = signatureOf(chart);
  const usual = barOf(timing);
  // Las sílabas duran lo mismo en 6/8, pero ahí el pulso es la mitad.
  const pace = usual === 6 ? 2 : 1;
  const lines: SingLine[] = [];
  /** Las líneas con la voz medida: desde qué acorde y cuánto antes. */
  const heard: { line: number; slot: number; early: number }[] = [];
  const intro: Slot = { chord: null, beats: usual, own: 0, early: [], starts: null, before: 0 };
  const slots = [intro];
  /** Las líneas con las sílabas medidas, y el acorde desde el que se cuentan. */
  const sung: { line: number; slot: number; words: number[] }[] = [];
  const measured = timing?.signature === signature && timing.words?.route === route.join(' ') ? timing.words.lines : {};
  let named = false;
  // Los pulsos de los acordes que van antes de la voz: los de su renglón y, al comenzar una parte, uno suelto arriba.
  let ahead = 0;
  let carry = false;
  /** Lo que queda del riff que está sonando, en pulsos desde el acorde que sigue. */
  let riff: RiffNote[] = [];
  let left = 0;
  let over = false;
  let swell = false;
  let down = false;
  /** Los pulsos que van desde el primer acorde, para saber con qué fuerza se toca. */
  let gone = 0;
  const forces = timing?.signature === signature && timing.force?.route === route.join(' ') ? timing.force.from : [];

  for (const { part, first, segments, music } of routeLines(chart, route)) {
    if (first) {
      down = true;
      named = false;
      ahead = 0;
      carry = true;
    }
    const shown = hasWords(segments);
    let opens = music !== null;
    if (opens) carry = false;
    if (!carry) ahead = 0;
    if (music !== null) lines.push({ text: '', part: music, music: true });
    let started = !shown;
    if (shown) {
      lines.push({ text: lineText(segments), part: named ? null : part });
      named = true;
      const words = measured[lines.length - 1];
      // Si acortaron el renglón, la medida es de otra letra.
      if (words && words.at(-3)! < lettersIn(lines.at(-1)!.text)) {
        lines.at(-1)!.cuts = words.filter((_, i) => i % 3 === 0);
        sung.push({ line: lines.length - 1, slot: segments.some(({ chord }) => chord !== null) ? slots.length : slots.length - 1, words });
      }
    }
    let own = false;
    for (const { chord, text, index } of segments) {
      if (chord !== null) {
        const early = shown && !own && timing?.signature === signature ? timing.voice?.[index] : undefined;
        if (Number.isFinite(early)) heard.push({ line: lines.length - 1, slot: slots.length, early: early! });
        own = true;
        const beats = beatsOf(timing, signature, index);
        slots.push({ chord: readChord(chord, original, timing?.feel === 'drive'), beats, own: 0, early: [], starts: opens ? lines.length - 1 : null, before: 0 });
        if (down) Object.assign(slots.at(-1)!, { down: true, part });
        if (down && timing?.signature === signature && timing.half?.includes(index)) slots.at(-1)!.half = true;
        down = false;
        const starts = timing?.signature === signature ? timing.riffs?.find(({ at }) => at.includes(index)) : undefined;
        if (starts) {
          riff = starts.notes;
          over = Boolean(starts.over);
          swell = Boolean(starts.swell);
          left = starts.beats ?? Math.ceil(Math.max(...riff.map(([beat, length]) => beat + length)));
        }
        if (left > 0) slots.at(-1)!.riff = riff.filter(([beat]) => beat < beats);
        if (left > 0 && over) slots.at(-1)!.over = true;
        const force = forces.findLast(([from]) => from <= gone)?.[1];
        if (force !== undefined && force !== 2) slots.at(-1)!.force = force;
        if (swell && left > 0 && force !== undefined && force !== 2) slots.at(-1)!.riff = slots.at(-1)!.riff!.map(([beat, length, step, strength = 0.5]) => [beat, length, step, Math.round(strength * SWELL[force] * 1000) / 1000]);
        const rise = timing?.signature === signature ? timing.rise?.find(([a, z]) => index >= a && index <= z) : undefined;
        if (rise) {
          const sum = (from: number, to: number) => Array.from({ length: to - from }, (_, i) => beatsOf(timing, signature, from + i)).reduce((a, b) => a + b, 0);
          const [before, all] = [sum(rise[0], index), sum(rise[0], rise[1] + 1)];
          slots.at(-1)!.rise = [before / all, (before + beats) / all];
        }
        gone += beats;
        riff = later(riff, beats);
        left -= beats;
        if (!started || carry) ahead += beats;
        opens = false;
      }
      const count = syllables(text);
      if (!count) continue;
      const slot = slots.at(-1)!;
      const line = started ? null : lines.length - 1;
      started = true;
      carry = false;
      const before = ahead ? ahead - slot.beats : -1;
      if (!own) slot.early.push({ line, syllables: count, before });
      else {
        slot.own += count;
        if (line !== null) {
          slot.starts = line;
          slot.before = before;
        }
      }
    }
  }

  const chords = slots.filter(({ chord }) => chord);
  if (chords.length < FEWEST_CHORDS || lines.every(({ music }) => music)) return null;

  const opening = chords[0].chord!;
  const bars: Bar[] = [{ chord: opening, beats: usual, entries: [] }];
  /** Dónde empieza cada acorde, en pulsos. */
  const starts: number[] = [];
  let sum = usual;
  slots.forEach((slot, i) => {
    starts.push(sum);
    sum += slot.beats;
    const entries = slotEntries(slot, pace);
    if (slot.chord || i === 0) {
      bars.push({ chord: slot.chord ?? opening, beats: slot.beats, entries, ...(slot.riff && { riff: slot.riff }), ...(slot.over && { over: true }), ...(slot.force !== undefined && { force: slot.force }), ...(slot.down && { down: true, part: slot.part }), ...(slot.half && { half: true }), ...(slot.rise && { rise: slot.rise }) });
    } else {
      // No se entiende: sigue sonando el anterior.
      const bar = bars.at(-1)!;
      bar.entries.push(...entries.map((entry) => ({ ...entry, beat: bar.beats + entry.beat })));
      bar.beats += slot.beats;
    }
  });
  for (const { line, slot, early } of heard) sing(bars, line, starts[slot], early);
  for (const { line, slot, words } of sung) {
    for (let i = 0; i < words.length; i += 3) place(bars, { line, index: i / 3, beat: starts[slot] + words[i + 1], length: words[i + 2] - words[i + 1] });
  }
  const written = chordRows(chart, route).flatMap((row, line) => Array.from({ length: row.reduce((sum, segments) => sum + chordsIn(segments), 0) }, (_, index) => ({ line, index })));
  // Pasa de largo los que no son de ninguna línea: nunca se pinta uno por otro.
  if (written.length === slots.length - 1) written.forEach((chord, i) => place(bars, { ...chord, beat: starts[i + 1], length: Math.min(pace, slots[i + 1].beats) }, 'shown'));
  return { bars, lines, signature, ...(usual === 6 && { meter: 6 }), ...(timing?.feel && { feel: timing.feel }), ...(timing?.sound && { sound: timing.sound }), ...(timing?.rhythm && { rhythm: timing.rhythm }), ...(timing?.quick && { quick: true as const }) };
}

/** Cuánto se agranda o se achica lo escrito con `swell`, según la fuerza de la banda. Las mismas medidas que el acompañamiento en `band.ts`. */
const SWELL: Record<Force, number> = { 0: 0.55, 1: 0.7, 2: 1, 3: 1.2 };

/** Las notas que quedan pasados esos pulsos. */
const later = (riff: RiffNote[], beats: number) =>
  riff.filter(([beat]) => beat >= beats).map(([beat, ...note]): RiffNote => [beat - beats, ...note]);

/** `band`: el bajo ya da la raíz, y la derecha toca la séptima si la hay. */
function readChord(text: string, original: MusicalKey, band = false): SingChord | null {
  const chord = parseChord(text);
  if (!chord) return null;
  const tonic = interval('C', original);
  const root = (chord.root - tonic + 12) % 12;
  const seventh = band && /maj7|7M|M7/.test(chord.quality) ? 11 : band && /^m?7$/.test(chord.quality) ? 10 : null;
  const [low, ...rest] = triad(chord.quality);
  return { root, steps: seventh === null ? [low, ...rest] : [...rest, seventh], bass: chord.bass === null ? root : (chord.bass - tonic + 12) % 12 };
}

/** Pone la entrada de una línea donde se la oye en la grabación. Nunca antes que la línea anterior ni después que la que sigue. */
function sing(bars: Bar[], line: number, chord: number, early: number) {
  const at: number[] = [];
  let sum = 0;
  for (const { beats, entries } of bars) {
    for (const entry of entries) at[entry.line] = sum + entry.beat;
    sum += beats;
  }
  if (at[line] === undefined) return;
  const beat = Math.min(Math.max(chord - early, (at[line - 1] ?? 0) + (line ? 1 : 0)), sum - 1);
  for (const bar of bars) bar.entries = bar.entries.filter((entry) => entry.line !== line);
  let start = 0;
  const bar = bars.find(({ beats }) => beat < start + beats || ((start += beats), false))!;
  bar.entries.push({ line, beat: beat - start, ...(beat > chord && { ahead: beat - chord }) });
  bar.entries.sort((a, b) => a.line - b.line);
}

/** Pone una sílaba, o un acorde escrito, en el compás donde va; `beat` llega contado desde el comienzo. */
function place(bars: Bar[], { beat, ...rest }: Sung, what: 'sung' | 'shown' = 'sung') {
  let start = 0;
  const bar = bars.find(({ beats }) => beat < start + beats || ((start += beats), false));
  if (bar && beat >= 0) (bar[what] ??= []).push({ ...rest, beat: beat - start });
}

function slotEntries({ beats, own, early, starts, before }: Slot, pace: number): Entry[] {
  const entries: Entry[] = starts === null ? [] : [{ line: starts, beat: 0, ...(before > 0 && { ahead: before }) }];
  let left = early.reduce((sum, { syllables }) => sum + syllables, 0);
  // Si no entran a su paso, van más rápido; y la mitad del compás es siempre para ellas.
  const step = left && Math.min(EARLY * pace, (beats - Math.min(own * LATE * pace, beats / 2)) / left);
  for (const { line, syllables, before } of early) {
    const beat = beats - left * step;
    if (line !== null) entries.push({ line, beat, ...(before >= 0 && { ahead: before + beat }) });
    left -= syllables;
  }
  return entries;
}

/**
 * Desde una línea, también la introducción: primero solo metrónomo y pad, y el piano recién donde le toca. En una parte sin letra,
 * en su primer acorde; si se canta, con la voz, o con su acorde si va antes. Si la voz se adelanta, la espera. Con el final de la parte anterior en el piano no se entendía dónde entrar.
 */
export function entrance(arrangement: Arrangement, line: number): { arrangement: Arrangement; beat: number } {
  const { bars, lines } = arrangement;
  const found = bars.findIndex(({ entries }) => entries.some((entry) => entry.line === line));
  if (found < 0) return { arrangement, beat: 0 };
  const { beat, ahead } = bars[found].entries.find((entry) => entry.line === line)!;
  const voice = pulse(beat);
  const early = ahead === undefined || lines[line].music ? 0 : pulse(ahead);
  // Dónde sigue la canción tal cual: en su primer acorde o, si no lo tiene antes, en la voz.
  let first = found;
  let cut = voice - early;
  while (cut < 0) cut += bars[--first].beats;
  const count = Math.max(0, countOf(arrangement) - early);
  const { chord, beats, entries, riff, over, force, rise } = bars[first];
  const after = bars.slice(first + 1);
  const rest: Bar = {
    chord,
    // Si entra cuando ya termina el último acorde, se toca un compás más para cantarla.
    beats: beats - cut || (after.length ? 0 : barOf(arrangement)),
    entries: entries.filter((entry) => entry.line >= line).map((entry) => ({ ...entry, beat: entry.beat - cut })),
    ...(riff && { riff: later(riff, cut) }),
    ...(over && { over }),
    ...(force !== undefined && { force }),
    ...(rise && { rise }),
  };
  const head: Bar[] =
    cut > 0 && !early && after.length
      ? [{ chord, beats: count + rest.beats, entries: rest.entries.map((entry) => ({ ...entry, beat: entry.beat + count })), quiet: true }]
      : [...(count ? [{ chord, beats: count, entries: [], quiet: true as const }] : []), rest];
  // Las sílabas, en su lugar: también las que se adelantan y quedan en la cuenta.
  let from = count - cut - bars.slice(0, first).reduce((sum, { beats }) => sum + beats, 0);
  for (const bar of bars.slice(0, first + 1)) {
    for (const what of ['sung', 'shown'] as const) {
      for (const word of bar[what] ?? []) if (word.line >= line) place(head, { ...word, beat: from + word.beat }, what);
    }
    from += bar.beats;
  }
  // El acento se cuenta desde que empezó la parte: la anterior puede terminar con un compás más corto.
  const part = bars.slice(0, first + 1).findLastIndex(({ down }) => down);
  const before = bars.slice(Math.max(0, part), first).reduce((sum, { beats }) => sum + beats, bars[part]?.half ? barOf(arrangement) / 2 : 0);
  return { arrangement: { ...arrangement, bars: [...head, ...after] }, beat: before + cut - count };
}

/** El primer pulso entero desde ahí. */
const pulse = (beat: number) => Math.max(0, Math.ceil(beat - HAIR));

/** Las partes sin letra, en pulsos desde el comienzo. `to`: dónde terminan; `null`, con la canción. `sung`: ahí entra la voz. */
export function restsOf({ bars, lines }: Arrangement): { from: number; to: number | null; sung: boolean }[] {
  const at: number[] = [];
  let sum = 0;
  for (const { beats, entries } of bars) {
    for (const { line, beat } of entries) at[line] = sum + pulse(beat);
    sum += beats;
  }
  return lines.flatMap(({ music }, i) => {
    // Cada parte cuenta hasta que termina ella: si sigue otra de música, llega a uno y empieza de nuevo. Antes de donde se empezó no hay nada.
    if (!music || at[i] === undefined) return [];
    const next = lines[i + 1];
    return [{ from: at[i], to: next ? at[i + 1] : null, sung: Boolean(next && !next.music) }];
  });
}

/**
 * Desde dónde suena una línea: 3 pulsos enteros antes, o desde su acorde si va antes todavía.
 * `skip`: pulsos que se saltean de ese compás. `lead`: pulsos de cuenta.
 */
export function startAt(arrangement: Arrangement, line: number): { bar: number; skip: number; lead: number } {
  const { bars, lines } = arrangement;
  let bar = bars.findIndex(({ entries }) => entries.some((entry) => entry.line === line));
  if (bar < 0) return { bar: 0, skip: 0, lead: 0 };
  const entry = bars[bar].entries.find((entry) => entry.line === line)!;
  const beat = pulse(entry.beat);
  const before = bars.slice(0, bar).reduce((sum, { beats }) => sum + beats, 0) + beat;
  const lead = Math.min(before, Math.max(countOf(arrangement), lines[line]?.music ? 0 : pulse(entry.ahead ?? 0)));
  let skip = beat - lead;
  while (skip < 0) {
    bar--;
    skip += bars[bar].beats;
  }
  return { bar, skip, lead };
}

/** Las vueltas más comunes, desde la tónica: I–V–vi–IV, y en menor i–VI–III–VII. */
const COMMON = {
  major: [[0, ''], [7, ''], [9, 'm'], [5, '']],
  minor: [[0, 'm'], [8, ''], [3, ''], [10, '']],
} as const;

/** Para probar un tono en una canción sin acordes cargados: una vuelta de ocho, un compás cada uno, para cantar encima. */
export function practice(minor: boolean): Arrangement {
  const turn = COMMON[minor ? 'minor' : 'major'];
  const chords = [...turn, ...turn].map(([root, quality]): SingChord => ({ root, steps: triad(quality), bass: root }));
  return {
    bars: [
      { chord: chords[0], beats: USUAL_BEATS, entries: [] },
      ...chords.map((chord, i): Bar => ({ chord, beats: USUAL_BEATS, entries: i ? [] : [{ line: 0, beat: 0 }], ...(i % turn.length === 0 && { down: true as const }) })),
    ],
    lines: [{ text: '', part: 'Vuelta de acordes', music: true }],
    signature: '',
  };
}
