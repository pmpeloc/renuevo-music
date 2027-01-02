import { sectionName } from '../chart.ts';
import { USUAL_BEATS, type Arrangement, type Bar, type Feel, type Rhythm } from './arrange.ts';
import phraseData from './frases.json' with { type: 'json' };

/**
 * Qué toca la percusión en cada compás. Sin audio, y siempre da lo mismo. Las frases son de bateristas de verdad (`frases.json`),
 * llevadas al cajón. Los números salen de la maqueta que aprobó Misael (`docs/duet/maquetas/percusion/motor.mjs`): cambiarlos cambia cómo suena.
 */

/** Un golpe de una frase: en qué semicorchea, con qué lo tocó el baterista y con cuánta fuerza. */
type Note = [at: number, piece: string, strength: number];
type PhraseList = 'entrada' | 'estrofa' | 'coro' | 'vuelta' | 'puente' | 'corofinal' | 'remate' | 'final';
type Phrases = Record<PhraseList, Note[][]>;
const PHRASES = phraseData as unknown as Record<'lento' | 'medio' | 'movido', Phrases>;
const PHRASES_OF = { slow: PHRASES.lento, medium: PHRASES.medio, fast: PHRASES.movido };

/**
 * Las rápidas, en corcheas: a ese tempo las semicorcheas suenan como una metralleta. Como la batería de las grabaciones: bombo en el 1
 * y el 3, caja en el 2 y el 4. La estrofa va en negras; el coro suma el «y» del 2. `H`: toquecitos, para cuando no está el shaker.
 */
const QUARTERS: Note[] = [[0, 'K', 0.88], [4, 'S', 0.8], [8, 'K', 0.82], [12, 'S', 0.84]];
const GHOSTS: Note[] = [[2, 'H', 0.45], [6, 'H', 0.55], [10, 'H', 0.45], [14, 'H', 0.6]];
const DRIVING: Note[] = [[0, 'K', 1], [2, 'H', 0.5], [4, 'S', 0.96], [6, 'K', 0.82], [8, 'K', 0.86], [10, 'H', 0.5], [12, 'S', 1], [14, 'H', 0.6]];
const PUSHED: Note[] = [...DRIVING.slice(0, -1), [14, 'K', 0.7]];
const CLOSING: Note[] = [[0, 'K', 1], [4, 'S', 0.9], [6, 'T2', 0.8], [8, 'T1', 0.85], [10, 'T1', 0.9], [12, 'S', 0.94], [14, 'S', 1]];
const quickPhrases = (chorus: Note[][]): Phrases => ({
  entrada: [QUARTERS],
  estrofa: [QUARTERS],
  puente: [[...QUARTERS, ...GHOSTS]],
  vuelta: [[...QUARTERS, ...GHOSTS]],
  coro: chorus,
  corofinal: chorus,
  remate: [CLOSING],
  final: [CLOSING],
});
const QUICK_PHRASES = { slow: quickPhrases([[...QUARTERS, ...GHOSTS]]), medium: quickPhrases([DRIVING]), fast: quickPhrases([DRIVING, PUSHED]) };

export type PartKind = 'intro' | 'verse' | 'build' | 'chorus' | 'turn' | 'bridge' | 'last' | 'end';
/** Cuánto toca el shaker: nada, los pulsos 2 y 4, corcheas, y con algunas semicorcheas o todas. `one`: un solo golpe. */
type Shaking = '' | 'backbeat' | 'eighths' | 'most' | 'all' | 'one';

/** `half`: a la mitad del tempo, el compás de percusión dura 8 pulsos. `quick`: a tempo y en corcheas. */
export type Pace = 'usual' | 'half' | 'quick';

