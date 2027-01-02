import { OpusDecoder } from 'opus-decoder';
import type { Engine } from '../engine/engine.ts';
import { createServer, type Order } from '../engine/feeder.ts';
import type { VideoNotice, VideoOrder } from './band.ts';
import { createVideoEngine, loadStretch } from './engine.ts';
import { createStemFile, STEM_NAMES } from './file.ts';
import { createLoader, tidy } from './loader.ts';

/** El mismo nombre está en `public/sw.js`: si no, una versión nueva de la app borraría las canciones guardadas. */
const SHELF = 'renuevo-pistas';
/** Cuántas canciones quedan guardadas: unas 30 MB cada una. */
const KEEP = 12;
/** Un pedazo que no termina de llegar se vuelve a pedir. */
const STUCK = 45_000;

type Message = Order | VideoOrder | { type: 'health' };
const scope = self as unknown as { onmessage: (event: MessageEvent<Message>) => void; postMessage(message: unknown): void };
const tell = (notice: VideoNotice) => scope.postMessage(notice);

let engine: ReturnType<typeof createVideoEngine> | null = null;
let loader: ReturnType<typeof createLoader> | null = null;
let file: ReturnType<typeof createStemFile> | null = null;
let needs: { id: number; at: number; span: number }[] = [];
let told = false;

function answer() {
  if (!engine || !file) return;
  needs = needs.filter(({ id, at, span }) => {
    if (!file!.has(at, span)) return true;
    tell({ notice: 'has', id });
    return false;
  });
}

async function open({ url, name, size }: Extract<VideoOrder, { type: 'open' }>) {
  try {
    const mine = createStemFile(size);
    file = mine;
    const cache = await openShelf();
    if (cache) void tidy(cache, name, KEEP);
    loader = createLoader({
      url, name, size, cache,
      fetch: (url, init) => fetch(url, { ...init, signal: AbortSignal.timeout?.(STUCK) }),
      wait: (run, ms) => void setTimeout(run, ms),
      onChunk(at, data) {
        mine.put(at, data);
        // Con el encabezado ya se sabe dónde está lo que hay que escuchar primero.
        if (at === 0 && needs.length) loader!.focus(mine.offsetAt(needs[0].at));
        answer();
      },
      onFail() {
        tell({ notice: 'failed' });
        needs = [];
      },
    });
    loader.focus(0);
    const decoders = STEM_NAMES.map(() => new OpusDecoder({ channels: 2 }));
    const [notes, drums] = await Promise.all([loadStretch('notes'), loadStretch('drums'), ...decoders.map(({ ready }) => ready)]);
    engine = createVideoEngine({
      file: mine,
      decoders: decoders.map((decoder) => (packet) => decoder.decodeFrame(packet).channelData as [Float32Array, Float32Array]),
      stretches: { notes, drums },
    });
    for (const event of early.splice(0)) engine.push(event);
    answer();
  } catch {
    loader?.close();
    tell({ notice: 'broken' });
  }
}

/** `null` si el navegador no deja guardar: se escucha igual. */
async function openShelf() {
  try {
    return await caches.open(SHELF);
  } catch {
    return null;
  }
}
const early: Extract<VideoOrder, { type: 'video' }>['event'][] = [];

/** Lo que usa `feeder.ts` del motor. Las notas no le importan: acá suena la grabación. */
const player: Pick<Engine, 'load' | 'push' | 'reset' | 'render'> = {
  load() {},
  push() {},
  reset() {
    told = false;
    engine?.reset();
  },
  render(frame, stems, frames) {
    for (const [left, right] of Object.values(stems)) {
      left.fill(0);
      right.fill(0);
    }
    engine?.render(frame, stems, frames);
    if (!engine?.starved || told) return;
    told = true;
    tell({ notice: 'starved' });
  },
};

const turns = new MessageChannel();
let next = () => {};
turns.port1.onmessage = () => next();
const server = createServer({
  makeEngine: () => player,
  now: () => performance.now(),
  later(run) {
    next = run;
    turns.port2.postMessage(null);
  },
});

scope.onmessage = ({ data }) => {
  switch (data.type) {
    case 'open':
      return void open(data);
    case 'need':
      // Vale el último: lo que se pidió antes ya no va a sonar.
      needs = [data];
      if (file?.header) loader?.focus(file.offsetAt(data.at));
      return answer();
    case 'video':
      if (engine) engine.push(data.event);
      else early.push(data.event);
      return;
    case 'health':
      return scope.postMessage(server.health());
  }
  server.receive(data);
  if (data.type === 'port') scope.postMessage(null);
};
