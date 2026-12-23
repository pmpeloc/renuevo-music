import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { READ_EVERY, READ_LIMIT } from '../src/lib/liveSongs.ts';
import { createServiceWatch, NOTICES_WAIT } from '../src/lib/serviceWatch.ts';

const read = (file) => readFileSync(file, 'utf8');

/** El vigilante con la red en la mano: cada lectura espera hasta que la prueba la contesta. */
function watching(t) {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  const reads = [];
  const notices = [];
  const screen = { list: null, notice: null, failed: false, loaded: false };
  const watch = createServiceWatch({
    read: (signal) =>
      new Promise((resolve, reject) => reads.push({ signal, resolve, reject: () => reject(new Error('sin red')) })),
    onData: (list) => (screen.list = list),
    onChange: (next) => {
      if (next.notice !== screen.notice) notices.push(next.notice);
      Object.assign(screen, next);
    },
  });
  t.after(() => watch.stop());
  const settle = () => new Promise((resolve) => setImmediate(resolve));
  return {
    watch,
    reads,
    notices,
    screen,
    settle,
    tick: async (ms) => {
      t.mock.timers.tick(ms);
      await settle();
    },
    /** La base avisa un cambio, y empieza la lectura. */
    refresh: () => {
      watch.refresh();
      t.mock.timers.tick(NOTICES_WAIT);
    },
    /** Contesta una lectura; si no se dice cuál, la última. */
    answer: async (list, which = reads.at(-1)) => {
      which.resolve(list);
      await settle();
    },
    fail: async (which = reads.at(-1)) => {
      which.reject();
      await settle();
    },
  };
}

/** Ya abierta, con el canal andando y sin aviso. */
async function open(t, list = 'G') {
  const net = watching(t);
  net.watch.start();
  net.watch.subscribed();
  await net.answer(list);
  assert.deepEqual(net.screen, { list, notice: null, failed: false, loaded: true });
  return net;
}

// ── Cuándo se relee ────────────────────────────────────────────────────────

test('volver a la app relee, y mientras tanto dice que está comprobando', async (t) => {
  const net = await open(t);
  const count = net.reads.length;
  net.watch.hide();
  net.watch.show();
  assert.equal(net.reads.length, count + 1);
  assert.equal(net.screen.notice, 'confirming');
  assert.equal(net.screen.list, 'G', 'la lista se sigue viendo');
  await net.answer('A');
  assert.equal(net.screen.list, 'A');
  assert.equal(net.screen.notice, null);
});

test('recuperar la red relee', async (t) => {
  const net = await open(t);
  const count = net.reads.length;
  net.watch.offline();
  assert.equal(net.screen.notice, 'offline', 'sin red se avisa en el momento');
  net.watch.online();
  assert.equal(net.reads.length, count + 1);
  assert.equal(net.screen.notice, 'confirming');
  await net.answer('A');
  assert.equal(net.screen.notice, null);
});

test('cada vez que el canal conecta se relee: al abrir, sin aviso; después de un corte, comprobando', async (t) => {
  const net = watching(t);
  net.watch.start();
  await net.answer('G');
  net.watch.subscribed();
  assert.equal(net.reads.length, 2);
  await net.answer('G');
  assert.deepEqual(net.notices, [], 'al abrir no parpadea ningún aviso');

  net.watch.dropped();
  assert.equal(net.screen.notice, 'offline');
  net.watch.subscribed();
  assert.equal(net.reads.length, 3);
  assert.equal(net.screen.notice, 'confirming');
  await net.answer('A');
  assert.equal(net.screen.list, 'A');
  assert.equal(net.screen.notice, null);
});

test('un cambio avisado por la base relee sin mostrar nada', async (t) => {
  const net = await open(t);
  net.refresh();
  await net.answer('A');
  assert.equal(net.screen.list, 'A');
  assert.deepEqual(net.notices, []);
});

test('al esconder la app ya queda «Comprobando el tono…»: es lo primero que se ve al volver', async (t) => {
  const net = await open(t);
  net.watch.hide();
  assert.equal(net.screen.notice, 'confirming');
});

test('muchos avisos juntos se leen una sola vez', async (t) => {
  const net = await open(t);
  const count = net.reads.length;
  for (let i = 0; i < 10; i++) net.watch.refresh();
  await net.tick(NOTICES_WAIT);
  assert.equal(net.reads.length, count + 1);
  await net.answer('A');
  assert.equal(net.screen.list, 'A');
  net.refresh();
  assert.equal(net.reads.length, count + 2, 'el aviso siguiente se lee igual');
});

test('con la app en segundo plano no pide nada, y lo que estaba pidiendo se corta', async (t) => {
  const net = await open(t);
  net.refresh();
  const { signal } = net.reads.at(-1);
  const count = net.reads.length;
  net.watch.hide();
  assert.ok(signal.aborted);
  net.refresh();
  net.watch.dropped();
  await net.tick(600_000);
  assert.equal(net.reads.length, count);
  net.watch.show();
  assert.equal(net.reads.length, count + 1);
});

