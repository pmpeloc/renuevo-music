import assert from 'node:assert/strict';
import test from 'node:test';
import { parseChart } from '../src/lib/chart.ts';
import { arrange, practice } from '../src/lib/sing/arrange.ts';
import { hearKey, hintsOf, notebook, rangeProblem } from '../src/lib/sing/find.ts';
import { createListener } from '../src/lib/voice/listener.ts';
import { fakeMic, settle } from './helpers/recorder.mjs';
import { sing } from './helpers/sing.mjs';
import { SONG } from './helpers/song.mjs';

process.env.NEXT_PUBLIC_SUPABASE_URL ??= 'https://ejemplo.supabase.co';
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??= 'clave-de-prueba';
const { saveAttempt } = await import('../src/lib/voiceStore.ts');

// ------------------------------------------------------------
// Escuchar: del micrófono al resultado
// ------------------------------------------------------------

function listening(mic, extra = {}) {
  const seen = { states: [], results: [], problems: [] };
  const listener = createListener(
    {
      maxSeconds: 90,
      analyze: (samples) => (mic.log.push('analiza'), samples.length),
      onState: (state) => seen.states.push(state),
      onResult: (result) => (mic.log.push('resultado'), seen.results.push(result)),
      onProblem: (problem) => seen.problems.push(problem),
      ...extra,
    },
    mic.start,
  );
  return { listener, seen, step: () => seen.states.at(-1)?.step };
}

test('el micrófono se apaga antes de analizar y de que el piano pueda sonar', async () => {
  const mic = fakeMic();
  const { listener, seen, step } = listening(mic);
  void listener.begin();
  assert.equal(step(), 'asking');
  await settle();
  assert.equal(step(), 'listening');
  mic.sing(12);
  assert.deepEqual({ ...seen.states.at(-1), elapsed: 0 }, { step: 'listening', level: 0.5, voiced: 12, elapsed: 0 });
  void listener.finish();
  assert.equal(step(), 'thinking');
  await settle();
  assert.deepEqual(mic.log, ['pide', 'apaga', 'apagado', 'analiza', 'resultado']);
  assert.deepEqual([seen.results, step()], [[4800], 'idle']);
});

test('irse a mitad de la grabación la descarta y no avisa más nada', async () => {
  const mic = fakeMic();
  const { listener, seen } = listening(mic);
  void listener.begin();
  await settle();
  mic.sing(5);
  listener.cancel();
  const states = seen.states.length;
  mic.sing(12);
  mic.options.onLimit();
  mic.options.onProblem('interrupted');
  void listener.finish();
  await settle();
  assert.deepEqual(mic.log, ['pide', 'descarta']);
  assert.deepEqual([seen.results, seen.problems, seen.states.length], [[], [], states]);
});

test('irse mientras se pide permiso, o mientras se analiza: tampoco queda nada', async () => {
  let allow;
  const mic = fakeMic({ wait: new Promise((resolve) => { allow = resolve; }) });
  const asking = listening(mic);
  void asking.listener.begin();
  asking.listener.cancel();
  allow();
  await settle();
  assert.deepEqual(mic.log, ['pide', 'descarta']);

  const other = fakeMic();
  const thinking = listening(other);
  void thinking.listener.begin();
  await settle();
  void thinking.listener.finish();
  thinking.listener.cancel();
  await settle();
  assert.deepEqual(thinking.seen.results, []);
  assert.ok(other.log.includes('apagado'));
});

test('a los 90 segundos corta y analiza sola; sin permiso o con una llamada, vuelve al principio', async () => {
  const mic = fakeMic();
  const limit = listening(mic);
  void limit.listener.begin();
  await settle();
  assert.equal(mic.options.maxSeconds, 90);
  mic.options.onLimit();
  await settle();
  assert.equal(limit.seen.results.length, 1);

  for (const problem of ['denied', 'missing', 'interrupted']) {
    const cut = fakeMic();
    const { listener, seen, step } = listening(cut);
    void listener.begin();
    await settle();
    cut.options.onProblem(problem);
    void listener.finish();
    await settle();
    assert.deepEqual([seen.problems, seen.results, step()], [[problem], [], 'idle']);
  }
});

test('con `enough` termina sola al juntar esa voz, una vez', async () => {
  const mic = fakeMic();
  const { listener, seen } = listening(mic, { enough: 3 });
  void listener.begin();
  await settle();
  mic.sing(2.9);
  assert.equal(seen.states.at(-1).step, 'listening');
  mic.sing(3);
  mic.sing(3.1);
  await settle();
  assert.equal(mic.log.filter((what) => what === 'apaga').length, 1);
  assert.equal(seen.results.length, 1);
});

test('si el análisis falla, avisa en vez de quedar pensando', async () => {
  const mic = fakeMic();
  const { listener, seen, step } = listening(mic, { analyze: async () => { throw new Error('roto'); } });
  void listener.begin();
  await settle();
  void listener.finish();
  await settle();
  assert.deepEqual([seen.problems, step()], [['interrupted'], 'idle']);
});

// ------------------------------------------------------------
// El tono
// ------------------------------------------------------------

