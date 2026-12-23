import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createLiveWatch, keyChanges, mergeSongs } from '../src/lib/liveSongs.ts';

const read = (file) => readFileSync(file, 'utf8');
const luz = { id: 'luz', title: 'Luz de mi camino' };
const row = (id, rev, key, more = {}) => ({ id, song_id: 'luz', order_index: 0, rev, key, key_changed_by: null, ...more });
const keys = (songs) => songs.map(({ id, key }) => `${id}:${key}`);

// ── Qué fila vale ──────────────────────────────────────────────────────────

test('gana la revisión más alta, llegue en el orden que llegue', () => {
  const current = [row('a', 5, 'A')];
  assert.deepEqual(keys(mergeSongs(current, [row('a', 4, 'G')], false)), ['a:A']);
  assert.deepEqual(keys(mergeSongs(current, [row('a', 5, 'G')], false)), ['a:A']);
  assert.deepEqual(keys(mergeSongs(current, [row('a', 6, 'B')], false)), ['a:B']);
});

test('una relectura vieja que llega después del aviso no vuelve atrás', () => {
  const noticed = mergeSongs([row('a', 1, 'G')], [row('a', 2, 'A')], false);
  assert.deepEqual(keys(mergeSongs(noticed, [row('a', 1, 'G')], true)), ['a:A']);
});

test('el aviso llega sin la canción ni el perfil: quedan los que ya estaban', () => {
  const profile = { id: 'caro', name: 'Caro' };
  const [merged] = mergeSongs([row('a', 1, 'G', { song: luz, profile })], [row('a', 2, 'A')], false);
  assert.equal(merged.key, 'A');
  assert.equal(merged.song, luz);
  assert.equal(merged.profile, profile);
});

test('la lista completa quita las que faltan y suma las nuevas; un aviso suelto, no', () => {
  const current = [row('a', 1, 'G'), row('b', 1, 'D')];
  assert.deepEqual(keys(mergeSongs(current, [row('b', 1, 'D'), row('c', 0, 'E')], true)), ['b:D', 'c:E']);
  assert.deepEqual(keys(mergeSongs(current, [row('borrada', 9, 'E')], false)), ['a:G', 'b:D']);
});

test('la misma canción dos veces en la lista: cada una con su tono', () => {
  const merged = mergeSongs([row('a', 1, 'G'), row('b', 1, 'D')], [row('b', 2, 'E')], false);
  assert.deepEqual(keys(merged), ['a:G', 'b:E']);
});

test('avisa los cambios de tono, pero no la primera carga, lo nuevo ni otros cambios', () => {
  const before = [row('a', 1, 'G'), row('b', 1, 'D')];
  assert.deepEqual(keyChanges([], before), []);
  assert.deepEqual(keyChanges(before, [row('a', 2, 'A', { key_changed_by: 'caro' }), row('b', 2, 'D'), row('c', 0, 'E')]), [
    { id: 'a', key: 'A', by: 'caro' },
  ]);
  assert.deepEqual(keyChanges(before, [row('a', 2, null)]), []);
});

// ── Cuándo está confirmado ─────────────────────────────────────────────────

/** El vigilante con la red en la mano: cada lectura espera hasta que la prueba la contesta. */
function watching(t, initial) {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  const reads = [];
  const pings = [];
  const states = [];
  const changes = [];
  const seen = { state: null, songs: [] };
  const wait = (list) => (signal) =>
    new Promise((resolve, reject) => list.push({ signal, ok: resolve, fail: () => reject(new Error('sin red')) }));
  const watch = createLiveWatch({
    initial,
    read: wait(reads),
    ping: wait(pings),
    onChange: (next) => {
      if (next.state !== seen.state) states.push(next.state);
      Object.assign(seen, next);
    },
    onKeys: (list) => changes.push(...list),
  });
  t.after(() => watch.stop());
  const settle = () => new Promise((resolve) => setImmediate(resolve));
  return {
    watch,
    reads,
    pings,
    states,
    changes,
    seen,
    tick: async (ms) => {
      t.mock.timers.tick(ms);
      await settle();
    },
    /** Contesta la última lectura y, si hubo, la vuelta por la conexión de los avisos. */
    answer: async (rows) => {
      reads.at(-1).ok(rows);
      pings.at(-1)?.ok();
      await settle();
    },
    fail: async () => {
      reads.at(-1).fail();
      await settle();
    },
    settle,
  };
}

