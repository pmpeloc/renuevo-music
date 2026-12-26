import type { MusicalKey } from '../../types/index.ts';
import type { VoiceRange } from '../voice/advice.ts';
import { noteName } from '../voice/notes.ts';
import { LIMITS, judge, placeIn, recommend, type Melody, type StrongKey } from './congregation.ts';

type Name = (key: MusicalKey) => string;

/** Una nota como se dice hablando: «Sol agudo», «La», «Sol grave». De Do central a Si no hace falta aclarar. */
export function spokenNote(midi: number, name: Name): string {
  const note = name(noteName(midi).slice(0, -1) as MusicalKey);
  return midi >= 72 ? `${note} agudo` : midi < 60 ? `${note} grave` : note;
}

export type KeyAdvice = {
  title: string;
  lines: string[];
  /** Cómo queda el que está elegido, si no es el recomendado. */
  current: { title: string; text: string } | null;
  /** El que se ofrece usar. `null`: ya está elegido, o no hay con qué recomendar. */
  use: MusicalKey | null;
  /** Falta la melodía: se puede cantar o cargar. */
  missing: boolean;
};

type Question = {
  melody: Melody | null;
  limits: VoiceRange;
  team: MusicalKey[];
  voice: VoiceRange | null;
  strong: StrongKey | null;
  /** El elegido hasta ahora. */
  chosen: MusicalKey | null;
  /** El último tono en que la cantó quien mira, si se sabe. */
  last?: MusicalKey | null;
  /** Quien mira es quien la dirige. */
  own: boolean;
  name: Name;
  /** Cómo se escribe una nota suelta, si no es igual que un tono. */
  note?: Name;
};

/** Lo que dice la app debajo de «Tono». */
export function keyAdvice({ chosen, last = null, own, name, note = name, ...facts }: Question): KeyAdvice {
  const { melody, limits } = facts;
  const found = recommend(facts);
  if (!found) {
    return {
      // Con su tono guardado, que no parezca que la app se lo olvidó: lo que falta es la melodía.
      title: last ? `Tu último tono en esta canción: ${name(last)}.` : 'Todavía no conozco esta melodía.',
      lines: [
        last
          ? 'Para decirte si ahí llega toda la iglesia, me falta conocer la melodía. Cantala una vez en Registro vocal, o cargala.'
          : 'Cantala una vez en Registro vocal, o cargala, y te recomiendo un tono.',
      ],
      current: null,
      use: null,
      missing: true,
    };
  }

  const { people, key, why, times, wide, leader, trouble } = found;
  const lines: string[] = [];
  if (why === 'sung') lines.push(`Ya la cantaron fuerte ahí ${times} veces.`);
  else if (wide && melody) {
    const { low, high } = placeIn(melody, people, limits);
    lines.push(`En ${name(people)} es donde menos cuesta: va de un ${spokenNote(low, note)} a un ${spokenNote(high, note)}.`);
  } else lines.push('Queda con fuerza y casi todos llegan.');

  if (trouble) {
    const voice = `${own ? 'A tu voz' : 'A la voz de quien dirige'} le queda ${trouble === 'high' ? 'alto' : 'bajo'}.`;
    lines.push(
      leader === 'moved'
        ? `${voice} En ${name(key)} ${own ? 'te' : 'le'} queda mejor y la iglesia todavía llega.`
        : `${voice} Puede guiarla otra voz, o repartirla entre dos.`,
    );
  }

  return {
    title: wide ? 'Es una canción muy ancha.' : `Para que cante toda la iglesia: ${name(people)}.`,
    lines,
    current: melody && chosen && chosen !== key && chosen !== people ? currentText(melody, chosen, people, limits, name, note) : null,
    use: chosen === key ? null : key,
    missing: !melody,
  };
}

function currentText(melody: Melody, chosen: MusicalKey, people: MusicalKey, limits: VoiceRange, name: Name, note: Name): KeyAdvice['current'] {
  const how = judge(melody, chosen, people, limits);
  if (!how) return null;
  const { low, high, under } = placeIn(melody, chosen, limits);
  if (how === 'good') return { title: `En ${name(chosen)} también queda bien.`, text: '' };
  if (how === 'high') return { title: `En ${name(chosen)} queda alto.`, text: `Llega a un ${spokenNote(high, note)} y a muchos les va a costar.` };
  return {
    title: `En ${name(chosen)} queda bajo.`,
    text: under > 0 ? `Baja a un ${spokenNote(low, note)} y muchos no llegan.` : 'Se canta cómodo, pero pierde fuerza.',
  };
}

/** Lo que cambió por lo que contaron, para avisarlo. `null`: nada. */
export function limitsText(before: VoiceRange, after: VoiceRange, name: Name): string | null {
  const says: string[] = [];
  if (after.high !== before.high) says.push(`hasta ${spokenNote(after.high, name)} arriba`);
  if (after.low !== before.low) says.push(`hasta ${spokenNote(after.low, name)} abajo`);
  return says.length ? `Con lo que contaron, las recomendaciones ahora van ${says.join(' y ')}.` : null;
}

/** Hasta dónde llega hoy la gente, y si se aprendió o es el punto de partida. */
export function reachText(limits: VoiceRange, name: Name): string {
  const reach = `de ${spokenNote(limits.low, name)} a ${spokenNote(limits.high, name)}`;
  return limits.low === LIMITS.low && limits.high === LIMITS.high
    ? `Por ahora cuento con que la gente canta ${reach}, como en cualquier iglesia. Se ajusta con lo que cuenten después de cada servicio.`
    : `Por lo que fueron contando, la gente canta ${reach}.`;
}
