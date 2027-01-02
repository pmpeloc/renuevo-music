import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { shiftKey } from '../src/lib/chords.ts';
import { readKey } from '../src/lib/voice/key.ts';
import { farFrom, lineOf } from '../src/lib/voice/line.ts';

process.env.NEXT_PUBLIC_SUPABASE_URL ??= 'https://ejemplo.supabase.co';
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??= 'clave-de-prueba';
const { loadLine } = await import('../src/lib/lineStore.ts');

// Una melodía inventada en Mi que se apoya en la quinta: por las notas sueltas parece estar en Si.
const PHRASES = [[71, 3], [71, 2], [68, 2], [66, 3], [71, 3], [71, 2], [73, 1], [71, 4], [66, 2], [68, 2], [66, 2], [63, 3], [66, 2], [71, 5]];
const notes = (shift = 0) => {
  let start = 0;
  return [...PHRASES, ...PHRASES].map(([midi, tenths]) => {
    const note = { midi: midi + shift, start, duration: tenths / 10 };
    start += tenths / 10 + 0.05;
    return note;
  });
};
const take = (shift = 0, extra = {}) => ({ notes: notes(shift), tuning: 0, drift: 0, voiced: 12, ...extra });
// La grabación sigue antes y después de la parte que se canta.
const around = [[64, 4], [68, 4], [69, 4], [64, 6]].map(([midi, tenths], i) => ({ midi, start: i, duration: tenths / 10 }));
const LINE = lineOf([...around, ...notes(), ...around], 4);

test('la línea guarda cada nota desde la tónica, con su duración', () => {
  assert.deepEqual(lineOf([{ midi: 64, start: 0, duration: 0.42 }, { midi: 62.96, start: 1, duration: 0.07 }], 4), [0, 4, 110, 1]);
});

test('una melodía que se apoya en la quinta se confundía; con la línea sale el tono, en los 12', () => {
  assert.notEqual(readKey(take()).options[0].key, 'E');
  for (let shift = -6; shift < 6; shift++) {
    const reading = readKey(take(shift), null, LINE);
    assert.equal(reading.options[0].key, shiftKey('E', shift), String(shift));
  }
});

test('la octava y una desafinación pareja no cambian nada', () => {
  assert.equal(readKey(take(-12), null, LINE).options[0].key, 'E');
  const flat = take();
  flat.notes = flat.notes.map((note) => ({ ...note, midi: note.midi - 0.3 }));
  assert.equal(readKey({ ...flat, tuning: -0.3 }, null, LINE).options[0].key, 'E');
});

test('cantado más rápido o más lento que la grabación también sale', () => {
  for (const pace of [0.75, 1.5]) {
    const other = take();
    other.notes = other.notes.map((note) => ({ ...note, start: note.start * pace, duration: note.duration * pace }));
    assert.equal(readKey(other, null, LINE).options[0].key, 'E', String(pace));
  }
});

test('si lo cantado no es esa melodía, no se da por seguro', () => {
  const other = take();
  other.notes = other.notes.map((note, i) => ({ ...note, midi: 60 + ((i * 7) % 11) }));
  assert.equal(readKey(other, null, LINE).clear, false);
});

test('sin línea, o con una rota o muy corta, queda como estaba', () => {
  const plain = readKey(take());
  for (const line of [null, [], [0, 4], [0, 'x', 3], { a: 1 }]) assert.deepEqual(readKey(take(), null, line), plain);
  assert.equal(farFrom(notes(), [0, 4]), null);
});

test('la línea se lee de la base y, si no se puede o tarda, sigue sin ella', async () => {
  const client = (answer) => ({ from: () => ({ select: () => ({ eq: () => ({ maybeSingle: () => answer }) }) }) });
  assert.deepEqual(await loadLine('x', client(Promise.resolve({ data: { line: [0, 4] }, error: null }))), [0, 4]);
  assert.equal(await loadLine('x', client(Promise.resolve({ data: null, error: null }))), null);
  assert.equal(await loadLine('x', client(Promise.resolve({ data: null, error: { message: 'no' } }))), null);
  assert.equal(await loadLine('x', client(Promise.reject(new Error('sin red')))), null);
  assert.equal(await loadLine('x', client(new Promise(() => {})), 20), null);
});

test('la migración solo agrega su tabla, y está igual en schema.sql', () => {
  const plain = (text) => text.replace(/--.*$/gm, '').replace(/\s+/g, ' ').toLowerCase();
  const sql = plain(readFileSync('supabase/migrations/20270102180000_song_voice_lines.sql', 'utf8'));
  assert.doesNotMatch(sql, /\bdrop\b|\btruncate\b|\brename\b|\balter column\b|\bdelete from\b|\bupdate public\b|\binsert into\b|\bcommit\b/);
  for (const [, table] of sql.matchAll(/(?:alter table|create table(?: if not exists)?| on) public\.(\w+)/g)) assert.equal(table, 'song_voice_lines');
  const table = sql.match(/create table if not exists public\.song_voice_lines \(.*?\);/)[0];
  assert.ok(plain(readFileSync('supabase/schema.sql', 'utf8')).includes(table));
});
