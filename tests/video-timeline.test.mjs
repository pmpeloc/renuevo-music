import assert from 'node:assert/strict';
import test from 'node:test';
import { beatsIn, cuesOf, secondsAt, startOf } from '../src/lib/sing/video/timeline.ts';

const chord = { root: 0, steps: [0, 4, 7], bass: 0 };
const bar = (more = {}) => ({ chord, beats: 4, entries: [], ...more });
// El segundo compás del video dura más: un grupo en vivo no va parejo.
const grid = [10, 12, 15, 17];
const arrangement = {
  signature: '', lines: [{ text: 'uno', part: 'Verso' }, { text: 'dos', part: null }],
  bars: [bar({ entries: [{ line: 0, beat: 0 }], sung: [{ line: 0, index: 0, beat: 1, length: 1 }] }), bar({ entries: [{ line: 1, beat: 2 }], shown: [{ line: 1, index: 0, beat: 2, length: 2 }] }), bar()],
};

test('cada pulso cae donde está en el video, aunque la banda no vaya pareja', () => {
  assert.equal(secondsAt(grid, 0), 10);
  assert.equal(secondsAt(grid, 2), 11);
  assert.equal(secondsAt(grid, 6), 13.5);
  assert.equal(secondsAt(grid, 12), 17);
  assert.equal(secondsAt(grid, 14), 18, 'después del último, sigue como venía');
  assert.equal(secondsAt(grid, -4), 8, 'y antes del primero también');
});

test('la letra y los acordes se pintan en el segundo del video en que suenan', () => {
  const cues = cuesOf(arrangement, grid);
  assert.deepEqual(cues.filter(({ kind }) => kind === 'sung'), [{ kind: 'sung', time: 10.5, line: 0, index: 0, seconds: 0.5 }]);
  assert.deepEqual(cues.filter(({ kind }) => kind === 'chord'), [{ kind: 'chord', time: 13.5, line: 1, index: 0, seconds: 1.5 }]);
  assert.deepEqual(cues.map(({ time }) => time), cues.map(({ time }) => time).toSorted((a, b) => a - b));
});

test('la línea se marca apenas antes de que entre la voz', () => {
  const second = cuesOf(arrangement, grid).find(({ kind, line }) => kind === 'line' && line === 1);
  assert.ok(second.time < 13.5 && second.time > 13);
});

test('al elegir una parte arranca un compás antes, con la cuenta', () => {
  assert.deepEqual(startOf(arrangement, grid, 1), { at: 11, counts: [{ time: 11.5, n: 3 }, { time: 12, n: 2 }, { time: 12.75, n: 1 }, { time: 13.5, n: null }] });
});

test('desde el comienzo la cuenta va entera, aunque el video empiece justo ahí', () => {
  const { at, counts } = startOf(arrangement, [0.5, 2.5, 4.5], 0);
  assert.equal(at, -1.5);
  assert.deepEqual(counts.map(({ n }) => n), [3, 2, 1, null]);
});

test('si al video le falta el principio de la introducción, se cuenta para el primer compás que se escucha', () => {
  const { at, counts } = startOf(arrangement, [-3, -1, 1, 3], 0);
  assert.equal(at, -1);
  assert.equal(counts.at(-1).time, 1);
});

test('desde otra línea nunca arranca antes del comienzo del video', () => {
  assert.equal(startOf(arrangement, [-2.5, -0.5, 1.5], 1).at, 0);
});

test('el metrónomo: la cuenta, y después cada pulso con el primero de cada compás más fuerte', () => {
  const beats = beatsIn(arrangement, grid, 0);
  assert.deepEqual(beats.filter(({ counting }) => counting).map(({ time, accent }) => [time, accent]), [[8, 'strong'], [8.5, 'weak'], [9, 'weak'], [9.5, 'weak']]);
  const rest = beats.filter(({ counting }) => !counting);
  assert.deepEqual(rest.map(({ time }) => time), [10, 10.5, 11, 11.5, 12, 12.75, 13.5, 14.25], 'el último acorde queda solo');
  assert.deepEqual(rest.map(({ accent }) => accent === 'strong'), [true, false, false, false, true, false, false, false]);
});

test('desde otra línea no hay cuenta con metrónomo: suena solo si está elegido para toda la canción', () => {
  assert.equal(beatsIn(arrangement, grid, 1).some(({ counting }) => counting), false);
});

test('la huella cambia con lo que corre los tiempos, y no con lo que solo cambia cómo suena', async () => {
  const { printOf } = await import('../src/lib/sing/video/timeline.ts');
  const line = (...chords) => chords.map((chord) => ({ chord, text: 'la' }));
  const chart = { sections: [{ id: 'a', title: 'A', lines: [line('C', 'G')] }, { id: 'b', title: 'B', lines: [line('Am', 'F')] }], route: [] };
  const signature = 'C\nG\nAm\nF';
  const print = (route, timing) => printOf(chart, route, timing && { signature, beats: {}, ...timing });
  const base = print(['a', 'b'], {});
  assert.match(base, /^\w{6,}$/);
  assert.equal(print(['a', 'b'], { beats: { 1: 4 }, rhythm: 'medio', quick: true, feel: 'drive' }), base);
  for (const other of [print(['b', 'a'], {}), print(['a', 'b', 'b'], {}), print(['a', 'b'], { beats: { 0: 8, 1: 4 } }), print(['a', 'b'], { beats: { 0: 6, 1: 2 } }), print(['a', 'b'], { meter: 6 }), print(['a', 'b'], { half: [2] })]) assert.notEqual(other, base);
});
