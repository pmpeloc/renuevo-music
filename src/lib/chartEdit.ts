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

export const SECTION_NAMES = ['Intro', 'Verso', 'Pre-coro', 'Coro', 'Puente', 'Instrumental', 'Final'];

/**
 * Qué cambiar para que en el renglón del cursor empiece esa parte. Si ya empieza una ahí, le cambia el nombre. Los
 * versos se numeran siempre; las demás, desde la segunda. El recorrido, si lo hay, acompaña el cambio.
 */
export function markSection(body: string, cursor: number, name: string): { start: number; end: number; text: string } {
  const lineStart = body.lastIndexOf('\n', cursor - 1) + 1;
  const own = body.slice(lineStart).match(/^[^\S\n]*\{[^{}:\n]+\}[^\S\n]*(?:\n|$)/)?.[0];
  const above = own ? '' : (body.slice(0, lineStart).match(/(?:^|\n)([^\S\n]*\{[^{}:\n]+\}[^\S\n]*\n\s*)$/)?.[1] ?? '');
  const start = lineStart - above.length;
  const end = lineStart + (own?.length ?? 0);

  const taken = new Set(parseChart(body.slice(0, start) + '\n' + body.slice(end)).chart.sections.map(({ title }) => title));
  let number = name === 'Verso' ? 1 : 0;
  const title = () => name + (number ? ` ${number}` : '');
  while (taken.has(title())) number = Math.max(number, 1) + 1;
  const changed = `${body.slice(0, start)}{${title()}}\n${body.slice(end)}`;
  const next = body.split('\n').some((line) => ORDER_LINE.test(line)) ? followSections(body, changed, start) : changed;

  // Solo el tramo que cambia, para que el cursor quede ahí.
  let from = 0;
  while (from < body.length && body[from] === next[from]) from++;
  let same = 0;
  while (same < Math.min(body.length, next.length) - from && body.at(-1 - same) === next.at(-1 - same)) same++;
  return { start: from, end: body.length - same, text: next.slice(from, next.length - same) };
}

/** El recorrido de antes con los nombres nuevos. Una parte que se abrió dentro de otra se toca después de ella. */
function followSections(before: string, after: string, at: number): string {
  const old = parseChart(before).chart;
  const now = parseChart(after).chart.sections.map(({ id }) => id);
  const added = now.length > old.sections.length;
  const index = parseChart(before.slice(0, at)).chart.sections.length; // lugar de la parte marcada
  const route = old.route.flatMap((id) => {
    const i = old.sections.findIndex((section) => section.id === id);
    if (!added) return [now[i]];
    return i === index - 1 ? [now[i], now[index]] : [now[i < index ? i : i + 1]];
  });
  return withRoute(after, added && index === 0 ? [now[0], ...route] : route);
}

export function moveInRoute(route: string[], index: number, by: -1 | 1): string[] {
  const to = index + by;
  if (to < 0 || to >= route.length) return route;
  const next = [...route];
  [next[index], next[to]] = [next[to], next[index]];
  return next;
}
