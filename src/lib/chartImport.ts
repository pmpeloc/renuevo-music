import type { MusicalKey } from '../types/index.ts';
import { MUSICAL_KEYS } from '../types/index.ts';
import type { ChartIssue } from './chart.ts';
import { parseChart, sectionName, serializeChart } from './chart.ts';
import type { Chord } from './chords.ts';
import { chordMode, interval, isMinor, parseChord, shiftKey, toAmerican } from './chords.ts';

// ------------------------------------------------------------
// Renglones de acordes
// ------------------------------------------------------------

const REPEAT = '\\(?(?:x\\s?\\d+|\\d+\\s?(?:x|veces|vezes)|bis)\\)?';
const IS_REPEAT = new RegExp(`^${REPEAT}$`, 'i');
const WORDS = new RegExp(`${REPEAT}(?=[\\s|]|$)|\\|+|[^\\s|]+`, 'gi');

type Mark = { column: number; chord: string | null; before: string; after: string };

/** Las marcas de una palabra de un renglón de acordes, o `null` si la palabra es letra. */
function readMarks(word: string, column: number): Mark[] | null {
  if (IS_REPEAT.test(word) || /^(?:\|+|[-–:/%()]+)$/.test(word)) return [{ column, chord: null, before: word, after: '' }];
  const [, open, inside] = word.match(/^(\(*)(.*)$/)!;
  // El paréntesis final es del acorde en «C7(9)» y del grupo en «(G D)».
  for (let end = inside.length; end > 0; end--) {
    const chord = inside.slice(0, end);
    if (parseChord(chord)) {
      return [{ column: column + open.length, chord: toAmerican(chord), before: open, after: inside.slice(end).replaceAll('*', '') }];
    }
    // «G*» lleva a una nota al pie: el acorde es G.
    if (!/[)*]/.test(inside[end - 1])) break;
  }
  // «G-D-Em»
  const parts = word.split('-');
  if (parts.length < 2 || !parts.every((p) => parseChord(p))) return null;
  let at = column;
  return parts.flatMap((part, i) => {
    const mark: Mark = { column: at, chord: toAmerican(part), before: '', after: '' };
    at += part.length + 1;
    return i ? [{ column: at, chord: null, before: '-', after: '' }, mark] : [mark];
  });
}

/** Un renglón es de acordes solo si todas sus palabras lo son: «A mi Dios» es letra. */
function readChordLine(line: string): Mark[] | null {
  const marks: Mark[] = [];
  for (const word of line.matchAll(WORDS)) {
    const read = readMarks(word[0], word.index);
    if (!read) return null;
    marks.push(...read);
  }
  return marks.some((m) => m.chord) ? marks : null;
}

/** Las palabras que no se reconocen en un renglón que, por el resto, parece de acordes. */
function doubtfulWords(line: string): string[] {
  const words = [...line.matchAll(WORDS)].map((w) => w[0]);
  const read = words.map((w) => readMarks(w, 0));
  const chords = read.filter((marks) => marks?.some((m) => m.chord)).length;
  const unknown = words.filter((_, i) => !read[i]);
  return chords >= 2 && chords > unknown.length ? unknown : [];
}

const instrumental = (marks: Mark[]) =>
  marks.map((m) => m.before + (m.chord ? `[${m.chord}]` : '') + m.after).join(' ');

/** Mete cada acorde en la letra de abajo, en la columna donde estaba escrito. */
function placeOverLyric(marks: Mark[], lyric: string): string {
  const chords = marks.filter((m) => m.chord);
  const indent = Math.min(chords[0].column, lyric.search(/\S/));
  let rest = lyric.trimEnd().padEnd(chords[chords.length - 1].column);
  let placed = '';
  for (const { column, chord } of chords.reverse()) {
    placed = `[${chord}]${rest.slice(column)}${placed}`;
    rest = rest.slice(0, column);
  }
  const repeats = marks.filter((m) => IS_REPEAT.test(m.before)).map((m) => ` ${m.before}`);
  return rest.slice(indent) + placed + repeats.join('');
}

