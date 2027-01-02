import type { SungNote } from './notes.ts';

/**
 * La melodía cantada de la grabación, de a dos números por nota: décimas de semitono desde la tónica (0 a 119) y cuánto dura,
 * en décimas de segundo. La octava no va: cada uno canta en la suya.
 */
export type Line = number[];

/** Cuánto se compara de lo cantado, en décimas de segundo. Con más no acierta más, y en un celular tarda. */
const MOST = 300;
/** Con menos grabación que esto no hay dónde buscar. */
const LEAST = 30;
/** Una nota muy lejos es un error, tanto como una lejos a secas. */
const WORST = 2.5;
/** Quedarse en la misma nota de la grabación, o saltearse una, cuesta un poco: cada uno canta a su velocidad. */
const WAIT = 0.25;
const SKIP = 0.15;

const mod12 = (n: number) => ((n % 12) + 12) % 12;
/** Gritos y ruidos: nadie canta ahí. */
const sung = ({ midi }: SungNote) => midi > 36 && midi < 84;
const tenths = (seconds: number) => Math.max(1, Math.round(seconds * 10));

export const lineOf = (notes: SungNote[], tonic: number): Line =>
  notes.filter(sung).flatMap(({ midi, duration }) => [Math.round(mod12(midi - tonic) * 10) % 120, tenths(duration)]);

/** Una nota cada décima de segundo, sin los silencios. */
function unroll(pairs: [note: number, length: number][], most = Infinity): Float32Array {
  const out: number[] = [];
  for (const [note, length] of pairs) for (let i = 0; i < length && out.length < most; i++) out.push(note);
  return Float32Array.from(out);
}

function readLine(line: unknown): Float32Array | null {
  if (!Array.isArray(line) || line.length % 2 || !line.every((n) => Number.isInteger(n) && n >= 0 && n < 1200)) return null;
  const out = unroll(Array.from({ length: line.length / 2 }, (_, i) => [line[2 * i] / 10, line[2 * i + 1]]));
  return out.length < LEAST ? null : out;
}

/** Lo más parecido a `sung`, cantado en esa tónica, que hay en algún tramo de la grabación: semitonos de diferencia, en promedio. */
function distance(sung: Float32Array, line: Float32Array, tonic: number): number {
  let before = new Float32Array(line.length);
  let now = new Float32Array(line.length);
  for (let i = 0; i < sung.length; i++) {
    const note = mod12(sung[i] - tonic);
    for (let j = 0; j < line.length; j++) {
      const apart = Math.abs(note - line[j]);
      let sum = Math.min(apart, 12 - apart, WORST);
      if (i) {
        let least = before[j] + WAIT;
        if (j > 0 && before[j - 1] < least) least = before[j - 1];
        if (j > 1 && before[j - 2] + SKIP < least) least = before[j - 2] + SKIP;
        sum += least;
      }
      now[j] = sum;
    }
    [before, now] = [now, before];
  }
  return before.reduce((least, value) => Math.min(least, value), Infinity) / sung.length;
}

/** Cuán lejos queda lo cantado de la grabación con cada una de las 12 tónicas. `null`: no hay con qué comparar. */
export function farFrom(notes: SungNote[], line: unknown): number[] | null {
  const recorded = readLine(line);
  const heard = unroll(notes.filter(sung).map(({ midi, duration }) => [mod12(midi), tenths(duration)]), MOST);
  if (!recorded || !heard.length) return null;
  return Array.from({ length: 12 }, (_, tonic) => distance(heard, recorded, tonic));
}
