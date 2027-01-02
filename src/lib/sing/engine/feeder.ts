import type { Engine } from './engine.ts';
import { STEMS, type Bank, type EngineEvent, type Sample, type Stems } from './types.ts';

/** El sonido ya calculado que se guarda por delante, en segundos. Más tapa distracciones más largas, pero los cambios tardan más en entrar. */
export const CUSHION = 0.5;
/** Cuántos cuadros se calculan por vez. */
export const BLOCK = 1024;
/** Lo que se calcula antes de que empiece: tapa la primera ráfaga que pide el navegador. Más que esto podría pasarse de lo que `band.ts` ya programó. */
const HEAD_START = 0.35;
/** Como mucho, cuántos bloques seguidos: entre medio hay que atender lo que llega, o se trabaja con una posición vieja. */
const SPREE = 4;

/** `data`: cada grupo con sus dos lados, uno detrás del otro. `turn`: cada vez que se empieza a tocar. */
export type Block = { turn: number; frame: number; data: Float32Array<ArrayBuffer> };
/** Lo que cuenta la salida: por dónde va, y los cortes desde que empezó el turno. `free`: un bloque que ya usó. */
export type Report = { turn: number; played: number; gaps: number; gapFrames: number } | { free: Float32Array<ArrayBuffer> };
/** Cómo viene el celular. `load`: segundos calculando por segundo de sonido; `peakLoad`: el peor segundo; `lowest`: lo menos que quedó guardado. */
export type Health = { seconds: number; gaps: number; gapSeconds: number; load: number; peakLoad: number; lowest: number };

/** Lo que hace falta de un motor: el del piano, o el de la banda del video. */
type Player = Pick<Engine, 'load' | 'push' | 'reset' | 'render'>;

export type FeedPort = { postMessage(message: Block, transfer?: Transferable[]): void; onmessage: ((event: { data: Report }) => void) | null };
export type Order =
  | { type: 'port'; port: FeedPort; rate: number }
  | { type: 'load'; bank: Bank; samples: Map<number, Sample> }
  /** Olvida todo y se prepara para empezar en `frame`. `at`: por dónde va el sonido ahora. */
  | { type: 'start'; turn: number; frame: number; at: number }
  /** Ya tiene las primeras notas: a calcular. */
  | { type: 'go' }
  | { type: 'event'; event: EngineEvent }
  | { type: 'stop' };

/**
 * Lo que corre en el Worker: recibe las notas, y calcula por delante a medida que la salida avisa por dónde va.
 * `later`: hace algo después de atender lo que ya llegó.
 */
