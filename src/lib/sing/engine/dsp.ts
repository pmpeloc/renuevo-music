/** Las piezas con las que se arma el sonido. Trabajan sobre los mismos arreglos que reciben y no reservan memoria al sonar. */

const TINY = 1e-15;
const toGain = (db: number) => 10 ** (db / 20);
const toDb = (gain: number) => 20 * Math.log10(gain);

export type FilterType = 'lowpass' | 'highpass' | 'peaking' | 'lowshelf' | 'highshelf';

/** Un filtro de dos canales con las fórmulas de `BiquadFilterNode`: en `lowpass` y `highpass`, `q` va en dB. */
export class Filter {
  private b0 = 1;
  private b1 = 0;
  private b2 = 0;
  private a1 = 0;
  private a2 = 0;
  private readonly state = new Float64Array(4);
  private readonly rate: number;

  constructor(rate: number) {
    this.rate = rate;
  }

  set(type: FilterType, frequency: number, gain: number, q: number) {
    const w = (2 * Math.PI * Math.min(frequency, this.rate * 0.49)) / this.rate;
    const cos = Math.cos(w);
    const sin = Math.sin(w);
    let b0: number, b1: number, b2: number, a0: number, a1: number, a2: number;
    if (type === 'lowpass' || type === 'highpass') {
      const alpha = sin / (2 * toGain(q));
      const side = type === 'lowpass' ? 1 - cos : 1 + cos;
      b0 = b2 = side / 2;
      b1 = type === 'lowpass' ? side : -side;
      a0 = 1 + alpha;
      a1 = -2 * cos;
      a2 = 1 - alpha;
    } else if (type === 'peaking') {
      const boost = 10 ** (gain / 40);
      const alpha = sin / (2 * q);
      b0 = 1 + alpha * boost;
      b1 = a1 = -2 * cos;
      b2 = 1 - alpha * boost;
      a0 = 1 + alpha / boost;
      a2 = 1 - alpha / boost;
    } else {
      const boost = 10 ** (gain / 40);
      const slope = Math.SQRT2 * sin * Math.sqrt(boost);
      const sign = type === 'lowshelf' ? 1 : -1;
      b0 = boost * (boost + 1 - sign * (boost - 1) * cos + slope);
      b1 = sign * 2 * boost * (boost - 1 - sign * (boost + 1) * cos);
      b2 = boost * (boost + 1 - sign * (boost - 1) * cos - slope);
      a0 = boost + 1 + sign * (boost - 1) * cos + slope;
      a1 = -sign * 2 * (boost - 1 + sign * (boost + 1) * cos);
      a2 = boost + 1 + sign * (boost - 1) * cos - slope;
    }
    this.b0 = b0 / a0;
    this.b1 = b1 / a0;
    this.b2 = b2 / a0;
    this.a1 = a1 / a0;
    this.a2 = a2 / a0;
  }

  reset() {
    this.state.fill(0);
  }

  process(left: Float32Array, right: Float32Array, from: number, to: number) {
    this.side(left, 0, from, to);
    this.side(right, 2, from, to);
  }

  private side(data: Float32Array, at: number, from: number, to: number) {
    const { b0, b1, b2, a1, a2, state } = this;
    let s1 = state[at];
    let s2 = state[at + 1];
    for (let i = from; i < to; i++) {
      const x = data[i];
      const y = b0 * x + s1;
      s1 = b1 * x - a1 * y + s2;
      s2 = b2 * x - a2 * y;
      data[i] = y;
    }
    // Los números casi cero hacen lentísimo a un procesador.
    state[at] = Math.abs(s1) < TINY ? 0 : s1;
    state[at + 1] = Math.abs(s2) < TINY ? 0 : s2;
  }
}

export function createFilter(rate: number, type: FilterType, frequency: number, gain: number, q: number): Filter {
  const filter = new Filter(rate);
  filter.set(type, frequency, gain, q);
  return filter;
}

/** Cada cuántos cuadros mira el volumen. En el medio va en línea recta. */
const STRIDE = 4;

