import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { loadCharts } from '../src/lib/chartStore.ts';
import { keepService } from '../src/lib/keepService.ts';
import { readSnapshot, saveSnapshot } from '../src/lib/serviceCache.ts';

const read = (file) => readFileSync(file, 'utf8');

/** Con `room`, entran esa cantidad de caracteres y después falla, como un teléfono lleno. */
function fakeStorage(room = Infinity) {
  const data = new Map();
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem(key, value) {
      const others = [...data].reduce((sum, [name, text]) => sum + (name === key ? 0 : text.length), 0);
      if (others + value.length > room) throw new Error('QuotaExceededError');
      data.set(key, value);
    },
    removeItem: (key) => void data.delete(key),
  };
}

const song = (id, rev, key) => ({ id, song_id: 'luz', order_index: 0, rev, key, song: { id: 'luz', title: 'Luz de mi camino' } });
const chart = (song_id, version = 1) => ({ song_id, version, body: '[G]Luz de mi camino', original_key: 'G' });
const snapshot = (songs, more = {}) => ({
  songs,
  members: [{ profile_id: 'caro', role: 'director' }],
  names: { caro: 'Caro' },
  charts: [chart('luz')],
  ...more,
});
const ids = (storage) => [...Array(12).keys()].filter((n) => readSnapshot(`s${n}`, storage));

test('lo guardado se lee igual, con la revisión de cada canción', () => {
  const storage = fakeStorage();
  const saved = snapshot([song('a', 7, 'A'), song('b', 2, 'G')]);
  saveSnapshot('s1', saved, storage);
  assert.deepEqual(readSnapshot('s1', storage), saved);
  assert.equal(readSnapshot('otro', storage), null);
});

test('quedan los últimos 8 servicios; volver a abrir uno lo salva', () => {
  const storage = fakeStorage();
  for (let n = 0; n < 8; n++) saveSnapshot(`s${n}`, snapshot([]), storage);
  saveSnapshot('s0', snapshot([]), storage);
  saveSnapshot('s8', snapshot([]), storage);
  saveSnapshot('s9', snapshot([]), storage);
  assert.deepEqual(ids(storage), [0, 3, 4, 5, 6, 7, 8, 9]);
});

test('sin lugar, borra los más viejos hasta que entra', () => {
  const size = JSON.stringify(snapshot([])).length;
  const storage = fakeStorage(size * 3 + 60);
  for (let n = 0; n < 5; n++) saveSnapshot(`s${n}`, snapshot([]), storage);
  assert.deepEqual(ids(storage), [2, 3, 4]);
});

test('si no entra ni solo, o el teléfono no deja guardar, no rompe nada', () => {
  const full = fakeStorage(10);
  assert.doesNotThrow(() => saveSnapshot('s1', snapshot([]), full));
  assert.equal(readSnapshot('s1', full), null);
  const denied = {
    getItem() { throw new Error('SecurityError'); },
    setItem() { throw new Error('SecurityError'); },
    removeItem() { throw new Error('SecurityError'); },
  };
  assert.doesNotThrow(() => saveSnapshot('s1', snapshot([]), denied));
  assert.equal(readSnapshot('s1', denied), null);
});

test('algo roto o con otra forma es como no tener nada', () => {
  const storage = fakeStorage();
  saveSnapshot('s1', snapshot([]), storage);
  const [key] = [...storage.data].find(([, value]) => value.includes('members'));
  for (const bad of ['{roto', 'null', '[]', '{"songs":{}}', '{"songs":[],"members":[],"names":{}}']) {
    storage.data.set(key, bad);
    assert.equal(readSnapshot('s1', storage), null, bad);
  }
});

test('una lectura vieja no pisa el tono más nuevo que ya se había guardado', () => {
  const storage = fakeStorage();
  saveSnapshot('s1', snapshot([song('a', 5, 'A')]), storage);
  saveSnapshot('s1', snapshot([song('a', 4, 'G'), song('b', 1, 'D')]), storage);
  assert.deepEqual(readSnapshot('s1', storage).songs.map(({ id, key }) => [id, key]), [['a', 'A'], ['b', 'D']]);
  // Las que sacaron de la lista no vuelven.
  saveSnapshot('s1', snapshot([song('b', 1, 'D')]), storage);
  assert.deepEqual(readSnapshot('s1', storage).songs.map(({ id }) => id), ['b']);
});

