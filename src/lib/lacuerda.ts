import { chordCount, importChart } from './chartImport.ts';
import { normalizeSearchText } from './utils.ts';

// ------------------------------------------------------------
// Direcciones
// ------------------------------------------------------------

const ORIGIN = 'https://acordes.lacuerda.net';

/** Lo único que puede ir en una dirección: así no se puede armar una de otro lado. */
function checkSlug(slug: string): string {
  if (!/^[a-z0-9_]+$/.test(slug)) throw new Error(`«${slug}» no sirve para una dirección de La Cuerda.`);
  return slug;
}

export const artistUrl = (artist: string) => `${ORIGIN}/${checkSlug(artist)}/`;
/** La página de la canción: lista las versiones, con un adelanto de cada una. */
export const songUrl = (artist: string, song: string) => `${ORIGIN}/${checkSlug(artist)}/${checkSlug(song)}`;

export function versionUrl(artist: string, song: string, version: number): string {
  if (!Number.isInteger(version) || version < 1) throw new Error(`No existe la versión ${version}.`);
  return `${songUrl(artist, song)}${version === 1 ? '' : `-${version}`}.shtml`;
}

/** «Jesús Adrián Romero» → `jesus_adrian_romero` */
export const artistSlug = (artist: string) => normalizeSearchText(artist).replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');

/** Los artistas del campo, en orden. «Ana y Beto» puede ser un solo nombre: se prueba entero y después por partes. */
export function artistNames(artist: string | null): string[] {
  const parts = (text: string, separator: RegExp) => text.split(separator).map((name) => name.trim()).filter(Boolean);
  const names = parts(artist ?? '', /[,;/|]|\s(?:feat|ft|con)\b\.?\s/i).flatMap((name) => [
    name,
    ...parts(name, /\s(?:y|e|&|x)\s/i),
  ]);
  return [...new Set(names)];
}

// ------------------------------------------------------------
// Lectura de las páginas
// ------------------------------------------------------------

const ENTITIES: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', iexcl: '¡', iquest: '¿', ordf: 'ª', ordm: 'º', deg: '°',
  ntilde: 'ñ', Ntilde: 'Ñ', ccedil: 'ç', Ccedil: 'Ç', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', ndash: '–',
  mdash: '—', hellip: '…', laquo: '«', raquo: '»',
};
const ACCENTS: Record<string, string> = { acute: '\u0301', grave: '\u0300', uml: '\u0308', circ: '\u0302', tilde: '\u0303' };

function decodeEntities(text: string): string {
  return text.replace(/&(?:#(\d+)|#x([\da-f]+)|([a-z]+));/gi, (whole, decimal, hex, name) => {
    if (name) {
      const accent = name.match(/^([a-z])(acute|grave|uml|circ|tilde)$/i);
      return ENTITIES[name] ?? (accent ? (accent[1] + ACCENTS[accent[2]]).normalize('NFC') : whole);
    }
    const code = decimal ? Number(decimal) : parseInt(hex, 16);
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : whole;
  });
}

const stripTags = (html: string) =>
  html
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<(script|style)\b[\s\S]*?<\/\1\s*>/gi, '')
    .replace(/<br\s*\/?>\r?\n?/gi, '\n')
    .replace(/<\/?[a-z][^>]*>/gi, '');

