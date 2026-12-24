import assert from 'node:assert/strict';
import test from 'node:test';
process.env.NEXT_PUBLIC_SUPABASE_URL ??= 'http://localhost';
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??= 'prueba';
const { changeServiceKey, createKeySender } = await import('../src/lib/serviceKey.ts');
const { loadServiceCapos, setServiceCapo } = await import('../src/lib/serviceCapo.ts');
const { loadNextTime } = await import('../src/lib/singStore.ts');

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

test('al servicio le llega el último tono, no cada paso', async () => {
  const sent = [];
  const results = [];
  const sender = createKeySender({ send: async (key) => (sent.push(key), true), onResult: (r) => results.push(r), wait: 20 });
  for (const key of ['Db', 'D', 'Eb', 'E']) sender.change(key);
  await pause(60);
  assert.deepEqual([sent, results], [['E'], [null]]);
});

test('al salir manda lo que falta, una sola vez, y avisa si no se pudo', async () => {
  const sent = [];
  const results = [];
  let answer = async () => true;
  const sender = createKeySender({ send: (key) => (sent.push(key), answer()), onResult: (r) => results.push(r), wait: 20 });
  sender.change('E');
  await sender.flush();
  await pause(40);
  assert.deepEqual(sent, ['E']);
  answer = async () => { throw new Error('sin red'); };
  sender.change('F');
  await sender.flush();
  answer = async () => false;
  sender.change('G');
  await sender.flush();
  assert.deepEqual(results, [null, 'failed', 'gone']);
});

test('cambia esa canción de ese servicio y dice quién fue', async () => {
  const calls = [];
  const client = (data, error = null) => ({ rpc: (...args) => (calls.push(args), { abortSignal: async () => ({ data, error }) }) });
  assert.equal(await changeServiceKey('item', 'E', 'yo', client([{}])), true);
  assert.deepEqual(calls[0], ['change_service_song_key', { p_id: 'item', p_key: 'E', p_profile: 'yo' }]);
  assert.equal(await changeServiceKey('item', 'E', 'yo', client([])), false);
  await assert.rejects(changeServiceKey('item', 'E', 'yo', client(null, new Error('sin red'))));
});

test('el próximo servicio: primero el que dirige esa persona, después el más cercano', async () => {
  const row = (id, profile_id, date, key = 'C') => ({ id, key, profile_id, service: { date } });
  const db = (data) => { const q = new Proxy({}, { get: (_, n) => (n === 'then' ? (ok) => ok({ data, error: null }) : () => q) }); return { from: () => q }; };
  const others = [row('b', 'otra', '2027-01-17'), row('a', 'otra', '2027-01-10', 'G')];
  assert.deepEqual(await loadNextTime('luz', 'yo', '2027-01-09', db(others)), { id: 'a', key: 'G', date: '2027-01-10', mine: false });
  assert.equal((await loadNextTime('luz', 'yo', '2027-01-09', db([...others, row('m', 'yo', '2027-02-01')]))).id, 'm');
  assert.equal(await loadNextTime('luz', 'yo', '2027-01-09', db([])), null);
});

test('el capo en lo que dirige otro arranca vacío y es de cada perfil y servicio', () => {
  let value = null;
  const storage = { getItem: () => value, setItem: (_, next) => { value = next; } };
  assert.deepEqual(loadServiceCapos('yo', storage), {});
  setServiceCapo('yo', 'item', 3, storage);
  setServiceCapo('ana', 'item', 5, storage);
  assert.deepEqual([loadServiceCapos('yo', storage), loadServiceCapos('ana', storage)], [{ item: 3 }, { item: 5 }]);
  value = '{"yo":{"item":99,"x":"2"}}';
  assert.deepEqual(loadServiceCapos('yo', storage), {});
});