// ------------------------------------------------------------
// Títulos, tablaturas y datos
// ------------------------------------------------------------

type Title = { title: string; rest: string; repeat: string | null };

/** Título de sección: `[Coro]`, `Coro:`, `CORO`, con lo que siga en el mismo renglón. */
function readTitle(line: string): Title | null {
  const text = line.trim();
  const clean = (raw: string) => {
    const repeat = raw.match(new RegExp(`\\s+(${REPEAT})$`, 'i'));
    return { name: (repeat ? raw.slice(0, repeat.index) : raw).trim(), repeat: repeat?.[1] ?? null };
  };
  const build = (raw: string, rest: string): Title => {
    const { name, repeat } = clean(raw);
    const restIsRepeat = IS_REPEAT.test(rest);
    return {
      title: sectionName(name)?.title ?? name.replace(/[{}]/g, ''),
      rest: restIsRepeat ? '' : rest,
      repeat: restIsRepeat ? rest : repeat,
    };
  };

  const bracket = text.match(/^\[([^[\]]+)\]\s*:?\s*(.*)$/);
  if (bracket) {
    const [, name, rest] = bracket;
    if (parseChord(name)) return null;
    if (sectionName(clean(name).name)) return build(name, rest);
    // Un nombre propio («Primeira Parte»); algo corto y sin sentido es un acorde que no se reconoce.
    const alone = !rest || IS_REPEAT.test(rest) || readChordLine(rest) !== null;
    return alone && /\p{L}{3}/u.test(name) ? build(name, rest) : null;
  }
  const colon = text.match(/^([^:]+):\s*(.*)$/);
  if (colon && sectionName(clean(colon[1]).name)) return build(colon[1], colon[2]);

  const framed = text.match(/^[-=*]{2,}\s*(\p{L}.{0,38}?)\s*[-=*]{2,}$/u)?.[1];
  if (framed && !readChordLine(framed)) return build(framed, '');

  // «Intro D - A»: hacen falta dos acordes, porque «Coro A» o «Solo La» pueden ser otra cosa.
  const followed = text.match(/^(\p{L}[\p{L}-]*(?:\s+\d+)?)\s+(.+)$/u);
  if (followed && sectionName(followed[1])) {
    const chords = readChordLine(followed[2])?.filter((m) => m.chord) ?? [];
    if (chords.length > 1) return build(followed[1], followed[2]);
  }

  const bare = text.replace(/^\((.*)\)$/, '$1').replace(/^[-=*_~\s]+|[-=*_~\s]+$/g, '');
  const known = sectionName(clean(bare).name);
  // «Solo» sin corchetes ni dos puntos también es una palabra de la letra.
  return known && known.kind !== 'So' ? build(bare, '') : null;
}