async function live(t, rows = [row('a', 1, 'G')]) {
  const net = watching(t);
  net.watch.start();
  net.watch.subscribed();
  net.watch.streaming();
  await net.answer(rows);
  assert.equal(net.seen.state, 'live');
  return net;
}

test('queda confirmado recién con los avisos andando y una lectura que empezó después', async (t) => {
  const net = watching(t);
  net.watch.start();
  await net.answer([row('a', 1, 'G')]);
  assert.equal(net.seen.state, 'confirming', 'leyó, pero los avisos todavía no llegan');
  assert.deepEqual(keys(net.seen.songs), ['a:G'], 'el tono se ve igual');

  net.watch.subscribed();
  await net.answer([row('a', 1, 'G')]);
  assert.equal(net.seen.state, 'confirming');

  net.watch.streaming();
  await net.answer([row('a', 1, 'G')]);
  assert.equal(net.seen.state, 'live');
});

test('si la base no avisa que ya manda los cambios, a los 5 segundos se lee de nuevo y alcanza', async (t) => {
  const net = watching(t);
  net.watch.start();
  net.watch.subscribed();
  await net.answer([row('a', 1, 'G')]);
  await net.tick(5_000);
  assert.equal(net.seen.state, 'confirming');
  await net.answer([row('a', 2, 'A')]);
  assert.equal(net.seen.state, 'live');
  assert.deepEqual(keys(net.seen.songs), ['a:A']);
});

test('sin conexión: la primera lectura falla, no queda dando vueltas y vuelve sola', async (t) => {
  const net = watching(t);
  net.watch.start();
  await net.fail();
  assert.equal(net.seen.state, 'offline');
  assert.equal(net.seen.loaded, false);
  await net.tick(20_000);
  assert.equal(net.reads.length, 2);
  await net.answer([row('a', 1, 'G')]);
  assert.equal(net.seen.loaded, true);
  assert.equal(net.seen.state, 'offline', 'sin avisos no se confirma');
});

test('una conexión colgada, sin aviso de corte, dice que no hay conexión en 25 segundos como mucho', async (t) => {
  const net = await live(t);
  await net.tick(20_000);
  assert.equal(net.reads.length, 4);
  assert.equal(net.seen.state, 'live');
  await net.tick(5_000);
  assert.equal(net.seen.state, 'offline');
  assert.ok(net.reads.at(-1).signal.aborted, 'corta el pedido colgado');
});

test('si las lecturas andan pero los avisos están colgados, tampoco queda confirmado', async (t) => {
  const net = await live(t);
  await net.tick(20_000);
  net.reads.at(-1).ok([row('a', 2, 'A')]);
  await net.settle();
  assert.deepEqual(keys(net.seen.songs), ['a:A'], 'lo leído se usa igual');
  await net.tick(5_000);
  assert.equal(net.seen.state, 'offline');
});

test('una lectura lenta no estira los 25 segundos: la siguiente se cuenta desde que empezó', async (t) => {
  const net = await live(t);
  await net.tick(20_000);
  const count = net.reads.length;
  await net.tick(4_000);
  await net.answer([row('a', 1, 'G')]);
  await net.tick(15_999);
  assert.equal(net.reads.length, count);
  await net.tick(1);
  assert.equal(net.reads.length, count + 1);
});

test('al cortarse, deja de estar confirmado en el momento; al reconectar comprueba de nuevo', async (t) => {
  const net = await live(t);
  net.watch.dropped();
  assert.equal(net.seen.state, 'offline');
  net.watch.subscribed();
  assert.equal(net.seen.state, 'confirming');
  await net.answer([row('a', 1, 'G')]);
  assert.equal(net.seen.state, 'confirming');
  net.watch.streaming();
  await net.answer([row('a', 3, 'B', { key_changed_by: 'caro' })]);
  assert.equal(net.seen.state, 'live');
  assert.deepEqual(net.changes, [{ id: 'a', key: 'B', by: 'caro' }], 'se entera de lo que cambió mientras tanto');
});

