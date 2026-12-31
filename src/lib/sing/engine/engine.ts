import { createCompressor, createFilter, createRoom, Filter, type FilterType } from './dsp.ts';
import { STEMS, type Bank, type Chain, type EngineEvent, type Sample, type Stems } from './types.ts';

/** Todo se calcula de a esta cantidad de cuadros, alineada al reloj: así da igual de a cuántos lo pidan. */
export const QUANTUM = 64;
/** Cuántos suenan a la vez, y cuántos pueden estar esperando: un acorde larguísimo se pide entero de una vez. */
const MOST = 64;
const PLACES = 320;
/** Lo que tarda en irse un sonido que hay que sacar, en segundos. */
const CUT = 0.005;

// Los números del piano, el pad y el metrónomo salen de la maqueta que aprobó Misael: cambiarlos cambia cómo suena.

/** Las muestras del pad están grabadas casi al doble de lo que tienen que sonar. */
const PAD_FILE = 0.57;
/** Para que el órgano suene tan fuerte como el piano. */
const ORGAN_LEVEL = 0.36;
/** Lo que tardan en entrar y en irse los acordes del pad y su fondo, en segundos. */
const PAD_IN = 1;
const PAD_OUT = 1;
const DRONE_IN = 1;
const DRONE_OUT = 0.8;
/** El tono y la fuerza de cada golpe del metrónomo. `half`: el cuarto pulso de un 6/8. */
const CLICKS = { strong: [1760, 1], half: [1480, 0.85], weak: [1175, 0.72] } as const;
/** Medida contra la convolución que había antes: por banda y por tiempo, la misma energía con medio decibel de diferencia. */
const PIANO_ROOM = { seconds: 5.6, energy: 0.16, bright: 0.75, damping: 0.08, size: 1, echoes: [[], []] };

type Eq = [type: FilterType, frequency: number, q: number, boost: number];
/** Los del sonido pulido del cajón y el shaker (`docs/duet/maquetas/percusion/sonido.mjs`). */
export const CHAINS: Record<Chain, { boost: number; eq: Eq[] }> = {
  low: { boost: 1.3, eq: [['highpass', 42, -3, 0], ['peaking', 141, 3, -3], ['peaking', 3000, 0.7, 6]] },
  dry: { boost: 3.1, eq: [['highpass', 45, -3, 0], ['peaking', 420, 0.8, -5.5], ['highshelf', 5000, 0, -7]] },
  open: { boost: 3, eq: [['highpass', 60, -3, 0], ['peaking', 141, 3, -3], ['peaking', 380, 0.9, -5], ['peaking', 2500, 0.8, 3], ['highshelf', 6000, 0, -6]] },
  tips: { boost: 3.5, eq: [['highpass', 90, -3, 0], ['peaking', 400, 0.9, -5], ['highshelf', 6000, 0, -5]] },
  shaker: { boost: 0.2, eq: [['highpass', 900, -3, 0], ['peaking', 4600, 0.7, 10], ['highshelf', 9000, 0, -6]] },
};
/** El shaker va apenas a un costado, como si lo tocara otra persona al lado. */
export const SHAKER_SIDE = 0.22;
/** Sin graves, para que no embarre. */
export const ROOM_EQ: Eq[] = [['highpass', 250, -3, 0], ['lowpass', 6500, -3, 0]];
/** La sala de la percusión: cae 60 dB en un segundo, y un tercio son los primeros rebotes. */
const EARLY = 0.35;
const ECHOES = [[0.011, 0.019, 0.027, 0.041], [0.013, 0.022, 0.031, 0.047]].map((side) => {
  const strengths = side.map((at) => 10 ** (-3 * at));
  const level = Math.sqrt(EARLY / strengths.reduce((sum, value) => sum + value * value, 0));
  return side.map((at, i): [number, number] => [at, strengths[i] * level * (i % 2 ? -1 : 1)]);
});
export const HIT_ROOM = { seconds: 1, energy: 1 - EARLY, bright: 0.5, damping: 0.27, size: 0.6, echoes: ECHOES };

