import type { Hit, HitKind, Instrument, createPicker } from './percussion.ts';
import { DETUNE, hitGain, layerOf } from './percussion.ts';
import takeData from './golpes.json' with { type: 'json' };

/** `off`: para el templo, que ya tiene la suya. */
export type Reverb = 'off' | 'soft' | 'more';

/** Un golpe grabado: dónde está adentro de `percusion.bin`, cuánto tarda en llegar a su pico, y cuánto antes de oírse hay que arrancarlo. */
type TakeFile = { de: number; a: number; ataque: number; umbral: number; ganancia: number };
const TAKES = takeData as Record<HitKind, TakeFile[][]>;
/** `offset`: desde dónde se lo toca. `attack`: cuánto antes hay que largarlo para que el golpe caiga en su lugar. */
type Take = { buffer: AudioBuffer; offset: number; attack: number; gain: number };
/** Por golpe, sus fuerzas de suave a fuerte; y en cada una, sus tomas. */
export type Kit = Record<HitKind, Take[][]>;

/** Qué parte del pico cuenta como sonido: lo de antes es el silencio que agrega cada navegador al decodificar. */
const HEARD = 0.08;

function onset(buffer: AudioBuffer): number {
  const data = buffer.getChannelData(0);
  const peak = data.reduce((max, value) => Math.max(max, Math.abs(value)), 0);
  return Math.max(0, data.findIndex((value) => Math.abs(value) > peak * HEARD)) / buffer.sampleRate;
}

/** Baja los 93 golpes, que van en un solo archivo. Son 505 KB, y unos 6 MB ya decodificados. */
export async function loadKit(): Promise<Kit> {
  const response = await fetch('/piano/percusion.bin');
  if (!response.ok) throw new Error('No se pudo bajar la percusión');
  const file = await response.arrayBuffer();
  const decoder = new OfflineAudioContext(1, 1, 44100);
  const read = async ({ de, a, ataque, umbral, ganancia }: TakeFile): Promise<Take> => {
    const buffer = await decoder.decodeAudioData(file.slice(de, a));
    return { buffer, offset: Math.max(0, onset(buffer) - umbral), attack: ataque, gain: ganancia };
  };
  const kinds = Object.entries(TAKES).map(async ([kind, layers]) => [kind, await Promise.all(layers.map((takes) => Promise.all(takes.map(read))))]);
  return Object.fromEntries(await Promise.all(kinds)) as Kit;
}

// ------------------------------------------------------------
// La mesa. Los números son los del sonido pulido que aprobó Misael
// (`docs/duet/maquetas/percusion/sonido.mjs`): cambiarlos cambia cómo suena.
// ------------------------------------------------------------

type Eq = [type: BiquadFilterType, frequency: number, q: number, boost: number];

/** 4 dB más que en la maqueta, que era contra una guitarra: medido contra el piano en canciones enteras, casi no se oía. Con 6 dB ya aprieta el limitador (2026-12-26). */
const LEVEL: Record<Instrument, number> = { cajon: 0.36, shaker: 0.096 };
/** El shaker va apenas a un costado, como si lo tocara otra persona al lado. */
const SHAKER_SIDE = 0.22;
type Chain = 'low' | 'dry' | 'open' | 'tips' | 'shaker';
const CHAINS: Record<Chain, { boost: number; eq: Eq[] }> = {
  low: { boost: 1.3, eq: [['highpass', 42, -3, 0], ['peaking', 141, 3, -3], ['peaking', 3000, 0.7, 6]] },
  dry: { boost: 3.1, eq: [['highpass', 45, -3, 0], ['peaking', 420, 0.8, -5.5], ['highshelf', 5000, 0, -7]] },
  open: { boost: 3, eq: [['highpass', 60, -3, 0], ['peaking', 141, 3, -3], ['peaking', 380, 0.9, -5], ['peaking', 2500, 0.8, 3], ['highshelf', 6000, 0, -6]] },
  tips: { boost: 3.5, eq: [['highpass', 90, -3, 0], ['peaking', 400, 0.9, -5], ['highshelf', 6000, 0, -5]] },
  shaker: { boost: 0.2, eq: [['highpass', 900, -3, 0], ['peaking', 4600, 0.7, 10], ['highshelf', 9000, 0, -6]] },
};
const CHAIN_OF: Record<HitKind, Chain> = { G: 'low', A: 'dry', M: 'open', t: 'tips', i: 'tips', S: 'shaker', Z: 'shaker', F: 'shaker' };

const SEND: Record<Instrument, number> = { cajon: 0.22, shaker: 0.3 };
const REVERB_LEVEL: Record<Reverb, number> = { off: 0, soft: 1, more: 2 };
/** Sin graves, para que no embarre. */
const REVERB_EQ: Eq[] = [['highpass', 250, -3, 0], ['lowpass', 6500, -3, 0]];
/** En segundos. `early`: cuánto de la sala son los primeros rebotes, y cuándo llega cada uno, por canal. */
const ROOM = {
  length: 1.3,
  wait: 0.016,
  rise: 0.02,
  tail: 1,
  bright: 0.5,
  dark: 0.12,
  early: 0.35,
  echoes: [[0.011, 0.019, 0.027, 0.041], [0.013, 0.022, 0.031, 0.047]],
};

