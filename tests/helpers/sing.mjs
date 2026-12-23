/** Azar repetible (mulberry32), de 0 a 1. */
export function random(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Cuánto deja pasar la boca en cada frecuencia, para una «a»: dos zonas fuertes y el resto que cae.
const mouth = (hz) =>
  0.15 + Math.exp(-(((hz - 700) / 250) ** 2)) + 0.7 * Math.exp(-(((hz - 1200) / 300) ** 2));

/**
 * Una voz de mentira. `notes`: pares [midi, segundos]; con `null` en lugar de midi, silencio.
 * `cents`: desafinación pareja. `drift`: semitonos que se corre del principio al final. `vibrato`: semitonos para cada
 * lado, a 5,5 Hz. `noise`: volumen del ruido (la voz anda por 0,2).
 */
export function sing(notes, { sampleRate = 48000, cents = 0, drift = 0, vibrato = 0, noise = 0, seed = 1 } = {}) {
  const total = Math.round(notes.reduce((sum, [, seconds]) => sum + seconds, 0) * sampleRate);
  const out = new Float32Array(total);
  const edge = 0.02 * sampleRate;
  let from = 0;
  let clock = 0;
  for (const [midi, seconds] of notes) {
    clock += seconds;
    const to = Math.min(total, Math.round(clock * sampleRate));
    if (midi !== null) {
      const middle = 440 * 2 ** ((midi - 69) / 12);
      const harmonics = [];
      for (let h = 1; h <= 20 && h * middle < Math.min(5000, sampleRate / 2.2); h++) {
        harmonics.push(mouth(h * middle) / h);
      }
      const scale = 0.28 / Math.hypot(...harmonics);
      let phase = 0;
      for (let i = from; i < to; i++) {
        const bend = cents / 100 + (drift * i) / total + vibrato * Math.sin((2 * Math.PI * 5.5 * i) / sampleRate);
        phase += (2 * Math.PI * middle * 2 ** (bend / 12)) / sampleRate;
        // sen((h + 1)·x) sale de los dos anteriores, sin llamar a Math.sin por cada armónico.
        const twice = 2 * Math.cos(phase);
        let before = 0;
        let now = Math.sin(phase);
        let value = 0;
        for (const amount of harmonics) {
          value += amount * now;
          [before, now] = [now, twice * now - before];
        }
        out[i] = value * scale * Math.min(1, (i - from) / edge, (to - i) / edge);
      }
    }
    from = to;
  }
  if (noise) {
    const next = random(seed);
    for (let i = 0; i < total; i++) out[i] += noise * Math.sqrt(3) * (2 * next() - 1);
  }
  return out;
}

/** Algo que sube parejo de una nota a otra, sin parar en ninguna. */
export function sweep(from, to, seconds, sampleRate = 48000) {
  const out = new Float32Array(Math.round(seconds * sampleRate));
  let phase = 0;
  for (let i = 0; i < out.length; i++) {
    phase += (2 * Math.PI * 440 * 2 ** ((from + ((to - from) * i) / out.length - 69) / 12)) / sampleRate;
    out[i] = 0.2 * Math.sin(phase) + 0.1 * Math.sin(2 * phase) + 0.05 * Math.sin(3 * phase);
  }
  return out;
}
