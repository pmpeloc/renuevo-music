/** Volúmenes de 0 a 10. */
export type Mix = { pad: number; click: number; clickAlways: boolean };

/** Las notas grabadas, por su número midi. Las demás salen de la más cercana, más rápido o más lento. */
export type Samples = Map<number, AudioBuffer>;

const NOTES: Record<string, number> = { C2: 36, A2: 45, C3: 48, Ds3: 51, Fs3: 54, A3: 57, C4: 60, Ds4: 63, Fs4: 66, A4: 69 };

/** Con los volúmenes de fábrica nada tapa al piano. */
const PAD_LEVEL = 0.4;
const CLICK_LEVEL = 0.42;
const USUAL = 6;

const level = (value: number) => (value / USUAL) ** 1.6;
const hertz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

export async function loadSamples(): Promise<Samples> {
  // Para decodificar no hace falta que el sonido esté abierto, y sirve aunque lo cierren mientras tanto.
  const decoder = new OfflineAudioContext(1, 1, 44100);
  return new Map(
    await Promise.all(
      Object.entries(NOTES).map(async ([name, midi]): Promise<[number, AudioBuffer]> => {
        const response = await fetch(`/piano/${name}.mp3`);
        if (!response.ok) throw new Error(`No se pudo bajar la nota ${name}`);
        return [midi, await decoder.decodeAudioData(await response.arrayBuffer())];
      }),
    ),
  );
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

/** El piano, el pad y el metrónomo. Los números salen de la maqueta que aprobó Misael: cambiarlos cambia cómo suena. */
export function createSound(context: AudioContext, samples: Samples) {
  const sounding = new Set<AudioScheduledSourceNode>();
  let drone: { tonic: number; gain: GainNode; sources: OscillatorNode[] } | null = null;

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
  function oscillator(type: OscillatorType, frequency: number, detune = 0): OscillatorNode {
    const node = context.createOscillator();
    node.type = type;
    node.frequency.value = frequency;
    node.detune.value = detune;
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

  const clicks = gain(0, master);
  const clicksWhileSinging = gain(0, clicks);

  const padLevel = gain(0, master);
  const padRoom = reverb(room(context, { seconds: 6, attack: 4000, decay: 4, bright: 0.6, dark: 0.4 }), gain(0.9, padLevel));
  const pad = filter('highpass', 95, 0, filter('peaking', 650, 3, gain(1, padLevel), 0.6), 0.5);
  pad.connect(padRoom);
  // Dos copias apenas atrasadas, que van y vienen, una de cada lado: lo hacen ancho.
  for (const [side, seconds, sway] of [[-0.9, 0.013, 0.23], [0.9, 0.019, 0.17]]) {
    const delay = context.createDelay(0.1);
    delay.delayTime.value = seconds;
    const wave = oscillator('sine', sway);
    const depth = gain(0.004);
    depth.connect(delay.delayTime);
    wave.connect(depth);
    wave.start();
    const place = pan(side, padLevel);
    place.connect(padRoom);
    pad.connect(delay);
    delay.connect(gain(0.6, place));
  }

  // --- Los instrumentos ---

  function note(midi: number, time: number, length: number, strength: number) {
    // Como una mano: nunca dos veces igual.
    const force = strength * (0.94 + Math.random() * 0.12);
    const from = time + Math.random() * 0.008;
    const recorded = [...samples.keys()].reduce((best, key) => (Math.abs(key - midi) < Math.abs(best - midi) ? key : best));
    const source = context.createBufferSource();
    source.buffer = samples.get(recorded)!;
    source.playbackRate.value = 2 ** ((midi - recorded) / 12);
    const shape = gain(1, pan(Math.max(-0.3, Math.min(0.3, (midi - 58) / 60)), piano));
    shape.gain.setValueAtTime(force, from);
    shape.gain.setValueAtTime(force, from + length);
    shape.gain.exponentialRampToValueAtTime(0.001, from + length + 0.7);
    source.connect(filter('lowpass', 1100 + force * 9500, 0, shape, 1));
    sound(source, from, from + length + 0.75);
  }

  function padChord(notes: [midi: number, strength: number][], time: number, length: number) {
    const shape = gain(0, pad);
    shape.gain.setValueAtTime(0, time);
    shape.gain.linearRampToValueAtTime(1, time + 0.9);
    shape.gain.setValueAtTime(1, time + length);
    shape.gain.linearRampToValueAtTime(0, time + length + 1.4);
    const tone = filter('lowpass', 700, 0, shape, 0.4);
    tone.frequency.setValueAtTime(700, time);
    tone.frequency.linearRampToValueAtTime(1700, time + length * 0.6);
    tone.frequency.linearRampToValueAtTime(800, time + length + 1.4);
    for (const [midi, strength] of notes) {
      for (const detune of [-7, 0, 7]) {
        const source = oscillator(detune ? 'sawtooth' : 'triangle', hertz(midi), detune);
        source.connect(gain(strength * (detune ? 0.05 : 0.11), pan(detune / 10, tone)));
        sound(source, time, time + length + 1.5);
      }
    }
  }

  /** El fondo: tónica y quinta, siempre las mismas mientras no cambia el tono. */
  function hold(tonic: number, time: number) {
    if (drone?.tonic === tonic) return;
    if (drone) {
      drone.gain.gain.cancelScheduledValues(time);
      drone.gain.gain.setTargetAtTime(0, time, 0.5);
      for (const source of drone.sources) source.stop(time + 4);
    }
    const shape = gain(0, pad);
    shape.gain.setValueAtTime(0, time);
    shape.gain.setTargetAtTime(1, time, 0.7);
    const tone = filter('lowpass', 1500, 0, shape, 1);
    const wave = oscillator('sine', 0.07);
    const depth = gain(600);
    depth.connect(tone.frequency);
    wave.connect(depth);
    const sources = [wave];
    const root = 45 + ((tonic + 3) % 12);
    for (const [step, strength, high] of [[0, 0.8, 0], [7, 0.75, 0], [12, 0.8, 0], [19, 0.5, 0], [14, 0.22, 0], [24, 0.3, 1], [31, 0.18, 1]]) {
      for (const [detune, side] of high ? [[-9, -0.9], [10, 0.9]] : [[-9, -0.9], [-3, -0.3], [4, 0.3], [10, 0.9]]) {
        const source = oscillator(high ? 'sine' : 'sawtooth', hertz(root + step), detune);
        source.connect(gain(strength * (high ? 0.06 : 0.045), pan(side, high ? shape : tone)));
        sources.push(source);
      }
    }
    for (const source of sources) sound(source, time);
    drone = { tonic, gain: shape, sources };
  }

  /** `counting`: antes de entrar a cantar. Después suena solo si eligieron el metrónomo durante toda la canción. */
  function click(time: number, accent: boolean, counting: boolean) {
    for (const [frequency, strength] of accent ? [[1760, 1], [3520, 0.35]] : [[1175, 0.72], [2350, 0.35 * 0.72]]) {
      const shape = gain(0, counting ? clicks : clicksWhileSinging);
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
    pad: padChord,
    hold,
    click,
    mix(mix: Mix) {
      const now = context.currentTime;
      padLevel.gain.setTargetAtTime(level(mix.pad) * PAD_LEVEL, now, 0.05);
      clicks.gain.setTargetAtTime(level(mix.click) * CLICK_LEVEL, now, 0.02);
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