type Kind = 'note' | 'organ' | 'pad' | 'drone' | 'click' | 'hit';

/** Un lugar para un sonido. Se reutilizan: mientras suena no se crea nada. */
class Voice {
  on = false;
  kind: Kind = 'note';
  id = 0;
  /** En cuadros desde el comienzo del reloj. */
  start = 0;
  end = 0;
  /** Desde dónde entra, si se lo pidió tarde. */
  late = -Infinity;
  /** Desde dónde se apaga en CUT. */
  cut = Infinity;
  length = 0;
  strength = 0;
  off = Infinity;
  fall = 1;
  bus = 0;
  /** Cuánto de cada lado va a cada lado. */
  ll = 1;
  rl = 0;
  lr = 0;
  rr = 1;
  parts = 0;
  readonly samples: (Sample | null)[] = [null, null, null, null, null];
  readonly rates = new Float64Array(5);
  readonly gains = new Float64Array(5);
  readonly filter: Filter;
  constructor(rate: number) {
    this.filter = new Filter(rate);
  }
}

const nearest = (samples: Map<number, Sample>, midi: number) => {
  let best = -Infinity;
  for (const key of samples.keys()) if (Math.abs(key - midi) < Math.abs(best - midi)) best = key;
  return best;
};
const triangle = (phase: number) => {
  const at = phase - Math.floor(phase);
  return at < 0.25 ? 4 * at : at < 0.75 ? 2 - 4 * at : 4 * at - 4;
};

const BUSES = ['piano', 'organ', 'pad', 'low', 'dry', 'open', 'tips', 'shaker'] as const;
const BUS = Object.fromEntries(BUSES.map((name, i) => [name, i])) as Record<(typeof BUSES)[number], number>;

