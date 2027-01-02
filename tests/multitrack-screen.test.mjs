import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { multitrackHref } from '../src/lib/chartLinks.ts';

process.env.NEXT_PUBLIC_SUPABASE_URL ??= 'https://ejemplo.supabase.co';
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??= 'clave-de-prueba';
const { loadTracked } = await import('../src/lib/sing/video/store.ts');

const read = (path) => readFileSync(path, 'utf8');
const row = read('src/components/service/SongRow.tsx');
const action = read('src/components/chart/ChartAction.tsx');
const service = read('src/app/service/[id]/page.tsx');
const page = read('src/app/cantar/page.tsx');
const multitrack = read('src/components/sing/Multitrack.tsx');
const follow = read('src/components/sing/FollowScreen.tsx');
const screen = read('src/components/sing/SingScreen.tsx');

test('el enlace a Multitrack lleva el servicio', () => {
  assert.equal(multitrackHref({ songId: 'luz', serviceId: 's', itemId: 'i' }), '/cantar?cancion=luz&servicio=s&item=i&modo=multitrack');
});

test('dice qué canciones tienen pistas; si no se puede saber, ninguna', async () => {
  const client = (answer) => ({ from: () => ({ select: () => ({ in: async () => answer }) }) });
  assert.deepEqual([...(await loadTracked(['a', 'b'], client({ data: [{ song_id: 'b' }], error: null })))], ['b']);
  assert.equal((await loadTracked(['a'], client({ data: null, error: {} }))).size, 0);
  assert.equal((await loadTracked([], client(null))).size, 0);
});

test('Play pregunta solo si la canción tiene pistas; si no, abre la de siempre', () => {
  assert.equal(row.match(/<ChartAction [^>]*onPlay=\{onPlay\}/g)?.length, 2);
  assert.match(action, /if \(hasChart && onPlay\)/);
  assert.match(action, /href=\{hasChart \? playHref\(place\) : editHref\(place\)\}/);
  assert.match(read('src/components/service/DirectorSongList.tsx'), /tracked\.has\(song\.song_id\) \?/);
  assert.match(service, /<PlayChoice/);
});

test('el que sigue no abre sonido ni baja las pistas', () => {
  assert.doesNotMatch(follow, /createVideoBand|createBand|AudioContext|track\.url/);
  assert.match(follow, /createFollower\(/);
});

test('pedir el control avisa antes: corta el sonido del otro', () => {
  assert.match(multitrack, /<ConfirmDialog/);
  assert.match(multitrack, /Deja de sonar/);
});

test('sin servicio no hay Multitrack', () => {
  assert.match(page, /from && params\.get\('modo'\) === 'multitrack'/);
});

test('en Multitrack el tono que se prueba no queda como el de siempre', () => {
  assert.match(screen, /if \(!mine && !multitrack\) rememberKey\(/);
});

test('las pantallas abiertas toman los ajustes que llegan de otro dispositivo', () => {
  for (const file of ['src/components/play/PlayScreen.tsx', 'src/components/sing/SingScreen.tsx', 'src/components/sing/FollowScreen.tsx', 'src/hooks/useCapos.ts']) assert.match(read(file), /useSettingsArrived\(/, file);
  assert.match(read('src/components/Providers.tsx'), /<SettingsSync \/>/);
  assert.match(read('src/lib/utils.ts'), /setItem\(PROFILE_KEY, id\);\s*settingChanged\(\);/);
});

const { loadSetlist, stepsAt } = await import('../src/lib/setlist.ts');
const song = (id, profile_id, order_index, title = id) => ({ id, song_id: `c-${id}`, profile_id, order_index, song: { title } });

test('las flechas siguen el orden del servicio y saltean las que no tienen pistas', async () => {
  const answers = {
    service_songs: { data: [song('d', 'beto', 1), song('b', 'ana', 1), song('c', 'beto', 0), song('a', 'ana', 0), song('x', 'ana', 2)], error: null },
    service_members: { data: [{ profile_id: 'beto', role: 'director_adoraciones', created_at: '2' }, { profile_id: 'ana', role: 'director_alabanzas', created_at: '1' }], error: null },
    song_stems: { data: ['a', 'b', 'c', 'd'].map((id) => ({ song_id: `c-${id}` })), error: null },
  };
  const client = (given) => ({ from: (table) => ({ select: () => ({ eq: async () => given[table], in: async () => given[table] }) }) });
  const list = await loadSetlist('s', 'otro', client(answers));
  assert.deepEqual(list.map(({ itemId }) => itemId), ['a', 'b', 'c', 'd']);
  // Sin la lista no hay flechas, y la canción se toca igual.
  assert.deepEqual(await loadSetlist('s', 'otro', client({ ...answers, service_songs: { data: null, error: {} } })), []);
});

test('en la primera y la última falta una flecha; con una sola canción o fuera de la lista, las dos', () => {
  const list = ['a', 'b', 'c'].map((id) => ({ itemId: id, songId: `c-${id}`, title: id.toUpperCase() }));
  assert.deepEqual(stepsAt(list, 'b'), { previous: list[0], next: list[2] });
  assert.deepEqual(stepsAt(list, 'a'), { previous: null, next: list[1] });
  assert.deepEqual(stepsAt(list, 'c'), { previous: list[1], next: null });
  assert.equal(stepsAt(list, 'z'), null);
  assert.equal(stepsAt(list.slice(0, 1), 'a'), null);
});

test('cambiar de canción no recarga la página, que cortaría la transmisión, y no se puede mientras suena', () => {
  assert.match(multitrack, /step=\{step\}/);
  assert.match(multitrack, /replaceState\(null, '', multitrackHref\(/);
  assert.match(screen, /step=\{step && \{ \.\.\.step, locked: sounding \}\}/);
  // El que sigue a otro no elige.
  assert.doesNotMatch(follow, /step=/);
  // Es un enlace: así pregunta antes si quedó un tono sin confirmar (`useLeaveGuard`).
  assert.match(read('src/components/play/PlayHeader.tsx'), /<a\s+href=\{href\}/);
});
