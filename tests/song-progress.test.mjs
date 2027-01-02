import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { clockText, courseOf, fractionAt, guessAt, heightsOf, partAt } from '../src/lib/sing/progress.ts';

const bar = (entries = [], beats = 4) => ({ chord: {}, beats, entries: entries.map((line) => ({ line, beat: 0 })) });
/** Cuatro compases: intro, verso en el segundo, coro en el cuarto. */
const song = { bars: [bar([0]), bar([1]), bar(), bar([2])], lines: [{}, {}, {}], signature: '' };
const track = { grid: [10, 12, 14, 16, 18], seconds: 20 };

test('con el video va en sus segundos: desde donde empieza la canción hasta donde termina', () => {
  assert.deepEqual(courseOf(song, track, 60), { from: 10, to: 20, lines: [10, 12, 16] });
});

test('si al video le falta el comienzo, arranca en cero', () => {
  assert.equal(courseOf(song, { ...track, grid: [-2, 0, 2, 4, 6] }, 60).from, 0);
});

test('sin el video se cuenta por los pulsos; en 6/8 el pulso es la corchea', () => {
  assert.deepEqual(courseOf(song, null, 60), { from: 0, to: 16, lines: [0, 4, 12] });
  assert.equal(courseOf({ ...song, meter: 6 }, null, 60).to, 8);
});

test('cuánto va, siempre entre nada y todo', () => {
  const course = courseOf(song, track, 60);
  assert.deepEqual([0, 10, 15, 20, 30].map((at) => fractionAt(course, at)), [0, 0, 0.5, 1, 1]);
});

test('con el teclado avanza desde el renglón, sin pasarse al siguiente', () => {
  const course = courseOf(song, null, 60);
  assert.equal(guessAt(course, 1, 3), 7);
  assert.equal(guessAt(course, 1, 30), 12);
  assert.equal(guessAt(course, 2, 30), 16);
  // Todavía no empezó.
  assert.equal(guessAt(courseOf(song, track, 60), null, 0), 10);
});

test('la onda es la del pedazo que se toca, y lo más fuerte llega arriba', () => {
  // Diez segundos hablados, fuertes, que no son de la canción.
  const wave = [...Array(10).fill(100), ...Array(5).fill(20), ...Array(5).fill(40)];
  assert.deepEqual(heightsOf(wave, courseOf(song, track, 60), 2), [0.5, 1]);
  assert.equal(heightsOf(wave, courseOf(song, track, 60), 120).length, 120);
});

test('el silencio se ve como un punto, no como un hueco', () => {
  for (const height of heightsOf(Array(20).fill(0), courseOf(song, track, 60), 4)) assert.ok(height > 0 && height < 0.1);
});

test('tocar la barra lleva al comienzo de esa parte', () => {
  const course = courseOf(song, track, 60);
  const lines = [0, 1, 2];
  assert.deepEqual([0, 0.19, 0.2, 0.5, 0.6, 1].map((x) => partAt(course, lines, x)), [0, 0, 1, 1, 2, 2]);
});

test('el tiempo se lee como en un reproductor', () => {
  assert.deepEqual([0, 9.9, 65, 600, -1].map(clockText), ['0:00', '0:09', '1:05', '10:00', '0:00']);
});

const read = (path) => readFileSync(path, 'utf8');
const sql = read('supabase/migrations/20270102210000_song_stems_wave.sql').replace(/--.*$/gm, '');

test('la onda se guarda con las pistas, y la tabla sigue igual en lo demás', () => {
  assert.match(sql, /alter table public\.song_stems\s+add column if not exists wave jsonb check \(jsonb_typeof\(wave\) = 'array'\);/);
  assert.doesNotMatch(sql, /\bdrop\b|\bgrant\b|\bpolicy\b|\bdelete\b/i);
  assert.match(read('supabase/schema.sql'), /wave\s+jsonb check \(jsonb_typeof\(wave\) = 'array'\)/);
});

test('está donde se toca y donde se sigue; quien sigue solo mira', () => {
  const screen = read('src/components/sing/SingScreen.tsx');
  const follow = read('src/components/sing/FollowScreen.tsx');
  assert.match(screen, /<SongProgress [\s\S]*?onGo=/);
  assert.doesNotMatch(follow.match(/<SongProgress [\s\S]*?\/>/)[0], /onGo/);
});
