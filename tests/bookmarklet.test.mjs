import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import { bookmarkletCode } from '../src/lib/bookmarklet.ts';
import { incomingFromHash, readIncoming } from '../src/lib/incoming.ts';

const ORIGIN = 'https://music.ejemplo.com';
const CHART = 'D            A\nLuz de mi camino\nBm         G\nfuerza en mi pelear';

/** Toca el botón en una página de mentira. Cualquier cosa que no esté acá, si la usa, falla. */
function press({ pres = [CHART], visible = '', title = 'Luz de mi camino - Los de Prueba - Cifra Club', popup = true } = {}) {
  const opened = [];
  const alerts = [];
  const location = { href: 'https://www.cifraclub.com.br/los-de-prueba/luz/' };
  const code = bookmarkletCode(ORIGIN);
  assert.ok(code.startsWith('javascript:'));
  vm.runInNewContext(decodeURIComponent(code.slice('javascript:'.length)), {
    document: {
      title,
      body: { innerText: visible },
      querySelectorAll: (selector) => (assert.equal(selector, 'pre'), pres.map((textContent) => ({ textContent, innerText: textContent.slice(0, 20) }))),
    },
    location,
    open: (url) => (opened.push(url), popup ? {} : null),
    alert: (text) => alerts.push(text),
    URLSearchParams,
  });
  const url = opened[0];
  return { opened, alerts, location, raw: url && incomingFromHash(new URL(url).hash) };
}

test('manda el <pre> más largo, el título y la dirección, todo después del #', () => {
  const { opened, raw } = press({ pres: ['Em', CHART, 'corto'] });
  assert.equal(opened.length, 1);
  const url = new URL(opened[0]);
  assert.equal(url.origin + url.pathname + url.search, `${ORIGIN}/recibir`, 'nada de la canción le llega al servidor');
  assert.deepEqual(raw, {
    text: CHART,
    url: 'https://www.cifraclub.com.br/los-de-prueba/luz/',
    title: 'Luz de mi camino - Los de Prueba - Cifra Club',
  });
  assert.equal(readIncoming(raw).source, 'cifraclub');
});

test('manda la canción entera aunque la página todavía no haya dibujado el final', () => {
  const long = `${CHART}\n`.repeat(40).trim();
  assert.equal(press({ pres: [long] }).raw.text, long);
});

test('suma los renglones visibles de tono y capo, y ningún otro', () => {
  const visible = [
    'Tom Prueba', 'Entrar', 'Tom: D', 'capo', 'Capotraste na 2ª casa', 'Tono:', 'G', 'Capital de Prueba 3', CHART, 'Tom: D',
  ].join('\n');
  assert.equal(press({ visible }).raw.text, `Tom: D\nCapotraste na 2ª casa\nTono: G\n${CHART}`);
  // Si ya está adentro del cifrado, no se repite.
  const own = `Tom: D\n${CHART}`;
  assert.equal(press({ pres: [own], visible: own }).raw.text, own);
});

test('si el navegador no deja abrir otra pestaña, usa la misma', () => {
  const { opened, location } = press({ popup: false });
  assert.equal(location.href, opened[0]);
});

test('en una página sin cifrado lo dice y no abre nada', () => {
  for (const pres of [[], ['  \n ']]) {
    const { opened, alerts } = press({ pres });
    assert.deepEqual(opened, []);
    assert.equal(alerts.length, 1);
  }
});

test('uno enorme se corta apenas pasado el límite, para que /recibir lo rechace', () => {
  assert.equal(press({ pres: ['D '.repeat(200_000)] }).raw.text.length, 102_401);
});

test('no hace pedidos ni lee nada más', () => {
  const code = decodeURIComponent(bookmarkletCode(ORIGIN));
  assert.doesNotMatch(code, /fetch|XMLHttp|sendBeacon|WebSocket|cookie|Storage|import|createElement|\.click|submit/);
  assert.throws(() => bookmarkletCode('javascript:alert(1)'));
});

test('el botón se pone con setAttribute, porque React bloquea javascript: en href', () => {
  const page = readFileSync('src/app/completar/page.tsx', 'utf8');
  assert.match(page, /setAttribute\('href', bookmarkletCode\(window\.location\.origin\)\)/);
  assert.match(page, /Enviar a Renuevo Music/);
});
