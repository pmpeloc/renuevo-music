import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test, { mock } from 'node:test';
import { importChart } from '../src/lib/chartImport.ts';
import {
  LaCuerdaRefused,
  LaCuerdaTimeUp,
  artistNames,
  artistSlug,
  createRequester,
  decodePage,
  eachVersion,
  findSong,
  matchSong,
  parseArtistIndex,
  parseVersion,
  parseVersions,
  songUrl,
  versionUrl,
} from '../src/lib/lacuerda.ts';
import { importSongs, readOptions } from '../scripts/importar-lacuerda.mjs';

// Páginas armadas acá, con la estructura anotada en el plan. La letra y los artistas son inventados.
const INDEX = `
<ul class=nav><li><a href="/">Inicio</a></li><li><a href="https://ejemplo.com/luz">Otro sitio</a></li></ul>
<ul>
<li><a href="luz_de_mi_camino">Luz de mi camino <em>acordes</em></A></li>
<li id=r2><A HREF='cuando_llega'>Cu&aacute;ndo llega la ma&ntilde;ana <em>acordes</em></A></li>
<li><a href="../otro/tema">Afuera <em>acordes</em></a></li>
<li><a href="luz_de_mi_camino">Luz de mi camino <em>tablatura</em></a></li>
</ul>`;
const SONG_PAGE = `
<a href="/ayuda.shtml">Ayuda</a>
<ul>
<li><a href="luz_de_mi_camino-2.shtml">Versión 2</a><pre><A>D</A>\nadelanto</pre></li>
<li><a href="luz_de_mi_camino.shtml">Versión 1</a></li>
<li><a href="luz_de_mi_camino-4.shtml#x">Versión 4</a> <a href="luz_de_mi_camino-2.shtml">ver</a></li>
</ul>`;
const page = (chart) => `<html><body><pre>Un aviso cualquiera</pre><div><PRE id=t_body>${chart}</PRE></div></body></html>`;
const CHART = '\n<A>D</A>            <A>A</A>\nLuz de mi camino\n<a>Bm</a>          <a>G</a>\nfuerza en mi peque&ntilde;ez &amp; fe\n';

// ── Artista y canción ──────────────────────────────────────────────────────

test('el artista pasa a la forma que usa la dirección', () => {
  assert.equal(artistSlug('Jesús Adrián Romero'), 'jesus_adrian_romero');
  assert.equal(artistSlug('  ¡Los Ñandúes! '), 'los_nandues');
  assert.equal(artistSlug('../../etc'), 'etc');
  assert.equal(artistSlug('???'), '');
});

test('con más de un artista, se prueba cada uno', () => {
  assert.deepEqual(artistNames('Ana Prueba, Los de Prueba'), ['Ana Prueba', 'Los de Prueba']);
  assert.deepEqual(artistNames('Ana Prueba feat. Beto'), ['Ana Prueba', 'Beto']);
  // «y» y «&» también pueden ser parte del nombre: primero, entero.
  assert.deepEqual(artistNames('Ana y Beto'), ['Ana y Beto', 'Ana', 'Beto']);
  assert.deepEqual(artistNames('Los de Prueba'), ['Los de Prueba']);
  assert.deepEqual(artistNames(null), []);
  assert.deepEqual(artistNames(' , '), []);
});

test('el índice da las canciones del artista y nada más', () => {
  assert.deepEqual(parseArtistIndex(INDEX), [
    { slug: 'luz_de_mi_camino', title: 'Luz de mi camino' },
    { slug: 'cuando_llega', title: 'Cuándo llega la mañana' },
  ]);
  assert.deepEqual(parseArtistIndex('<p>nada</p>'), []);
});

test('el título coincide sin tildes, mayúsculas, signos ni lo que va entre paréntesis', () => {
  const index = [
    { slug: 'luz', title: 'Luz de mi camino' },
    { slug: 'manana', title: 'Cuando llega la mañana (en vivo)' },
  ];
  assert.deepEqual(matchSong('¡LUZ, de mi Camino!', index), { slug: 'luz', exact: true });
  assert.deepEqual(matchSong('Cuándo llega la manana', index), { slug: 'manana', exact: true });
  assert.deepEqual(matchSong('Luz de mi camino (Acústico)', index), { slug: 'luz', exact: true });
});