/** El piano, el órgano, el pad, el metrónomo, el cajón y el shaker. No sabe de navegadores: se le dan eventos y se le piden cuadros. */
export function createEngine(rate: number) {
  const banks: Record<Bank, Map<number, Sample>> = { piano: new Map(), pad: new Map(), drone: new Map(), organ: new Map(), kit: new Map() };
  const voices = Array.from({ length: PLACES }, () => new Voice(rate));
  const pair = (): [Float32Array, Float32Array] => [new Float32Array(QUANTUM), new Float32Array(QUANTUM)];
  const buses = BUSES.map(() => ({ sides: pair(), until: -1, used: false, clean: true }));
  const [left, right] = pair();
  const [sendLeft, sendRight] = pair();
  const row = (eq: Eq[]) => eq.map(([type, frequency, q, boost]) => createFilter(rate, type, frequency, boost, q));

  const eqs: Filter[][] = [
    row([['lowshelf', 180, 0, 2.5], ['peaking', 420, 0.9, -2], ['highshelf', 5200, 0, -2.5]]),
    row([['lowshelf', 160, 0, -3]]),
    [],
    ...(['low', 'dry', 'open', 'tips', 'shaker'] as const).map((name) => row(CHAINS[name].eq)),
  ];
  const boosts = [1, 1, 1, ...(['low', 'dry', 'open', 'tips', 'shaker'] as const).map((name) => 10 ** (CHAINS[name].boost / 20))];
  const compressor = createCompressor(rate, { threshold: -24, knee: 30, ratio: 2.5, attack: 0.015, release: 0.25 });
  const pianoRoom = createRoom(rate, PIANO_ROOM);
  const rooms = [createRoom(rate, HIT_ROOM), createRoom(rate, HIT_ROOM)];
  const roomEqs = [row(ROOM_EQ), row(ROOM_EQ)];

  let drone: Voice | null = null;
  let tonic = -1;
  let swells: { time: number; length: number; from: number; to: number }[] = [];

  /** Un lugar libre. Si no queda ninguno, el del más débil. */
  function free(): Voice {
    let weakest = voices[0];
    for (const voice of voices) {
      if (!voice.on) return voice;
      if (voice !== drone && (weakest === drone || voice.strength < weakest.strength)) weakest = voice;
    }
    return weakest;
  }
  let clock = 0;

  function begin(kind: Kind, bus: number, id: number, time: number, seconds: number, strength: number): Voice {
    const voice = free();
    voice.on = true;
    voice.kind = kind;
    voice.bus = bus;
    voice.id = id;
    voice.start = Math.round(time * rate);
    voice.end = voice.start + Math.round(seconds * rate);
    voice.late = voice.start < clock ? clock : -Infinity;
    voice.cut = voice.off = Infinity;
    voice.strength = strength;
    voice.parts = 0;
    voice.ll = voice.rr = 1;
    voice.rl = voice.lr = 0;
    voice.filter.reset();
    return voice;
  }
  function part(voice: Voice, bank: Bank, midi: number, gain: number) {
    const key = nearest(banks[bank], midi);
    const sample = banks[bank].get(key);
    if (!sample) return;
    add(voice, sample, 2 ** ((midi - key) / 12), gain);
  }
  function add(voice: Voice, sample: Sample, speed: number, gain: number) {
    voice.samples[voice.parts] = sample;
    voice.rates[voice.parts] = (speed * sample.rate) / rate;
    voice.gains[voice.parts++] = (gain * sample.scale) / 32768;
  }
  /** Como `StereoPannerNode`. */
  function place(voice: Voice, side: number, mono: boolean) {
    if (mono) {
      const angle = ((side + 1) * Math.PI) / 4;
      voice.ll = Math.cos(angle);
      voice.lr = Math.sin(angle);
      voice.rr = voice.rl = 0;
      return;
    }
    const angle = ((side <= 0 ? side + 1 : side) * Math.PI) / 2;
    if (side <= 0) {
      voice.rl = Math.cos(angle);
      voice.rr = Math.sin(angle);
    } else {
      voice.ll = Math.cos(angle);
      voice.lr = Math.sin(angle);
    }
  }
  function endDrone(time: number, fall: number, seconds: number) {
    if (!drone) return;
    drone.off = time * rate;
    drone.fall = fall;
    drone.end = Math.round((time + seconds) * rate);
    drone = null;
    tonic = -1;
  }

  function push(event: EngineEvent) {
    if ('strength' in event && !(event.strength > 0)) return;
    switch (event.type) {
      case 'note': {
        const { midi, time, length, strength } = event;
        const voice = begin('note', BUS.piano, event.id, time, length + 0.75, strength);
        voice.length = length;
        part(voice, 'piano', midi, 1);
        place(voice, Math.max(-0.3, Math.min(0.3, (midi - 58) / 60)), false);
        voice.filter.set('lowpass', 1100 + strength * 9500, 0, 1);
        break;
      }
      case 'organ': {
        const length = Math.max(0.06, event.length);
        const voice = begin('organ', BUS.organ, event.id, event.time, length + 0.12, 0.45 + event.strength * 0.55);
        voice.off = (event.time + length) * rate;
        part(voice, 'organ', event.midi, 1);
        break;
      }
      case 'pad': {
        const voice = begin('pad', BUS.pad, -1, event.time, event.length + PAD_OUT * 5, 1);
        voice.length = event.length;
        for (const [midi, strength] of event.notes) if (voice.parts < 5) part(voice, 'pad', midi, strength * PAD_FILE);
        break;
      }
      case 'hold': {
        if (tonic === event.tonic) return;
        endDrone(event.time, DRONE_OUT, DRONE_OUT * 5);
        const voice = begin('drone', BUS.pad, -1, event.time, 1e7, 1);
        part(voice, 'drone', 45 + ((event.tonic + 3) % 12), PAD_FILE);
        drone = voice;
        tonic = event.tonic;
        break;
      }
      case 'release':
        endDrone(event.time, DRONE_OUT / 2, DRONE_OUT * 4);
        break;
      case 'click': {
        const [pitch, force] = CLICKS[event.accent];
        const voice = begin('click', event.counting ? 0 : 1, -1, event.time, 0.08, force);
        voice.length = pitch;
        break;
      }
      case 'hit': {
        const sample = banks.kit.get(event.take);
        if (!sample) return;
        const seconds = sample.left.length / sample.rate / event.rate;
        const voice = begin('hit', BUS[event.chain], event.id, event.time, seconds, event.gain);
        add(voice, sample, event.rate, event.gain);
        if (event.chain === 'shaker') place(voice, SHAKER_SIDE, !sample.right);
        break;
      }
      case 'swell':
        swells = swells.filter(({ time }) => time < event.time);
        swells.push(event);
        break;
      case 'off':
        for (const voice of voices) {
          if (!voice.on || voice.id !== event.id) continue;
          const at = Math.round(event.time * rate);
          if (voice.kind === 'organ') {
            if (at >= voice.off) continue;
            voice.off = Math.max(at, voice.start);
            voice.end = voice.off + Math.round(0.12 * rate);
          } else if (at <= voice.start) voice.on = false;
          else voice.cut = at;
        }
    }
  }

  /** El volumen de un sonido en un cuadro. */
  function envelope(voice: Voice, frame: number): number {
    const t = Math.max(0, frame - voice.start) / rate;
    let value = 1;
    switch (voice.kind) {
      case 'note': {
        const over = t - voice.length;
        value = over <= 0 ? voice.strength : voice.strength * (0.001 / voice.strength) ** Math.min(1, over / 0.7);
        break;
      }
      case 'organ':
        value = voice.strength;
        if (frame > voice.off) value *= Math.exp((voice.off - frame) / rate / 0.018);
        break;
      case 'pad': {
        // Un acorde muy corto no llega a abrirse del todo: si no, varios seguidos se amontonan.
        const full = Math.min(1, voice.length / PAD_IN);
        value = t < full * PAD_IN ? t / PAD_IN : full;
        if (t > voice.length) value = full * Math.exp((voice.length - t) / PAD_OUT);
        break;
      }
      case 'drone': {
        const open = Math.max(0, Math.min(frame, voice.off) - voice.start) / rate;
        value = 1 - Math.exp(-open / DRONE_IN);
        if (frame > voice.off) value *= Math.exp((voice.off - frame) / rate / voice.fall);
      }
    }
    if (frame - voice.late < CUT * rate) value *= (frame - voice.late) / (CUT * rate);
    return frame > voice.cut ? value * Math.max(0, 1 - (frame - voice.cut) / (CUT * rate)) : value;
  }

  function pedal(frame: number): number {
    const t = frame / rate;
    while (swells.length > 1 && swells[1].time <= t) swells.shift();
    const now = swells[0];
    if (!now || t < now.time) return 1;
    const level = (at: number) => 0.12 + 0.88 * at ** 1.5;
    const part = now.length > 0 ? Math.min(1, (t - now.time) / now.length) : 1;
    return level(now.from) + (level(now.to) - level(now.from)) * part;
  }

  function click(voice: Voice, frame: number, from: number, to: number, out: Float32Array[], at: number) {
    for (let i = from; i < to; i++) {
      const t = (frame + i - voice.start) / rate;
      const shape = (strength: number) => (t < 0.001 ? (strength * t) / 0.001 : strength * (0.0005 / strength) ** Math.min(1, (t - 0.001) / 0.069));
      const value = triangle(voice.length * t) * shape(voice.strength) + triangle(2 * voice.length * t) * shape(voice.strength * 0.35);
      out[0][at + i] += value;
      out[1][at + i] += value;
    }
  }

  /** Lee las grabaciones de un sonido en `left` y `right`. Dice si le quedaba algo. */
  function read(voice: Voice, frame: number, from: number, to: number): boolean {
    left.fill(0);
    right.fill(0);
    let more = false;
    for (let n = 0; n < voice.parts; n++) {
      const { left: a, right: b, loop } = voice.samples[n]!;
      const speed = voice.rates[n];
      const gain = voice.gains[n];
      let place = (frame + from - voice.start) * speed;
      if (loop && place >= loop[1]) place = loop[0] + ((place - loop[0]) % (loop[1] - loop[0]));
      const last = a.length - 1;
      for (let i = from; i < to; i++, place += speed) {
        if (loop && place >= loop[1]) place -= loop[1] - loop[0];
        const k = Math.floor(place);
        if (k >= last) break;
        more = true;
        const part = place - k;
        left[i] += (a[k] + (a[k + 1] - a[k]) * part) * gain;
        if (b) right[i] += (b[k] + (b[k + 1] - b[k]) * part) * gain;
      }
      if (!b) right.set(left);
    }
    return more;
  }

  function quantum(frame: number, out: Stems, at: number) {
    clock = frame + QUANTUM;
    let live = 0;
    let weakest: Voice | null = null;
    for (const bus of buses) if (bus.used) {
      bus.sides[0].fill(0);
      bus.sides[1].fill(0);
      bus.used = false;
    }
    for (const voice of voices) {
      if (!voice.on || voice.start >= frame + QUANTUM) continue;
      const end = Math.min(voice.end, voice.cut + CUT * rate);
      if (end <= frame) {
        voice.on = false;
        continue;
      }
      if (voice.cut === Infinity) {
        live++;
        if (voice !== drone && (!weakest || voice.strength < weakest.strength)) weakest = voice;
      }
      const from = Math.max(0, voice.start - frame);
      const to = Math.min(QUANTUM, Math.ceil(end - frame));
      if (voice.kind === 'click') {
        click(voice, frame, from, to, out[voice.bus ? 'clickAlways' : 'clickStart'], at);
        continue;
      }
      if (!read(voice, frame, from, to)) {
        voice.on = false;
        continue;
      }
      const t = (frame - voice.start) / rate;
      if (voice.kind === 'pad') {
        const { length } = voice;
        const open = length * 0.6;
        const frequency = t < open ? 700 + 1000 * Math.max(0, t / open) : 1700 - 900 * Math.min(1, (t - open) / (length + 1.4 - open));
        voice.filter.set('lowpass', frequency, 0, 0.4);
      } else if (voice.kind === 'drone') voice.filter.set('lowpass', 1500 + 600 * Math.sin(2 * Math.PI * 0.07 * t), 0, 1);
      if (voice.kind !== 'organ' && voice.kind !== 'hit') voice.filter.process(left, right, from, to);

      const bus = buses[voice.bus];
      bus.used = true;
      bus.until = frame + rate / 2;
      const [busLeft, busRight] = bus.sides;
      const { ll, rl, lr, rr } = voice;
      let gain = envelope(voice, frame + from);
      const step = (envelope(voice, frame + to) - gain) / (to - from);
      for (let i = from; i < to; i++, gain += step) {
        busLeft[i] += (left[i] * ll + right[i] * rl) * gain;
        busRight[i] += (left[i] * lr + right[i] * rr) * gain;
      }
    }

    // De a una por tramo: en unas milésimas ya está.
    if (live > MOST && weakest) weakest.cut = clock;

    sendLeft.fill(0);
    sendRight.fill(0);
    buses.forEach((bus, n) => {
      const [a, b] = bus.sides;
      // Sin nada sonando, el filtro se apaga solo un rato después.
      if (bus.until < frame) {
        if (!bus.clean) eqs[n].forEach((filter) => filter.reset());
        if (!bus.clean && n === BUS.piano) compressor.reset();
        bus.clean = true;
        return;
      }
      bus.clean = false;
      bus.used = true; // el filtro deja algo escrito: hay que limpiarlo
      if (n === BUS.organ) {
        const [from, to] = [pedal(frame), pedal(frame + QUANTUM)];
        for (let i = 0; i < QUANTUM; i++) {
          const level = from + ((to - from) * i) / QUANTUM;
          a[i] *= level;
          b[i] *= level;
        }
      }
      for (const filter of eqs[n]) filter.process(a, b, 0, QUANTUM);
      if (n === BUS.piano) compressor.process(a, b, 0, QUANTUM);
      const stem = out[n <= BUS.organ ? 'music' : n === BUS.pad ? 'pad' : n === BUS.shaker ? 'shaker' : 'cajon'];
      const dry = n === BUS.piano ? 2.1 : n === BUS.organ ? ORGAN_LEVEL : boosts[n];
      const wet = n === BUS.piano ? 0.55 : n === BUS.organ ? 0.12 : 0;
      for (let i = 0; i < QUANTUM; i++) {
        stem[0][at + i] += a[i] * dry;
        stem[1][at + i] += b[i] * dry;
        sendLeft[i] += a[i] * wet;
        sendRight[i] += b[i] * wet;
      }
    });
    left.fill(0);
    right.fill(0);
    pianoRoom.process(sendLeft, sendRight, left, right, QUANTUM);
    for (let i = 0; i < QUANTUM; i++) {
      out.music[0][at + i] += left[i] * 0.5;
      out.music[1][at + i] += right[i] * 0.5;
    }
    for (let n = 0; n < 2; n++) {
      // Nada nuevo ni eco sonando: no hay nada que hacer.
      const playing = n ? !buses[BUS.shaker].clean : !(buses[BUS.low].clean && buses[BUS.dry].clean && buses[BUS.open].clean && buses[BUS.tips].clean);
      if (!playing && !rooms[n].awake) continue;
      const dry = n ? out.shaker : out.cajon;
      const wet = n ? out.shakerRoom : out.cajonRoom;
      sendLeft.set(dry[0].subarray(at, at + QUANTUM));
      sendRight.set(dry[1].subarray(at, at + QUANTUM));
      for (const filter of roomEqs[n]) filter.process(sendLeft, sendRight, 0, QUANTUM);
      left.fill(0);
      right.fill(0);
      rooms[n].process(sendLeft, sendRight, left, right, QUANTUM);
      for (let i = 0; i < QUANTUM; i++) {
        wet[0][at + i] += left[i];
        wet[1][at + i] += right[i];
      }
    }
  }

  return {
    load(bank: Bank, samples: Map<number, Sample>) {
      banks[bank] = samples;
    },
    push,
    /** Escribe en `out`, por grupo, los cuadros desde `frame`. `frame` y `frames` son múltiplos de QUANTUM. */
    render(frame: number, out: Stems, frames: number) {
      for (const stem of STEMS) for (const side of out[stem]) side.fill(0, 0, frames);
      for (let at = 0; at < frames; at += QUANTUM) quantum(frame + at, out, at);
    },
    /** Olvida todo lo que suena, y lo que quedaba en las salas. */
    reset() {
      for (const voice of voices) voice.on = false;
      for (const bus of buses) {
        bus.sides.forEach((side) => side.fill(0));
        bus.until = -1;
        bus.clean = true;
      }
      for (const filter of [...eqs.flat(), ...roomEqs.flat()]) filter.reset();
      compressor.reset();
      for (const room of [pianoRoom, ...rooms]) room.reset();
      drone = null;
      tonic = -1;
      swells = [];
      clock = 0;
    },
    /** Cuántos suenan o están por sonar. */
    get voices() {
      return voices.filter((voice) => voice.on && voice.cut === Infinity).length;
    },
  };
}
export type Engine = ReturnType<typeof createEngine>;
