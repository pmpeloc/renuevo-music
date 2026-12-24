// Graba el pad de «Cantar con el piano» en public/piano/pad-*.mp3, con su ensanchado y su eco adentro.
// Hacerlo en vivo gastaba dos tercios del procesador y en el celular el sonido se cortaba (2026-12-24).
// Uso: node scripts/generate-pad.mjs — necesita Chrome (o CHROME=<ruta>) y ffmpeg.
import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const CHROME = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';

/** Corre en el navegador. Los números son los de la maqueta que aprobó Misael. */
async function record() {
  const RATE = 44100;
  /** Segundos de la vuelta. Todo lo que oscila entra una cantidad entera de veces: por eso la vuelta no se nota. */
  const LOOP = 6;
  const EXTRA = 0.4;
  const ECHO = 6;
  /** Para aprovechar el mp3. `sound.ts` lo descuenta con PAD_FILE. */
  const BOOST = 2;
  const whole = (hz) => Math.round(hz * LOOP) / LOOP;
  const hertz = (midi, cents) => whole(440 * 2 ** ((midi - 69 + cents / 100) / 12));

  let state = 20261224;
  const random = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), state | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  /** `voices`: tipo, midi, centésimas, volumen y lado. */
  async function render(voices) {
    const context = new OfflineAudioContext(2, RATE * (ECHO + 0.5 + LOOP + EXTRA), RATE);
    const gain = (value, to) => { const node = context.createGain(); node.gain.value = value; node.connect(to); return node; };
    const pan = (value, to) => { const node = context.createStereoPanner(); node.pan.value = value; node.connect(to); return node; };
    const filter = (type, frequency, boost, q, to) => {
      const node = context.createBiquadFilter();
      node.type = type; node.frequency.value = frequency; node.gain.value = boost; node.Q.value = q;
      node.connect(to);
      return node;
    };
    const oscillator = (type, frequency, to) => {
      const node = context.createOscillator();
      node.type = type; node.frequency.value = frequency;
      node.connect(to); node.start();
    };
    const out = gain(BOOST, context.destination);
    const echo = context.createBuffer(2, RATE * ECHO, RATE);
    for (let channel = 0; channel < 2; channel++) {
      const data = echo.getChannelData(channel);
      let last = 0;
      for (let i = 0; i < data.length; i++) {
        last += (random() * 2 - 1 - last) * (0.6 - (0.4 * i) / data.length);
        data[i] = last * Math.min(1, i / 4000) * Math.exp((-4 * i) / data.length);
      }
    }
    const room = context.createConvolver();
    room.buffer = echo;
    room.connect(gain(0.9, out));
    const pad = filter('highpass', 95, 0, 0.5, filter('peaking', 650, 3, 0.6, out));
    pad.connect(room);
    // Dos copias apenas atrasadas, que van y vienen, una de cada lado: lo hacen ancho.
    for (const [side, seconds, sway] of [[-0.9, 0.013, 0.23], [0.9, 0.019, 0.17]]) {
      const delay = context.createDelay(0.1);
      delay.delayTime.value = seconds;
      oscillator('sine', whole(sway), gain(0.004, delay.delayTime));
      const place = pan(side, out);
      place.connect(room);
      pad.connect(delay);
      delay.connect(gain(0.6, place));
    }
    for (const [type, midi, cents, strength, side] of voices) oscillator(type, hertz(midi, cents), gain(strength, pan(side, pad)));
    const buffer = await context.startRendering();
    // Lo del principio, mientras el eco se llena, no va.
    const from = RATE * (ECHO + 0.5);
    const [left, right] = [0, 1].map((channel) => buffer.getChannelData(channel).subarray(from));
    const both = new Float32Array(left.length * 2);
    left.forEach((value, i) => { both[i * 2] = value; both[i * 2 + 1] = right[i]; });
    return both;
  }

  const files = {};
  for (const midi of [55, 61, 67, 73, 79, 85]) {
    files[`pad-${midi}`] = [['sawtooth', midi, -7, 0.05, -0.7], ['triangle', midi, 0, 0.11, 0], ['sawtooth', midi, 7, 0.05, 0.7]];
  }
  const wide = [[-9, -0.9], [-3, -0.3], [4, 0.3], [10, 0.9]];
  for (const root of [47, 51, 55]) {
    files[`fondo-${root}`] = [[0, 0.8], [7, 0.75], [12, 0.8], [19, 0.5], [14, 0.22], [24, 0.3, 1], [31, 0.18, 1]].flatMap(([step, strength, high]) =>
      (high ? [wide[0], wide[3]] : wide).map(([cents, side]) => [high ? 'sine' : 'sawtooth', root + step, cents, strength * (high ? 0.06 : 0.045), side]),
    );
  }
  for (const [name, voices] of Object.entries(files)) await fetch(`/${name}`, { method: 'POST', body: await render(voices) });
  await fetch('/listo', { method: 'POST' });
}

const folder = mkdtempSync(join(tmpdir(), 'pad-'));
let chrome;
const server = createServer((request, response) => {
  if (request.method !== 'POST') {
    response.setHeader('content-type', 'text/html');
    return response.end(`<script>(${record})()</script>`);
  }
  const parts = [];
  request.on('data', (part) => parts.push(part));
  request.on('end', async () => {
    const name = request.url.slice(1);
    if (name !== 'listo') {
      const raw = join(folder, `${name}.f32`);
      writeFileSync(raw, Buffer.concat(parts));
      const args = ['-v', 'error', '-y', '-f', 'f32le', '-ar', '44100', '-ac', '2', '-i', raw, '-map_metadata', '-1', '-b:a', '64k', `public/piano/${name}.mp3`];
      const code = await new Promise((resolve) => spawn('ffmpeg', args, { stdio: 'inherit' }).on('exit', resolve));
      console.log(name, code === 0 ? 'listo' : 'FALLÓ');
    }
    response.end();
    if (name === 'listo') close(0);
  });
});
function close(code) {
  chrome?.kill();
  setTimeout(() => process.exit(code), 300);
}
server.listen(0, '127.0.0.1', () => {
  const flags = ['--headless=new', '--no-first-run', `--user-data-dir=${join(folder, 'perfil')}`];
  chrome = spawn(CHROME, [...flags, `http://127.0.0.1:${server.address().port}/`], { stdio: 'ignore' });
});
setTimeout(() => {
  console.error('Tardó demasiado');
  close(1);
}, 90_000);