/** Un compás de percusión. No es un `Bar`, que es lo que dura un acorde. */
export type Measure = {
  kind: PartKind;
  /** El nombre de la parte, como está en la canción. */
  part: string;
  /** Cuál es de su parte, de cuántos, y cuál de la canción. */
  index: number;
  of: number;
  n: number;
  /** Dónde empieza y cuánto dura, en pulsos desde el comienzo del arreglo. */
  from: number;
  beats: number;
  pace: Pace;
  notes: Note[];
  strength: number;
  shaking: Shaking;
  fill?: true;
  rise?: true;
  last?: true;
  /** Un compás cortado puede tocar el final de la frase: cuántas semicorcheas se saltea. */
  skip: number;
  /** Las semicorcheas en que calla con la banda. */
  hush: [from: number, to: number][];
};

export type Instrument = 'cajon' | 'shaker';
/** G: grave. A: seco, en el borde. M: abierto. t, i: la yema de cada mano. S, Z, F: el shaker, de suave a fuerte. */
export type HitKind = 'G' | 'A' | 'M' | 't' | 'i' | 'S' | 'Z' | 'F';
/** `step`: en qué semicorchea del compás cae. `shift`: cuántos segundos antes o después de ella. `v`: la fuerza del golpe; `f`: la de la parte. */
export type Hit = { instrument: Instrument; kind: HitKind; step: number; shift: number; v: number; f: number };

/** Las semicorcheas de un compás de percusión. */
export const STEPS = 16;
/** Donde la grabación no tiene batería ni palmas: así se nota cuando entran. */
const SILENT: [from: number, to: number][] = [[0, STEPS]];
export const measureBeats = (pace: Pace) => (pace === 'half' ? 2 * USUAL_BEATS : USUAL_BEATS);
/**
 * Más rápido que esto, dieciséis golpes por compás suenan como una metralleta. Contar a la mitad se despega del piano, y en las
 * grabaciones la batería va a tempo: las que ya se revisaron van en corcheas (`quick`) y las demás siguen a la mitad hasta revisarlas.
 */
const FASTEST = 112;

/** Se elige por el tempo original de la canción, nunca por el que está probando el que canta. */
export function rhythmOf(bpm: number, feel?: Feel, quick?: boolean): { rhythm: Rhythm; pace: Pace } {
  const fast = bpm > FASTEST;
  if (fast && quick) return { rhythm: 'medium', pace: 'quick' };
  const real = fast ? bpm / 2 : bpm;
  const n = (real < 75 ? 0 : real < 90 ? 1 : 2) + (feel === 'drive' ? 1 : 0);
  return { rhythm: (['slow', 'medium', 'fast'] as const)[Math.min(2, n)], pace: fast ? 'half' : 'usual' };
}

// ------------------------------------------------------------
// Los compases
// ------------------------------------------------------------

/** `strength`: del primer compás al último. `shaking`: se reparte a lo largo de la parte. */
const PARTS: Record<Exclude<PartKind, 'end'>, { strength: [number, number]; list: PhraseList; shaking: Shaking[] }> = {
  intro: { strength: [0.5, 0.56], list: 'entrada', shaking: [''] },
  verse: { strength: [0.52, 0.64], list: 'estrofa', shaking: ['', '', '', '', 'backbeat', 'eighths', 'eighths', 'eighths'] },
  build: { strength: [0.64, 0.9], list: 'puente', shaking: ['backbeat', 'eighths', 'eighths', 'most'] },
  chorus: { strength: [0.94, 1], list: 'coro', shaking: ['most', 'most', 'most', 'most', 'all', 'all', 'most', 'all'] },
  turn: { strength: [0.8, 0.84], list: 'vuelta', shaking: ['eighths', 'backbeat', 'backbeat', 'eighths'] },
  bridge: { strength: [0.64, 0.96], list: 'puente', shaking: ['backbeat', 'backbeat', 'eighths', 'eighths', 'eighths', 'eighths', 'most', 'all'] },
  last: { strength: [1, 1], list: 'corofinal', shaking: ['all', 'most', 'all', 'all', 'most', 'all', 'all', 'all'] },
};
/** Por el tipo de sección. Lo que no se reconoce («Oh», «Tag») va con una fuerza intermedia, entre la estrofa y el coro. */
const KIND_OF: Record<string, Exclude<PartKind, 'end'>> = { In: 'intro', V: 'verse', P: 'build', C: 'chorus', Pu: 'bridge', It: 'turn', Is: 'turn', So: 'turn', F: 'turn' };

