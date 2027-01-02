import type { MusicalKey } from '../types/index.ts';
import { MUSICAL_KEYS } from '../types/index.ts';

/** `degrees`: grados en números romanos. `numbers`: los mismos grados, en números comunes. */
export type Notation = 'american' | 'latin' | 'degrees' | 'numbers';

/** Raíz y bajo son alturas: 0 = C … 11 = B. `quality` es lo que sigue a la raíz, tal como vino. */
export type Chord = { root: number; quality: string; bass: number | null };

const LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
const LETTER_PITCH = [0, 2, 4, 5, 7, 9, 11];
const LATIN = ['Do', 'Re', 'Mi', 'Fa', 'Sol', 'La', 'Si'];

// Letras que separan a una nota de la tónica, según los semitonos.
const STEPS = [0, 0, 1, 2, 2, 3, 3, 4, 5, 5, 6, 6];
const MAJOR_DEGREES = ['I', '#I', 'II', 'bIII', 'III', 'IV', '#IV', 'V', 'bVI', 'VI', 'bVII', 'VII'];
const MINOR_DEGREES = ['I', 'bII', 'II', 'III', '#III', 'IV', '#IV', 'V', 'VI', '#VI', 'VII', '#VII'];

const mod12 = (n: number) => ((n % 12) + 12) % 12;

// ------------------------------------------------------------
// Lectura
// ------------------------------------------------------------

