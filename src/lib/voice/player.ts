import type { BackingChord } from './backing.ts';

type Recording = { samples: Float32Array; sampleRate: number };
type PlayOptions = { recording?: Recording; chords: BackingChord[]; loop?: boolean; onEnd?(): void };

export type Player = {
  /** Corta lo que estaba sonando y empieza. Llamarlo desde un toque: si no, el navegador puede no dejarlo sonar, y falla. */
  play(o: PlayOptions): Promise<void>;
  stop(): void;
  /** Corta todo. Después de esto ya no suena más nada. */
  close(): void;
};

/**
 * Le dice a un iPhone para qué se usa el sonido. Sin esto, después del micrófono puede salir por el auricular, y con el
 * interruptor en silencio no sale. Los demás navegadores no lo tienen.
 */
export function audioSession(type: 'auto' | 'playback' | 'play-and-record'): void {
  const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
  if (session) session.type = type;
}

/** Volumen de la voz al reproducirla, y cuánto de eso tienen los acordes. */
const VOICE = 0.16;
const UNDER = 0.4;
/** Los acordes solos. */
const ALONE = 0.12;
const MOST_GAIN = 25;
/** Lo que tarda en apagarse, para que el corte no haga un chasquido. */
const FADE = 0.04;

/** Volumen de lo cantado, sin contar los silencios, y su pico, sin contar un golpe suelto. */
function loudness({ samples, sampleRate }: Recording): { level: number; peak: number } {
  const size = Math.max(1, Math.round(sampleRate / 20));
  const levels: number[] = [];
  const peaks: number[] = [];
  for (let from = 0; from < samples.length; from += size) {
    let sum = 0;
    let peak = 0;
    const end = Math.min(samples.length, from + size);
    for (let i = from; i < end; i++) {
      sum += samples[i] ** 2;
      peak = Math.max(peak, Math.abs(samples[i]));
    }
    levels.push(Math.sqrt(sum / (end - from)));
    peaks.push(peak);
  }
  levels.sort((a, b) => a - b);
  peaks.sort((a, b) => a - b);
  const usual = levels.filter((level) => level > levels[Math.floor(levels.length * 0.95)] / 10);
  return { level: usual.length ? usual[usual.length >> 1] : 0, peak: peaks[Math.floor(peaks.length * 0.98)] ?? 0 };
}

/** Empareja el volumen: el micrófono graba sin volumen automático, y puede quedar muy bajito. */
function volumes(recording: Recording | undefined): { voice: number; chords: number } {
  const { level, peak } = recording ? loudness(recording) : { level: 0, peak: 0 };
  if (!level) return { voice: 1, chords: ALONE };
  const voice = Math.min(VOICE / level, 0.9 / peak, MOST_GAIN);
  return { voice, chords: UNDER * voice * level };
}

/** Prepara y programa el sonido. Devuelve cómo cortarlo. `onOver`: terminó solo. */
function schedule(context: AudioContext, { recording, chords, loop }: PlayOptions, onOver: () => void): () => void {
  const master = context.createGain();
  master.connect(context.destination);
  const soft = context.createBiquadFilter();
  soft.type = 'lowpass';
  soft.frequency.value = 1400;
  soft.connect(master);

  const volume = volumes(recording);
  const voice = context.createGain();
  voice.gain.value = volume.voice;
  voice.connect(master);
  let buffer: AudioBuffer | null = null;
  if (recording?.samples.length) {
    buffer = context.createBuffer(1, recording.samples.length, recording.sampleRate);
    buffer.getChannelData(0).set(recording.samples);
  }

  const sounding = new Set<AudioScheduledSourceNode>();
  const begin = context.currentTime + 0.05;
  const length = Math.max(buffer?.duration ?? 0, ...chords.map(({ start, duration }) => start + duration), 0);

  /** Una vuelta entera. Cuando se apaga su primer sonido se programa otra, y siempre hay una más adelante. */
  function round(number: number) {
    const zero = begin + number * length;
    let first = true;
    const add = (source: AudioScheduledSourceNode, from: number, until?: number) => {
      const leads = first;
      first = false;
      sounding.add(source);
      source.onended = () => {
        sounding.delete(source);
        source.disconnect();
        if (loop && leads) round(number + 2);
        if (!sounding.size) onOver();
      };
      source.start(from);
      if (until !== undefined) source.stop(until);
    };

    for (const { midis, start, duration } of chords) {
      const from = zero + start;
      const until = from + duration;
      const envelope = context.createGain();
      // Una onda triangular de altura 1 tiene un volumen de 1/√3.
      const height = volume.chords * Math.sqrt(3 / midis.length);
      envelope.gain.setValueAtTime(0, from);
      envelope.gain.linearRampToValueAtTime(height, from + Math.min(0.05, duration / 4));
      envelope.gain.setValueAtTime(height, until - Math.min(0.15, duration / 2));
      envelope.gain.linearRampToValueAtTime(0, until);
      envelope.connect(soft);
      for (const midi of midis) {
        const note = context.createOscillator();
        note.type = 'triangle';
        note.frequency.value = 440 * 2 ** ((midi - 69) / 12);
        note.connect(envelope);
        add(note, from, until);
      }
    }
    if (buffer) {
      const source = context.createBufferSource();
      source.buffer = buffer;
      source.connect(voice);
      add(source, zero);
    }
  }

  if (length) {
    round(0);
    if (loop) round(1);
  } else {
    onOver();
  }

  return () => {
    master.gain.setTargetAtTime(0, context.currentTime, FADE / 4);
    for (const source of sounding) {
      source.onended = null;
      source.stop(context.currentTime + FADE);
    }
    sounding.clear();
  };
}

export function createPlayer(): Player {
  let closed = false;
  /** Corta lo que suena, o lo que está por sonar. */
  let cut: (() => void) | null = null;

  function stop() {
    cut?.();
    cut = null;
  }

  return {
    async play(o) {
      stop();
      if (closed) return;
      audioSession('playback');
      // Un contexto por vez, abierto recién ahora: si quedara uno abierto, en iPhone el micrófono le cambia la salida.
      const context = new AudioContext();
      let silence: (() => void) | null = null;
      let live = true;
      const shut = () => {
        if (!live) return;
        live = false;
        context.onstatechange = null;
        silence?.();
        audioSession('auto');
        setTimeout(() => void context.close().catch(() => {}), silence ? 2 * FADE * 1000 : 0);
      };
      cut = shut;
      const finish = () => {
        if (!live) return;
        stop();
        o.onEnd?.();
      };

      try {
        await context.resume();
        if (!live) return;
        if (context.state !== 'running') throw new Error('El navegador no dejó empezar el sonido');
        // Una llamada o el bloqueo del celular lo cortan sin avisar que terminó.
        context.onstatechange = () => {
          if (context.state !== 'running') finish();
        };
        silence = schedule(context, o, finish);
      } catch (error) {
        if (!live) return; // lo cortaron mientras arrancaba
        stop();
        throw error;
      }
    },
    stop,
    close() {
      closed = true;
      stop();
    },
  };
}
