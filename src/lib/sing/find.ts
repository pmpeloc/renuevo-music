import type { KeyAttempt, MusicalKey } from '../../types/index.ts';
import type { Chart } from '../chart.ts';
import { readKey, type Hints, type Reading } from '../voice/key.ts';
import { listenInParts, type Take } from '../voice/notes.ts';
import type { RecorderProblem } from '../voice/recorder.ts';
import { signatureOf } from './arrange.ts';

/** Lo que salió de cantar una parte. */
export type Heard = { take: Take; reading: Reading };
/** Un tono encontrado con la voz, y las notas que cantó. `attempt`: dónde quedó anotado; `null` si no se pudo guardar. */
export type Found = Extract<Reading, { ok: true }> & { take: Take; attempt: Promise<string | null> };

/** Con cuántos segundos de voz clara alcanza, y a los cuántos se corta. */
export const FIND = { enough: 10, longest: 90 };

/** Por qué no salió, y qué hacer. */
export const TROUBLE: Record<RecorderProblem | 'quiet' | 'short' | 'drift', string> = {
  denied: 'No tenemos permiso para usar el micrófono. Activalo para esta página en los ajustes del navegador y probá de nuevo.',
  missing: 'No encontramos un micrófono en este dispositivo. Conectá uno o probá desde el celular.',
  interrupted: 'Se cortó la grabación y la descartamos. Empezá de nuevo.',
  quiet: 'No te escuchamos bien. Probá en un lugar más silencioso y con el celular más cerca.',
  short: 'No te escuchamos bien. Probá en un lugar más silencioso y cantá un poco más.',
  drift: 'Empezaste en un tono y terminaste en otro. Probá de nuevo con una parte más corta.',
};

/** Los acordes cargados ayudan a decidir. `null` si no hay. */
export function hintsOf(chart: Chart | null, original: MusicalKey): Hints {
  const chords = chart ? signatureOf(chart).split('\n').filter(Boolean) : [];
  return chords.length ? { original, chords } : null;
}

export async function hearKey(samples: Float32Array, sampleRate: number, hints: Hints, line: Promise<unknown> | null = null): Promise<Heard> {
  const take = await listenInParts(samples, sampleRate);
  return { take, reading: readKey(take, hints, await line) };
}

type Change = Partial<Pick<KeyAttempt, 'status' | 'used' | 'real_key'>>;

/** Completa el intento a medida que se sabe más, en orden. Dice si quedó guardado; nunca falla ni hace esperar al piano. */
export function notebook(attempt: Promise<string | null>, save: (id: string, change: Change) => Promise<boolean>): (change: Change) => Promise<boolean> {
  let last: Promise<unknown> = Promise.resolve();
  return (change) => {
    const next = last.then(async () => {
      const id = await attempt;
      return id !== null && (await save(id, change));
    }).catch(() => false);
    last = next;
    return next;
  };
}

/** Menos que esto entre la grave y la aguda no es una voz: midió dos veces la misma nota. */
const FEWEST_SEMITONES = 5;

/** Qué pasa con la nota que se acaba de medir. Sin `low`, es la grave. */
export function rangeProblem(low: number | null, note: number | null): 'quiet' | 'close' | null {
  if (note === null) return 'quiet';
  return low !== null && note - low < FEWEST_SEMITONES ? 'close' : null;
}
