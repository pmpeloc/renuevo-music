import { MUSICAL_KEYS, type MusicalKey } from '../../types/index.ts';
import { interval, isMinor } from '../chords.ts';
import type { VoiceRange } from '../voice/advice.ts';

/*
 * En qué tono canta más fuerte toda la iglesia. La melodía se mira en la octava de las mujeres; los varones cantan lo
 * mismo una octava abajo. Todo en midi. Nada de acá cambia un tono: solo recomienda.
 */

/** Una melodía, como la cantaron en `key`. `notes`: cuántos segundos dura en total cada nota, si se sabe. */
export type Melody = { key: MusicalKey; low: number; high: number; notes: [midi: number, seconds: number][] | null };

/** De La (A3) a Re agudo (D5): lo que comparten mujeres y varones que no son cantantes. Con el uso se corre: `learnedLimits`. */
export const LIMITS: VoiceRange = { low: 57, high: 74 };

/** De ahí para arriba se toca de paso: quedarse cansa. */
const PASSING = 2;
/** La parte del tiempo que se puede estar ahí arriba. */
const PASSING_SHARE = 0.1;

/** Cómo queda la melodía en un tono. `over` y `under`: semitonos que se pasa. `long`: cuánto pesa el tiempo arriba. `weak`: cuánto le falta para sonar con fuerza. */
export type Placement = { low: number; high: number; over: number; under: number; long: number; weak: number; cost: number };

function place(melody: Melody, shift: number, limits: VoiceRange): Placement {
  const low = melody.low + shift;
  const high = melody.high + shift;
  const comfortable = limits.high - PASSING;
  const over = Math.max(0, high - limits.high);
  const under = Math.max(0, limits.low - low);
  const weak = Math.max(0, comfortable - high);
  let long = 0;
  if (melody.notes?.length) {
    const total = melody.notes.reduce((sum, [, seconds]) => sum + seconds, 0);
    const above = melody.notes.reduce((sum, [midi, seconds]) => sum + (midi + shift > comfortable ? seconds : 0), 0);
    long = Math.round(10 * Math.max(0, (total ? above / total : 0) - PASSING_SHARE));
  }
  // Pasarse arriba deja a la gente afuera; abajo se canta sin fuerza.
  return { low, high, over, under, long, weak, cost: 3 * over + 2 * under + long + weak };
}

/** La melodía en ese tono, en la octava que mejor le queda a la gente. */
export function placeIn(melody: Melody, key: MusicalKey, limits: VoiceRange): Placement {
  const up = interval(melody.key, key);
  return [-24, -12, 0, 12, 24].map((octave) => place(melody, up + octave, limits)).reduce((best, next) => (next.cost < best.cost ? next : best));
}

export type StrongKey = { key: MusicalKey; times: number };

export type Recommendation = {
  /** El de la gente. */
  people: MusicalKey;
  /** `sung`: ya la cantaron fuerte ahí. `melody`: lo dice la regla. */
  why: 'sung' | 'melody';
  /** Cuántas veces la cantaron fuerte. */
  times: number;
  /** El recomendado: el de la gente, o uno cercano que también le queda a quien dirige. */
  key: MusicalKey;
  /** `moved`: se corrió para su voz. `apart`: no le entra ni corriéndolo. `unknown`: no midió su voz, o falta la melodía. */
  leader: 'fits' | 'moved' | 'apart' | 'unknown';
  /** Cómo le queda a quien dirige el tono de la gente, si no le entra. */
  trouble: 'high' | 'low' | null;
  /** No entra entera en ningún tono: `people` es donde menos cuesta. */
  wide: boolean;
};

/** Cuánto puede correrse el tono por quien dirige. */
const MOST_SHIFT = 2;
/** Un cantante llega un poco más allá de lo que midió como cómodo; para arriba, más. */
const LEADER = { above: 2, below: 1 };

/** Si le entra a esa voz en alguna octava, `null`; si no, de qué lado se pasa menos mal. */
function troubleFor({ low, high }: Placement, voice: VoiceRange): 'high' | 'low' | null {
  const ways = [-24, -12, 0, 12].map((octave) => ({
    above: Math.max(0, high + octave - voice.high - LEADER.above),
    below: Math.max(0, voice.low - LEADER.below - low - octave),
  }));
  const best = ways.reduce((best, next) => (next.above + next.below < best.above + best.below ? next : best));
  if (!best.above && !best.below) return null;
  return best.above > best.below ? 'high' : 'low';
}

type Question = {
  /** `null`: todavía no se conoce. */
  melody: Melody | null;
  limits: VoiceRange;
  /** Los tonos de la banda, del más usado al menos: deciden los empates. */
  team: MusicalKey[];
  /** La voz de quien dirige. */
  voice: VoiceRange | null;
  strong: StrongKey | null;
};

