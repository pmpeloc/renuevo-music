import assert from 'node:assert/strict';
import test from 'node:test';
import { parseChart } from '../src/lib/chart.ts';
import { arrange, firstSung, opening, startAt, chordRows, entryChord } from '../src/lib/sing/arrange.ts';
import { SONG } from './helpers/song.mjs';

/** El arreglo de un texto. `beats` lleva la firma que le corresponde. */
function play(body, { original = 'C', route, beats } = {}) {
  const { chart } = parseChart(body);
  const go = (timing) => arrange(chart, original, route?.split(' ') ?? chart.route, timing);
  return go(beats ? { signature: go(null).signature, beats } : null);
}

/** En qué pulso de toda la canción se empieza a cantar cada línea. */
function clock({ bars }) {
  const at = [];
  let before = 0;
  for (const { beats, entries } of bars) {
    for (const { line, beat } of entries) at[line] = Math.round((before + beat) * 100) / 100;
    before += beats;
  }
  return at;
}

const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-6, `${actual} y se esperaba ${expected}`);

test('la canción de la maqueta: dos compases de entrada y uno por acorde', () => {
  const song = play(SONG);
  assert.equal(song.bars.length, 2 + 24);
  assert.deepEqual(song.bars[0], { chord: { root: 0, steps: [0, 4, 7], bass: 0 }, beats: 4, entries: [] });
  assert.deepEqual(song.bars[1], song.bars[0]);
  assert.deepEqual(song.bars.slice(2, 6).map(({ chord }) => chord), [
    { root: 0, steps: [0, 4, 7], bass: 0 },
    { root: 7, steps: [0, 4, 7], bass: 7 },
    { root: 9, steps: [0, 3, 7], bass: 9 },
    { root: 5, steps: [0, 4, 7], bass: 5 },
  ]);
  // Cada línea arranca con su primer acorde, y tiene dos.
  assert.deepEqual(clock(song), Array.from({ length: 12 }, (_, i) => 8 + i * 8));
});

test('la letra va entera, y el nombre de la parte solo en su primera línea', () => {
  const { lines } = play(SONG);
  assert.deepEqual(lines[0], { text: 'Cuando llega la mañana', part: 'Verso 1' });
  assert.deepEqual(lines[1], { text: 'abro el alma a tu canción', part: null });
  assert.deepEqual(lines.map(({ part }) => part).filter(Boolean), ['Verso 1', 'Verso 2', 'Coro']);
  // Los espacios que separan acordes no se muestran.
  assert.equal(play('{Coro}\n[C] [G]  Luz   de [C]mi [G]vida ').lines[0].text, 'Luz de mi vida');
});

test('un acorde de 8 pulsos deja la línea siguiente en el 8 y no en el 0', () => {
  // El último acorde del Verso 2 es el 15: la música queda sonando antes del Coro.
  const long = play(SONG, { beats: { 15: 8 } });
  assert.equal(long.bars[2 + 15].beats, 8);
  assert.deepEqual(clock(long).slice(7, 10), [64, 76, 84]);

  // Y si el Coro empieza antes de su acorde, entra al final de los 8.
  const early = SONG.replace('{Coro}\n[C]Luz', '{Coro}\nLa [C]luz');
  const { bars } = play(early, { beats: { 15: 8 } });
  assert.deepEqual(bars[17].entries.map(({ line }) => line), [8]);
  near(bars[17].entries[0].beat, 7.6);
  assert.deepEqual(bars[18].entries, []);
});

test('la línea que empieza antes de su acorde entra al final del compás anterior', () => {
  const { bars } = play('{Verso}\n[C]Luz de mi ca[G]mino\ncuando lle[Am]ga\nel [F]sol');
  // «cuando lle»: tres sílabas a 0,4 pulsos. «el»: una.
  assert.deepEqual(bars[3].entries.map(({ line }) => line), [1]);
  near(bars[3].entries[0].beat, 4 - 3 * 0.4);
  assert.deepEqual(bars[4].entries.map(({ line }) => line), [2]);
  near(bars[4].entries[0].beat, 4 - 0.4);
});

