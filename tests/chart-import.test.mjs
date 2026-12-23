import assert from 'node:assert/strict';
import test from 'node:test';

const { importChart } = await import('../src/lib/chartImport.ts');
const { parseChart } = await import('../src/lib/chart.ts');

// Toda la letra de estos tests es la inventada para la maqueta.
const body = (text) => importChart(text).body;
const song = (text) => body(text).replace(/^\{Canción\}\n/, '');

test('ubica cada acorde en la columna donde estaba escrito', () => {
  assert.equal(song('D           A\nLuz de mi camino'), '[D]Luz de mi ca[A]mino');
  assert.equal(song('   D\nLuz de mi camino'), 'Luz[D] de mi camino');
  assert.equal(song('D\n   Luz'), '[D]   Luz');
  assert.equal(song('   D\n   Luz'), '[D]Luz');
});

test('el ejemplo del plan, con sus 10 espacios, cae una letra antes de lo que dice', () => {
  // El plan espera `ca[A]mino`, pero esa A está sobre la segunda «a» del renglón: columna 11, no 12.
  // Ver docs/duet/informes/003-motor-de-acordes.md.
  assert.equal(song('D          A\nLuz de mi camino'), '[D]Luz de mi c[A]amino');
});

test('un acorde más allá del final agrega espacios', () => {
  assert.equal(song('D       A\nLuz'), '[D]Luz     [A]');
});

test('normaliza saltos de línea, tabulaciones y espacios duros', () => {
  assert.equal(song('D           A\r\nLuz de mi camino\r\n'), '[D]Luz de mi ca[A]mino');
  assert.equal(song('D\u00a0\u00a0\u00a0\u00a0\u00a0\u00a0\u00a0\u00a0\u00a0\u00a0\u00a0A\nLuz\u00a0de mi camino'), '[D]Luz de mi ca[A]mino');
  assert.equal(song('D\tA\nLuz de mi camino'), '[D]Luz de m[A]i camino'); // la tabulación llega a la columna 8
  assert.equal(song('D     A\nman\u0303ana azul'), '[D]mañana[A] azul'); // ñ en dos caracteres
});

test('un renglón solo de acordes queda como instrumental', () => {
  assert.equal(body('[Intro]\nD   A   Bm  G'), '{Intro}\n[D] [A] [Bm] [G]');
  assert.equal(body('Intro: | D  A | Bm - G | (2x)'), '{Intro}\n| [D] [A] | [Bm] - [G] | (2x)');
  assert.equal(body('[Intro] D A x2'), '{Intro}\n[D] [A] x2');
  assert.equal(body('[Intro] D A (bis)'), '{Intro}\n[D] [A] (bis)');
  assert.equal(song('D  A\n\nLuz de mi camino'), '[D] [A]\n\nLuz de mi camino');
  assert.equal(song('G  A\nD  A\nLuz de mi camino'), '[G] [A]\n[D]Luz[A] de mi camino');
  assert.equal(song('(G D) |Em|C|  G-D-Em'), '([G] [D]) | [Em] | [C] | [G] - [D] - [Em]');
});

test('una repetición sobre la letra no se pierde', () => {
  assert.equal(song('D           A   (2x)\nLuz de mi camino'), '[D]Luz de mi ca[A]mino (2x)');
});

test('ChordPro entra igual', () => {
  const x = '{Verso 1}\n[D]Luz de mi ca[A]mino\nfuerza en mi pe[G]lear\n{Coro}\n[G]Te lo vengo a [A]dar';
  assert.equal(body(x), x);
  assert.equal(
    body('{title: Luz}\n{key: D}\n{start_of_verse}\n[D]Luz de mi ca[A]mino\n{end_of_verse}\n\n{soc}\n[G]Te lo vengo\n{eoc}\n{comment: Puente}\n[Bm]fuerza\n{chorus}'),
    '{orden: V1 C Pu C}\n{Verso}\n[D]Luz de mi ca[A]mino\n{Coro}\n[G]Te lo vengo\n{Puente}\n[Bm]fuerza',
  );
  assert.equal(importChart('{key: D}\n[G]Luz').suggestedKey, 'D');
});

