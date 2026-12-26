import assert from 'node:assert/strict';
import test from 'node:test';
import {
  LIMITS, judge, learnedLimits, placeIn, recommend, strongKeyOf, usualKeys,
} from '../src/lib/sing/congregation.ts';
import { parseNote } from '../src/lib/voice/notes.ts';

const melody = (key, low, high, notes = null) => ({ key, low: parseNote(low), high: parseNote(high), notes });
// Los tonos que más usa el equipo, en orden.
const team = ['D', 'B', 'A', 'C', 'E', 'G'];
const advise = (song, more = {}) => recommend({ melody: song, team, limits: LIMITS, voice: null, strong: null, ...more });

test('los límites de arranque son La y Re agudo', () => {
  assert.deepEqual(LIMITS, { low: parseNote('A3'), high: parseNote('D5') });
});

test('canciones del repertorio: el tono en que canta toda la iglesia', () => {
  const songs = [
    ['Santo por Siempre', melody('C#', 'C#4', 'F#5'), 'A', false],
    ['Tumbas a Jardines', melody('B', 'F#4', 'G#5'), 'E', false],
    ['Agnus Dei', melody('C', 'E4', 'F5'), 'A', false],
    ['Abre Mis Ojos', melody('E', 'G#3', 'C#5'), 'F', false],
    ['Ya No Soy Esclavo', melody('Ab', 'F4', 'Ab5'), 'D', false],
    ['Glorioso Día', melody('D', 'B3', 'F#5'), 'Bb', true],
  ];
  for (const [title, song, key, wide] of songs) {
    const { people, wide: isWide } = advise(song);
    assert.deepEqual([people, isWide], [key, wide], title);
  }
});

test('da lo mismo en qué octava la cantaron: un varón y una mujer dan el mismo tono', () => {
  const her = melody('C', 'E4', 'F5');
  const him = { ...her, low: her.low - 12, high: her.high - 12 };
  assert.equal(advise(him).people, advise(her).people);
  assert.deepEqual(placeIn(him, 'A', LIMITS), placeIn(her, 'A', LIMITS));
});

test('da lo mismo en qué tono la cantaron', () => {
  assert.equal(advise(melody('D', 'F#4', 'G5')).people, advise(melody('C', 'E4', 'F5')).people);
});

test('una canción menor se recomienda en un tono menor', () => {
  assert.match(advise(melody('Em', 'E4', 'E5')).people, /m$/);
});

test('sin tonos de la banda elige igual, uno de los que entran', () => {
  const { people, wide } = advise(melody('B', 'F#4', 'G#5'), { team: [] });
  assert.equal(wide, false);
  const { over, under } = placeIn(melody('B', 'F#4', 'G#5'), people, LIMITS);
  assert.deepEqual([over, under], [0, 0]);
});

test('si se queda mucho tiempo arriba de Do agudo, baja', () => {
  // De Do a Re agudo, casi todo el tiempo en la nota más alta.
  const long = melody('C', 'C4', 'D5', [[60, 4], [67, 6], [74, 20]]);
  const passing = melody('C', 'C4', 'D5', [[60, 14], [67, 15], [74, 1]]);
  assert.equal(advise(passing, { team: ['C'] }).people, 'C');
  const { people } = advise(long, { team: ['C'] });
  assert.notEqual(people, 'C');
  assert.ok(placeIn(long, people, LIMITS).high <= parseNote('C5'));
});

test('cómo queda en otro tono: alto, bajo o bien', () => {
  const santo = melody('C#', 'C#4', 'F#5');
  assert.equal(judge(santo, 'D', 'A', LIMITS), 'high');
  assert.equal(placeIn(santo, 'D', LIMITS).high, parseNote('G5'));
  assert.equal(judge(santo, 'F', 'A', LIMITS), 'low');
  assert.equal(judge(santo, 'A', 'A', LIMITS), 'good');
  // Entra, pero queda sin fuerza.
  assert.equal(judge(melody('C', 'G4', 'C5'), 'G', 'C', LIMITS), 'low');
  // De otro modo no se puede comparar.
  assert.equal(judge(santo, 'Am', 'A', LIMITS), null);
});

test('la voz de quien dirige corre el tono hasta dos semitonos, sin sacar a la gente', () => {
  const song = melody('A', 'C4', 'C5');
  const base = advise(song, { team: ['A'] });
  assert.deepEqual([base.people, base.key, base.leader], ['A', 'A', 'unknown']);

  const fits = advise(song, { team: ['A'], voice: { low: parseNote('A2'), high: parseNote('E4') } });
  assert.deepEqual([fits.key, fits.leader], ['A', 'fits']);

  // Le queda grave: con dos semitonos más arriba, la iglesia todavía llega a Re.
  const deep = advise(song, { team: ['A'], voice: { low: parseNote('Eb3'), high: parseNote('Eb4') } });
  assert.deepEqual([deep.people, deep.key, deep.leader, deep.trouble], ['A', 'B', 'moved', 'low']);

  // No le entra en ninguno cerca: no se fuerza, y la gente manda.
  const apart = advise(song, { team: ['A'], voice: { low: parseNote('E3'), high: parseNote('A3') } });
  assert.deepEqual([apart.key, apart.leader], ['A', 'apart']);
});

