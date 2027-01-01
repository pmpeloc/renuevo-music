import { coverChords, hasWords, lettersIn, syllablePieces, wordGroups, type Segment } from '@/lib/chart';
import { parseChord, renderChord, type Notation } from '@/lib/chords';
import type { MusicalKey } from '@/types';

/** Cómo se muestran los acordes; el tamaño y el corte de renglón los pone el contenedor. */
export type ChartView = {
  original: MusicalKey;
  sounding: MusicalKey;
  capo: number;
  notation: Notation;
  simple?: boolean;
  content: 'both' | 'chords' | 'lyrics';
};

function Chord({ text, original, sounding, capo, notation, simple }: Omit<ChartView, 'content'> & { text: string }) {
  const known = parseChord(text) !== null;
  return (
    <b
      data-chord
      className={`font-bold ${known ? 'text-accent-soft' : 'text-warning underline decoration-dotted underline-offset-2'}`}
      title={known ? undefined : 'No se reconoce como acorde'}>
      {renderChord(text, { original, sounding, capo, notation, simple })}
    </b>
  );
}

// Un espacio común al final de un bloque no ocupa lugar y pegaría una palabra con la otra.
const keepSpaces = (text: string) => text.replace(/ /g, '\u00a0');

/** La letra, con cada sílaba medida por separado para poder pintarla cuando se canta. */
export function Syllables({ text, from, cuts }: { text: string; from: number; cuts: number[] }) {
  return syllablePieces(text, from, cuts).map((piece, i) => (piece.index < 0 ? piece.text : <span key={i} data-sung={piece.index}>{piece.text}</span>));
}

/**
 * Un renglón con cada acorde encima de su sílaba. Si no entra a lo ancho, corta entre palabras y el acorde baja con la
 * suya. Todas las medidas van en `em`: se agranda cambiando el tamaño de letra del contenedor.
 */
export default function ChartLine({ line, content, cuts, ...view }: ChartView & { line: Segment[]; cuts?: number[] }) {
  const hasText = hasWords(line);
  const chords = line.flatMap(({ chord }) => chord ?? []);

  if (content === 'chords') {
    if (!chords.length) return null;
    return (
      <p className='text-[1.15em]'>
        {chords.map((chord, i) => (
          <span key={i} className='inline-block max-w-full pr-[1.1em] [overflow-wrap:anywhere]'>
            <Chord text={chord} {...view} />
          </span>
        ))}
      </p>
    );
  }

  if (!hasText && !chords.length) return content === 'both' ? <div aria-hidden='true' className='h-[0.6em]' /> : null;
  if (content === 'lyrics' && !hasText) return null;
  if (content === 'lyrics' || !chords.length) {
    const text = line.map(({ text }) => text).join('');
    return <p className='[overflow-wrap:anywhere]'>{cuts ? <Syllables text={text} from={0} cuts={cuts} /> : text}</p>;
  }

  // Letras de texto que ocupa un acorde, que va en negrita, con su separación.
  const needed = (chord: string) => renderChord(chord, view).length * 1.35 + 1;
  const groups = hasText ? coverChords(wordGroups(line), needed) : wordGroups(line);

  const before = (i: number, j: number) => lettersIn([...groups.slice(0, i).flat(), ...groups[i].slice(0, j)].map(({ text }) => text).join(''));

  return (
    <p>
      {groups.map((group, i) => (
        <span key={i} className='inline-block max-w-full align-bottom'>
          {group.map(({ chord, text }, j) => (
            <span key={j} className='inline-block max-w-full align-bottom [overflow-wrap:anywhere]'>
              <span className={`block min-h-[1.22em] ${hasText ? 'pr-[0.35em]' : 'pr-[1.1em]'}`}>
                {chord && <Chord text={chord} {...view} />}
              </span>
              {hasText && <span className='block min-h-[1.22em]'>{cuts ? <Syllables text={keepSpaces(text)} from={before(i, j)} cuts={cuts} /> : keepSpaces(text)}</span>}
            </span>
          ))}
        </span>
      ))}
    </p>
  );
}
