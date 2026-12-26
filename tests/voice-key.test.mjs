import assert from 'node:assert/strict';
import test from 'node:test';

import { isMinor, shiftKey } from '../src/lib/chords.ts';
import { ANALYSIS_VERSION, pitches, readKey } from '../src/lib/voice/key.ts';
import { listen } from '../src/lib/voice/notes.ts';
import { sing } from './helpers/sing.mjs';

// Melodías inventadas para esta prueba, con forma de estrofa y coro. [nota, tiempos]; `null` es respirar.
// Escritas en C o en Am, y todas terminan en la tónica.
const R = [null, 1];
const TUNES = {
  'mayor tranquila': { key: 'C', chords: ['C', 'F', 'G', 'C', 'Am', 'F', 'G', 'C'], notes: [
    [52, 1], [52, 1], [53, 1], [55, 2], [52, 1], [50, 1], [48, 2], R,
    [50, 1], [52, 1], [53, 1], [52, 1], [50, 1], [47, 1], [50, 2], R,
    [55, 1], [57, 1], [60, 2], [59, 1], [57, 1], [55, 2], R,
    [53, 1], [57, 1], [55, 1], [52, 1], [50, 1], [47, 1], [48, 3],
  ] },
  'mayor movida': { key: 'C', chords: ['C', 'G', 'Am', 'F'], notes: [
    [43, 1], [48, 1], [48, 1], [50, 1], [52, 2], [50, 1], [48, 1], [45, 1], [43, 2], R,
    [43, 1], [48, 1], [50, 1], [52, 1], [53, 1], [52, 1], [50, 2], R,
    [55, 2], [52, 1], [53, 1], [55, 1], [57, 2], [55, 1], [52, 2], R,
    [53, 1], [52, 1], [50, 1], [48, 1], [47, 1], [50, 1], [48, 3],
  ] },
  'menor tranquila': { key: 'Am', chords: ['Am', 'F', 'C', 'G', 'Am', 'Dm', 'Em', 'Am'], notes: [
    [45, 1], [47, 1], [48, 2], [47, 1], [45, 1], [43, 1], [45, 2], R,
    [48, 1], [50, 1], [52, 2], [50, 1], [48, 1], [47, 2], R,
    [52, 1], [52, 1], [53, 2], [52, 1], [50, 1], [48, 1], [52, 2], R,
    [50, 1], [48, 1], [47, 1], [45, 1], [43, 1], [47, 1], [45, 3],
  ] },
  'menor movida': { key: 'Am', chords: ['Am', 'G', 'F', 'Em'], notes: [
    [52, 1], [57, 2], [55, 1], [57, 1], [52, 2], [50, 1], [52, 2], R,
    [48, 1], [50, 1], [52, 1], [53, 1], [52, 1], [50, 1], [47, 2], R,
    [57, 1], [59, 1], [60, 2], [59, 1], [57, 1], [55, 1], [57, 2], R,
    [53, 1], [52, 1], [50, 1], [48, 1], [47, 1], [48, 1], [45, 3],
  ] },
};

const RATE = 24000; // la mitad de lo que graba un celular: da lo mismo y tarda menos
const BEAT = 0.3;
const at = (notes, shift) => notes.map(([midi, beats]) => [midi === null ? null : midi + shift, beats * BEAT]);
const position = (reading, key) => reading.options.findIndex((option) => option.key === key);

/** Cada melodía en los 12 tonos: siempre entre las opciones, y primera en 9 de cada 10. */
function everywhere(options, check = () => {}) {
  let first = 0;
  let total = 0;
  for (const [name, tune] of Object.entries(TUNES)) {
    for (let shift = -3; shift < 9; shift++) {
      const key = shiftKey(tune.key, shift);
      const take = listen(sing(at(tune.notes, shift), { sampleRate: RATE, ...options }), RATE);
      const reading = readKey(take);
      assert.ok(reading.ok, `${name} en ${key}: ${reading.reason}`);
      assert.ok(position(reading, key) >= 0, `${name} en ${key}: ${JSON.stringify(reading.options)}`);
      assert.ok(!reading.clear || position(reading, key) === 0, `${name} en ${key}: dio por seguro otro`);
      const midis = tune.notes.map(([midi]) => midi).filter((midi) => midi !== null);
      assert.equal(reading.low, Math.min(...midis) + shift);
      assert.equal(reading.high, Math.max(...midis) + shift);
      total++;
      if (position(reading, key) === 0) first++;
      check({ take, reading, key, tune, shift });
    }
  }
  assert.ok(first >= total * 0.9, `primero en ${first} de ${total}`);
}

