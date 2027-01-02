import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const read = (file) => readFileSync(file, 'utf8');
const ORIGIN = 'https://music.ejemplo.com';
const HTML = `<link href="/_next/static/chunks/uno.css"><script src="/_next/static/chunks/dos.js?dpl=v1"></script>
<script>self.__next_f.push([1,"[\\"/_next/static/chunks/tres.js\\",\\"/_next/static/chunks/uno.css\\"]"])</script>`;
const PAGES = {
  '/offline': 'sin conexión',
  '/tocar': HTML,
  '/_next/static/chunks/uno.css': 'uno',
  '/_next/static/chunks/dos.js?dpl=v1': 'dos',
  '/_next/static/chunks/tres.js': 'tres',
};

/** public/sw.js con cachés, red y reloj de mentira. */
function worker(pages = { ...PAGES }) {
  const listeners = {};
  const stores = new Map();
  const timers = [];
  const net = { pages, mode: 'ok', fetched: [] };
  // Como en el navegador: lo que va después del # no cuenta para buscar.
  const full = (request) => new URL(typeof request === 'string' ? request : request.url, ORIGIN).href.split('#')[0];
  const bare = (href) => href.split('?')[0];

  function store(name) {
    if (!stores.has(name)) stores.set(name, new Map());
    const entries = stores.get(name);
    return {
      addAll: async (paths) => {
        for (const path of paths) {
          const response = await fetch(path);
          if (!response.ok) throw new TypeError('addAll');
          entries.set(full(path), response);
        }
      },
      put: async (request, response) => void entries.set(full(request), response),
      match: async (request, { ignoreSearch } = {}) => {
        const href = full(request);
        const found = [...entries].find(([key]) => key === href || (ignoreSearch && bare(key) === bare(href)));
        // Como en el navegador: la copia recuerda de qué dirección vino.
        return found && Object.defineProperty(found[1].clone(), 'url', { value: found[0] });
      },
    };
  }
  const caches = {
    open: async (name) => store(name),
    keys: async () => [...stores.keys()],
    delete: async (name) => stores.delete(name),
    match: async (request) => {
      for (const name of stores.keys()) {
        const found = await store(name).match(request);
        if (found) return found;
      }
    },
  };
  async function fetch(request) {
    const { pathname, search, href } = new URL(full(request));
    net.fetched.push(pathname + search);
    if (net.mode === 'down') throw new TypeError('Failed to fetch');
    if (net.mode === 'hung') return new Promise(() => {});
    if (net.mode === 'broken') return new Response('error', { status: 503 });
    const body = net.pages[pathname + search] ?? net.pages[pathname];
    const headers = href.includes('/_next/static/') ? { 'cache-control': 'public, max-age=31536000, immutable' } : {};
    return body === undefined ? new Response('no está', { status: 404 }) : new Response(body, { headers });
  }
  vm.runInNewContext(read('public/sw.js'), {
    self: {
      addEventListener: (type, listener) => (listeners[type] = listener),
      location: { origin: ORIGIN },
      skipWaiting() {},
      clients: { claim: async () => {}, matchAll: async () => [] },
    },
    caches,
    fetch,
    URL,
    Response,
    setTimeout: (run, ms, ...args) => timers.push(() => run(...args)),
    clearTimeout() {},
  });
  async function dispatch(type, event = {}) {
    let answer;
    let waiting;
    listeners[type]({ ...event, waitUntil: (p) => (waiting = p), respondWith: (p) => (answer = p) });
    await waiting;
    return answer;
  }
  const get = (path, headers) => dispatch('fetch', { request: new Request(new URL(path, ORIGIN), { headers }) });
  const text = async (path, headers) => (await get(path, headers)).text();
  return { stores, net, timers, dispatch, get, text };
}

const paths = (sw) => [...(sw.stores.get('renuevo-v4')?.keys() ?? [])].map((href) => href.replace(ORIGIN, '')).sort();

