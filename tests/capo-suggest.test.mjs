import assert from 'node:assert/strict';
import test from 'node:test';
import { suggestCapo } from '../src/lib/capoSuggest.ts';

const chart = (chords) => ({
  sections: [{ id: 'v', title: 'Verso', lines: [chords.split(' ').map((chord) => ({ chord, text: '' }))] }],
  route: ['v'],
});
// Los acordes de «¿A Quién Iré?», con lo que se repite cada uno.
const times = { G: 12, A: 14, Bm7: 9, 'F#m7': 7, D: 8, Em7: 1, 'F#/A#': 2 };
const quien = chart(Object.entries(times).flatMap(([chord, n]) => Array(n).fill(chord)).join(' '));

test('«¿A Quién Iré?» en E va con capo 4, y cambia con el tono', () => {
  assert.equal(suggestCapo(quien, 'D', 'E'), 4);
  assert.equal(suggestCapo(quien, 'D', 'D'), 2);
  assert.equal(suggestCapo(quien, 'D', 'C'), 0);
});

test('si ya se toca al aire no sugiere capo, y sin acordes no dice nada', () => {
  assert.equal(suggestCapo(chart('G C D Em'), 'G', 'G'), 0);
  assert.equal(suggestCapo(chart('Am G C'), 'Am', 'Bm'), 2);
  assert.equal(suggestCapo(chart('hola'), 'G', 'G'), null);
});

test('nunca sugiere más arriba del traste 7', () => {
  for (const key of ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B']) {
    const capo = suggestCapo(chart('G C D Em'), 'G', key);
    assert.ok(capo >= 0 && capo <= 7, `${key}: ${capo}`);
  }
});
