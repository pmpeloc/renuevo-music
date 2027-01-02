import assert from 'node:assert/strict';
import test from 'node:test';
import { createStemFile, STEM_NAMES } from '../src/lib/sing/video/file.ts';
import { createVideoEngine, loadStretch } from '../src/lib/sing/video/engine.ts';
import { BLOCK } from '../src/lib/sing/engine/feeder.ts';
import { STEMS } from '../src/lib/sing/engine/types.ts';
import { makeStems } from './helpers/stems.mjs';

const RATE = 48000;
const ALL = Object.fromEntries(STEM_NAMES.map((name) => [name, 1]));
const only = (...names) => Object.fromEntries(STEM_NAMES.map((name) => [name, names.includes(name) ? 1 : 0]));
const stretches = { notes: await loadStretch('notes'), drums: await loadStretch('drums') };

/** `wave(stem, t)`: lo que suena en cada pista a los `t` segundos de la canción. */
function setup(wave, { frames = 500, loaded = true } = {}) {
  const bytes = makeStems({ frames });
  const file = createStemFile(bytes.length);
  if (loaded) file.put(0, bytes);
  const decoded = [];
  const decoders = STEM_NAMES.map((_, stem) => (packet) => {
    const frame = packet[1] + packet[2] * 256;
    decoded.push([stem, frame]);
    const side = Float32Array.from({ length: 960 }, (_, i) => wave(stem, (frame * 960 + i - 312) / RATE));
    return [side, side];
  });
  const engine = createVideoEngine({ file, decoders, stretches });
  const out = Object.fromEntries(STEMS.map((stem) => [stem, [new Float32Array(BLOCK), new Float32Array(BLOCK)]]));
  return {
    engine, decoded, file, bytes,
    run(blocks, from = 0) {
      const sound = new Float32Array(blocks * BLOCK);
      for (let i = 0; i < blocks; i++) {
        engine.render((from + i) * BLOCK, out, BLOCK);
        sound.set(out.music[0], i * BLOCK);
      }
      return sound;
    },
  };
}
const peak = (data) => data.reduce((max, value) => Math.max(max, Math.abs(value)), 0);
/** Cuánto hay de una nota en un tramo. */
function tone(data, hz, from = 0, to = data.length) {
  let a = 0;
  let b = 0;
  for (let i = from; i < to; i++) {
    const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * (i - from)) / (to - from));
    a += w * data[i] * Math.cos((2 * Math.PI * hz * i) / RATE);
    b += w * data[i] * Math.sin((2 * Math.PI * hz * i) / RATE);
  }
  return (4 * Math.hypot(a, b)) / (to - from);
}
const sine = (hz, gain = 0.2) => (t) => gain * Math.sin(2 * Math.PI * hz * t);

test('en el tono y la velocidad originales sale la canción tal cual, desde el cuadro exacto', () => {
  const { engine, run } = setup((stem, t) => (stem + 1) * 0.01 * Math.sin(t * 700));
  engine.levels(ALL);
  engine.place({ frame: 1500, at: 2, steps: 0, speed: 1 });
  const sound = run(10);
  assert.equal(peak(sound.subarray(0, 1500)), 0);
  for (const i of [1500, 1501, 5000, 9000]) assert.ok(Math.abs(sound[i] - 0.21 * Math.sin((2 + (i - 1500) / RATE) * 700)) < 1e-4, `cuadro ${i}`);
});

test('antes del comienzo de la canción hay silencio, y después del final también', () => {
  const { engine, run } = setup(() => 0.1, { frames: 50 });
  engine.levels(only('voz'));
  engine.place({ frame: 0, at: -0.05, steps: 0, speed: 1 });
  const sound = run(60);
  assert.equal(peak(sound.subarray(0, 2000)), 0);
  assert.ok(peak(sound.subarray(3000, 4000)) > 0.09);
  assert.equal(peak(sound.subarray(51000)), 0);
  assert.equal(engine.starved, false);
});

test('sacar un instrumento baja de a poco, sin chasquido, y deja de gastar en él', () => {
  const { engine, run, decoded } = setup((stem) => (stem === 2 ? 0.3 : 0));
  engine.levels(ALL);
  engine.place({ frame: 0, at: 1, steps: 0, speed: 1 });
  run(4);
  engine.levels({ ...ALL, bajo: 0 });
  const sound = run(4, 4);
  for (let i = 1; i < sound.length; i++) assert.ok(Math.abs(sound[i] - sound[i - 1]) < 0.002);
  assert.equal(sound.at(-1), 0);
  decoded.length = 0;
  run(8, 8);
  assert.equal(decoded.some(([stem]) => stem === 2), false);
  assert.equal(decoded.some(([stem]) => stem === 0), true);
  engine.levels(ALL);
  const back = run(6, 16);
  assert.ok(Math.abs(back.at(-1) - 0.3) < 0.01);
  const first = decoded.find(([stem]) => stem === 2)[1];
  const now = decoded.filter(([stem]) => stem === 0).at(-1)[1];
  assert.ok(now - first < 12 && now - first >= 4, 'al volver toma carrera de unos cuadros');
});

