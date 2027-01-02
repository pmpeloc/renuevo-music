import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

// La recomendación de tono en las pantallas: que esté donde se elige el tono, que no lo cambie sola y que sin la migración no moleste.
const read = (file) => readFileSync(file, 'utf8').replaceAll('\r\n', '\n');
const advice = read('src/components/songs/KeyAdvice.tsx');
const sheet = read('src/components/songs/MelodySheet.tsx');
const modal = read('src/components/AddSongModal.tsx');
const screen = read('src/components/sing/SingScreen.tsx');
const found = read('src/components/sing/FoundKey.tsx');
const save = read('src/components/sing/SaveMelody.tsx');
const church = read('src/components/sing/ChurchVoice.tsx');
const vocal = read('src/app/registro-vocal/page.tsx');
const service = read('src/app/service/[id]/page.tsx');
const asked = read('src/components/service/HowTheySang.tsx');
const hook = read('src/hooks/useKeyFacts.ts');

test('al armar el servicio va justo debajo de «Tono», con la voz de quien dirige', () => {
  const [tone, card, starts] = ["label='Tono (opcional)'", '<KeyAdvice', "label='Comienza en (opcional)'"].map((text) => modal.indexOf(text));
  assert.ok(tone > 0 && tone < card && card < starts);
  assert.match(modal, /useKeyFacts\(selectedSong\?\.id \?\? null, profileId \?\? null\)/);
  assert.match(modal, /own=\{profileId === activeId\}/);
});

test('en Modo ensayo aparece con el piano parado', () => {
  assert.match(screen, /\{!sounding && !multitrack && facts && \(\s*<KeyAdvice [^>]*value=\{key\} own last=\{confirmed \?\? last\}/);
});

test('recomienda, pero el tono lo cambia la persona', () => {
  assert.match(advice, /onClick=\{\(\) => onUse\(use\)\}/);
  assert.equal(advice.match(/onUse\(/g).length, 1);
  assert.doesNotMatch(advice, /useEffect/);
  assert.match(modal, /onUse=\{setSelectedKey\}/);
  assert.match(screen, /onUse=\{changeKey\}/);
});

test('si no se puede leer, por ejemplo sin la migración, no aparece nada', () => {
  assert.match(hook, /\(\) => \{\s*if \(!cancelled\) setLoaded\(null\);/);
  for (const source of [modal, screen]) assert.match(source, /facts && /);
  // Con el tono en duda, solo después de anotar el del teclado.
  assert.match(found, /\{onMelody &&\s+\(found\.clear \|\| real \? \(\s+<SaveMelody/);
  assert.match(church, /if \(!known\) return null;/);
  assert.match(asked, /if \(!songs\.length \|\| !answers\) return null;/);
});

test('la melodía cantada se guarda solo si lo pide, y nunca el audio', () => {
  assert.doesNotMatch(save, /useEffect|samples|Blob|FormData/);
  assert.match(save, /onClick=\{\(\) => void save\(\)\}/);
  assert.match(save, /Tu voz no se guarda\./);
  assert.match(save, /source: 'voice'/);
  // Con un teclado de verdad se sabe el tono; si no, el que eligió de los posibles.
  assert.match(found, /sungIn=\{real \?\? sungIn\}/);
});

test('a mano: un tono, la más grave y la más aguda, sin que se crucen', () => {
  assert.match(sheet, /source: 'hand'/);
  assert.match(sheet, /low < high - 1/);
  assert.match(sheet, /high > low \+ 1/);
  assert.match(sheet, /disabled=\{!key\}/);
});

test('Registro vocal dice qué canciones conviene cantar primero', () => {
  const [mine, all, key] = ['<MyVoice', '<ChurchVoice', "id='mi-tono-titulo'"].map((text) => vocal.indexOf(text));
  assert.ok(mine < all && all < key);
  assert.match(church, /hrefFor\(id\)/);
});

test('«¿Cómo cantó la gente?» recién el día del servicio, de todas las canciones y en el orden de la pantalla', () => {
  assert.match(service, /service\.date <= toLocalDateKey\(new Date\(\)\)/);
  assert.match(service, /\? \[\.\.\.new Set\(\[\.\.\.directors\.flatMap\([^\n]+\), \.\.\.orphanSongs\]\)\]\n/);
  assert.doesNotMatch(service, /\.filter\(\(s\) => s\.key\)/);
  for (const text of ['¿Cómo cantó la gente?', "'Fuerte'", "'Normal'", "'Le costó'", "'Quedó alta'", "'Quedó baja'"]) assert.ok(asked.includes(text), text);
});

test('si no se pudo guardar una respuesta, vuelve a lo que había y avisa', () => {
  assert.match(asked, /put\(before\);\s*setFailed\(item\.id\);/);
  assert.match(asked, /role='alert'/);
});
