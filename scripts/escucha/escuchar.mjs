// Modo Escucha, lo que corre en la computadora: toma los audios que manda la app y les saca tono, tempo, letra y acordes.
// Una canción por vez y con prioridad baja. Ver docs/operations.md. Se corta con Ctrl+C: lo que estaba haciendo se retoma.
import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { constants, setPriority } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { saveChart } from '../../src/lib/chartStore.ts';
import { supabase } from '../../src/lib/supabase.ts';
import { saveTempo } from '../../src/lib/tempoStore.ts';
import { draftOf } from './cancion.mjs';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const HOME = join(process.env.LOCALAPPDATA ?? '', 'renuevo-escucha');
const PYTHON = join(HOME, 'venv', 'Scripts', 'python.exe');
const WORK = join(HOME, 'trabajo');
const EVERY = 10_000;
const MAX_SECONDS = 12 * 60;
const once = process.argv.includes('--una'); // para probar: procesa lo que haya y termina

/** Algo del audio o del link: insistir no lo arregla. */
class Refused extends Error {}

const say = (text) => console.log(new Date().toLocaleTimeString('es-AR'), text);
const ok = ({ data, error }) => {
  if (error) throw new Error(error.message);
  return data;
};

const run = (program, args, { minutes, cwd } = {}) =>
  new Promise((resolve, reject) => {
    const child = execFile(program, args, { cwd, timeout: minutes * 60_000, maxBuffer: 32 << 20, windowsHide: true, encoding: 'utf8' }, (error, out, err) =>
      error ? reject(new Error(`${error.killed ? 'tardó demasiado' : (err || error.message).trim().split('\n').at(-1)}`)) : resolve(out),
    );
    try {
      setPriority(child.pid, constants.priority.PRIORITY_BELOW_NORMAL);
    } catch {
      // Ya terminó.
    }
  });

