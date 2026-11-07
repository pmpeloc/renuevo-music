import type { Song } from '../types/index.ts';
import { MONTH_NAMES, extractYoutubeId, matchesSearch } from './utils.ts';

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

export function sortCatalog(songs: CatalogSong[], order: CatalogOrder): CatalogSong[] {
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
