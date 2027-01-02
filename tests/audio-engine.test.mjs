import assert from 'node:assert/strict';
import test from 'node:test';
import { createEngine } from '../src/lib/sing/engine/engine.ts';
import { STEMS } from '../src/lib/sing/engine/types.ts';

const RATE = 48000;
const sample = (make, seconds, { rate = 44100, loop, mono = true } = {}) => {
  const left = Int16Array.from({ length: rate * seconds }, (_, i) => 32767 * make(i / rate));
  return { left, right: mono ? null : left.slice(), rate, scale: 1, ...(loop && { loop: loop.map((at) => at * rate) }) };
};
const tone = (frequency) => (t) => 0.5 * Math.sin(2 * Math.PI * frequency * t);

function setup(rate = RATE) {
  const engine = createEngine(rate);
  engine.load('piano', new Map([[69, sample(tone(440), 4)]]));
  // Vuelta de 6 s exactos: 220 Hz calza justo.
  const looped = (midi) => new Map([[midi, sample(tone(220), 6.5, { loop: [0.2, 6.2], mono: false })]]);
  engine.load('organ', looped(57));
  engine.load('pad', looped(57));
  engine.load('drone', looped(57));
  engine.load('kit', new Map([[0, sample((t) => Math.exp(-t * 30) * Math.sin(1500 * t), 0.3)]]));
  return engine;
}
function render(engine, seconds, { rate = RATE, block = 128, from = 0 } = {}) {
  const frames = Math.ceil((rate * seconds) / 1024) * 1024;
  const all = Object.fromEntries(STEMS.map((stem) => [stem, [new Float32Array(frames), new Float32Array(frames)]]));
  for (let at = 0; at < frames; at += block) {
    engine.render(from + at, Object.fromEntries(STEMS.map((stem) => [stem, all[stem].map((side) => side.subarray(at, at + block))])), block);
  }
  return all;
}
const peak = (data, from = 0, to = data.length) => data.subarray(from, to).reduce((max, value) => Math.max(max, Math.abs(value)), 0);
const jump = (data, from, to) => {
  let most = 0;
  for (let i = from + 1; i < to; i++) most = Math.max(most, Math.abs(data[i] - data[i - 1]));
  return most;
};
const note = (more) => ({ type: 'note', id: 1, midi: 69, time: 0.1, length: 1, strength: 0.6, ...more });

test('cada sonido empieza en su cuadro exacto, aunque caiga en medio de un bloque', () => {
  const engine = setup();
  engine.push({ type: 'click', time: 4777 / RATE, accent: 'strong', counting: true });
  const { clickStart: [left] } = render(engine, 0.3);
  const first = left.findIndex((value) => value !== 0);
  assert.ok(first >= 4777 && first <= 4779, `${first}`);
});

test('los golpes del metrónomo suenan todos iguales: el primero del compás no se marca', () => {
  const [strong, half, weak] = ['strong', 'half', 'weak'].map((accent) => {
    const engine = setup();
    engine.push({ type: 'click', time: 0.1, accent, counting: true });
    return render(engine, 0.3).clickStart[0];
  });
  assert.ok(peak(weak) > 0.1);
  assert.ok(strong.every((value, i) => value === weak[i] && value === half[i]));
});

test('da lo mismo de a 128 que de a 1024', () => {
  const events = [
    note(), { type: 'pad', notes: [[57, 0.9], [61, 0.8]], time: 0.05, length: 0.6 }, { type: 'hold', tonic: 0, time: 0.05 },
    { type: 'organ', id: 2, midi: 57, time: 0.3, length: 0.4, strength: 0.5 }, { type: 'hit', id: 3, take: 0, time: 0.2, rate: 1.01, gain: 0.5, chain: 'dry' },
    { type: 'click', time: 0.4, accent: 'weak', counting: false }, { type: 'swell', from: 0, to: 1, time: 0.3, length: 0.4 },
  ];
  const [a, b] = [128, 1024].map((block) => {
    const engine = setup();
    events.forEach((event) => engine.push(event));
    return render(engine, 1, { block });
  });
  for (const stem of STEMS) assert.deepEqual(a[stem], b[stem], stem);
  for (const stem of ['music', 'pad', 'clickAlways', 'cajon', 'cajonRoom']) assert.ok(peak(a[stem][0]) > 0.001, stem);
});

test('la altura es la misma a 44,1 y a 48 kHz, y sigue a la nota', () => {
  for (const rate of [44100, 48000])
    for (const [midi, frequency] of [[69, 440], [72, 523.25]]) {
      const engine = setup(rate);
      engine.push(note({ midi, time: 0, length: 3 }));
      const [left] = render(engine, 1.5, { rate }).music;
      let crossings = 0;
      for (let i = Math.floor(rate * 0.25); i < rate * 1.25; i++) if (left[i - 1] < 0 && left[i] >= 0) crossings++;
      assert.ok(Math.abs(crossings - frequency) <= 1.5, `${midi} a ${rate}: ${crossings}`);
    }
});

test('soltar el órgano antes lo apaga enseguida y sin salto', () => {
  const engine = setup();
  engine.push({ type: 'organ', id: 7, midi: 57, time: 0, length: 5, strength: 0.5 });
  engine.push({ type: 'off', id: 7, time: 1 });
  const [left] = render(engine, 2).music;
  const usual = jump(left, RATE * 0.5, RATE * 0.9);
  assert.ok(jump(left, RATE * 0.95, RATE * 1.3) <= usual * 1.2);
  assert.ok(peak(left, RATE * 0.5, RATE * 0.9) > 0.05);
  assert.ok(peak(left, RATE * 1.15, RATE * 1.3) < peak(left, RATE * 0.5, RATE * 0.9) / 8, 'queda solo el eco');
});

