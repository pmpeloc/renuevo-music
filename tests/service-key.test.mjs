import assert from 'node:assert/strict';
import test from 'node:test';
process.env.NEXT_PUBLIC_SUPABASE_URL ??= 'http://localhost';
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??= 'prueba';
const { changeServiceKey } = await import('../src/lib/serviceKey.ts');
const { loadServiceCapos, setServiceCapo } = await import('../src/lib/serviceCapo.ts');
const { loadNextTime, loadTimeInService } = await import('../src/lib/singStore.ts');

test('cambia esa canción de ese servicio y dice quién fue', async () => {
  const calls = [];
  const client = (data, error = null) => ({ rpc: (...args) => (calls.push(args), { abortSignal: async () => ({ data, error }) }) });
  assert.equal(await changeServiceKey('item', 'E', 'yo', client([{}])), true);
  assert.deepEqual(calls[0], ['change_service_song_key', { p_id: 'item', p_key: 'E', p_profile: 'yo' }]);
  assert.equal(await changeServiceKey('item', 'E', 'yo', client([])), false);
  await assert.rejects(changeServiceKey('item', 'E', 'yo', client(null, new Error('sin red'))));
});

test('el próximo servicio: primero el que dirige esa persona, después el más cercano', async () => {
  const row = (id, profile_id, date, key = 'C') => ({ id, key, profile_id, service: { id: 's', date, type: 'jueves' } });
  const db = (data) => { const q = new Proxy({}, { get: (_, n) => (n === 'then' ? (ok) => ok({ data, error: null }) : () => q) }); return { from: () => q }; };
  const others = [row('b', 'otra', '2027-01-17'), row('a', 'otra', '2027-01-10', 'G')];
  assert.deepEqual(await loadNextTime('luz', 'yo', '2027-01-09', db(others)), { id: 'a', key: 'G', date: '2027-01-10', mine: false, service: { id: 's', type: 'jueves' } });
  assert.equal((await loadNextTime('luz', 'yo', '2027-01-09', db([...others, row('m', 'yo', '2027-02-01')]))).id, 'm');
  assert.equal(await loadNextTime('luz', 'yo', '2027-01-09', db([])), null);
});

test('la canción en el servicio desde donde se abrió, sin mirar otros servicios ni la fecha', async () => {
  const calls = [];
  const db = (data, error = null) => ({
    from: (table) => {
      calls.push(['from', table]);
      const q = { select: () => q, eq: (...args) => (calls.push(args), q), maybeSingle: async () => ({ data, error }) };
      return q;
    },
  });
  const row = { id: 'item', key: 'G', profile_id: 'yo', service: { id: 's', date: '2026-01-04', type: 'jueves' } };
  assert.deepEqual(await loadTimeInService('item', 'luz', 'yo', db(row)), { id: 'item', key: 'G', date: '2026-01-04', mine: true, service: { id: 's', type: 'jueves' } });
  assert.deepEqual(calls, [['from', 'service_songs'], ['id', 'item'], ['song_id', 'luz']]);
  assert.equal((await loadTimeInService('item', 'luz', 'ana', db(row))).mine, false);
  assert.equal(await loadTimeInService('item', 'luz', 'yo', db(null)), null);
  await assert.rejects(loadTimeInService('item', 'luz', 'yo', db(null, new Error('sin red'))));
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