/** `null`: no hay con qué recomendar. */
export function recommend({ melody, limits, team, voice, strong }: Question): Recommendation | null {
  if (!melody) return strong && { people: strong.key, why: 'sung', times: strong.times, key: strong.key, leader: 'unknown', trouble: null, wide: false };

  const all = MUSICAL_KEYS.filter((key) => isMinor(key) === isMinor(melody.key)).map((key) => ({ key, ...placeIn(melody, key, limits) }));
  const sung = strong && all.find(({ key }) => key === strong.key);
  const cheapest = Math.min(...all.map(({ cost }) => cost));
  const tied = all.filter(({ cost }) => cost === cheapest).sort((a, b) => a.high - b.high);
  const usual = team.map((key) => tied.find((option) => option.key === key)).find(Boolean);
  const best = sung ?? usual ?? tied[tied.length >> 1];
  const base = {
    people: best.key,
    why: sung ? ('sung' as const) : ('melody' as const),
    times: sung ? strong!.times : 0,
    wide: !sung && best.over + best.under > 0,
  };

  if (!voice) return { ...base, key: best.key, leader: 'unknown', trouble: null };
  const trouble = troubleFor(best, voice);
  if (!trouble) return { ...base, key: best.key, leader: 'fits', trouble: null };
  const near = all
    .map((option) => ({ ...option, away: Math.min(interval(best.key, option.key), interval(option.key, best.key)) }))
    .filter((option) => option.away > 0 && option.away <= MOST_SHIFT)
    // La gente sigue llegando igual que antes.
    .filter((option) => option.over <= best.over && option.under <= best.under && !troubleFor(option, voice))
    .sort((a, b) => a.away - b.away || a.cost - b.cost)[0];
  return near ? { ...base, key: near.key, leader: 'moved', trouble } : { ...base, key: best.key, leader: 'apart', trouble };
}

/** Cómo le queda a la gente otro tono, al lado del recomendado. `null`: es de otro modo y no se puede comparar. */
export function judge(melody: Melody, key: MusicalKey, people: MusicalKey, limits: VoiceRange): 'good' | 'high' | 'low' | null {
  if (isMinor(key) !== isMinor(melody.key)) return null;
  const here = placeIn(melody, key, limits);
  const best = placeIn(melody, people, limits);
  if (here.cost - best.cost <= 1) return 'good';
  if (here.over > best.over) return 'high';
  if (here.under > best.under) return 'low';
  return here.long > best.long ? 'high' : 'low';
}

// ------------------------------------------------------------
// Lo que se aprende de cada servicio
// ------------------------------------------------------------

/** Cómo cantó la gente una canción en un servicio. `side`, solo si costó: por alta o por baja. */
export type Answer = { song_id: string; key: MusicalKey; answer: 'strong' | 'normal' | 'hard'; side: 'high' | 'low' | null };

const STRONG_TIMES = 2;

/** El tono en que la gente ya la cantó fuerte dos veces o más, y más de las que le costó. `answers`, de la más nueva a la más vieja. */
export function strongKeyOf(songId: string, answers: Answer[]): StrongKey | null {
  const count = new Map<MusicalKey, { strong: number; hard: number }>();
  for (const { song_id, key, answer } of answers) {
    if (song_id !== songId) continue;
    const at = count.get(key) ?? { strong: 0, hard: 0 };
    if (answer === 'strong') at.strong++;
    if (answer === 'hard') at.hard++;
    count.set(key, at);
  }
  // El orden es estable: con las mismas veces, gana la más nueva.
  const [best] = [...count].filter(([, { strong, hard }]) => strong >= STRONG_TIMES && strong > hard).sort(([, a], [, b]) => b.strong - a.strong);
  return best ? { key: best[0], times: best[1].strong } : null;
}

/** Con cuántas respuestas parecidas, y en cuántas canciones distintas, se corre un límite. */
const ENOUGH = { answers: 5, songs: 3 };
const MOST_LEARNED = 2;
/** Hasta qué distancia del límite una respuesta dice algo de él. */
const NEAR = 2;

const isEnough = (side: Answer[], against: Answer[]) =>
  side.length >= ENOUGH.answers && new Set(side.map(({ song_id }) => song_id)).size >= ENOUGH.songs && side.length > against.length;

/** Cuánto se corre un límite. `at` crece hacia afuera: así arriba y abajo se cuentan igual. */
function learn(limit: number, heard: { answer: Answer; at: number }[], side: 'high' | 'low'): number {
  const pick = (what: Answer['answer'], from: number, to: number) =>
    heard.filter(({ answer, at }) => answer.answer === what && (what !== 'hard' || answer.side === side) && at >= from && at <= to).map(({ answer }) => answer);

  let shift = 0;
  // Costó donde se suponía que llegaban.
  while (shift > -MOST_LEARNED && isEnough(pick('hard', limit + shift - NEAR, limit + shift), pick('strong', limit + shift, Infinity))) shift--;
  if (shift) return shift;
  // Cantaron fuerte donde se suponía que no llegaban.
  while (shift < MOST_LEARNED && isEnough(pick('strong', limit + shift + 1, limit + shift + NEAR), pick('hard', limit + shift - NEAR, limit + shift + 1))) shift++;
  return shift;
}

/** Hasta dónde llega esta congregación, según lo que contaron. Se calcula siempre de cero: si se corrige una respuesta, vuelve atrás. */
export function learnedLimits(answers: Answer[], melodies: Map<string, Omit<Melody, 'notes'>>): VoiceRange {
  const heard = answers.flatMap((answer) => {
    const melody = melodies.get(answer.song_id);
    if (!melody || isMinor(melody.key) !== isMinor(answer.key)) return [];
    return [{ answer, ...placeIn({ ...melody, notes: null }, answer.key, LIMITS) }];
  });
  const up = learn(LIMITS.high, heard.map(({ answer, high }) => ({ answer, at: high })), 'high');
  const down = learn(-LIMITS.low, heard.map(({ answer, low }) => ({ answer, at: -low })), 'low');
  return { low: LIMITS.low - down, high: LIMITS.high + up };
}

/** Los tonos, del más usado al menos. */
export function usualKeys(keys: (MusicalKey | null)[]): MusicalKey[] {
  const count = new Map<MusicalKey, number>();
  for (const key of keys) if (key) count.set(key, (count.get(key) ?? 0) + 1);
  return [...count].sort(([, a], [, b]) => b - a).map(([key]) => key);
}
