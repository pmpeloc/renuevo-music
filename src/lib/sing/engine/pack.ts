import type { Sample } from './types.ts';

/** Pasa una grabación a 16 bits, desde `from` segundos: ocupa la mitad y no se nota. */
export function pack(buffer: AudioBuffer, from = 0): Sample {
  const channels = Array.from({ length: Math.min(2, buffer.numberOfChannels) }, (_, i) => buffer.getChannelData(i).subarray(Math.round(from * buffer.sampleRate)));
  let peak = 1e-6;
  for (const data of channels) for (let i = 0; i < data.length; i++) peak = Math.max(peak, Math.abs(data[i]));
  const [left, right = null] = channels.map((data) => {
    const small = new Int16Array(data.length);
    for (let i = 0; i < data.length; i++) small[i] = Math.round((data[i] / peak) * 32767);
    return small;
  });
  return { left, right, rate: buffer.sampleRate, scale: (peak * 32768) / 32767 };
}
