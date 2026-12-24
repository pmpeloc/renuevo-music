import assert from 'node:assert/strict';
import test from 'node:test';

import { heldNote, listen, listenInParts, noteName, parseNote, voiceMeter } from '../src/lib/voice/notes.ts';
import { sing, sweep } from './helpers/sing.mjs';

const near = (value, expected, margin, what) =>
  assert.ok(Math.abs(value - expected) < margin, `${what}: ${value}, se esperaba ${expected} ± ${margin}`);

for (const sampleRate of [44100, 48000]) {
  test(`una escala de A2 a C6 da cada nota, a ${sampleRate}`, () => {
    const scale = Array.from({ length: 84 - 45 + 1 }, (_, i) => 45 + i);
    const { notes } = listen(sing(scale.map((midi) => [midi, 0.4]), { sampleRate }), sampleRate);
    assert.equal(notes.length, scale.length);
    notes.forEach((note, i) => {
      near(note.midi, scale[i], 0.3, `nota ${i}`);
      near(note.start, i * 0.4, 0.08, `comienzo ${i}`);
      near(note.duration, 0.4, 0.1, `duración ${i}`);
    });
  });
}

test('una nota repetida con un silencio en el medio son dos', () => {
  const { notes } = listen(sing([[60, 0.5], [null, 0.15], [60, 0.5]]), 48000);
  assert.equal(notes.length, 2);
  for (const note of notes) near(note.midi, 60, 0.3, 'altura');
});

test('una nota con vibrato es una sola', () => {
  for (const midi of [48, 60, 72]) {
    const { notes } = listen(sing([[midi, 3]], { vibrato: 0.5 }), 48000);
    assert.equal(notes.length, 1);
    near(notes[0].midi, midi, 0.3, 'altura');
  }
});

test('dos notas a un semitono y sin silencio son dos', () => {
  const { notes } = listen(sing([[60, 0.3], [61, 0.3], [60, 0.3]]), 48000);
  assert.deepEqual(notes.map((note) => Math.round(note.midi)), [60, 61, 60]);
});

const TUNE = [60, 62, 64, 65, 67, 65, 64, 62, 60, 64, 67, 72, 67, 64, 62, 60].map((midi) => [midi, 0.5]);

test('la afinación pareja se mide y no toca las notas', () => {
  const take = listen(sing(TUNE, { cents: 40 }), 48000);
  assert.ok(take.tuning > 0.3 && take.tuning < 0.5, `tuning ${take.tuning}`);
  near(take.notes[0].midi, 60.4, 0.1, 'sin corregir');
  near(take.drift, 0, 0.2, 'drift');
  near(listen(sing(TUNE, { cents: -40 }), 48000).tuning, -0.4, 0.1, 'para abajo');
  near(listen(sing(TUNE), 48000).tuning, 0, 0.05, 'afinado');
});

test('correrse de a poco se nota; cantar parejo, no', () => {
  const twice = [...TUNE, ...TUNE];
  assert.ok(listen(sing(twice, { drift: 1 }), 48000).drift > 0.7);
  assert.ok(listen(sing(twice, { drift: -1 }), 48000).drift < -0.7);
  assert.ok(Math.abs(listen(sing(twice), 48000).drift) < 0.2);
  assert.ok(Math.abs(listen(sing(twice, { vibrato: 0.5 }), 48000).drift) < 0.2);
});

test('silencio o ruido solo: ninguna nota', () => {
  for (const samples of [
    new Float32Array(48000 * 5),
    new Float32Array(48000 * 5).fill(0.2), // un micrófono corrido del cero
    sing([[null, 5]], { noise: 0.2 }),
    sing([[null, 5]], { noise: 0.002, seed: 7 }),
    new Float32Array(0),
    new Float32Array(100),
  ]) {
    const take = listen(samples, 48000);
    assert.deepEqual(take.notes, []);
    assert.ok(take.voiced < 0.5);
    assert.equal(take.tuning, 0);
    assert.equal(take.drift, 0);
  }
});

test('voiced cuenta la voz y no los silencios, también con ruido', () => {
  const notes = [[57, 2], [null, 1.5], [62, 2], [null, 1.5], [60, 2]];
  near(listen(sing(notes), 48000).voiced, 6, 0.4, 'limpio');
  near(listen(sing(notes, { noise: 0.05 }), 48000).voiced, 6, 0.4, 'con ruido');
});

test('heldNote: la nota sostenida dos segundos', () => {
  assert.equal(heldNote(sing([[64, 2]]), 48000), 64);
  assert.equal(heldNote(sing([[null, 0.5], [45, 2.5], [null, 0.5]], { vibrato: 0.3 }), 48000), 45);
  assert.equal(heldNote(sing([[64, 1]]), 48000), null);
  assert.equal(heldNote(sing([[64, 1.2], [null, 0.4], [64, 1.2]]), 48000), null);
  assert.equal(heldNote(sing([[64, 1], [66, 1], [64, 1]]), 48000), null);
  assert.equal(heldNote(sweep(55, 67, 4), 48000), null);
  assert.equal(heldNote(sweep(60, 62, 3), 48000), null);
  assert.equal(heldNote(new Float32Array(96000), 48000), null);
});

test('los nombres van y vuelven', () => {
  assert.equal(noteName(45), 'A2');
  assert.equal(noteName(63), 'Eb4');
  assert.equal(noteName(59.7), 'C4');
  for (let midi = 36; midi <= 84; midi++) assert.equal(parseNote(noteName(midi)), midi);
  assert.equal(parseNote('D#4'), 63);
  for (const text of ['H2', '', 'A', 'a2', 'A2 ', 'Am2', '2A']) assert.equal(parseNote(text), null);
});

test('90 segundos se analizan en menos de 5', () => {
  const samples = sing(Array.from({ length: 180 }, (_, i) => [55 + ((i * 7) % 12), 0.5]));
  const start = performance.now();
  listen(samples, 48000);
  assert.ok(performance.now() - start < 5000);
});

test('por partes da lo mismo, y suelta la pantalla en el medio', async () => {
  const samples = sing([...TUNE, ...TUNE], { vibrato: 0.2 });
  let turns = 0;
  const timer = setInterval(() => turns++, 0);
  const take = await listenInParts(samples, 48000);
  clearInterval(timer);
  assert.deepEqual(take, listen(samples, 48000));
  assert.ok(turns >= 2, `${turns} turnos`);
});

test('el medidor en vivo nunca promete más voz de la que después se encuentra', () => {
  for (const [notes, options] of [
    [[...TUNE, [null, 2], ...TUNE], {}],
    [[[null, 1], ...TUNE], { noise: 0.05 }],
    [[[null, 8]], { noise: 0.1 }],
  ]) {
    const samples = sing(notes, options);
    const meter = voiceMeter(48000);
    let live = 0;
    for (let i = 0; i < samples.length; i += 4800) {
      const seconds = meter(samples.subarray(i, i + 4800));
      assert.ok(seconds >= live);
      live = seconds;
    }
    const { voiced } = listen(samples, 48000);
    assert.ok(live <= voiced + 1e-9, `en vivo ${live}, después ${voiced}`);
    assert.ok(live >= voiced * 0.85, `en vivo ${live}, después ${voiced}`);
  }
});