test('lo que sigue a {eoc} no queda adentro del coro', () => {
  assert.equal(body('{soc}\n[G]Te lo vengo\n{eoc}\n[D]Luz'), '{Coro}\n[G]Te lo vengo\n{Verso}\n[D]Luz');
});

test('pegar lo que ya está en nuestro formato no lo cambia', () => {
  const x = '{orden: V1 C V1}\n{Verso 1}\n[D]Luz de mi ca[A]mino\n\nfuerza\n{Coro}\n| [G] [A] | (2x)';
  assert.equal(body(x), x);
  const pasted = 'Intro: D A\n\nVerso 1\nD           A\nLuz de mi camino\n\nCoro\nG\nTe lo vengo\n\nVerso 1\n\nCoro\nA\nTodo lo que tengo';
  assert.equal(body(body(pasted)), body(pasted));
});

test('Do-Re-Mi se guarda en americano', () => {
  assert.equal(song('Re          La7\nLuz de mi camino'), '[D]Luz de mi ca[A7]mino');
  assert.equal(song('RE  LA/DO#  SIm  SOL'), '[D] [A/C#] [Bm] [G]');
  assert.equal(song('[Sib]Luz de [Fa]mi'), '[Bb]Luz de [F]mi');
});

test('es de acordes solo si todas las palabras lo son', () => {
  for (const lyric of ['A mi Dios', 'La, la, la', 'La la la', 'A Dios la gloria', 'Si', 'Mi luz', '(2x)', '| - |', 'Fe y amor', 'Re la']) {
    if (lyric === 'Si') continue; // una nota sola: no hay cómo distinguirla
    assert.equal(song(lyric), lyric);
    assert.deepEqual(importChart(lyric).suggestedKey, null, lyric);
  }
  assert.equal(song('D\nA mi Dios'), '[D]A mi Dios');
});

test('un acorde desconocido entre corchetes se conserva y se avisa', () => {
  const { body: b, issues } = importChart('[Coro]\n[H7]Te lo [G]vengo');
  assert.equal(b, '{Coro}\n[H7]Te lo [G]vengo');
  assert.deepEqual(issues.map((i) => [i.line, i.text]), [[2, 'H7']]);
});

test('un renglón que parece de acordes pero tiene algo raro queda como letra y se avisa', () => {
  const { body: b, issues } = importChart('[Coro]\nG   H7   D\nTe lo vengo');
  assert.equal(b, '{Coro}\nG   H7   D\nTe lo vengo');
  assert.deepEqual(issues.map((i) => i.line), [2]);
  assert.match(issues[0].reason, /H7/);
  assert.equal(importChart('A Dios la gloria').issues.length, 0);
});

test('reconoce los títulos en castellano y portugués', () => {
  const cases = {
    '[Coro]': 'Coro', 'Coro:': 'Coro', CORO: 'Coro', 'Refrão': 'Coro', '[Refrão]': 'Coro', Estribillo: 'Coro', '(Coro)': 'Coro',
    'Estrofa 2': 'Verso 2', 'Verso 2': 'Verso 2', 'VERSO II': 'Verso 2', '2ª Estrofa': 'Verso 2', '[Verso 1]': 'Verso 1',
    'Pré-Refrão': 'Pre-coro', 'Pre-coro': 'Pre-coro', Precoro: 'Pre-coro', 'PRE CORO:': 'Pre-coro',
    Puente: 'Puente', Ponte: 'Puente', Intro: 'Intro', 'Introdução': 'Intro', Final: 'Final', '[Outro]': 'Final',
    '[Primeira Parte]': 'Primeira Parte', '[riff]': 'riff',
  };
  for (const [title, expected] of Object.entries(cases)) {
    assert.equal(body(`${title}\nG\nTe lo vengo`), `{${expected}}\n[G]Te lo vengo`, title);
  }
});

