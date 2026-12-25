import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { capoOf, loadCapos, mergeCapos, setCapo, syncCapos } from '../src/lib/capo.ts';
import { parseChart } from '../src/lib/chart.ts';
import { editHref, playHref } from '../src/lib/chartLinks.ts';
import { capoText, followRoute, shownLines } from '../src/lib/playView.ts';
import { directorsInOrder, songsInOrder } from '../src/lib/serviceOrder.ts';

const read = (file) => readFileSync(file, 'utf8');
const fakeStorage = () => {
  const data = new Map();
  return { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => void data.set(key, value) };
};

// ── Orden de la lista ──────────────────────────────────────────────────────

const member = (profile_id, role = 'director_alabanzas') => ({ profile_id, role });
const song = (id, profile_id, order_index) => ({ id, profile_id, order_index });

test('se pasa de canción en el mismo orden en que se ven en el servicio', () => {
  const members = [member('caro'), member('ana', 'coro'), member('beto', 'director_adoraciones')];
  const songs = [song('b1', 'beto', 0), song('x', 'ya-no-dirige', 0), song('c2', 'caro', 1), song('c1', 'caro', 0)];
  const order = (me) => songsInOrder(songs, members, me).map((s) => s.id);
  assert.deepEqual(order('ana'), ['c1', 'c2', 'b1', 'x']);
  assert.deepEqual(order('beto'), ['b1', 'c1', 'c2', 'x']);
  assert.deepEqual(directorsInOrder(members, 'beto').map((m) => m.profile_id), ['beto', 'caro']);
});

test('quienes dirigen van como se los sumó, aunque la base los devuelva en otro orden', () => {
  const members = [{ ...member('nati'), created_at: '2026-12-26T00:00:02Z' }, { ...member('marcos'), created_at: '2026-12-26T00:00:01Z' }];
  assert.deepEqual(directorsInOrder(members, null).map((m) => m.profile_id), ['marcos', 'nati']);
  assert.deepEqual(directorsInOrder(members, 'nati').map((m) => m.profile_id), ['nati', 'marcos']);
});

test('quien dirige alabanzas y adoraciones no repite sus canciones', () => {
  const members = [member('caro'), member('caro', 'director_adoraciones')];
  assert.deepEqual(songsInOrder([song('c1', 'caro', 0)], members, null).map((s) => s.id), ['c1']);
});

test('los enlaces llevan el servicio solo si vienen de uno', () => {
  assert.equal(playHref({ songId: 's' }), '/tocar?cancion=s');
  assert.equal(playHref({ songId: 's', serviceId: 'v', itemId: 'i' }), '/tocar?servicio=v&item=i');
  assert.equal(editHref({ songId: 's', serviceId: 'v', itemId: 'i' }), '/acordes?cancion=s&servicio=v&item=i');
});

// ── Capo ───────────────────────────────────────────────────────────────────

const capoClient = (fail = false) => {
  const rows = [];
  return { rows, down: fail, from: () => ({
    upsert: async function (row) { return this.owner.down ? { error: { message: 'sin red' } } : (this.owner.rows.push(row), { error: null }); },
  }) };
};
const client = (fail) => {
  const c = capoClient(fail);
  const from = c.from;
  c.from = () => Object.assign(from(), { owner: c });
  return c;
};

test('el capo queda en el teléfono aunque no haya red, y se manda al volver a abrir', async () => {
  const storage = fakeStorage();
  const server = client(true);
  setCapo('caro', 'luz', 2, storage);
  await syncCapos('caro', server, storage);
  assert.equal(capoOf(loadCapos('caro', storage), 'luz'), 2);
  assert.deepEqual(server.rows, []);

  server.down = false;
  await syncCapos('caro', server, storage);
  assert.deepEqual(server.rows, [{ profile_id: 'caro', song_id: 'luz', capo: 2 }]);
  await syncCapos('caro', server, storage);
  assert.equal(server.rows.length, 1, 'lo que ya llegó no se manda de nuevo');
});

test('lo del servidor actualiza el teléfono, salvo lo que falta mandar', () => {
  const storage = fakeStorage();
  setCapo('caro', 'luz', 2, storage);
  mergeCapos('caro', [{ song_id: 'luz', capo: 5 }, { song_id: 'otra', capo: 3 }], storage);
  const capos = loadCapos('caro', storage);
  assert.equal(capoOf(capos, 'luz'), 2);
  assert.equal(capoOf(capos, 'otra'), 3);
  assert.equal(capoOf(capos, 'ninguna'), 0);
});

