import { startRecorder, type Recorder, type RecorderProblem } from './recorder.ts';

/** `asking`: se está pidiendo el micrófono. `voiced`: segundos de voz clara. `elapsed`: los que pasaron desde que graba. */
export type ListenState =
  | { step: 'idle' | 'asking' | 'thinking' }
  | { step: 'listening'; level: number; voiced: number; elapsed: number };

export type ListenOptions<T> = {
  maxSeconds: number;
  /** Termina sola al juntar estos segundos de voz clara. */
  enough?: number;
  analyze(samples: Float32Array, sampleRate: number): Promise<T> | T;
  onState(state: ListenState): void;
  onResult(result: T): void;
  onProblem(problem: RecorderProblem): void;
};

export type Listener = {
  /** Llamarlo desde un toque. Si había una grabación, la descarta. */
  begin(): Promise<void>;
  /** Apaga el micrófono, analiza y da el resultado. */
  finish(): Promise<void>;
  /** Descarta todo y no avisa más nada. También al salir de la pantalla. */
  cancel(): void;
};

/** Una grabación por vez, del micrófono al resultado. El audio queda acá adentro: afuera solo sale lo que da `analyze`. */
export function createListener<T>(o: ListenOptions<T>, start = startRecorder): Listener {
  // Cambia con cada comienzo y cada final: lo que llega de una grabación vieja no cuenta.
  let turn = 0;
  let recorder: Recorder | null = null;

  function over(problem: RecorderProblem) {
    turn++;
    recorder = null;
    o.onState({ step: 'idle' });
    o.onProblem(problem);
  }

  async function begin() {
    cancel();
    const mine = turn;
    let level = 0;
    let since = 0;
    o.onState({ step: 'asking' });
    const started = await start({
      maxSeconds: o.maxSeconds,
      onLevel(next) {
        level = next;
      },
      onVoiced(voiced) {
        if (mine !== turn || !recorder) return;
        o.onState({ step: 'listening', level, voiced, elapsed: (performance.now() - since) / 1000 });
        if (o.enough && voiced >= o.enough) void finish();
      },
      onLimit() {
        if (mine === turn) void finish();
      },
      onProblem(problem) {
        if (mine === turn) over(problem);
      },
    });
    if (mine !== turn) return started.cancel(); // se fue, o avisó un problema, mientras se pedía permiso
    recorder = started;
    since = performance.now();
    o.onState({ step: 'listening', level: 0, voiced: 0, elapsed: 0 });
  }

  async function finish() {
    if (!recorder) return;
    const current = recorder;
    const mine = turn;
    recorder = null;
    o.onState({ step: 'thinking' });
    try {
      const { samples, sampleRate } = await current.stop(); // recién con el micrófono apagado
      if (mine !== turn) return;
      const result = await o.analyze(samples, sampleRate);
      if (mine !== turn) return;
      o.onState({ step: 'idle' });
      o.onResult(result);
    } catch {
      if (mine === turn) over('interrupted');
    }
  }

  function cancel() {
    turn++;
    recorder?.cancel();
    recorder = null;
    o.onState({ step: 'idle' });
  }

  return { begin, finish, cancel };
}
