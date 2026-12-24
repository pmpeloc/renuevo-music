import assert from 'node:assert/strict';
import test from 'node:test';

import { backing, practice } from '../src/lib/voice/backing.ts';
import { random } from './helpers/sing.mjs';

const mod12 = (n) => ((n % 12) + 12) % 12;
/** Las notas de un acorde sin octava, de menor a mayor. */
const pitches = ({ midis }) => [...new Set(midis.map((midi) => mod12(Math.round(midi))))].sort((a, b) => a - b);
const C = [0, 4, 7], Dm = [2, 5, 9], Em = [4, 7, 11], F = [0, 5, 9], G = [2, 7, 11], Am = [0, 4, 9];

// Inventada, en G: [nota, segundos]; `null` es respirar.
const TUNE = [
  [59, 0.5], [59, 0.5], [60, 0.5], [62, 1], [59, 0.5], [57, 0.5], [55, 1], [null, 0.5],
  [57, 0.5], [59, 0.5], [60, 0.5], [59, 0.5], [57, 0.5], [54, 0.5], [57, 1], [null, 0.5],
  [62, 0.5], [64, 0.5], [67, 1], [66, 0.5], [64, 0.5], [62, 1], [null, 0.5],
  [60, 0.5], [64, 0.5], [62, 0.5], [59, 0.5], [57, 0.5], [54, 0.5], [55, 1.5],
];
function timed(tune, shift = 0) {
  let start = 0.3;
  return tune.flatMap(([midi, duration]) => {
    const note = { midi: midi + shift, start, duration };
    start += duration;
    return midi === null ? [] : [note];
  });
}
const endOf = (notes) => Math.max(...notes.map(({ start, duration }) => start + duration));

/** Segundos cantados sobre una nota del acorde que suena. */
function agreement(notes, chords) {
  let seconds = 0;
  for (const note of notes) {
    for (const chord of chords) {
      const shared = Math.min(note.start + note.duration, chord.start + chord.duration) - Math.max(note.start, chord.start);
      if (shared > 0 && pitches(chord).includes(mod12(Math.round(note.midi)))) seconds += shared;
    }
  }
  return seconds;
}

function assertCovers(chords, end) {
  assert.equal(chords[0].start, 0);
  chords.forEach((chord, i) => {
    assert.ok(chord.duration > 0);
    const next = i + 1 < chords.length ? chords[i + 1].start : end;
    assert.ok(Math.abs(chord.start + chord.duration - next) < 1e-9, `hueco o superposición en ${next}`);
  });
}

test('cubre toda la grabación, sin huecos ni superposiciones, en tramos de unos 2 s', () => {
  const next = random(5);
  for (let round = 0; round < 300; round++) {
    let start = next() * 2;
    const notes = Array.from({ length: 1 + Math.floor(next() * 60) }, () => {
      const note = { midi: 45 + next() * 30, start, duration: 0.1 + next() * 1.5 };
      start += note.duration + (next() < 0.2 ? next() * 4 : 0);
      return note;
    });
    const chords = backing(notes, next() < 0.5 ? 'Eb' : 'F#m', 0);
    assertCovers(chords, endOf(notes));
    if (chords.length > 1) assert.ok(chords.every(({ duration }) => duration > 0.6 && duration < 3.4));
  }
});

test('usa solo los acordes básicos del tono, y empieza y termina en la tónica', () => {
  const inC = backing(timed(TUNE, 5), 'C', 0);
  assert.deepEqual(pitches(inC[0]), C);
  assert.deepEqual(pitches(inC.at(-1)), C);
  const major = [C, F, G, Am].map(String);
  assert.ok(inC.every((chord) => major.includes(String(pitches(chord)))));
  assert.ok(new Set(inC.map((chord) => String(pitches(chord)))).size > 1);

  const inAm = backing(timed(TUNE, 2), 'Am', 0);
  assert.deepEqual(pitches(inAm[0]), Am);
  assert.deepEqual(pitches(inAm.at(-1)), Am);
  const minor = [Am, Dm, Em, F].map(String);
  assert.ok(inAm.every((chord) => minor.includes(String(pitches(chord)))));
});

