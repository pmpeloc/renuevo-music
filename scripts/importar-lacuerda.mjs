#!/usr/bin/env node
/**
 * Carga inicial de acordes desde La Cuerda. Por defecto solo informa; con --guardar, escribe en la base.
 * Cómo se usa: docs/operations.md.
 */
import { readFile, rename, writeFile } from 'node:fs/promises';
import { isAbsolute, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { importChart } from '../src/lib/chartImport.ts';
import { LaCuerdaRefused, createRequester, eachVersion, findSong, parseVersion } from '../src/lib/lacuerda.ts';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const MAX_ERRORS = 3;

export function readOptions(args, root = ROOT) {
  const { values } = parseArgs({
    args,
    options: { guardar: { type: 'boolean', default: false }, informe: { type: 'string' } },
  });
  if (!values.informe) throw new Error('Falta --informe <ruta>, fuera del repo.');
  const informe = resolve(values.informe);
  const fromRoot = relative(root, informe);
  if (!fromRoot.startsWith('..') && !isAbsolute(fromRoot)) throw new Error('--informe tiene que ser una ruta fuera del repo.');
  return { guardar: values.guardar, informe };
}

const isDoubtful = ({ reason }) => reason.startsWith('Parece un renglón de acordes');

/**
 * Recorre las canciones sin acordes, agrupadas por artista. `save` en `null` es «solo informar».
 * El informe se escribe después de cada una y no lleva letra: solo qué se encontró y dónde.
 */
export async function importSongs({ songs, charted, report, read, save, write, log = console.log }) {
  // La página de cada artista se pide una sola vez por corrida.
  const indexes = new Map();
  const readOnce = async (url, kind) => {
    if (kind !== 'index') return read(url, kind);
    if (!indexes.has(url)) indexes.set(url, await read(url, kind));
    return indexes.get(url);
  };

  async function store(song, { version, url, text }, entry) {
    const { body, suggestedKey, issues } = importChart(text);
    if (issues.some(isDoubtful)) {
      return { ...entry, estado: 'revisar', motivo: 'Tiene un renglón de acordes que no se reconoce entero.', version, url };
    }
    if (!save) return { ...entry, estado: 'encontrada', version, url };
    const result = await save({
      song_id: song.id,
      body,
      original_key: suggestedKey,
      source: 'lacuerda',
      source_url: url,
      reviewed: false,
      updated_by: null,
    });
    if (result === 'error') throw new SaveError(song.title);
    return { ...entry, estado: result === 'saved' ? 'guardada' : 'ya-tenia', version, url };
  }

  async function resolveSong(song) {
    const entry = { titulo: song.title, artista: song.artist };
    if (!song.artist?.trim()) return { ...entry, estado: 'faltante', motivo: 'No tiene artista.' };
    const found = await findSong(song.title, song.artist, readOnce);
    if (!found) return { ...entry, estado: 'faltante', motivo: 'No está en La Cuerda con ese título y artista.' };
    const page = { artista: found.artist, cancion: found.slug, titulo: found.title };
    if (!found.exact) return { ...entry, estado: 'dudosa', motivo: `Se parece a «${found.title}».`, pagina: page };
    for await (const version of eachVersion(found, readOnce)) return store(song, version, { ...entry, pagina: page });
    return { ...entry, estado: 'faltante', motivo: 'Ninguna versión tiene acordes.', pagina: page };
  }

  /** Lo que una corrida anterior encontró sin guardar: alcanza con bajar esa versión. */
  async function resume(song, { version, url, pagina }) {
    const html = await read(url, 'page');
    const text = html && parseVersion(html);
    return text ? store(song, { version, url, text }, { titulo: song.title, artista: song.artist, pagina }) : resolveSong(song);
  }

  const pending = songs
    .filter((song) => !charted.has(song.id))
    .filter((song) => {
      const state = report.canciones[song.id]?.estado;
      return !state || state === 'error' || (state === 'encontrada' && save);
    })
    .sort((a, b) => (a.artist ?? '').localeCompare(b.artist ?? '', 'es') || a.title.localeCompare(b.title, 'es'));

  let errors = 0;
  for (const [i, song] of pending.entries()) {
    const before = report.canciones[song.id];
    let entry;
    try {
      entry = await (before?.estado === 'encontrada' ? resume(song, before) : resolveSong(song));
      errors = 0;
    } catch (error) {
      if (error instanceof LaCuerdaRefused || error instanceof SaveError) throw error;
      entry = { titulo: song.title, artista: song.artist, estado: 'error', motivo: error.message };
      errors++;
    }
    report.canciones[song.id] = entry;
    await write(report);
    log(`${i + 1}/${pending.length} ${entry.estado}: ${song.title}`);
    if (errors === MAX_ERRORS) throw new Error(`${MAX_ERRORS} errores seguidos: ${entry.motivo}`);
  }
  return report;
}

class SaveError extends Error {
  constructor(title) {
    super(`No se pudo guardar «${title}».`);
  }
}

async function main() {
  const { guardar, informe } = readOptions(process.argv.slice(2));
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    throw new Error('Faltan NEXT_PUBLIC_SUPABASE_URL y NEXT_PUBLIC_SUPABASE_ANON_KEY.');
  }
  // Se carga acá porque el cliente de la base necesita las variables ya puestas.
  const { supabase } = await import('../src/lib/supabase.ts');
  const { loadChartedSongs, saveChart } = await import('../src/lib/chartStore.ts');

  const { data: songs, error } = await supabase.from('songs').select('id, title, artist');
  if (error) throw new Error(`No se pudo leer el catálogo: ${error.message}`);
  const charted = await loadChartedSongs();
  if (!charted) throw new Error('No se pudo leer qué canciones ya tienen acordes.');

  const report = await readFile(informe, 'utf8').then(JSON.parse, (e) => {
    if (e.code === 'ENOENT') return { canciones: {} };
    throw e;
  });
  const request = createRequester();
  console.log(guardar ? 'Se guarda en la base lo que se encuentre.' : 'Solo se informa: no se guarda nada.');
  try {
    await importSongs({
      songs,
      charted,
      report,
      read: (url) => request(url),
      save: guardar ? (draft) => saveChart(draft, null) : null,
      // Primero a otro archivo: si se corta en el medio, el informe anterior sigue entero.
      write: async (current) => {
        await writeFile(`${informe}.parcial`, `${JSON.stringify(current, null, 2)}\n`);
        await rename(`${informe}.parcial`, informe);
      },
    });
  } finally {
    const count = {};
    for (const { estado } of Object.values(report.canciones)) count[estado] = (count[estado] ?? 0) + 1;
    console.log(count, `Informe: ${informe}`);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(error instanceof LaCuerdaRefused ? 'La Cuerda rechazó una consulta: se cortó acá. Probá otro día.' : error.message);
    process.exitCode = 1;
  });
}