test('nunca se corre por quien dirige a un tono al que la gente no llega', () => {
  const song = melody('A', 'A3', 'D5');
  const { key, people, leader } = advise(song, { team: ['A'], voice: { low: parseNote('B2'), high: parseNote('G4') } });
  // La grave le queda justa, y dos semitonos: subir dejaría a la gente en Mi agudo.
  assert.deepEqual([people, key, leader], ['A', 'A', 'apart']);
});

test('dos veces fuerte en un tono: va antes que la regla', () => {
  const answers = [
    { song_id: 's', key: 'C', answer: 'strong', side: null },
    { song_id: 's', key: 'D', answer: 'strong', side: null },
    { song_id: 'otra', key: 'E', answer: 'strong', side: null },
    { song_id: 's', key: 'C', answer: 'strong', side: null },
  ];
  assert.deepEqual(strongKeyOf('s', answers), { key: 'C', times: 2 });
  assert.equal(strongKeyOf('otra', answers), null);
  const { people, why } = advise(melody('C#', 'C#4', 'F#5'), { strong: { key: 'C', times: 2 } });
  assert.deepEqual([people, why], ['C', 'sung']);
});

test('si en ese tono también costó las mismas veces, no alcanza', () => {
  const at = (answer) => ({ song_id: 's', key: 'C', answer, side: answer === 'hard' ? 'high' : null });
  assert.equal(strongKeyOf('s', [at('strong'), at('strong'), at('hard'), at('hard')]), null);
});

test('sin melodía, lo que la gente ya cantó fuerte igual sirve', () => {
  const found = advise(null, { strong: { key: 'G', times: 3 } });
  assert.deepEqual([found.people, found.key, found.why, found.times], ['G', 'G', 'sung', 3]);
  assert.equal(advise(null), null);
});

// La más alta en `top`, escrita en Do y cantada en Do.
const top = (note) => ({ key: 'C', low: parseNote('C4'), high: parseNote(note) });
const many = (count, songs, answer, side = null) =>
  Array.from({ length: count }, (_, i) => ({ song_id: songs[i % songs.length], key: 'C', answer, side }));

test('cinco «le costó» por alta en tres canciones bajan el límite un semitono', () => {
  const melodies = new Map([['a', top('D5')], ['b', top('D5')], ['c', top('D5')]]);
  const answers = many(5, ['a', 'b', 'c'], 'hard', 'high');
  assert.deepEqual(learnedLimits(answers, melodies), { low: LIMITS.low, high: LIMITS.high - 1 });
  assert.deepEqual(learnedLimits(answers.slice(1), melodies), LIMITS, 'cuatro no alcanzan');
  assert.deepEqual(learnedLimits(many(5, ['a', 'b'], 'hard', 'high'), melodies), LIMITS, 'dos canciones no alcanzan');
  assert.deepEqual(learnedLimits(many(5, ['a', 'b', 'c'], 'hard', 'low'), melodies), LIMITS, 'por baja no dice nada de arriba');
});

test('nunca se corre más de dos semitonos', () => {
  const songs = ['a', 'b', 'c'];
  const low = new Map(songs.map((id) => [id, top('C5')]));
  assert.equal(learnedLimits(many(60, songs, 'hard', 'high'), low).high, LIMITS.high - 2);
  const high = new Map(songs.map((id) => [id, top('E5')]));
  assert.equal(learnedLimits(many(60, songs, 'strong'), high).high, LIMITS.high + 2);
});

test('si donde costó también cantaron fuerte, el límite queda', () => {
  const songs = ['a', 'b', 'c'];
  const melodies = new Map(songs.map((id) => [id, top('D5')]));
  assert.deepEqual(learnedLimits([...many(5, songs, 'hard', 'high'), ...many(6, songs, 'strong')], melodies), LIMITS);
});

test('abajo aprende igual que arriba', () => {
  const songs = ['a', 'b', 'c'];
  const at = (low) => new Map(songs.map((id) => [id, { key: 'C', low: parseNote(low), high: parseNote('C5') }]));
  assert.equal(learnedLimits(many(5, songs, 'hard', 'low'), at('A3')).low, LIMITS.low + 1);
  assert.equal(learnedLimits(many(5, songs, 'strong'), at('Ab3')).low, LIMITS.low - 1);
});

test('una respuesta sin melodía conocida no mueve los límites', () => {
  assert.deepEqual(learnedLimits(many(9, ['a', 'b', 'c'], 'hard', 'high'), new Map()), LIMITS);
});

test('los tonos de la banda, del más usado al menos', () => {
  assert.deepEqual(usualKeys(['D', 'A', null, 'D', 'B', 'A', 'D']), ['D', 'A', 'B']);
});