/** La subida de antes del coro: corcheas que crecen y cuatro golpes seguidos al final. */
const RISE: Note[] = [0, 2, 4, 6, 8, 10, 12, 13, 14, 15].flatMap((at, i): Note[] => {
  const late = [0, 0.05, -0.03, 0.06][i % 4];
  return [[at + late, 'S', Number((0.42 + 0.058 * i).toFixed(2))], ...(at % 4 ? [] : [[at, 'K', Number((0.6 + at / 30).toFixed(2))] as Note])];
});
/** La misma frase, con un golpe grave ahí si no lo tenía. */
const grounded = (notes: Note[], at = 0): Note[] => (notes.some(([t, piece]) => piece === 'K' && Math.abs(t - at) < 0.6) ? notes : [...notes, [at, 'K', 1]]);

/** Los cortes de la banda más cortos que un compás. En los largos la banda deja sola a la percusión, que sigue. */
function shortStops(bars: Bar[], starts: number[]): [from: number, to: number][] {
  const stops: [number, number][] = [];
  bars.forEach(({ riff, over, quiet, beats }, i) => {
    if (i === bars.length - 1 || quiet || over || !riff || riff.length) return;
    const before = stops.at(-1);
    if (before?.[1] === starts[i]) before[1] += beats;
    else stops.push([starts[i], starts[i] + beats]);
  });
  return stops.filter(([from, to]) => to - from < USUAL_BEATS);
}

