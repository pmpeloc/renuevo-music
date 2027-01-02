import assert from 'node:assert/strict';
import test from 'node:test';

const { MUSICAL_KEYS } = await import('../src/types/index.ts');
const { chordNotation, displayKey, interval, isMinor, parseChord, renderChord, shiftKey, toAmerican } =
  await import('../src/lib/chords.ts');

const r = (t, original, sounding, capo = 0, notation = 'american') =>
  renderChord(t, { original, sounding, capo, notation });

const NOTES = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
// Altura de una nota escrita, calculada acá aparte para no comparar el motor consigo mismo.
const pitch = (name) => (NOTES[name[0]] + (name.endsWith('#') ? 1 : name.endsWith('b') ? 11 : 0)) % 12;
const pitches = (chord) => {
  const [, root, bass] = chord.match(/^([A-G][#b]?)[^/]*(?:\/([A-G][#b]?))?$/);
  return bass ? [pitch(root), pitch(bass)] : [pitch(root)];
};
const keyPitch = (key) => pitch(key.replace('m', ''));

test('transpone y respeta bajos, calidad y capo', () => {
  assert.equal(r('G', 'G', 'A'), 'A');
  assert.equal(r('D/F#', 'D', 'C'), 'C/E');
  assert.equal(r('G', 'G', 'G', 2), 'F'); // suena en G, capo 2
  assert.equal(r('G', 'G', 'A', 2), 'G'); // sube a A, mismo capo
  assert.equal(r('F#m7(b5)', 'G', 'A'), 'G#m7(b5)');
  assert.equal(r('Solm', 'Gm', 'Am'), 'Am');
});

test('elige sostenido o bemol según el tono, y el bajo según su acorde', () => {
  assert.equal(r('E/G#', 'C', 'C'), 'E/G#');
  assert.equal(r('Bb', 'C', 'C'), 'Bb'); // bVII, no A#
  assert.equal(r('C', 'G', 'Eb'), 'Ab');
  assert.equal(r('A#', 'C', 'C'), 'Bb'); // se corrige la escritura, no la altura
  assert.equal(r('Bb', 'Am', 'Am'), 'Bb'); // bII en menor
  assert.equal(r('E7', 'Am', 'C#m'), 'G#7');
  assert.equal(r('F', 'Am', 'Ebm'), 'B'); // sería Cb
});

test('escribe en Do-Re-Mi', () => {
  assert.equal(r('C7M', 'C', 'D', 0, 'latin'), 'Re7M');
  assert.equal(r('D/F#', 'D', 'Bb', 0, 'latin'), 'Sib/Re');
  assert.equal(r('F#m', 'A', 'A', 0, 'latin'), 'Fa#m');
});

test('escribe en grados, sin contar el capo', () => {
  assert.equal(r('Em', 'G', 'A', 3, 'degrees'), 'vi');
  assert.equal(r('F', 'G', 'G', 0, 'degrees'), 'bVII');
  assert.equal(r('G', 'Am', 'Bm', 0, 'degrees'), 'VII');
  assert.equal(r('Em7', 'G', 'G', 0, 'degrees'), 'vi7');
  assert.equal(r('Emin7', 'G', 'G', 0, 'degrees'), 'vi7');
  assert.equal(r('E-7', 'G', 'G', 0, 'degrees'), 'vi7');
  assert.equal(r('Emaj7', 'G', 'G', 0, 'degrees'), 'VImaj7');
  assert.equal(r('Emadd9', 'G', 'G', 0, 'degrees'), 'viadd9');
  assert.equal(r('Ema7', 'G', 'G', 0, 'degrees'), 'VIma7');
  assert.equal(r('E-5', 'G', 'G', 0, 'degrees'), 'VI-5');
  assert.equal(r('F#dim', 'G', 'G', 0, 'degrees'), 'viidim');
  assert.equal(r('F#°', 'G', 'G', 0, 'degrees'), 'vii°');
  assert.equal(r('Ebm', 'G', 'G', 0, 'degrees'), 'bvi');
  assert.equal(r('D/F#', 'G', 'G', 0, 'degrees'), 'V/VII');
  const major = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'].map((c) => r(c, 'C', 'C', 0, 'degrees'));
  assert.deepEqual(major, ['I', '#I', 'II', 'bIII', 'III', 'IV', '#IV', 'V', 'bVI', 'VI', 'bVII', 'VII']);
  const minor = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'].map((c) => r(c, 'Cm', 'Cm', 0, 'degrees'));
  assert.deepEqual(minor, ['I', 'bII', 'II', 'III', '#III', 'IV', '#IV', 'V', 'VI', '#VI', 'VII', '#VII']);
});

test('escribe en números: el menor con «m» y lo agregado arriba, para que 5⁷ no se lea 57', () => {
  const cases = { G: '1', Am: '2m', D7: '5⁷', Em7: '6m⁷', 'E-7': '6m⁷', Emin: '6m', Cmaj7: '4maj⁷', Dsus4: '5sus⁴', D11: '5¹¹', 'D/F#': '5/7', F: 'b7', 'F#dim': '7dim', 'F#m7(b5)': '7m⁷(b⁵)' };
  for (const [chord, number] of Object.entries(cases)) assert.equal(r(chord, 'G', 'A', 3, 'numbers'), number, chord);
  assert.equal(r('Am', 'Am', 'Bm', 0, 'numbers'), '1m');
  assert.equal(r('G', 'Am', 'Bm', 0, 'numbers'), '7');
  assert.equal(r('(riff)', 'G', 'G', 0, 'numbers'), '(riff)');
});

test('lo que no es un acorde queda como vino', () => {
  for (const text of ['(riff)', 'H7', 'N.C.', 'G D', '', 'Bo', 'G*']) assert.equal(r(text, 'G', 'A'), text);
});

test('parseChord no confunde palabras con acordes', () => {
  for (const word of ['Amor', 'Dios', 'Es', 'Cada', 'Gloria', 'Fe', 'Solo', 'Dame', 'Eso', 'Ama', 'Bebe', 'Gracias', 'Fama',
    'Sola', 'Mira', 'Sin', 'Doy', 'Lado', 'la', 'mi', 'si', 'sol', 'do', 'a', 'e', 'La,', 'Desde', 'Aba', 'Add', 'Dim', 'Bbb']) {
    assert.equal(parseChord(word), null, word);
  }
});

test('parseChord lee americano y Do-Re-Mi', () => {
  assert.deepEqual(parseChord('D/F#'), { root: 2, quality: '', bass: 6 });
  assert.deepEqual(parseChord('Bbm7'), { root: 10, quality: 'm7', bass: null });
  assert.deepEqual(parseChord('Do'), { root: 0, quality: '', bass: null });
  assert.deepEqual(parseChord('Sol#m7/Re#'), { root: 8, quality: 'm7', bass: 3 });
  assert.deepEqual(parseChord('LAm'), { root: 9, quality: 'm', bass: null });
  assert.deepEqual(parseChord('Fadd9'), { root: 5, quality: 'add9', bass: null });
  assert.deepEqual(parseChord('Fa'), { root: 5, quality: '', bass: null });
  assert.deepEqual(parseChord('G6/9'), { root: 7, quality: '6/9', bass: null });
  assert.deepEqual(parseChord('C7/9/E'), { root: 0, quality: '7/9', bass: 4 });
  assert.deepEqual(parseChord('Cb'), { root: 11, quality: '', bass: null });
  assert.deepEqual(parseChord('E#'), { root: 5, quality: '', bass: null });
});

test('acepta las calidades que usan los cifrados', () => {
  for (const q of ['', 'm', 'min', 'maj7', 'Maj7', 'M7', '7M', 'ma7', 'm7', 'm7M', 'm(maj7)', 'mM7', '7', '6', '9', '11', '13', '69',
    '6/9', '6(9)', '7(9)', '7/9', '7/4', '7(4)', '4', '2', '5', 'sus', 'sus2', 'sus4', '7sus4', '9sus4', 'add9', '(add9)', 'madd9',
    'dim', 'dim7', '°', 'º', '°7', 'ø', 'aug', '+', '5+', '7(#5)', '7(b9)', '7(#9)', '7b9', '7#11', '7(b13)', '7(#5/b9)', '7(b5,9)',
    'm7(b5)', 'm7b5', 'm7(5-)', 'm7/5-', '7+', '7(13-)', '-7', '(no3)', '7alt', 'm6', 'm9', 'm11', 'maj9', '7M(9)', '4/7']) {
    for (const root of ['C', 'F#', 'Bb', 'Sol', 'Mib']) {
      assert.ok(parseChord(root + q), root + q);
      assert.equal(parseChord(root + q).quality, q);
    }
  }
});

test('chordNotation y toAmerican', () => {
  assert.equal(chordNotation('G7'), 'american');
  assert.equal(chordNotation('Sol7'), 'latin');
  assert.equal(chordNotation('Hola'), null);
  assert.equal(toAmerican('Sibm7/Lab'), 'Bbm7/Ab');
  assert.equal(toAmerican('DO#m'), 'C#m');
  assert.equal(toAmerican('F#m7(b5)'), 'F#m7(b5)');
  assert.equal(toAmerican('(riff)'), '(riff)');
});

test('intervalos, tonos corridos y modo', () => {
  assert.equal(interval('G', 'A'), 2);
  assert.equal(interval('A', 'G'), 10);
  assert.equal(interval('C', 'Am'), 9);
  assert.equal(shiftKey('G', -2), 'F');
  assert.equal(shiftKey('Bm', 1), 'Cm');
  assert.equal(shiftKey('C', -25), 'B');
  assert.equal(isMinor('Ebm'), true);
  assert.equal(isMinor('Eb'), false);
});

test('displayKey avisa si falta el tono o si es de otro modo', () => {
  assert.deepEqual(displayKey(null, 'C'), { key: 'C', status: 'unset' });
  assert.deepEqual(displayKey('Am', 'C'), { key: 'C', status: 'mode-mismatch' });
  assert.deepEqual(displayKey('C', 'Am'), { key: 'Am', status: 'mode-mismatch' });
  assert.deepEqual(displayKey('Eb', 'C'), { key: 'Eb', status: 'ok' });
});

test('los 24 tonos, ida y vuelta, con todos los capos', () => {
  const roots = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
  const chords = roots.flatMap((c, i) => [c, `${c}m`, ...roots.map((b) => `${c}/${b}`), `${c}m7/${roots[(i + 3) % 12]}`]);
  for (const from of MUSICAL_KEYS) {
    for (const to of MUSICAL_KEYS.filter((k) => isMinor(k) === isMinor(from))) {
      const delta = keyPitch(to) - keyPitch(from);
      for (let capo = 0; capo <= 11; capo++) {
        for (const chord of chords) {
          const there = r(chord, from, to, capo);
          assert.doesNotMatch(there, /E#|B#|Cb|Fb|##|bb|#b|b#/, `${chord} de ${from} a ${to}, capo ${capo}`);
          const expected = pitches(chord).map((p) => (p + delta - capo + 36) % 12);
          assert.deepEqual(pitches(there), expected, `${chord} de ${from} a ${to}, capo ${capo}: ${there}`);
          // Vuelta: lo escrito está en el tono `to` menos el capo.
          assert.deepEqual(pitches(r(there, shiftKey(to, -capo), from)), pitches(chord));
        }
      }
    }
  }
});

test('las tónicas y los acordes diatónicos se escriben como en la armadura', () => {
  for (const key of MUSICAL_KEYS) {
    const tonic = isMinor(key) ? 'Am' : 'C';
    assert.equal(r(tonic, tonic, key), key);
  }
  const scale = (to) => ['C', 'Dm', 'Em', 'F', 'G', 'Am', 'Bdim'].map((c) => r(c, 'C', to)).join(' ');
  assert.equal(scale('Ab'), 'Ab Bbm Cm Db Eb Fm Gdim');
  assert.equal(scale('E'), 'E F#m G#m A B C#m D#dim');
  assert.equal(scale('F'), 'F Gm Am Bb C Dm Edim');
  assert.equal(scale('F#'), 'F# G#m A#m B C# D#m Fdim'); // E# se escribe F
});

test('la versión simple saca séptimas, agregados y bajos, en cualquier tono y escritura', () => {
  const simple = (text, sounding = 'C', notation = 'american') => renderChord(text, { original: 'C', sounding, capo: 0, notation, simple: true });
  const cases = {
    'F#m7': 'F#m', 'F#/A#': 'F#', F7M: 'F', Cmaj7: 'C', G7: 'G', Am: 'Am', 'A7/C#': 'A', Dadd9: 'D', 'Bm7b5': 'Bdim', 'C+': 'Caug', Asus4: 'Asus4', A7sus4: 'Asus4', Dsus2: 'Dsus2', E5: 'E5', 'G/B': 'G',
  };
  for (const [full, plain] of Object.entries(cases)) assert.equal(simple(full), plain, full);
  assert.equal(simple('Dm7/C', 'D'), 'Em');
  assert.equal(simple('F7M', 'C', 'latin'), 'Fa');
  assert.equal(simple('Dm7', 'C', 'degrees'), 'ii');
  assert.equal(simple('x2'), 'x2');
});