test('cada tramo lleva el acorde que más coincide con lo que cantó', () => {
  // Dos segundos sobre cada acorde: C, F, G, Am, C.
  const notes = [[60, 1], [64, 1], [65, 1], [69, 1], [67, 1], [71, 1], [69, 1], [64, 1], [60, 2]];
  let start = 0;
  const sung = notes.map(([midi, duration]) => ({ midi, start: (start += duration) - duration, duration }));
  assert.deepEqual(backing(sung, 'C', 0).map(pitches), [C, F, G, Am, C]);
});

test('una melodía en G coincide más acompañada en G que en D o en C', () => {
  const notes = timed(TUNE);
  const inG = agreement(notes, backing(notes, 'G', 0));
  assert.ok(inG > agreement(notes, backing(notes, 'D', 0)));
  assert.ok(inG > agreement(notes, backing(notes, 'C', 0)));
});

test('si cantó corrido, los acordes suenan corridos igual', () => {
  const straight = backing(timed(TUNE), 'G', 0);
  for (const tuning of [0.4, -0.4, 0.5]) {
    const shifted = backing(timed(TUNE, tuning), 'G', tuning);
    assert.equal(shifted.length, straight.length);
    shifted.forEach((chord, i) => chord.midis.forEach((midi, j) => assert.ok(Math.abs(midi - straight[i].midis[j] - tuning) < 1e-9)));
  }
});

test('sin notas no hay acordes', () => {
  assert.deepEqual(backing([], 'G', 0), []);
});

test('practicar: una vuelta de 8 acordes de 2 s, con los primeros de la canción, transpuestos', () => {
  const chart = { original: 'G', chords: ['G', 'D/F#', 'Em7', 'C', 'G', 'D', 'Csus4', 'D', 'A', 'B'] };
  const inG = practice('G', chart);
  const inF = practice('F', chart);
  assert.deepEqual(inF.map(({ start, duration }) => [start, duration]), Array.from({ length: 8 }, (_, i) => [i * 2, 2]));
  assert.deepEqual(inG.map(pitches), [G, [2, 6, 9], Em, C, G, [2, 6, 9], [0, 5, 7], [2, 6, 9]]);
  assert.deepEqual(inF.map(pitches), inG.map((chord) => pitches(chord).map((pitch) => mod12(pitch - 2)).sort((a, b) => a - b)));
  // El bajo escrito después de la barra es la nota más grave.
  assert.equal(mod12(Math.min(...inG[1].midis)), 6);
});

test('practicar: lo que no se reconoce se saltea, y con menos de 8 se da otra vuelta', () => {
  const chart = { original: 'C', chords: ['C', 'x2', 'F', '', 'Coro', 'G', 'Am'] };
  assert.deepEqual(practice('C', chart).map(pitches), [C, F, G, Am, C, F, G, Am]);
});

test('practicar: sin 4 acordes que se entiendan, o si son de otro modo, van los comunes del tono', () => {
  const common = [C, G, Am, F, C, G, Am, F];
  assert.deepEqual(practice('C', null).map(pitches), common);
  assert.deepEqual(practice('C', { original: 'G', chords: ['G', 'D', 'C', '???'] }).map(pitches), common);
  assert.deepEqual(practice('C', { original: 'Am', chords: ['Am', 'Dm', 'Em', 'Am'] }).map(pitches), common);
  // En menor: i, VI, III, VII.
  assert.deepEqual(practice('Am', null).map(pitches), [Am, F, C, G, Am, F, C, G]);
});

test('los acordes quedan en una zona que se escucha en un celular y no tapa la voz', () => {
  for (const key of ['C', 'F#', 'B', 'Ebm', 'Abm']) {
    for (const { midis } of practice(key, null)) {
      assert.ok(Math.min(...midis) >= 40 && Math.max(...midis) <= 63);
    }
  }
});