/** Los compases de percusión de toda la canción, sobre el arreglo completo: antes de `entrance`. */
export function measuresOf({ bars }: Pick<Arrangement, 'bars'>, rhythm: Rhythm, pace: Pace): Measure[] {
  const quick = pace === 'quick';
  const full = measureBeats(pace);
  const stepsPerBeat = STEPS / full;
  const phrases = (quick ? QUICK_PHRASES : PHRASES_OF)[rhythm];
  const starts: number[] = [];
  let sum = 0;
  for (const { beats } of bars) {
    starts.push(sum);
    sum += beats;
  }
  const lastBar = bars.length - 1;
  const end = starts[lastBar];
  const barAt = (beat: number) => bars[starts.findLastIndex((start) => start <= beat + 1e-6)];
  const stops = shortStops(bars, starts);

  const parts = bars.flatMap((bar, i) =>
    bar.down && i < lastBar ? [{ title: bar.part ?? '', kind: KIND_OF[sectionName(bar.part ?? '')?.kind ?? ''] ?? 'turn', from: starts[i], to: end, pickup: Boolean(bar.half) }] : [],
  );
  parts.forEach((part, i) => (part.to = parts[i + 1]?.from ?? end));
  const choruses = parts.filter(({ kind }) => kind === 'chorus');
  if (choruses.length > 1) choruses.at(-1)!.kind = 'last';

  const measures: Measure[] = [];
  parts.forEach((part, p) => {
    const next = parts[p + 1];
    const spans: { from: number; beats: number; pickup?: true }[] = [];
    let at = part.from;
    if (part.pickup) {
      const beats = Math.min(USUAL_BEATS / 2, part.to - at);
      spans.push({ from: at, beats, pickup: true });
      at += beats;
    }
    for (; at < part.to; at += full) spans.push({ from: at, beats: Math.min(full, part.to - at) });
    const of = spans.filter(({ pickup }) => !pickup).length;

    spans.forEach(({ from, beats, pickup }, s) => {
      const i = part.pickup ? s - 1 : s;
      // Lo medido en la grabación manda sobre el nombre: suave se toca como estrofa y fuerte, como coro.
      const force = barAt(from).force;
      const kind = (force === 0 || force === 1) && part.kind !== 'intro' ? 'verse' : force === 3 && part.kind !== 'last' ? 'chorus' : part.kind;
      const { strength: [soft, loud], list, shaking } = PARTS[kind];
      const lines = phrases[list];
      let notes = lines[(i + lines.length) % lines.length];
      let fill = false;
      let rise = false;
      if (i === 0 && (kind === 'chorus' || kind === 'last')) notes = grounded(notes);
      if (i === of - 1 && !pickup) {
        // Se anuncia la parte que viene. Si se repite la misma y es corta, no: serían remates todo el tiempo.
        const changes = !next || of >= 4 || next.title !== part.title;
        if (!next) {
          notes = phrases.final[0];
          fill = true;
        } else if (changes && of >= 2) {
          if (kind === 'intro') {
            const ending = phrases.remate[0].filter(([t, piece]) => t >= 11.5 && 'KSXT1T2T3'.includes(piece));
            notes = [...notes.filter(([t]) => t < 11.5), ...ending.map(([t, piece, v]): Note => [t, piece, v * 0.75])];
          } else if ((part.kind === 'bridge' || part.kind === 'build') && of >= 4 && (next.kind === 'chorus' || next.kind === 'last') && force !== 0 && force !== 1) {
            notes = quick ? RISE.filter(([at]) => Math.round(at) % 2 === 0) : RISE;
            rise = true;
          } else {
            notes = phrases.remate[0];
            fill = true;
          }
        }
      }
      const index = Math.max(0, i);
      const climb = soft + (loud - soft) * (of > 1 ? index / (of - 1) : 1);
      // En las rápidas la batería casi no baja en la estrofa: más suave que esto, parece que se cae.
      const strength = quick ? Math.max(0.76, climb) : climb;
      // Un compás corto toca el final de la frase si anuncia o empieza por la mitad; si no, el comienzo.
      const skip = fill || rise || pickup ? STEPS - beats * stepsPerBeat : 0;
      const stepOf = (beat: number) => (beat - from) * stepsPerBeat + skip;
      for (const [, back] of stops) if (back >= from && back < from + beats) notes = grounded(notes, stepOf(back));
      measures.push({
        kind,
        part: part.title,
        index,
        of,
        n: measures.length + 1,
        from,
        beats,
        pace,
        notes,
        strength: fill ? Math.max(strength, kind === 'verse' ? 0.78 : 0.85) : strength,
        shaking: shaking[Math.floor((index * shaking.length) / of)] || (quick && kind === 'verse' ? 'backbeat' : ''),
        ...(fill && { fill }),
        ...(rise && { rise }),
        skip,
        hush: force === 0 ? SILENT : stops.filter(([a, b]) => a < from + beats && b > from).map(([a, b]) => [Math.max(0, stepOf(a)), Math.min(STEPS, stepOf(b))]),
      });
    });
  });
  // Con el último acorde, un golpe, y se deja sonar. No se frena: el tiempo lo lleva el piano.
  if (parts.length) {
    const { beats, force } = bars[lastBar];
    measures.push({ kind: 'end', part: parts.at(-1)!.title, index: 0, of: 1, n: measures.length + 1, from: end, beats, pace, notes: [[0, 'K', 1]], strength: force === 1 ? 0.6 : 1, shaking: 'one', last: true, skip: 0, hush: force === 0 ? SILENT : [] });
  }
  return measures;
}

// ------------------------------------------------------------
// Los golpes
// ------------------------------------------------------------

/** Lo que dura una semicorchea, en segundos. */
const stepSeconds = (bpm: number) => 15 / bpm;
/** Un número entre -1 y 1 que parece al azar pero siempre es el mismo. */
function wobble(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return 2 * (x - Math.floor(x)) - 1;
}
/** Uno de la lista, siempre el mismo para el mismo número. */
const pick = <T>(list: T[], n: number): T => list[Math.floor((wobble(n) + 1) * 2.499)];

