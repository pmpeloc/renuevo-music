import { parseChart } from '../../src/lib/chart.ts';
import { arrange, beatsOf, signatureOf } from '../../src/lib/sing/arrange.ts';

/** De lo que armó `armar.py`, lo que se guarda. Sin tiempos si no coinciden con los acordes: la app los estima. */
export function draftOf(made) {
  const { chart, issues } = parseChart(made.body);
  const signature = signatureOf(chart);
  const chords = chart.sections.flatMap(({ lines }) => lines.flat()).filter(({ chord }) => chord !== null).length;
  const draft = { body: made.body, key: made.key, bpm: made.bpm, timing: null, issues };
  if (chords !== made.beats.length) return draft;
  const timing = {
    signature,
    beats: Object.fromEntries(made.beats.flatMap((beats, i) => (beats === made.meter ? [] : [[i, beats]]))),
    ...(made.meter === 6 && { meter: 6 }),
    feel: made.feel,
    voice: made.voice,
  };
  const right = made.beats.every((beats, i) => beats === made.meter || beatsOf(timing, signature, i) === beats);
  return right && arrange(chart, made.key, chart.route, timing) ? { ...draft, timing } : draft;
}
