import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { youtubeEmbedUrl } from '../src/lib/utils.ts';

const read = (file) => readFileSync(file, 'utf8').replaceAll('\r\n', '\n');

test('el link de la canción se convierte en el reproductor de adentro de la app', () => {
  const base = 'https://www.youtube-nocookie.com/embed/83l5uaVEbFs?autoplay=1&playsinline=1&rel=0';
  assert.equal(youtubeEmbedUrl('https://www.youtube.com/watch?v=83l5uaVEbFs'), base);
  assert.equal(youtubeEmbedUrl('https://youtu.be/83l5uaVEbFs?si=abc'), base);
  assert.equal(youtubeEmbedUrl('https://youtu.be/83l5uaVEbFs?t=15'), `${base}&start=15`);
  assert.equal(youtubeEmbedUrl('https://www.youtube.com/watch?v=83l5uaVEbFs&t=15s'), `${base}&start=15`);
  assert.equal(youtubeEmbedUrl('https://ejemplo.com/video'), null);
});

test('el catálogo y el servicio abren el mismo reproductor, sin salir de la app', () => {
  for (const file of ['src/components/service/SongRow.tsx', 'src/components/songs/CatalogRow.tsx']) {
    const row = read(file);
    assert.equal(row.match(/<VideoButton /g).length, 2, file);
    assert.doesNotMatch(row, /_blank/);
  }
});

test('la práctica dice de quién es la versión y de qué video salió', () => {
  const screen = read('src/components/sing/SingScreen.tsx');
  // En Ajustes, con acordes o sin ellos.
  assert.equal(screen.match(/<SongSource song=\{song\} \/>/g).length, 2);
  assert.match(read('src/components/sing/SingSong.tsx'), /select\('title, artist, youtube_url'\)/);
  const source = read('src/components/sing/SongSource.tsx');
  assert.match(source, /<VideoButton /);
  assert.match(source, /Sin video de referencia/);
  assert.match(source, /Canal: /);
});

test('al pegar o elegir un link se puede ver el video antes de guardar la canción', () => {
  assert.match(read('src/components/AddSongModal.tsx'), /<VideoButton url=\{value\} title='Video elegido' preview \/>/);
  assert.match(read('src/components/songs/VideoButton.tsx'), /preview \? \([\s\S]*?type='button'[\s\S]*?Ver el video/);
});