test('si las sílabas de antes no entran, van más rápido y no pisan a las del acorde', () => {
  const words = 'cuando la mañana me despierta con canciones nuevas y un poco de sol ';
  const { bars } = play(`{Verso}\n[C]Luz de mi ca[G]mino largo\n${words}[Am]ya\n[F]sol`);
  const [{ line, beat }] = bars[3].entries;
  assert.equal(line, 1);
  // «mino largo» son 4 sílabas a 0,3: queda libre desde el 1,2.
  near(beat, 1.2);
});

test('la primera línea puede empezar en la entrada, antes del primer acorde', () => {
  const song = play('{Verso}\nY cuando [C]llega [G]la [Am]luz [F]hoy');
  assert.equal(song.bars[1].entries[0].line, 0);
  near(song.bars[1].entries[0].beat, 4 - 3 * 0.4);
  assert.deepEqual(song.bars[2].entries, []);
});

test('sigue el recorrido, con las repeticiones y el nombre de cada parte', () => {
  const { bars, lines } = play(SONG, { route: 'V1 V1 C' });
  assert.equal(bars.length, 2 + 24);
  assert.equal(lines.length, 12);
  assert.deepEqual(lines.flatMap(({ part }, i) => (part ? [[i, part]] : [])), [[0, 'Verso 1'], [4, 'Verso 1'], [8, 'Coro']]);
  assert.equal(lines[4].text, lines[0].text);
});

test('los tiempos van por acorde del texto guardado: corregir uno lo corrige en todas sus vueltas', () => {
  const { bars } = play(SONG, { route: 'C V1 C', beats: { 16: 2 } });
  assert.deepEqual(bars.flatMap(({ beats }, i) => (beats === 4 ? [] : [[i, beats]])), [[2, 2], [2 + 16, 2]]);
});

test('con otros acordes en el texto, los tiempos no se aplican', () => {
  const { chart } = parseChart(SONG);
  const { signature } = arrange(chart, 'C', chart.route, null);
  const edited = parseChart(SONG.replace('[Am]abro', '[Dm]abro')).chart;
  const plain = arrange(edited, 'C', edited.route, null);
  assert.notEqual(plain.signature, signature);
  assert.deepEqual(arrange(edited, 'C', edited.route, { signature, beats: { 0: 8, 3: 2 } }), plain);
  // Corregir solo la letra no los pierde.
  assert.equal(play(SONG.replace('mañana', 'mañanita').replace('Luz de', 'Sol de')).signature, signature);
  // Sacar un acorde y sumarle ese nombre a otro no engaña a la firma.
  assert.notEqual(play('{C}\n[C]a [G]b [C]c [G]d').signature, play('{C}\n[C G]a [C]c [G]d [F]e [C]b').signature);
});

test('un tiempo imposible vale 4 pulsos', () => {
  const { chart } = parseChart(SONG);
  const plain = arrange(chart, 'C', chart.route, null);
  assert.deepEqual(arrange(chart, 'C', chart.route, { signature: plain.signature }), plain);
  const { bars } = play(SONG, { beats: { 0: 0, 1: 33, 2: 2.5, 3: '8', 4: null, 5: 1, 6: 32 } });
  assert.deepEqual(bars.slice(2, 9).map(({ beats }) => beats), [4, 4, 4, 4, 4, 1, 32]);
});

test('un acorde raro alarga el anterior', () => {
  const { bars, lines } = play('{Verso}\n[C]Luz de [N.C.]mi ca[G]mino\n[%]hoy [Am]canto\n[F]sol', { beats: { 1: 2 } });
  assert.deepEqual(bars.map(({ chord, beats }) => [chord.root, beats]), [[0, 4], [0, 4], [0, 6], [7, 8], [9, 4], [5, 4]]);
  // «hoy» se canta con el acorde raro: a los 4 pulsos del que viene sonando.
  assert.deepEqual(bars[3].entries, [{ line: 1, beat: 4 }]);
  assert.equal(lines.length, 3);
});

test('si el primero es raro, se alarga la entrada', () => {
  const { bars } = play('{Verso}\n[N.C.]Luz [C]de [G]mi [Am]ca[F]mino');
  assert.deepEqual(bars.map(({ chord, beats }) => [chord.root, beats]), [[0, 4], [0, 8], [0, 4], [7, 4], [9, 4], [5, 4]]);
  assert.deepEqual(bars[1].entries, [{ line: 0, beat: 4 }]);
});

