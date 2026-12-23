import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { LaCuerdaRefused, LaCuerdaTimeUp, searchLaCuerda } from '../src/lib/lacuerda.ts';

const at = (path) => `https://acordes.lacuerda.net/${path}`;
const PAGES = {
  [at('los_de_prueba/')]: '<li><a href="luz">Luz de mi camino <em>acordes</em></a></li>',
  [at('los_de_prueba/luz')]: '<a href="luz.shtml">1</a><a href="luz-2.shtml">2</a>',
  [at('los_de_prueba/luz.shtml')]: '<pre><A>D</A>   <A>A</A>\nLuz de mi camino</pre>',
  [at('los_de_prueba/luz-2.shtml')]: '<pre><A>G</A>   <A>D</A>\nLuz de mi camino</pre>',
};

/** `failAt`: en qué pedido (desde 1) falla, y con qué. */
function reader(failAt = 0, error = null) {
  let count = 0;
  return async (url) => {
    if (++count === failAt) throw error;
    return PAGES[url] ?? null;
  };
}
const search = (read, title = 'Luz de mi camino', artist = 'Los de Prueba') => searchLaCuerda(title, artist, read);

test('devuelve las versiones con su dirección y su texto', async () => {
  const { status, body } = await search(reader());
  assert.equal(status, 200);
  assert.deepEqual(body, {
    result: 'found',
    title: 'Luz de mi camino',
    exact: true,
    versions: [
      { version: 1, url: at('los_de_prueba/luz.shtml'), text: 'D   A\nLuz de mi camino' },
      { version: 2, url: at('los_de_prueba/luz-2.shtml'), text: 'G   D\nLuz de mi camino' },
    ],
    more: false,
  });
});

test('lo que no está no es un error', async () => {
  assert.deepEqual((await search(reader(), 'Otra cosa')).body, { result: 'missing' });
  assert.deepEqual((await search(reader(), 'Luz de mi camino', '')).body, { result: 'missing' });
});

test('sin título, o con uno larguísimo, no busca', async () => {
  const never = async () => assert.fail('no tenía que pedir nada');
  assert.equal((await search(never, ' ')).status, 400);
  assert.equal((await search(never, 'a'.repeat(201))).status, 400);
  assert.equal((await search(never, 'Luz', 'a'.repeat(201))).status, 400);
});

test('con un rechazo lo dice y no muestra nada a medias', async () => {
  for (const failAt of [1, 4]) {
    const { status, body } = await search(reader(failAt, new LaCuerdaRefused()));
    assert.equal(status, 503);
    assert.deepEqual(body, { result: 'refused', error: 'No pudimos leer La Cuerda ahora' });
  }
});

test('si se acaba el tiempo, da lo que llegó y avisa que falta', async () => {
  const late = await search(reader(4, new LaCuerdaTimeUp()));
  assert.equal(late.status, 200);
  assert.equal(late.body.versions.length, 1);
  assert.equal(late.body.more, true);
  const nothing = await search(reader(2, new LaCuerdaTimeUp()));
  assert.equal(nothing.status, 504);
  assert.equal(nothing.body.result, 'slow');
});

test('otro error también dice que no se pudo leer, sin detalles', async () => {
  const { status, body } = await search(reader(1, new Error('dato interno')));
  assert.equal(status, 502);
  assert.deepEqual(body, { result: 'error', error: 'No pudimos leer La Cuerda ahora' });
});

test('la ruta corta a los 25 s y guarda los índices 7 días y las páginas 1 día', () => {
  const route = readFileSync('src/app/api/lacuerda/route.ts', 'utf8');
  assert.match(route, /25_000/);
  assert.match(route, /unstable_cache\(/);
  assert.match(route, /kind === 'index' \? 7 \* DAY : DAY/);
  assert.match(route, /const DAY = 86_400/);
  // Un solo turno para todas las búsquedas: si fuera uno por pedido, no habría 5 s entre dos personas.
  assert.match(route, /^const request = createRequester\(\);/m);
  assert.match(route, /export const maxDuration = 30/);
});

test('/acordes busca sola únicamente si la canción no tiene acordes', () => {
  const page = readFileSync('src/app/acordes/page.tsx', 'utf8');
  assert.match(page, /<LaCuerdaPicker/);
  assert.match(page, /!loaded\.chart &&/);
  const picker = readFileSync('src/components/chart/LaCuerdaPicker.tsx', 'utf8');
  assert.match(picker, /source: 'lacuerda'/);
  assert.match(picker, /reviewed: false/);
  assert.match(picker, /<ChartPreview/);
  assert.doesNotMatch(picker, /dangerouslySetInnerHTML/);
});