test('una respuesta de antes del corte no confirma nada', async (t) => {
  const net = await live(t);
  await net.tick(20_000);
  const old = net.reads.at(-1);
  net.watch.dropped();
  net.watch.subscribed();
  net.watch.streaming();
  old.ok([row('a', 1, 'G')]);
  net.pings.at(-1).ok();
  await net.settle();
  assert.equal(net.seen.state, 'confirming');
  await net.answer([row('a', 2, 'A')]);
  assert.equal(net.seen.state, 'live');
  assert.deepEqual(keys(net.seen.songs), ['a:A']);
});

test('una lectura que empezó con los avisos cortados no confirma aunque vuelvan antes de la respuesta', async (t) => {
  const net = await live(t);
  net.watch.dropped();
  await net.tick(20_000);
  const old = net.reads.at(-1);
  net.watch.subscribed();
  net.watch.streaming();
  old.ok([row('a', 1, 'G')]);
  await net.settle();
  assert.equal(net.seen.state, 'confirming');
});

test('un aviso que se cruza con la relectura no se pierde ni vuelve atrás', async (t) => {
  const net = await live(t);
  await net.tick(20_000);
  net.watch.notice(row('a', 2, 'A'));
  assert.deepEqual(keys(net.seen.songs), ['a:A']);
  await net.answer([row('a', 1, 'G')]);
  assert.deepEqual(keys(net.seen.songs), ['a:A']);
  net.watch.notice(row('a', 1, 'G'));
  assert.deepEqual(keys(net.seen.songs), ['a:A']);
});

test('un aviso que llega antes que la primera lista obliga a leer otra vez antes de confirmar', async (t) => {
  const net = watching(t);
  net.watch.start();
  net.watch.subscribed();
  net.watch.streaming();
  net.watch.notice(row('a', 2, 'A'));
  await net.answer([row('a', 1, 'G')]);
  assert.equal(net.seen.state, 'confirming');
  await net.answer([row('a', 2, 'A')]);
  assert.equal(net.seen.state, 'live');
  assert.deepEqual(keys(net.seen.songs), ['a:A']);
});

test('altas y bajas releen de a una, aunque lleguen muchas juntas', async (t) => {
  const net = await live(t);
  const count = net.reads.length;
  for (let i = 0; i < 10; i++) net.watch.relist();
  assert.equal(net.reads.length, count + 1);
  await net.answer([row('a', 1, 'G')]);
  assert.equal(net.reads.length, count + 2);
  await net.answer([row('a', 1, 'G'), row('b', 0, 'D')]);
  assert.deepEqual(keys(net.seen.songs), ['a:G', 'b:D']);
  assert.equal(net.seen.state, 'live');
});

test('al salir de la app deja de estar confirmado, y al volver comprueba antes de confirmar', async (t) => {
  const net = await live(t);
  net.watch.hide();
  assert.equal(net.seen.state, 'confirming', 'así lo primero que se ve al volver no es un tono viejo confirmado');
  const count = net.reads.length;
  await net.tick(600_000);
  assert.equal(net.reads.length, count, 'con la app cerrada no pide nada');
  net.watch.show();
  assert.equal(net.seen.state, 'confirming');
  await net.answer([row('a', 4, 'C')]);
  assert.equal(net.seen.state, 'live');
  assert.deepEqual(keys(net.seen.songs), ['a:C']);
});

test('lo que se pidió antes de salir no confirma al volver', async (t) => {
  const net = await live(t);
  await net.tick(20_000);
  const old = net.reads.at(-1);
  net.watch.hide();
  net.watch.show();
  old.ok([row('a', 1, 'G')]);
  net.pings.at(-1).ok();
  await net.settle();
  assert.equal(net.seen.state, 'confirming');
});

test('si el teléfono se durmió sin avisar, lo primero al despertar es dejar de confirmar', async (t) => {
  const net = await live(t);
  t.mock.timers.setTime(3_600_000); // el reloj saltó y los temporizadores se atrasaron
  await net.tick(1);
  assert.equal(net.seen.state, 'confirming');
});

