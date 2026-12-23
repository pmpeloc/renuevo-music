import { parseChart, sectionName, type ChartIssue } from './chart.ts';
import { parseChord } from './chords.ts';

// ------------------------------------------------------------
// Pegado: importar o dejar tal cual
// ------------------------------------------------------------

const DIRECTIVE = /^\{([^{}]+)\}$/;
const ORDER_LINE = /^\s*\{\s*orden\s*:[^{}]*\}\s*$/i;
// Nombres de ChordPro que no llevan «:». Los demás se reconocen por los dos puntos.
const CHORDPRO = /^(?:[se]o[cvbt]|(?:start|end)_of_\w+|chorus|np|new_page|column_break|colb)$/i;

const isChordRow = (line: string) =>
  !line.includes('[') && line.split(/\s+/).every((word) => parseChord(word) !== null);
const isLooseTitle = (line: string) => sectionName(line.replace(/^\[(.+)\]$/, '$1').replace(/:$/, '')) !== null;

/**
 * Si lo pegado tiene que pasar por `importChart`. No hace falta cuando ya está en nuestro formato ni, con un texto
 * empezado (`editing`), cuando es un pedacito que se suma: una palabra, letra sola o renglones con `[G]`.
 */
export function needsImport(text: string, editing = false): boolean {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (editing && lines.length < 2) return false;

  const directives = lines.flatMap((l) => l.match(DIRECTIVE)?.[1].trim() ?? []);
  if (directives.some((d) => CHORDPRO.test(d) || (d.includes(':') && !/^orden\s*:/i.test(d)))) return true;
  if (lines.some(isLooseTitle)) return true;
  if (!directives.length && !editing) return true;

  const inline = lines.some((l) => [...l.matchAll(/\[([^[\]]+)\]/g)].some((m) => parseChord(m[1])));
  return !inline && lines.some(isChordRow);
}

/** Lo importado, para sumarlo a un texto que ya tiene lo suyo: sin recorrido ni el título que se pone cuando no hay. */
export function prepareInsert(body: string): string {
  return body.replace(/^\{orden:[^{}]*\}\n/, '').replace(/^\{Canción\}\n/, '');
}

/**
 * Los avisos del pegado nombran renglones de lo que se pegó, no del texto que quedó. Los que se conservaron se ubican
 * por su contenido; así también siguen a su renglón mientras se edita, y se van cuando se lo corrige.
 */
export function placeNotes(notes: ChartIssue[], body: string): { placed: ChartIssue[]; loose: ChartIssue[] } {
  const lines = body.split('\n').map((l) => l.trim());
  const placed: ChartIssue[] = [];
  const loose: ChartIssue[] = [];
  for (const note of notes) {
    const at = lines.indexOf(note.text);
    if (at >= 0) placed.push({ ...note, line: at + 1 });
    else loose.push(note);
  }
  return { placed, loose };
}

// ------------------------------------------------------------
// Recorrido
// ------------------------------------------------------------

/** Cambia el renglón `{orden}` y nada más. Si el recorrido es el orden escrito, lo saca. */
export function withRoute(body: string, route: string[]): string {
  const rest = body.split('\n').filter((line) => !ORDER_LINE.test(line)).join('\n');
  const written = parseChart(rest).chart.route.join(' ');
  const order = route.join(' ');
  return order && order !== written ? `{orden: ${order}}\n${rest}` : rest;
}

export function moveInRoute(route: string[], index: number, by: -1 | 1): string[] {
  const to = index + by;
  if (to < 0 || to >= route.length) return route;
  const next = [...route];
  [next[index], next[to]] = [next[to], next[index]];
  return next;
}
