// Graba el órgano de «Cantar con el piano» en public/piano/organo-*.mp3: un órgano de barras con su altavoz giratorio, sintetizado acá.
// Va grabado, y no armado en vivo, por lo mismo que el pad: en el celular el sonido se cortaba.
// Uso: node scripts/generate-organ.mjs — necesita ffmpeg.
import { spawnSync } from 'node:child_process';

const RATE = 44100;
/** La vuelta y dónde empieza, como en `sound.ts`. Todo lo que oscila entra una cantidad entera de veces: por eso no se nota. */
const LOOP = 6;
const LOOP_START = 0.2;
const EXTRA = 0.4;
const whole = (hz) => Math.round(hz * LOOP) / LOOP;
/** Las barras: cuántas veces la nota, y cuánto salen, de 0 a 8. */
const BARS = [[0.5, 6], [1.5, 5], [1, 8], [2, 6], [3, 4], [4, 3], [6, 1], [8, 1.5]];
/** El giro: vueltas por segundo, cuánto sube y baja el volumen, y cuánto se corre el tono, en segundos de atraso. */
const HORN = { turn: whole(6.3), swell: 0.16, shift: 0.00016 };
const DRUM = { turn: whole(5.3), swell: 0.1, shift: 0.0002 };

function record(midi) {
  const note = 440 * 2 ** ((midi - 69) / 12);
  const length = Math.round(RATE * (LOOP_START + LOOP + EXTRA));
  const both = new Float32Array(length * 2);
  const tones = BARS.map(([times, bar]) => {
    // Como en el de verdad, lo que cae muy abajo o muy arriba se toca una octava más cerca.
    let hz = note * times;
    while (hz < 45) hz *= 2;
    while (hz > 5500) hz /= 2;
    return { hz: whole(hz), strength: 2 ** ((bar - 8) / 2), wheel: hz > 800 ? HORN : DRUM };
  });
  const total = Math.sqrt(tones.reduce((sum, { strength }) => sum + strength ** 2, 0));
  for (let i = 0; i < length; i++) {
    const t = i / RATE;
    for (const side of [0, 1]) {
      let sum = 0;
      for (const { hz, strength, wheel } of tones) {
        const angle = 2 * Math.PI * wheel.turn * t + (side ? 1.9 : 0);
        sum += strength * (1 + wheel.swell * Math.sin(angle)) * Math.sin(2 * Math.PI * hz * (t + wheel.shift * Math.cos(angle)));
      }
      // El golpe de los contactos al bajar la tecla, y la percusión de la tercera armónica. Se apagan antes de la vuelta.
      const click = 0.1 * Math.exp(-t / 0.004) * Math.sin(2 * Math.PI * 2300 * t) + 0.3 * Math.exp(-t / 0.045) * Math.sin(2 * Math.PI * Math.min(note * 3, 5500) * t);
      const open = Math.min(1, t / 0.004);
      // La válvula: redondea los picos.
      both[i * 2 + side] = 0.5 * Math.tanh(1.3 * open * (sum / total + click));
    }
  }
  return both;
}

for (let midi = 36; midi <= 84; midi += 6) {
  const args = ['-v', 'error', '-y', '-f', 'f32le', '-ar', String(RATE), '-ac', '2', '-i', '-', '-map_metadata', '-1', '-b:a', '64k', `public/piano/organo-${midi}.mp3`];
  const { status } = spawnSync('ffmpeg', args, { input: Buffer.from(record(midi).buffer), stdio: ['pipe', 'inherit', 'inherit'] });
  console.log(`organo-${midi}`, status === 0 ? 'listo' : 'FALLÓ');
  if (status !== 0) process.exitCode = 1;
}