/** El contenido con la codificación que declara la página. Sin declarar, UTF-8 si se puede leer así. */
export function decodePage(bytes: Uint8Array, contentType: string | null): string {
  const head = new TextDecoder('windows-1252').decode(bytes.subarray(0, 2048));
  const declared = `${contentType ?? ''} ${head.match(/<meta[^>]+charset[^>]*>/i)?.[0] ?? ''}`.match(/charset=["']?([\w-]+)/i)?.[1];
  try {
    return new TextDecoder(declared ?? 'utf-8', { fatal: !declared }).decode(bytes);
  } catch {
    return new TextDecoder('windows-1252').decode(bytes);
  }
}

/** Las canciones de la página de un artista: `<li><a href="cancion">Título <em>acordes</em></A></li>`. */
export function parseArtistIndex(html: string): { slug: string; title: string }[] {
  const songs = new Map<string, string>();
  for (const [, slug, inside] of html.matchAll(/<li\b[^>]*>\s*<a\b[^>]*\bhref=["']?([a-z0-9_]+)(?=["'\s>])[^>]*>([\s\S]*?)<\/a>/gi)) {
    const title = decodeEntities(stripTags(inside.replace(/<em\b[\s\S]*?<\/em>/gi, ''))).replace(/\s+/g, ' ').trim();
    if (title && /^[a-z0-9_]+$/.test(slug) && !songs.has(slug)) songs.set(slug, title);
  }
  return [...songs].map(([slug, title]) => ({ slug, title }));
}

/** Los números de versión que enlaza la página de una canción, en su orden. */
export function parseVersions(html: string): number[] {
  const links = html.matchAll(/<a\b[^>]*\bhref=["']?[a-z0-9_]+?(?:-(\d+))?\.shtml(?:[#?][^"'\s>]*)?["'\s>]/gi);
  return [...new Set(Array.from(links, ([, version]) => Number(version ?? 1)))].filter((version) => version > 0);
}

/** El cifrado de una versión, con sus columnas, listo para importChart. `null` si la página no tiene acordes. */
export function parseVersion(html: string): string | null {
  const blocks = [...html.matchAll(/<pre\b[^>]*>([\s\S]*?)<\/pre\s*>/gi)].map(([, inside]) => {
    // Los renglones vacíos de las puntas no van; los espacios del primero sí, que son columnas.
    const text = decodeEntities(stripTags(inside)).replace(/^(?:[^\S\n]*\n)+/, '').trimEnd();
    return { text, chords: chordCount(importChart(text).body) };
  });
  const best = blocks.reduce((a, b) => (b.chords > a.chords ? b : a), { text: '', chords: 0 });
  return best.chords ? best.text : null;
}

// ------------------------------------------------------------
// Qué canción es
// ------------------------------------------------------------

const withoutParentheses = (title: string) => title.replace(/\([^)]*\)|\[[^\]]*\]/g, ' ');

/** Que uno esté entero dentro del otro solo dice algo si es bastante: «Santo» o «de mi» están en cualquier título. */
function isPartOf(short: string, long: string): boolean {
  return short.includes(' ') && short.length >= 10 && ` ${long} `.includes(` ${short} `);
}

/**
 * La canción del índice con ese título. Una coincidencia parcial —un título entero dentro del otro— va con
 * `exact: false`. Si hay más de una candidata, `null`: no elige por parecido.
 */
export function matchSong(
  title: string,
  index: { slug: string; title: string }[],
): { slug: string; exact: boolean } | null {
  const whole = normalizeSearchText(title);
  const wanted = normalizeSearchText(withoutParentheses(title));
  if (!wanted) return null;

  const same = index.filter((song) => normalizeSearchText(withoutParentheses(song.title)) === wanted);
  if (same.length) {
    const closest = same.length > 1 ? same.filter((song) => normalizeSearchText(song.title) === whole) : same;
    return closest.length === 1 ? { slug: closest[0].slug, exact: true } : null;
  }
  const partial = index.filter((song) => {
    const other = normalizeSearchText(withoutParentheses(song.title));
    return isPartOf(other, wanted) || isPartOf(wanted, other);
  });
  return partial.length === 1 ? { slug: partial[0].slug, exact: false } : null;
}

// ------------------------------------------------------------
// Pedidos
// ------------------------------------------------------------

/** La Cuerda respondió que no. No se insiste. */
export class LaCuerdaRefused extends Error {
  constructor() {
    super('La Cuerda rechazó la consulta.');
  }
}
/** Se terminó el tiempo antes de tener la respuesta. */
export class LaCuerdaTimeUp extends Error {
  constructor() {
    super('La Cuerda no respondió a tiempo.');
  }
}

const GAP = 5000;
const PATIENCE = 15_000;
const AFTER_REFUSAL = 60 * 60 * 1000;

/**
 * Pide páginas de a una, con 5 s entre el final de una consulta y el principio de la otra. Da `null` si la página no
 * está. Después de un 403 o un 429 no sale ningún pedido más por una hora.
 */
export function createRequester(fetchPage: typeof fetch = (...args) => fetch(...args)) {
  let turn: Promise<unknown> = Promise.resolve();
  let next = 0;
  let refusedUntil = 0;

  async function ask(url: string, deadline: number): Promise<string | null> {
    if (Date.now() < refusedUntil) throw new LaCuerdaRefused();
    if (Math.max(next, Date.now()) >= deadline) throw new LaCuerdaTimeUp();
    if (next > Date.now()) await new Promise((done) => setTimeout(done, next - Date.now()));

    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(new LaCuerdaTimeUp()), Math.min(deadline - Date.now(), PATIENCE));
    try {
      const response = await fetchPage(url, {
        headers: { 'User-Agent': 'RenuevoMusic/1.0' },
        redirect: 'manual', // seguir una redirección sería otra consulta, y puede ser a otro sitio
        signal: abort.signal,
      });
      if (response.status === 403 || response.status === 429) {
        refusedUntil = Date.now() + AFTER_REFUSAL;
        throw new LaCuerdaRefused();
      }
      if (response.status === 404 || response.status === 410 || (response.status >= 300 && response.status < 400)) return null;
      if (!response.ok) throw new Error(`La Cuerda respondió ${response.status}.`);
      return decodePage(new Uint8Array(await response.arrayBuffer()), response.headers.get('Content-Type'));
    } finally {
      clearTimeout(timer);
      next = Date.now() + GAP;
    }
  }

  return async function request(url: string, deadline = Infinity): Promise<string | null> {
    if (new URL(url).origin !== ORIGIN) throw new Error('Solo se consulta acordes.lacuerda.net.');
    const mine = turn.then(() => ask(url, deadline));
    turn = mine.catch(() => {});
    if (deadline === Infinity) return mine;

    // El turno puede tardar más que lo que se puede esperar.
    let timer: ReturnType<typeof setTimeout>;
    const late = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new LaCuerdaTimeUp()), Math.max(0, deadline - Date.now()));
    });
    return Promise.race([mine, late]).finally(() => clearTimeout(timer));
  };
}