test('una respuesta que quedó congelada más de 5 segundos no confirma', async (t) => {
  t.mock.timers.enable({ apis: ['Date'] }); // los temporizadores reales no llegan a vencer: solo salta el reloj
  let answer;
  let state;
  const watch = createLiveWatch({
    read: () => new Promise((resolve) => (answer = resolve)),
    ping: async () => {},
    onChange: (next) => (state = next.state),
    onKeys: () => {},
  });
  t.after(() => watch.stop());
  watch.start();
  watch.subscribed();
  watch.streaming();
  t.mock.timers.setTime(60_000);
  answer([row('a', 1, 'G')]);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(state, 'confirming');
});

test('«sin conexión» del teléfono vale en el momento, y al volver se comprueba', async (t) => {
  const net = await live(t);
  net.watch.offline();
  assert.equal(net.seen.state, 'offline');
  net.watch.online();
  assert.equal(net.seen.state, 'confirming');
  await net.answer([row('a', 1, 'G')]);
  assert.equal(net.seen.state, 'live');
});

test('si los avisos nunca se conectan, no queda comprobando para siempre', async (t) => {
  const net = watching(t);
  net.watch.start();
  await net.answer([row('a', 1, 'G')]);
  await net.tick(20_000);
  assert.equal(net.seen.state, 'offline');
});

test('lo guardado en el teléfono se ve enseguida, pero nunca como confirmado', async (t) => {
  const net = watching(t, [row('a', 3, 'G')]);
  net.watch.start();
  assert.deepEqual(keys(net.seen.songs), ['a:G']);
  assert.equal(net.seen.loaded, true);
  assert.equal(net.seen.state, 'confirming');
  await net.fail();
  assert.equal(net.seen.state, 'offline');
});

test('cerrado, no pide ni cambia nada más', async (t) => {
  const net = await live(t);
  const count = net.reads.length;
  net.watch.stop();
  net.watch.subscribed();
  net.watch.online();
  await net.tick(60_000);
  assert.equal(net.reads.length, count);
  assert.equal(net.seen.state, 'live', 'no vuelve a avisar');
});

// ── Pantalla ───────────────────────────────────────────────────────────────

test('la conexión escucha la lista y los acordes, y desde el catálogo no se conecta a nada', () => {
  const hook = read('src/hooks/useLiveService.ts');
  assert.match(hook, /if \(!serviceId\) return/);
  for (const table of ['service_songs', 'song_charts']) assert.match(hook, new RegExp(`table: '${table}'`));
  for (const event of ['online', 'offline', 'visibilitychange']) assert.match(hook, new RegExp(`'${event}'`));
  assert.match(hook, /\.rpc\('change_service_song_key'/);
  assert.match(hook, /getActiveProfileId\(\)/);
  assert.match(hook, /removeChannel/);
});

test('sin confirmar se ve el motivo y no se puede cambiar el tono', () => {
  const bar = read('src/components/play/ConnectionBar.tsx');
  assert.match(bar, /Sin conexión, el tono puede haber cambiado/);
  assert.match(bar, /Comprobando el tono…/);
  assert.match(bar, /role='status'/);
  const sheet = read('src/components/play/KeySheet.tsx');
  assert.match(sheet, /disabled=\{state !== 'live'/);
  assert.match(sheet, /para todos/);
  assert.match(read('src/components/play/PlayScreen.tsx'), /<ConnectionBar/);
});

test('el aviso de cambio se lee en voz alta, no tapa la letra y ofrece deshacer', () => {
  const notice = read('src/components/play/KeyNotice.tsx');
  assert.match(notice, /aria-live='polite'/);
  assert.match(notice, /Deshacer/);
  assert.match(notice, /Ya lo cambiaron de nuevo/);
  assert.match(notice, /10_000/);
  assert.doesNotMatch(notice, /\b(?:fixed|absolute|sticky)\b/);
});

test('al editar la lista queda quién cambió el tono, y guardar una nota no pisa el tono de otro', () => {
  const modal = read('src/components/AddSongModal.tsx');
  assert.match(modal, /selectedKey !== editingSong\.key && \{ key: selectedKey, key_changed_by: getActiveProfileId\(\) \}/);
});