type CajonKind = 'G' | 'A' | 'M' | 't' | 'i';
type Stroke = { at: number; kind: CajonKind; v: number };
/** Dónde golpea el cajonero lo que tocó el baterista, y cuánto más suave. */
const ON_CAJON: Record<string, [CajonKind, number]> = {
  K: ['G', 1],
  S: ['A', 1],
  X: ['A', 0.75],
  T1: ['M', 0.85],
  T2: ['M', 0.75],
  T3: ['G', 0.9],
  H: ['t', 0.75],
  O: ['t', 0.9],
  R: ['t', 0.75],
  B: ['t', 0.9],
};
/** Quién se queda con el lugar si dos caen juntos. */
const RANK: Record<CajonKind, number> = { G: 2, A: 2, M: 1.5, t: 0, i: 0 };
const isTip = ({ kind }: Stroke) => kind === 't' || kind === 'i';
/** Toquecitos sueltos para cuando el baterista no tocó semicorcheas. */
const TAPS: [at: number, strength: number][][] = [
  [[3, 0.34], [11, 0.26]],
  [[7, 0.24], [15, 0.36]],
  [[3, 0.3], [5, 0.2]],
  [[2.97, 0.26], [11, 0.36], [15, 0.22]],
  [[13, 0.24], [15, 0.32]],
];
/** Dos manos: nada más cerca que esto, en segundos. Es lo que evita el efecto de metralleta. */
const HANDS = 0.1;
const FINGERS = 0.125;
/** Se reparten el ritmo: donde suena el shaker, el cajón no rellena. */
const SHARED = 0.07;

/** `shaker`: en qué semicorcheas suena. */
function cajonIn(measure: Measure, bpm: number, shaker: number[]): Stroke[] {
  const { notes, n, fill, last, rise, pace } = measure;
  const step = stepSeconds(bpm);
  const wanted = notes.flatMap(([at, piece, v]): Stroke[] => {
    const on = ON_CAJON[piece];
    if (!on) return [];
    // Un golpe de redoblante muy flojo es un roce: va más adentro.
    return [piece === 'S' && v < 0.4 ? { at, kind: 'M', v: v * 0.9 } : { at, kind: on[0], v: v * on[1] }];
  });
  const busy = notes.some(([at, piece]) => 'HOR'.includes(piece) && Math.round(at) % 2);
  if (!busy && !shaker.length && !fill && !last && !rise && pace !== 'quick') {
    for (const [at, v] of pick(TAPS, n * 3.7)) wanted.push({ at: at + wobble(n + at) * 0.05, kind: 'i', v });
  }
  wanted.sort((a, b) => RANK[b.kind] - RANK[a.kind] || b.v - a.v);

  let strokes: Stroke[] = [];
  for (const stroke of wanted) {
    const tip = isTip(stroke);
    const near = (at: number, seconds: number) => Math.abs(at - stroke.at) * step < seconds;
    if (strokes.some(({ at }) => near(at, tip ? FINGERS : HANDS))) continue;
    if (tip && shaker.some((at) => near(at, SHARED))) continue;
    const between = Boolean(Math.round(stroke.at) % 2);
    // Algunos huecos quedan en silencio, y cambian de compás a compás.
    if (tip && busy && between && wobble(n * 1.9 + stroke.at * 0.7) > 0.2) continue;
    if (tip && between) stroke.kind = 'i';
    strokes.push(stroke);
  }
  strokes.sort((a, b) => a.at - b.at);
  const spare = crowded(strokes);
  strokes = strokes.filter((stroke) => !spare.has(stroke));

  // En un repique las manos se turnan: una en el borde y la otra más adentro.
  let before: Stroke | null = null;
  for (const stroke of strokes) {
    if (stroke.kind === 'A' && before?.kind === 'A' && stroke.at - before.at < 2.6) {
      stroke.kind = 'M';
      stroke.v *= 0.94;
    }
    if (!isTip(stroke)) before = stroke;
  }
  return strokes;
}

