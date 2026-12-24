import { coverChords, hasWords, wordGroups, type Segment } from '@/lib/chart';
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
      className={`font-bold ${known ? 'text-accent-soft' : 'text-warning underline decoration-dotted underline-offset-2'}`}
      title={known ? undefined : 'No se reconoce como acorde'}>
      {renderChord(text, { original, sounding, capo, notation, simple })}
    </b>
  );
}

// Un espacio común al final de un bloque no ocupa lugar y pegaría una palabra con la otra.
const keepSpaces = (text: string) => text.replace(/ /g, '\u00a0');

/**
 * Un renglón con cada acorde encima de su sílaba. Si no entra a lo ancho, corta entre palabras y el acorde baja con la
 * suya. Todas las medidas van en `em`: se agranda cambiando el tamaño de letra del contenedor.
 */
export default function ChartLine({ line, content, ...view }: ChartView & { line: Segment[] }) {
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
    return <p className='[overflow-wrap:anywhere]'>{line.map(({ text }) => text).join('')}</p>;
  }

  // Letras de texto que ocupa un acorde, que va en negrita, con su separación.
  const needed = (chord: string) => renderChord(chord, view).length * 1.35 + 1;
  const groups = hasText ? coverChords(wordGroups(line), needed) : wordGroups(line);

  return (
    <p>
      {groups.map((group, i) => (
        <span key={i} className='inline-block max-w-full align-bottom'>
          {group.map(({ chord, text }, j) => (
            <span key={j} className='inline-block max-w-full align-bottom [overflow-wrap:anywhere]'>
              <span className={`block min-h-[1.22em] ${hasText ? 'pr-[0.35em]' : 'pr-[1.1em]'}`}>
                {chord && <Chord text={chord} {...view} />}
              </span>
              {hasText && <span className='block min-h-[1.22em]'>{keepSpaces(text)}</span>}
            </span>
          ))}
        </span>
      ))}
    </p>
  );
}