test('un renglón de letra no pasa por título', () => {
  for (const lyric of ['Coro de ángeles', 'Final feliz', 'Señor:', 'Puente entre los dos', 'Solo']) {
    assert.equal(song(lyric), lyric);
  }
  assert.equal(song('[G]'), '[G]');
});

test('lo que hay antes del primer título va a «Canción»', () => {
  assert.equal(body('D\nLuz\n\n[Coro]\nG\nTe lo vengo'), '{Canción}\n[D]Luz\n{Coro}\n[G]Te lo vengo');
});

test('un segundo coro vacío o igual solo suma al recorrido', () => {
  const coro = 'G\nTe lo vengo';
  const base = `[Verso 1]\nD\nLuz\n\n[Coro]\n${coro}\n\n[Verso 2]\nD\nFuerza\n\n`;
  const expected = '{orden: V1 C V2 C}\n{Verso 1}\n[D]Luz\n{Coro}\n[G]Te lo vengo\n{Verso 2}\n[D]Fuerza';
  assert.equal(body(`${base}[Coro]`), expected);
  assert.equal(body(`${base}Coro:\n\n${coro}\n`), expected);
  assert.equal(body(`${base}Estribillo\nG \nTe  lo vengo`), expected);
});

test('un segundo coro distinto crea «Coro 2»', () => {
  assert.equal(
    body('[Coro]\nG\nTe lo vengo\n[Verso]\nD\nLuz\n[Coro]\nA\nTodo lo que tengo\n[Coro]'),
    '{orden: C V1 C2 C}\n{Coro}\n[G]Te lo vengo\n{Verso}\n[D]Luz\n{Coro 2}\n[A]Todo lo que tengo',
  );
  // No le roba el número a un «Coro 2» que viene después.
  const { sections } = parseChart(body('[Coro]\na uno\n[Coro]\nb dos\n[Coro 2]\nc tres')).chart;
  assert.deepEqual(sections.map((s) => s.title), ['Coro', 'Coro 3', 'Coro 2']);
});

test('una sección repetida tres veces no se multiplica', () => {
  const { chart } = parseChart(body('[Coro]\na uno\n[Coro]\nb dos\n[Coro]\nb dos\n[Coro]\na uno'));
  assert.deepEqual(chart.sections.map((s) => s.title), ['Coro', 'Coro 2']);
  assert.deepEqual(chart.route, ['C', 'C2', 'C2', 'C']);
});

test('un coro anunciado antes de estar escrito usa el que viene después', () => {
  assert.equal(body('[Coro]\n[Verso]\nLuz\n[Coro]\nG\nTe lo vengo'), '{orden: C V1 C}\n{Coro}\n[G]Te lo vengo\n{Verso}\nLuz');
});

test('las tablaturas se descartan y quedan en issues', () => {
  const tab = ['e|--0--2--|', 'B|--3-----|', 'G|--------|', 'D|--0h2p0-|', 'A|--------|', 'E|--------| (2x)'];
  const { body: b, issues } = importChart(`[Intro]\n${tab.join('\n')}\n\n[Coro]\nG\nTe lo vengo`);
  assert.equal(b, '{Coro}\n[G]Te lo vengo');
  assert.deepEqual(issues.map((i) => i.line), [2, 3, 4, 5, 6, 7]);
  assert.equal(issues[0].text, 'e|--0--2--|');
  assert.equal(importChart('G | D | Em').issues.length, 0);
});