test('una coincidencia parcial lo dice, y con dudas no elige', () => {
  const index = [
    { slug: 'luz', title: 'Luz de mi camino' },
    { slug: 'santo', title: 'Santo' },
    { slug: 'fuerza_1', title: 'Fuerza en mi pelear hoy' },
    { slug: 'fuerza_2', title: 'Fuerza en mi pelear siempre' },
  ];
  assert.deepEqual(matchSong('Luz de mi camino eterno', index), { slug: 'luz', exact: false });
  assert.deepEqual(matchSong('Fuerza en mi pelear hoy y siempre', index), { slug: 'fuerza_1', exact: false });
  assert.equal(matchSong('Fuerza en mi pelear', index), null, 'dos candidatas');
  assert.equal(matchSong('Santo es el que viene', index), null, 'una sola palabra no alcanza');
  assert.equal(matchSong('De mi', index), null, 'palabras que están en todos lados');
  assert.equal(matchSong('Luz de tu camino', index), null, 'parecida no es la misma');
  assert.equal(matchSong('(intro)', index), null);
  assert.equal(matchSong('Luz', []), null);
});

test('si dos se distinguen solo por el paréntesis, vale la que coincide entera', () => {
  const index = [
    { slug: 'vivo', title: 'Luz de mi camino (en vivo)' },
    { slug: 'estudio', title: 'Luz de mi camino' },
  ];
  assert.equal(matchSong('Luz de mi camino', index)?.slug, 'estudio');
  assert.equal(matchSong('Luz de mi camino (en vivo)', index)?.slug, 'vivo');
  assert.equal(matchSong('Luz de mi camino (remix)', index), null);
});

// ── Versiones ──────────────────────────────────────────────────────────────

test('las versiones van en el orden de la página, sin repetir', () => {
  assert.deepEqual(parseVersions(SONG_PAGE), [2, 1, 4]);
  assert.deepEqual(parseVersions('<p>nada</p>'), []);
});

test('las direcciones se arman solo con letras, números y guion bajo', () => {
  assert.equal(songUrl('los_de_prueba', 'luz'), 'https://acordes.lacuerda.net/los_de_prueba/luz');
  assert.equal(versionUrl('los_de_prueba', 'luz', 1), 'https://acordes.lacuerda.net/los_de_prueba/luz.shtml');
  assert.equal(versionUrl('los_de_prueba', 'luz', 3), 'https://acordes.lacuerda.net/los_de_prueba/luz-3.shtml');
  for (const bad of ['../x', 'a/b', 'a.b', 'A', '', 'a?b', '@otro']) {
    assert.throws(() => versionUrl(bad, 'luz', 1));
    assert.throws(() => versionUrl('ana', bad, 1));
  }
  for (const bad of [0, -1, 1.5, NaN]) assert.throws(() => versionUrl('ana', 'luz', bad));
});

test('una versión sale con sus columnas, lista para importar', () => {
  const text = parseVersion(page(CHART));
  assert.equal(text, 'D            A\nLuz de mi camino\nBm          G\nfuerza en mi pequeñez & fe');
  const { body, suggestedKey } = importChart(text);
  assert.equal(suggestedKey, 'D');
  assert.match(body, /\[D\]Luz de mi cam\[A\]ino/);
});

test('entre varios <pre> vale el que tiene acordes; sin ninguno, null', () => {
  const two = `<pre>${'Un texto larguísimo sin acordes.\n'.repeat(20)}</pre>${page(CHART)}`;
  assert.match(parseVersion(two), /^D {12}A\n/);
  assert.equal(parseVersion('<pre>Luz de mi camino\nsiempre</pre>'), null);
  assert.equal(parseVersion('<p>D A</p>'), null);
});

test('lo que venga en la página queda como texto', () => {
  const text = parseVersion(page('<script>alert(1)</script><A>D</A>  <A>G</A><br>&lt;b&gt;Luz<!-- nota -->'));
  assert.equal(text, 'D  G\n<b>Luz');
});

test('la página se lee con la codificación que declara', () => {
  const latin = Uint8Array.from('mañana', (c) => c.charCodeAt(0));
  const utf8 = new TextEncoder().encode('mañana');
  assert.equal(decodePage(latin, 'text/html; charset=ISO-8859-1'), 'mañana');
  assert.equal(decodePage(utf8, 'text/html; charset=utf-8'), 'mañana');
  assert.equal(decodePage(utf8, null), 'mañana');
  assert.equal(decodePage(latin, null), 'mañana', 'sin declarar y con bytes que no son UTF-8');
  const meta = Uint8Array.from('<meta charset="windows-1252">mañana', (c) => c.charCodeAt(0));
  assert.match(decodePage(meta, 'text/html'), /mañana$/);
});