test('un cambio hecho mientras se mandaba el anterior no se pierde', async () => {
  const storage = fakeStorage();
  const sent = [];
  const slow = { from: () => ({ upsert: async (row) => {
    sent.push(row.capo);
    if (sent.length === 1) setCapo('caro', 'luz', 4, storage);
    return { error: null };
  } }) };
  setCapo('caro', 'luz', 2, storage);
  await syncCapos('caro', slow, storage);
  assert.deepEqual(sent, [2, 4]);
});

test('una canción borrada no frena a las demás, y un teléfono lleno no deja la vista dando vueltas', async () => {
  const storage = fakeStorage();
  setCapo('caro', 'borrada', 1, storage);
  setCapo('caro', 'luz', 2, storage);
  const sent = [];
  const server = { from: () => ({ upsert: async (row) => {
    sent.push(row.song_id);
    return { error: row.song_id === 'borrada' ? { code: '23503' } : null };
  } }) };
  await syncCapos('caro', server, storage);
  assert.deepEqual(sent, ['borrada', 'luz']);

  setCapo('caro', 'luz', 3, storage);
  await syncCapos('caro', server, { ...storage, setItem() { throw new Error('lleno'); } });
  assert.equal(sent.length, 3);
});

test('cada perfil del teléfono tiene su capo, y lo dañado no rompe nada', () => {
  const storage = fakeStorage();
  setCapo('caro', 'luz', 2, storage);
  assert.equal(capoOf(loadCapos('beto', storage), 'luz'), 0);
  storage.setItem('renuevo:capo', '{"caro":{"luz":{"capo":99}}}');
  assert.equal(capoOf(loadCapos('caro', storage), 'luz'), 0);
  storage.setItem('renuevo:capo', '{');
  assert.equal(capoOf(loadCapos('caro', storage), 'luz'), 0);
});

// ── Vista ──────────────────────────────────────────────────────────────────

test('cada modo muestra solo los renglones que tienen algo, sin blancos al final', () => {
  const { sections } = parseChart('{Verso 1}\n[D] [A]\n\n[D]Cuando llega\nla mañana\n\n{Coro}\n[G]Luz').chart;
  const count = (content) => shownLines(sections[0].lines, content).length;
  assert.equal(count('both'), 4);
  assert.equal(count('chords'), 2);
  assert.equal(count('lyrics'), 2);
});

test('la sección marcada avanza por el recorrido aunque se repita', () => {
  const route = ['V1', 'C', 'V2', 'C'];
  assert.equal(followRoute(route, 0, 'V1'), 0);
  assert.equal(followRoute(route, 0, 'C'), 1);
  assert.equal(followRoute(route, 2, 'C'), 3);
  assert.equal(followRoute(route, 3, 'V1'), 0);
  assert.equal(followRoute(route, 1, 'no-está'), 1);
});

test('el capo siempre dice qué se toca y qué suena', () => {
  assert.equal(capoText('G', 2, 'american'), 'Capo 2: tocás en F, suena en G');
  assert.equal(capoText('Bm', 2, 'latin'), 'Capo 2: tocás en Lam, suena en Sim');
  assert.equal(capoText('G', 0, 'degrees'), 'Sin capo: tocás y suena en G');
});

test('/tocar no depende del menú ni del perfil de la red, y se puede girar', () => {
  const page = read('src/app/tocar/page.tsx');
  assert.doesNotMatch(page, /AppShell|useActiveProfile|dynamic\(/);
  assert.match(page, /getActiveProfileId\(\)/);
  assert.match(read('src/components/play/PlayScreen.tsx'), /history\.replaceState/);
  assert.match(read('src/app/manifest.json/route.ts'), /orientation: 'any'/);
});

test('los paréntesis entre acordes no cuentan como letra', () => {
  const { lines } = parseChart('{Coro}\n( [G] [D] )\n[G]Luz (x2)').chart.sections[0];
  assert.equal(shownLines(lines, 'lyrics').length, 1);
  assert.equal(shownLines(lines, 'both').length, 2);
});

test('compartir por WhatsApp es un enlace: una ventana nueva la puede bloquear el navegador', () => {
  const page = read('src/app/service/[id]/page.tsx');
  assert.doesNotMatch(page, /window\.open\(/);
  assert.match(page, /href: `https:\/\/wa\.me\/\?text=\$\{encodeURIComponent\(shareText\)\}`/);
  assert.match(page, /<a\s+\{\.\.\.shareLink\}/);
});
