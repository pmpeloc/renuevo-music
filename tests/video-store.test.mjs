import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

process.env.NEXT_PUBLIC_SUPABASE_URL ??= 'https://ejemplo.supabase.co';
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??= 'clave-de-prueba';
const { loadTrack } = await import('../src/lib/sing/video/store.ts');
const { DEFAULT_MIX } = await import('../src/lib/sing/mix.ts');
const { DEFAULT_CHOICE, levelsOf, loadChoice, saveChoice } = await import('../src/lib/sing/video/choice.ts');

const plain = (text) => text.replace(/--.*$/gm, '').replace(/\s+/g, ' ').trim().toLowerCase();
const sql = plain(readFileSync('supabase/migrations/20270102000000_song_stems.sql', 'utf8'));

test('la migración solo agrega, y desde la app no se puede escribir', () => {
  assert.doesNotMatch(sql, /\bdrop\b|\btruncate\b|\brename\b|\balter column\b|\bdelete from\b|\bupdate public\b|\bcommit\b/);
  assert.match(sql, /grant select on public\.song_stems to anon, authenticated;/);
  assert.match(sql, /values \('pistas', 'pistas', false, /);
  assert.equal(sql.match(/create policy/g).length, 2);
  assert.equal(sql.match(/create policy "\w+" on [\w.]+ for select/g).length, 2);
  assert.ok(plain(readFileSync('supabase/schema.sql', 'utf8')).includes(sql.match(/create table if not exists public\.song_stems \(.*?\);/)[0]));
});

const row = { song_id: 's', path: 's/1.pistas', size: 10, seconds: '300.5', key: 'Bb', signature: 'firma', grid: [1, 2, 3] };
const client = (data, { error = null, url = 'https://x/s?token=1' } = {}) => ({
  asked: [],
  from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data, error }) }) }) }),
  storage: { from(bucket) { return { createSignedUrl: async (path, seconds) => { client.last = { bucket, path, seconds }; return url ? { data: { signedUrl: url } } : { data: null, error: {} }; } }; } },
});

test('trae las pistas de la canción con una dirección que vence', async () => {
  assert.deepEqual(await loadTrack('s', client(row)), { name: 's/1.pistas', url: 'https://x/s?token=1', size: 10, seconds: 300.5, key: 'Bb', signature: 'firma', grid: [1, 2, 3], wave: null });
  assert.deepEqual((await loadTrack('s', client({ ...row, wave: [5, 90] }))).wave, [5, 90]);
  assert.equal((await loadTrack('s', client({ ...row, wave: [5, 'x'] }))).wave, null);
  assert.equal(client.last.bucket, 'pistas');
  assert.ok(client.last.seconds >= 3600);
});

test('sin pistas, o si algo falla, queda la versión de siempre', async () => {
  assert.equal(await loadTrack('s', client(null)), null);
  assert.equal(await loadTrack('s', client(null, { error: { message: 'no existe la tabla' } })), null);
  assert.equal(await loadTrack('s', client(row, { url: null })), null);
  assert.equal(await loadTrack('s', client({ ...row, grid: [1] })), null);
});

const shelf = (saved = {}) => ({ saved, getItem: (key) => saved[key] ?? null, setItem(key, value) { saved[key] = value; } });

test('lo que eligió cada persona se recuerda, y lo dañado vuelve al de fábrica', () => {
  const storage = shelf();
  const choice = { source: 'piano', stems: { ...DEFAULT_CHOICE.stems, bajo: { on: false, level: 3 } }, sides: { ...DEFAULT_CHOICE.sides, bajo: 'both', click: 'right' } };
  saveChoice('ana', choice, storage);
  assert.deepEqual(loadChoice('ana', storage), choice);
  assert.deepEqual(loadChoice('beto', storage), DEFAULT_CHOICE);
  storage.saved['renuevo:banda:ana'] = '{"source":"otra","stems":{"bajo":{"on":"si","level":99},"voz":{"on":false,"level":2}},"sides":{"bajo":"arriba","voz":"both"}}';
  assert.deepEqual(loadChoice('ana', storage), { source: 'video', stems: { ...DEFAULT_CHOICE.stems, voz: { on: false, level: 2 } }, sides: { ...DEFAULT_CHOICE.sides, voz: 'both' } });
  storage.saved['renuevo:banda:ana'] = 'roto';
  assert.deepEqual(loadChoice('ana', storage), DEFAULT_CHOICE);
});

test('de fábrica suena la canción tal cual; apagado es silencio', () => {
  const levels = levelsOf(DEFAULT_CHOICE);
  assert.equal(new Set(Object.keys(DEFAULT_CHOICE.stems).map((name) => levels[name])).size, 1, 'los seis iguales');
  assert.equal(levelsOf({ ...DEFAULT_CHOICE, stems: { ...DEFAULT_CHOICE.stems, voz: { on: false, level: 7 } } }).voz, 0);
});

test('una versión nueva de la app no borra las canciones bajadas', () => {
  const sw = readFileSync('public/sw.js', 'utf8');
  const name = readFileSync('src/lib/sing/video/video.worker.ts', 'utf8').match(/SHELF = '([\w-]+)'/)[1];
  const kept = sw.match(/keys\.filter\(\(k\) => (.*?)\)\.map/)[1];
  assert.match(sw, new RegExp(`STEMS_CACHE = '${name}'`));
  assert.match(kept, /k !== STEMS_CACHE/);
});

test('si la respuesta no llega, la canción se abre igual con el teclado', async () => {
  const stuck = { from: () => ({ select: () => ({ eq: () => ({ maybeSingle: () => new Promise(() => {}) }) }) }) };
  assert.equal(await loadTrack('s', stuck, 20), null);
});

test('de fábrica la voz y el metrónomo salen por la izquierda, y los instrumentos por la derecha', () => {
  assert.deepEqual(levelsOf(DEFAULT_CHOICE).sides, { voz: 'left', bateria: 'right', bajo: 'right', guitarra: 'right', teclado: 'right', otros: 'right', click: 'left' });
});

test('el metrónomo es el mismo que se eligió para el teclado', () => {
  const mix = { ...DEFAULT_MIX, click: 6 };
  assert.deepEqual(levelsOf(DEFAULT_CHOICE, { ...mix, clickStart: true, clickAlways: false }).click, { start: 0.42, always: 0 });
  assert.deepEqual(levelsOf(DEFAULT_CHOICE, { ...mix, clickStart: false, clickAlways: true }).click, { start: 0, always: 0.42 });
});
