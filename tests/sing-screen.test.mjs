import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { parseChart } from '../src/lib/chart.ts';
import { arrange, signatureOf } from '../src/lib/sing/arrange.ts';
import { USUAL_BPM, nextBpm, openingKey, tempoText, upcomingSongs } from '../src/lib/sing/choose.ts';
import { fixRows, readBpm, savedBeats, tempoChange } from '../src/lib/sing/fix.ts';
import { DEFAULT_MIX, MIX_KEY, loadMix, saveMix } from '../src/lib/sing/mix.ts';
import { SONG } from './helpers/song.mjs';

// singStore usa el cliente de src/lib/supabase.ts, que se crea al importarlo: con valores de prueba no pide nada.
process.env.NEXT_PUBLIC_SUPABASE_URL ??= 'https://ejemplo.supabase.co';
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??= 'clave-de-prueba';
const { loadMyKey, loadMySongs } = await import('../src/lib/singStore.ts');

const read = (path) => readFileSync(path, 'utf8');
const SING = 'src/components/sing';
const page = read('src/app/cantar/page.tsx');
const loader = read(`${SING}/SingSong.tsx`);
const screen = read(`${SING}/SingScreen.tsx`);
const lines = read(`${SING}/LyricLines.tsx`);
const sound = read(`${SING}/SoundPanel.tsx`);
const reading = read('src/components/settings/ReadingOptions.tsx');
const fixing = read(`${SING}/FixTiming.tsx`);
const list = read(`${SING}/SongList.tsx`);
const picker = read(`${SING}/SongPicker.tsx`);

// ------------------------------------------------------------
// Qué canciones y en qué tono
// ------------------------------------------------------------

const row = (song, date, o = {}) => ({
  key: 'D',
  order_index: 0,
  song: song && { id: song, title: song },
  service: date && { date, type: 'jueves' },
  ...o,
});

test('tus próximas canciones: desde hoy, de la más cercana a la más lejana y sin repetir', () => {
  const list = upcomingSongs(
    [
      row('lejana', '2027-02-01'),
      row('repetida', '2027-01-20', { key: 'E' }),
      row('segunda', '2027-01-10', { order_index: 2 }),
      row('repetida', '2027-01-10', { key: 'G', order_index: 1 }),
      row('vieja', '2027-01-09'),
      row(null, '2027-01-10'),
      row('sin servicio', null),
    ],
    '2027-01-10',
  );
  assert.deepEqual(
    list.map(({ song, key, date }) => [song.id, key, date]),
    [
      ['repetida', 'G', '2027-01-10'],
      ['segunda', 'D', '2027-01-10'],
      ['lejana', 'D', '2027-02-01'],
    ],
  );
});

test('el tono al abrir: el pedido, el del próximo servicio, el último que usó o el original', () => {
  const all = { asked: 'A', next: 'G', last: 'E', original: 'C' };
  assert.equal(openingKey(all), 'A');
  assert.equal(openingKey({ ...all, asked: null }), 'G');
  assert.equal(openingKey({ ...all, asked: null, next: null }), 'E');
  assert.equal(openingKey({ ...all, asked: null, next: null, last: null }), 'C');
});

test('un tono que no existe o de otro modo que la canción no se usa: sigue el que viene', () => {
  for (const asked of ['H', 'do', '', 'Am', '__proto__'])
    assert.equal(openingKey({ asked, next: null, last: 'E', original: 'C' }), 'E', asked);
  assert.equal(openingKey({ asked: null, next: 'C', last: 'Bm', original: 'Am' }), 'Bm');
  assert.equal(openingKey({ asked: 'F', next: 'C', last: 'G', original: 'Am' }), 'Am');
});

/** Un cliente de mentira: anota lo que se le pide. */
function client(answer) {
  const asked = [];
  const query = new Proxy(
    {},
    {
      get: (_, name) =>
        name === 'then'
          ? (resolve) => resolve(answer)
          : (...args) => (asked.push([name, ...args]), query),
    },
  );
  return { asked, from: (table) => (asked.push(['from', table]), query) };
}