/** Los que sobran de un repique de más de tres golpes seguidos: quedan los de la corchea y los tres del final. */
function crowded(strokes: Stroke[]): Set<Stroke> {
  const runs: Stroke[][] = [[]];
  for (const stroke of strokes) {
    if (isTip(stroke)) {
      runs.push([]);
      continue;
    }
    const before = runs.at(-1)!.at(-1);
    if (before && Math.round(stroke.at) - Math.round(before.at) > 1) runs.push([]);
    runs.at(-1)!.push(stroke);
  }
  return new Set(runs.filter((run) => run.length > 3).flatMap((run) => run.slice(0, -3).filter(({ at }) => Math.round(at) % 2)));
}

/** `at`: en semicorcheas, con lo que se corrió el baterista. */
type Shake = { step: number; at: number; v: number };
/** Dónde agrega semicorcheas la mano que vuelve, si el baterista no las tocó. */
const BACKHAND = [[3, 7, 11, 15], [3, 11, 15], [7, 11, 15], [1, 3, 7, 11, 15], [3, 7, 13, 15]];
const even = (step: number, v: number): Shake => ({ step, at: step, v });

/** El shaker toma del platillo del baterista el lugar y la fuerza de cada golpe. `at` sale en segundos. */
function shakerIn(measure: Measure, bpm: number): (Shake & { kind: 'S' | 'Z' | 'F' })[] {
  const { kind, shaking, n } = measure;
  if (!shaking) return [];
  const shakes = shakesIn(measure);
  const gentle = kind === 'verse' || kind === 'turn' || (kind !== 'chorus' && kind !== 'last' && (shaking === 'backbeat' || shaking === 'eighths'));
  return shakes
    .sort((a, b) => a.step - b.step)
    .map(({ step, at, v }) => {
      const id = n * STEPS + step;
      const accent = step % 8 === 4 ? 1.06 : step % 8 === 0 ? 0.84 : step % 4 === 0 ? 0.88 : step % 2 === 0 ? 0.86 : 0.8;
      // Una frase de dos compases sube y baja apenas, como la respiración.
      const breath = 1 + 0.07 * Math.sin((((n % 2) * STEPS + step) / (2 * STEPS)) * 2 * Math.PI - 1.2);
      const loud = (shaking === 'one' ? 1 : v * accent * breath * (gentle ? 0.84 : 1)) + wobble(id + 0.5) * 0.05;
      const strength = Math.max(0.16, Math.min(1, loud));
      return {
        kind: strength > 0.76 ? 'F' : strength > 0.42 ? 'Z' : 'S',
        step,
        at: Math.max(-0.02, at * stepSeconds(bpm) + (step % 2 ? 0.007 : 0) + wobble(id) * 0.005),
        v: strength,
      };
    });
}

function shakesIn({ shaking, rise, fill, notes, n, pace }: Measure): Shake[] {
  const quick = pace === 'quick';
  if (shaking === 'one') return [even(0, 1)];
  if (rise) return [0, 2, 4, 6, 8, 10, 11, 12, 13, 14, 15].filter((step) => !quick || step % 2 === 0).map((step) => even(step, (step % 2 ? 0.3 : 0.42) + 0.035 * step));
  if (quick) return (shaking === 'backbeat' ? [4, 12] : [0, 2, 4, 6, 8, 10, 12, 14]).map((step) => even(step, 0.8));
  const heard = new Map<number, Shake>();
  for (const [at, piece, v] of notes) {
    const step = Math.round(at);
    if (!'HORBC'.includes(piece) || step < 0 || step >= STEPS || (heard.get(step)?.v ?? -1) >= v) continue;
    heard.set(step, { step, at: step + (at - step) * 0.75, v });
  }
  // Los pulsos 2 y 4 son del shaker aunque el baterista no los haya marcado, salvo en el remate.
  if (!fill) for (const step of [4, 12]) if (!heard.has(step)) heard.set(step, even(step, 0.8));
  const plays = (step: number) => {
    if (shaking === 'backbeat') return step % 8 === 4;
    if (shaking === 'eighths') return step % 2 === 0;
    return shaking === 'all' || step % 2 === 0 || step % 4 === 3 || wobble(n * 5.3 + step) > 0;
  };
  const shakes = [...heard.values()].filter(({ step }) => plays(step));
  if ((shaking === 'most' || shaking === 'all') && ![...heard.keys()].some((step) => step % 2)) {
    const until = fill ? Math.max(0, ...shakes.map(({ step }) => step)) : STEPS;
    const back = pick(BACKHAND, n * 2.3);
    for (const step of shaking === 'all' ? new Set([...back, 3, 11]) : back.slice(0, 3)) {
      if (step < until) shakes.push(even(step, 0.3 + wobble(n + step * 0.7) * 0.09));
    }
  }
  return shakes;
}

