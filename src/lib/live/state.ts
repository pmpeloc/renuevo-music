import type { Arrangement } from '../sing/arrange.ts';
import type { MusicalKey } from '../../types/index.ts';

/** Lo que va en una diapositiva: dos renglones, o uno si es largo. El mismo de `presenter.ts`. */
const SLIDE_LENGTH = 60;

/** `n`: desde 0, en el orden en que se canta. `text` vacío: no se canta nada. `next`: la que sigue. */
export type Slide = { n: number; total: number; part: string | null; text: string; next: string | null };

/**
 * Lo que manda quien transmite. El contrato con Renuevo Presenter está en docs/transmision.md: no cambiarlo de un solo lado.
 * `since`: cuándo empezó a transmitir; si hay dos, vale el último. `at`: en qué segundo de la canción iba a la hora `sentAt`.
 */
export type LiveState = {
  v: 1;
  from: string;
  since: number;
  sentAt: number;
  name: string;
  serviceId: string;
  itemId: string;
  songId: string;
  title: string;
  key: MusicalKey;
  bpm: number;
  playing: boolean;
  at: number;
  speed: number;
  line: number | null;
  slide: Slide | null;
  /** Ya no transmite más. */
  over?: true;
  /** Le contesta a quien preguntó: sirve para medir cuánto tarda en llegar. */
  echo?: { to: string; t: number };
};

const number = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

/** Lo que llega por el canal es de afuera: si no se entiende, no se usa. */
export function readState(data: unknown): LiveState | null {
  const state = Object(data) as LiveState;
  const texts = [state.from, state.name, state.serviceId, state.itemId, state.songId, state.title, state.key];
  const numbers = [state.since, state.sentAt, state.at, state.speed, state.bpm];
  const right = state.v === 1 && texts.every((text) => typeof text === 'string' && text.length < 300) && numbers.every(number) && state.speed > 0 && state.speed < 5 && typeof state.playing === 'boolean';
  return right && /^[A-G][#b]?m?$/.test(state.key) ? state : null;
}

/** La letra en diapositivas, en el orden en que se canta y con las repeticiones. `lines`: de qué renglón a cuál. */
export function slidesOf({ lines }: Pick<Arrangement, 'lines'>): { from: number; part: string | null; text: string }[] {
  const slides: { from: number; part: string | null; text: string; open: boolean }[] = [];
  let part: string | null = null;
  lines.forEach((line, i) => {
    part = line.part ?? part;
    const text = line.music ? '' : line.text.replace(/\s+/g, ' ').trim();
    const last = slides.at(-1);
    if (last && !line.part && last.open && text && last.text.length + text.length <= SLIDE_LENGTH) {
      last.text += `\n${text}`;
      last.open = false;
    } else slides.push({ from: i, part, text, open: text !== '' });
  });
  return slides.map(({ from, part, text }) => ({ from, part, text }));
}

export function slideAt(slides: ReturnType<typeof slidesOf>, line: number | null): Slide | null {
  const n = line === null ? -1 : slides.findLastIndex(({ from }) => from <= line);
  if (n < 0) return null;
  return { n, total: slides.length, part: slides[n].part, text: slides[n].text, next: slides.slice(n + 1).find(({ text }) => text)?.text ?? null };
}