export function createServer({ makeEngine, now, later }: { makeEngine(rate: number): Player; now(): number; later(run: () => void): void }) {
  const banks = new Map<Bank, Map<number, Sample>>();
  let engine: Player | null = null;
  let port: FeedPort | null = null;
  let rate = 0;
  let turn = -1;
  let running = false;
  let next = 0;
  let began = 0;
  let spare: Float32Array<ArrayBuffer>[] = [];
  let spent = 0;
  let made = 0;
  let recent = { spent: 0, made: 0 };
  let worst = 0;
  let lowest = CUSHION;
  let played = 0;
  /** Cuánto le lleva el reloj del sonido al de acá, en segundos, y si ya hay un cálculo pedido. */
  let lead = 0;
  let waiting = false;
  let gaps = 0;
  let gapFrames = 0;
  /** Se calcula siempre acá y se copia al bloque: así no se corta un arreglo nuevo por vez. */
  const work = new Float32Array(STEMS.length * 2 * BLOCK);
  const side = (at: number) => work.subarray(at * BLOCK, (at + 1) * BLOCK);
  const stems = Object.fromEntries(STEMS.map((stem, i) => [stem, [side(i * 2), side(i * 2 + 1)]])) as Stems;

  /** Las primeras cuentas de un programa son varias veces más lentas. Se hacen acá, mientras carga, y no con la canción empezada. */
  function warmUp(engine: Player) {
    for (let id = 0; id < 12; id++) engine.push({ type: 'note', id, midi: 48 + id * 3, time: id * 0.05, length: 0.5, strength: 0.4 });
    engine.push({ type: 'pad', notes: [[60, 0.8], [67, 0.8]], time: 0, length: 0.5 });
    engine.push({ type: 'hold', tonic: 0, time: 0 });
    engine.push({ type: 'click', time: 0.1, accent: 'strong', counting: true });
    for (let i = 0; i < 40; i++) engine.render(i * BLOCK, stems, BLOCK);
    engine.reset();
  }

  function wake() {
    if (waiting) return;
    waiting = true;
    later(pump);
  }

  function pump() {
    waiting = false;
    if (!running || !engine || !port) return;
    const heard = () => (now() / 1000 + lead) * rate;
    const goal = () => Math.max(heard() + CUSHION * rate, began + HEAD_START * rate);
    for (let i = 0; i < SPREE && next < goal(); i++) {
      if (next > began + CUSHION * rate) lowest = Math.min(lowest, Math.max(0, next - heard()) / rate);
      // Lo que ya tendría que estar sonando no sirve: se sigue desde donde va la canción. Un celular que no llega salta más adelante,
      // así toca tramos enteros en vez de pedacitos.
      if (next < heard()) next = Math.ceil((heard() + (spent * rate > made * 0.9 ? (CUSHION / 2) * rate : BLOCK)) / BLOCK) * BLOCK;
      const start = now();
      engine.render(next, stems, BLOCK);
      const data = spare.pop() ?? new Float32Array(work.length);
      data.set(work);
      const took = (now() - start) / 1000;
      port.postMessage({ turn, frame: next, data }, [data.buffer]);
      next += BLOCK;
      spent += took;
      made += BLOCK;
      recent.spent += took;
      recent.made += BLOCK;
      if (recent.made >= rate) {
        worst = Math.max(worst, (recent.spent * rate) / recent.made);
        recent = { spent: 0, made: 0 };
      }
    }
    if (next < goal()) wake();
  }

  function hear({ data }: { data: Report }) {
    if ('free' in data) {
      if (spare.length < 40) spare.push(data.free);
      return;
    }
    if (data.turn !== turn || !running) return;
    ({ played, gaps, gapFrames } = data);
    // Un aviso puede haber esperado su turno: vale el que menos tardó. Se afloja de a poco, por si los relojes se corren.
    lead = Math.max(lead - 0.002, played / rate - now() / 1000);
    wake();
  }

  return {
    receive(order: Order) {
      switch (order.type) {
        case 'port':
          if (port) port.onmessage = null;
          running = false;
          port = order.port;
          port.onmessage = hear;
          if (!engine || rate !== order.rate) {
            rate = order.rate;
            engine = makeEngine(rate);
            for (const [bank, samples] of banks) engine.load(bank, samples);
            warmUp(engine);
          }
          break;
        case 'load':
          banks.set(order.bank, order.samples);
          engine?.load(order.bank, order.samples);
          break;
        case 'start':
          engine?.reset();
          turn = order.turn;
          next = began = Math.floor(order.frame / BLOCK) * BLOCK;
          played = next;
          spent = made = worst = gaps = gapFrames = 0;
          recent = { spent: 0, made: 0 };
          lowest = CUSHION;
          lead = order.at / rate - now() / 1000;
          running = false;
          break;
        case 'go':
          running = true;
          wake();
          break;
        case 'event':
          engine?.push(order.event);
          break;
        case 'stop':
          running = false;
          spare = [];
      }
    },
    health(): Health {
      const load = made ? (spent * rate) / made : 0;
      return { seconds: rate ? Math.max(0, played - began) / rate : 0, gaps, gapSeconds: rate ? gapFrames / rate : 0, load, peakLoad: Math.max(load, worst), lowest };
    },
  };
}
