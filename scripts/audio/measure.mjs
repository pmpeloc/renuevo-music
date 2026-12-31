// Compara el motor de audio con el que había antes: que suene igual y que gaste mucho menos. Usa el Chrome instalado, sin ventana.
//   npm run audio:check                  compara volumen por banda y gasto (con --volumen o --gasto, solo eso)
//   npm run audio:check -- --volumen --caso cola
//   npm run audio:check -- --wav <dir>   además guarda 30 s de una canción con cada motor, para escuchar
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { stripTypeScriptTypes } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { SONG } from '../../tests/helpers/song.mjs';

/** El último commit con los nodos de Web Audio. */
const OLD = 'e8ea361';
const ROOT = path.resolve(import.meta.dirname, '../..');
const LIMIT = 85_000;
const only = ['--volumen', '--gasto'].find((name) => process.argv.includes(name));
/** `--caso <nombre>`: uno solo. En el gasto, `piano` o `percusion`. */
const one = process.argv.includes('--caso') ? process.argv[process.argv.indexOf('--caso') + 1] : null;
const wavs = process.argv.includes('--wav') ? process.argv[process.argv.indexOf('--wav') + 1] : null;
const chrome = [process.env.CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find((file) => file && existsSync(file));
if (!chrome) throw new Error('No encontré Chrome: pasalo en la variable CHROME');

const TYPES = { '.ts': 'text/javascript', '.js': 'text/javascript', '.json': 'application/json' };
const old = new Map();
function file(url) {
  if (url === '/page.js') return readFileSync(path.join(ROOT, 'scripts/audio/page.js'));
  if (url.startsWith('/old/')) {
    if (!old.has(url)) old.set(url, execFileSync('git', ['show', `${OLD}:${url.slice(5)}`], { cwd: ROOT, maxBuffer: 1e8 }));
    return old.get(url);
  }
  const full = path.join(ROOT, url.startsWith('/src/') ? url : `public${url}`);
  return readFileSync(full);
}
const server = createServer(async (request, response) => {
  const url = new URL(request.url, 'http://x').pathname;
  try {
    if (request.method === 'POST' && url.startsWith('/guardar/') && wavs) {
      const parts = [];
      for await (const part of request) parts.push(part);
      writeFileSync(path.join(wavs, path.basename(url)), Buffer.concat(parts));
      return response.end();
    }
    if (url === '/') {
      response.setHeader('content-type', 'text/html');
      return response.end(`<script>window.SONG = ${JSON.stringify(SONG)}</script><script type="module" src="/page.js"></script>`);
    }
    const type = path.extname(url);
    const body = file(url);
    response.setHeader('content-type', TYPES[type] ?? 'application/octet-stream');
    response.end(type === '.ts' ? stripTypeScriptTypes(body.toString()) : body);
  } catch (error) {
    if (url !== '/favicon.ico') console.error(url, error.message.split('\n')[0]);
    response.statusCode = 404;
    response.end();
  }
});

const profile = mkdtempSync(path.join(tmpdir(), 'renuevo-audio-'));
let browser;
let failed = 0;
const timer = setTimeout(() => { console.error(`Corté a los ${LIMIT / 1000} s`); void quit(2); }, LIMIT);
async function quit(code) {
  clearTimeout(timer);
  const gone = browser && browser.exitCode === null ? new Promise((resolve) => browser.once('exit', resolve)) : null;
  browser?.kill();
  await Promise.race([gone, new Promise((resolve) => setTimeout(resolve, 3000))]);
  server.close();
  server.closeAllConnections();
  try { rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* lo borra el sistema */ }
  process.exit(code);
}

async function open() {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  browser = spawn(chrome, ['--headless=new', '--no-first-run', '--remote-debugging-port=0', `--user-data-dir=${profile}`, `http://127.0.0.1:${port}/`], { stdio: ['ignore', 'ignore', 'pipe'] });
  const host = await new Promise((resolve, reject) => {
    let text = '';
    browser.stderr.on('data', (part) => { text += part; const found = text.match(/ws:\/\/([^/]+)/); if (found) resolve(found[1]); });
    browser.on('exit', () => reject(new Error(`Chrome se cerró: ${text}`)));
  });
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  let page;
  while (!(page = (await (await fetch(`http://${host}/json`)).json()).find(({ type, url }) => type === 'page' && url.includes(String(port))))) await wait(100);
  const socket = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve) => (socket.onopen = resolve));
  const waiting = new Map();
  socket.onmessage = ({ data }) => { const message = JSON.parse(data); waiting.get(message.id)?.(message); waiting.delete(message.id); };
  let id = 0;
  const run = (expression) =>
    new Promise((resolve, reject) => {
      waiting.set(++id, ({ result }) => (result?.exceptionDetails ? reject(new Error(result.exceptionDetails.exception?.description ?? expression)) : resolve(result?.result.value)));
      socket.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } }));
    });
  while (!(await run('Boolean(window.audio)'))) await wait(100);
  return run;
}

