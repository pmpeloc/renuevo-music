import type { Arrangement } from './arrange.ts';
import { secondsAt } from './video/timeline.ts';

/** De dónde a dónde va la canción y en qué segundo entra cada línea. Con las pistas, en segundos del video; si no, contando pulsos. */
export type Course = { from: number; to: number; lines: number[] };

/** Un silencio se ve como un punto. */
const LOWEST = 0.06;

export function courseOf({ bars, meter }: Arrangement, track: { grid: number[]; seconds: number } | null, bpm: number): Course {
  const pulse = 60 / bpm / (meter === 6 ? 2 : 1);
  const at = (beat: number) => (track ? secondsAt(track.grid, beat) : beat * pulse);
  const lines: number[] = [];
  let start = 0;
  for (const { beats, entries } of bars) {
    for (const { line, beat } of entries) lines[line] ??= at(start + beat);
    start += beats;
  }
  return { from: Math.max(0, at(0)), to: track ? track.seconds : at(start), lines };
}

/** Cuánto va de la canción, de 0 a 1. */
export const fractionAt = ({ from, to }: Course, at: number) => Math.max(0, Math.min(1, (at - from) / (to - from)));

/** Por dónde va el teclado, que avisa solo cuando entra cada línea: sigue desde ahí y espera en la próxima. */
export const guessAt = ({ from, lines, to }: Course, line: number | null, elapsed: number) => (line === null ? from : Math.min(lines[line] + elapsed, lines[line + 1] ?? to));

/** La altura de cada barra, de 0 a 1. `wave`: el volumen de cada segundo del video. Solo cuenta el pedazo que se toca. */
export function heightsOf(wave: number[], { from, to }: Course, count: number): number[] {
  const step = (to - from) / count;
  const levels = Array.from({ length: count }, (_, i) => {
    const first = Math.floor(from + i * step);
    const part = wave.slice(first, Math.max(first + 1, Math.ceil(from + (i + 1) * step)));
    return part.reduce((sum, level) => sum + level, 0) / (part.length || 1);
  });
  const top = Math.max(...levels) || 1;
  return levels.map((level) => Math.max(LOWEST, level / top));
}

/** En qué parte cae un toque. `starts`: la primera línea de cada parte. */
export const partAt = (course: Course, starts: number[], fraction: number) => Math.max(0, starts.findLastIndex((line) => fractionAt(course, course.lines[line]) <= fraction));

export function clockText(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}
