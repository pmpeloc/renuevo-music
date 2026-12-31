import { pack } from './engine/pack.ts';
import { openRemote, type Remote } from './engine/remote.ts';
import type { EngineEvent, Sample } from './engine/types.ts';
import { createPercussion, type Kit, type Reverb } from './percussionSound.ts';

/** Volúmenes de 0 a 10. */
/** `clickStart`: el metrónomo en la cuenta con que empieza la canción. `clickAlways`: en todo lo demás. Fuera de eso, no suena nunca. */
/** `percussion`: el volumen del cajón y del shaker, que se prenden por separado. */
export type Mix = { pad: number; click: number; clickStart: boolean; clickAlways: boolean; cajon: boolean; shaker: boolean; percussion: number; reverb: Reverb };

/** Las grabaciones ya están en el hilo que hace las cuentas. `organ`: solo si la canción lo usa. */
export type Samples = { remote: Remote; organ?: true };

const PIANO: Record<string, number> = { C2: 36, A2: 45, C3: 48, Ds3: 51, Fs3: 54, A3: 57, C4: 60, Ds4: 63, Fs4: 66, A4: 69 };
/** El pad ya viene con su ensanchado y su eco: los graba `scripts/generate-pad.mjs`. */
const PAD: Record<string, number> = { 'pad-55': 55, 'pad-61': 61, 'pad-67': 67, 'pad-73': 73, 'pad-79': 79, 'pad-85': 85 };
const DRONE: Record<string, number> = { 'fondo-47': 47, 'fondo-51': 51, 'fondo-55': 55 };
/** El órgano también está grabado, por `scripts/generate-organ.mjs`. */
const ORGAN = Object.fromEntries([36, 42, 48, 54, 60, 66, 72, 78, 84].map((midi) => [`organo-${midi}`, midi]));
/** Dónde empieza y termina la vuelta de esas muestras, en segundos. Después siguen un poco: ahí no hay corte. */
const LOOP = [0.2, 6.2];

/** Con los volúmenes de fábrica nada tapa al piano. */
const PAD_LEVEL = 0.4;
const CLICK_LEVEL = 0.42;
const USUAL = 6;

const level = (value: number) => (value / USUAL) ** 1.6;

/** Baja un grupo de notas. Se decodifican de a una: todas juntas, en un celular con poca memoria, no entran. */
async function read(names: Record<string, number>, loops: boolean): Promise<Map<number, Sample>> {
  // Para decodificar no hace falta que el sonido esté abierto, y sirve aunque lo cierren mientras tanto.
  const decoder = new OfflineAudioContext(1, 1, 44100);
  const files = await Promise.all(
    Object.entries(names).map(async ([name, midi]): Promise<[number, ArrayBuffer]> => {
      const response = await fetch(`/piano/${name}.mp3`);
      if (!response.ok) throw new Error(`No se pudo bajar la nota ${name}`);
      return [midi, await response.arrayBuffer()];
    }),
  );
  const notes = new Map<number, Sample>();
  for (const [midi, file] of files) {
    const sample = pack(await decoder.decodeAudioData(file));
    notes.set(midi, loops ? { ...sample, loop: [LOOP[0] * sample.rate, LOOP[1] * sample.rate] } : sample);
  }
  return notes;
}

export async function loadOrgan({ remote }: Samples): Promise<true> {
  remote.load('organ', await read(ORGAN, true));
  return true;
}

export async function loadSamples(remote = openRemote()): Promise<Samples> {
  try {
    await Promise.all([
      read(PIANO, false).then((notes) => remote.load('piano', notes)),
      read(PAD, true).then((notes) => remote.load('pad', notes)),
      read(DRONE, true).then((notes) => remote.load('drone', notes)),
    ]);
  } catch (error) {
    remote.close();
    throw error;
  }
  return { remote };
}

export type Sound = Awaited<ReturnType<typeof createSound>>;

/**
 * El piano, el órgano, el pad, el metrónomo y la percusión. Acá se dice qué suena y a qué hora; cómo suena está en `engine/`. Los
 * volúmenes se aplican al final, y por eso cambian al instante.
 */
export async function createSound(context: AudioContext, { remote }: Samples) {
  const output = await remote.attach(context);
  const { push } = output;
  let ids = 0;
  let mixed: Mix | null = null;
  let percussion: ReturnType<typeof createPercussion> | null = null;
  output.gain('music', 1, 0.001);

  return {
    note(midi: number, time: number, length: number, strength: number) {
      // Como una mano: nunca dos veces igual.
      const force = strength * (0.94 + Math.random() * 0.12);
      push({ type: 'note', id: ++ids, midi, time: time + Math.random() * 0.008, length, strength: force });
    },
    /** Una tecla del órgano: suena pareja mientras está apretada y corta al soltarla. Devuelve cómo soltarla antes. */
    organ(midi: number, time: number, length: number, strength: number) {
      const id = ++ids;
      push({ type: 'organ', id, midi, time, length, strength });
      return (at: number) => push({ type: 'off', id, time: at });
    },
    /** Lleva el pedal del órgano de un volumen a otro: 0, apenas se oye; 1, el de siempre. */
    swell: ([from, to]: [from: number, to: number], time: number, length: number) => push({ type: 'swell', from, to, time, length }),
    pad: (notes: [midi: number, strength: number][], time: number, length: number) => push({ type: 'pad', notes, time, length }),
    /** El fondo: tónica y quinta, siempre las mismas mientras no cambia el tono. */
    hold: (tonic: number, time: number) => push({ type: 'hold', tonic, time }),
    /** Se va el fondo. */
    release: (time: number) => push({ type: 'release', time }),
    /** `counting`: en la cuenta del comienzo de la canción. Cada uno suena solo si está elegido. */
    click: (time: number, accent: Extract<EngineEvent, { type: 'click' }>['accent'], counting: boolean) => push({ type: 'click', time, accent, counting }),
    /** El cajón y el shaker. Los golpes pasan al otro hilo la primera vez que hacen falta. */
    percussion(kit: Kit) {
      if (!percussion) {
        percussion = createPercussion(output, remote, kit, () => ++ids);
        if (mixed) percussion.mix(level(mixed.percussion), mixed.reverb);
      }
      return percussion;
    },
    mix(mix: Mix) {
      mixed = mix;
      percussion?.mix(level(mix.percussion), mix.reverb);
      output.gain('pad', level(mix.pad) * PAD_LEVEL, 0.05);
      output.gain('clickStart', mix.clickStart ? level(mix.click) * CLICK_LEVEL : 0, 0.02);
      output.gain('clickAlways', mix.clickAlways ? level(mix.click) * CLICK_LEVEL : 0, 0.02);
    },
    /** Empieza de cero a esa hora. Va antes que las notas. */
    open: output.begin,
    /** Ya están las primeras notas: empieza a calcular. */
    go: output.go,
    /** Baja el volumen general hasta el silencio en `seconds`, y deja de calcular. */
    fade: output.fade,
    health: output.health,
    close: output.close,
  };
}
