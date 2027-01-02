import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';

// «Registro vocal», «No sé mi tono» y «Mi voz»: que las tres entradas lleguen a lo mismo y digan lo que tienen que decir.
const read = (file) => readFileSync(file, 'utf8').replaceAll('\r\n', '\n'); // en Windows git los baja con \r\n
const SING = 'src/components/sing';
const page = read('src/app/registro-vocal/page.tsx');
const profile = read('src/app/perfil/page.tsx');
const screen = read(`${SING}/SingScreen.tsx`);
const loader = read(`${SING}/SingSong.tsx`);
const find = read(`${SING}/FindKey.tsx`);
const found = read(`${SING}/FoundKey.tsx`);
const measure = read(`${SING}/MeasureVoice.tsx`);
const voice = read(`${SING}/MyVoice.tsx`);

test('Registro vocal: arriba la voz medida, abajo sacar el tono, y dice que está en prueba', () => {
  assert.match(page, /title='Registro vocal'/);
  assert.match(page, /En prueba/);
  assert.ok(page.indexOf('<MyVoice') < page.indexOf('Sacar mi tono\n'));
  assert.ok(page.indexOf('Sacar mi tono\n') < page.indexOf('<SongList'));
});

test('las tres entradas usan lo mismo, no una copia', () => {
  assert.match(page, /<SingSong [^>]*finding backHref=\{params\.get\('desde'\) === 'perfil' \? '\/perfil' : PATH\}/);
  assert.match(page, /<MyVoice profile=\{profile\} \/>/);
  assert.match(profile, /<Card title='Mi voz'>\s*<MyVoice profile=\{initial\} \/>/);
  assert.match(screen, /'No sé mi tono'/);
  assert.match(screen, /<FindKey\b/);
  assert.match(voice, /<MeasureVoice\b/);
  assert.match(found, /<MeasureVoice\b/);
});

test('lo que se dice antes de pedir el micrófono y sobre la prueba', () => {
  for (const text of [
    'Cantá una estrofa y el coro, sin música',
    'Buscá un lugar tranquilo.',
    'Cantá como te salga cómodo.',
    'Con 30 segundos suele alcanzar.',
    'Se analiza en tu celular. Tu voz no se guarda ni se envía.',
    'Guardamos las notas que cantaste para mejorar la prueba, no tu voz.',
    'confirmalo antes del ensayo',
    'Te estamos escuchando',
    'Ya alcanza. Podés seguir o tocar «Listo».',
  ])
    assert.ok(find.includes(text), text);
  assert.ok(found.includes('Está en prueba: confirmalo antes del ensayo.'));
  for (const text of ['Cantá la nota más grave que te sale cómoda', 'Cantá la nota más aguda que te sale cómoda, sin forzar']) assert.ok(measure.includes(text), text);
  assert.ok(voice.includes('Todavía no la mediste. Es un minuto, una sola vez, y sirve para recomendarte un tono.'));
});

test('«Listo» recién con diez segundos de voz clara', () => {
  assert.match(find, /state\.voiced >= FIND\.enough/);
  assert.match(find, /disabled=\{!enough\}/);
});

test('guardar un intento no frena: no se espera antes de mostrar el tono', () => {
  assert.doesNotMatch(find, /await/);
  assert.match(find, /onFound\(\{ \.\.\.reading, take, attempt \}\)/);
  assert.match(screen, /void note\?\.\(\{ status: 'sung', used: key \}\);\s*const \[band, other\] = [^;]*;\s*other\?\.stop\(\);\s*void band\?\.play/);
});

test('el tono real va plegado y dice si se pudo anotar', () => {
  assert.match(found, /<details[\s\S]*¿Alguien tiene un teclado\? Anotá el tono real[\s\S]*<KeyPicker[\s\S]*<\/details>/);
  assert.match(found, /Anotado\./);
  assert.match(found, /No se pudo anotar/);
});

test('sin acordes completos el piano toca una vuelta en ese tono, sin letra ni tiempos para corregir', () => {
  assert.match(screen, /written \?\? practice\(minor\)/);
  assert.match(screen, /if \(panel === 'find' \|\| \(!written && !found\)\)/);
  assert.match(screen, /una vuelta de acordes comunes en ese tono/);
  assert.match(loader, /sections: \[\], route: \[\]/);
});

test('salir apaga el micrófono y descarta lo grabado', () => {
  assert.match(read('src/hooks/useListener.ts'), /return \(\) => made\.cancel\(\);/);
  // La hoja se monta al abrirla: cerrarla la desmonta.
  for (const source of [voice, found]) assert.match(source, /\{measuring && \(\s*<MeasureVoice/);
});

test('ya no queda el parlante de la prueba vieja: suena la banda de Modo ensayo', () => {
  assert.equal(existsSync('src/lib/voice/backing.ts'), false);
  assert.doesNotMatch(read('src/lib/voice/player.ts'), /createPlayer|AudioContext/);
});
