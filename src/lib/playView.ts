import { hasWords, type Segment } from './chart.ts';
import { renderChord, shiftKey, type Notation } from './chords.ts';
import type { MusicalKey } from '../types/index.ts';
import type { ViewPrefs } from './viewPrefs.ts';

/** Los renglones que tienen algo para mostrar en ese modo, sin los blancos del final. */
export function shownLines(lines: Segment[][], content: ViewPrefs['content']): Segment[][] {
  const shown = lines.filter((line) => {
    if (content === 'chords') return line.some(({ chord }) => chord);
    if (content === 'lyrics') return hasWords(line);
    return true;
  });
  let end = shown.length;
  while (end && shown[end - 1].every(({ chord, text }) => !chord && !text.trim())) end--;
  return shown.slice(0, end);
}

/** Qué lugar del recorrido marcar cuando en la pantalla se llega a `id`: el siguiente, si la sección se repite. */
export function followRoute(route: string[], current: number, id: string): number {
  if (route[current] === id) return current;
  const next = route.indexOf(id, current + 1);
  if (next >= 0) return next;
  const first = route.indexOf(id);
  return first >= 0 ? first : current;
}

/** El nombre de un tono. Con grados se escribe en americano: el grado de un tono es siempre I. */
export function keyName(key: MusicalKey, notation: Notation): string {
  return renderChord(key, {
    original: key,
    sounding: key,
    capo: 0,
    notation: notation === 'latin' ? 'latin' : 'american',
  });
}

/** «Sol (G)»: para lo que lee todo el equipo, cada uno con su cifrado. */
export const bothNames = (key: MusicalKey) => `${keyName(key, 'latin')} (${keyName(key, 'american')})`;

/** Qué se toca y qué suena con ese capo. */
export function capoText(sounding: MusicalKey, capo: number, notation: Notation): string {
  const key = keyName(sounding, notation);
  return capo
    ? `Capo ${capo}: tocás en ${keyName(shiftKey(sounding, -capo), notation)}, suena en ${key}`
    : `Sin capo: tocás y suena en ${key}`;
}
