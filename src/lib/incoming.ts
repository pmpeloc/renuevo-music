import type { Song, SongChart } from '../types/index.ts';
import { chordCount, importChart } from './chartImport.ts';
import { sourceOf, webUrl } from './chartSources.ts';
import { normalizeSearchText } from './utils.ts';

/** 100 KB: un cifrado largo no llega a 10. */
export const MAX_INCOMING = 100 * 1024;

export type RawIncoming = { text: string; url: string | null; title: string | null };
export type Incoming = { text: string; source: 'cifraclub' | 'manual'; sourceUrl: string | null; title: string | null };

/** La dirección sin lo que va después del `#`: al compartir un fragmento, ahí el navegador repite la letra. */
function cleanUrl(text: string | null): string | null {
  const url = webUrl(text ?? '');
  if (!url) return null;
  url.hash = '';
  return url.href;
}

/** Ordena lo que mandó el botón o el «Compartir» de Android, que pone comillas y la dirección al final del texto. */
export function readIncoming(raw: RawIncoming): Incoming {
  let text = raw.text.replace(/\r\n?/g, '\n').trimEnd();
  let sourceUrl = cleanUrl(raw.url);
  const last = text.match(/(?:^|\s)(https?:\/\/\S+)$/);
  if (last && cleanUrl(last[1])) {
    sourceUrl ??= cleanUrl(last[1]);
    text = text.slice(0, last.index).trimEnd();
  }
  text = text.replace(/^(?:[^\S\n]*\n)+/, '');
  const quoted = text.match(/^\s*["“]([\s\S]*)["”]$/);
  return {
    text: quoted ? quoted[1] : text,
    source: sourceUrl && sourceOf(sourceUrl) === 'cifraclub' ? 'cifraclub' : 'manual',
    sourceUrl,
    title: raw.title?.trim() || null,
  };
}

/** Por qué no se puede usar lo que llegó, o `null` si se puede. */
export function incomingProblem(text: string): string | null {
  if (!text.trim()) return 'No llegó ningún texto. En el celular, seleccioná la canción entera antes de compartir.';
  if (text.length > MAX_INCOMING || new TextEncoder().encode(text).length > MAX_INCOMING) {
    return 'Es demasiado largo: pasa los 100 KB. Seleccioná solo la canción.';
  }
  return chordCount(importChart(text).body) ? null : 'Lo que llegó no tiene acordes. Fijate de tomar la canción con sus acordes.';
}

const plain = (title: string) => normalizeSearchText(title.replace(/\([^)]*\)/g, ' '));

/** El título de una página trae más cosas: «Exáltate - Artista - Cifra Club». */
export const titleParts = (title: string) => title.split(/\s+[-–—|·•]\s+/).map(plain).filter(Boolean);

/** Guarda sola únicamente cuando no hay duda de qué canción es ni se pisa algo que alguien haya elegido. */
export function decideIncoming(
  expected: Song | null,
  current: SongChart | null,
  incomingTitle: string | null,
): 'save' | 'confirm' | 'choose-song' {
  if (!expected) return 'choose-song';
  if (current && (current.source !== 'lacuerda' || current.reviewed)) return 'confirm';
  const title = plain(expected.title);
  return title && [plain(incomingTitle ?? ''), ...titleParts(incomingTitle ?? '')].includes(title) ? 'save' : 'confirm';
}

// ------------------------------------------------------------
// Qué canción se espera
// ------------------------------------------------------------

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

const EXPECTED_KEY = 'renuevo:esperada';
const EXPECTED_FOR = 30 * 60 * 1000;

export function expectSong(songId: string, now = Date.now(), storage: Store = localStorage): void {
  try {
    storage.setItem(EXPECTED_KEY, JSON.stringify({ songId, until: now + EXPECTED_FOR }));
  } catch {
    // Sin lugar o en modo privado: al llegar, se elige la canción a mano.
  }
}

export function expectedSongId(now = Date.now(), storage: Store = localStorage): string | null {
  try {
    const { songId, until } = Object(JSON.parse(storage.getItem(EXPECTED_KEY) ?? '{}'));
    return typeof songId === 'string' && until > now ? songId : null;
  } catch {
    return null;
  }
}

export function forgetExpected(storage: Store = localStorage): void {
  storage.removeItem(EXPECTED_KEY);
}

// ------------------------------------------------------------
// De dónde se lee
// ------------------------------------------------------------

// Los usa también public/sw.js, que no puede importar nada.
export const SHARE_CACHE = 'renuevo-compartido';
export const SHARE_KEY = '/recibir/compartido';
const RECEIVED_KEY = 'renuevo:recibido';

export function incomingFromHash(hash: string): RawIncoming | null {
  const params = new URLSearchParams(hash.replace(/^#/, ''));
  const text = params.get('texto');
  return text === null ? null : { text, url: params.get('url'), title: params.get('titulo') };
}

async function takeShared(caches: CacheStorage | undefined): Promise<RawIncoming | null> {
  try {
    const cache = await caches?.open(SHARE_CACHE);
    const response = await cache?.match(SHARE_KEY);
    if (!response) return null;
    await cache!.delete(SHARE_KEY);
    return await response.json();
  } catch {
    return null;
  }
}

/**
 * Lo que llegó por la dirección o por «Compartir». Se lee una sola vez de ahí y queda en esta pestaña hasta
 * `discardIncoming`, porque la app se puede recargar sola al actualizarse.
 */
export async function takeIncoming(
  hash: string,
  { session, caches }: { session: Store; caches: CacheStorage | undefined },
): Promise<RawIncoming | null> {
  const raw = incomingFromHash(hash) ?? (await takeShared(caches));
  try {
    if (!raw) return JSON.parse(session.getItem(RECEIVED_KEY) ?? 'null');
    session.setItem(RECEIVED_KEY, JSON.stringify(raw));
  } catch {
    // Sin lugar: sirve igual, mientras no se recargue.
  }
  return raw;
}

export const discardIncoming = (session: Store = sessionStorage) => session.removeItem(RECEIVED_KEY);