function isTablature(line: string): boolean {
  return /^\s*\|?\s*(?:[A-Ga-g][#b]?)?\s*[-|:\d\shpbrstvxX/\\~^()<>=*.]+$/.test(line) && line.includes('--') && /[|\d]/.test(line);
}

const KEY_LINE = /^(?:tom|tono|tonalidad|tonalidade|key)(?:\s+original)?\s*:\s*(.+)$/i;
// Tiene que ser el renglón entero: si dice algo más, es letra y no se puede perder.
const CAPO_LINE = /^\(?\s*(?:capo|capotraste|capodastro|cejilla|cejillo)\s*[:=]?\s*(?:(?:na|no|en|el|la|in|casa|traste|fret)\s+)*(\d{1,2})\s*(?:[ªº°]|a|o|da|do|er|ra|ro|st|nd|rd|th)?\s*(?:casa|traste|espacio|fret)?\s*\.?\s*\)?$/i;
const SHAPES = /\(?\s*forma\s+(?:dos|de\s+los)\s+acordes\s+(?:no\s+tom|en\s+(?:el\s+)?tono)\s+de\s+([^\s()]+(?:\s+(?:mayor|menor|maior))?)\s*\)?/i;

function readKey(text: string): MusicalKey | null {
  const [, name, mode] = text.trim().match(/^(\S+?)[.,;]?(?:\s+(mayor|menor|maior|major|minor))?$/i) ?? [];
  const chord = name ? parseChord(name) : null;
  if (!chord || chord.bass !== null || !/^(?:m|min|-|M|maj)?$/.test(chord.quality)) return null;
  const minor = chordMode(chord.quality) === 'minor' || /^(?:menor|minor)$/i.test(mode ?? '');
  return shiftKey(minor ? 'Cm' : 'C', chord.root);
}

// ------------------------------------------------------------
// Tono
// ------------------------------------------------------------

const MAJOR_SCALE: Record<number, string> = {
  0: 'major', 2: 'minor', 4: 'minor', 5: 'major', 7: 'major', 9: 'minor', 11: 'diminished',
};
const MINOR_SCALE: Record<number, string> = {
  0: 'minor', 2: 'diminished', 3: 'major', 5: 'minor', 7: 'minor', 8: 'major', 10: 'major',
};

const degreeOf = (chord: Chord, key: MusicalKey) =>
  (chord.root + interval(key, isMinor(key) ? 'Cm' : 'C')) % 12;

function isDiatonic(chord: Chord, key: MusicalKey): boolean {
  const expected = (isMinor(key) ? MINOR_SCALE : MAJOR_SCALE)[degreeOf(chord, key)];
  const mode = chordMode(chord.quality);
  return expected !== undefined && (mode === expected || (mode === 'open' && expected !== 'diminished'));
}

const diatonicCount = (chords: Chord[], key: MusicalKey) => chords.filter((c) => isDiatonic(c, key)).length;

/** El tono con más acordes diatónicos. Si empatan, el del primer acorde; si no, el del último. */
function guessKey(chords: Chord[]): MusicalKey | null {
  if (!chords.length) return null;
  const best = Math.max(...MUSICAL_KEYS.map((key) => diatonicCount(chords, key)));
  const tied = MUSICAL_KEYS.filter((key) => diatonicCount(chords, key) === best);
  const tonicIs = (chord: Chord) => tied.find((key) => degreeOf(chord, key) === 0 && isDiatonic(chord, key));
  return tonicIs(chords[0]) ?? tonicIs(chords[chords.length - 1]) ?? tied[0];
}

/** Cuántos acordes reconocidos tiene un texto en nuestro formato. */
export const chordCount = (body: string) =>
  [...body.matchAll(/\[([^[\]]+)\]/g)].filter(([, chord]) => parseChord(chord)).length;

// ------------------------------------------------------------
// Lectura completa
// ------------------------------------------------------------

function normalize(text: string): string[] {
  return text
    .normalize('NFC') // una ñ escrita con dos caracteres correría las columnas
    .replace(/\r\n?/g, '\n')
    .replace(/[\u200b-\u200d\u2060\ufeff]/g, '')
    .replace(/[\u00a0\u1680\u2000-\u200a\u202f\u205f\u3000]/g, ' ')
    .split('\n')
    .map((line) => {
      let out = '';
      for (const char of line) out += char === '\t' ? ' '.repeat(8 - (out.length % 8)) : char;
      return out;
    });
}

/**
 * Lo copiado de Cifra Club trae un renglón vacío después de cada par de acordes y letra, y dos entre estrofas. Deja uno
 * solo entre estrofas y ninguno adentro.
 */
function closeGaps(lines: string[]): string[] {
  const text = lines.map((line) => line.trimEnd()).join('\n').replace(/^\n+|\n+$/g, '');
  const pieces = text.split(/\n{2,}/);
  const short = pieces.filter((piece) => piece.split('\n').length <= 2).length;
  const spaced = /[^\n]\n\n[^\n]/.test(text) && /\n{3}/.test(text) && short >= pieces.length * 0.8;
  return spaced ? text.replace(/\n{2,}/g, (gap) => (gap.length > 2 ? '\n\n' : '\n')).split('\n') : lines;
}

type Block = { title: string; line: number; lines: string[]; discarded: boolean };

/** Quita los renglones vacíos de las puntas y deja uno solo donde había varios. */
const tidy = (lines: string[]) =>
  lines.filter((l, i) => l || (lines[i - 1] && lines.slice(i).some(Boolean)));

const lyricOf = (line: string) =>
  line.replace(/\[[^[\]]*\]/g, '').normalize('NFD').toLowerCase().replace(/[^\p{L}\n]/gu, '');

/**
 * Un cifrado sin ninguna parte marcada, partido por estrofas. La que vuelve a empezar igual es el coro y las demás,
 * versos: es una propuesta para revisar. `null` si no hay estrofas para distinguir.
 */
function proposeSections(block: Block): Block[] | null {
  const stanzas = block.lines
    .join('\n')
    .split(/\n{2,}/)
    .map((stanza) => stanza.split('\n'))
    .filter((stanza) => stanza.some(Boolean));
  if (stanzas.length < 2 || stanzas.flat().length < stanzas.length * 2) return null;

  // Con dos renglones iguales alcanza: el final suele repetir el último.
  const start = (stanza: string[]) => stanza.map(lyricOf).filter(Boolean).slice(0, 2).join('\n');
  const times = new Map<string, number>();
  for (const stanza of stanzas) times.set(start(stanza), (times.get(start(stanza)) ?? 0) + 1);
  const chorus = [...times].filter(([text, n]) => text && n > 1).sort((a, b) => b[1] - a[1])[0]?.[0];

  const verses = new Map<string, number>();
  return stanzas.map((lines, i) => {
    const text = start(lines);
    if (text && text !== chorus && !verses.has(text)) verses.set(text, verses.size + 1);
    const title = !text ? (i ? 'Instrumental' : 'Intro') : text === chorus ? 'Coro' : `Verso ${verses.get(text)}`;
    return { ...block, title, lines };
  });
}

const titleKey = (title: string) => {
  const known = sectionName(title);
  return known ? `${known.kind} ${known.number ?? 1}` : title.toLowerCase();
};

/** Junta las secciones repetidas: devuelve las distintas y el recorrido, por posición. */
function mergeRepeated(blocks: Block[]): { sections: Block[]; route: number[] } {
  const sections: Block[] = [];
  const route: number[] = [];
  const variants = new Map<string, number[]>();
  const taken = new Set(blocks.map((b) => titleKey(b.title)));
  const text = (b: Block) => b.lines.map((l) => l.replace(/\s+/g, ' ').trim()).join('\n');

  for (const block of blocks) {
    const key = titleKey(block.title);
    const known = variants.get(key) ?? [];
    variants.set(key, known);
    if (!known.length) {
      // Si solo tenía una tablatura descartada, no queda nada para tocar ni para recorrer.
      const later = blocks.some((b) => b.lines.length && titleKey(b.title) === key);
      if (!block.lines.length && block.discarded && !later) continue;
      known.push(sections.push(block) - 1);
    } else if (block.lines.length) {
      const same = known.find((i) => text(sections[i]) === text(block));
      if (same !== undefined) {
        route.push(same);
        continue;
      }
      if (!sections[known[0]].lines.length) {
        sections[known[0]].lines = block.lines;
      } else {
        const name = sectionName(block.title);
        const base = name ? name.title.replace(/ \d+$/, '') : block.title;
        let n = 2;
        while (taken.has(titleKey(`${base} ${n}`))) n++;
        taken.add(titleKey(`${base} ${n}`));
        known.push(sections.push({ ...block, title: `${base} ${n}` }) - 1);
        route.push(sections.length - 1);
        continue;
      }
    }
    route.push(known[0]);
  }
  return { sections, route };
}

/**
 * Lee un cifrado pegado: acordes sobre la letra, ChordPro o Do-Re-Mi. Devuelve el texto en nuestro formato, el tono de
 * los acordes escritos y lo que haya que mirar. No borra acordes ni adivina los que no reconoce.
 */
export function importChart(text: string): { body: string; suggestedKey: MusicalKey | null; issues: ChartIssue[] } {
  const lines = closeGaps(normalize(text));
  const issues: ChartIssue[] = [];
  const blocks: Block[] = [];
  let current: Block | null = null;
  let order: { line: number; text: string } | null = null;
  let key: MusicalKey | null = null;
  let shapes: { line: number; key: MusicalKey } | null = null;
  let capo: { line: number; frets: number } | null = null;

  const issue = (line: number, reason: string, what = lines[line - 1].trim()) => issues.push({ line, text: what, reason });
  const open = (title: string, line: number) => {
    current = { title, line, lines: [], discarded: false };
    blocks.push(current);
    return current;
  };
  let untitled = false;
  const block = (line: number) => {
    if (!current && !blocks.length) untitled = true;
    return current ?? open(blocks.length ? 'Verso' : 'Canción', line);
  };
  const write = (content: string, line: number) => {
    if (content || current) block(line).lines.push(content);
  };

  const lyricLine = (raw: string, line: number) =>
    raw.trim().replace(/\[([^[\]]+)\]/g, (_, chord: string) => {
      if (!parseChord(chord)) issue(line, 'No se reconoce como acorde; se muestra tal cual.', chord);
      return `[${toAmerican(chord)}]`;
    });

  const startSection = ({ title, rest, repeat }: Title, line: number) => {
    open(title, line);
    if (repeat) issue(line, `Dice ${repeat}: si la sección va repetida, sumala al orden.`);
    if (!rest) return;
    const marks = readChordLine(rest);
    write(marks ? instrumental(marks) : lyricLine(rest, line), line);
  };

  const readDirective = (directive: string, line: number) => {
    const [, name, value = ''] = directive.match(/^([^:]+?)\s*(?::\s*(.*))?$/) ?? [, directive];
    const word = name!.toLowerCase();
    if (word === 'orden') order ??= { line, text: value };
    else if (/^(?:key|tom|tono)$/.test(word) && readKey(value)) key ??= readKey(value);
    else if (word === 'capo' && /^\d+$/.test(value)) capo ??= { line, frets: Number(value) };
    else if (/^(?:soc|start_of_chorus)$/.test(word)) open('Coro', line);
    else if (/^(?:sov|start_of_verse)$/.test(word)) open(sectionName(value)?.title ?? 'Verso', line);
    else if (/^(?:sob|start_of_bridge)$/.test(word)) open('Puente', line);
    else if (/^(?:eo[cvb]|end_of_(?:chorus|verse|bridge))$/.test(word)) current = null;
    else if (word === 'chorus') {
      open('Coro', line);
      current = null;
    } else if (/^(?:c|ci|comment|comment_italic)$/.test(word) && value) {
      const title = readTitle(value);
      if (title) startSection(title, line);
      else write(`(${value})`, line);
    } else if (!directive.includes(':')) open(sectionName(directive)?.title ?? directive, line);
    else if (!/^(?:t|title|st|subtitle|artist|composer|album|year)$/.test(word)) issue(line, 'No se usa; se dejó afuera.');
  };

  // Letra a la que se le puede poner encima el renglón de acordes de arriba.
  const isPlainLyric = (raw: string | undefined) => {
    const line = raw?.trim();
    return !!line && !/^\{[^{}]+\}$/.test(line) && !/\[[^[\]]+\]/.test(line) && !isTablature(line) && !readTitle(line)
      && !readChordLine(line) && !isData(line);
  };
  const isData = (line: string) =>
    CAPO_LINE.test(line) || SHAPES.test(line) || readKey(line.match(KEY_LINE)?.[1] ?? '') !== null;

  for (let i = 0; i < lines.length; i++) {
    const line = i + 1;
    let raw = lines[i];

    const directive = raw.match(/^\s*\{([^{}]+)\}\s*$/)?.[1].trim();
    if (directive) {
      readDirective(directive, line);
      continue;
    }

    const shape = raw.match(SHAPES);
    const shapeKey = shape && readKey(shape[1]);
    if (shape && shapeKey) {
      shapes ??= { line, key: shapeKey };
      raw = raw.replace(SHAPES, ' ').trimEnd();
      if (!raw.trim()) continue;
    }
    const trimmed = raw.trim();
    const keyText = trimmed.match(KEY_LINE)?.[1];
    const named = keyText ? readKey(keyText) : null;
    if (named) {
      key ??= named;
      if (named !== key) issue(line, `Más arriba dice ${key}; vale ese como tono original.`);
      continue;
    }
    const frets = trimmed.match(CAPO_LINE)?.[1];
    if (frets) {
      capo ??= { line, frets: Number(frets) };
      continue;
    }

    if (isTablature(raw)) {
      issue(line, 'Es una tablatura; se dejó afuera.');
      if (current) (current as Block).discarded = true;
      continue;
    }
    const title = readTitle(raw);
    if (title) {
      startSection(title, line);
      continue;
    }
    const marks = readChordLine(raw);
    if (marks && isPlainLyric(lines[i + 1])) {
      write(placeOverLyric(marks, lines[++i]), line);
    } else {
      const doubtful = marks || /\[[^[\]]+\]/.test(raw) ? [] : doubtfulWords(raw);
      if (doubtful.length) {
        issue(line, `Parece un renglón de acordes, pero no se reconoce ${doubtful.join(', ')}; quedó como letra.`);
      }
      write(marks ? instrumental(marks) : lyricLine(raw, line), line);
    }
  }

  for (const b of blocks) b.lines = tidy(b.lines);
  const chords = blocks
    .flatMap((b) => b.lines.flatMap((l) => [...l.matchAll(/\[([^[\]]+)\]/g)].map((m) => parseChord(m[1]))))
    .filter((c) => c !== null);

  const proposed = blocks.length === 1 && untitled ? proposeSections(blocks[0]) : null;
  if (proposed) {
    issue(blocks[0].line, 'No traía las partes marcadas: las propusimos por las estrofas. Revisá cuál es verso, coro o puente.', 'Partes');
  }
  const { sections, route } = mergeRepeated(proposed ?? blocks);
  for (const s of sections) {
    if (!s.lines.length) issue(s.line, 'La sección quedó vacía.');
  }
  // Se relee lo armado para que los ids sean los mismos que va a dar parseChart.
  const given = order as { line: number; text: string } | null;
  const { chart, issues: orderIssues } = parseChart(
    [...(given ? [`{orden: ${given.text}}`] : []), ...sections.flatMap((s) => [`{${s.title}}`, ...s.lines])].join('\n'),
  );
  if (given) for (const o of orderIssues.filter((o) => o.line === 1)) issue(given.line, o.reason, o.text);
  else chart.route = route.map((i) => chart.sections[i].id);

  const suggestedKey = resolveKey();
  return { body: serializeChart(chart), suggestedKey, issues: issues.sort((a, b) => a.line - b.line) };

  // Con capo, el tono original es el de los acordes escritos y no el que suena.
  function resolveKey(): MusicalKey | null {
    let result = key ?? guessKey(chords);
    if (shapes) {
      result = shapes.key;
    } else if (key && capo?.frets) {
      // Con capo 2, «Tono: A» puede nombrar lo que suena o los acordes escritos: deciden los acordes.
      const played = shiftKey(key, -capo.frets);
      result = diatonicCount(chords, key) > diatonicCount(chords, played) ? key : played;
    }
    const where = capo?.frets ? capo.line : shapes && key && shapes.key !== key ? shapes.line : null;
    if (where !== null) {
      const with_ = capo?.frets ? `Tiene capo ${capo.frets}` : 'Los acordes están escritos en otro tono que el que suena';
      issue(where, `${with_}: el tono original es el de los acordes escritos${result ? `, ${result}` : ''}. Revisalo.`);
    }
    return result;
  }
}
