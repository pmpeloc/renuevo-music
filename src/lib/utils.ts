import type { ServiceType } from '../types/index.ts';
import { SERVICE_LABELS } from '../types/index.ts';
import { settingChanged } from './settingsSync.ts';

// ============================================================
// CONSTANTES DE FECHA EN ESPAÑOL
// Hardcodeadas para evitar bugs de localización en Chrome Android
// ============================================================

export const DAY_NAMES_SHORT = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
export const DAY_NAMES_LONG  = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
export const MONTH_NAMES     = ['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];

// ============================================================
// DATE UTILS
// ============================================================

export function getMondayOfWeek(date: Date): Date {
  // Normalize to local midnight to avoid timezone/DST offsets shifting getDay()
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const day = d.getDay(); // 0=domingo, 1=lunes...
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  return d;
}

// Clave YYYY-MM-DD con la fecha local (nunca UTC)
export function toLocalDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

// 7 días de la semana de `anchor`, de lunes a domingo
export function getWeekDays(anchor: Date): Date[] {
  const monday = getMondayOfWeek(anchor);
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
}

// Días desde `from` hasta `dateKey` (YYYY-MM-DD); 0 = hoy
export function daysUntil(from: Date, dateKey: string): number {
  const [y, m, d] = dateKey.split('-').map(Number);
  const start = Date.UTC(from.getFullYear(), from.getMonth(), from.getDate());
  return Math.round((Date.UTC(y, m - 1, d) - start) / 86400000);
}

export function serviceDisplayName(type: ServiceType): string {
  if (type === 'jueves') return 'Jueves · Reunión general';
  if (type === 'domingo_general') return 'Domingo · Reunión general';
  return SERVICE_LABELS[type];
}

// Ej: "miércoles 6 de mayo"
export function formatDate(date: Date): string {
  return `${DAY_NAMES_LONG[date.getDay()]} ${date.getDate()} de ${MONTH_NAMES[date.getMonth()]}`;
}

// Ej: "mayo 2026"
export function formatMonth(date: Date): string {
  return `${MONTH_NAMES[date.getMonth()]} ${date.getFullYear()}`;
}

export function formatDayNum(date: Date): string {
  return date.getDate().toString();
}

// Ej: "Mié"
export function formatDayName(date: Date): string {
  return DAY_NAMES_SHORT[date.getDay()];
}

export function isSameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

export function addDays(date: Date, days: number): Date {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d;
}

// Devuelve el rango de fechas a mostrar: 4 semanas atrás → 8 semanas adelante
export function getDateRange(today: Date): Date[] {
  const monday = getMondayOfWeek(today);
  const start = addDays(monday, -28); // 4 semanas atrás
  const end = addDays(monday, 56);    // 8 semanas adelante
  const dates: Date[] = [];
  let current = new Date(start);
  while (current <= end) {
    dates.push(new Date(current));
    current = addDays(current, 1);
  }
  return dates;
}

// ============================================================
// SERVICE TYPE HELPERS
// ============================================================

export function getServiceTypesForDate(date: Date): ServiceType[] {
  const day = date.getDay(); // 0=dom, 4=jue, 6=sáb
  if (day === 4) return ['jueves'];
  if (day === 6) return ['sabado_jovenes'];
  if (day === 0) return ['domingo_ninos', 'domingo_general'];
  return [];
}

export function hasServices(date: Date): boolean {
  return getServiceTypesForDate(date).length > 0;
}

// ============================================================
// YOUTUBE UTILS
// ============================================================

export function extractYoutubeId(url: string): string | null {
  if (!url) return null;
  const patterns = [
    /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([a-zA-Z0-9_-]{11})/,
  ];
  for (const p of patterns) {
    const m = url.match(p);
    if (m) return m[1];
  }
  return null;
}

/** El reproductor para ver el video dentro de la app; respeta desde qué segundo empieza el link. */
export function youtubeEmbedUrl(url: string): string | null {
  const id = extractYoutubeId(url);
  if (!id) return null;
  const start = url.match(/[?&](?:t|start)=(\d+)s?(?:&|#|$)/)?.[1];
  return `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&playsinline=1&rel=0${start ? `&start=${start}` : ''}`;
}

export function getYoutubeThumbnail(videoId: string): string {
  return `https://img.youtube.com/vi/${videoId}/mqdefault.jpg`;
}

// ============================================================
// SEARCH
// ============================================================

// Minúsculas, sin acentos ni signos: "¡Tú, Señor!" → "tu senor"
export function normalizeSearchText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

// Palabras que aparecen en casi todos los títulos: no alcanzan solas para
// que una canción coincida (si no, «el» trae medio catálogo).
const STOPWORDS = new Set(
  'a al con de del el en es la las lo los me mi mis o para por que se su sus te tu tus un una y yo'.split(' '),
);

// Distancia de edición entre dos palabras cortas (para errores de tipeo).
function editDistance(a: string, b: string): number {
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[b.length];
}

// Qué tan bien coincide una palabra de la consulta con una del texto.
function wordScore(token: string, word: string): number {
  if (word === token) return 3;
  if (word.startsWith(token)) return 2; // «adora» → «adoramos»
  if (token.length >= 3 && word.includes(token)) return 1;
  // Un error de tipeo en palabras de 4+ letras: «adiramos» → «adoramos».
  if (token.length >= 4 && editDistance(token, word.slice(0, token.length)) <= 1) return 1;
  return 0;
}

// Puntaje de búsqueda: 0 = no coincide; más alto = más relevante.
// Coincide si alguna palabra significativa de la consulta (o, si la consulta
// es solo «el», «tu»…, cualquiera) aparece en el texto, entera, como comienzo
// de palabra, adentro de una palabra o con un error de tipeo. La frase entera
// pesa mucho más, y más si el texto empieza con ella.
export function searchScore(text: string, query: string): number {
  const q = normalizeSearchText(query);
  if (!q) return 1;
  const haystack = normalizeSearchText(text);
  const words = haystack.split(' ');
  const tokens = q.split(' ');
  const significant = tokens.filter((t) => !STOPWORDS.has(t));
  const required = significant.length ? significant : tokens;
  const best = (t: string) => Math.max(0, ...words.map((w) => wordScore(t, w)));
  const main = required.reduce((sum, t) => sum + best(t), 0);
  if (main === 0) return 0;
  const extra = significant.length ? tokens.filter((t) => STOPWORDS.has(t) && words.includes(t)).length : 0;
  const phrase = haystack.startsWith(q) ? 20 : haystack.includes(q) ? 10 : 0;
  return main * 4 + extra + phrase;
}

export function matchesSearch(text: string, query: string): boolean {
  return searchScore(text, query) > 0;
}

// Puntaje de una canción: el título pesa el doble que el artista.
export function songSearchScore(song: { title: string; artist?: string | null }, query: string): number {
  return searchScore(song.title, query) * 2 + searchScore(song.artist ?? '', query);
}

// Canciones que coinciden, de más a menos relevante (estable: empates
// conservan el orden de entrada).
export function searchSongs<T extends { title: string; artist?: string | null }>(songs: T[], query: string): T[] {
  return songs
    .map((song) => ({ song, score: songSearchScore(song, query) }))
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((r) => r.song);
}

// ============================================================
// INITIALS / AVATAR
// ============================================================

export function getInitials(name: string): string {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('');
}

// ============================================================
// LOCAL STORAGE — sesión de perfil activo
// ============================================================

export const PROFILE_KEY = 'renuevo_active_profile_id';

export function getActiveProfileId(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem(PROFILE_KEY);
}

export function setActiveProfileId(id: string): void {
  localStorage.setItem(PROFILE_KEY, id);
  settingChanged();
}

export function clearActiveProfileId(): void {
  localStorage.removeItem(PROFILE_KEY);
}

export const firstName = (name?: string | null) => name?.split(' ')[0] ?? '';