test('el pad da vueltas sin chasquido y se va solo', () => {
  const engine = setup();
  engine.push({ type: 'pad', notes: [[57, 1]], time: 0, length: 8 });
  const [left] = render(engine, 14).pad;
  assert.ok(jump(left, RATE * 5.8, RATE * 6.6) <= jump(left, RATE * 3, RATE * 4) * 1.1, 'en la vuelta');
  assert.ok(peak(left, RATE * 3, RATE * 4) > 0.1);
  assert.ok(peak(left, RATE * 12.5, RATE * 13) < peak(left, RATE * 3, RATE * 4) / 50);
  assert.equal(engine.voices, 0);
});

test('el fondo es uno solo: cambia con el tono, y `release` lo saca', () => {
  const engine = setup();
  engine.push({ type: 'hold', tonic: 0, time: 0 });
  engine.push({ type: 'hold', tonic: 0, time: 0.5 });
  render(engine, 1);
  assert.equal(engine.voices, 1);
  engine.push({ type: 'hold', tonic: 5, time: 1.1 });
  render(engine, 1, { from: RATE + 1024 - (RATE % 1024) });
  assert.equal(engine.voices, 2, 'el de antes se está yendo');
  engine.push({ type: 'release', time: 2.1 });
  render(engine, 5, { from: 96256 + 1024 });
  assert.equal(engine.voices, 0);
});

test('un golpe pasa por su grupo y por su sala; sacarlo antes de que suene lo borra', () => {
  const engine = setup();
  engine.push({ type: 'hit', id: 1, take: 0, time: 0.1, rate: 1, gain: 0.5, chain: 'shaker' });
  engine.push({ type: 'hit', id: 2, take: 0, time: 0.1, rate: 1, gain: 0.5, chain: 'low' });
  engine.push({ type: 'off', id: 2, time: 0 });
  const out = render(engine, 0.5);
  assert.ok(peak(out.shaker[0]) > 0 && peak(out.shakerRoom[0]) > 0);
  assert.equal(peak(out.cajon[0]) + peak(out.cajonRoom[0]), 0);
  assert.ok(peak(out.shaker[1]) > peak(out.shaker[0]), 'el shaker va a la derecha');
});

test('un evento que llega tarde suena por donde ya iría, y no desde el comienzo', () => {
  // El pad no pasa por la sala: así no trae historia y tiene que dar idéntico.
  const pad = { type: 'pad', notes: [[57, 1]], time: 0, length: 3 };
  const late = setup();
  late.push(pad);
  const onTime = setup();
  onTime.push(pad);
  const from = 24576;
  render(onTime, from / RATE);
  const [a] = render(onTime, 0.6, { from }).pad;
  const [b] = render(late, 0.6, { from }).pad;
  assert.ok(peak(a) > 0.1);
  for (let i = 2000; i < 24000; i += 97) assert.ok(Math.abs(a[i] - b[i]) < 1e-4, `${i}: ${a[i]} ${b[i]}`);
});

test('nunca más de 64 a la vez: se va la más débil, sin chasquido', () => {
  const engine = setup();
  for (let i = 0; i < 70; i++) engine.push(note({ id: i, time: 0, length: 2, strength: i === 3 ? 0.001 : 0.02 + i / 5000 }));
  render(engine, 0.2);
  assert.ok(engine.voices <= 64, `${engine.voices}`);
});

test('lo que todavía no empezó no le saca lugar a nada: un acorde larguísimo suena entero', () => {
  const engine = setup();
  for (let i = 0; i < 150; i++) engine.push(note({ id: i, time: 0.1 + i * 0.1, length: 0.1, strength: 0.05 }));
  render(engine, 0.05);
  assert.equal(engine.voices, 150);
});

test('una nota sin fuerza no rompe la cuenta', () => {
  const engine = setup();
  engine.push(note({ time: 0, length: 0.1, strength: 0 }));
  engine.push(note({ id: 2, time: 0.2 }));
  const [left] = render(engine, 1.2).music;
  assert.ok(left.every(Number.isFinite) && peak(left) > 0.01);
});

test('un evento que llega tarde entra sin chasquido', () => {
  const engine = setup();
  render(engine, 1);
  engine.push({ type: 'pad', notes: [[57, 1]], time: -3, length: 8 });
  const [left] = render(engine, 0.5, { from: 48128 }).pad;
  assert.ok(peak(left) > 0.1 && Math.max(Math.abs(left[0]), jump(left, 0, 400)) <= jump(left, 5000, 20000) * 1.5);
});

test('el pedal del órgano crece, y `reset` deja todo en silencio', () => {
  const engine = setup();
  engine.push({ type: 'swell', from: 0, to: 1, time: 0, length: 2 });
  engine.push({ type: 'organ', id: 1, midi: 57, time: 0, length: 3, strength: 0.5 });
  const [left] = render(engine, 2.5).music;
  assert.ok(peak(left, RATE * 2.1, RATE * 2.4) > 3 * peak(left, RATE * 0.1, RATE * 0.3));
  engine.reset();
  const after = render(engine, 0.5, { from: 122880 });
  for (const stem of STEMS) assert.equal(peak(after[stem][0]), 0, stem);
});

test('una nota sin su grabación no rompe nada', () => {
  const engine = createEngine(RATE);
  engine.push(note());
  engine.push({ type: 'hit', id: 1, take: 9, time: 0, rate: 1, gain: 1, chain: 'low' });
  assert.equal(peak(render(engine, 0.3).music[0]), 0);
});
