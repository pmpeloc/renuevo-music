import { createPercussion, type Kit, type Reverb } from './percussionSound.ts';

/** Volúmenes de 0 a 10. */
/** `clickStart`: el metrónomo en la cuenta con que empieza la canción. `clickAlways`: en todo lo demás. Fuera de eso, no suena nunca. */
/** `percussion`: el volumen del cajón y del shaker, que se prenden por separado. */
export type Mix = { pad: number; click: number; clickStart: boolean; clickAlways: boolean; cajon: boolean; shaker: boolean; percussion: number; reverb: Reverb };

/** Notas grabadas, por su número midi. Las demás salen de la más cercana, más rápido o más lento. */
type Notes = Map<number, AudioBuffer>;
/** `pad`: una nota del pad. `drone`: el fondo entero, por su tónica. `organ`: solo si la canción lo usa. */
export type Samples = { piano: Notes; pad: Notes; drone: Notes; organ?: Notes };

const PIANO: Record<string, number> = { C2: 36, A2: 45, C3: 48, Ds3: 51, Fs3: 54, A3: 57, C4: 60, Ds4: 63, Fs4: 66, A4: 69 };
/**
 * El pad ya viene con su ensanchado y su eco: los graba `scripts/generate-pad.mjs`. Armarlo en vivo gastaba dos tercios del
 * procesador, y en el celular el sonido se cortaba.
 */
const PAD: Record<string, number> = { 'pad-55': 55, 'pad-61': 61, 'pad-67': 67, 'pad-73': 73, 'pad-79': 79, 'pad-85': 85 };
const DRONE: Record<string, number> = { 'fondo-47': 47, 'fondo-51': 51, 'fondo-55': 55 };
/** El órgano también está grabado, por `scripts/generate-organ.mjs`. */
const ORGAN = Object.fromEntries([36, 42, 48, 54, 60, 66, 72, 78, 84].map((midi) => [`organo-${midi}`, midi]));
/** Lo que dura la vuelta de esas muestras, en segundos, y dónde empieza. Después de la vuelta siguen un poco: ahí no hay corte. */
const LOOP = 6;
const LOOP_START = 0.2;
/** Están grabadas casi al doble de lo que tienen que sonar. */
const PAD_FILE = 0.57;

/** Con los volúmenes de fábrica nada tapa al piano. */
const PAD_LEVEL = 0.4;
const CLICK_LEVEL = 0.42;
/** Para que el órgano suene tan fuerte como el piano. */
const ORGAN_LEVEL = 0.36;
const USUAL = 6;
/** Lo que tardan en entrar y en irse los acordes del pad y su fondo, en segundos. */
const PAD_IN = 1;
const PAD_OUT = 1;
const DRONE_IN = 1;
const DRONE_OUT = 0.8;

const level = (value: number) => (value / USUAL) ** 1.6;

async function read(names: Record<string, number>): Promise<Notes> {
  // Para decodificar no hace falta que el sonido esté abierto, y sirve aunque lo cierren mientras tanto.
  const decoder = new OfflineAudioContext(1, 1, 44100);
  return new Map(
    await Promise.all(
      Object.entries(names).map(async ([name, midi]): Promise<[number, AudioBuffer]> => {
        const response = await fetch(`/piano/${name}.mp3`);
        if (!response.ok) throw new Error(`No se pudo bajar la nota ${name}`);
        return [midi, await decoder.decodeAudioData(await response.arrayBuffer())];
      }),
    ),
  );
}

export const loadOrgan = () => read(ORGAN);

export async function loadSamples(): Promise<Samples> {
  const [piano, pad, drone] = await Promise.all([read(PIANO), read(PAD), read(DRONE)]);
  return { piano, pad, drone };
}