test('Tom: y Tono: dan el tono', () => {
  assert.equal(importChart('Tom: G\n\nD\nLuz').suggestedKey, 'G');
  assert.equal(importChart('Tono: G\n\nD\nLuz').suggestedKey, 'G');
  assert.equal(importChart('Tono: Sol menor\n\nD\nLuz').suggestedKey, 'Gm');
  assert.equal(importChart('Tom: D#m\n\nD\nLuz').suggestedKey, 'Ebm');
  assert.equal(importChart('TOM: Db\nD\nLuz').suggestedKey, 'C#');
  assert.equal(body('Tom: G\n\nD\nLuz'), '{Canción}\n[D]Luz');
});

test('un segundo tono en el medio de la canción se avisa', () => {
  const { suggestedKey, issues } = importChart('Tom: G\nG\nLuz\nTom: A\nA\nfuerza');
  assert.equal(suggestedKey, 'G');
  assert.deepEqual(issues.map((i) => i.line), [4]);
});

test('con capo manda el tono de los acordes escritos y se avisa', () => {
  const chords = '\n\nG       D\nLuz de mi camino\nEm      C      G\nfuerza en mi pelear';
  const cases = [
    `Tom: A\n(forma dos acordes no tom de G)\nCapotraste na 2ª casa${chords}`,
    `Tom: A (forma dos acordes no tom de G)${chords}`,
    `Tom: A\nCapotraste na 2ª casa${chords}`,
    `Tono: A\nCapo 2${chords}`,
    `Tono: G\nCapo 2${chords}`, // quien lo escribió ya puso el de los acordes
    `Capo: 2${chords}`,
    `{key: A}\n{capo: 2}${chords}`,
  ];
  for (const text of cases) {
    const { suggestedKey, issues, body: b } = importChart(text);
    assert.equal(suggestedKey, 'G', text);
    assert.equal(issues.length, 1, text);
    assert.match(issues[0].reason, /G/);
    assert.doesNotMatch(b, /capo|tom|tono|forma/i);
  }
  for (const capo of ['Capo 2', 'Capo: 2', '(Capo 2)', 'Capo en 2', 'Capo en el 2º traste', 'Capo traste 2', 'Cejilla en 2', 'Capotraste na 2ª casa', 'Capo 2nd fret']) {
    assert.deepEqual(importChart(capo).issues.length, 1, capo);
    assert.equal(body(capo), '');
  }
  assert.equal(song('Capo 2 luz de mi camino'), 'Capo 2 luz de mi camino');
  assert.equal(importChart(`Tom: G\nCapo 0${chords}`).issues.length, 0);
});

test('sin dato propone el tono con más acordes diatónicos', () => {
  assert.equal(importChart('G D Em C').suggestedKey, 'G');
  assert.equal(importChart('Am F C G').suggestedKey, 'Am'); // empata con C: decide el primero
  assert.equal(importChart('F G Am C').suggestedKey, 'C'); // el primero no decide: decide el último
  assert.equal(importChart('Bm G D A Bm').suggestedKey, 'Bm');
  assert.equal(importChart('D A Bm F#m G D G A D').suggestedKey, 'D');
  assert.equal(importChart('Eb Bb Cm Ab').suggestedKey, 'Eb');
  assert.equal(importChart('D7M A/C# Bm7 Gadd9 Asus4').suggestedKey, 'D');
});

test('sin acordes no propone tono', () => {
  assert.equal(importChart('[Coro]\nTe lo vengo').suggestedKey, null);
  assert.deepEqual(importChart(''), { body: '', suggestedKey: null, issues: [] });
});

test('una canción completa', () => {
  const text = `Tom: D

[Intro] D  A  Bm  G

[Verso 1]
D           A
Luz de mi camino
Bm                G
fuerza en mi pelear

[Refrão]
D              A
todo lo que tengo

[Verso 2]
D
Luz

[Refrão]

[Final]
G  A  D`;
  assert.deepEqual(importChart(text), {
    body: [
      '{orden: In V1 C V2 C F}',
      '{Intro}', '[D] [A] [Bm] [G]',
      '{Verso 1}', '[D]Luz de mi ca[A]mino', '[Bm]fuerza en mi pelea[G]r',
      '{Coro}', '[D]todo lo que ten[A]go',
      '{Verso 2}', '[D]Luz',
      '{Final}', '[G] [A] [D]',
    ].join('\n'),
    suggestedKey: 'D',
    issues: [],
  });
});

