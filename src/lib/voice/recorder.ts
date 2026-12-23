import { voiceMeter } from './notes.ts';
import { audioSession } from './player.ts';

/** `interrupted`: se cortó, o no pudo empezar aunque hay permiso y micrófono. */
export type RecorderProblem = 'denied' | 'missing' | 'interrupted';
export type Recorder = {
  /** Lo grabado, con el micrófono ya apagado. Vacío si se canceló o se cortó. */
  stop(): Promise<{ samples: Float32Array; sampleRate: number }>;
  cancel(): void;
};
export type RecorderOptions = {
  /** De 0 a 1, unas 10 veces por segundo. */
  onLevel(level: number): void;
  /** Voz clara acumulada. */
  onVoiced(seconds: number): void;
  /** Una sola vez. Lo grabado ya se descartó. */
  onProblem(problem: RecorderProblem): void;
  maxSeconds: number;
  /** Llegó al máximo y el micrófono ya está apagado: lo grabado se pide con `stop`. */
  onLimit(): void;
};

const PROBLEMS: Record<string, RecorderProblem> = {
  NotAllowedError: 'denied',
  SecurityError: 'denied',
  NotFoundError: 'missing',
  OverconstrainedError: 'missing',
};

/** El nivel para mostrar: de casi nada (−55 dB) a cantar fuerte y cerca (−10 dB). */
function levelOf(chunk: Float32Array): number {
  let sum = 0;
  for (const sample of chunk) sum += sample * sample;
  const decibels = 10 * Math.log10(sum / chunk.length + 1e-12);
  return Math.min(1, Math.max(0, (decibels + 55) / 45));
}

/** Espera, pero no para siempre: en un iPhone, durante una llamada, el sonido puede no contestar nunca. */
const within = (work: Promise<unknown>, ms: number) => {
  let timer: ReturnType<typeof setTimeout>;
  return Promise.race([work, new Promise((resolve) => { timer = setTimeout(resolve, ms); })]).finally(() => clearTimeout(timer));
};

/**
 * Pide el micrófono y graba en memoria. Nunca falla: si no puede, avisa por `onProblem` y devuelve un grabador que no
 * tiene nada. Si la persona se va mientras se le pide permiso, hay que cancelar el que devuelva.
 */
export async function startRecorder(o: RecorderOptions): Promise<Recorder> {
  let stream: MediaStream | null = null;
  let context: AudioContext | null = null;
  let node: AudioWorkletNode | null = null;
  let state: 'on' | 'full' | 'off' = 'on';
  let chunks: Float32Array[] = [];
  let length = 0;
  let off: Promise<void> | null = null;
  let result: Promise<{ samples: Float32Array; sampleRate: number }> | null = null;

  const interrupt = () => fail('interrupted');
  const onHide = () => {
    if (document.visibilityState === 'hidden') interrupt();
  };

  /** Apaga las pistas ya mismo, y termina cuando el contexto se cerró. */
  function turnOff(): Promise<void> {
    off ??= (async () => {
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', interrupt);
      if (node) {
        node.port.onmessage = null;
        node.disconnect();
      }
      for (const track of stream?.getTracks() ?? []) {
        track.onended = null;
        track.onmute = null;
        track.stop();
      }
      audioSession('auto'); // antes de esperar: lo próximo puede ser reproducir
      if (context) {
        context.onstatechange = null;
        await within(context.close().catch(() => {}), 1000);
      }
    })();
    return off;
  }

  function discard() {
    state = 'off';
    chunks = [];
    length = 0;
    void turnOff();
  }

  function fail(problem: RecorderProblem) {
    if (state !== 'on' || result) return;
    discard();
    o.onProblem(problem);
  }

  const recorder: Recorder = {
    stop() {
      result ??= turnOff().then(() => {
        const samples = new Float32Array(length);
        let at = 0;
        for (const chunk of chunks) {
          samples.set(chunk, at);
          at += chunk.length;
        }
        chunks = [];
        return { samples, sampleRate: context?.sampleRate ?? 48000 };
      });
      return result;
    },
    cancel: discard,
  };

  try {
    if (!navigator.mediaDevices?.getUserMedia) {
      fail('missing');
      return recorder;
    }
    audioSession('play-and-record');
    stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
    });
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', interrupt);
    for (const track of stream.getAudioTracks()) {
      track.onended = interrupt;
      track.onmute = interrupt;
    }
    onHide();
    if (state !== 'on') return recorder;

    // Después del permiso: recién ahí el celular dice con qué frecuencia graba.
    context = new AudioContext();
    await within(context.resume(), 3000);
    await context.audioWorklet.addModule('/voice-worklet.js');
    if (state !== 'on') return recorder;
    if (context.state !== 'running') {
      interrupt();
      return recorder;
    }
    context.onstatechange = () => {
      if (context?.state !== 'running') interrupt();
    };

    const most = Math.round(o.maxSeconds * context.sampleRate);
    const voiced = voiceMeter(context.sampleRate);
    node = new AudioWorkletNode(context, 'voice-recorder', { channelCount: 1, channelCountMode: 'explicit' });
    node.port.onmessage = ({ data }: MessageEvent<Float32Array>) => {
      const chunk = data.length > most - length ? data.slice(0, most - length) : data;
      chunks.push(chunk);
      length += chunk.length;
      if (length >= most) {
        state = 'full';
        void turnOff();
      }
      o.onLevel(levelOf(chunk));
      o.onVoiced(voiced(chunk));
      if (state === 'full' && !result) o.onLimit();
    };
    context.createMediaStreamSource(stream).connect(node);
    // No suena nada, pero sin una salida algunos navegadores no lo hacen andar.
    node.connect(context.destination);
  } catch (error) {
    fail(PROBLEMS[(error as Error)?.name] ?? 'interrupted');
  }
  return recorder;
}