test('lee las canciones que canta esa persona, solo desde hoy', async () => {
  const rows = [row('una', '2027-01-10')];
  const db = client({ data: rows, error: null });
  assert.deepEqual((await loadMySongs('yo', '2027-01-10', db)).map(({ song }) => song.id), ['una']);
  assert.deepEqual(db.asked[0], ['from', 'service_songs']);
  assert.ok(db.asked.some((call) => call.join() === 'eq,profile_id,yo'));
  assert.ok(db.asked.some((call) => call.join() === 'gte,service.date,2027-01-10'));
  await assert.rejects(loadMySongs('yo', '2027-01-10', client({ data: null, error: { message: 'sin red' } })));
});

test('lee el último tono que usó esa persona en esa canción', async () => {
  const db = client({ data: { key: 'F#m' }, error: null });
  assert.equal(await loadMyKey('yo', 'cancion', db), 'F#m');
  assert.deepEqual(db.asked[0], ['from', 'song_key_history']);
  for (const pair of ['eq,profile_id,yo', 'eq,song_id,cancion']) assert.ok(db.asked.some((call) => call.join() === pair), pair);
  assert.equal(await loadMyKey('yo', 'cancion', client({ data: null, error: null })), null);
  await assert.rejects(loadMyKey('yo', 'cancion', client({ data: null, error: { message: 'sin red' } })));
});

// ------------------------------------------------------------
// Tempo
// ------------------------------------------------------------

test('más lento y más rápido van de a 3, y al volver pasan justo por el original', () => {
  assert.equal(nextBpm(72, 72, 3), 75);
  assert.equal(nextBpm(72, 72, -3), 69);
  assert.equal(nextBpm(47, 74, -3), 45);
  assert.equal(nextBpm(45, 74, -3), 45);
  assert.equal(nextBpm(72, 74, 3), 74, 'no lo saltea');
  assert.equal(nextBpm(75, 74, -3), 74, 'no lo saltea');
  assert.equal(nextBpm(111, 72, 3), 112);
  assert.equal(nextBpm(140, 140, 3), 140);
  assert.equal(nextBpm(140, 140, -3), 137, 'una canción rápida también se puede bajar');
  assert.equal(nextBpm(40, 40, -3), 40);
});

test('el tempo original queda a la vista, y si no se sabe dice «estimado»', () => {
  assert.equal(tempoText(72, 72, true), '72 BPM (original)');
  assert.equal(tempoText(69, 72, true), '69 BPM (original: 72)');
  assert.equal(tempoText(72, 72, false), '72 BPM (estimado)');
  assert.equal(tempoText(75, 72, false), '75 BPM (estimado: 72)');
  assert.equal(tempoText(72.5, 72.5, true), '72,5 BPM (original)');
});

// ------------------------------------------------------------
// Volúmenes
// ------------------------------------------------------------

const storage = (value) => ({
  value,
  getItem(key) {
    if (key === MIX_KEY) return null;
    assert.equal(key, `${MIX_KEY}:ana`);
    return this.value ?? null;
  },
  setItem(key, next) {
    assert.equal(key, `${MIX_KEY}:ana`);
    this.value = next;
  },
});

test('cada persona tiene su sonido, y mientras no elige, el que tenía el dispositivo; lo dañado vuelve al de fábrica', () => {
  assert.deepEqual(DEFAULT_MIX, { pad: 6, click: 6, clickStart: true, clickAlways: false, cajon: false, shaker: false, percussion: 6, reverb: 'soft' });
  const saved = storage();
  assert.deepEqual(loadMix('ana', saved), DEFAULT_MIX);
  const chosen = { pad: 0, click: 10, clickStart: false, clickAlways: true, cajon: true, shaker: true, percussion: 0, reverb: 'off' };
  saveMix('ana', chosen, saved);
  assert.deepEqual(loadMix('ana', saved), chosen);
  const both = { [MIX_KEY]: '{"pad":2}', [`${MIX_KEY}:ana`]: '{"pad":9,"clickStart":false}' };
  const shared = { getItem: (key) => both[key] ?? null, setItem() {} };
  assert.deepEqual(loadMix('ana', shared), { ...DEFAULT_MIX, pad: 9, clickStart: false });
  assert.deepEqual(loadMix('beto', shared), { ...DEFAULT_MIX, pad: 2 });
  for (const broken of ['{', 'null', '[]', '7', '{"pad":11,"click":-1,"clickAlways":"si"}', '{"pad":"6"}', '{"cajon":"si","shaker":1,"percussion":11,"reverb":"catedral"}'])
    assert.deepEqual(loadMix('ana', storage(broken)), DEFAULT_MIX, broken);
  assert.deepEqual(loadMix('ana', storage('{"pad":2}')), { ...DEFAULT_MIX, pad: 2 });
  const full = { getItem: () => { throw new Error('bloqueado'); }, setItem: () => { throw new Error('lleno'); } };
  assert.deepEqual(loadMix('ana', full), DEFAULT_MIX);
  assert.doesNotThrow(() => saveMix('ana', DEFAULT_MIX, full));
});

