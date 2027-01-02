import assert from 'node:assert/strict';
import test from 'node:test';
import { CHUNK, createLoader, tidy } from '../src/lib/sing/video/loader.ts';
import { createStemFile, STEM_NAMES } from '../src/lib/sing/video/file.ts';
import { makeStems } from './helpers/stems.mjs';

const settle = async (times = 30) => {
  for (let i = 0; i < times; i++) await new Promise((done) => setImmediate(done));
};
/** Las esperas cortas pasan enseguida. Las largas quedan anotadas. */
let later = [];
const waits = (run, ms) => (ms < 5000 ? setImmediate(run) : later.push(run));

test('encuentra cada pista de cada cuadro', () => {
  const bytes = makeStems();
  const file = createStemFile(bytes.length);
  file.put(0, bytes);
  assert.deepEqual(file.header.stems, STEM_NAMES);
  for (const f of [0, 1, 49, 50, 137, 199]) for (const stem of [0, 3, 5]) assert.deepEqual([...file.packet(stem, f).subarray(0, 3)], [stem, f & 255, f >> 8]);
});

test('antes del comienzo y después del final no hay nada, y no es que falte bajar', () => {
  const bytes = makeStems();
  const file = createStemFile(bytes.length);
  file.put(0, bytes);
  assert.equal(file.packet(0, -1), 'silence');
  assert.equal(file.packet(0, 200), 'silence');
});

test('lo que todavía no bajó se sabe, y lo que bajó salteado se puede usar', () => {
  const bytes = makeStems({ frames: 400, pad: 60 });
  const file = createStemFile(bytes.length);
  file.put(0, bytes.subarray(0, 12000));
  assert.ok(file.header);
  assert.equal(file.packet(2, 399), null);
  const from = file.offsetAt(7);
  file.put(from, bytes.subarray(from));
  assert.deepEqual([...file.packet(2, 399).subarray(0, 3)], [2, 399 & 255, 1]);
  assert.equal(file.packet(2, 200), null);
  assert.equal(file.has(7, 1), true);
  assert.equal(file.has(3, 1), false);
  assert.equal(file.has(7, 60), true, 'después del final no falta nada');
});

test('un archivo de otra clase se rechaza', () => {
  const file = createStemFile(2000);
  assert.throws(() => file.put(0, new Uint8Array(2000)), /pistas/);
});

/** Un servidor con un archivo. `fail`: cuántas veces falla antes de andar. */
function server(bytes, { fail = 0 } = {}) {
  const asked = [];
  return {
    asked,
    fetch: async (url, { headers }) => {
      const [from, to] = headers.Range.match(/\d+/g).map(Number);
      asked.push(from / CHUNK);
      if (fail-- > 0) throw new Error('sin red');
      return new Response(bytes.slice(from, to + 1), { status: 206 });
    },
  };
}
const shelf = () => {
  const saved = new Map();
  return { saved, match: async (key) => saved.get(key)?.clone(), put: async (key, response) => void saved.set(key, response) };
};
const big = new Uint8Array(CHUNK * 5 + 100).map((_, i) => i % 251);

test('baja primero desde donde va a sonar y después completa el resto', async () => {
  const { asked, fetch } = server(big);
  const got = new Uint8Array(big.length);
  const loader = createLoader({ url: 'x', name: 'n', size: big.length, fetch, cache: null, wait: waits, onChunk: (at, data) => got.set(data, at), onFail: assert.fail });
  loader.focus(CHUNK * 3 + 5);
  await settle(80);
  assert.deepEqual(asked.slice(0, 4), [0, 3, 4, 5], 'el encabezado siempre va primero');
  assert.deepEqual([...asked].sort(), [0, 1, 2, 3, 4, 5]);
  assert.deepEqual(got, big);
});

test('el primer pedazo va solo: con señal floja, así empieza antes', async () => {
  const { asked, fetch } = server(big);
  let open;
  const slow = new Promise((done) => (open = done));
  const loader = createLoader({ url: 'x', name: 'n', size: big.length, fetch: async (...all) => { const answer = await fetch(...all); await slow; return answer; }, cache: null, wait: waits, onChunk() {}, onFail: assert.fail });
  loader.focus(0);
  await settle(20);
  assert.deepEqual(asked, [0]);
  open();
  await settle(80);
  assert.equal(asked.length, 6);
});