test('al instalarse guarda «Tocar» con los archivos que nombra', async () => {
  const sw = worker();
  await sw.dispatch('install');
  assert.deepEqual(paths(sw), Object.keys(PAGES).sort());
});

test('sin red, «Tocar» abre con cualquier dirección, y sus archivos también', async () => {
  const sw = worker();
  await sw.dispatch('install');
  sw.net.mode = 'down';
  assert.equal(await sw.text('/tocar?cancion=luz&servicio=s1&item=a'), HTML);
  assert.equal(await sw.text('/tocar'), HTML);
  assert.equal(await sw.text('/_next/static/chunks/dos.js?dpl=v1'), 'dos');
  assert.equal(await sw.text('/_next/static/chunks/uno.css'), 'uno');
});

test('con la red colgada, o el servidor caído, abre la copia', async () => {
  const sw = worker();
  await sw.dispatch('install');
  sw.net.mode = 'broken';
  assert.equal(await sw.text('/tocar?item=a'), HTML);
  sw.net.mode = 'hung';
  const opening = sw.text('/tocar?item=a');
  await new Promise(setImmediate);
  assert.equal(sw.timers.length > 0, true);
  sw.timers.forEach((run) => run());
  assert.equal(await opening, HTML);
  assert.equal(await sw.text('/_next/static/chunks/tres.js'), 'tres', 'los archivos no esperan a la red');
});

test('cada hilo de sonido recibe su propia dirección, aunque el archivo sea el mismo', async () => {
  // El navegador le pone al hilo la dirección de la respuesta. Lo que va después del # dice qué programa abrir.
  const sw = worker();
  const open = (hash) => sw.dispatch('fetch', { request: { url: `${ORIGIN}/_next/static/chunks/tres.js#${hash}`, method: 'GET', destination: 'worker', headers: new Headers() } });
  await open('piano');
  await new Promise(setImmediate);
  const second = await open('video');
  assert.equal(second.url, '');
  assert.equal(await second.text(), 'tres');
  assert.match(second.headers.get('cache-control'), /immutable/);
});

test('con red, «Tocar» es la de ahora', async () => {
  const sw = worker();
  await sw.dispatch('install');
  sw.net.pages['/tocar'] = 'versión nueva';
  assert.equal(await sw.text('/tocar?item=a'), 'versión nueva');
});

test('los datos `_rsc` no se mezclan con la página', async () => {
  const sw = worker();
  await sw.dispatch('install');
  const before = paths(sw);
  // Next los pide aparte. Si fallan, abre la página entera, que es la copia.
  assert.equal(await sw.get('/tocar?item=a&_rsc=1x', { RSC: '1' }), undefined);
  assert.equal(await sw.get('/tocar', { RSC: '1' }), undefined);
  assert.deepEqual(paths(sw), before);
  await sw.text('/offline?_rsc=1x', { RSC: '1' });
  sw.net.mode = 'down';
  assert.equal(await sw.text('/tocar'), HTML);
});

test('las notas del piano quedan guardadas la primera vez y no se piden de nuevo', async () => {
  const sw = worker({ ...PAGES, '/piano/C4.mp3': 'do' });
  await sw.dispatch('install');
  assert.equal(await sw.text('/piano/C4.mp3'), 'do');
  sw.net.fetched.length = 0;
  assert.equal(await sw.text('/piano/C4.mp3'), 'do');
  assert.deepEqual(sw.net.fetched, []);
  sw.net.mode = 'down';
  assert.equal(await sw.text('/piano/C4.mp3'), 'do');

  sw.net.mode = 'broken';
  assert.equal((await sw.get('/piano/A2.mp3')).status, 503);
  sw.net.mode = 'ok';
  sw.net.pages['/piano/A2.mp3'] = 'la';
  assert.equal(await sw.text('/piano/A2.mp3'), 'la', 'un error no queda guardado');
});