/** El eco de una sala: ruido que se apaga, y cada vez más oscuro. */
function room(context: AudioContext, o: { seconds: number; attack: number; decay: number; bright: number; dark: number }): AudioBuffer {
  const length = Math.floor(context.sampleRate * o.seconds);
  const buffer = context.createBuffer(2, length, context.sampleRate);
  for (let channel = 0; channel < 2; channel++) {
    const data = buffer.getChannelData(channel);
    let last = 0;
    for (let i = 0; i < length; i++) {
      last += (Math.random() * 2 - 1 - last) * (o.bright - (o.dark * i) / length);
      data[i] = last * Math.min(1, i / o.attack) * Math.exp((-o.decay * i) / length);
    }
  }
  return buffer;
}

export type Sound = ReturnType<typeof createSound>;

/** El tono y la fuerza de cada golpe del metrónomo. `half`: el cuarto pulso de un 6/8. */
const CLICKS = { strong: [1760, 1], half: [1480, 0.85], weak: [1175, 0.72] } as const;

/** El piano, el pad y el metrónomo. Los números salen de la maqueta que aprobó Misael: cambiarlos cambia cómo suena. */
export function createSound(context: AudioContext, samples: Samples) {
  const sounding = new Set<AudioScheduledSourceNode>();
  let mixed: Mix | null = null;
  let percussion: ReturnType<typeof createPercussion> | null = null;
  let drone: { tonic: number; gain: GainNode; sources: AudioScheduledSourceNode[] } | null = null;

  // --- Nodos ---

  function gain(value: number, to?: AudioNode): GainNode {
    const node = context.createGain();
    node.gain.value = value;
    if (to) node.connect(to);
    return node;
  }
  function filter(type: BiquadFilterType, frequency: number, boost: number, to: AudioNode, q = 0.7): BiquadFilterNode {
    const node = context.createBiquadFilter();
    node.type = type;
    node.frequency.value = frequency;
    node.gain.value = boost;
    node.Q.value = q;
    node.connect(to);
    return node;
  }
  function pan(value: number, to: AudioNode): StereoPannerNode {
    const node = context.createStereoPanner();
    node.pan.value = value;
    node.connect(to);
    return node;
  }
  function compressor(threshold: number, ratio: number, attack: number, release: number): DynamicsCompressorNode {
    const node = context.createDynamicsCompressor();
    node.threshold.value = threshold;
    node.ratio.value = ratio;
    node.attack.value = attack;
    node.release.value = release;
    return node;
  }
  function reverb(buffer: AudioBuffer, to: AudioNode): ConvolverNode {
    const node = context.createConvolver();
    node.buffer = buffer;
    node.connect(to);
    return node;
  }
  function oscillator(type: OscillatorType, frequency: number): OscillatorNode {
    const node = context.createOscillator();
    node.type = type;
    node.frequency.value = frequency;
    return node;
  }
  /** Una nota grabada, llevada a su altura. */
  function recorded(notes: Notes, midi: number): AudioBufferSourceNode {
    const nearest = [...notes.keys()].reduce((best, key) => (Math.abs(key - midi) < Math.abs(best - midi) ? key : best));
    const node = context.createBufferSource();
    node.buffer = notes.get(nearest)!;
    node.playbackRate.value = 2 ** ((midi - nearest) / 12);
    return node;
  }
  /** Una muestra del pad, que da vueltas hasta que la corten. */
  function looped(notes: Notes, midi: number): AudioBufferSourceNode {
    const node = recorded(notes, midi);
    node.loop = true;
    node.loopStart = LOOP_START;
    node.loopEnd = LOOP_START + LOOP;
    return node;
  }
  function sound(source: AudioScheduledSourceNode, from: number, until?: number) {
    sounding.add(source);
    source.onended = () => sounding.delete(source);
    source.start(from);
    if (until !== undefined) source.stop(until);
  }

  // --- La mesa ---

  const limiter = compressor(-3, 20, 0.002, 0.15);
  limiter.knee.value = 0;
  limiter.connect(gain(0.93, context.destination));
  const master = gain(0, limiter);

  const pianoRoom = reverb(room(context, { seconds: 3.4, attack: 900, decay: 4.2, bright: 0.75, dark: 0.6 }), gain(0.5, master));
  const pianoLevel = compressor(-24, 2.5, 0.015, 0.25);
  pianoLevel.connect(gain(2.1, master));
  pianoLevel.connect(gain(0.55, pianoRoom));
  const piano = filter('lowshelf', 180, 2.5, filter('peaking', 420, -2, filter('highshelf', 5200, -2.5, pianoLevel), 0.9));

  const organ = filter('lowshelf', 160, -3, gain(ORGAN_LEVEL, master));
  organ.connect(gain(0.12, pianoRoom));
  /** El pedal de volumen del órgano. */
  const pedal = gain(1, organ);

  const clicks = gain(0, master);
  const clicksAtStart = gain(0, clicks);
  const clicksWhileSinging = gain(0, clicks);

  const padLevel = gain(0, master);

  // Las notas lo usan. Si el navegador no lo tiene, que falle acá y se avise, y no a mitad de la canción.
  context.createStereoPanner();

  // --- Los instrumentos ---

  function note(midi: number, time: number, length: number, strength: number) {
    // Como una mano: nunca dos veces igual.
    const force = strength * (0.94 + Math.random() * 0.12);
    const from = time + Math.random() * 0.008;
    const source = recorded(samples.piano, midi);
    const shape = gain(1, pan(Math.max(-0.3, Math.min(0.3, (midi - 58) / 60)), piano));
    shape.gain.setValueAtTime(force, from);
    shape.gain.setValueAtTime(force, from + length);
    shape.gain.exponentialRampToValueAtTime(0.001, from + length + 0.7);
    source.connect(filter('lowpass', 1100 + force * 9500, 0, shape, 1));
    sound(source, from, from + length + 0.75);
  }

  /** Una tecla del órgano: suena pareja mientras está apretada y corta al soltarla. Pegar más fuerte casi no cambia. Devuelve cómo soltarla antes. */
  function organNote(midi: number, time: number, length: number, strength: number) {
    const shape = gain(0.45 + strength * 0.55, pedal);
    const end = time + Math.max(0.06, length);
    shape.gain.setValueAtTime(shape.gain.value, end);
    shape.gain.setTargetAtTime(0, end, 0.018);
    const source = looped(samples.organ!, midi);
    source.connect(shape);
    sound(source, time, end + 0.12);
    return (at: number) => {
      if (at >= end) return;
      shape.gain.cancelScheduledValues(at);
      shape.gain.setTargetAtTime(0, at, 0.018);
      source.stop(at + 0.12);
    };
  }

  function padChord(notes: [midi: number, strength: number][], time: number, length: number) {
    const end = time + length;
    const shape = gain(0, padLevel);
    // Entra y se va más despacio que un acorde seco: el eco, que ya está en la muestra, llega y se apaga después.
    shape.gain.setValueAtTime(0, time);
    // Un acorde muy corto no llega a abrirse del todo: si no, varios seguidos se amontonan.
    const full = Math.min(1, length / PAD_IN);
    shape.gain.linearRampToValueAtTime(full, time + full * PAD_IN);
    shape.gain.setValueAtTime(full, end);
    shape.gain.setTargetAtTime(0, end, PAD_OUT);
    const tone = filter('lowpass', 700, 0, shape, 0.4);
    tone.frequency.setValueAtTime(700, time);
    tone.frequency.linearRampToValueAtTime(1700, time + length * 0.6);
    tone.frequency.linearRampToValueAtTime(800, time + length + 1.4);
    for (const [midi, strength] of notes) {
      const source = looped(samples.pad, midi);
      source.connect(gain(strength * PAD_FILE, tone));
      sound(source, time, end + PAD_OUT * 5);
    }
  }

  /** El fondo: tónica y quinta, siempre las mismas mientras no cambia el tono. */
  function hold(tonic: number, time: number) {
    if (drone?.tonic === tonic) return;
    if (drone) {
      drone.gain.gain.cancelScheduledValues(time);
      drone.gain.gain.setTargetAtTime(0, time, DRONE_OUT);
      for (const source of drone.sources) source.stop(time + DRONE_OUT * 5);
    }
    const shape = gain(0, padLevel);
    shape.gain.setValueAtTime(0, time);
    shape.gain.setTargetAtTime(1, time, DRONE_IN);
    const tone = filter('lowpass', 1500, 0, shape, 1);
    const wave = oscillator('sine', 0.07);
    const depth = gain(600);
    depth.connect(tone.frequency);
    wave.connect(depth);
    const source = looped(samples.drone, 45 + ((tonic + 3) % 12));
    source.connect(gain(PAD_FILE, tone));
    const sources = [wave, source];
    for (const source of sources) sound(source, time);
    drone = { tonic, gain: shape, sources };
  }

  /** Se va el fondo. */
  function release(time: number) {
    if (!drone) return;
    drone.gain.gain.cancelScheduledValues(time);
    drone.gain.gain.setTargetAtTime(0, time, DRONE_OUT / 2);
    for (const source of drone.sources) source.stop(time + DRONE_OUT * 4);
    drone = null;
  }

  /** `counting`: en la cuenta del comienzo de la canción. Cada uno suena solo si está elegido. */
  function click(time: number, accent: keyof typeof CLICKS, counting: boolean) {
    const [pitch, force] = CLICKS[accent];
    for (const [frequency, strength] of [[pitch, force], [pitch * 2, 0.35 * force]]) {
      const shape = gain(0, counting ? clicksAtStart : clicksWhileSinging);
      shape.gain.setValueAtTime(0, time);
      shape.gain.linearRampToValueAtTime(strength, time + 0.001);
      shape.gain.exponentialRampToValueAtTime(0.0005, time + 0.07);
      const source = oscillator('triangle', frequency);
      source.connect(shape);
      sound(source, time, time + 0.08);
    }
  }

  return {
    note,
    organ: organNote,
    /** Lleva el pedal del órgano de un volumen a otro: 0, apenas se oye; 1, el de siempre. */
    swell([from, to]: [from: number, to: number], time: number, length: number) {
      const level = (at: number) => 0.12 + 0.88 * at ** 1.5;
      pedal.gain.cancelScheduledValues(time);
      pedal.gain.setValueAtTime(level(from), time);
      if (from !== to) pedal.gain.linearRampToValueAtTime(level(to), time + length);
    },
    pad: padChord,
    hold,
    release,
    click,
    /** El cajón y el shaker. Se arman la primera vez que hacen falta: si nadie los prende, no hay ni un nodo de más. */
    percussion(kit: Kit) {
      if (!percussion) {
        percussion = createPercussion({ context, master, gain, filter, pan, sounding }, kit);
        if (mixed) percussion.mix(level(mixed.percussion), mixed.reverb);
      }
      return percussion;
    },
    mix(mix: Mix) {
      const now = context.currentTime;
      mixed = mix;
      percussion?.mix(level(mix.percussion), mix.reverb);
      padLevel.gain.setTargetAtTime(level(mix.pad) * PAD_LEVEL, now, 0.05);
      clicks.gain.setTargetAtTime(level(mix.click) * CLICK_LEVEL, now, 0.02);
      clicksAtStart.gain.setTargetAtTime(mix.clickStart ? 1 : 0, now, 0.02);
      clicksWhileSinging.gain.setTargetAtTime(mix.clickAlways ? 1 : 0, now, 0.02);
    },
    /** Abre el volumen general. */
    open(time: number) {
      master.gain.setTargetAtTime(1, time, 0.02);
    },
    /** Baja el volumen general hasta el silencio en `seconds`, y corta todo un rato después. */
    fade(seconds: number) {
      const now = context.currentTime;
      master.gain.cancelScheduledValues(0);
      master.gain.setTargetAtTime(0, now, seconds / 4);
      for (const source of sounding) source.stop(now + seconds * 1.25);
      sounding.clear();
      drone = null;
    },
  };
}