test('acierta el tono en los 12, y los acordes cargados nunca le bajan el puntaje', () => {
  everywhere({}, ({ take, reading, key, tune }) => {
    const scores = reading.options.map((option) => option.score);
    assert.deepEqual(scores, [...scores].sort((a, b) => b - a));
    assert.ok(scores.every((score) => score >= 0 && score <= 1));
    assert.ok(scores.length <= 3);

    const before = reading.options[position(reading, key)].score;
    // Los acordes están escritos en otro tono que el que cantó, como pasa siempre.
    for (const chords of [tune.chords, [], ['lo que sea']]) {
      const hinted = readKey(take, { original: tune.key, chords });
      assert.ok(hinted.options.every((option) => isMinor(option.key) === isMinor(tune.key)));
      assert.ok(hinted.options[position(hinted, key)].score >= before - 1e-9, `${key} con ${chords}`);
    }
  });
});

test('acierta igual cantado 40 centésimas arriba', () => everywhere({ cents: 40 }));

test('acierta igual con vibrato', () => everywhere({ vibrato: 0.4 }));

/** Un `Take` a mano: `readKey` no necesita el audio. */
function take(midis, { duration = 0.5, tuning = 0, drift = 0 } = {}) {
  const notes = midis.map((midi, i) => ({ midi: midi + tuning, start: i * (duration + 0.05), duration }));
  return { notes, voiced: midis.length * duration, tuning, drift };
}
const flat = (tune) => tune.notes.flatMap(([midi]) => (midi === null ? [] : [midi]));

test('con acordes en mayor, ninguna opción es menor aunque la melodía lo sea', () => {
  const reading = readKey(take(flat(TUNES['menor tranquila'])), { original: 'G', chords: ['G', 'D', 'Em', 'C'] });
  assert.ok(reading.options.every((option) => !isMinor(option.key)));
});

test('«el más probable» sale cuando la melodía no deja dudas', () => {
  const tune = [...flat(TUNES['mayor movida']), ...flat(TUNES['mayor movida'])];
  const reading = readKey(take(tune));
  assert.equal(reading.options[0].key, 'C');
  assert.equal(reading.clear, true);
});

test('no se da por seguro lo dudoso', () => {
  const sure = [...flat(TUNES['mayor movida']), ...flat(TUNES['mayor movida'])];
  const cases = {
    'tres notas que sirven para dos tonos': Array.from({ length: 30 }, (_, i) => [55, 57, 59, 57][i % 4]),
    'tres notas, y termina en una que parece la tónica': [...Array.from({ length: 30 }, (_, i) => [55, 57, 59, 57][i % 4]), 55],
    'la mitad en un tono y la mitad en otro': [...sure.map((midi) => midi + 5), ...sure],
    'la mitad un semitono arriba': [...sure, ...sure.map((midi) => midi + 1)],
    'todas las notas por igual': Array.from({ length: 48 }, (_, i) => 48 + ((i * 7) % 12)),
    'habla: alturas que no caen en ninguna tecla': Array.from({ length: 60 }, (_, i) => 50 + ((i * 2.37) % 7)),
  };
  for (const [name, midis] of Object.entries(cases)) {
    const reading = readKey(take(midis));
    assert.equal(reading.ok, true, name);
    assert.equal(reading.clear, false, `${name}: ${JSON.stringify(reading.options)}`);
  }
  // Justo en el medio de dos tonos: el nombre podría ser cualquiera de los dos.
  assert.equal(readKey(take(sure, { tuning: 0.47 })).clear, false);
});