test('la pantalla del servicio puede pedir que se guarde de nuevo', async () => {
  const sw = worker();
  await sw.dispatch('install');
  sw.net.pages = { ...PAGES, '/tocar': '<script src="/_next/static/chunks/nuevo.js">', '/_next/static/chunks/nuevo.js': 'nuevo' };
  sw.net.fetched.length = 0;
  await sw.dispatch('message', { data: { type: 'GUARDAR_TOCAR' } });
  await sw.dispatch('message', { data: null });
  assert.deepEqual(sw.net.fetched, ['/tocar', '/_next/static/chunks/nuevo.js']);
  sw.net.mode = 'down';
  assert.match(await sw.text('/tocar?item=a'), /nuevo\.js/);
  assert.equal(await sw.text('/_next/static/chunks/nuevo.js'), 'nuevo');
});

test('si falta un archivo, o la respuesta no sirve, sigue la copia anterior completa', async () => {
  const sw = worker();
  await sw.dispatch('install');
  sw.net.pages = { ...PAGES, '/tocar': '<script src="/_next/static/chunks/falta.js">' };
  await sw.dispatch('message', { data: { type: 'GUARDAR_TOCAR' } });
  sw.net.mode = 'broken';
  await sw.dispatch('message', { data: { type: 'GUARDAR_TOCAR' } });
  sw.net.mode = 'down';
  await sw.dispatch('message', { data: { type: 'GUARDAR_TOCAR' } });
  assert.equal(await sw.text('/tocar?item=a'), HTML);
});

test('si «Tocar» no se pudo guardar, el service worker se instala igual', async () => {
  const sw = worker({ '/offline': PAGES['/offline'] });
  await sw.dispatch('install');
  assert.deepEqual(paths(sw), ['/offline']);
  sw.net.mode = 'down';
  await assert.rejects(sw.get('/tocar?item=a').then((answer) => answer));
});

test('al activarse borra la caché anterior y deja la nueva', async () => {
  const sw = worker();
  for (const name of ['renuevo-v3', 'renuevo-compartido']) sw.stores.set(name, new Map());
  await sw.dispatch('install');
  await sw.dispatch('activate');
  assert.deepEqual([...sw.stores.keys()].sort(), ['renuevo-compartido', 'renuevo-v4']);
  sw.net.mode = 'down';
  assert.equal(await sw.text('/tocar?item=a'), HTML);
});

test('lo que se le pide a Supabase no pasa por la caché: un tono guardado no puede volver como recién leído', async () => {
  const sw = worker();
  const url = 'https://ejemplo.supabase.co/rest/v1/service_songs?select=*';
  assert.equal(await sw.dispatch('fetch', { request: new Request(url) }), undefined);
  assert.deepEqual(sw.net.fetched, []);
});

test('una versión nueva no recarga «Tocar»: espera a que se salga', () => {
  const register = read('src/components/ServiceWorkerRegister.tsx');
  assert.match(register, /\['\/tocar', '\/cantar', '\/registro-vocal', '\/acordes'\]\.includes\(usePathname\(\)\)/);
  assert.equal(register.match(/location\.reload/g).length, 1);
  assert.match(register, /if \(playingRef\.current\)/);
});

test('la primera vez que se abre la app no se recarga: no hay versión anterior', () => {
  const register = read('src/components/ServiceWorkerRegister.tsx');
  assert.match(register, /let firstVisit = !navigator\.serviceWorker\.controller;/);
  assert.match(register, /if \(!firstVisit\) reloadWhenPossible\(\);\s*firstVisit = false;/);
});

test('«Tocar» trae todo su código de entrada', () => {
  for (const file of ['src/app/tocar/page.tsx', 'src/components/play/PlayScreen.tsx', 'src/hooks/usePlayList.ts', 'src/hooks/useLiveService.ts'])
    assert.doesNotMatch(read(file), /dynamic\(|import\(/, file);
});
