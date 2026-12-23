import type { SongChart } from '../types/index.ts';

const SITES = [
  { label: 'Buscar en Cifra Club', site: 'cifraclub.com' },
  { label: 'Buscar en La Cuerda', site: 'lacuerda.net' },
];

/** Búsquedas para que una persona abra en otra pestaña. La app no le pide nada a Cifra Club; a La Cuerda, solo
 * por `/api/lacuerda`. */
export function searchLinks(title: string, artist: string | null): { label: string; url: string }[] {
  const words = [title, artist].map((text) => text?.trim()).filter(Boolean).join(' ');
  return SITES.map(({ label, site }) => ({
    label,
    url: `https://www.google.com/search?q=${encodeURIComponent(`site:${site} ${words}`)}`,
  }));
}

/** La dirección, solo si es de una página web: se muestra como enlace y no puede ser otra cosa. */
export function webUrl(text: string): URL | null {
  try {
    const url = new URL(text.trim());
    return /^https?:$/.test(url.protocol) ? url : null;
  } catch {
    return null;
  }
}

/** De dónde salieron los acordes, según el enlace de origen. */
export function sourceOf(url: string): SongChart['source'] {
  const host = webUrl(url)?.hostname ?? '';
  if (/(?:^|\.)cifraclub\.com(?:\.br)?$/.test(host)) return 'cifraclub';
  if (/(?:^|\.)lacuerda\.net$/.test(host)) return 'lacuerda';
  return 'manual';
}
