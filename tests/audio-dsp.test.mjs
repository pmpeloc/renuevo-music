import assert from 'node:assert/strict';
import test from 'node:test';
import { createCompressor, createFilter, createRoom } from '../src/lib/sing/engine/dsp.ts';

const db = (value) => 20 * Math.log10(value);
const rms = (data, from = 0, to = data.length) => Math.sqrt(data.subarray(from, to).reduce((sum, value) => sum + value * value, 0) / (to - from));
const sine = (frequency, rate, seconds, level = 1) => Float32Array.from({ length: rate * seconds }, (_, i) => level * Math.sin((2 * Math.PI * frequency * i) / rate));
/** Pasa todo de a 64, como el motor. */
const through = (node, left, right = left.slice()) => {
  for (let i = 0; i + 64 <= left.length; i += 64) node.process(left.subarray(i, i + 64), right.subarray(i, i + 64), 0, 64);
  return left;
};
const near = (value, expected, margin, what) => assert.ok(Math.abs(value - expected) <= margin, `${what}: ${value} ≠ ${expected}`);

test('los filtros hacen lo que dicen los de Web Audio', () => {
  for (const rate of [44100, 48000]) {
    const response = (type, frequency, gain, q, at) => {
      const input = sine(at, rate, 1);
      const before = rms(input, rate / 2);
      return db(rms(through(createFilter(rate, type, frequency, gain, q), input), rate / 2) / before);
    };
    // En pasabajos y pasaaltos, Q es cuántos dB tiene el corte.
    near(response('lowpass', 1100, 0, 1, 1100), 1, 0.1, 'lowpass en el corte');
    near(response('lowpass', 1100, 0, 1, 60), 0, 0.1, 'lowpass abajo');
    assert.ok(response('lowpass', 1100, 0, 1, 8800) < -34);
    near(response('highpass', 250, 0, -3, 250), -3, 0.1, 'highpass en el corte');
    near(response('highpass', 250, 0, -3, 8000), 0, 0.1, 'highpass arriba');
    near(response('peaking', 420, -5.5, 0.8, 420), -5.5, 0.1, 'peaking en el centro');
    near(response('peaking', 420, -5.5, 0.8, 12000), 0, 0.1, 'peaking lejos');
    near(response('lowshelf', 180, 2.5, 0, 20), 2.5, 0.1, 'lowshelf abajo');
    near(response('lowshelf', 180, 2.5, 0, 180), 1.25, 0.1, 'lowshelf en el corte');
    near(response('highshelf', 5200, -2.5, 0, 18000), -2.5, 0.1, 'highshelf arriba');
  }
});

test('el compresor deja pasar lo suave, aprieta lo fuerte y no cambia los dos lados por separado', () => {
  const make = () => createCompressor(48000, { threshold: -24, knee: 30, ratio: 2.5, attack: 0.015, release: 0.25 });
  const out = (level) => db(rms(through(make(), sine(440, 48000, 2, 10 ** (level / 20))), 48000));
  near(out(-50) - out(-60), 10, 0.1, 'abajo del umbral');
  const loud = out(-3) - out(-9);
  assert.ok(loud > 2.4 && loud < 5.5, `arriba: 6 dB pasan a ${loud}`);
  const left = sine(440, 48000, 1, 0.5);
  const right = left.map((value) => value / 4);
  through(make(), left, right);
  for (let i = 24000; i < 48000; i += 999) near(right[i], left[i] / 4, 1e-6, 'lados');
});

for (const rate of [44100, 48000]) {
  test(`la sala cae 60 dB en su tiempo, con la energía pedida, y se duerme (${rate})`, () => {
    for (const [seconds, energy] of [[5.6, 0.215], [1, 1]]) {
      const room = createRoom(rate, { seconds, energy, bright: 0.75, damping: 0.05, size: 1, echoes: [[], []] });
      const total = Math.ceil((rate * seconds * 1.2) / 64) * 64;
      const input = new Float32Array(64);
      const out = [new Float32Array(total), new Float32Array(total)];
      const silent = new Float32Array(64);
      input[0] = 1;
      for (let i = 0; i < total; i += 64) room.process(i ? silent : input, i ? silent : input, out[0].subarray(i, i + 64), out[1].subarray(i, i + 64), 64);
      for (const channel of out) near(channel.reduce((sum, value) => sum + value * value, 0), energy, energy * 0.15, 'energía');
      // Entre dos ventanas, a mitad y a un cuarto de la caída.
      const window = Math.floor(rate * seconds * 0.1);
      const [a, b] = [0.15, 0.55].map((part) => rms(out[0], Math.floor(rate * seconds * part), Math.floor(rate * seconds * part) + window));
      near((0.4 * 60) / (db(a) - db(b)), 1, 0.1, `caída de ${seconds} s`);
      assert.notDeepEqual(out[0], out[1], 'los dos lados son distintos');

      for (let i = 0; i < (rate * 60) / 64; i++) room.process(silent, silent, input.fill(0), input, 64);
      assert.equal(room.awake, false);
      assert.ok(input.every((value) => value === 0));
    }
  });
}

test('después de mucho silencio no quedan números que hagan lento al procesador', () => {
  const filter = createFilter(48000, 'lowpass', 700, 0, 0.4);
  const data = new Float32Array(64).fill(0.5);
  filter.process(data, data.slice(), 0, 64);
  let last = data;
  for (let i = 0; i < 5000; i++) filter.process((last = new Float32Array(64)), new Float32Array(64), 0, 64);
  assert.ok(last.every((value) => value === 0));
});