/** Los golpes de un compás. `bpm`: el que está sonando, a la mitad si cuenta a la mitad. */
export function hitsIn(measure: Measure, bpm: number, on: Record<Instrument, boolean>): Hit[] {
  const seconds = stepSeconds(bpm);
  const { skip, hush, strength: f } = measure;
  const shakes = on.shaker ? shakerIn(measure, bpm) : [];
  const strokes = on.cajon ? cajonIn(measure, bpm, shakes.map(({ step }) => step)) : [];
  const until = measure.last ? STEPS : skip + measure.beats * (STEPS / measureBeats(measure.pace));
  return [
    ...strokes.map(({ at, kind, v }) => ({ instrument: 'cajon' as const, kind, step: Math.max(0, Math.min(STEPS - 1, Math.round(at))), at: Math.max(-0.02, at * seconds), v })),
    ...shakes.map((shake) => ({ instrument: 'shaker' as const, ...shake })),
  ]
    .filter(({ step }) => step >= skip && step < until && !hush.some(([from, to]) => step >= from && step < to))
    .map(({ instrument, kind, step, at, v }) => ({ instrument, kind, step: step - skip, shift: at - step * seconds, v, f }));
}

// ------------------------------------------------------------
// Con qué grabación, y a qué volumen
// ------------------------------------------------------------

/** Cuánto más bajo va cada golpe del cajón, en decibeles. */
const WEIGHT: Partial<Record<HitKind, number>> = { A: -2.5, M: -4, t: -14, i: -15 };
export const hitGain = ({ kind, v, f }: Pick<Hit, 'kind' | 'v' | 'f'>) => 10 ** ((-15 * (1 - Math.min(1, v)) - 9 * (1 - f) + (WEIGHT[kind] ?? 0)) / 20);
/** Cuál de las fuerzas grabadas: más fuerte se toca, más brillante la toma. */
export const layerOf = ({ v, f }: Pick<Hit, 'v' | 'f'>, layers: number) => Math.max(0, Math.min(layers - 1, Math.floor((0.55 * Math.min(1, v) + 0.45 * f) ** 1.6 * layers)));
/** Cuánto se corre el tono de cada golpe. */
export const DETUNE: Record<HitKind, number> = { S: 0.025, Z: 0.02, F: 0.015, t: 0.015, i: 0.015, M: 0.008, A: 0.006, G: 0.004 };

/** Elige la toma de cada golpe: nunca una de las últimas que sonaron. `key`: tipo de golpe y capa. Uno por canción. */
export function createPicker() {
  const used: Record<string, number[]> = {};
  let n = 0;
  return (key: string, count: number, detune: number) => {
    const recent = (used[key] ??= []);
    const free = Array.from({ length: count }, (_, i) => i).filter((i) => !recent.includes(i));
    n++;
    const take = free[Math.min(free.length - 1, Math.floor(((wobble(n * 1.37) + 1) / 2) * free.length))];
    recent.push(take);
    if (recent.length > Math.floor(count * 0.6)) recent.shift();
    return { take, rate: 1 + wobble(n * 2.11) * detune, strength: 10 ** ((wobble(n * 3.19) * 0.7) / 20) };
  };
}
