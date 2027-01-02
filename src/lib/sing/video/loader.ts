/** De a cuánto se baja: unos 7 segundos de canción. */
export const CHUNK = 512 * 1024;
const AT_ONCE = 2;
const TRIES = 4;
const LATER = 5000;

type Shelf = Pick<Cache, 'match' | 'put'>;

/** Deja lugar en el celular: quedan las últimas `keep` canciones bajadas, y siempre la que se va a usar. */
export async function tidy(cache: Pick<Cache, 'keys' | 'delete'>, name: string, keep: number) {
  try {
    const songOf = ({ url }: Request) => new URL(url).pathname;
    const saved = await cache.keys();
    const others = [...new Set(saved.map(songOf))].filter((song) => song !== `/pistas/${name}`);
    const old = new Set(others.slice(0, Math.max(0, others.length - keep + 1)));
    await Promise.all(saved.filter((key) => old.has(songOf(key))).map((key) => cache.delete(key)));
  } catch {
    // Queda como estaba.
  }
}
type Options = {
  url: string;
  /** Con qué nombre se guarda: la dirección cambia cada vez. */
  name: string;
  size: number;
  fetch(url: string, init: { headers: { Range: string } }): Promise<Response>;
  /** Donde queda guardado en el celular. `null` si no se puede. */
  cache: Shelf | null;
  wait(run: () => void, ms: number): void;
  onChunk(at: number, data: Uint8Array): void;
  /** No se pudo bajar más. Con `focus` vuelve a probar. */
  onFail(): void;
};

/** Baja un archivo por pedazos: primero lo que va a sonar, después lo que falta. Cada pedazo queda guardado. */
export function createLoader({ url, name, size, fetch, cache, wait, onChunk, onFail }: Options) {
  const pending = new Set(Array.from({ length: Math.ceil(size / CHUNK) }, (_, i) => i));
  const busy = new Set<number>();
  let near = 0;
  let failed = false;
  let closed = false;

  const nextOne = () => {
    const free = [...pending].filter((i) => !busy.has(i));
    return free.includes(0) ? 0 : (free.find((i) => i >= near) ?? free[0]);
  };

  function fill() {
    // El primero va solo: trae el encabezado, que dice dónde está lo demás.
    while (!closed && !failed && busy.size < (pending.has(0) ? 1 : AT_ONCE)) {
      const i = nextOne();
      if (i === undefined) return;
      busy.add(i);
      void get(i, 1);
    }
  }

  async function get(i: number, attempt: number) {
    const from = i * CHUNK;
    const to = Math.min(size, from + CHUNK);
    const key = `/pistas/${name}?pedazo=${i}&de=${size}`;
    try {
      const kept = await cache?.match(key).then((response) => response?.arrayBuffer()).catch(() => undefined);
      // Una copia dañada no sirve: se baja de nuevo y se pisa.
      const saved = kept?.byteLength === to - from;
      let data = new Uint8Array(kept ?? new ArrayBuffer(0));
      if (!saved) {
        const response = await fetch(url, { headers: { Range: `bytes=${from}-${to - 1}` } });
        if (response.status !== 206) throw new Error(`Respondió ${response.status}`);
        data = new Uint8Array(await response.arrayBuffer());
        if (data.length !== to - from) throw new Error('Llegó incompleto');
      }
      if (closed) return;
      // Sin lugar en el celular se escucha igual; la próxima vez se baja de nuevo.
      if (!saved) void cache?.put(key, new Response(data.slice())).catch(() => {});
      busy.delete(i);
      pending.delete(i);
      onChunk(from, data);
      fill();
    } catch {
      if (closed) return;
      if (attempt < TRIES) return wait(() => void get(i, attempt + 1), 500 * 2 ** attempt);
      busy.delete(i);
      if (failed) return;
      failed = true;
      onFail();
      // Lo bajado sigue sonando: cuando vuelve internet, sigue bajando solo.
      wait(() => {
        if (!failed || closed) return;
        failed = false;
        fill();
      }, LATER);
    }
  }

  return {
    /** Lo que va a sonar está desde ahí, en bytes. */
    focus(offset: number) {
      near = Math.floor(offset / CHUNK);
      failed = false;
      fill();
    },
    close() {
      closed = true;
    },
  };
}