// ------------------------------------------------------------
// Búsqueda
// ------------------------------------------------------------

/** Lee una página, con la espera y la caché que correspondan. `null` si no está. */
export type ReadPage = (url: string, kind: 'index' | 'page') => Promise<string | null>;
export type FoundSong = { artist: string; slug: string; title: string; exact: boolean };
export type FoundVersion = { version: number; url: string; text: string };

/** Busca la canción en la página de cada artista. Una parcial solo vale si ningún otro la tiene exacta. */
export async function findSong(title: string, artist: string | null, read: ReadPage): Promise<FoundSong | null> {
  let partial: FoundSong | null = null;
  for (const slug of new Set(artistNames(artist).map(artistSlug).filter(Boolean))) {
    const html = await read(artistUrl(slug), 'index');
    const index = html ? parseArtistIndex(html) : [];
    const match = matchSong(title, index);
    if (!match) continue;
    const found = { artist: slug, ...match, title: index.find((song) => song.slug === match.slug)!.title };
    if (found.exact) return found;
    partial ??= found;
  }
  return partial;
}

/** Las versiones con acordes, en el orden de la página. Cada una se pide recién cuando hace falta. */
export async function* eachVersion({ artist, slug }: FoundSong, read: ReadPage): AsyncGenerator<FoundVersion> {
  const html = await read(songUrl(artist, slug), 'page');
  const versions = html ? parseVersions(html) : [];
  for (const version of versions.length ? versions : [1]) {
    const url = versionUrl(artist, slug, version);
    const page = await read(url, 'page');
    const text = page && parseVersion(page);
    if (text) yield { version, url, text };
  }
}

export type LaCuerdaAnswer =
  | { result: 'found'; title: string; exact: boolean; versions: FoundVersion[]; more: boolean }
  | { result: 'missing' }
  | { result: 'refused' | 'slow' | 'error' | 'invalid'; error: string };

/** La respuesta de `/api/lacuerda`. `more` dice que no hubo tiempo de leer todas las versiones. */
export async function searchLaCuerda(
  title: string,
  artist: string,
  read: ReadPage,
): Promise<{ status: number; body: LaCuerdaAnswer }> {
  if (!title.trim() || title.length > 200 || artist.length > 200) {
    return { status: 400, body: { result: 'invalid', error: 'Falta el título, o es demasiado largo.' } };
  }
  const versions: FoundVersion[] = [];
  let found: FoundSong | null = null;
  let more = false;
  try {
    found = await findSong(title, artist, read);
    if (found) for await (const version of eachVersion(found, read)) versions.push(version);
  } catch (error) {
    if (error instanceof LaCuerdaRefused) {
      return { status: 503, body: { result: 'refused', error: 'No pudimos leer La Cuerda ahora' } };
    }
    if (!(error instanceof LaCuerdaTimeUp)) {
      return { status: 502, body: { result: 'error', error: 'No pudimos leer La Cuerda ahora' } };
    }
    if (!versions.length) return { status: 504, body: { result: 'slow', error: 'La Cuerda está tardando demasiado' } };
    more = true;
  }
  if (!found || !versions.length) return { status: 200, body: { result: 'missing' } };
  return { status: 200, body: { result: 'found', title: found.title, exact: found.exact, versions, more } };
}
