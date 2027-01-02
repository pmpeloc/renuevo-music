import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { editHref, singHref } from '../src/lib/chartLinks.ts';

const read = (path) => readFileSync(path, 'utf8');
const page = read('src/app/cantar/page.tsx');
const loader = read('src/components/sing/SingSong.tsx');
const screen = read('src/components/sing/SingScreen.tsx');
const frame = read('src/components/sing/SingFrame.tsx');
const row = read('src/components/service/SongRow.tsx');
const action = read('src/components/sing/SingAction.tsx');

test('el enlace a Modo ensayo lleva la canción y el servicio, sin el tono', () => {
  assert.equal(singHref({ songId: 'luz', serviceId: 's', itemId: 'i' }), '/cantar?cancion=luz&servicio=s&item=i');
  assert.equal(singHref({ songId: 'a&b' }), '/cantar?cancion=a%26b');
  // Los mismos nombres que entiende el editor de acordes, que también vuelve al servicio.
  assert.equal(new URL(editHref({ songId: 'luz', serviceId: 's', itemId: 'i' }), 'http://x').searchParams.get('servicio'), 's');
});

test('cada canción del servicio tiene Modo ensayo, en la tabla y en el celular', () => {
  assert.equal(row.match(/<SingAction title=\{title\} place=\{place\}/g)?.length, 2);
  assert.match(action, /size-11/);
  assert.match(action, /aria-label=\{`Modo ensayo: «\$\{title\}»`\}/);
  // También sin acordes: ahí se cargan o se saca el tono cantando.
  assert.doesNotMatch(action, /return null/);
});

test('con un botón más, el título usa dos renglones, en la tabla y en el celular', () => {
  assert.equal(row.match(/line-clamp-2 break-words[^']*'>\{title\}/g)?.length, 2);
});

test('vuelve a la lista del servicio, también mientras carga', () => {
  assert.match(page, /`\/service\/\$\{encodeURIComponent\(from\.serviceId\)\}`/);
  assert.match(page, /if \(!profile\) return loading\(backHref\)/);
  assert.match(page, /from=\{from\} backHref=\{backHref\}/);
  assert.match(frame, /startsWith\('\/service\/'\)\) return 'Volver al servicio';/);
  assert.match(frame, /backHref === '\/perfil' \? 'Volver a Perfil' : 'Elegir otra canción'/);
  assert.match(frame, /backLabel=\{backText\(backHref\)\}/);
  assert.match(loader, /\{backText\(href\)\}/);
});

test('el tono y lo que se confirma son los de ese servicio, no los del próximo', () => {
  assert.match(loader, /itemId \? loadTimeInService\(itemId, songId, profileId\) : loadNextTime\(songId, profileId, today\)/);
  assert.match(loader, /const next = time && time\.date >= today \? time : null/);
  assert.match(screen, /mine \|\| asInService \|\| multitrack \? opening : /);
});

test('al editar los acordes se vuelve al servicio', () => {
  assert.equal(screen.match(/editHref\(place\)/g)?.length, 2);
  assert.match(loader, /editHref\(\{ songId, \.\.\.from \}\)/);
});