test('reconoce los acordes entre paréntesis separados por espacios', () => {
  assert.equal(song('( G  D/F#  Em )'), '( [G] [D/F#] [Em] )');
  assert.equal(song('( D           A )\nLuz de mi camino'), 'Lu[D]z de mi cami[A]no');
});

test('un acorde con asterisco es el mismo acorde', () => {
  assert.equal(song('D*          A/C#*\nLuz de mi camino'), '[D]Luz de mi ca[A/C#]mino');
  assert.equal(song('G* D*'), '[G] [D]');
});

test('un título sin dos puntos seguido de acordes abre la sección', () => {
  assert.equal(body('Intro D - A  (2 veces)'), '{Intro}\n[D] - [A] (2 veces)');
  assert.equal(body('Verso 2 G D'), '{Verso 2}\n[G] [D]');
  // Con un solo acorde o con letra, no alcanza para decirlo.
  assert.equal(song('Coro de mi casa'), 'Coro de mi casa');
  assert.equal(song('Solo La'), 'Solo La');
});

test('descarta tablaturas con una barra adelante y lee títulos entre guiones, como en La Cuerda', () => {
  const { body: text, issues } = importChart('-----INTRO-----\n|e-----2---|\n|B---3---3-|\n\n== CORO ==\nD           A\nLuz de mi camino');
  assert.equal(text, '{Coro}\n[D]Luz de mi ca[A]mino');
  assert.equal(issues.filter(({ reason }) => reason.startsWith('Es una tablatura')).length, 2);
});

test('un renglón entre guiones es un título aunque el nombre no sea conocido', () => {
  assert.equal(body('-- Coro para terminar --\nD\nLuz'), '{Coro para terminar}\n[D]Luz');
  assert.equal(song('-- D - A --'), '-- [D] - [A] --');
});

// Como se copia de Cifra Club: un renglón vacío después de cada par y dos entre estrofas. Letras inventadas.
const spaced = (stanzas) => stanzas.map((s) => s.map((l) => `D      A\n${l}`).join('\n\n')).join('\n\n\n');

test('los renglones separados de a uno quedan juntos y las estrofas, separadas', () => {
  const text = `[Verso 1]\n\n${spaced([['Luz de mi camino', 'Fuerza en la tarde'], ['Canta la mañana', 'Canta la ciudad']])}`;
  assert.equal(body(text), '{Verso 1}\n[D]Luz de [A]mi camino\n[D]Fuerza [A]en la tarde\n\n[D]Canta l[A]a mañana\n[D]Canta l[A]a ciudad');
});

test('sin partes marcadas, propone versos y coro por las estrofas', () => {
  const chorus = ['Todo el pueblo canta', 'Todo el pueblo ríe'];
  const { body: text, issues } = importChart(
    spaced([['Luz de mi camino', 'Fuerza en la tarde'], chorus, ['Nueva es la mañana', 'Clara la ciudad'], [...chorus, 'Todo el pueblo ríe']]),
  );
  const { chart } = parseChart(text);
  assert.deepEqual(chart.sections.map((s) => s.title), ['Verso 1', 'Coro', 'Verso 2', 'Coro 2']);
  assert.equal(issues.filter(({ text: what }) => what === 'Partes').length, 1);
});

test('no parte en secciones lo que no tiene estrofas ni lo que ya viene marcado', () => {
  assert.equal(body('D\nLuz\n\nA\nFuerza\n\nG\nCanta'), '{Canción}\n[D]Luz\n\n[A]Fuerza\n\n[G]Canta');
  assert.equal(body('Coro\nD\nLuz\nA\nFuerza\n\nG\nCanta\nD\nRíe').match(/\{/g).length, 1);
});