/** El mismo cálculo que hace Chrome en `DynamicsCompressorNode`, con su compensación de volumen y sus 6 ms de anticipo. */
export function createCompressor(rate: number, o: { threshold: number; knee: number; ratio: number; attack: number; release: number }) {
  const slope = 1 / o.ratio;
  const threshold = toGain(o.threshold);
  const kneeCurve = (x: number, k: number) => (x < threshold ? x : threshold + (1 - Math.exp(-k * (x - threshold))) / k);
  const kneeEnd = toGain(o.threshold + o.knee);
  let k = 5;
  for (let i = 0, low = 0.1, high = 10000; i < 15; i++) {
    const near = kneeEnd * 1.001;
    const steep = (toDb(kneeCurve(near, k)) - toDb(kneeCurve(kneeEnd, k))) / (toDb(near) - toDb(kneeEnd));
    if (steep < slope) high = k;
    else low = k;
    k = Math.sqrt(low * high);
  }
  const kneeEndDb = o.threshold + o.knee;
  const kneeOutDb = toDb(kneeCurve(kneeEnd, k));
  const curve = (x: number) => (x < kneeEnd ? kneeCurve(x, k) : toGain(kneeOutDb + slope * (toDb(x) - kneeEndDb)));
  const makeup = (1 / curve(1)) ** 0.6;
  const attackFrames = Math.max(0.001, o.attack) * rate;
  const settleFrames = 0.0025 * rate;
  const release = o.release * rate;
  const [y1, y2, y3, y4] = [0.09, 0.16, 0.42, 0.98].map((part) => part * release);
  const A = y1;
  const B = -1.5788320352845888 * y1 + 2.3305837032074286 * y2 - 0.9141194204840429 * y3 + 0.1623677525612032 * y4;
  const C = 0.5334142869106424 * y1 - 1.272736789213631 * y2 + 0.9258856042207512 * y3 - 0.18656310191776226 * y4;
  const D = 0.08783463138207234 * y1 - 0.1694162967925622 * y2 + 0.08588057951595272 * y3 - 0.00429891410546283 * y4;
  const E = -0.042416883008123074 * y1 + 0.1115693827987602 * y2 - 0.09764676325265872 * y3 + 0.028494263462021576 * y4;

  const early = Math.floor(0.006 * rate);
  const delay = [new Float32Array(early), new Float32Array(early)];
  let at = 0;
  let detected = 1;
  let gain = 1;
  let applied = makeup;
  let deepest = -1;

  return {
    process(left: Float32Array, right: Float32Array, from: number, to: number) {
      for (let start = from; start < to; start += 32) {
        const end = Math.min(to, start + 32);
        const wanted = Math.asin(Math.min(1, detected)) / (Math.PI / 2);
        const releasing = wanted > gain;
        const difference = toDb(gain / wanted);
        let envelope: number;
        if (releasing) {
          deepest = -1;
          const x = 0.25 * (Math.max(-12, Math.min(0, difference)) + 12);
          envelope = toGain((5 * STRIDE) / (A + x * (B + x * (C + x * (D + x * E)))));
        } else {
          deepest = Math.max(deepest, difference);
          envelope = 1 - (0.25 / Math.max(0.5, deepest)) ** (STRIDE / attackFrames);
        }
        for (let i = start; i < end; i += STRIDE) {
          const stop = Math.min(end, i + STRIDE);
          let loud = 0;
          for (let j = i; j < stop; j++) loud = Math.max(loud, Math.abs(left[j]), Math.abs(right[j]));
          const passes = loud <= threshold ? 1 : curve(loud) / loud;
          const speed = passes > detected ? Math.min(1, toGain((Math.max(2, -toDb(passes)) * STRIDE) / settleFrames) - 1) : 1;
          detected = Math.min(1, detected + (passes - detected) * speed);
          gain = Math.min(1, releasing ? gain * envelope : gain + (wanted - gain) * envelope);
          const next = makeup * Math.sin((Math.PI / 2) * gain);
          const step = (next - applied) / (stop - i);
          for (let j = i; j < stop; j++) {
            applied += step;
            const [l, r] = [delay[0][at], delay[1][at]];
            delay[0][at] = left[j];
            delay[1][at] = right[j];
            if (++at === early) at = 0;
            left[j] = l * applied;
            right[j] = r * applied;
          }
        }
      }
    },
    reset() {
      delay.forEach((side) => side.fill(0));
      detected = gain = 1;
      applied = makeup;
      deepest = -1;
    },
  };
}
export type Compressor = ReturnType<typeof createCompressor>;

export type RoomOptions = {
  /** Lo que tarda en caer 60 dB. */
  seconds: number;
  /** Cuánta energía devuelve cada lado por un golpe de 1. */
  energy: number;
  /** El brillo del comienzo, de 0 a 1, y cuánto pierde en cada vuelta. */
  bright: number;
  damping: number;
  /** Qué tan grande suena: 1 es una sala. */
  size: number;
  /** Los primeros rebotes de cada lado: cuándo y con qué fuerza. Van aparte de `energy`. */
  echoes: [at: number, strength: number][][];
};

const LINES = [0.0311, 0.0397, 0.0463, 0.0547, 0.0659, 0.0743, 0.0871, 0.0983];
const SPREAD = [[0.0047, 0.0083, 0.0127], [0.0053, 0.0077, 0.0139]];
/** Por debajo de esto ya no se oye, y la sala deja de calcularse. */
const ASLEEP = 2e-6;