test('si se va de la app antes de la primera respuesta, al volver carga igual', async (t) => {
  const net = watching(t);
  net.watch.start();
  net.watch.hide();
  await net.fail();
  assert.equal(net.screen.failed, false);
  net.watch.show();
  await net.answer('G');
  assert.equal(net.screen.list, 'G');
  assert.equal(net.screen.notice, null);
});

// ── No se borra lo que se ve ───────────────────────────────────────────────

test('falla al releer: la lista queda, aparece el aviso y se va con la lectura siguiente', async (t) => {
  const net = await open(t);
  net.watch.hide();
  net.watch.show();
  await net.fail();
  assert.deepEqual(net.screen, { list: 'G', notice: 'offline', failed: false, loaded: true });

  net.watch.retry();
  assert.equal(net.screen.notice, 'confirming');
  await net.answer('A');
  assert.deepEqual(net.screen, { list: 'A', notice: null, failed: false, loaded: true });
});

test('falla una actualización de las que no muestran nada: también se avisa', async (t) => {
  const net = await open(t);
  net.refresh();
  await net.fail();
  assert.equal(net.screen.list, 'G');
  assert.equal(net.screen.notice, 'offline');
});

test('si falla con el canal andando, se vuelve a leer solo a los 20 segundos y el aviso se va', async (t) => {
  const net = await open(t);
  net.refresh();
  await net.fail();
  assert.equal(net.screen.notice, 'offline');
  const count = net.reads.length;
  await net.tick(READ_EVERY);
  assert.equal(net.reads.length, count + 1, 'nadie tuvo que tocar «Reintentar»');
  await net.answer('A');
  assert.equal(net.screen.notice, null);
  assert.equal(net.screen.list, 'A');
  await net.tick(READ_EVERY * 3);
  assert.equal(net.reads.length, count + 1, 'ya al día, no sigue leyendo');
});

test('la primera carga fallida es un error, y «Reintentar» vuelve a cargar', async (t) => {
  const net = watching(t);
  net.watch.start();
  assert.equal(net.screen.failed, false);
  await net.fail();
  assert.equal(net.screen.failed, true);
  assert.equal(net.screen.loaded, false);
  net.watch.retry();
  assert.equal(net.screen.failed, false, 'mientras reintenta no dice que falló');
  await net.answer('G');
  assert.deepEqual(net.screen, { list: 'G', notice: null, failed: false, loaded: true });
});

test('un corte del canal antes de la primera respuesta no es una carga fallida', async (t) => {
  const net = watching(t);
  net.watch.start();
  net.watch.dropped();
  assert.equal(net.screen.failed, false);
  await net.answer('G');
  assert.equal(net.screen.loaded, true);
  assert.equal(net.screen.notice, 'offline', 'esa lectura empezó antes del corte');
});

// ── El tope de 5 segundos ──────────────────────────────────────────────────

test('pasan 5 segundos sin respuesta: cuenta como fallida, se corta y lo que llegue después no se usa', async (t) => {
  const net = await open(t);
  net.refresh();
  const slow = net.reads.at(-1);
  await net.tick(READ_LIMIT - 1);
  assert.equal(net.screen.notice, null);
  await net.tick(1);
  assert.equal(net.screen.notice, 'offline');
  assert.ok(slow.signal.aborted);
  await net.answer('vieja', slow);
  assert.equal(net.screen.list, 'G');
  assert.equal(net.screen.notice, 'offline');
});

test('también en la primera carga', async (t) => {
  const net = watching(t);
  net.watch.start();
  await net.tick(READ_LIMIT);
  assert.equal(net.screen.failed, true);
});

test('una respuesta que quedó congelada con el teléfono dormido cuenta como fallida', async (t) => {
  t.mock.timers.enable({ apis: ['Date'] }); // los temporizadores reales no llegan a vencer: solo salta el reloj
  const got = [];
  let answer;
  let state;
  const watch = createServiceWatch({
    read: () => new Promise((resolve) => (answer = resolve)),
    onData: (list) => got.push(list),
    onChange: (next) => (state = next),
  });
  t.after(() => watch.stop());
  watch.start();
  t.mock.timers.setTime(60_000);
  answer('vieja');
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(got, []);
  assert.equal(state.failed, true);
});

// ── Respuestas cruzadas ────────────────────────────────────────────────────

test('una respuesta vieja que llega tarde no pisa a la nueva', async (t) => {
  const net = await open(t);
  net.refresh();
  net.refresh();
  const [old, fresh] = net.reads.slice(-2);
  await net.answer('nueva', fresh);
  await net.answer('vieja', old);
  assert.equal(net.screen.list, 'nueva');
});

test('si la vieja llega primero se usa, y después la reemplaza la nueva', async (t) => {
  const net = watching(t);
  net.watch.start();
  net.watch.subscribed();
  const [first, second] = net.reads;
  await net.answer('G', first);
  assert.equal(net.screen.list, 'G', 'conectar el canal no demora la primera carga');
  await net.answer('A', second);
  assert.equal(net.screen.list, 'A');
});

