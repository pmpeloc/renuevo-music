import type { SongTempo } from '../../types/index.ts';
import { hasWords, type Chart } from '../chart.ts';
import { barOf, beatsOf, lineText, routeLines, type Timing } from './arrange.ts';

export const BPM_RANGE = { min: 40, max: 220 };

/** Cuántos pulsos dura cada acorde que no dura lo de siempre, por su lugar en el texto guardado. */
export type Beats = Record<number, number>;
/** `bpm: null`: no se sabe y nadie lo eligió. */
export type TempoDraft = { bpm: number | null; beats: Beats };

export type FixRow = {
  part: string | null;
  text: string;
  /** Qué línea es al cantar; `null` si no se muestra ahí. */
  line: number | null;
  chords: { chord: string; index: number }[];
};

/** Los renglones del recorrido, también los que no tienen letra: una introducción se corrige igual. */
export function fixRows(chart: Chart, route: string[]): FixRow[] {
  return routeLines(chart, route).map(({ part, first, segments, line }) => ({
    part: first ? part : null,
    text: hasWords(segments) ? lineText(segments) : '',
    line,
    chords: segments.flatMap(({ chord, index }) => (chord === null ? [] : [{ chord, index }])),
  }));
}

/** Lo corregido, si es de estos acordes. */
export function savedBeats(timing: Timing | null, signature: string): Beats {
  const chords = signature ? signature.split('\n').length : 0;
  return Object.fromEntries(
    Array.from({ length: chords }, (_, index) => [index, beatsOf(timing, signature, index)]).filter(([, beats]) => beats !== barOf(timing)),
  );
}

/** Lo que hay que guardar; `null` si no cambió nada. Lo que no cambió no va, para no pisar lo que guardó otra persona. */
export function tempoChange(
  saved: Pick<SongTempo, 'bpm' | 'timing'> | null,
  signature: string,
  { bpm, beats }: TempoDraft,
): Partial<Pick<SongTempo, 'bpm' | 'timing'>> | null {
  const before = savedBeats(saved?.timing ?? null, signature);
  // Lo medido en la grabación no se corrige acá y no se pierde, salvo la voz, los riffs y la fuerza si ya son otros acordes.
  const same = saved?.timing?.signature === signature ? saved.timing : null;
  const meter = {
    ...(saved?.timing?.meter === 6 && { meter: 6 as const }),
    ...(saved?.timing?.feel && { feel: saved.timing.feel }),
    ...(saved?.timing?.sound && { sound: saved.timing.sound }),
    ...(saved?.timing?.rhythm && { rhythm: saved.timing.rhythm }),
    ...(saved?.timing?.quick && { quick: true as const }),
    ...(same?.voice && { voice: same.voice }),
    ...(same?.riffs && { riffs: same.riffs }),
    ...(same?.force && { force: same.force }),
    ...(same?.rise && { rise: same.rise }),
    ...(same?.half && { half: same.half }),
    ...(same?.words && { words: same.words }),
  };
  const after = savedBeats({ signature, beats, ...meter }, signature);
  const change = {
    ...(bpm === (saved?.bpm ?? null) ? {} : { bpm }),
    ...(JSON.stringify(before) === JSON.stringify(after) ? {} : { timing: { signature, beats: after, ...meter } }),
  };
  return Object.keys(change).length ? change : null;
}

/** Un tempo escrito a mano, con coma o con punto y hasta un decimal. `null` si no sirve. */
export function readBpm(text: string): number | null {
  if (!/^\d{2,3}([.,]\d)?$/.test(text.trim())) return null;
  const bpm = Number(text.trim().replace(',', '.'));
  return bpm >= BPM_RANGE.min && bpm <= BPM_RANGE.max ? bpm : null;
}