const TUNE = [
  [55, 1], [59, 0.5], [62, 1], [60, 0.5], [59, 0.5], [57, 0.5], [55, 1.2], [null, 0.4],
  [62, 1], [64, 0.5], [62, 0.5], [60, 0.5], [59, 1], [57, 0.5], [57, 0.8], [null, 0.4],
  [55, 0.5], [57, 0.5], [59, 1], [62, 1], [60, 0.5], [59, 0.5], [57, 0.5], [54, 0.5], [55, 1.8],
];

test('las pistas son los acordes de la canción; sin acordes, no hay', () => {
  const { chart } = parseChart(SONG);
  const hints = hintsOf(chart, 'G');
  assert.equal(hints.original, 'G');
  assert.ok(hints.chords.length >= 4 && hints.chords.every(Boolean));
  assert.equal(hintsOf(null, 'G'), null);
  assert.equal(hintsOf(parseChart('{Verso}\nSolo letra').chart, 'G'), null);
});

test('de punta a punta: canta en G, sale G, y lo que se guarda son notas y no audio', async (t) => {
  const rate = 16000;
  const samples = sing(TUNE, { sampleRate: rate });
  const requests = [];
  t.mock.method(globalThis, 'fetch', async (...args) => (requests.push(args), new Response('{}')));

  const heard = await hearKey(samples, rate, null);
  assert.ok(heard.reading.ok);
  assert.ok(heard.reading.options.some(({ key }) => key === 'G'));

  const rows = [];
  const client = { from: () => ({ insert: (row) => (rows.push(row), { select: () => ({ single: async () => ({ data: null, error: { message: 'sin red' } }) }) }) }) };
  const saved = await saveAttempt({ profile_id: 'caro', song_id: 'luz', status: 'listened', take: heard.take, hints: null, options: heard.reading.options }, client);
  assert.equal(saved, null);
  // Medio minuto de audio son cientos de miles de muestras: esto es menos que una hoja de texto.
  assert.ok(JSON.stringify(rows).length < 5000, String(JSON.stringify(rows).length));
  assert.equal(requests.length, 0);
});

test('anotar con qué tono cantó y el del teclado espera al intento, va en orden y nunca corta', async () => {
  const sent = [];
  const save = async (id, change) => (sent.push([id, change]), true);
  let done;
  const note = notebook(new Promise((resolve) => { done = resolve; }), save);
  const first = note({ status: 'sung', used: 'F' });
  const second = note({ used: 'E' });
  await settle();
  assert.deepEqual(sent, []);
  done('intento');
  assert.deepEqual(await Promise.all([first, second]), [true, true]);
  assert.deepEqual(sent, [['intento', { status: 'sung', used: 'F' }], ['intento', { used: 'E' }]]);

  // El intento no se guardó: no hay dónde anotar, y no falla.
  assert.equal(await notebook(Promise.resolve(null), save)({ used: 'E' }), false);
  assert.equal(await notebook(Promise.reject(new Error('sin red')), save)({ used: 'E' }), false);
  assert.equal(await notebook(Promise.resolve('x'), async () => { throw new Error('sin red'); })({ used: 'E' }), false);
  assert.equal(sent.length, 2);
});

test('medir la voz: hace falta escuchar la nota, y cinco semitonos entre las dos', () => {
  assert.equal(rangeProblem(null, null), 'quiet');
  assert.equal(rangeProblem(null, 45), null);
  assert.equal(rangeProblem(45, null), 'quiet');
  assert.equal(rangeProblem(45, 49), 'close');
  assert.equal(rangeProblem(45, 40), 'close');
  assert.equal(rangeProblem(45, 50), null);
});

// ------------------------------------------------------------
// Sin acordes: una vuelta para probar
// ------------------------------------------------------------

test('sin acordes cargados, el piano da una vuelta de 8 acordes comunes del modo', () => {
  const roots = (minor) => practice(minor).bars.slice(1).map(({ chord, beats }) => [chord.root, chord.steps[1], beats]);
  assert.deepEqual(roots(false), [[0, 4, 4], [7, 4, 4], [9, 3, 4], [5, 4, 4], [0, 4, 4], [7, 4, 4], [9, 3, 4], [5, 4, 4]]);
  assert.deepEqual(roots(true), [[0, 3, 4], [8, 4, 4], [3, 4, 4], [10, 4, 4], [0, 3, 4], [8, 4, 4], [3, 4, 4], [10, 4, 4]]);
  const { bars, lines } = practice(false);
  // Antes, un compás para escuchar el tono: el mismo comienzo que tiene cualquier canción.
  assert.deepEqual([bars[0].chord, bars[0].entries], [bars[1].chord, []]);
  assert.deepEqual(bars[1].entries, [{ line: 0, beat: 0 }]);
  assert.deepEqual(lines, [{ text: '', part: 'Vuelta de acordes', music: true }]);
  const { chart } = parseChart(SONG);
  assert.deepEqual(Object.keys(practice(false)).sort(), Object.keys(arrange(chart, 'G', chart.sections.map(({ id }) => id), null)).sort());
});