// ------------------------------------------------------------
// Corregir tiempos
// ------------------------------------------------------------

const { chart } = parseChart(SONG);
const signature = signatureOf(chart);

test('corregir tiempos: un renglón por línea, con sus acordes y la línea desde la que se escucha', () => {
  const song = parseChart('{orden: In V1 V1}\n{Intro}\n[C] [G]\n{Verso}\n[Am]Una sola [F]línea\nsin acordes').chart;
  const rows = fixRows(song, song.route);
  assert.deepEqual(
    rows.map(({ part, text, line, chords }) => [part, text, line, chords.map(({ chord, index }) => `${index}:${chord}`)]),
    [
      ['Intro', '', 0, ['0:C', '1:G']],
      ['Verso', 'Una sola línea', 1, ['2:Am', '3:F']],
      [null, 'sin acordes', 2, []],
      ['Verso', 'Una sola línea', 3, ['2:Am', '3:F']],
      [null, 'sin acordes', 4, []],
    ],
  );
});

test('las líneas de corregir son las mismas que se cantan', () => {
  const song = arrange(chart, 'C', chart.route, null);
  const rows = fixRows(chart, chart.route).filter(({ line }) => line !== null);
  assert.deepEqual(rows.map(({ text }) => text), song.lines.map(({ text }) => text));
  assert.deepEqual(rows.map(({ part }) => part), song.lines.map(({ part }) => part));
});

test('lo guardado se usa si es de estos acordes; lo dañado o de otros, no', () => {
  assert.deepEqual(savedBeats(null, signature), {});
  assert.deepEqual(savedBeats({ signature: 'otra', beats: { 0: 8 } }, signature), {});
  assert.deepEqual(savedBeats({ signature, beats: { 0: 8, 1: 4, 2: 99, 3: 'x', hola: 2, 999: 8 } }, signature), { 0: 8 });
});

test('se guarda solo lo que cambió, para no pisar lo de otra persona', () => {
  const saved = { bpm: 80, timing: { signature, beats: { 0: 8 } } };
  assert.equal(tempoChange(saved, signature, { bpm: 80, beats: { 0: 8 } }), null);
  assert.equal(tempoChange(saved, signature, { bpm: 80, beats: { 0: 8, 1: 4 } }), null, '4 es lo de siempre');
  assert.deepEqual(tempoChange(saved, signature, { bpm: 90, beats: { 0: 8 } }), { bpm: 90 });
  assert.deepEqual(tempoChange(saved, signature, { bpm: 80, beats: { 0: 4, 3: 2 } }), { timing: { signature, beats: { 3: 2 } } });
  assert.equal(tempoChange(null, signature, { bpm: null, beats: {} }), null, 'los 72 estimados no se guardan solos');
  assert.deepEqual(tempoChange(null, signature, { bpm: 72, beats: {} }), { bpm: 72 }, 'elegidos, sí');
});

test('el tempo escrito a mano: con coma o punto, de 40 a 220', () => {
  assert.deepEqual(['72', ' 72,5 ', '72.5', '40', '220'].map(readBpm), [72, 72.5, 72.5, 40, 220]);
  for (const text of ['', '39', '221', '39,9', '220,1', '7', '72,', '72,55', 'rápido', '1e2', '-80']) assert.equal(readBpm(text), null, text);
});

// ------------------------------------------------------------
// La pantalla
// ------------------------------------------------------------

/** Todo lo que carga la pantalla, siguiendo los imports. */
function reachable(entry) {
  const found = new Set();
  const visit = (file) => {
    if (found.has(file)) return;
    found.add(file);
    for (const [, target] of read(file).matchAll(/(?:from|import)\s*\(?\s*'([^']+)'/g)) {
      const base = target.startsWith('@/') ? join('src', target.slice(2)) : target.startsWith('.') ? join(dirname(file), target) : null;
      const next = base && [base, `${base}.ts`, `${base}.tsx`, join(base, 'index.ts')].find((path) => /\.tsx?$/.test(path) && existsSync(path));
      if (next) visit(next);
    }
  };
  visit(entry);
  // En Windows las rutas vienen con la otra barra.
  return [...found].map((file) => file.replaceAll('\\', '/'));
}