/** Una sala: ocho retardos que se alimentan entre sí. Gasta una fracción de lo que gastaba la convolución. */
export function createRoom(rate: number, o: RoomOptions) {
  const lines = LINES.map((seconds) => new Float32Array(Math.round(seconds * o.size * rate) | 1));
  const spread = SPREAD.map((side) => side.map((seconds) => new Float32Array(Math.round(seconds * o.size * rate) | 1)));
  const longest = Math.max(0, ...o.echoes.flat().map(([at]) => at));
  const taps = o.echoes.map((side) => side.map(([at, strength]) => ({ back: Math.round(at * rate), strength })));
  const past = [0, 1].map(() => new Float32Array(Math.round(longest * rate) + 1));
  const places = new Int32Array(8);
  const diffused = [new Int32Array(3), new Int32Array(3)];
  const keep = Float64Array.from(lines, ({ length }) => 10 ** ((-3 * length) / (o.seconds * rate)));
  const dull = Float64Array.from(lines, ({ length }) => Math.min(0.9, (o.damping * length) / (0.065 * rate)));
  const memory = new Float64Array(8);
  const taken = new Float64Array(8);
  const color = new Float64Array(2);
  const shine = 1 - (1 - o.bright) ** (44100 / rate);
  let now = 0;
  let level = 1;
  let quiet = 0;
  let awake = false;

  function spreadOut(side: number, value: number): number {
    for (let i = 0; i < 3; i++) {
      const line = spread[side][i];
      const at = diffused[side][i];
      const old = line[at];
      const next = value + old * 0.6;
      line[at] = next;
      value = old - next * 0.6;
      diffused[side][i] = at + 1 === line.length ? 0 : at + 1;
    }
    return value;
  }

  function reset() {
    for (const line of [...lines, ...spread.flat(), ...past]) line.fill(0);
    memory.fill(0);
    color.fill(0);
    awake = false;
    quiet = 0;
  }

  const room = {
    get awake() { return awake; },
    reset,
    /** Suma en `outLeft` y `outRight`. */
    process(left: Float32Array, right: Float32Array, outLeft: Float32Array, outRight: Float32Array, frames: number) {
      let loud = 0;
      for (let i = 0; i < frames; i++) loud = Math.max(loud, Math.abs(left[i]), Math.abs(right[i]));
      if (!awake && loud === 0) return;
      awake = true;
      let most = 0;
      for (let i = 0; i < frames; i++) {
        color[0] += (left[i] - color[0]) * shine;
        color[1] += (right[i] - color[1]) * shine;
        const l = spreadOut(0, color[0]);
        const r = spreadOut(1, color[1]);
        let sum = 0;
        for (let j = 0; j < 8; j++) {
          const value = lines[j][places[j]];
          memory[j] = value + (memory[j] - value) * dull[j];
          taken[j] = memory[j] * keep[j];
          sum += taken[j];
        }
        sum *= 0.25;
        for (let j = 0; j < 8; j++) {
          lines[j][places[j]] = (j & 1 ? r : l) * (j & 2 ? -1 : 1) + taken[j] - sum;
          places[j] = places[j] + 1 === lines[j].length ? 0 : places[j] + 1;
        }
        const a = (taken[0] + taken[2] + taken[4] + taken[6]) * level;
        const b = (taken[1] + taken[3] + taken[5] + taken[7]) * level;
        most = Math.max(most, Math.abs(a), Math.abs(b));
        outLeft[i] += a;
        outRight[i] += b;
        if (longest) {
          const size = past[0].length;
          past[0][now] = left[i];
          past[1][now] = right[i];
          for (const { back, strength } of taps[0]) outLeft[i] += past[0][(now - back + size) % size] * strength;
          for (const { back, strength } of taps[1]) outRight[i] += past[1][(now - back + size) % size] * strength;
          now = now + 1 === size ? 0 : now + 1;
        }
      }
      quiet = loud < ASLEEP && most < ASLEEP ? quiet + frames : 0;
      if (quiet > rate * 0.2) reset();
    },
  };

  // Se mide una vez con un golpe, para que la energía sea la pedida a cualquier frecuencia.
  const hit = new Float32Array(64);
  const none = new Float32Array(64);
  const out = [new Float32Array(64), new Float32Array(64)];
  const savedTaps = taps.map((side) => side.splice(0));
  let sum = 0;
  hit[0] = 1;
  for (let i = 0; i < rate * o.seconds * 0.6; i += 64) {
    out[0].fill(0);
    out[1].fill(0);
    room.process(i ? none : hit, i ? none : hit, out[0], out[1], 64);
    for (let j = 0; j < 64; j++) sum += out[0][j] ** 2 + out[1][j] ** 2;
  }
  level = Math.sqrt((2 * o.energy) / sum);
  taps.forEach((side, i) => side.push(...savedTaps[i]));
  reset();
  return room;
}
export type Room = ReturnType<typeof createRoom>;
