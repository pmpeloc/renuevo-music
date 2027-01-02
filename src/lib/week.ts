import { DAY_NAMES_LONG, MONTH_NAMES, addDays, daysUntil, getMondayOfWeek, toLocalDateKey } from './utils.ts';

const dateOf = (key: string) => new Date(`${key}T12:00:00`);

/** Los días de la semana que tienen servicio, en orden. `folded`: ya pasó y esta semana todavía sigue. */
export function serviceDays<T extends { service: { date: string } }>(services: T[], today: Date): { key: string; services: T[]; folded: boolean }[] {
  const monday = toLocalDateKey(getMondayOfWeek(today));
  const now = toLocalDateKey(today);
  return [...new Set(services.map(({ service }) => service.date))].sort().map((key) => ({
    key,
    services: services.filter(({ service }) => service.date === key),
    folded: key >= monday && key < now,
  }));
}

/** Ej.: «Hoy» y «Sábado 2». */
export function dayName(key: string, today: Date): { near: string | null; day: string } {
  const date = dateOf(key);
  return { near: ['Hoy', 'Mañana'][daysUntil(today, key)] ?? null, day: `${DAY_NAMES_LONG[date.getDay()]} ${date.getDate()}` };
}

const dayAndMonth = (date: Date) => `${date.getDate()} de ${MONTH_NAMES[date.getMonth()]}`;

export function weekTitle(anchor: Date, today: Date): string {
  const monday = getMondayOfWeek(anchor);
  const weeks = daysUntil(getMondayOfWeek(today), toLocalDateKey(monday)) / 7;
  if (weeks === 0) return 'Esta semana';
  if (weeks === 1) return 'La semana que viene';
  if (weeks === -1) return 'La semana pasada';
  return `Semana del ${dayAndMonth(monday)}`;
}

/** Ej.: «4 – 10 ene». Corto, para que entre en un renglón del celular. */
export function weekRange(anchor: Date): string {
  const monday = getMondayOfWeek(anchor);
  const sunday = addDays(monday, 6);
  const short = (date: Date) => `${date.getDate()} ${MONTH_NAMES[date.getMonth()].slice(0, 3)}`;
  return `${monday.getMonth() === sunday.getMonth() ? monday.getDate() : short(monday)} – ${short(sunday)}`;
}
