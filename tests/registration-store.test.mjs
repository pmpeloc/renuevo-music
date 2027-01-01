import assert from 'node:assert/strict';
import test from 'node:test';

process.env.NEXT_PUBLIC_SUPABASE_URL ??= 'https://ejemplo.supabase.co';
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??= 'clave-de-prueba';
const { confirmPush, loadFacts, unconfirmPush } = await import('../src/lib/registrationStore.ts');

const BODY = '[Verso]\n[C]Canto una [G]letra [Am]inventada [F]hoy\n[C]Canto una [G]letra [Am]inventada [F]hoy\n';
const TABLES = {
  push_subscriptions: [{ id: 's' }],
  service_members: [{ role: 'coro' }, { role: 'director_alabanzas' }],
  service_songs: [
    { song_id: 'a', song: { title: 'Una' } },
    { song_id: 'a', song: { title: 'Una' } },
    { song_id: 'b', song: { title: 'Dos' } },
    { song_id: 'c', song: { title: 'Tres' } },
  ],
  song_charts: [
    { song_id: 'a', body: BODY, original_key: 'C' },
    { song_id: 'b', body: '[Verso]\nSin acordes todavía\n', original_key: 'C' },
    { song_id: 'c', body: BODY, original_key: 'C' },
  ],
  key_attempts: [{ song_id: 'a', clear: true, real_key: null }, { song_id: 'c', clear: null, real_key: null }],
  song_melodies: [{ song_id: 'a' }],
};

/** Una base de mentira: responde lo de cada tabla y anota los filtros. */
function base(tables = TABLES, broken = null) {
  const asked = [];
  return {
    asked,
    from(name) {
      const answer = { data: tables[name] ?? [], error: name === broken ? { message: 'sin red' } : null };
      const query = { then: (ok, no) => Promise.resolve(answer).then(ok, no) };
      for (const method of ['select', 'eq', 'gte', 'in', 'limit', 'update']) query[method] = (...args) => (asked.push([name, method, ...args]), query);
      return query;
    },
  };
}
const ana = { id: 'ana', duties: null };

test('junta las veces, si se puede cantar, si la cantó y si hay melodía', async () => {
  const { songs, subscribed, roles } = await loadFacts(ana, '2027-01-02', base());
  assert.deepEqual([subscribed, roles], [true, ['coro', 'director_alabanzas']]);
  const by = Object.fromEntries(songs.map(({ id, ...song }) => [id, song]));
  assert.deepEqual(by.a, { title: 'Una', times: 2, singable: true, sung: true, unsure: false, melody: true });
  assert.deepEqual(by.b, { title: 'Dos', times: 1, singable: false, sung: false, unsure: false, melody: false });
  assert.deepEqual(by.c, { title: 'Tres', times: 1, singable: true, sung: true, unsure: true, melody: false });
});

test('si un intento salió dudoso ya cumplió, y ningún intento posterior se lo saca', async () => {
  const of = async (key_attempts) => (await loadFacts(ana, '2027-01-02', base({ ...TABLES, key_attempts }))).songs.find((s) => s.id === 'c').unsure;
  const [clear, doubt] = [{ song_id: 'c', clear: true }, { song_id: 'c', clear: false }];
  assert.equal(await of([clear]), false);
  assert.equal(await of([clear, doubt]), true);
  assert.equal(await of([doubt, clear]), true);
});

test('guardar la melodía cuenta como cantada, aunque el intento no se haya podido anotar', async () => {
  const of = async (updated_by) =>
    (await loadFacts(ana, '2027-01-02', base({ ...TABLES, key_attempts: [], song_melodies: [{ song_id: 'a', updated_by }] }))).songs.find((s) => s.id === 'a').sung;
  assert.equal(await of('ana'), true);
  assert.equal(await of('beto'), false);
});

test('pide lo propio: sus intentos cantados y sus roles de los últimos 90 días', async () => {
  const db = base();
  await loadFacts(ana, '2027-01-02', db);
  const has = (...call) => assert.ok(db.asked.some((asked) => JSON.stringify(asked) === JSON.stringify(call)), call.join(' '));
  has('key_attempts', 'eq', 'profile_id', 'ana');
  // Con que haya salido un tono ya cantó: probarlo después con el piano es aparte.
  has('key_attempts', 'in', 'status', ['listened', 'sung']);
  has('service_songs', 'eq', 'profile_id', 'ana');
  has('service_members', 'gte', 'service.date', '2026-10-04');
});

test('si algo no se pudo leer, falla: no inventa que falta ni que está', async () => {
  for (const name of Object.keys(TABLES)) await assert.rejects(loadFacts(ana, '2027-01-02', base(TABLES, name)), /sin red/, name);
});

test('confirmar guarda cuándo le llegó', async () => {
  const db = base();
  assert.equal(await confirmPush('ana', db), true);
  const [name, , row] = db.asked[0];
  assert.equal(name, 'profiles');
  assert.ok(Date.parse(row.push_confirmed_at) > 0);
  assert.equal(await confirmPush('ana', base(TABLES, 'profiles')), false);
});

test('al activarlos de nuevo, hay que volver a confirmar', async () => {
  const db = base();
  assert.equal(await unconfirmPush('ana', db), true);
  assert.deepEqual(db.asked[0], ['profiles', 'update', { push_confirmed_at: null }]);
});
