import type { MusicalKey } from '../../types/index.ts';
import { interval } from '../chords.ts';
import { advise, type VoiceRange } from '../voice/advice.ts';
import { noteName } from '../voice/notes.ts';

export type Fit = { text: string; suggested: MusicalKey | null };

/** Los semitonos de un tono al otro por el camino corto. A mitad de la octava se puede ir para los dos lados: van los dos. */
const between = (from: MusicalKey, to: MusicalKey): number[] => {
  const up = interval(from, to);
  return [up, up - 12].filter((shift) => Math.abs(shift) <= 7).sort((a, b) => Math.abs(a) - Math.abs(b));
};

/** Una nota con el nombre que le da `name` a su tono: «A2» o «La2». */
export const noteText = (midi: number, name: (key: MusicalKey) => string) => {
  const note = noteName(midi);
  return name(note.slice(0, -1) as MusicalKey) + note.slice(-1);
};

const TIGHT = {
  ok: ' Te queda cómodo.',
  high: ' La nota más alta te queda justa.',
  low: ' La nota más grave te queda justa.',
  both: ' Es más de lo que mediste, para arriba y para abajo.',
  unknown: '',
};

/** Lo que cantó en `sungIn`, llevado a `key`: de qué nota a qué nota va, y cómo le queda si midió su voz. */
export function fitText(sung: VoiceRange, sungIn: MusicalKey, key: MusicalKey, range: VoiceRange | null, name = (key: MusicalKey): string => key): Fit {
  const ways = between(sungIn, key).map((shift) => {
    const here = { low: sung.low + shift, high: sung.high + shift };
    return { here, advice: advise(key, here, range) };
  });
  const { here, advice } = ways.find(({ advice }) => advice.fit === 'ok') ?? ways[0];
  return {
    text: `En ${name(key)} vas de ${noteText(here.low, name)} a ${noteText(here.high, name)}.${TIGHT[advice.fit]}`,
    suggested: 'suggested' in advice && advice.suggested !== key ? advice.suggested : null,
  };
}
