import assert from 'node:assert/strict';
import test from 'node:test';

import { matchesSearch } from '../src/lib/utils.ts';

test('ignora acentos: "tu y solo" encuentra "Tú y solo tú"', () => {
  assert.equal(matchesSearch('Tú y solo tú', 'tu y solo'), true);
});

test('matchea por token parcial: "en espiritu" encuentra "Espíritu y Verdad"', () => {
  assert.equal(matchesSearch('Espíritu y Verdad', 'en espiritu'), true);
});

test('acentos en la consulta también normalizan', () => {
  assert.equal(matchesSearch('Tu fidelidad', 'tú'), true);
});

test('sin ningún token coincidente no matchea', () => {
  assert.equal(matchesSearch('Espíritu y Verdad', 'oceanos'), false);
});

test('consulta vacía matchea todo', () => {
  assert.equal(matchesSearch('Cualquier título', '   '), true);
});

import { searchSongs } from '../src/lib/utils.ts';

const CATALOG = [
  'Al Que Es Digno', 'Al Que Esta Sentado en el Trono', 'Anhelo Conocerte, Espíritu Santo',
  'Celebrar a Cristo', 'Cristo yo te amo + Es El', 'Cuán Grande es Él + A Dios Sea la Gloria',
  'Dios de lo imposible', 'El Dios que adoramos', 'Eres Dios', 'Te adoro',
].map((title) => ({ title, artist: null }));

const top = (q) => searchSongs(CATALOG, q)[0]?.title;

test('«El dios que adora» encuentra «El Dios que adoramos» primero (bug de la captura)', () => {
  assert.equal(top('El dios que adora'), 'El Dios que adoramos');
});

test('las palabras comunes solas no traen medio catálogo', () => {
  assert.ok(!searchSongs(CATALOG, 'el dios').some((s) => s.title === 'Al Que Es Digno'));
});

test('tolera un error de tipeo y palabras en otro orden', () => {
  assert.equal(top('dios adiramos'), 'El Dios que adoramos');
  assert.equal(top('adoramos dios'), 'El Dios que adoramos');
});

test('signos de puntuación no estorban', () => {
  assert.equal(top('conocerte espiritu'), 'Anhelo Conocerte, Espíritu Santo');
  assert.equal(top('anhelo conocerte, espiritu'), 'Anhelo Conocerte, Espíritu Santo');
});
