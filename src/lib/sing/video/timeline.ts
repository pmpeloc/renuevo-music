import type { Chart } from '../../chart.ts';
import type { Beat } from './engine.ts';
import { beatsOf, restsOf, routeLines, signatureOf, type Arrangement, type Timing } from '../arrange.ts';

/** Cada cuántos pulsos hay un punto en la grilla: un compás. */
const BAR = 4;
/** Cuánto antes de la voz se marca la línea, en pulsos. El mismo de `band.ts`. */
const LOOK = 0.5;

/** `time`: en segundos del video. */
export type Cue = { time: number } & (
  | { kind: 'line'; line: number }
  | { kind: 'sung'; line: number; index: number; seconds: number }
  | { kind: 'chord'; line: number; index: number; seconds: number }
  | { kind: 'rest'; bars: number }
  | { kind: 'count'; n: 3 | 2 | 1 | null }
);

/**
 * La huella de todo lo que decide en qué compás cae cada cosa: los acordes, el orden de las partes y cuánto dura cada uno. Si cambia, los
 * segundos medidos en el video ya no valen.
 */
export function printOf(chart: Chart, route: string[], timing: Timing | null): string {
  const signature = signatureOf(chart);
  const measured = timing?.signature === signature ? timing : null;
  const beats = routeLines(chart, route).flatMap(({ segments }) => segments.flatMap(({ index }) => (index < 0 ? [] : [beatsOf(timing, signature, index)])));
  const text = JSON.stringify([signature, route, beats, timing?.meter ?? 4, measured?.half ?? []]);
  // FNV-1a, dos veces: corta y suficiente para notar un cambio.
  return [0x811c9dc5, 0x1000193].map((seed) => [...text].reduce((hash, letter) => Math.imul(hash ^ letter.codePointAt(0)!, 0x01000193) >>> 0, seed).toString(16).padStart(8, '0')).join('');
}

/** En qué segundo del video cae un pulso del arreglo. `grid`: los segundos del pulso 0, el 4, el 8… */
export function secondsAt(grid: number[], beat: number): number {
  const i = Math.max(0, Math.min(grid.length - 2, Math.floor(beat / BAR)));
  return grid[i] + (beat / BAR - i) * (grid[i + 1] - grid[i]);
}

/** Todo lo que hay que mostrar durante la canción, en orden. */
export function cuesOf(arrangement: Arrangement, grid: number[]): Cue[] {
  const at = (beat: number) => secondsAt(grid, beat);
  const cues: Cue[] = [];
  let start = 0;
  for (const { beats, entries, sung, shown } of arrangement.bars) {
    for (const { line, beat } of entries) cues.push({ kind: 'line', time: at(start + beat - LOOK), line });
    for (const [kind, marks] of [['sung', sung], ['chord', shown]] as const)
      for (const { line, index, beat, length } of marks ?? []) {
        const time = at(start + beat);
        cues.push({ kind, time, line, index, seconds: at(start + beat + length) - time });
      }
    start += beats;
  }
  for (const { from, to, sung } of restsOf(arrangement)) {
    if (to === null) continue;
    for (let beat = to - BAR; beat >= from; beat -= BAR) cues.push({ kind: 'rest', time: at(beat), bars: (to - beat) / BAR });
    if (sung && to - from >= BAR) for (const [back, n] of COUNT) cues.push({ kind: 'count', time: at(to - back), n });
  }
  return cues.sort((a, b) => a.time - b.time);
}

const COUNT = [[3, 3], [2, 2], [1, 1], [0, null]] as const;

/** En qué pulso entra una línea. Si al video le falta el principio, desde el comienzo entra en el primer compás que se escucha. */
function entryOf({ bars }: Arrangement, grid: number[], line: number): number {
  let start = 0;
  let entry = 0;
  for (const { beats, entries } of bars) {
    const found = entries.find((each) => each.line === line);
    if (found) entry = start + found.beat;
    start += beats;
  }
  if (line === 0) while (secondsAt(grid, entry) < -0.05) entry += BAR;
  return entry;
}

/** Desde dónde suena el video para cantar desde esa línea: un compás antes, con la cuenta. La del comienzo va entera: antes del video hay silencio. */
export function startOf(arrangement: Arrangement, grid: number[], line: number): { at: number; counts: { time: number; n: 3 | 2 | 1 | null }[] } {
  const entry = entryOf(arrangement, grid, line);
  const first = line === 0 ? -Infinity : 0;
  const counts = COUNT.map(([back, n]) => ({ time: secondsAt(grid, entry - back), n })).filter(({ time }) => time >= first);
  return { at: Math.max(first, secondsAt(grid, entry - BAR)), counts };
}

/** Los golpes del metrónomo. La cuenta es solo la del comienzo de la canción; el último acorde queda sonando solo, como en `band.ts`. */
export function beatsIn(arrangement: Arrangement, grid: number[], line: number): Beat[] {
  const meter = arrangement.meter ?? 4;
  const entry = line === 0 ? Math.ceil(entryOf(arrangement, grid, line)) : -Infinity;
  const beats: Beat[] = [];
  if (line === 0) for (let beat = entry - BAR; beat < entry; beat++) beats.push({ time: secondsAt(grid, beat), accent: beat % BAR === 0 ? 'strong' : 'weak', counting: true });
  let start = 0;
  let count = 0;
  for (const { beats: length, down, half } of arrangement.bars.slice(0, -1)) {
    if (down) count = half ? meter / 2 : 0;
    for (let i = 0; i < length; i++, count++)
      if (start + i >= entry) beats.push({ time: secondsAt(grid, start + i), accent: count % meter === 0 ? 'strong' : 'weak', counting: false });
    start += length;
  }
  return beats;
}