// Lista cerrada de calidades: así «Amor» o «Es» no pasan por acordes.
const NUMBER = '[#b+-]?(?:13|11|69|2|4|5|6|7|9)[M+-]?';
const WORD = '(?:maj|Maj|M|ma)(?:7|9|11|13)|sus[24]?|add[#b]?(?:2|4|6|9|11|13)|no[35]|alt';
const ITEM = `(?:${NUMBER}|${WORD})`;
const QUALITY = new RegExp(
  `^(?:min|maj|Maj|dim|aug|m|M|°|º|ø|\\+|-)?(?:/?${ITEM}|/?\\(${ITEM}(?:[,/]?${ITEM})*\\))*$`,
);
const NOTE = '(?:Sol|SOL|Do|DO|Re|RE|Mi|MI|Fa|FA|La|LA|Si|SI|[A-G])[#b♯♭]?';
const BASS = new RegExp(`^(.*)/(${NOTE})$`);
// Primero la nota más larga («Sol», «Fa»); si lo que sigue no es una calidad, la letra sola («Fadd9»).
const ROOTS = [new RegExp(`^${NOTE}`), /^[A-G][#b♯♭]?/];

type Note = { letter: number; accidental: '' | '#' | 'b'; latin: boolean };

function readNote(text: string): Note {
  const sign = text.slice(-1);
  const accidental = sign === '#' || sign === '♯' ? '#' : sign === 'b' || sign === '♭' ? 'b' : '';
  const name = accidental ? text.slice(0, -1) : text;
  const latin = name.length > 1;
  const letter = latin
    ? LATIN.findIndex((n) => n.toUpperCase() === name.toUpperCase())
    : LETTERS.indexOf(name);
  return { letter, accidental, latin };
}

const notePitch = ({ letter, accidental }: Note) =>
  mod12(LETTER_PITCH[letter] + (accidental === '#' ? 1 : accidental === 'b' ? -1 : 0));

function readChord(text: string): { root: Note; quality: string; bass: Note | null } | null {
  const split = text.match(BASS);
  const upper = split ? split[1] : text;
  for (const note of ROOTS) {
    const root = upper.match(note)?.[0];
    if (!root) continue;
    const quality = upper.slice(root.length);
    if (QUALITY.test(quality)) {
      return { root: readNote(root), quality, bass: split ? readNote(split[2]) : null };
    }
  }
  return null;
}

/** Acepta americano y Do-Re-Mi. `null` si no es un acorde: ante la duda, no lo es. */
export function parseChord(text: string): Chord | null {
  const chord = readChord(text);
  return chord && {
    root: notePitch(chord.root),
    quality: chord.quality,
    bass: chord.bass && notePitch(chord.bass),
  };
}

/** En qué notación está escrito un acorde; `null` si no se reconoce. */
export function chordNotation(text: string): 'american' | 'latin' | null {
  const chord = readChord(text);
  if (!chord) return null;
  return chord.root.latin ? 'latin' : 'american';
}

/** Pasa a letras un acorde en Do-Re-Mi sin cambiarle la escritura. Lo que no reconoce, igual. */
export function toAmerican(text: string): string {
  const chord = readChord(text);
  if (!chord) return text;
  const name = (n: Note) => LETTERS[n.letter] + n.accidental;
  return name(chord.root) + chord.quality + (chord.bass ? `/${name(chord.bass)}` : '');
}

// ------------------------------------------------------------
// Tonos
// ------------------------------------------------------------

export function isMinor(key: MusicalKey): boolean {
  return key.endsWith('m');
}

const keyNote = (key: MusicalKey) => readNote(key.replace('m', ''));

/** Semitonos hacia arriba entre las tónicas, de 0 a 11. */
export function interval(from: MusicalKey, to: MusicalKey): number {
  return mod12(notePitch(keyNote(to)) - notePitch(keyNote(from)));
}

/** El tono corrido esa cantidad de semitonos, en el mismo modo. */
export function shiftKey(key: MusicalKey, semitones: number): MusicalKey {
  const pitch = mod12(notePitch(keyNote(key)) + semitones);
  return MUSICAL_KEYS.find((k) => isMinor(k) === isMinor(key) && notePitch(keyNote(k)) === pitch)!;
}

/** El tono en que se muestra una canción. Sin tono, o si es de otro modo que el original, vale el original. */
export function displayKey(
  serviceKey: MusicalKey | null,
  original: MusicalKey,
): { key: MusicalKey; status: 'ok' | 'unset' | 'mode-mismatch' } {
  if (!serviceKey) return { key: original, status: 'unset' };
  if (isMinor(serviceKey) !== isMinor(original)) return { key: original, status: 'mode-mismatch' };
  return { key: serviceKey, status: 'ok' };
}

// ------------------------------------------------------------
// Escritura
// ------------------------------------------------------------

/** Nombre de la nota que está a `semitones` de la tónica, sin E#, B#, Cb, Fb ni dobles alteraciones. */
function spell(tonic: Note, minor: boolean, semitones: number): Note {
  const steps = minor && semitones === 1 ? 1 : STEPS[semitones];
  const letter = (tonic.letter + steps) % 7;
  const pitch = mod12(notePitch(tonic) + semitones);
  const offset = mod12(pitch - LETTER_PITCH[letter] + 6) - 6;
  const natural = LETTER_PITCH.indexOf(pitch);
  if (natural >= 0) return { letter: natural, accidental: '', latin: false };
  if (offset === 1 || offset === -1) return { letter, accidental: offset === 1 ? '#' : 'b', latin: false };
  // Doble alteración que cae en tecla negra: la misma nota, con una sola.
  return offset > 0
    ? { letter: LETTER_PITCH.indexOf(pitch - 1), accidental: '#', latin: false }
    : { letter: LETTER_PITCH.indexOf(pitch + 1), accidental: 'b', latin: false };
}

// «m», «min» o «-», pero no «maj», «ma7» ni la quinta bemol «-5».
const MINOR_MARK = /^(?:min|m(?!aj|a\d)|-(?!5))/;
const DIMINISHED = /^(?:dim|°|º|ø)|^(?:m|min|-)7?\/?\(?(?:b5|5-|-5)/;

/** Qué clase de acorde es según su calidad. `open` no tiene tercera (5, sus). */
export function chordMode(quality: string): 'major' | 'minor' | 'diminished' | 'augmented' | 'open' {
  if (DIMINISHED.test(quality)) return 'diminished';
  if (MINOR_MARK.test(quality)) return 'minor';
  if (/^(?:aug|\+|5\+)/.test(quality)) return 'augmented';
  if (/^5$|sus/.test(quality)) return 'open';
  return 'major';
}

const DEGREE_NUMBER: Record<string, string> = { I: '1', II: '2', III: '3', IV: '4', V: '5', VI: '6', VII: '7' };
const inNumber = (degree: string) => degree.replace(/[IV]+/, (roman) => DEGREE_NUMBER[roman]);
/** Arriba y chico: un quinto grado con séptima es 5⁷, y no 57. */
const raised = (text: string) => text.replace(/\d/g, (digit) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(digit)]);

/** La calidad sin séptimas ni agregados. Los «sus» se quedan: sin la tercera no se sabe si es mayor o menor. */
function plain(quality: string): string {
  const mode = chordMode(quality);
  if (mode === 'open') return quality.includes('sus2') ? 'sus2' : quality.includes('sus') ? 'sus4' : '5';
  return { major: '', minor: 'm', diminished: 'dim', augmented: 'aug' }[mode];
}

/**
 * Escribe un acorde para quien lo va a tocar: en el tono que suena, menos los trastes del capo.
 * Los grados no dependen del capo. Lo que no es un acorde vuelve tal cual.
 * `simple`: para quien recién empieza, sin séptimas, agregados ni bajo.
 */
export function renderChord(
  text: string,
  o: { original: MusicalKey; sounding: MusicalKey; capo: number; notation: Notation; simple?: boolean },
): string {
  const full = parseChord(text);
  if (!full) return text;
  const chord = o.simple ? { ...full, quality: plain(full.quality), bass: null } : full;

  const originalTonic = notePitch(keyNote(o.original));
  const fromTonic = mod12(chord.root - originalTonic);
  const mode = chordMode(chord.quality);
  const minorChord = mode === 'minor' || mode === 'diminished';

  if (o.notation === 'degrees' || o.notation === 'numbers') {
    const degrees = isMinor(o.original) ? MINOR_DEGREES : MAJOR_DEGREES;
    const degree = degrees[fromTonic];
    const low = chord.bass === null ? null : degrees[mod12(chord.bass - originalTonic)];
    if (o.notation === 'numbers') return inNumber(degree) + raised(chord.quality.replace(MINOR_MARK, 'm')) + (low ? `/${inNumber(low)}` : '');
    const root = minorChord ? degree.toLowerCase() : degree;
    const bass = low ? `/${low}` : '';
    return root + chord.quality.replace(MINOR_MARK, '') + bass;
  }

  const written = shiftKey(o.sounding, -o.capo);
  const name = (n: Note) => (o.notation === 'latin' ? LATIN : LETTERS)[n.letter] + n.accidental;
  const root = spell(keyNote(written), isMinor(written), fromTonic);
  const bass = chord.bass === null ? '' : `/${name(spell(root, minorChord, mod12(chord.bass - chord.root)))}`;
  return name(root) + chord.quality + bass;
}