test('la segunda vez sale de lo guardado, sin internet', async () => {
  const cache = shelf();
  const first = server(big);
  createLoader({ url: 'x', name: 'n', size: big.length, fetch: first.fetch, cache, wait: waits, onChunk() {}, onFail: assert.fail }).focus(0);
  await settle(80);
  const got = new Uint8Array(big.length);
  createLoader({ url: 'otra dirección', name: 'n', size: big.length, fetch: () => assert.fail('pidió a la red'), cache, wait: waits, onChunk: (at, data) => got.set(data, at), onFail: assert.fail }).focus(0);
  await settle(80);
  assert.deepEqual(got, big);
});

test('un corte corto se reintenta; uno largo avisa una sola vez', async () => {
  let fails = 0;
  const shaky = server(big, { fail: 2 });
  let chunks = 0;
  createLoader({ url: 'x', name: 'n', size: big.length, fetch: shaky.fetch, cache: null, wait: waits, onChunk: () => chunks++, onFail: () => fails++ }).focus(0);
  await settle(80);
  assert.deepEqual([chunks, fails], [6, 0]);
  const dead = server(big, { fail: Infinity });
  createLoader({ url: 'x', name: 'n', size: big.length, fetch: dead.fetch, cache: null, wait: waits, onChunk() {}, onFail: () => fails++ }).focus(0);
  await settle(80);
  assert.equal(fails, 1);
});

test('si vuelve internet mientras suena, sigue bajando solo', async () => {
  later = [];
  const back = server(big, { fail: 4 });
  const got = new Set();
  createLoader({ url: 'x', name: 'n', size: big.length, fetch: back.fetch, cache: null, wait: waits, onChunk: (at) => got.add(at), onFail() {} }).focus(0);
  await settle(80);
  assert.equal(got.size < 6, true);
  later.forEach((run) => run());
  await settle(80);
  assert.equal(got.size, 6);
});

test('si el servidor manda otra cosa, no se usa ni se guarda', async () => {
  const cache = shelf();
  let fails = 0;
  createLoader({ url: 'x', name: 'n', size: big.length, fetch: async () => new Response('no está', { status: 404 }), cache, wait: waits, onChunk: assert.fail, onFail: () => fails++ }).focus(0);
  await settle(80);
  assert.deepEqual([fails, cache.saved.size], [1, 0]);
});

test('un pedazo guardado que no sirve se baja de nuevo', async () => {
  const cache = shelf();
  const run = async () => {
    const { asked, fetch } = server(big);
    const got = new Uint8Array(big.length);
    createLoader({ url: 'x', name: 'n', size: big.length, fetch, cache, wait: waits, onChunk: (at, data) => got.set(data, at), onFail: assert.fail }).focus(0);
    await settle(80);
    assert.deepEqual(got, big);
    return asked;
  };
  await run();
  cache.saved.set([...cache.saved.keys()][2], new Response(new Uint8Array(7)));
  assert.equal((await run()).length, 1);
  assert.equal((await run()).length, 0);
});

test('si la canción se vuelve a hacer, no se mezcla con la guardada', async () => {
  const cache = shelf();
  for (const bytes of [big, big.slice(0, CHUNK * 3 + 9)]) {
    const { asked, fetch } = server(bytes);
    createLoader({ url: 'x', name: 'n', size: bytes.length, fetch, cache, wait: waits, onChunk() {}, onFail: assert.fail }).focus(0);
    await settle(80);
    assert.equal(asked.length, Math.ceil(bytes.length / CHUNK));
  }
});

test('en el celular quedan las últimas canciones: las más viejas dejan el lugar', async () => {
  let keys = ['a', 'b', 'c', 'd'].flatMap((song) => [0, 1].map((i) => ({ url: `https://x/pistas/${song}/1.pistas?pedazo=${i}` })));
  const cache = { keys: async () => keys, delete: async (key) => { keys = keys.filter((each) => each !== key); } };
  await tidy(cache, 'a/1.pistas', 3);
  assert.deepEqual([...new Set(keys.map(({ url }) => url.match(/pistas\/(\w)/)[1]))], ['a', 'c', 'd']);
  await tidy({ keys: async () => { throw new Error('no'); } }, 'a', 3);
});
