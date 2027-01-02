import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = (path) => readFileSync(`src/components/sing/${path}`, 'utf8');
const screen = read('SingScreen.tsx');
const mix = read('VideoMix.tsx');
const frame = read('SingFrame.tsx');

test('sin pistas, o si cambiaron los acordes con que se midieron, no aparece nada nuevo', () => {
  assert.match(screen, /const video = track && written && track\.signature === print \? track : null;/);
  // Lo nuevo cuelga siempre de `video`.
  assert.match(screen, /const onVideo = video !== null && /);
  assert.match(screen, /const picker = video && <SourcePicker /);
  assert.match(screen, /aside=\{\s*video && \(/);
  assert.match(screen, /\{onVideo && <StemBar /);
  assert.equal(screen.match(/<StemRows /g).length, 2);
  assert.match(screen, /\{onVideo && <StemRows /);
  assert.match(screen, /\{onVideo \? \(\s*<StemRows [^(]*\) : \(\s*<SoundPanel/);
});

test('la canción se abre aunque no se hayan podido leer las pistas', () => {
  assert.match(read('SingSong.tsx'), /loadTrack\(songId\)\.catch\(\(\) => null\)/);
});

test('corregir tiempos usa siempre el teclado', () => {
  assert.match(screen, /if \(draft\) play\(from, draft, tempo, null, 'piano'\);/);
});

test('parar y salir apagan las dos bandas', () => {
  const stop = screen.match(/function stop\(\) \{[\s\S]*?\n {2}\}/)[0];
  assert.match(stop, /bandRef\.current\?\.stop\(\)/);
  assert.match(stop, /videoRef\.current\?\.stop\(\)/);
  assert.match(screen, /return \(\) => \{\s*band\.close\(\);\s*video\?\.close\(\);/);
});

test('se sabe qué está apagado sin ver los colores', () => {
  assert.equal(mix.match(/aria-pressed=\{(stems\[name\]\.on|on)\}/g).length, 2);
  assert.match(mix, /line-through/);
  assert.match(mix, /aria-label=\{`Volumen: \$\{label\}`\}/);
});

test('en el celular los botones van abajo, y en la PC al costado', () => {
  assert.match(mix, /lg:hidden/);
  assert.match(frame, /<aside [^>]*hidden[^>]*lg:block/);
});

test('mientras baja la banda del video se puede parar; con el teclado el botón espera, como siempre', () => {
  assert.match(screen, /busy=\{phase === 'loading'\}/);
  assert.match(screen, /locked=\{phase === 'loading' && !onVideo\}/);
  assert.match(read('SingDock.tsx'), /disabled=\{locked\}/);
});

test('al cambiar de banda, «Callar» vuelve a empezar', () => {
  assert.match(screen.match(/function changeSource[\s\S]*?\n {2}\}/)[0], /setMuted\(false\)/);
});

test('el hilo avisa si no se pudo preparar, y nada queda afuera del intento', () => {
  const worker = readFileSync('src/lib/sing/video/video.worker.ts', 'utf8');
  const open = worker.match(/async function open\([\s\S]*?\n\}/)[0];
  assert.ok(open.indexOf('try {') < open.indexOf('createStemFile('));
  assert.match(open, /notice: 'broken'/);
  assert.match(worker, /needs = \[data\]/);
});
