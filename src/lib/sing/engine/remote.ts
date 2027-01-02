import type { Health, Order } from './feeder.ts';
import type { VideoOrder } from '../video/band.ts';
import type { Bank, EngineEvent, Sample, Stem } from './types.ts';

/** Si cambia lo que se le dice a la salida, subirle el número: así nunca se mezcla con una copia vieja guardada en el celular. */
const OUTPUT = '/engine-worklet.js?v=1';

export type Remote = ReturnType<typeof openRemote>;
export type Output = Awaited<ReturnType<Remote['attach']>>;

/** El hilo aparte que hace las cuentas. Vive mientras esté abierta la pantalla: guarda las grabaciones, y así volver a tocar es inmediato. */
export function openRemote(makeWorker = () => new Worker(new URL('./engine.worker.ts', import.meta.url), { type: 'module' })) {
  let worker: Worker | null = null;
  /** Contesta en orden. */
  const waiting: { done(answer: unknown): void; fail(error: Error): void }[] = [];
  let turn = 0;
  // La salida se pide ya, y no al tocar: queda guardada, y después se puede tocar sin internet.
  void fetch(OUTPUT).catch(() => {});
  const remote = {
    get alive() { return worker !== null; },
    /** Se rompió y hay que abrir otro. */
    onBroken: () => {},
    /** Lo que avisa sin que se lo pregunten: solo la banda del video. */
    onNotice: (() => {}) as (notice: unknown) => void,
    send: (order: VideoOrder) => void worker?.postMessage(order),
    load(bank: Bank, samples: Map<number, Sample>) {
      const buffers = [...samples.values()].flatMap(({ left, right }) => (right ? [left.buffer, right.buffer] : [left.buffer])) as ArrayBuffer[];
      tell({ type: 'load', bank, samples }, buffers);
    },
    attach,
    close,
  };

  function close() {
    worker?.terminate();
    worker = null;
    for (const { fail } of waiting.splice(0)) fail(new Error('Se cerró el sonido'));
  }
  try {
    worker = makeWorker();
    worker.onmessage = ({ data }) => (data && typeof data === 'object' && 'notice' in data ? remote.onNotice(data) : waiting.shift()?.done(data));
    worker.onerror = () => {
      close();
      remote.onBroken();
    };
  } catch {
    // Un navegador que no puede: se avisa al querer tocar.
  }

  function tell(order: Order, transfer: Transferable[] = []) {
    worker?.postMessage(order, transfer);
  }
  function ask<T>(question: Order | { type: 'health' }, transfer: Transferable[] = []): Promise<T> {
    return new Promise((done, fail) => {
      if (!worker) return fail(new Error('No se pudo abrir el sonido'));
      waiting.push({ done: done as (answer: unknown) => void, fail });
      worker.postMessage(question, transfer);
    });
  }

  /** Une el hilo de las cuentas con la salida de un `AudioContext`. */
  async function attach(context: AudioContext) {
    await context.audioWorklet.addModule(OUTPUT);
    if (context.state === 'closed') throw new Error('Se cerró el sonido'); // pararon mientras tanto
    const node = new AudioWorkletNode(context, 'renuevo-engine', { numberOfInputs: 0, outputChannelCount: [2] });
    const { port1, port2 } = new MessageChannel();
    node.port.postMessage({ type: 'port', port: port1 }, [port1]);
    await ask({ type: 'port', port: port2 as unknown as Extract<Order, { type: 'port' }>['port'], rate: context.sampleRate }, [port2]);
    node.connect(context.destination);
    const frame = (time: number) => Math.round(time * context.sampleRate);
    return {
      /** Empieza de cero a esa hora: lo que estaba sonando se olvida. */
      begin(time: number) {
        turn++;
        tell({ type: 'start', turn, frame: frame(time), at: frame(context.currentTime) });
        node.port.postMessage({ type: 'turn', turn, frame: frame(time) });
        node.port.postMessage({ type: 'open', frame: frame(time) });
      },
      /** Ya están pedidas las primeras notas. */
      go: () => tell({ type: 'go' }),
      push: (event: EngineEvent) => tell({ type: 'event', event }),
      /** El volumen de un grupo, al instante. `slow`: cuánto tarda en llegar, en segundos. */
      gain: (stem: Stem, value: number, slow: number) => node.port.postMessage({ type: 'gain', stem, value, slow }),
      /** Tapa un instrumento, o lo destapa, a una hora. */
      gate: (stem: 'cajon' | 'shaker', open: boolean, time: number) => node.port.postMessage({ type: 'gate', stem, open, frame: frame(time) }),
      fade(seconds: number) {
        node.port.postMessage({ type: 'fade', seconds });
        tell({ type: 'stop' });
      },
      health: () => ask<Health>({ type: 'health' }),
      close: () => node.disconnect(),
    };
  }

  return remote;
}
