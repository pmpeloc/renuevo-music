import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import { importChart } from '../src/lib/chartImport.ts';
import { chartState, completionList } from '../src/lib/completion.ts';
import {
  SHARE_CACHE,
  SHARE_KEY,
  decideIncoming,
  expectSong,
  expectedSongId,
  forgetExpected,
  incomingFromHash,
  incomingProblem,
  readIncoming,
  takeIncoming,
} from '../src/lib/incoming.ts';

process.env.NEXT_PUBLIC_SUPABASE_URL ??= 'https://ejemplo.supabase.co';
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??= 'clave-de-prueba';

const read = (path) => readFileSync(path, 'utf8');
const CHART = 'D            A\nLuz de mi camino';
const CIFRA = 'https://www.cifraclub.com.br/los-de-prueba/luz/';

// ── Lo que llega ───────────────────────────────────────────────────────────

test('desde el botón: texto, origen y título', () => {
  assert.deepEqual(readIncoming({ text: `\n${CHART}\n`, url: CIFRA, title: ' Luz de mi camino - Cifra Club ' }), {
    text: CHART,
    source: 'cifraclub',
    sourceUrl: CIFRA,
    title: 'Luz de mi camino - Cifra Club',
  });
});

test('desde Android: la dirección puede venir al final del texto, y el texto entre comillas', () => {
  const link = `${CIFRA}#:~:text=Luz%20de%20mi`;
  for (const text of [`"${CHART}"\n ${link}`, `“${CHART}”\n${link}`, `${CHART}\n\n${link}`]) {
    const incoming = readIncoming({ text, url: null, title: '' });
    assert.deepEqual(incoming, { text: CHART, source: 'cifraclub', sourceUrl: CIFRA, title: null });
  }
  // La dirección aparte manda, y las columnas del primer renglón no se tocan.
  assert.equal(readIncoming({ text: `    D\n${CHART}`, url: CIFRA, title: null }).text, `    D\n${CHART}`);
});

test('de otro lado también sirve; una dirección que no es de una página, no', () => {
  assert.equal(readIncoming({ text: CHART, url: 'https://ejemplo.com/x', title: null }).source, 'manual');
  assert.equal(readIncoming({ text: CHART, url: 'https://cifraclub.com.ejemplo.com/', title: null }).source, 'manual');
  const bad = readIncoming({ text: CHART, url: 'javascript:alert(1)', title: null });
  assert.deepEqual([bad.source, bad.sourceUrl], ['manual', null]);
});

test('lo que viene después del # vuelve igual, y sin nada es null', () => {
  const raw = { text: 'D & A = 100% +\n¿Luz? #1', url: CIFRA, title: 'Ñandú' };
  const hash = `#${new URLSearchParams({ texto: raw.text, url: raw.url, titulo: raw.title })}`;
  assert.deepEqual(incomingFromHash(hash), raw);
  assert.equal(incomingFromHash(''), null);
  assert.equal(incomingFromHash('#otra-cosa'), null);
});

test('un texto vacío, sin acordes o enorme se rechaza con el motivo', () => {
  assert.equal(incomingProblem(CHART), null);
  assert.match(incomingProblem(' '), /seleccion/i);
  assert.match(incomingProblem('Luz de mi camino\nfuerza en mi pelear'), /acordes/);
  assert.match(incomingProblem(`${CHART}\n${'ñ'.repeat(60_000)}`), /100 KB/);
});

// ── Qué se hace ────────────────────────────────────────────────────────────

const SONG = { id: '1', title: 'Luz de mi camino', artist: 'Los de Prueba' };
const chart = (source, reviewed) => ({ song_id: '1', source, reviewed, version: 1 });
const TITLE = 'Luz de mi camino - Los de Prueba - Cifra Club';

test('se guarda sola si se esperaba, coincide y no pisa nada mirado', () => {
  assert.equal(decideIncoming(SONG, null, TITLE), 'save');
  assert.equal(decideIncoming(SONG, chart('lacuerda', false), TITLE), 'save');
  assert.equal(decideIncoming(SONG, null, 'LUZ DE MI CAMINO (en vivo) | Cifra Club'), 'save');
});

test('pregunta si hay uno revisado, propio o de Cifra Club', () => {
  for (const current of [chart('lacuerda', true), chart('manual', false), chart('manual', true), chart('cifraclub', false)]) {
    assert.equal(decideIncoming(SONG, current, TITLE), 'confirm');
  }
});

test('pregunta si el título no coincide o no vino', () => {
  for (const title of ['Otra canción - Cifra Club', 'Luz de mi camino eterno - Cifra Club', '', null]) {
    assert.equal(decideIncoming(SONG, null, title), 'confirm');
  }
});