test('las partes sin letra tienen su propia línea, con su nombre', () => {
  const { bars, lines } = play('{Intro}\n[C] [G]\n{Coro}\n( [Am] - [F] )\n[C]Luz [G]mía');
  assert.equal(bars.length, 2 + 6);
  // El nombre de la parte va en su primera línea que se muestra.
  assert.deepEqual(lines, [
    { text: '', part: 'Intro', music: true },
    { text: '', part: 'Instrumental', music: true },
    { text: 'Luz mía', part: 'Coro' },
  ]);
  assert.deepEqual(bars.map(({ entries }) => entries), [[], [], [{ line: 0, beat: 0 }], [], [{ line: 1, beat: 0 }], [], [{ line: 2, beat: 0 }], []]);
});

test('el interludio no queda marcado como el coro que lo rodea', () => {
  const { bars, lines } = play('{orden: C It C}\n{Coro}\n[C]Luz [G]mía\n[Am]\n{Interludio}\n[F] [G]\n\n[Am] [G]');
  assert.deepEqual(lines.map(({ part, music }) => [part, Boolean(music)]), [['Coro', false], ['Interludio', true], ['Coro', false]]);
  // Un acorde suelto al final del coro sigue siendo del coro.
  assert.deepEqual(bars.flatMap(({ entries }, i) => entries.map(({ line }) => [i, line])), [[2, 0], [5, 1], [9, 2]]);
  assert.equal(firstSung(lines), 0);
});

test('se empieza donde entra la voz, aunque antes haya una introducción', () => {
  const song = play('{Intro}\n[C] [G]\n{Coro}\n[Am]Luz [F]mía');
  assert.equal(firstSung(song.lines), 1);
  assert.equal(opening(song).arrangement.bars[0].chord.root, 9);
  // Tocar la introducción la toca desde ahí, sin cuenta: no hay que cantar.
  assert.deepEqual(startAt(song, 0), { bar: 2, skip: 0, lead: 0 });
});

test('una línea que arranca con dos acordes se empieza a cantar en el segundo', () => {
  const { bars } = play('{Coro}\n[C] [G]Luz\n - [Am]sol\n[F]mar');
  assert.deepEqual(bars.slice(2).map(({ entries }) => entries), [
    [],
    [{ line: 0, beat: 0, ahead: 4 }],
    [{ line: 1, beat: 0 }],
    [{ line: 2, beat: 0 }],
  ]);
});

test('los acordes se cuentan desde la tónica, con su bajo', () => {
  const { bars } = play('{Coro}\n[D/F#]Luz [Asus4]de [Bm7]mi [G5]mar [F#dim]hoy [Sol]va', { original: 'D' });
  assert.deepEqual(bars.slice(2).map(({ chord }) => chord), [
    { root: 0, steps: [0, 4, 7], bass: 4 },
    { root: 7, steps: [0, 5, 7], bass: 7 },
    { root: 9, steps: [0, 3, 7], bass: 9 },
    { root: 5, steps: [0, 0, 7], bass: 5 },
    { root: 4, steps: [0, 3, 6], bass: 4 },
    { root: 5, steps: [0, 4, 7], bass: 5 },
  ]);
});

test('sin letra, o con menos de 4 acordes, no hay qué cantar', () => {
  assert.equal(play('{Coro}\n[C]Luz [G]de [C]mar'), null);
  assert.equal(play('{Coro}\n[C]Luz [G]de [N.C.]mi [C]mar'), null);
  assert.equal(play('{Intro}\n[C] [G] [Am] [F]'), null);
  assert.equal(play(''), null);
  assert.equal(play(SONG, { route: 'X' }), null);
});

test('desde el comienzo se escuchan dos compases, y una introducción larga se saltea', () => {
  assert.deepEqual(startAt(play(SONG), null), { bar: 0, skip: 0, lead: 8 });
  assert.deepEqual(startAt(play('{Intro}\n[C] [G]\n{Coro}\n[Am]Luz [F]mía'), null), { bar: 2, skip: 0, lead: 8 });
  // Aunque el último acorde de la introducción dure más que la entrada.
  assert.deepEqual(startAt(play('{Intro}\n[C] [G]\n{Coro}\n[Am]Luz [F]mía', { beats: { 1: 12 } }), null), { bar: 3, skip: 4, lead: 8 });
  // Si la letra se adelanta al acorde, la cuenta termina antes.
  assert.deepEqual(startAt(play('{Verso}\nY cuando [C]llega [G]la [Am]luz [F]hoy'), null), { bar: 0, skip: 0, lead: 7 });
});