const check = (ok, text) => { if (!ok) failed++; console.log(`${ok ? '  ' : '✖ '}${text}`); };
const signed = (value) => (value >= 0 ? '+' : '') + value.toFixed(1);

try {
  const run = await open();
  const ask = (method, ...args) => run(`audio.${method}(${args.map((arg) => JSON.stringify(arg)).join(',')})`);
  const now = (await run('Object.keys(audio.stages)')).includes('now') ? 'now' : 'before';
  if (now === 'before') console.log('Todavía no hay motor nuevo: comparo el de antes consigo mismo.');

  if (only !== '--gasto') console.log('Volumen: diferencia en dB por banda (63, 200, 630, 2000, 6300 y 12000 Hz)');
  for (const name of only === '--gasto' ? [] : (await run('audio.cases')).filter((name) => !one || name === one)) {
    const a = await ask('compare', 'before', name);
    const b = await ask('compare', now, name);
    const loud = Math.max(...a.bands);
    // Una banda 35 dB más baja que la principal no se distingue.
    const bands = a.bands.map((value, i) => (value < loud - 35 && b.bands[i] < loud - 33 ? null : b.bands[i] - value));
    const sides = [b.left - a.left, b.right - a.right];
    const tail = a.slices.map((value, i) => [value, b.slices[i]]).filter(([value]) => value > Math.max(...a.slices) - 40).map(([value, next]) => next - value);
    const ok = bands.every((value) => value === null || Math.abs(value) <= 1.5) && sides.every((value) => Math.abs(value) <= 1.5) && tail.every((value) => Math.abs(value) <= 3) && b.peak < 0.95;
    check(ok, `${name.padEnd(13)} ${bands.map((value) => (value === null ? '   ·' : signed(value)).padStart(6)).join('')}   lados ${sides.map(signed).join(' ')}   pico ${b.peak.toFixed(2)}${tail.length ? `   cola ${tail.map(signed).join(' ')}` : ''}`);
  }

  if (only !== '--volumen') console.log('Gasto: parte de un núcleo, lo mejor de tres');
  for (const percussion of only === '--volumen' ? [] : [false, true].filter((on) => !one || on === (one === 'percusion'))) {
    const best = { before: Infinity, now: Infinity };
    for (let i = 0; i < 3; i++) for (const stage of ['before', 'now']) best[stage] = Math.min(best[stage], await ask('load', stage === 'now' ? now : stage, percussion));
    const text = `${percussion ? 'con percusión' : 'solo piano   '} antes ${(best.before * 100).toFixed(1)} %   ahora ${(best.now * 100).toFixed(1)} %`;
    check(now === 'before' || best.now <= best.before / 3, text);
  }
  if (wavs) for (const [stage, name] of [['before', 'antes'], [now, 'ahora']]) await ask('save', stage, name, true);
} catch (error) {
  failed++;
  console.error(error.message);
}
await quit(failed ? 1 : 0);
