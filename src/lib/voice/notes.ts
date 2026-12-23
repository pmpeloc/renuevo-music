import { MUSICAL_KEYS } from '../../types/index.ts';

/** `midi` va con decimales (A4 = 69) y sin corregir la afinación. Los tiempos, en segundos. */
export type SungNote = { midi: number; start: number; duration: number };

/**
 * `voiced`: segundos de voz clara. `tuning`: corrimiento general en semitonos, de -0.5 a 0.5.
 * `drift`: cuánto se corrió del principio al final, en semitonos.
 */
export type Take = { notes: SungNote[]; voiced: number; tuning: number; drift: number };

// ------------------------------------------------------------
// Nombres
// ------------------------------------------------------------

/** 45 → «A2», 63 → «Eb4». */
export function noteName(midi: number): string {
  const note = Math.round(midi);
  return MUSICAL_KEYS[((note % 12) + 12) % 12] + (Math.floor(note / 12) - 1);
}

export function parseNote(name: string): number | null {
  const parts = name.match(/^([A-G])([#b]?)(\d)$/);
  if (!parts) return null;
  const pitch = 'C D EF G A B'.indexOf(parts[1]) + (parts[2] === '#' ? 1 : parts[2] === 'b' ? -1 : 0);
  return 12 * (Number(parts[3]) + 1) + pitch;
}

// ------------------------------------------------------------
// De las muestras a la altura, cada centésima de segundo
// ------------------------------------------------------------

const LOWEST = 65;
const HIGHEST = 1100;
const HOP = 0.01;
const WINDOW = 0.04;
/** Lo que se parece a sí misma la onda, de 0 a 1, para que valga como voz. En vivo se pide más, para no prometer de más. */
const CLEAR = 0.6;
const CLEAR_LIVE = 0.8;
/** Más bajo que esto respecto de lo más fuerte (-30 dB) no es la voz de quien canta. */
const QUIET = 0.03;
const SILENCE = 1e-4;
/** Una nota más corta que esto, en cuadros, es un ataque o un deslizamiento. */
const SHORTEST = 7;

/** Alturas posibles de un cuadro, con lo que cuesta creerle a cada una. */
type Frame = { loud: number; best: number; pitches: number[]; costs: number[] };

const toMidi = (hz: number) => 69 + 12 * Math.log2(hz / 440);

/** Pasa a unas 12.000 muestras por segundo, que alcanzan para la voz, y saca lo que está por debajo de ella. */
function reducer(sampleRate: number) {
  const step = Math.max(1, Math.floor(sampleRate / 11000));
  const half = step === 1 ? 0 : step * 4;
  const taps = Float64Array.from({ length: 2 * half + 1 }, (_, i) => {
    const x = ((i - half) / step) * 0.9;
    const sinc = x === 0 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x);
    return half ? sinc * (0.5 + 0.5 * Math.cos((Math.PI * (i - half)) / (half + 1))) : 1;
  });
  const gain = taps.reduce((a, b) => a + b, 0);
  const rate = sampleRate / step;
  const keep = 1 - (2 * Math.PI * 40) / rate;
  let last = 0;
  let smooth = 0;
  return {
    rate,
    step,
    half,
    /** La muestra reducida que tiene en el centro a `samples[at]`. Hay que pedirlas en orden. */
    at(samples: Float32Array, at: number): number {
      let sum = 0;
      const first = at - half;
      const from = Math.max(0, -first);
      const to = Math.min(taps.length, samples.length - first);
      for (let k = from; k < to; k++) sum += taps[k] * samples[first + k];
      const value = sum / gain;
      smooth = value - last + keep * smooth;
      last = value;
      return smooth;
    },
  };
}

const spanOf = (rate: number) => Math.round(WINDOW * rate) + Math.ceil(rate / LOWEST) + 4;

const coarse = new Float32Array(1024);

/**
 * Compara la onda con ella misma corrida: donde más se parece, ese es el largo de un ciclo. Primero de a dos muestras,
 * para encontrar los candidatos, y después fino solo alrededor de cada uno.
 */
function readFrame(wave: Float32Array, from: number, rate: number, floor: number): Frame {
  const window = 2 * Math.round((WINDOW * rate) / 2);
  const longest = Math.ceil(rate / LOWEST) + 1;
  const shortest = Math.floor(rate / HIGHEST);
  let own = 0;
  for (let i = from; i < from + window; i++) own += wave[i] * wave[i];
  const loud = Math.sqrt(own / window);
  const frame: Frame = { loud, best: 0, pitches: [], costs: [] };
  if (loud < floor) return frame;

  const half = window / 2;
  const last = longest >> 1;
  for (let i = 0; i < half + last; i++) coarse[i] = wave[from + 2 * i] + wave[from + 2 * i + 1];
  let still = 0;
  for (let i = 0; i < half; i++) still += coarse[i] * coarse[i];
  let moved = still;
  const alike = new Float32Array(last + 1);
  for (let lag = 1; lag <= last; lag++) {
    moved += coarse[lag + half - 1] ** 2 - coarse[lag - 1] ** 2;
    if (lag >= (shortest >> 1) - 1) alike[lag] = (2 * product(coarse, 0, lag, half)) / (still + moved || 1);
  }

  const fine = (lag: number) => {
    let other = 0;
    for (let i = from + lag; i < from + lag + window; i++) other += wave[i] * wave[i];
    return (2 * product(wave, from, from + lag, window)) / (own + other || 1);
  };
  const found: { pitch: number; value: number; cost: number }[] = [];
  for (let rough = Math.max(2, shortest >> 1); rough < last; rough++) {
    if (alike[rough] < 0.35 || alike[rough] < alike[rough - 1] || alike[rough] <= alike[rough + 1]) continue;
    let lag = 2 * rough;
    let [a, b, c] = [fine(lag - 1), fine(lag), fine(lag + 1)];
    for (let tries = 0; tries < 3 && (a > b || c > b); tries++) {
      if (a > c) [lag, a, b, c] = [lag - 1, fine(lag - 2), a, b];
      else [lag, a, b, c] = [lag + 1, b, c, fine(lag + 2)];
    }
    if (b < 0.4 || lag < shortest || lag > longest - 1) continue;
    const offset = Math.max(-0.5, Math.min(0.5, (a - c) / (2 * (a - 2 * b + c)) || 0));
    const value = Math.min(1, b - ((a - c) * offset) / 4);
    // Dos ciclos se parecen tanto como uno: a igual parecido, el más corto.
    const cost = 1 - value + 0.04 * Math.log2(lag / shortest);
    found.push({ pitch: toMidi(rate / (lag + offset)), value, cost });
  }
  found.sort((x, y) => x.cost - y.cost);
  for (const { pitch, value, cost } of found.slice(0, 5)) {
    frame.best = Math.max(frame.best, value);
    frame.pitches.push(pitch);
    frame.costs.push(cost);
  }
  return frame;
}

/** La cuenta que más se repite; de a cuatro tarda la mitad. */
function product(wave: Float32Array, a: number, b: number, size: number): number {
  let sum = 0;
  let i = 0;
  for (; i + 3 < size; i += 4) {
    sum += wave[a + i] * wave[b + i] + wave[a + i + 1] * wave[b + i + 1]
      + wave[a + i + 2] * wave[b + i + 2] + wave[a + i + 3] * wave[b + i + 3];
  }
  for (; i < size; i++) sum += wave[a + i] * wave[b + i];
  return sum;
}

/** El camino más creíble por todos los cuadros: así un cuadro dudoso no salta de octava. `NaN` donde no hay voz. */
function follow(frames: Frame[]): Float32Array {
  const levels = frames.map((frame) => frame.loud).sort((a, b) => a - b);
  const floor = QUIET * (levels[Math.floor(levels.length * 0.95)] ?? 0);
  const back: Int8Array[] = [];
  const turn = 0.15; // empezar o dejar de cantar
  let before: Frame | null = null;
  let costs = [0]; // el último es «sin voz»
  for (const frame of frames) {
    const heard = frame.loud >= floor ? frame.pitches.length : 0;
    const next = new Array<number>(heard + 1);
    const from = new Int8Array(heard + 1);
    const silent = costs.length - 1;
    for (let j = 0; j <= heard; j++) {
      let best = costs[silent] + (j === heard ? 0 : turn);
      from[j] = silent;
      for (let i = 0; i < silent; i++) {
        const jump = j === heard ? turn : Math.min(0.6, 0.12 * Math.max(0, Math.abs(frame.pitches[j] - before!.pitches[i]) - 0.5));
        if (costs[i] + jump < best) {
          best = costs[i] + jump;
          from[j] = i;
        }
      }
      next[j] = best + (j === heard ? 1 - CLEAR : frame.costs[j]);
    }
    back.push(from);
    costs = next;
    before = frame;
  }
  const path = new Float32Array(frames.length).fill(NaN);
  let state = costs.indexOf(Math.min(...costs));
  for (let t = frames.length - 1; t >= 0; t--) {
    if (state < back[t].length - 1) path[t] = frames[t].pitches[state];
    state = back[t][state];
  }
  return path;
}

/** Los tramos seguidos con voz, `[desde, hasta)`. Un hueco de hasta 3 cuadros es una consonante. */
function stretches(path: Float32Array): [number, number][] {
  const found: [number, number][] = [];
  for (let i = 0; i < path.length; i++) {
    if (Number.isNaN(path[i])) continue;
    const last = found.at(-1);
    if (last && i - last[1] <= 3) last[1] = i + 1;
    else found.push([i, i + 1]);
  }
  return found.filter(([from, to]) => to - from >= SHORTEST);
}

const median = (values: number[]) => [...values].sort((a, b) => a - b)[values.length >> 1];

/**
 * Parte un tramo en notas: los escalones que mejor lo siguen, cobrando por cada uno. Ese precio es lo que separa una
 * nota nueva de una vuelta del vibrato.
 */
function split(path: Float32Array, [from, to]: [number, number]): { midi: number; from: number; to: number }[] {
  const PRICE = 2.5;
  const LONGEST = 400;
  const size = to - from;
  const pitch = new Float64Array(size);
  for (let i = 0; i < size; i++) pitch[i] = Number.isNaN(path[from + i]) ? pitch[i - 1] : path[from + i];
  const sum = new Float64Array(size + 1);
  const squares = new Float64Array(size + 1);
  for (let i = 0; i < size; i++) {
    sum[i + 1] = sum[i] + pitch[i];
    squares[i + 1] = squares[i] + pitch[i] * pitch[i];
  }
  const best = new Float64Array(size + 1).fill(Infinity);
  const cut = new Int32Array(size + 1);
  best[0] = 0;
  for (let end = SHORTEST; end <= size; end++) {
    for (let start = Math.max(0, end - LONGEST); start <= end - SHORTEST; start++) {
      const total = sum[end] - sum[start];
      const cost = best[start] + PRICE + squares[end] - squares[start] - (total * total) / (end - start);
      if (cost < best[end]) {
        best[end] = cost;
        cut[end] = start;
      }
    }
  }
  const parts: { midi: number; from: number; to: number }[] = [];
  for (let end = size; end > 0; end = cut[end]) {
    // La altura sale del medio: en las puntas la voz viene de otra nota o se va.
    const trim = Math.floor((end - cut[end]) * 0.2);
    const midi = median(Array.from(pitch.subarray(cut[end] + trim, end - trim)));
    const next = parts[0];
    // Una nota larguísima, o que se afina mientras suena, es una sola.
    if (next && Math.abs(next.midi - midi) < 0.45) {
      const [a, b] = [end - cut[end], next.to - next.from];
      next.midi = (midi * a + next.midi * b) / (a + b);
      next.from = from + cut[end];
    } else parts.unshift({ midi, from: from + cut[end], to: from + end });
  }
  return parts;
}

// ------------------------------------------------------------
// Afinación general
// ------------------------------------------------------------

/**
 * Cuánto está corrida la voz de las teclas en cada momento. Se sigue como algo que cambia despacio, así que una nota
 * desafinada no lo mueve y correrse de a poco sí.
 */
function pitchOffset(notes: SungNote[]): { tuning: number; drift: number } {
  if (!notes.length) return { tuning: 0, drift: 0 };
  const STEP = 0.05;
  const SIDE = 50; // hasta 2,5 semitonos para cada lado
  const STIFF = 20;
  const weight = notes.map((note) => Math.min(note.duration, 0.6));
  const states = 2 * SIDE + 1;
  const back: Int16Array[] = [];
  let costs = Array.from({ length: states }, (_, s) => (Math.abs(s - SIDE) * STEP <= 0.5 ? 0 : Infinity));
  notes.forEach((note, n) => {
    const from = new Int16Array(states);
    const gap = n ? Math.max(0.05, note.start - notes[n - 1].start) : 1;
    costs = costs.map((_, s) => {
      let best = Infinity;
      for (let p = Math.max(0, s - 6); p <= Math.min(states - 1, s + 6); p++) {
        const cost = costs[p] + (STIFF * ((s - p) * STEP) ** 2) / gap;
        if (cost < best) {
          best = cost;
          from[s] = p;
        }
      }
      return best + weight[n] * (1 - Math.cos(2 * Math.PI * (note.midi - (s - SIDE) * STEP)));
    });
    back.push(from);
  });
  let state = costs.indexOf(Math.min(...costs));
  const offsets = new Array<number>(notes.length);
  for (let n = notes.length - 1; n >= 0; n--) {
    offsets[n] = (state - SIDE) * STEP;
    state = back[n][state];
  }
  // La grilla da de a 0,05; el promedio de lo que le falta a cada nota lo afina.
  let east = 0;
  let north = 0;
  let middle = 0;
  const total = weight.reduce((a, b) => a + b, 0);
  notes.forEach((note, n) => {
    middle += (weight[n] * offsets[n]) / total;
    east += weight[n] * Math.cos(2 * Math.PI * (note.midi - offsets[n]));
    north += weight[n] * Math.sin(2 * Math.PI * (note.midi - offsets[n]));
  });
  const mean = middle + Math.atan2(north, east) / (2 * Math.PI);
  return { tuning: mean - Math.round(mean), drift: offsets.at(-1)! - offsets[0] };
}

// ------------------------------------------------------------
// Todo junto
// ------------------------------------------------------------

/** El análisis, con pausas: cada `yield` es un lugar donde se puede soltar la pantalla. */
function* trace(samples: Float32Array, sampleRate: number): Generator<void, { path: Float32Array; middle: number }> {
  const { rate, step, at } = reducer(sampleRate);
  const wave = new Float32Array(Math.floor(samples.length / step));
  for (let i = 0; i < wave.length; i++) {
    wave[i] = at(samples, i * step);
    if (i % 2000 === 1999) yield;
  }
  const span = spanOf(rate);
  const frames: Frame[] = [];
  for (let k = 0; Math.round(k * HOP * rate) + span <= wave.length; k++) {
    frames.push(readFrame(wave, Math.round(k * HOP * rate), rate, SILENCE));
    if (k % 10 === 9) yield;
  }
  const path = follow(frames);
  yield;
  return { path, middle: span / rate / 2 };
}

function* analyze(samples: Float32Array, sampleRate: number): Generator<void, Take> {
  const { path, middle } = yield* trace(samples, sampleRate);
  const notes: SungNote[] = [];
  let voiced = 0;
  for (const stretch of stretches(path)) {
    voiced += (stretch[1] - stretch[0]) * HOP;
    for (const part of split(path, stretch)) {
      notes.push({
        midi: part.midi,
        start: Math.max(0, part.from * HOP + middle - HOP / 2),
        duration: (part.to - part.from) * HOP,
      });
    }
    yield;
  }
  return { notes, voiced, ...pitchOffset(notes) };
}

function finish<T>(work: Generator<void, T>): T {
  for (;;) {
    const { done, value } = work.next();
    if (done) return value;
  }
}

export function listen(samples: Float32Array, sampleRate: number): Take {
  return finish(analyze(samples, sampleRate));
}

/** Lo mismo que `listen`, soltando la pantalla cada 30 milésimas. Es la que tienen que usar las pantallas. */
export async function listenInParts(samples: Float32Array, sampleRate: number): Promise<Take> {
  const work = analyze(samples, sampleRate);
  for (;;) {
    const until = performance.now() + 30;
    do {
      const { done, value } = work.next();
      if (done) return value;
    } while (performance.now() < until);
    await new Promise((resolve) => setTimeout(resolve));
  }
}

/** Mientras se canta: recibe cada pedacito nuevo y devuelve los segundos de voz clara que van. */
export function voiceMeter(sampleRate: number): (chunk: Float32Array) => number {
  const { rate, step, half, at } = reducer(sampleRate);
  const span = spanOf(rate);
  let pending = new Float32Array(half); // el silencio de antes de empezar
  let wave = new Float32Array(0);
  let frame = 0;
  let dropped = 0;
  let loudest = 0;
  let run = 0;
  let count = 0;
  return (chunk) => {
    const samples = new Float32Array(pending.length + chunk.length);
    samples.set(pending);
    samples.set(chunk, pending.length);
    const fresh: number[] = [];
    let next = half;
    for (; next + half < samples.length; next += step) fresh.push(at(samples, next));
    pending = samples.slice(next - half);

    const joined = new Float32Array(wave.length + fresh.length);
    joined.set(wave);
    joined.set(fresh, wave.length);
    for (;;) {
      const from = Math.round(frame * HOP * rate) - dropped;
      if (from + span > joined.length) {
        wave = joined.slice(from);
        dropped += from;
        return count * HOP;
      }
      const { loud, best } = readFrame(joined, from, rate, Math.max(SILENCE, QUIET * loudest));
      loudest = Math.max(loudest, loud);
      run = best >= CLEAR_LIVE ? run + 1 : 0;
      if (run === SHORTEST) count += SHORTEST;
      else if (run > SHORTEST) count++;
      frame++;
    }
  };
}

/** La nota sostenida 2 s, redondeada; `null` si no la hubo. Si hay más de una, la más pareja. */
export function heldNote(samples: Float32Array, sampleRate: number): number | null {
  const { path } = finish(trace(samples, sampleRate));
  const size = Math.round(1.85 / HOP); // los bordes de la nota no se llegan a medir
  const third = Math.floor(size / 3);
  let held: number | null = null;
  let steadiest = 0.35;
  for (let from = 0; from + size <= path.length; from += 5) {
    const pitch = Array.from(path.subarray(from, from + size));
    const sung = pitch.filter((value) => !Number.isNaN(value));
    if (sung.length < size * 0.95) continue;
    const middle = median(sung);
    const ends = [pitch.slice(0, third), pitch.slice(-third)].map((part) => median(part.filter((v) => !Number.isNaN(v))));
    const spread = sung.reduce((sum, value) => sum + Math.abs(value - middle), 0) / sung.length;
    if (Math.abs(ends[1] - ends[0]) < 0.6 && spread < steadiest) {
      steadiest = spread;
      held = Math.round(middle);
    }
  }
  return held;
}
