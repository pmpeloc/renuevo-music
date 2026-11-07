import type { Song } from '../types/index.ts';
import { MONTH_NAMES, extractYoutubeId, matchesSearch, normalizeSearchText } from './utils.ts';

// Canción del catálogo con lo que se calcula de los servicios.
export type CatalogSong = Song & {
  uses: number;
  /** Fecha (YYYY-MM-DD) del último servicio en que se cantó. */
  lastUsed: string | null;
  /** Tono más usado. */
  topKey: string | null;
};

export type CatalogFilter = 'todas' | 'alabanza' | 'adoracion' | 'sin_video' | 'sin_usar';
export type CatalogOrder = 'az' | 'za' | 'mas' | 'menos';

function matchesFilter(song: CatalogSong, filter: CatalogFilter): boolean {
  switch (filter) {
    case 'todas':
      return true;
    case 'alabanza':
    case 'adoracion':
      return song.category === filter;
    case 'sin_video':
      // Igual que la fila: un link que no es de YouTube cuenta como sin video.
      return !song.youtube_url || !extractYoutubeId(song.youtube_url);
    case 'sin_usar':
      return song.uses === 0;
  }
}

// Búsqueda por título o artista, sin acentos ni mayúsculas.
export function filterCatalog(songs: CatalogSong[], filter: CatalogFilter, query: string): CatalogSong[] {
  return songs.filter(
    (song) => matchesFilter(song, filter) && matchesSearch(`${song.title} ${song.artist ?? ''}`, query),
  );
}

const byTitle = (a: CatalogSong, b: CatalogSong) => a.title.localeCompare(b.title, 'es');

// Con búsqueda, primero las que coinciden con más palabras de la consulta
// («Abre Mis Ojos» antes que «Milagroso (Abres Camino)»); el orden elegido
// desempata (Array.sort es estable).
export function sortCatalog(songs: CatalogSong[], order: CatalogOrder, query = ''): CatalogSong[] {
  const sorted = sortByOrder(songs, order);
  const tokens = normalizeSearchText(query).split(/\s+/).filter(Boolean);
  if (tokens.length < 2) return sorted;
  const score = new Map(
    sorted.map((song) => {
      const text = normalizeSearchText(`${song.title} ${song.artist ?? ''}`);
      return [song, tokens.filter((t) => text.includes(t)).length];
    }),
  );
  return sorted.sort((a, b) => score.get(b)! - score.get(a)!);
}

function sortByOrder(songs: CatalogSong[], order: CatalogOrder): CatalogSong[] {
  const sorted = [...songs];
  switch (order) {
    case 'az':
      return sorted.sort(byTitle);
    case 'za':
      return sorted.sort((a, b) => byTitle(b, a));
    case 'mas':
      return sorted.sort((a, b) => b.uses - a.uses || byTitle(a, b));
    case 'menos':
      return sorted.sort((a, b) => a.uses - b.uses || byTitle(a, b));
  }
}

// «12 mar», o «1 dic 2025» si no es de este año.
export function formatLastUsed(dateKey: string, today: Date): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const label = `${d} ${MONTH_NAMES[m - 1].slice(0, 3)}`;
  return y === today.getFullYear() ? label : `${label} ${y}`;
}