/** Números al azar con semilla: la sala suena igual en todos los celulares. */
function seeded(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Una sala chica: unos rebotes al principio y una cola que se apaga y se oscurece. Un canal por vez. */
export function smallRoom(channel: 0 | 1, sampleRate: number): Float32Array<ArrayBuffer> {
  const { length, wait, rise, tail, bright, dark, early, echoes } = ROOM;
  const data = new Float32Array(Math.floor(sampleRate * length));
  const random = seeded(7 + channel);
  const first = Math.floor(sampleRate * wait);
  const fall = (time: number) => 10 ** ((-3 * time) / tail);
  // El mismo brillo a 44,1 o 48 kHz.
  const smooth = (amount: number) => 1 - (1 - amount) ** (44100 / sampleRate);
  let last = 0;
  let sum = 0;
  for (let i = first; i < data.length; i++) {
    const time = (i - first) / sampleRate;
    last += (random() * 2 - 1 - last) * smooth(bright + (dark - bright) * Math.min(1, time / tail));
    data[i] = last * fall(time) * Math.min(1, time / rise);
    sum += data[i] ** 2;
  }
  const level = Math.sqrt((1 - early) / sum);
  for (let i = 0; i < data.length; i++) data[i] *= level;
  const strengths = echoes[channel].map(fall);
  const echo = Math.sqrt(early / strengths.reduce((all, value) => all + value * value, 0));
  echoes[channel].forEach((time, i) => (data[Math.floor(sampleRate * time)] += strengths[i] * echo * (i % 2 ? -1 : 1)));
  return data;
}

/** Lo que le presta la mesa del piano. */
export type Desk = {
  context: AudioContext;
  /** El volumen general: de ahí sigue por el limitador de siempre. */
  master: AudioNode;
  gain(value: number, to?: AudioNode): GainNode;
  filter(type: BiquadFilterType, frequency: number, boost: number, to: AudioNode, q?: number): BiquadFilterNode;
  pan(value: number, to: AudioNode): StereoPannerNode;
  /** Lo que está sonando, para cortarlo todo junto. */
  sounding: Set<AudioScheduledSourceNode>;
};

/** Las cadenas de filtros son cinco para toda la canción, no una por golpe. */
export function createPercussion({ context, master, gain, filter, pan, sounding }: Desk, kit: Kit) {
  const row = (eq: Eq[], to: AudioNode) => eq.reduceRight<AudioNode>((next, [type, frequency, q, boost]) => filter(type, frequency, boost, next, q), to);
  const levels: Record<Instrument, GainNode> = { cajon: gain(0, master), shaker: gain(0, master) };
  const shakerSide = pan(SHAKER_SIDE, levels.shaker);
  const chains = Object.fromEntries(
    Object.entries(CHAINS).map(([name, { boost, eq }]) => [name, row(eq, gain(10 ** (boost / 20), name === 'shaker' ? shakerSide : levels.cajon))]),
  ) as Record<Chain, AudioNode>;
  let sends: Record<Instrument, GainNode> | null = null;

  /** Se arma recién cuando alguien la usa: es lo que más procesador gasta. */
  function openRoom() {
    const node = context.createConvolver();
    const buffer = context.createBuffer(2, Math.floor(context.sampleRate * ROOM.length), context.sampleRate);
    for (const channel of [0, 1] as const) buffer.getChannelData(channel).set(smallRoom(channel, context.sampleRate));
    node.normalize = false; // va antes que la sala: si no, el navegador le cambia el volumen
    node.buffer = buffer;
    node.connect(master);
    const input = row(REVERB_EQ, node);
    sends = { cajon: gain(0, input), shaker: gain(0, input) };
    levels.cajon.connect(sends.cajon);
    levels.shaker.connect(sends.shaker);
  }

  return {
    /** Programa un golpe. Devuelve cómo sacarlo antes de que suene. */
    hit(hit: Hit, time: number, pick: ReturnType<typeof createPicker>): () => void {
      const layers = kit[hit.kind];
      const layer = layerOf(hit, layers.length);
      const { take, rate, strength } = pick(hit.kind + layer, layers[layer].length, DETUNE[hit.kind]);
      const { buffer, offset, attack, gain: level } = layers[layer][take];
      const source = context.createBufferSource();
      source.buffer = buffer;
      source.playbackRate.value = rate;
      source.connect(gain(hitGain(hit) * level * strength, chains[CHAIN_OF[hit.kind]]));
      sounding.add(source);
      source.onended = () => sounding.delete(source);
      source.start(Math.max(context.currentTime, time - attack), offset);
      return () => source.stop();
    },
    /** `volume`: ya con la curva de los demás volúmenes. */
    mix(volume: number, reverb: Reverb) {
      const now = context.currentTime;
      if (reverb !== 'off' && !sends) openRoom();
      for (const instrument of ['cajon', 'shaker'] as const) {
        levels[instrument].gain.setTargetAtTime(volume * LEVEL[instrument], now, 0.03);
        sends?.[instrument].gain.setTargetAtTime(SEND[instrument] * REVERB_LEVEL[reverb], now, 0.03);
      }
    },
  };
}
