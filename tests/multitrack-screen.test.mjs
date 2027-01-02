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
