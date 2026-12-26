import assert from 'node:assert/strict';
import test from 'node:test';

const { coverChords, parseChart, serializeChart, shortTitle, wordGroups } = await import('../src/lib/chart.ts');

const BODY = [
  '{orden: In V1 P C V2 C C2 Pu C F}',
  '{Intro}',
  '[D] [A] | [Bm] [G] (2x)',
  '{Verso 1}',
  '[D]Luz de mi ca[A]mino',
  '  fuerza en mi pe[G]lear',
  '',
  'todo lo que [A/C#]tengo[D]',
  '{Pre-coro}',
  '[Em]Hoy',
  '{Coro}',
  '[G]Te lo vengo a [A]dar',
  '{Verso 2}',
  '[D]Luz de la ma[A]ñana',
  '{Coro 2}',
  '[G]Te lo vuelvo a [A]dar',
  '{Puente}',
  '[Bm]Siempre',
  '{Final}',
  '[D]',
].join('\n');

const ids = (body) => parseChart(body).chart.sections.map((s) => s.id);

test('ida y vuelta conserva el texto', () => {
  const vacio = '';
  const sinOrden = '{Coro}\n[G]Te lo vengo a [A]dar\n\n{Puente}\nSiempre  con dos espacios ';
  const terminaEnRenglon = '{Coro}\n[G]Te lo vengo\n';
  for (const x of [BODY, vacio, sinOrden, terminaEnRenglon]) {
    const { chart, issues } = parseChart(x);
    assert.equal(serializeChart(chart), x);
    assert.deepEqual(issues, []);
  }
});

test('lee secciones, ids cortos, segmentos y recorrido', () => {
  const { chart } = parseChart(BODY);
  assert.deepEqual(chart.sections.map((s) => s.id), ['In', 'V1', 'P', 'C', 'V2', 'C2', 'Pu', 'F']);
  assert.deepEqual(chart.route, ['In', 'V1', 'P', 'C', 'V2', 'C', 'C2', 'Pu', 'C', 'F']);
  assert.deepEqual(chart.sections[1].lines, [
    [{ chord: 'D', text: 'Luz de mi ca' }, { chord: 'A', text: 'mino' }],
    [{ chord: null, text: '  fuerza en mi pe' }, { chord: 'G', text: 'lear' }],
    [],
    [{ chord: null, text: 'todo lo que ' }, { chord: 'A/C#', text: 'tengo' }, { chord: 'D', text: '' }],
  ]);
});

test('sin {orden} vale el orden escrito', () => {
  assert.deepEqual(parseChart('{Verso 1}\na\n{Coro}\nb').chart.route, ['V1', 'C']);
  assert.deepEqual(parseChart('{orden: }\n{Coro}\nb').chart.route, ['C']);
});

test('un id desconocido en {orden} queda en issues y se saltea', () => {
  const { chart, issues } = parseChart('{orden: V1 X9 C}\n{Verso 1}\na\n{Coro}\nb');
  assert.deepEqual(chart.route, ['V1', 'C']);
  assert.equal(issues.length, 1);
  assert.equal(issues[0].line, 1);
  assert.equal(issues[0].text, 'X9');
  assert.ok(issues[0].reason);
});

test('un segundo {orden} se avisa y no pisa al primero', () => {
  const { chart, issues } = parseChart('{orden: C V1}\n{Verso 1}\na\n{Coro}\nb\n{orden: V1}');
  assert.deepEqual(chart.route, ['C', 'V1']);
  assert.deepEqual(issues.map((i) => i.line), [6]);
});

test('el texto antes de la primera sección va a «Canción»', () => {
  const { chart } = parseChart('[D]Luz\n{Coro}\n[G]Te lo vengo');
  assert.deepEqual(chart.sections.map((s) => s.title), ['Canción', 'Coro']);
  assert.deepEqual(chart.sections[0].lines, [[{ chord: 'D', text: 'Luz' }]]);
  // Los renglones vacíos del comienzo no arman una sección.
  assert.deepEqual(parseChart('\n\n{Coro}\na').chart.sections.map((s) => s.title), ['Coro']);
});

test('un cuerpo vacío no falla', () => {
  for (const x of ['', '\n', '   ']) assert.deepEqual(parseChart(x), { chart: { sections: [], route: [] }, issues: [] });
});

test('los ids son únicos, sin espacios y siempre los mismos', () => {
  assert.deepEqual(ids('{Coro}\n{Coro}\n{Coro 2}'), ['C', 'C2', 'C3']);
  assert.deepEqual(ids('{Verso}\n{Verso 1}\n{Verso 3}'), ['V1', 'V2', 'V3']);
  assert.deepEqual(ids('{Final}\n{Puente}\n{Pre-coro}\n{Intro}'), ['F', 'Pu', 'P', 'In']);
  assert.deepEqual(ids('{Refrão}\n{Estrofa 2}\n{Ponte}'), ['C', 'V2', 'Pu']);
  const raros = ids('{Vuelta al río}\n{¡Ya!}\n{***}\n{Vuelta}\n{Canción}\n{Cierre}');
  assert.equal(new Set(raros).size, raros.length);
  for (const id of raros) assert.match(id, /^[\p{L}\d]+$/u);
});

