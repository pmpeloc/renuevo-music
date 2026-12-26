import assert from 'node:assert/strict';
import test from 'node:test';
import { LIMITS } from '../src/lib/sing/congregation.ts';
import { keyAdvice, limitsText, reachText, spokenNote } from '../src/lib/sing/congregationText.ts';
import { keyName } from '../src/lib/playView.ts';
import { parseNote } from '../src/lib/voice/notes.ts';

const name = (key) => keyName(key, 'latin');
const melody = (key, low, high) => ({ key, low: parseNote(low), high: parseNote(high), notes: null });
const range = (low, high) => ({ low: parseNote(low), high: parseNote(high) });
const facts = { limits: LIMITS, team: ['D', 'B', 'A', 'C', 'E', 'G'], voice: null, strong: null, chosen: null, own: true, name };
const santo = melody('C#', 'C#4', 'F#5');

test('las notas se dicen como hablando', () => {
  assert.deepEqual([57, 60, 69, 72, 79].map((midi) => spokenNote(midi, name)), ['La grave', 'Do', 'La', 'Do agudo', 'Sol agudo']);
});

test('recomienda el tono en que canta toda la iglesia, y ofrece usarlo', () => {
  assert.deepEqual(keyAdvice({ ...facts, melody: santo }), {
    title: 'Para que cante toda la iglesia: La.',
    lines: ['Queda con fuerza y casi todos llegan.'],
    current: null,
    use: 'A',
    missing: false,
  });
});

test('si ya está elegido no hay nada que tocar', () => {
  const { use, current } = keyAdvice({ ...facts, melody: santo, chosen: 'A' });
  assert.deepEqual([use, current], [null, null]);
});

test('dice cómo queda el elegido: alto, bajo o bien', () => {
  const current = (chosen, song = santo) => keyAdvice({ ...facts, melody: song, chosen }).current;
  assert.deepEqual(current('D'), { title: 'En Re queda alto.', text: 'Llega a un Sol agudo y a muchos les va a costar.' });
  assert.deepEqual(current('F'), { title: 'En Fa queda bajo.', text: 'Baja a un Fa grave y muchos no llegan.' });
  assert.deepEqual(keyAdvice({ ...facts, team: ['C'], melody: melody('C', 'G4', 'C5'), chosen: 'G' }).current, {
    title: 'En Sol queda bajo.',
    text: 'Se canta cómodo, pero pierde fuerza.',
  });
  assert.deepEqual(keyAdvice({ ...facts, melody: melody('B', 'F#4', 'G#5'), chosen: 'F' }).current, { title: 'En Fa también queda bien.', text: '' });
  // De otro modo no se compara.
  assert.equal(current('Am'), null);
});

test('una canción que no entra entera lo dice, sin prometer', () => {
  const { title, lines } = keyAdvice({ ...facts, melody: melody('D', 'B3', 'F#5') });
  assert.equal(title, 'Es una canción muy ancha.');
  assert.match(lines[0], /^En Sib es donde menos cuesta: va de un Sol grave a un Re agudo\.$/);
});

test('lo que ya funcionó acá se dice, también sin conocer la melodía', () => {
  const strong = { key: 'B', times: 3 };
  assert.deepEqual(keyAdvice({ ...facts, melody: santo, strong }).lines, ['Ya la cantaron fuerte ahí 3 veces.']);
  const blind = keyAdvice({ ...facts, melody: null, strong });
  assert.deepEqual([blind.title, blind.use, blind.missing], ['Para que cante toda la iglesia: Si.', 'B', true]);
});

test('sin melodía ni respuestas no inventa', () => {
  const advice = keyAdvice({ ...facts, melody: null });
  assert.deepEqual([advice.title, advice.use, advice.missing], ['Todavía no conozco esta melodía.', null, true]);
});

test('la voz de quien dirige corre el tono, y lo explica', () => {
  const song = melody('A', 'C4', 'C5');
  const moved = keyAdvice({ ...facts, team: ['A'], melody: song, voice: range('E3', 'B3') });
  // Lo que importa: si se corrió, se ofrece el corrido y se nombra; si no, se dice la salida.
  const text = moved.lines.join(' ');
  if (moved.use !== 'A') assert.match(text, /A tu voz le queda (alto|bajo)\. En \S+ te queda mejor y la iglesia todavía llega\./);
  else assert.match(text, /A tu voz le queda (alto|bajo)\. Puede guiarla otra voz, o repartirla entre dos\./);

  const narrow = { ...facts, team: ['A'], melody: song, voice: range('C3', 'E3') };
  assert.match(keyAdvice(narrow).lines[1], /^A tu voz le queda (alto|bajo)\. Puede guiarla otra voz, o repartirla entre dos\.$/);
  assert.match(keyAdvice({ ...narrow, own: false }).lines[1], /^A la voz de quien dirige le queda /);
  assert.equal(keyAdvice(narrow).use, 'A');
});

test('avisa cuando lo que contaron corre un límite', () => {
  assert.equal(limitsText(LIMITS, LIMITS, name), null);
  assert.equal(limitsText(LIMITS, { ...LIMITS, high: LIMITS.high - 1 }, name), 'Con lo que contaron, las recomendaciones ahora van hasta Do# agudo arriba.');
  assert.match(limitsText(LIMITS, { low: LIMITS.low + 1, high: LIMITS.high + 1 }, name), /hasta Mib agudo arriba y hasta Sib grave abajo\.$/);
});

test('hasta dónde canta la gente: el punto de partida o lo aprendido', () => {
  assert.match(reachText(LIMITS, name), /^Por ahora cuento con que la gente canta de La grave a Re agudo/);
  assert.equal(reachText({ ...LIMITS, high: 73 }, name), 'Por lo que fueron contando, la gente canta de La grave a Do# agudo.');
});

test('sin melodía pero con su último tono, lo dice y explica qué falta', () => {
  const advice = keyAdvice({ ...facts, melody: null, last: 'G' });
  assert.deepEqual([advice.title, advice.use, advice.missing], ['Tu último tono en esta canción: Sol.', null, true]);
  assert.match(advice.lines[0], /me falta conocer la melodía/);
  // Con la melodía ya hay qué recomendar.
  assert.deepEqual(keyAdvice({ ...facts, melody: santo, last: 'G' }), keyAdvice({ ...facts, melody: santo }));
});