// ── Pedidos: de a uno, con 5 s entre medio ─────────────────────────────────

const flush = () => new Promise((done) => setImmediate(done));

/** Corre el reloj simulado hasta que `promise` termine. */
async function settle(promise, step = 100) {
  let done = false;
  promise.then(() => (done = true), () => (done = true));
  for (let i = 0; !done && i < 5000; i++) {
    await flush();
    if (!done) mock.timers.tick(step);
  }
  assert.ok(done, 'no terminó');
  return promise;
}

function withClock(body) {
  return async () => {
    mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1_000_000 });
    try {
      await body();
    } finally {
      mock.timers.reset();
    }
  };
}

/** Un sitio de mentira. `answers`: dirección → contenido, número de error o función. */
function fakeSite(answers) {
  const calls = [];
  return {
    calls,
    fetch: async (url, init) => {
      calls.push({ url, at: Date.now(), init });
      const answer = answers[url];
      if (typeof answer === 'function') return answer(init);
      if (typeof answer === 'number') return new Response('', { status: answer });
      return answer === undefined
        ? new Response('no está', { status: 404 })
        : new Response(answer, { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
    },
  };
}

test('espera 5 s entre consultas, también si llegan juntas, y se identifica', withClock(async () => {
  const site = fakeSite({ 'https://acordes.lacuerda.net/a/': 'a', 'https://acordes.lacuerda.net/b/': 'b' });
  const request = createRequester(site.fetch);
  const all = Promise.all(['a', 'b', 'c'].map((s) => request(`https://acordes.lacuerda.net/${s}/`)));
  assert.deepEqual(await settle(all), ['a', 'b', null]);
  const [one, two, three] = site.calls;
  assert.ok(two.at - one.at >= 5000 && three.at - two.at >= 5000);
  assert.equal(new Headers(one.init.headers).get('User-Agent'), 'RenuevoMusic/1.0');
  assert.equal(one.init.redirect, 'manual');
}));

test('no sale de acordes.lacuerda.net', withClock(async () => {
  const site = fakeSite({});
  const request = createRequester(site.fetch);
  for (const url of ['https://ejemplo.com/', 'http://acordes.lacuerda.net/a/', 'https://acordes.lacuerda.net.ejemplo.com/']) {
    await assert.rejects(settle(request(url)), /acordes\.lacuerda\.net/);
  }
  assert.equal(site.calls.length, 0);
}));

for (const status of [403, 429]) {
  test(`con ${status} no insiste, ni con lo que ya estaba esperando`, withClock(async () => {
    const site = fakeSite({ 'https://acordes.lacuerda.net/a/': status });
    const request = createRequester(site.fetch);
    const results = await settle(Promise.allSettled(['a', 'b'].map((s) => request(`https://acordes.lacuerda.net/${s}/`))));
    assert.ok(results.every(({ reason }) => reason instanceof LaCuerdaRefused));
    await assert.rejects(settle(request('https://acordes.lacuerda.net/c/')), LaCuerdaRefused);
    assert.equal(site.calls.length, 1);
  }));
}

test('un error del sitio o de la red no es «no está»', withClock(async () => {
  const site = fakeSite({
    'https://acordes.lacuerda.net/a/': 500,
    'https://acordes.lacuerda.net/b/': () => Promise.reject(new TypeError('fetch failed')),
  });
  const request = createRequester(site.fetch);
  await assert.rejects(settle(request('https://acordes.lacuerda.net/a/')), /500/);
  await assert.rejects(settle(request('https://acordes.lacuerda.net/b/')), /fetch failed/);
}));

test('corta a la hora indicada, esperando turno o con el sitio colgado', withClock(async () => {
  const hung = (init) => new Promise((_, reject) => init.signal.addEventListener('abort', () => reject(init.signal.reason)));
  const site = fakeSite({ 'https://acordes.lacuerda.net/a/': hung });
  const request = createRequester(site.fetch);
  const start = Date.now();
  const results = await settle(
    Promise.allSettled(['a', 'b'].map((s) => request(`https://acordes.lacuerda.net/${s}/`, start + 8000))),
  );
  assert.ok(results.every(({ reason }) => reason instanceof LaCuerdaTimeUp));
  assert.ok(Date.now() - start <= 8200);
  assert.equal(site.calls.length, 1, 'el segundo no llegó a salir');
}));

// ── Búsqueda completa ──────────────────────────────────────────────────────

const at = (path) => `https://acordes.lacuerda.net/${path}`;
const SITE = {
  [at('los_de_prueba/')]: INDEX,
  [at('los_de_prueba/luz_de_mi_camino')]: SONG_PAGE,
  [at('los_de_prueba/luz_de_mi_camino-2.shtml')]: page('Sin acordes'),
  [at('los_de_prueba/luz_de_mi_camino.shtml')]: page(CHART),
  [at('los_de_prueba/luz_de_mi_camino-4.shtml')]: page('<A>G</A>  <A>D</A>\nLuz de mi camino'),
};
function reader(pages) {
  const asked = [];
  const read = async (url) => (asked.push(url), pages[url] ?? null);
  return { asked, read };
}

test('prueba cada artista y da las versiones que tienen acordes', async () => {
  const { asked, read } = reader(SITE);
  const found = await findSong('Luz de mi camino', 'Ana Prueba, Los de Prueba', read);
  assert.deepEqual(found, { artist: 'los_de_prueba', slug: 'luz_de_mi_camino', title: 'Luz de mi camino', exact: true });
  assert.deepEqual(asked, [at('ana_prueba/'), at('los_de_prueba/')]);
  const versions = await Array.fromAsync(eachVersion(found, read));
  assert.deepEqual(versions.map((v) => v.version), [1, 4]);
  assert.equal(versions[0].url, at('los_de_prueba/luz_de_mi_camino.shtml'));
});

test('sin artista no hay dónde buscar, y no pide nada', async () => {
  const { asked, read } = reader(SITE);
  assert.equal(await findSong('Luz de mi camino', null, read), null);
  assert.deepEqual(asked, []);
});

test('una exacta de otro artista le gana a una parcial', async () => {
  const { read } = reader({
    [at('ana/')]: '<li><a href="otra">Luz de mi camino eterno <em>acordes</em></a></li>',
    [at('beto/')]: '<li><a href="luz">Luz de mi camino <em>acordes</em></a></li>',
  });
  assert.equal((await findSong('Luz de mi camino', 'Ana, Beto', read)).artist, 'beto');
  assert.deepEqual(
    [(await findSong('Luz de mi camino', 'Ana', read)).exact, await findSong('Luz de mi camino', 'Caro', read)],
    [false, null],
  );
});

test('si la página de la canción no enlaza versiones, prueba la primera', async () => {
  const pages = { ...SITE, [at('los_de_prueba/luz_de_mi_camino')]: '<p>solo adelantos</p>' };
  const { read } = reader(pages);
  const found = await findSong('Luz de mi camino', 'Los de Prueba', read);
  assert.deepEqual((await Array.fromAsync(eachVersion(found, read))).map((v) => v.version), [1]);
});

// ── Carga inicial ──────────────────────────────────────────────────────────

const song = (id, title, artist) => ({ id, title, artist });
const SONGS = [
  song('1', 'Luz de mi camino', 'Los de Prueba'),
  song('2', 'Cuando llega la mañana', 'Los de Prueba'),
  song('3', 'Luz de mi camino eterno', 'Los de Prueba'),
  song('4', 'No está', 'Ana'),
  song('5', 'Suelta', null),
  song('6', 'Con acordes propios', 'Los de Prueba'),
];
const CATALOG = {
  ...SITE,
  [at('los_de_prueba/cuando_llega')]: '<a href="cuando_llega.shtml">1</a>',
  // Un renglón que parece de acordes y tiene uno que no se reconoce.
  [at('los_de_prueba/cuando_llega.shtml')]: page('<A>D</A> <A>A</A>\nLuz\n<A>G</A>  Hx  <A>D</A>\nCuando llega la mañana'),
};

function catalogRun(over = {}) {
  const { asked, read } = reader(over.pages ?? CATALOG);
  const saved = [];
  const written = [];
  return {
    asked,
    saved,
    written,
    go: () =>
      importSongs({
        songs: SONGS,
        charted: new Set(['6']),
        report: over.report ?? { canciones: {} },
        read: over.read ?? read,
        save: over.noSave ? null : async (draft) => (saved.push(draft), over.result ?? 'saved'),
        write: async (report) => void written.push(JSON.stringify(report)),
        log: () => {},
      }),
  };
}

test('por defecto solo informa: encontradas, dudosas, para revisar y faltantes', async () => {
  const run = catalogRun({ noSave: true });
  const { canciones } = await run.go();
  assert.deepEqual(
    Object.entries(canciones).map(([id, { estado }]) => [id, estado]).sort(),
    [['1', 'encontrada'], ['2', 'revisar'], ['3', 'dudosa'], ['4', 'faltante'], ['5', 'faltante']],
  );
  assert.equal(canciones['1'].version, 1);
  assert.equal(canciones['5'].motivo, 'No tiene artista.');
  assert.deepEqual(run.saved, []);
  // El índice de cada artista se pide una sola vez, y de las dudosas no se baja nada más.
  assert.equal(run.asked.filter((url) => url === at('los_de_prueba/')).length, 1);
  assert.doesNotMatch(run.written.at(-1), /Cuando llega la mañana\\n|fuerza en mi/, 'el informe no lleva letra');
});

test('con --guardar inserta solo las seguras, sin revisar', async () => {
  const run = catalogRun();
  const { canciones } = await run.go();
  assert.equal(run.saved.length, 1);
  const [draft] = run.saved;
  assert.deepEqual(
    [draft.song_id, draft.source, draft.reviewed, draft.updated_by, draft.original_key, draft.source_url],
    ['1', 'lacuerda', false, null, 'D', at('los_de_prueba/luz_de_mi_camino.shtml')],
  );
  assert.equal(canciones['1'].estado, 'guardada');
});

test('si alguien la cargó mientras tanto, la saltea', async () => {
  const { canciones } = await catalogRun({ result: 'conflict' }).go();
  assert.equal(canciones['1'].estado, 'ya-tenia');
});

test('un error al guardar corta sin darla por guardada', async () => {
  const run = catalogRun({ result: 'error' });
  await assert.rejects(run.go(), /guardar/);
  assert.notEqual(JSON.parse(run.written.at(-1) ?? '{"canciones":{}}').canciones['1']?.estado, 'guardada');
});

test('se retoma: lo resuelto no se vuelve a pedir y lo encontrado baja solo su versión', async () => {
  const report = await catalogRun({ noSave: true }).go();
  const again = catalogRun({ noSave: true, report: structuredClone(report) });
  await again.go();
  assert.deepEqual(again.asked, []);
  const saving = catalogRun({ report: structuredClone(report) });
  await saving.go();
  assert.deepEqual(saving.asked, [at('los_de_prueba/luz_de_mi_camino.shtml')]);
  assert.equal(saving.saved.length, 1);
});

test('al primer rechazo corta, con lo que llevaba ya escrito', async () => {
  let left = 4;
  const run = catalogRun({
    read: async (url) => {
      if (left-- === 0) throw new LaCuerdaRefused();
      return CATALOG[url] ?? null;
    },
  });
  await assert.rejects(run.go(), LaCuerdaRefused);
  const { canciones } = JSON.parse(run.written.at(-1));
  assert.ok(Object.keys(canciones).length > 0 && Object.keys(canciones).length < 5);
  assert.ok(left < 0 && left > -2, 'no siguió pidiendo');
});

test('el informe va fuera del repo, y sin él no arranca', () => {
  const root = resolve('.');
  assert.deepEqual(readOptions(['--informe', '../informe.json'], root), { guardar: false, informe: resolve('../informe.json') });
  assert.equal(readOptions(['--guardar', '--informe', '../i.json'], root).guardar, true);
  assert.throws(() => readOptions([], root), /--informe/);
  assert.throws(() => readOptions(['--informe', 'docs/i.json'], root), /fuera del repo/);
  assert.throws(() => readOptions(['--informe', '../i.json', '--guarda'], root));
});

test('el script no actualiza ni borra: guarda por saveChart sin versión, que es un insert', () => {
  const script = readFileSync('scripts/importar-lacuerda.mjs', 'utf8');
  assert.match(script, /saveChart\(draft, null\)/);
  assert.doesNotMatch(script, /\.(?:update|upsert|delete|insert)\(/);
});