async function fetchAudio(job, folder) {
  const raw = join(folder, 'original');
  if (job.youtube_id) {
    const args = ['--from', 'yt-dlp[default]', 'yt-dlp', '--js-runtimes', `node:${process.execPath}`, '-q', '--no-playlist', '--match-filter', `duration<=${MAX_SECONDS}`, '-f', 'bestaudio', '-o', raw, `https://www.youtube.com/watch?v=${job.youtube_id}`];
    try {
      await run('uvx', args, { minutes: 5 });
    } catch (error) {
      if (/not a bot/i.test(error.message)) throw new Error('YouTube no deja bajar el video en este momento. Probá más tarde, o mandá el audio.');
      if (/unavailable|private|removed/i.test(error.message)) throw new Refused('Ese video no está disponible.');
      throw error;
    }
    if (!existsSync(raw)) throw new Refused('El video dura más de 12 minutos.');
  } else {
    const audio = ok(await supabase.storage.from('escucha').download(job.audio_path));
    writeFileSync(raw, Buffer.from(await audio.arrayBuffer()));
  }
  // Lo manda cualquiera que use la app: solo archivos de audio o video, y que no puedan apuntar a otros archivos.
  const safe = ['-protocol_whitelist', 'file', '-format_whitelist', 'mov,matroska,webm,mp3,wav,ogg,flac,aac,amr,avi,mpeg,mpegts,asf'];
  const wav = join(folder, 'audio', 'cancion.wav');
  try {
    await run('ffmpeg', ['-v', 'error', '-y', ...safe, '-i', raw, '-vn', '-ar', '44100', '-ac', '2', '-t', String(MAX_SECONDS + 1), wav], { minutes: 5 });
  } catch {
    throw new Refused('Ese archivo no tiene un sonido que se pueda leer.');
  }
  const seconds = Number(await run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', wav], { minutes: 1 }));
  if (seconds > MAX_SECONDS) throw new Refused('Dura más de 12 minutos. Mandá solo la canción.');
  if (!(seconds >= 20)) throw new Refused('Es muy corto: hacen falta al menos 20 segundos.');
}

async function listen(job) {
  const folder = join(WORK, job.id);
  const steps = join(folder, 'pasos');
  mkdirSync(steps, { recursive: true });
  mkdirSync(join(folder, 'audio'), { recursive: true });
  const tell = async (step) => {
    say(`«${job.title}»: ${step}`);
    ok(await supabase.from('listen_jobs').update({ step, updated_at: new Date().toISOString() }).eq('id', job.id));
  };
  const python = (file, minutes, ...args) => run(PYTHON, ['-I', '-X', 'utf8', join(HERE, file), 'cancion', ...args], { minutes, cwd: steps });

  // Lo ya hecho no se repite: si se cortó la luz, sigue donde estaba.
  if (!existsSync(join(folder, 'audio', 'cancion.wav')) || !existsSync(join(steps, 'cancion-beats.json'))) {
    await tell('Preparando el audio… (1 de 4)');
    await fetchAudio(job, folder);
    await python('pulsos.py', 15);
  }
  if (!existsSync(join(folder, 'audio', 'cancion-vocals.wav'))) {
    await tell('Separando la voz de los instrumentos… (2 de 4)');
    await python('separar.py', 45);
  }
  if (!existsSync(join(steps, 'cancion-voz.json'))) {
    await tell('Escribiendo la letra… (3 de 4)');
    await python('voz.py', 45);
  }
  await tell('Buscando el tono y los acordes… (4 de 4)');
  await python('armar.py', 10, ...(job.category ? [job.category] : []));
  const draft = draftOf(JSON.parse(readFileSync(join(steps, 'cancion-cancion.json'), 'utf8')));

  if (!job.song_id) {
    const youtube_url = job.youtube_id ? `https://www.youtube.com/watch?v=${job.youtube_id}` : null;
    const song = ok(await supabase.from('songs').insert({ title: job.title, category: job.category, youtube_url }).select('id').single());
    job.song_id = song.id;
    ok(await supabase.from('listen_jobs').update({ song_id: song.id }).eq('id', job.id));
  }
  // 'conflict': ya se habían guardado antes de un corte, y quizás alguien los corrigió. No se pisan.
  const chart = { song_id: job.song_id, body: draft.body, original_key: draft.key, source: 'manual', source_url: null, reviewed: false, updated_by: job.created_by };
  const saved = await saveChart(chart, null);
  if (saved === 'error') throw new Error('no se pudieron guardar los acordes');
  if (saved === 'saved' && !(await saveTempo(job.song_id, { bpm: draft.bpm, timing: draft.timing }, job.created_by))) say('Sin tempo: la app lo estima.');
}

async function finish(job, status, step) {
  ok(await supabase.from('listen_jobs').update({ status, step, updated_at: new Date().toISOString() }).eq('id', job.id));
}

/** El audio no se guarda: se borra de internet y de esta computadora. */
async function forget(job) {
  if (job.audio_path) ok(await supabase.storage.from('escucha').remove([job.audio_path]));
  rmSync(join(WORK, job.id), { recursive: true, force: true });
}

async function next() {
  const [waiting] = ok(await supabase.from('listen_jobs').select('*').eq('status', 'waiting').order('created_at').limit(1));
  if (!waiting) return false;
  const [job] = ok(await supabase.from('listen_jobs').update({ status: 'working', step: 'Empezando…' }).eq('id', waiting.id).eq('status', 'waiting').select());
  if (!job) return true;
  const started = Date.now();
  try {
    await listen(job);
    await finish(job, 'done', null);
    await forget(job);
    say(`«${job.title}» lista en ${Math.round((Date.now() - started) / 60_000)} min`);
  } catch (error) {
    console.error(error);
    const refused = error instanceof Refused;
    await finish(job, 'failed', refused || /YouTube/.test(error.message) ? error.message : 'Algo falló al escucharla. El audio está guardado: podés reintentar.');
    if (refused) await forget(job);
  }
  return true;
}

// Una sola a la vez en esta computadora: la segunda no puede tomar el puerto.
const lock = createServer();
lock.once('error', () => {
  console.log('El Modo Escucha ya está abierto en otra ventana.');
  process.exit(1);
});
lock.listen(47615, '127.0.0.1', async () => {
  if (!existsSync(PYTHON)) {
    console.log(`Faltan las herramientas de audio en ${HOME}. Ver docs/operations.md.`);
    process.exit(1);
  }
  say('Modo Escucha abierto. Espera audios de la app.');
  let failures = 0;
  let recovered = false;
  for (;;) {
    let more = false;
    try {
      // Lo que quedó a medias al cerrar la ventana vuelve a la fila.
      if (!recovered) ok(await supabase.from('listen_jobs').update({ status: 'waiting' }).eq('status', 'working'));
      recovered = true;
      more = await next();
      if (failures) say('Volvió la conexión.');
      failures = 0;
    } catch (error) {
      failures++;
      if (failures === 1 || failures % 30 === 0) say(`Sin conexión con la app (${failures}): ${error.message}`);
      if (once) process.exit(1);
    }
    if (once && !more) process.exit(0);
    if (!more) await new Promise((resolve) => setTimeout(resolve, EVERY));
  }
});