test('cuatro semitonos más arriba: cambia todo menos la batería', () => {
  const { engine, run } = setup((stem, t) => (stem === 1 ? sine(1000)(t) : stem === 4 ? sine(440)(t) : 0), { frames: 900 });
  engine.levels(ALL);
  engine.place({ frame: 0, at: 2, steps: 4, speed: 1 });
  const sound = run(140).subarray(40 * BLOCK);
  assert.ok(tone(sound, 440 * 2 ** (4 / 12)) > 0.15, 'el teclado sube');
  assert.ok(tone(sound, 440) < 0.01, 'y no queda nada en el tono viejo');
  assert.ok(Math.abs(tone(sound, 1000) - 0.2) < 0.005, 'la batería queda igual');
});

test('el bajo queda afinado: menos de 6 centésimas', () => {
  for (const steps of [4, -5]) {
    const { engine, run } = setup((stem, t) => (stem === 2 ? sine(110)(t) : 0), { frames: 900 });
    engine.levels(ALL);
    engine.place({ frame: 0, at: 2, steps, speed: 1 });
    const sound = run(140).subarray(20 * BLOCK);
    const at = (cents) => tone(sound, 110 * 2 ** (steps / 12 + cents / 1200));
    const best = Array.from({ length: 61 }, (_, i) => i - 30).reduce((best, each) => (at(each) > at(best) ? each : best));
    assert.ok(Math.abs(best) < 6, `${steps} semitonos: ${best} centésimas`);
  }
});

// Un golpe por medio segundo, en la batería y en el teclado: tienen que seguir cayendo juntos.
const hits = (hz) => (t) => 0.5 * Math.exp(-(((t + 0.25) % 0.5) - 0.25) / 0.02) * Number((t + 0.25) % 0.5 >= 0.25) * Math.sin(2 * Math.PI * hz * t);
const center = (sound, from, to) => {
  let sum = 0;
  let all = 0;
  for (let i = from; i < to; i++) { sum += i * sound[i] ** 2; all += sound[i] ** 2; }
  return sum / all / RATE;
};

for (const [steps, speed] of [[4, 1], [-5, 1], [0, 0.9], [3, 1.1]])
  test(`con ${steps} semitonos y velocidad ${speed}, la batería y el resto caen juntos y a tiempo`, () => {
    const at = {};
    for (const name of ['bateria', 'teclado']) {
      const { engine, run } = setup((stem, t) => hits(stem === 1 ? 900 : 600)(t), { frames: 900 });
      engine.levels(only(name));
      engine.place({ frame: 0, at: 2, steps, speed });
      const sound = run(120);
      const hit = (1 / speed) * RATE; // el que está un segundo después
      at[name] = center(sound, Math.round(hit - 0.1 * RATE), Math.round(hit + 0.15 * RATE)) - 1 / speed;
    }
    // El centro de un golpe que se apaga en 20 ms cae unos 10 ms después del ataque.
    for (const [name, late] of Object.entries(at)) assert.ok(Math.abs(late - 0.01) < 0.02, `${name}: ${(late * 1000).toFixed(1)} ms`);
    assert.ok(Math.abs(at.bateria - at.teclado) < 0.015, `separados ${((at.bateria - at.teclado) * 1000).toFixed(1)} ms`);
  });

test('si falta bajar, hace silencio y avisa: no sigue con los instrumentos corridos', () => {
  const { engine, run, file, bytes } = setup(() => 0.1, { loaded: false });
  file.put(0, bytes.subarray(0, 6000));
  engine.levels(ALL);
  engine.place({ frame: 0, at: 0, steps: 0, speed: 1 });
  const sound = run(200);
  assert.equal(engine.starved, true);
  assert.equal(peak(sound.subarray(-BLOCK)), 0);
  file.put(0, bytes);
  run(4, 200);
  assert.equal(engine.starved, true, 'vuelve cuando lo mandan, no solo');
  engine.place({ frame: 204 * BLOCK, at: 1, steps: 0, speed: 1 });
  assert.ok(peak(run(4, 204)) > 0.1);
  assert.equal(engine.starved, false);
});

test('cambiar de lugar mientras suena no deja un salto', () => {
  const { engine, run } = setup((stem, t) => (stem === 0 ? 0.5 * Math.sin(2 * Math.PI * 100 * t) : 0));
  engine.levels(ALL);
  engine.place({ frame: 0, at: 1, steps: 0, speed: 1 });
  run(4);
  engine.place({ frame: 5 * BLOCK + 300, at: 3.0025, steps: 0, speed: 1 });
  const sound = run(6, 4);
  for (let i = 1; i < sound.length; i++) assert.ok(Math.abs(sound[i] - sound[i - 1]) < 0.03, `salto en ${i}`);
});

test('si el celular se traba y se saltean cuadros, sigue por donde va la canción', () => {
  for (const [steps, speed] of [[0, 1], [0, 0.5]]) {
    // Cada segundo de la canción es otra nota: así se sabe por dónde va.
    const { engine, run } = setup((stem, t) => (stem === 0 ? sine(400 * Math.floor(t))(t) : 0));
    engine.levels(only('voz'));
    engine.place({ frame: 0, at: 1.2, steps, speed: 1 });
    if (speed !== 1) engine.place({ frame: BLOCK, at: 1.2, steps, speed });
    run(5);
    const late = run(8, Math.round((2 / speed) * (RATE / BLOCK)));
    const [second, third] = [800, 1200].map((hz) => tone(late, hz, 2 * BLOCK));
    assert.ok(third > 0.15 && second < 0.02, `velocidad ${speed}: ${second} ${third}`);
  }
});