test('si la vieja falla después de que la nueva anduvo, no se avisa nada', async (t) => {
  const net = await open(t);
  net.refresh();
  net.refresh();
  const [old, fresh] = net.reads.slice(-2);
  await net.answer('A', fresh);
  await net.fail(old);
  assert.deepEqual(net.notices, []);
});

test('si falla la nueva, la respuesta de una anterior no saca el aviso', async (t) => {
  const net = await open(t);
  net.refresh();
  net.refresh();
  const [old, fresh] = net.reads.slice(-2);
  await net.fail(fresh);
  await net.answer('A', old);
  assert.equal(net.screen.notice, 'offline');
});

test('una lectura de antes del corte no saca el aviso ni la comprobación', async (t) => {
  for (const cut of ['dropped', 'offline']) {
    await t.test(cut, async (t) => {
      const net = await open(t);
      net.refresh();
      const old = net.reads.at(-1);
      net.watch[cut]();
      await net.answer('G', old);
      assert.equal(net.screen.notice, 'offline');
    });
  }
  await t.test('retry', async (t) => {
    const net = await open(t);
    net.refresh();
    const old = net.reads.at(-1);
    net.watch.retry();
    await net.answer('G', old);
    assert.equal(net.screen.notice, 'confirming');
  });
});

test('lo que se guardó desde este teléfono no lo pisa una lectura que ya estaba en curso', async (t) => {
  const net = await open(t);
  net.refresh();
  const old = net.reads.at(-1);
  net.screen.list = 'guardada acá';
  net.watch.saved();
  assert.notEqual(net.reads.at(-1), old, 'relee');
  await net.answer('vieja', old);
  assert.equal(net.screen.list, 'guardada acá');
  await net.answer('de la base');
  assert.equal(net.screen.list, 'de la base');
});

// ── Con el canal cortado ───────────────────────────────────────────────────

test('con el canal cortado, el aviso se va si se pudo leer, y se relee cada 20 segundos hasta que vuelva', async (t) => {
  const net = await open(t);
  const count = net.reads.length;
  net.watch.dropped();
  await net.tick(READ_EVERY);
  assert.equal(net.reads.length, count + 1);
  assert.equal(net.screen.notice, 'offline', 'mientras lee sola no cambia el aviso');
  await net.answer('A');
  assert.equal(net.screen.list, 'A');
  assert.equal(net.screen.notice, null);

  net.watch.dropped(); // Supabase avisa de nuevo cada vez que no puede reconectar
  assert.equal(net.screen.notice, null, 'sigue siendo el mismo corte');
  await net.tick(READ_EVERY);
  await net.fail();
  assert.equal(net.screen.notice, 'offline');

  net.watch.subscribed();
  await net.answer('B');
  const connected = net.reads.length;
  await net.tick(READ_EVERY * 5);
  assert.equal(net.reads.length, connected, 'con el canal andando no hace falta');
});

test('si el canal nunca conecta, igual se relee', async (t) => {
  const net = watching(t);
  net.watch.start();
  await net.answer('G');
  await net.tick(READ_EVERY);
  assert.equal(net.reads.length, 2);
});

// ── Cambio de servicio ─────────────────────────────────────────────────────

test('cambio de servicio con una lectura en curso: del anterior no llega nada más', async (t) => {
  const net = await open(t);
  net.watch.dropped();
  net.refresh();
  const old = net.reads.at(-1);
  const before = { ...net.screen };
  const count = net.reads.length;

  net.watch.stop();
  assert.ok(old.signal.aborted);
  await net.answer('del anterior', old);
  for (const event of ['subscribed', 'dropped', 'online', 'offline', 'hide', 'show', 'retry', 'refresh', 'saved']) {
    net.watch[event]();
  }
  await net.tick(60_000);
  assert.deepEqual(net.screen, before);
  assert.equal(net.reads.length, count);
});

// ── Pantalla ───────────────────────────────────────────────────────────────

const page = read('src/app/service/[id]/page.tsx');

test('la pantalla relee al volver, al recuperar la red y al conectar el canal', () => {
  assert.match(page, /createServiceWatch\(/);
  for (const event of ['visibilitychange', 'online', 'offline']) {
    assert.match(page, new RegExp(`addEventListener\\('${event}'`));
    assert.match(page, new RegExp(`removeEventListener\\('${event}'`));
  }
  assert.match(page, /status === 'SUBSCRIBED'/);
  assert.match(page, /watch\.stop\(\)/);
});

test('ninguna lectura vacía la lista, el equipo ni los perfiles', () => {
  assert.doesNotMatch(page, /set(?:Songs|Members|AllProfiles|SiblingServices)\([^)]*\?\? \[\]\)/);
});

test('cada servicio arranca de cero: datos, avisos y modales', () => {
  assert.match(page, /<ServiceDetail key=\{id\} id=\{id\} \/>/);
});

test('el aviso usa los textos de «Tocar», ofrece reintentar y se lee en voz alta', () => {
  const notice = read('src/components/service/ServiceNotice.tsx');
  assert.match(notice, /CONNECTION_TEXT/);
  assert.match(notice, /Reintentar/);
  assert.match(notice, /role='status'/);
  assert.match(page, /<ServiceNotice notice=\{notice\}/);
});
