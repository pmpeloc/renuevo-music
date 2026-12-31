import type { Hit, HitKind, Instrument, createPicker } from './percussion.ts';
import { DETUNE, hitGain, layerOf } from './percussion.ts';
import { pack } from './engine/pack.ts';
import type { Output, Remote } from './engine/remote.ts';
import type { Chain, Sample } from './engine/types.ts';
import takeData from './golpes.json' with { type: 'json' };

/** `off`: para el templo, que ya tiene la suya. */
export type Reverb = 'off' | 'soft' | 'more';

/** Un golpe grabado: dónde está adentro de `percusion.bin`, cuánto tarda en llegar a su pico, y cuánto antes de oírse hay que arrancarlo. */
type TakeFile = { de: number; a: number; ataque: number; umbral: number; ganancia: number };
const TAKES = takeData as Record<HitKind, TakeFile[][]>;
/** `id`: cuál es en `samples`. `attack`: cuánto antes hay que largarlo para que el golpe caiga en su lugar. */
type Take = { id: number; attack: number; gain: number };
/** `takes`: por golpe, sus fuerzas de suave a fuerte; y en cada una, sus tomas. `samples`: hasta que pasan al hilo de las cuentas. */
export type Kit = { takes: Record<HitKind, Take[][]>; samples: Map<number, Sample> | null };

/** Qué parte del pico cuenta como sonido: lo de antes es el silencio que agrega cada navegador al decodificar. */
const HEARD = 0.08;

function onset(buffer: AudioBuffer): number {
  const data = buffer.getChannelData(0);
  const peak = data.reduce((max, value) => Math.max(max, Math.abs(value)), 0);
  return Math.max(0, data.findIndex((value) => Math.abs(value) > peak * HEARD)) / buffer.sampleRate;
}

/** Baja los 93 golpes, que van en un solo archivo. Son 505 KB, y unos 3 MB ya decodificados. */
export async function loadKit(): Promise<Kit> {
  const response = await fetch('/piano/percusion.bin');
  if (!response.ok) throw new Error('No se pudo bajar la percusión');
  const file = await response.arrayBuffer();
  const decoder = new OfflineAudioContext(1, 1, 44100);
  const samples = new Map<number, Sample>();
  const read = async ({ de, a, ataque, umbral, ganancia }: TakeFile, id: number): Promise<Take> => {
    const buffer = await decoder.decodeAudioData(file.slice(de, a));
    samples.set(id, pack(buffer, Math.max(0, onset(buffer) - umbral)));
    return { id, attack: ataque, gain: ganancia };
  };
  let ids = 0;
  const kinds = Object.entries(TAKES).map(async ([kind, layers]) => [kind, await Promise.all(layers.map((takes) => Promise.all(takes.map((take) => read(take, ids++)))))]);
  return { takes: Object.fromEntries(await Promise.all(kinds)), samples };
}

/** 4 dB más que en la maqueta, que era contra una guitarra: medido contra el piano en canciones enteras, casi no se oía. Con 6 dB ya aprieta el limitador (2026-12-26). */
const LEVEL: Record<Instrument, number> = { cajon: 0.36, shaker: 0.096 };
const CHAIN_OF: Record<HitKind, Chain> = { G: 'low', A: 'dry', M: 'open', t: 'tips', i: 'tips', S: 'shaker', Z: 'shaker', F: 'shaker' };
const SEND: Record<Instrument, number> = { cajon: 0.22, shaker: 0.3 };
const REVERB_LEVEL: Record<Reverb, number> = { off: 0, soft: 1, more: 2 };
/** Cuánto antes del compás se tapa: algún golpe se adelanta un poco. Y cuánto se deja tapado, para que no asome su eco. */
const EARLY = 0.03;
const COVERED = 2;

/** Los filtros y la sala de cada golpe están en `engine/engine.ts`. */
export function createPercussion({ push, gain, gate }: Pick<Output, 'push' | 'gain' | 'gate'>, remote: Pick<Remote, 'load'>, kit: Kit, newId: () => number) {
  if (kit.samples) remote.load('kit', kit.samples);
  kit.samples = null;
  return {
    /** Programa un golpe. Devuelve cómo sacarlo. */
    hit(hit: Hit, time: number, pick: ReturnType<typeof createPicker>): () => void {
      const layers = kit.takes[hit.kind];
      const layer = layerOf(hit, layers.length);
      const { take, rate, strength } = pick(hit.kind + layer, layers[layer].length, DETUNE[hit.kind]);
      const { id: recording, attack, gain: level } = layers[layer][take];
      const id = newId();
      push({ type: 'hit', id, take: recording, time: time - attack, rate, gain: hitGain(hit) * level * strength, chain: CHAIN_OF[hit.kind] });
      return () => push({ type: 'off', id, time: 0 });
    },
    /** Calla un instrumento desde esa hora, aunque ya esté calculado. */
    silence(instrument: Instrument, time: number) {
      gate(instrument, false, time - EARLY);
      gate(instrument, true, time + COVERED);
    },
    /** Lo vuelve a dejar oír desde esa hora. */
    wake: (instrument: Instrument, time: number) => gate(instrument, true, time - EARLY),
    /** `volume`: ya con la curva de los demás volúmenes. */
    mix(volume: number, reverb: Reverb) {
      for (const instrument of ['cajon', 'shaker'] as const) {
        gain(instrument, volume * LEVEL[instrument], 0.03);
        gain(`${instrument}Room`, volume * LEVEL[instrument] * SEND[instrument] * REVERB_LEVEL[reverb], 0.03);
      }
    },
  };
}