test('cada motivo por el que no se puede', () => {
  const tune = flat(TUNES['mayor movida']);
  assert.deepEqual(readKey(take([])), { ok: false, reason: 'quiet' });
  assert.deepEqual(readKey(take([60, 62, 64, 60])), { ok: false, reason: 'quiet' });
  assert.deepEqual(readKey(take(tune.slice(0, 12))), { ok: false, reason: 'short' });
  assert.deepEqual(readKey(take(tune, { drift: 0.8 })), { ok: false, reason: 'drift' });
  assert.deepEqual(readKey(take(tune, { drift: -0.8 })), { ok: false, reason: 'drift' });
  assert.equal(readKey(take(tune, { drift: 0.5 })).ok, true);
});

test('un corrimiento chico no confunde el tono', () => {
  const tune = TUNES['mayor movida'];
  const reading = readKey(listen(sing(at(tune.notes, 2), { sampleRate: RATE, drift: 0.6 }), RATE));
  assert.equal(reading.options[0].key, 'D');
});

test('un grito o un error suelto no cambian la nota más aguda ni la más grave', () => {
  const calm = take(flat(TUNES['mayor movida']));
  const last = calm.notes.at(-1);
  calm.notes.push({ midi: 79, start: last.start + 0.6, duration: 0.2 }, { midi: 33, start: last.start + 0.9, duration: 0.25 });
  const { low, high } = readKey(calm);
  assert.deepEqual([low, high], [43, 57]);
  calm.notes.push({ midi: 79, start: last.start + 1.5, duration: 0.1 });
  assert.equal(readKey(calm).high, 79);
});

test('un intento guardado con dos decimales da lo mismo', () => {
  const heard = listen(sing(at(TUNES['menor movida'].notes, 1), { sampleRate: RATE, cents: 15 }), RATE);
  const saved = JSON.parse(JSON.stringify(heard, (_, value) => (typeof value === 'number' ? Math.round(value * 100) / 100 : value)));
  const [before, after] = [readKey(heard), readKey(saved)];
  assert.deepEqual(after.options.map((option) => option.key), before.options.map((option) => option.key));
  assert.equal(after.clear, before.clear);
  assert.match(ANALYSIS_VERSION, /^\d+$/);
});

test('la afinación general se descuenta antes de contar las notas', () => {
  const tune = flat(TUNES['mayor movida']);
  const wobble = (note, i) => ({ ...note, midi: note.midi + (i % 2 ? 0.15 : -0.15) });
  const even = take(tune);
  even.notes = even.notes.map(wobble);
  const high = take(tune, { tuning: 0.4 });
  high.notes = high.notes.map(wobble).map((note) => ({ ...note, midi: note.midi + 0.4 }));
  const [a, b] = [readKey(even), readKey(high)];
  assert.deepEqual([b.low, b.high, b.options[0].key], [a.low, a.high, a.options[0].key]);
});

test('la melodía para guardar: cuánto dura cada nota, sin los gritos sueltos ni la desafinación', () => {
  const tune = take([60, 60, 62, 64, 64, 64, 60, 62, 64, 65, 64, 62, 60, 60, 62, 64, 60], { tuning: 0.3 });
  tune.notes = tune.notes.map((note) => ({ ...note, midi: note.midi + 0.3 }));
  const held = pitches(tune);
  assert.deepEqual(held.map(([midi]) => midi), [60, 62, 64, 65]);
  const total = tune.notes.reduce((sum, { duration }) => sum + duration, 0);
  assert.ok(Math.abs(held.reduce((sum, [, seconds]) => sum + seconds, 0) - total) < 0.3);
  const last = tune.notes.at(-1);
  tune.notes.push({ midi: 84, start: last.start + 1, duration: 0.1 });
  assert.deepEqual(pitches(tune).map(([midi]) => midi), [60, 62, 64, 65]);
  assert.deepEqual(pitches(take([])), []);
});
