import { STEM_NAMES } from '../../src/lib/sing/video/file.ts';

/** Un archivo de pistas de mentira: cada cuadro lleva [pista, cuadro] para reconocerlo. `pad`: relleno, para que pese. */
export function makeStems({ frames = 200, pad = 4 } = {}) {
  const body = [];
  const index = [];
  for (let f = 0; f < frames; f++) {
    if (f % 50 === 0) index.push(body.length);
    STEM_NAMES.forEach((_, stem) => {
      const packet = [stem, f & 255, f >> 8, ...Array(pad + (f % 3)).fill(7)];
      body.push(packet.length & 255, packet.length >> 8, ...packet);
    });
  }
  const text = JSON.stringify({ v: 1, rate: 48000, frame: 960, frames, preSkip: 312, seconds: frames / 50, stems: STEM_NAMES, every: 50, index });
  const head = new TextEncoder().encode(text + ' '.repeat((4 - (text.length % 4)) % 4));
  const bytes = new Uint8Array(8 + head.length + body.length);
  bytes.set(new TextEncoder().encode('RMP1'));
  new DataView(bytes.buffer).setUint32(4, head.length, true);
  bytes.set(head, 8);
  bytes.set(body, 8 + head.length);
  return bytes;
}