test('un acorde que no se reconoce se conserva y se avisa', () => {
  const { chart, issues } = parseChart('{Coro}\n[H7]Te lo [G]vengo');
  assert.deepEqual(chart.sections[0].lines[0], [{ chord: 'H7', text: 'Te lo ' }, { chord: 'G', text: 'vengo' }]);
  assert.deepEqual(issues.map((i) => [i.line, i.text]), [[2, 'H7']]);
});

test('corchetes sueltos quedan como texto', () => {
  const x = '{Coro}\nTe lo [ vengo ] a [] dar [G';
  const { chart } = parseChart(x);
  assert.equal(serializeChart(chart), x);
});

const groups = (body) => wordGroups(parseChart(`{Coro}\n${body}`).chart.sections[0].lines[0]);
const show = (g) => g.map((group) => group.map((s) => (s.chord ? `[${s.chord}]` : '') + s.text).join(''));

test('wordGroups no separa una palabra con acorde en el medio', () => {
  assert.deepEqual(groups('[D]ma[A]ñana azul'), [
    [{ chord: 'D', text: 'ma' }, { chord: 'A', text: 'ñana ' }],
    [{ chord: null, text: 'azul' }],
  ]);
});

test('wordGroups corta solo en los espacios y no pierde nada', () => {
  assert.deepEqual(show(groups('Luz de [D]mi')), ['Luz ', 'de ', '[D]mi']);
  assert.deepEqual(show(groups('ca[A] mino')), ['ca[A] ', 'mino']);
  assert.deepEqual(show(groups('[D] [A] [G]')), ['[D] ', '[A] ', '[G]']);
  assert.deepEqual(show(groups('[D][A]Luz')), ['[D][A]Luz']);
  assert.deepEqual(show(groups('Luz  [D]')), ['Luz  ', '[D]']);
  assert.deepEqual(wordGroups([]), []);
  for (const line of BODY.split('\n').filter((l) => l && !l.startsWith('{'))) {
    assert.equal(show(groups(line)).join(''), line);
  }
});

test('coverChords tapa un acorde largo con las palabras que siguen, hasta el próximo acorde', () => {
  const cover = (body) =>
    coverChords(groups(body), (chord) => chord.length).map((g) => g.map(({ chord, text }) => (chord ? `[${chord}]` : '') + text).join(''));
  assert.deepEqual(cover('[A/C#]mi camino fiel'), ['[A/C#]mi camino ', 'fiel']);
  assert.deepEqual(cover('[A/C#]mi ca[D]mino fiel'), ['[A/C#]mi ca[D]mino ', 'fiel']);
  // El siguiente ya tiene su acorde encima: no se pueden pisar.
  assert.deepEqual(cover('[A/C#]mi [D]camino'), ['[A/C#]mi ', '[D]camino']);
  assert.deepEqual(cover('Luz [D]de mi'), ['Luz ', '[D]de ', 'mi']);
});

test('las siglas son las de secuencias.com', () => {
  const short = (titles) => titles.map(shortTitle).join(' ');
  assert.equal(short(['Intro', 'Verso', 'Verso 1', 'Pre-coro', 'Pre-coro 2', 'Coro', 'Coro 2']), 'I V V1 Pr PC2 C C2');
  assert.equal(short(['Puente', 'Puente 2', 'Interludio', 'Instrumental', 'Solo', 'Outro', 'Final']), 'P P2 It In S O F');
  assert.equal(short(['Tag', 'Tag 2', 'Vamp', 'Refrain', 'Repetir']), 'T T2 Vp Rf Rp');
  assert.equal(short(['Primera Parte', 'Canción', 'Presentación', '¡!']), '1ª Can Pre S');
});

test('parte la letra por las sílabas medidas, sin contar los espacios', async () => {
  const { syllablePieces, lettersIn } = await import('../src/lib/chart.ts');
  assert.deepEqual(syllablePieces('Tu luz\u00a0vie', 0, [0, 2, 5]), [{ text: 'Tu', index: 0 }, { text: ' ', index: -1 }, { text: 'luz', index: 1 }, { text: '\u00a0', index: -1 }, { text: 'vie', index: 2 }]);
  // Un acorde en medio de la sílaba: el resto sigue siendo la misma.
  assert.deepEqual(syllablePieces('uz', 3, [0, 2, 5]), [{ text: 'uz', index: 1 }]);
  assert.equal(lettersIn('Tu luz\u00a0'), 5);
});
