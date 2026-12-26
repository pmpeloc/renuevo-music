import assert from 'node:assert/strict';
import test from 'node:test';
import { fitText } from '../src/lib/sing/fit.ts';
import { keyName } from '../src/lib/playView.ts';
import { noteName, parseNote } from '../src/lib/voice/notes.ts';

const range = (low, high) => ({ low: parseNote(low), high: parseNote(high) });

test('lo que cantó entra en su voz: lo dice y no sugiere nada', () => {
  assert.deepEqual(fitText(range('A2', 'C4'), 'F', 'F', range('A2', 'E4')), { text: 'En F vas de A2 a C4. Te queda cómodo.', suggested: null });
});

test('la nota más alta queda justa: sugiere el tono más cercano en que entra', () => {
  assert.deepEqual(fitText(range('C3', 'F4'), 'F', 'F', range('A2', 'E4')), {
    text: 'En F vas de C3 a F4. La nota más alta te queda justa.',
    suggested: 'E',
  });
});

test('la nota más grave queda justa: sugiere para arriba', () => {
  assert.deepEqual(fitText(range('G2', 'C4'), 'F', 'F', range('A2', 'E4')), {
    text: 'En F vas de G2 a C4. La nota más grave te queda justa.',
    suggested: 'G',
  });
});

test('se pasa de los dos lados: lo dice sin juzgar, y sugiere solo si hay uno mejor', () => {
  const both = fitText(range('G2', 'G4'), 'F', 'F', range('A2', 'E4'));
  assert.equal(both.text, 'En F vas de G2 a G4. Es más de lo que mediste, para arriba y para abajo.');
  assert.equal(both.suggested, 'D');
  // Ninguno mejora lo de arriba sin empeorar: el que sugiere nunca es el mismo en que está.
  for (const key of ['C', 'D', 'F', 'Bb']) assert.notEqual(fitText(range('G2', 'G4'), 'F', key, range('A2', 'E4')).suggested, key);
});

test('sin la voz medida, solo dice de dónde a dónde va', () => {
  assert.deepEqual(fitText(range('A2', 'C4'), 'F', 'F', null), { text: 'En F vas de A2 a C4.', suggested: null });
});

test('cantó en G y mira F: las notas bajan dos semitonos', () => {
  assert.equal(fitText(range('B2', 'D4'), 'G', 'F', null).text, 'En F vas de A2 a C4.');
  // Siempre por el camino corto: de C a A son tres para abajo, no nueve para arriba.
  assert.equal(fitText(range('C3', 'C4'), 'C', 'A', null).text, 'En A vas de A2 a A3.');
  assert.equal(fitText(range('C3', 'C4'), 'Am', 'Cm', null).text, 'En Cm vas de Eb3 a Eb4.');
});

test('lo que sugiere, después de moverse, queda cómodo', () => {
  const mine = range('A2', 'E4');
  for (let low = 40; low <= 56; low++) {
    const sung = { low, high: low + 14 };
    const first = fitText(sung, 'C', 'C', mine);
    if (first.suggested) assert.match(fitText(sung, 'C', first.suggested, mine).text, /cómodo/, noteName(low));
  }
});

test('escribe los tonos y las notas como los lee cada uno', () => {
  const latin = (key) => keyName(key, 'latin');
  assert.equal(fitText(range('A2', 'Eb4'), 'F', 'F', null, latin).text, `En Fa vas de La2 a ${latin('Eb')}4.`);
});
