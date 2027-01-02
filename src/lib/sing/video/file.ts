/** Las pistas del video, en el orden en que van en el archivo. Las seis suman exactamente la canción. */
export const STEM_NAMES = ['voz', 'bateria', 'bajo', 'guitarra', 'teclado', 'otros'] as const;
export type StemName = (typeof STEM_NAMES)[number];

/** `index`: dónde empieza cada tanda de `every` cuadros, contando desde el final del encabezado. */
type Header = { v: 1; rate: 48000; frame: 960; frames: number; preSkip: number; seconds: number; stems: StemName[]; every: 50; index: number[] };
export type StemFile = ReturnType<typeof createStemFile>;

const START = 8;

/** El archivo `.pistas`, que se va llenando a medida que baja, en cualquier orden. Lo arma `colab/procesar.py`. */
export function createStemFile(size: number) {
  const bytes = new Uint8Array(size);
  const view = new DataView(bytes.buffer);
  /** Lo que ya está, en tramos ordenados y sin pegarse. */
  let have: [from: number, to: number][] = [];
  let header: Header | null = null;
  let body = 0;
  /** Dónde está cada paquete de las últimas tandas que se usaron. */
  const places = new Map<number, Uint32Array>();

  const covered = (from: number, to: number) => have.some(([a, b]) => a <= from && b >= to);
  const second = (i: number): [number, number] => [body + header!.index[i], i + 1 < header!.index.length ? body + header!.index[i + 1] : size];

  function put(at: number, data: Uint8Array) {
    bytes.set(data, at);
    const merged: typeof have = [];
    for (const [from, to] of [...have, [at, at + data.length] as [number, number]].sort((a, b) => a[0] - b[0])) {
      const last = merged.at(-1);
      if (last && from <= last[1]) last[1] = Math.max(last[1], to);
      else merged.push([from, to]);
    }
    have = merged;
    if (header || !covered(0, START)) return;
    if (String.fromCharCode(...bytes.subarray(0, 4)) !== 'RMP1') throw new Error('No es un archivo de pistas');
    const length = view.getUint32(4, true);
    if (!covered(0, START + length)) return;
    header = JSON.parse(new TextDecoder().decode(bytes.subarray(START, START + length)));
    body = START + length;
  }

  function locate(tanda: number): Uint32Array {
    const known = places.get(tanda);
    if (known) return known;
    const { stems, every, frames } = header!;
    const found = new Uint32Array(Math.min(every, frames - tanda * every) * stems.length);
    let at = second(tanda)[0];
    for (let i = 0; i < found.length; i++) {
      found[i] = at;
      at += 2 + view.getUint16(at, true);
    }
    if (places.size > 8) places.delete(places.keys().next().value!);
    places.set(tanda, found);
    return found;
  }

  return {
    get header() { return header; },
    put,
    /** Dónde empieza, en el archivo, lo que suena en ese segundo. */
    offsetAt: (at: number) => (header ? second(Math.max(0, Math.min(header.index.length - 1, Math.floor(at))))[0] : 0),
    /** Ya bajó todo lo que suena desde ahí y por ese rato. */
    has(at: number, span: number): boolean {
      if (!header) return false;
      const last = header.index.length - 1;
      if (at > last + 1) return true;
      const clamp = (i: number) => Math.max(0, Math.min(last, Math.floor(i)));
      return covered(second(clamp(at))[0], second(clamp(at + span))[1]);
    },
    /** El paquete de una pista. `silence`: ahí no hay canción. `null`: falta bajarlo. */
    packet(stem: number, frame: number): Uint8Array | 'silence' | null {
      if (!header) return null;
      if (frame < 0 || frame >= header.frames) return 'silence';
      const tanda = Math.floor(frame / header.every);
      if (!covered(...second(tanda))) return null;
      const at = locate(tanda)[(frame % header.every) * header.stems.length + stem];
      return bytes.subarray(at + 2, at + 2 + view.getUint16(at, true));
    },
  };
}
