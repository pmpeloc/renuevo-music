/**
 * El sonido pulido que aprobó Misael: ecualización por tipo de golpe y una reverb suave.
 * Los valores de los filtros son los de BiquadFilterNode: [tipo, frecuencia en Hz, Q, dB].
 *
 * Por dónde pasa cada golpe:
 *   grabación (a su `playbackRate`) → ganancia → la cadena de su tipo (una sola por tipo, compartida) → [shaker: paneo 0,22]
 *   → volumen de su instrumento → `master` del piano (antes del limitador).
 *   volumen de su instrumento → envío → filtros de la reverb → convolver con `normalize = false` → `master`.
 */
/** Con el volumen en 6 y colgado del `master` de `sound.ts`. En la maqueta eran .15 y .04, por 1,5 del final. */
export const VOLUMEN = { cajon: 0.225, shaker: 0.06 };
export const PANEO = { cajon: 0, shaker: 0.22 };
export const CADENAS = {
  G: { nivel: 1.3, filtros: [['highpass', 42, -3, 0], ['peaking', 141, 3, -3], ['peaking', 3000, 0.7, 6]] }, // grave
  A: { nivel: 3.1, filtros: [['highpass', 45, -3, 0], ['peaking', 420, 0.8, -5.5], ['highshelf', 5000, 0, -7]] }, // seco
  M: { nivel: 3, filtros: [['highpass', 60, -3, 0], ['peaking', 141, 3, -3], ['peaking', 380, 0.9, -5], ['peaking', 2500, 0.8, 3], ['highshelf', 6000, 0, -6]] }, // abierto
  t: { nivel: 3.5, filtros: [['highpass', 90, -3, 0], ['peaking', 400, 0.9, -5], ['highshelf', 6000, 0, -5]] }, // yema de los dedos
  S: { nivel: 0.2, filtros: [['highpass', 900, -3, 0], ['peaking', 4600, 0.7, 10], ['highshelf', 9000, 0, -6]] }, // shaker
};
export const CADENA_DE = { G: 'G', A: 'A', M: 'M', t: 't', i: 't', S: 'S', Z: 'S', F: 'S' };
export const REVERB = {
  largo: 1.3, espera: 0.016, entra: 0.02, cola: 1, // segundos
  brillo: [0.5, 0.12], primeras: 0.35,
  rebotes: [[0.011, 0.019, 0.027, 0.041], [0.013, 0.022, 0.031, 0.047]],
  filtros: [['highpass', 250, -3, 0], ['lowpass', 6500, -3, 0]],
  envio: { cajon: 0.22, shaker: 0.3 },
  nivel: { sin: 0, suave: 1, mas: 2 },
};
/** Números al azar con semilla: la sala suena igual en todos los celulares. */
function azar(s) {
  return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
/** Una sala chica: unos rebotes al principio y una cola que se apaga y se oscurece. Un canal por vez. */
export function sala(canal, sr) {
  const { largo, espera, entra, cola, brillo, primeras, rebotes } = REVERB, n = Math.floor(sr * largo), d = new Float32Array(n), al = azar(7 + canal), p = Math.floor(sr * espera);
  const paso = (k) => 1 - (1 - k) ** (44100 / sr); // el mismo brillo a 44,1 o 48 kHz
  let u = 0, suma = 0;
  for (let i = p; i < n; i++) {
    const t = (i - p) / sr;
    u += (al() * 2 - 1 - u) * paso(brillo[0] + (brillo[1] - brillo[0]) * Math.min(1, t / cola));
    d[i] = u * 10 ** ((-3 * t) / cola) * Math.min(1, t / entra); suma += d[i] ** 2;
  }
  const g = Math.sqrt((1 - primeras) / suma);
  for (let i = 0; i < n; i++) d[i] *= g;
  const e = rebotes[canal].map((t) => 10 ** ((-3 * t) / cola)), h = Math.sqrt(primeras / e.reduce((a, x) => a + x * x, 0));
  rebotes[canal].forEach((t, j) => { d[Math.floor(sr * t)] += e[j] * h * (j % 2 ? -1 : 1); });
  return d;
}