test('si no se esperaba ninguna, se elige', () => {
  assert.equal(decideIncoming(null, null, TITLE), 'choose-song');
});

function fakeStorage(initial = {}) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, String(value)),
    removeItem: (key) => void data.delete(key),
  };
}

test('se espera una canción por 30 minutos', () => {
  const storage = fakeStorage();
  expectSong('1', 0, storage);
  assert.equal(expectedSongId(29 * 60_000, storage), '1');
  assert.equal(expectedSongId(30 * 60_000, storage), null);
  forgetExpected(storage);
  assert.equal(expectedSongId(0, storage), null);
  assert.equal(expectedSongId(0, fakeStorage({ 'renuevo:esperada': '{roto' })), null);
  const blocked = { getItem: () => assert.fail(), setItem: () => { throw new Error('sin lugar'); }, removeItem() {} };
  assert.doesNotThrow(() => expectSong('1', 0, blocked));
});

// ── Completar ──────────────────────────────────────────────────────────────

test('primero las más usadas que faltan; las listas, al final', () => {
  const songs = ['A', 'B', 'C', 'D', 'E', 'F'].map((title) => ({ id: title, title, artist: null }));
  const uses = new Map([['A', 1], ['B', 9], ['C', 5], ['D', 7], ['E', 8]]);
  const charts = new Map([
    ['B', { source: 'cifraclub', reviewed: false }],
    ['C', { source: 'lacuerda', reviewed: false }],
    ['D', { source: 'manual', reviewed: true }],
  ]);
  const { rows, done } = completionList(songs, uses, charts);
  assert.deepEqual(rows.map(({ song, state }) => [song.title, state]), [
    ['E', 'missing'], ['C', 'unreviewed'], ['A', 'missing'], ['F', 'missing'], ['B', 'unreviewed'], ['D', 'ready'],
  ]);
  assert.equal(done, 2);
  assert.equal(chartState(undefined), 'missing');
});

test('marcar revisada guarda lo mismo, con la versión que se estaba viendo', async () => {
  const { markReviewed } = await import('../src/lib/chartStore.ts');
  const calls = [];
  const client = {
    from: () => ({
      update: (row) => {
        calls.push(row);
        const query = { eq: (column, value) => (calls.push([column, value]), query), select: async () => ({ data: [{}], error: null }) };
        return query;
      },
    }),
  };
  const current = { ...chart('lacuerda', false), body: '[D]Luz', original_key: 'D', source_url: CIFRA, updated_by: null, version: 3 };
  const marked = await markReviewed(current, 'yo', client);
  assert.deepEqual(marked, { result: 'saved', chart: { ...current, reviewed: true, updated_by: 'yo', version: 4 } });
  assert.equal(calls[0].reviewed, true);
  assert.equal(calls[0].body, '[D]Luz');
  assert.deepEqual(calls.at(-1), ['version', 3]);
});

// ── Compartir desde Android ────────────────────────────────────────────────

/** Corre public/sw.js con cachés de mentira. */
function serviceWorker() {
  const listeners = {};
  const stores = new Map();
  const key = (request) => new URL(typeof request === 'string' ? request : request.url, 'https://music.ejemplo.com').pathname;
  const caches = {
    stores,
    open: async (name) => {
      if (!stores.has(name)) stores.set(name, new Map());
      const store = stores.get(name);
      return {
        addAll: async () => {},
        put: async (request, response) => void store.set(key(request), response),
        match: async (request) => store.get(key(request))?.clone(),
        delete: async (request) => store.delete(key(request)),
      };
    },
    keys: async () => [...stores.keys()],
    delete: async (name) => stores.delete(name),
    match: async () => undefined,
  };
  const fetched = [];
  vm.runInNewContext(read('public/sw.js'), {
    self: {
      addEventListener: (type, listener) => (listeners[type] = listener),
      location: { origin: 'https://music.ejemplo.com' },
      skipWaiting() {},
      clients: { claim: async () => {}, matchAll: async () => [] },
    },
    caches,
    URL,
    Response: Object.assign(function (body, init) { return new Response(body, init); }, {
      redirect: (url, status) => ({ redirected: url, status }),
    }),
    fetch: async (request) => (fetched.push(request.url), new Response('ok')),
  });
  async function dispatch(type, event = {}) {
    let result;
    await listeners[type]({ ...event, waitUntil: (p) => (result = p), respondWith: (p) => (result = p) });
    return result;
  }
  const send = (path, init) => dispatch('fetch', { request: new Request(`https://music.ejemplo.com${path}`, init) });
  return { caches, fetched, send, dispatch };
}

const share = (fields) => ({ method: 'POST', body: new URLSearchParams(fields) });

