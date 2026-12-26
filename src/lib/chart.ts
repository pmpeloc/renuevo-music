import { parseChord } from './chords.ts';

export type Segment = { chord: string | null; text: string };
/** `id` es interno, corto y único dentro de la canción: In, V1, P, C, C2, Pu, F. Lo que se ve es `title` o `shortTitle`. */
export type Section = { id: string; title: string; lines: Segment[][] };
export type Chart = { sections: Section[]; route: string[] };
export type ChartIssue = { line: number; text: string; reason: string };

// ------------------------------------------------------------
// Nombres de sección
// ------------------------------------------------------------

const KINDS: { id: string; title: string; names: RegExp }[] = [
  { id: 'In', title: 'Intro', names: /^(?:intro|introduccion|introducao|introduction)$/ },
  { id: 'V', title: 'Verso', names: /^(?:verso|estrofa|estrofe|verse)$/ },
  { id: 'P', title: 'Pre-coro', names: /^pre[- ]?(?:coro|refrao|estribillo|chorus)$/ },
  { id: 'C', title: 'Coro', names: /^(?:coro|refrao|estribillo|chorus)$/ },
  { id: 'Pu', title: 'Puente', names: /^(?:puente|ponte|bridge)$/ },
  { id: 'It', title: 'Interludio', names: /^(?:interludio|interlude)$/ },
  { id: 'Is', title: 'Instrumental', names: /^instrumental$/ },
  { id: 'So', title: 'Solo', names: /^solo$/ },
  { id: 'F', title: 'Final', names: /^(?:final|outro|ending|coda|fim)$/ },
];

const ROMAN: Record<string, number> = { i: 1, ii: 2, iii: 3, iv: 4, v: 5, vi: 6 };
const withoutAccents = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '');

/** Reconoce un nombre de sección habitual, en castellano, portugués o inglés, con o sin número. */
export function sectionName(text: string): { kind: string; title: string; number: number | null } | null {
  const plain = withoutAccents(text).toLowerCase().trim();
  const [, before, name, after] = plain.match(/^(?:(\d+)\s*[ªº°.]?\s+)?(.+?)(?:\s*(\d+|\b[iv]+))?$/) ?? [];
  const kind = KINDS.find((k) => name && k.names.test(name));
  if (!kind) return null;
  const mark = after ?? before;
  const number = mark ? (ROMAN[mark] ?? Number(mark)) : null;
  if (number !== null && !(number > 0)) return null;
  return { kind: kind.id, title: kind.title + (number ? ` ${number}` : ''), number };
}

// Las siglas de los mapas de secuencias.com, que es lo que el equipo ya conoce.
const SHORT: Record<string, string> = { In: 'I', V: 'V', P: 'Pr', C: 'C', Pu: 'P', It: 'It', Is: 'In', So: 'S', F: 'F' };
const SHORT_OTHERS: Record<string, string> = { tag: 'T', vamp: 'Vp', refrain: 'Rf', repetir: 'Rp' };
const PARTS = ['primera', 'segunda', 'tercera', 'cuarta', 'quinta'];

/** La sigla de una sección: «Verso 1» → V1, «Pre-coro» → Pr. Las que no son habituales llevan tres letras. */
export function shortTitle(title: string): string {
  const plain = withoutAccents(title).toLowerCase().trim();
  if (plain === 'outro') return 'O'; // para sectionName también es un final
  const known = sectionName(title);
  // Con número, allá «Pre Coro 1» es PC y no Pr.
  if (known) return (known.kind === 'P' && known.number ? 'PC' : SHORT[known.kind]) + (known.number ?? '');
  const part = PARTS.indexOf(plain.match(/^(\p{L}+) parte$/u)?.[1] ?? '');
  if (part >= 0) return `${part + 1}ª`; // así llama Cifra Club a las estrofas
  const number = plain.match(/\d+/)?.[0] ?? '';
  const name = plain.replace(/[^\p{L}]/gu, '');
  const other = SHORT_OTHERS[name];
  return (other ?? (name ? name[0].toUpperCase() + name.slice(1, 3) : 'S')) + number;
}

function sectionId(title: string, used: Set<string>): string {
  const known = sectionName(title);
  let base: string;
  let number: number | null;
  if (known) {
    base = known.kind;
    number = known.number ?? 1;
    if (number === 1 && base !== 'V') number = null;
  } else {
    const letters = withoutAccents(title).replace(/[^\p{L}]/gu, '');
    base = letters ? letters[0].toUpperCase() + letters.slice(1, 2).toLowerCase() : 'S';
    number = Number(title.match(/\d+/)?.[0]) || null;
  }
  let id = base + (number ?? '');
  for (let n = 2; used.has(id); n++) id = base + n;
  used.add(id);
  return id;
}

// ------------------------------------------------------------
// Lectura y escritura
// ------------------------------------------------------------

function parseLine(raw: string): Segment[] {
  const segments: Segment[] = [];
  // split con grupo: texto, acorde, texto, acorde, texto…
  raw.split(/\[([^[\]]+)\]/).forEach((part, i) => {
    if (i % 2) segments.push({ chord: part, text: '' });
    else if (segments.length) segments[segments.length - 1].text = part;
    else if (part) segments.push({ chord: null, text: part });
  });
  return segments;
}