test('la entrada es el acorde donde empieza la voz, sostenido, y no el final de la introducción', () => {
  const song = play('{Intro}\n[G] [A]\n{Coro}\n[C]Luz [F]mía');
  const { arrangement, beat } = opening(song);
  assert.deepEqual(arrangement.bars.slice(0, 3).map(({ chord, beats, held }) => [chord.root, beats, Boolean(held)]), [[0, 4, true], [0, 4, true], [0, 4, false]]);
  assert.deepEqual(startAt(arrangement, null), { bar: 0, skip: 0, lead: 8 });
  assert.equal(beat % 4, 0);
  // Si la letra se adelanta, el compás donde entra suena normal y entre todo son dos compases.
  const early = opening(play('{Verso}\nY cuando [C]llega [G]la [Am]luz [F]hoy'));
  assert.equal(startAt(early.arrangement, null).lead, 8);
  assert.equal(early.arrangement.bars.findIndex(({ held }) => !held), 1);
  assert.equal(song.bars.some(({ held }) => held), false, 'el arreglo guardado no cambia');
});

test('desde una línea hay siempre 3 pulsos de cuenta, y se entra enseguida', () => {
  const bar = (beats, ...entries) => ({ chord: { root: 0, steps: [0, 4, 7], bass: 0 }, beats, entries });
  for (const beat of [0, 0.8, 2.1, 3.9]) {
    for (const before of [4, 2, 1]) {
      const bars = [bar(4), bar(4), bar(before), bar(4, { line: 0, beat })];
      const start = startAt({ bars, lines: [{ text: 'Luz', part: null }], signature: '' }, 0);
      assert.equal(start.lead, 3);
      assert.ok(Number.isInteger(start.skip) && start.skip >= 0 && start.skip < bars[start.bar].beats);
      const from = bars.slice(0, start.bar).reduce((sum, { beats }) => sum + beats, 0) + start.skip;
      // Del «1» a la primera sílaba.
      const wait = 8 + before + beat - (from + 2);
      assert.ok(wait > 0 && wait <= 1, `con la entrada en ${beat} espera ${wait}`);
    }
  }
});

test('la primera línea tocada también entra directo', () => {
  assert.deepEqual(startAt(play(SONG), 0), { bar: 1, skip: 1, lead: 3 });
  assert.deepEqual(startAt(play(SONG), 1), { bar: 3, skip: 1, lead: 3 });
});

test('cada línea que se canta trae sus renglones con acordes, y ninguno se pierde', () => {
  const { chart } = parseChart('{orden: In V1 C V1}\n{Intro}\n[C] [G]\n[Am] [F]\n{Verso}\n[C]Luz de [G]mi\nvida\n[Am]\n{Coro}\n[F]\n[G]Sol');
  const { lines } = arrange(chart, 'C', chart.route, null);
  const rows = chordRows(chart, chart.route);
  assert.equal(rows.length, lines.length);
  const chords = rows.map((row) => row.map((line) => line.flatMap(({ chord }) => chord ?? []).join(' ')));
  // El acorde suelto del final es del renglón de arriba; el del comienzo de una parte, del que sigue.
  assert.deepEqual(chords, [['C G', 'Am F'], ['C G'], ['', 'Am'], ['F', 'G'], ['C G'], ['', 'Am']]);
});

test('la entrada dice el acorde que suena: el de la voz, no el primero de la introducción', () => {
  const entry = (text) => {
    const { chart } = parseChart(text);
    return entryChord(chart, chart.route);
  };
  assert.equal(entry('{Intro}\n[G] [A]\n{Verso}\n[D]Luz [Bm7]mía'), 'D');
  // Si la voz se adelanta, todavía suena el anterior.
  assert.equal(entry('{Intro}\n[G] [A]\n{Verso}\nY cuando [D]llega [G]luz'), 'A');
  assert.equal(entry('{Verso}\nY cuando [D]llega [G]la [A]luz [G]hoy'), 'D');
});