// ── Bajar los acordes ──────────────────────────────────────────────────────

/** Cliente que devuelve filas fijas y anota qué se pidió. */
function fakeClient(tables) {
  const calls = [];
  const from = (table) => {
    const call = { table };
    calls.push(call);
    const query = {
      select: (columns) => ((call.columns = columns), query),
      in: (column, values) => ((call.values = values), query),
      eq: (column, value) => ((call.eq = value), query),
      then: (resolve, reject) => {
        const rows = tables[table];
        const result = rows instanceof Error
          ? { data: null, error: rows }
          : { data: rows.filter((row) => !call.values || call.values.includes(row.song_id)), error: null };
        return Promise.resolve(result).then(resolve, reject);
      },
    };
    return query;
  };
  return { from, calls };
}

test('de los acordes que ya se tienen, solo se bajan los que cambiaron', async () => {
  const client = fakeClient({ song_charts: [chart('luz', 2), chart('paz', 1), chart('voz', 1)] });
  const known = new Map([['luz', chart('luz', 1)], ['paz', chart('paz', 1)], ['fin', chart('fin', 1)]]);
  const charts = await loadCharts(['luz', 'paz', 'voz', 'fin'], known, client);
  assert.deepEqual([...charts].map(([id, { version }]) => [id, version]).sort(), [['luz', 2], ['paz', 1], ['voz', 1]]);
  assert.equal(charts.get('paz'), known.get('paz'));
  assert.deepEqual(client.calls.map(({ columns, values }) => [columns, values]), [
    ['song_id, version', ['luz', 'paz', 'voz', 'fin']],
    ['*', ['luz', 'voz']],
  ]);
  assert.equal((await loadCharts([], known, client)).size, 0);
  await assert.rejects(loadCharts(['luz'], new Map(), fakeClient({ song_charts: new Error('sin red') })), /acordes/);
});

test('al abrir un servicio quedan guardados las canciones, los acordes, los nombres y los capos', async () => {
  const storage = fakeStorage();
  const client = fakeClient({ song_charts: [chart('luz', 3)], profile_song_capo: [{ song_id: 'luz', capo: 2 }] });
  const service = {
    songs: [{ ...song('a', 1, 'G'), profile: { id: 'caro', photo_url: 'foto' } }],
    members: [{ id: 'm', profile_id: 'caro', role: 'director', profile: { id: 'caro' } }],
    names: { caro: 'Caro' },
  };
  await keepService('s1', 'yo', service, { client, storage });
  const saved = readSnapshot('s1', storage);
  assert.equal(saved.charts[0].version, 3);
  assert.deepEqual(saved.members, [{ profile_id: 'caro', role: 'director' }]);
  assert.equal(saved.songs[0].song.title, 'Luz de mi camino');
  assert.equal('profile' in saved.songs[0], false);
  assert.equal(JSON.parse(storage.getItem('renuevo:capo')).yo.luz.capo, 2);
});

test('si no se pudieron bajar los acordes, no se pierden los que estaban y el tono se guarda igual', async () => {
  const storage = fakeStorage();
  saveSnapshot('s1', snapshot([song('a', 1, 'G')]), storage);
  const client = fakeClient({ song_charts: new Error('sin red'), profile_song_capo: new Error('sin red') });
  await keepService('s1', 'yo', { songs: [song('a', 2, 'A')], members: [], names: {} }, { client, storage });
  const saved = readSnapshot('s1', storage);
  assert.equal(saved.songs[0].key, 'A');
  assert.equal(saved.charts.length, 1);
});

// ── Pantallas ──────────────────────────────────────────────────────────────

test('la pantalla del servicio lo guarda, y /tocar abre desde ahí', () => {
  const page = read('src/app/service/[id]/page.tsx');
  assert.match(page, /keepService\(id, /);
  assert.match(page, /useEffect\(keepPlayPage, \[\]\)/);
  assert.match(read('src/hooks/useLiveService.ts'), /initial: readSnapshot\(serviceId\)\?\.songs/);
  const list = read('src/hooks/usePlayList.ts');
  assert.match(list, /readSnapshot\(serviceId\)/);
  assert.match(list, /saveSnapshot\(serviceId, /);
});