test('en un servicio solo cambia el tono, con la función de la base: ni listas, ni historial', () => {
  const files = reachable('src/app/cantar/page.tsx');
  for (const file of ['SingSong', 'SingScreen', 'LyricLines', 'SoundPanel', 'FixTiming', 'SongPicker'])
    assert.ok(files.includes(`${SING}/${file}.tsx`), file);
  assert.ok(files.includes('src/lib/sing/band.ts'));
  for (const file of files) {
    const source = read(file);
    assert.doesNotMatch(source, /'(?:services|service_songs|service_members|song_key_history)'\)\s*\.(?:insert|update|upsert|delete)/, file);
    if (/sing(?:Store|\/)|app\/cantar/.test(file)) assert.doesNotMatch(source, /\.(?:insert|update|upsert|rpc)\(\s*[{[']/, file);
  }
});

test('probar tonos es privado: solo confirmar lo guarda en el servicio y avisa al equipo, una vez', () => {
  assert.equal(screen.match(/changeServiceKey\(/g).length, 1);
  assert.equal(screen.match(/notifyTeam\(/g).length, 1);
  const confirm = screen.slice(screen.indexOf('async function confirmKey'), screen.indexOf('const undecided'));
  assert.match(confirm, /changeServiceKey\([\s\S]*if \(result\) return false;[\s\S]*notifyTeam\(/);
  const move = screen.slice(screen.indexOf('function changeKey('), screen.indexOf('async function confirmKey'));
  assert.doesNotMatch(move, /changeServiceKey|notifyTeam|confirmKey/);
  assert.match(screen, /\{mine && !\(\(drumming \|\| \(multitrack && sounding\)\) && keySettled\) && \(\s*<SingKeyBar/);
});

test('lo cantado no se guarda ni se manda: las pantallas llegan al micrófono solo por `useListener`', () => {
  for (const file of readdirSync(SING)) {
    const source = read(join(SING, file));
    assert.doesNotMatch(source, /getUserMedia|MediaRecorder|startRecorder|createListener/, file);
    if (source.includes('useListener(')) assert.match(source, /Tu voz no se guarda ni se envía/, file);
  }
  // Por donde pasan las muestras no hay pedidos, archivos ni nada que se guarde.
  const heard = readdirSync('src/lib/voice').map((file) => `src/lib/voice/${file}`);
  for (const file of [...heard, 'src/lib/sing/find.ts', 'src/hooks/useListener.ts', `${SING}/FindKey.tsx`, `${SING}/MeasureVoice.tsx`])
    assert.doesNotMatch(read(file), /\bfetch\(|XMLHttpRequest|sendBeacon|new Blob|FormData|localStorage|indexedDB|supabase/, file);
  // Las muestras entran a `analyze` y no salen: el resultado son notas y tonos.
  assert.match(read(`${SING}/FindKey.tsx`), /analyze: \(samples, sampleRate\) => hearKey\(samples, sampleRate, hints, line\.current\),/);
  assert.match(read(`${SING}/MeasureVoice.tsx`), /analyze: heldNote,/);
});

test('al salir cierra el sonido', () => {
  assert.match(screen, /const band = createBand\(\{/);
  assert.match(screen, /return \(\) => \{\s*band\.close\(\);\s*video\?\.close\(\);\s*\};\s*\}, \[profileId, song\.id, track\]\);/);
});

test('cada línea es un botón con nombre y desde ahí se canta', () => {
  assert.match(lines, /<button\s+key=\{i\}\s+type='button'/);
  assert.match(lines, /onClick=\{\(\) => onSing\?\.\(i\)\}/);
  assert.match(lines, /\{text\}/);
  assert.match(lines, /aria-current=\{i === current \? 'true' : undefined\}/);
  assert.doesNotMatch(lines, /aria-hidden/);
});

test('vuelve a la línea actual al cambiar, sin movimiento si así lo prefieren', () => {
  assert.match(lines, /scrollTo\(/);
  assert.match(lines, /\}, \[current, follower\]\);/);
  assert.match(read('src/lib/scroll.ts'), /prefers-reduced-motion: reduce/);
});

test('la pantalla no se apaga mientras suena', () => {
  assert.match(screen, /useWakeLock\(sounding\)/);
  const hook = read('src/hooks/useWakeLock.ts');
  assert.match(hook, /useWakeLock\(active = true\)/);
  assert.match(hook, /\}, \[active\]\);/);
  assert.match(read('src/components/play/PlayScreen.tsx'), /useWakeLock\(\);/);
});

test('si no se pudo guardar lo dice y no pierde lo cambiado', () => {
  const save = fixing.slice(fixing.indexOf('async function save()'));
  const body = save.slice(0, save.indexOf('\n  }\n'));
  assert.match(body, /try \{[\s\S]*await saveTempo\([\s\S]*catch/);
  assert.doesNotMatch(body, /setBeats|setTyped/);
  assert.match(fixing, /Lo que cambiaste sigue acá/);
  assert.match(fixing, /useLeaveGuard\(dirty\)/);
});

test('la cuenta se anuncia y se borra al parar', () => {
  assert.match(screen, /aria-live='polite'/);
  assert.match(screen, /Escuchá el tono…/);
  assert.match(screen, /Entrás en/);
  const stop = screen.slice(screen.indexOf('function stop()'));
  assert.match(stop.slice(0, stop.indexOf('\n  }')), /setCount\(null\)/);
});

test('los textos de la maqueta', () => {
  for (const text of ['Me queda alto', 'Me queda bajo', 'Más lento', 'Más rápido', 'Volver a la velocidad original', 'Tono: ']) assert.ok(screen.includes(text), text);
  for (const text of ['Empezar', 'Parar', 'Empezar de nuevo']) assert.ok(read(`${SING}/SingDock.tsx`).includes(text), text);
  for (const text of ['Pad', 'Metrónomo', 'Metrónomo durante toda la canción', 'Corregir tiempos', 'Salamander Grand Piano, de Alexander Holm (CC BY 3.0)'])
    assert.ok(sound.includes(text), text);
  for (const text of ['Escuchar desde acá', 'Guardar para todos']) assert.ok(fixing.includes(text), text);
});

test('la letra se queda con el lugar: los controles van en un renglón y la cuenta no la mueve', () => {
  const dock = read(`${SING}/SingDock.tsx`);
  assert.match(dock, /grid-cols-\[1fr_auto_1fr\]/);
  assert.match(screen, /strip=\{/);
  assert.match(screen, /flex h-11 items-center/, 'la cuenta mide lo mismo que el recorrido');
  assert.match(screen, /<RouteBar[\s\S]*onGo=\{\(i\) => play\(parts\[i\]\.line\)\}/);
});

test('con el teclado, el botón no se puede tocar hasta que suena', () => {
  assert.match(screen, /onStart\(\) \{\s*setPhase\('playing'\);/);
  assert.match(screen, /locked=\{phase === 'loading' && !onVideo\}/);
  assert.match(read(`${SING}/SingDock.tsx`), /disabled=\{locked\}/);
});

test('los acordes van sobre la letra, en la notación que elija cada uno, o no van', () => {
  assert.match(lines, /<ChartLine/);
  assert.match(lines, /aria-label=/, 'el botón se lee sin los acordes');
  assert.match(reading, /options=\{NOTATIONS\}/);
  // Se relee al guardar: la vista de tocar pudo cambiar otra cosa mientras tanto.
  assert.match(screen, /savePrefs\(\{ \.\.\.loadPrefs\(\), \.\.\.change \}\)/);
});

test('sin acordes lo dice y ofrece cargarlos o elegir otra', () => {
  assert.match(loader, /Esta canción todavía no tiene acordes/);
  assert.match(loader, /editHref\(\{ songId/);
  assert.match(loader, /backHref = '\/cantar'/);
  assert.match(loader, /<Another href=\{backHref\}/);
  assert.match(loader, /Sacar mi tono cantando/);
});

test('sin tiempos guardados, o si no se pudieron leer, igual se canta', () => {
  assert.match(loader, /loadTempo\([^)]*\)\.catch\(/);
  assert.equal(USUAL_BPM, 72);
  assert.match(screen, /\?\? USUAL_BPM/);
});

test('sin parámetros se elige una canción; con una canción, se canta', () => {
  assert.match(page, /<Suspense/);
  assert.match(page, /params\.get\('cancion'\)/);
  assert.match(page, /params\.get\('tono'\)/);
  assert.match(page, /key=\{songId\}/);
  assert.match(picker, /title='Modo ensayo'/);
  assert.match(picker, /<SongList/);
  assert.match(list, /Tus próximas canciones/);
  assert.match(list, /<SongSearch/);
});

test('antes de tocar se ve la letra: el consejo de tono y el video están a un toque', () => {
  const keys = screen.indexOf("title='Tono'");
  const body = screen.indexOf('<Problem problem={problem} />', screen.indexOf('{status}'));
  const lyric = screen.indexOf('<LyricLines', body);
  for (const name of ['<KeyAdvice', 'No sé mi tono', '<SongSource', '{picker}', 'Escuchá el tono, esperá']) assert.ok(!(screen.slice(body, screen.lastIndexOf('<Sheet', keys)) + screen.slice(screen.indexOf('</Sheet>', keys), lyric)).includes(name), name);
  const sheet = screen.slice(keys, screen.indexOf('</Sheet>', keys));
  for (const name of ['<KeyAdvice', 'No sé mi tono']) assert.ok(sheet.includes(name), name);
  assert.match(screen, /<DetailChip onClick=\{multitrack \|\| !sings \? undefined : \(\) => setPanel\('key'\)\}>/);
});

test('una versión nueva no recarga la app en plena canción', () => {
  assert.match(read('src/components/ServiceWorkerRegister.tsx'), /'\/cantar'[^\n]*\.includes\(usePathname\(\)\)/);
});

test('«Empezar» toca la canción desde el primer compás, con su introducción: ni recorta ni agrega', () => {
  assert.match(screen, /sounding \? stop\(\) : play\(0\)/);
  assert.doesNotMatch(lines + screen, /[Ee]ntrada corta/);
  assert.match(screen, /music && rest === null \? 'Arranca en' : 'Entrás en'/);
});

test('«Pista lista» se marca acá, se ve en la lista y es aparte de los acordes', () => {
  assert.ok(sound.includes('Marcar la pista como lista'));
  assert.match(sound, /Los acordes se revisan aparte/);
  assert.match(list, /Pista lista/);
  assert.match(screen, /await saveReady\(/);
});

test('una ministración no dice «Solo música»: es libre', () => {
  assert.match(lines, /free\(part\) \? 'Libre' : 'Solo música'/);
  assert.doesNotMatch(lines, /no se canta'|sin letra fija'/);
});

test('corregir los tiempos no le saca el 6/8 a la canción', () => {
  const signature = 'C\nG';
  const saved = { bpm: 165, timing: { signature, beats: {}, meter: 6 } };
  assert.equal(tempoChange(saved, signature, { bpm: 165, beats: {} }), null);
  assert.deepEqual(tempoChange(saved, signature, { bpm: 165, beats: { 1: 3 } }), { timing: { signature, beats: { 1: 3 }, meter: 6 } });
  const voice = { 0: 3 };
  assert.deepEqual(tempoChange({ ...saved, timing: { ...saved.timing, voice } }, signature, { bpm: 165, beats: { 1: 3 } }).timing.voice, voice);
  const rock = { feel: 'drive', riffs: [{ notes: [[0, 1, 0]], at: [0] }] };
  const kept = tempoChange({ ...saved, timing: { ...saved.timing, ...rock } }, signature, { bpm: 165, beats: { 1: 3 } }).timing;
  assert.deepEqual({ feel: kept.feel, riffs: kept.riffs }, rock);
  const force = { route: 'V', from: [[0, 3]] };
  assert.deepEqual(tempoChange({ ...saved, timing: { ...saved.timing, force } }, signature, { bpm: 165, beats: { 1: 3 } }).timing.force, force);
  assert.deepEqual(tempoChange({ ...saved, timing: { ...saved.timing, half: [1] } }, signature, { bpm: 165, beats: { 1: 3 } }).timing.half, [1]);
  assert.equal(tempoChange({ ...saved, timing: { ...saved.timing, quick: true } }, 'D\nA', { bpm: 165, beats: { 1: 3 } }).timing.quick, true);
  assert.equal(tempoChange({ ...saved, timing: { ...saved.timing, sound: 'organ' } }, signature, { bpm: 165, beats: { 1: 3 } }).timing.sound, 'organ');
  assert.deepEqual(tempoChange({ ...saved, timing: { ...saved.timing, rise: [[0, 1]] } }, signature, { bpm: 165, beats: { 1: 3 } }).timing.rise, [[0, 1]]);
  assert.equal(tempoChange({ ...saved, timing: { ...saved.timing, rhythm: 'fast' } }, 'D\nA', { bpm: 165, beats: { 1: 3 } }).timing.rhythm, 'fast');
  // Seis es lo de siempre en 6/8; cuatro, no.
  assert.deepEqual(savedBeats({ signature, beats: { 0: 6, 1: 4 }, meter: 6 }, signature), { 1: 4 });
});

test('la percusión se elige en «Sonido», con su crédito, y dice por qué no puede tocar', () => {
  for (const text of ['Cajón', 'Shaker', 'Percusión', 'Reverb', 'Ritmo, para todos', 'Preparando la percusión…', 'No se pudo cargar la percusión. El piano sigue igual.', 'Probar de nuevo'])
    assert.ok(sound.includes(text), text);
  assert.ok(sound.includes('Ritmos: Groove MIDI Dataset, de Google (CC BY 4.0), adaptados. Cajón: Karoryfer. Shaker: FreePats.'));
  for (const text of ['Para sumar percusión, marcá el tempo en «Corregir tiempos».', 'Por ahora la percusión toca solo en 4/4.', 'No se pudo leer el tempo. Volvé a abrir la canción.'])
    assert.ok(screen.includes(text), text);
  // Con la vuelta de acordes no hay partes que seguir: el grupo no aparece.
  assert.match(screen, /title='Sonido'>\s*<div [^>]*>\s*<SoundPanel mix=\{mix\} onMix=\{changeMix\} \/>/);
});

test('se calla y vuelve con un toque, y al parar se olvida', () => {
  const bar = read(`${SING}/PercussionBar.tsx`);
  for (const text of ['Callar', 'Que vuelva', 'Calla en el próximo compás', 'Vuelve en el próximo compás']) assert.ok(bar.includes(text), text);
  assert.match(bar, /aria-pressed=\{muted\}/);
  assert.match(screen, /const drumming = !onVideo && sounding && /);
  for (const [from, to] of [['function stop()', '\n  }'], ['onEnd() {', '\n      }']]) {
    const body = screen.slice(screen.indexOf(from));
    assert.match(body.slice(0, body.indexOf(to)), /setMuted\(false\)/, from);
  }
  // Si algo falla, queda igual que al terminar.
  assert.match(screen, /const fail = [^{]*\{\s*shared\.onEnd\(\);/);
});

test('el ritmo sale del tempo de la canción, y al corregir tiempos no hay percusión', () => {
  assert.match(screen, /rhythmOf\(songBpm, known\?\.timing\?\.feel, known\?\.timing\?\.quick\)/);
  assert.match(screen, /if \(done\) return;\s*put\(before\);\s*tell\(\{ rhythm \}\);/, 'si no se guardó, vuelve el ritmo que estaba');
  assert.match(screen, /play\(from, draft, tempo, null, 'piano'\)/);
});

test('el capo es el mismo de la vista para tocar, y cambia lo que se lee pero no lo que suena', () => {
  assert.match(screen, /useCapos\(profileId\)/);
  assert.match(screen, /view: \{ original, sounding: key, capo, notation/);
  assert.doesNotMatch(screen.match(/void band\?\.play\([^;]*;/)[0], /capo/);
  assert.match(reading, /<CapoStepper /);
});

test('al tocar y al cantar, los ajustes de lectura son los mismos', () => {
  for (const source of [screen, read('src/components/play/ViewSheet.tsx')]) {
    assert.match(source, /<SettingsSheet/);
    assert.match(source, /<ReadingOptions/);
    // Una opción de lectura suelta en una sola pantalla las volvería a separar.
    assert.doesNotMatch(source, /NOTATIONS|VERSIONS|SECTIONS|<CapoStepper/);
  }
  for (const title of ['Qué se muestra', 'Acordes', 'Cómo se escriben', 'Capo', 'Tamaño de letra', 'Partes de la canción']) assert.ok(reading.includes(`title='${title}'`), title);
});