test('lo compartido queda en su caché, se lee una vez y se borra', async () => {
  const { caches, fetched, send } = serviceWorker();
  const response = await send('/recibir', share({ title: 'Luz', text: CHART, url: '' }));
  assert.deepEqual({ ...response }, { redirected: '/recibir', status: 303 });
  assert.deepEqual(fetched, [], 'no llega al servidor');
  assert.deepEqual([...caches.stores.keys()], [SHARE_CACHE]);
  const session = fakeStorage();
  const raw = await takeIncoming('', { session, caches });
  assert.deepEqual(raw, { text: CHART, url: null, title: 'Luz' });
  assert.equal(caches.stores.get(SHARE_CACHE).size, 0);
  // Si la página se recarga sola por una versión nueva, no se pierde.
  assert.deepEqual(await takeIncoming('', { session, caches }), raw);
  assert.equal(await takeIncoming('', { session: fakeStorage(), caches }), null);
});

test('lo que viene en la dirección le gana a lo que quedó de antes', async () => {
  const session = fakeStorage();
  const caches = serviceWorker().caches;
  await takeIncoming('#texto=viejo', { session, caches });
  assert.equal((await takeIncoming('#texto=nuevo', { session, caches })).text, 'nuevo');
  assert.equal((await takeIncoming('', { session, caches })).text, 'nuevo');
  // Sin caché (o en modo privado) también anda.
  assert.equal(await takeIncoming('', { session: fakeStorage(), caches: undefined }), null);
});

test('actualizar el service worker no borra lo compartido', async () => {
  const { caches, dispatch } = serviceWorker();
  for (const name of [SHARE_CACHE, 'renuevo-v2', 'renuevo-v3', 'renuevo-v4']) await caches.open(name);
  await dispatch('activate');
  assert.deepEqual([...caches.stores.keys()].sort(), ['renuevo-v4', SHARE_CACHE].sort());
});

test('los demás POST pasan de largo y las respuestas de La Cuerda no quedan guardadas', async () => {
  const { caches, send } = serviceWorker();
  assert.equal(await send('/api/push', share({})), undefined);
  assert.equal(await send('/api/lacuerda?titulo=x'), undefined);
  await send('/canciones');
  assert.deepEqual([...caches.stores.keys()], ['renuevo-v4']);
});

test('el manifest y el service worker hablan de lo mismo, y los avisos push no cambiaron', () => {
  const manifest = read('src/app/manifest.json/route.ts');
  assert.match(manifest, /share_target: \{\s*action: '\/recibir',\s*method: 'POST'/);
  assert.match(manifest, /params: \{ title: 'title', text: 'text', url: 'url' \}/);
  const sw = read('public/sw.js');
  assert.ok(sw.includes(`'${SHARE_CACHE}'`) && sw.includes(`'${SHARE_KEY}'`));
  assert.match(sw, /self\.addEventListener\('push'/);
});

// ── Pantallas ──────────────────────────────────────────────────────────────

test('/recibir muestra texto, nunca HTML, y guarda con la versión que vio', () => {
  const page = read('src/app/recibir/page.tsx');
  assert.doesNotMatch(page, /dangerouslySetInnerHTML|innerHTML/);
  assert.match(page, /<ChartPreview/);
  assert.match(page, /Listo: /);
  assert.match(page, /current\?\.version \?\? null/);
  assert.match(page, /reviewed: false/);
  // Lo que venga con forma de etiqueta queda como letra.
  assert.match(importChart('D\n<img src=x onerror=alert(1)>').body, /<img src=x onerror=alert\(1\)>/);
});

test('«Sin revisar» y «Está bien» están en /acordes y en /tocar', () => {
  for (const path of ['src/components/chart/ChartEditor.tsx', 'src/components/play/PlayScreen.tsx']) {
    assert.match(read(path), /Sin revisar/);
    assert.match(read(path), /Está bien/);
  }
});

test('al tocar, «Sin revisar» es una marca junto al tono: no le saca un renglón a la letra', () => {
  const play = read('src/components/play/PlayScreen.tsx');
  const details = play.slice(play.indexOf('details={'), play.indexOf('<RouteBar'));
  assert.match(details, /!chart\.reviewed && <Unreviewed /);
  assert.match(play, /<DetailChip tone='warning' onClick=\{\(\) => setOpen\(true\)\}>\s*<TriangleAlert [^>]*aria-label='Sin revisar'/);
});

test('se entra desde Canciones, y el menú la marca', () => {
  assert.match(read('src/app/canciones/page.tsx'), /href='\/completar'/);
  assert.match(read('src/components/AppShell.tsx'), /'\/completar', '\/recibir'/);
});