/**
 * Lee el texto guardado: `{Coro}` abre una sección, `[G]letra` ubica un acorde y `{orden: V1 C V2 C}` es el recorrido.
 * Sin `{orden}` vale el orden escrito. Nunca falla: lo que no entiende queda en `issues`.
 */
export function parseChart(body: string): { chart: Chart; issues: ChartIssue[] } {
  const sections: Section[] = [];
  const issues: ChartIssue[] = [];
  const used = new Set<string>();
  let order: { line: number; ids: string[] } | null = null;

  const open = (title: string) => {
    const section: Section = { id: sectionId(title, used), title, lines: [] };
    sections.push(section);
    return section;
  };

  body.split('\n').forEach((raw, i) => {
    const line = i + 1;
    const directive = raw.match(/^\s*\{([^{}]+)\}\s*$/)?.[1].trim();
    const ids = directive?.match(/^orden\s*:(.*)$/i)?.[1];
    if (ids !== undefined) {
      if (order) issues.push({ line, text: raw.trim(), reason: 'Ya hay un orden más arriba; vale ese.' });
      else order = { line, ids: ids.split(/\s+/).filter(Boolean) };
    } else if (directive) {
      open(directive);
    } else {
      if (!sections.length && !raw.trim()) return;
      const segments = parseLine(raw);
      for (const { chord } of segments) {
        if (chord !== null && !parseChord(chord)) {
          issues.push({ line, text: chord, reason: 'No se reconoce como acorde; se muestra tal cual.' });
        }
      }
      (sections.at(-1) ?? open('Canción')).lines.push(segments);
    }
  });

  const route: string[] = [];
  const { line, ids } = (order as { line: number; ids: string[] } | null) ?? { line: 0, ids: [] };
  for (const id of ids) {
    const section =
      sections.find((s) => s.id === id) ?? sections.find((s) => s.id.toLowerCase() === id.toLowerCase());
    if (section) route.push(section.id);
    else issues.push({ line, text: id, reason: 'El orden nombra una sección que no existe; se saltea.' });
  }

  return {
    chart: { sections, route: route.length ? route : sections.map((s) => s.id) },
    issues: issues.sort((a, b) => a.line - b.line),
  };
}

/** El texto de un cifrado. `{orden}` va en el primer renglón y solo si el recorrido no es el orden escrito. */
export function serializeChart({ sections, route }: Chart): string {
  const written = sections.map((s) => s.id).join(' ');
  const order = route.join(' ');
  return [
    ...(order && order !== written ? [`{orden: ${order}}`] : []),
    ...sections.flatMap((s) => [
      `{${s.title}}`,
      ...s.lines.map((line) => line.map((seg) => (seg.chord === null ? '' : `[${seg.chord}]`) + seg.text).join('')),
    ]),
  ].join('\n');
}

/** Si el renglón tiene letra. Paréntesis, guiones y barras entre acordes no lo son. */
export const hasWords = (line: Segment[]) => line.some(({ text }) => /[\p{L}\p{N}]/u.test(text));

/**
 * Parte un renglón en los grupos que no se pueden separar al pasar de línea: una palabra con sus acordes y el
 * espacio que le sigue. Juntos dan el renglón entero.
 */
export function wordGroups(line: Segment[]): Segment[][] {
  const groups: Segment[][] = [];
  let closed = true; // el último grupo ya terminó en un espacio
  for (const { chord, text } of line) {
    (text.match(/\S+\s*|\s+/g) ?? ['']).forEach((part, i) => {
      const segment = { chord: i === 0 ? chord : null, text: part };
      if (closed) groups.push([segment]);
      else groups[groups.length - 1].push(segment);
      closed = /\s$/.test(part);
    });
  }
  return groups;
}

/** Parte un texto por las sílabas medidas. `from`: cuántas letras de su línea van antes; `index`: cuál es, o -1 en un espacio. */
export function syllablePieces(text: string, from: number, cuts: number[]): { text: string; index: number }[] {
  const pieces: { text: string; index: number }[] = [];
  let letter = from;
  for (const char of text) {
    const space = /\s/.test(char);
    const index = space ? -1 : cuts.findLastIndex((cut) => cut <= letter);
    if (!space) letter++;
    const last = pieces.at(-1);
    if (last?.index === index) last.text += char;
    else pieces.push({ text: char, index });
  }
  return pieces;
}

/** Cuántas letras tiene un texto, sin los espacios: así se cuentan las sílabas medidas. */
export const lettersIn = (text: string) => [...text].filter((char) => !/\s/.test(char)).length;

/**
 * Suma a un acorde más ancho que su palabra las que le siguen sin acorde, para que no abra un hueco en la letra.
 * `needed`: cuántas letras hacen falta para taparlo.
 */
export function coverChords(groups: Segment[][], needed: (chord: string) => number): Segment[][] {
  const covered: Segment[][] = [];
  for (const group of groups) {
    const previous = covered.at(-1);
    const last = previous?.at(-1);
    const [first, ...rest] = group;
    if (previous && last?.chord && first && !first.chord && last.text.length < needed(last.chord)) {
      previous.splice(-1, 1, { ...last, text: last.text + first.text }, ...rest);
    } else {
      covered.push([...group]);
    }
  }
  return covered;
}
