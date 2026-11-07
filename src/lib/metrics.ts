import type { Service, ServiceMember, ServiceSong, Song } from '../types/index.ts';
import { getServiceStatus, isDirectorRole } from './serviceStatus.ts';
import { addDays, getMondayOfWeek, toLocalDateKey } from './utils.ts';

export type MetricsPeriod = 'mes' | '3m' | 'anio';

export const PERIOD_MONTHS: Record<MetricsPeriod, number> = { mes: 1, '3m': 3, anio: 12 };

const DORMANT_DAYS = 30;
const TOP_SONGS = 10;

// 'YYYY-MM-DD' como fecha local al mediodía (nunca UTC).
function parseKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d, 12);
}

function daysBetween(fromKey: string, toKey: string): number {
  const [fy, fm, fd] = fromKey.split('-').map(Number);
  const [ty, tm, td] = toKey.split('-').map(Number);
  return Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(fy, fm - 1, fd)) / 86400000);
}

// Primer día (inclusive) del período que termina hoy. El día se ajusta al
// último del mes cuando no existe (31/3 menos un mes = 28/2).
export function periodStart(todayKey: string, period: MetricsPeriod): string {
  const today = parseKey(todayKey);
  const target = new Date(today.getFullYear(), today.getMonth() - PERIOD_MONTHS[period], 1, 12);
  const lastDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  target.setDate(Math.min(today.getDate(), lastDay));
  return toLocalDateKey(target);
}

type MetricsInput = {
  services: Service[];
  members: ServiceMember[];
  songs: ServiceSong[];
  catalog: Pick<Song, 'id' | 'title'>[];
  todayKey: string;
  period: MetricsPeriod;
};

export type Metrics = {
  servicesDone: number;
  servicesComplete: number;
  distinctSongs: number;
  topSongs: { songId: string; title: string; count: number }[];
  dormant: { songId: string; title: string; daysAgo: number | null }[];
  team: { profileId: string; directed: number; choir: number }[];
  topKeys: { key: string; count: number }[];
  /** Una entrada por semana del período (lunes), también las que no tuvieron servicios. */
  weekly: { weekStart: string; count: number; completeCount: number }[];
  /** Una entrada por mes del período (YYYY-MM), para el período de un año. */
  monthly: { month: string; count: number; completeCount: number }[];
};

const byCountThen = <T extends { count: number }>(label: (item: T) => string) =>
  (a: T, b: T) => b.count - a.count || label(a).localeCompare(label(b));

// Solo cuentan los servicios ya hechos (fecha <= hoy). «Para retomar» mira todo
// el historial, no solo el período: una canción puede llevar meses sin sonar.
export function computeMetrics({ services, members, songs, catalog, todayKey, period }: MetricsInput): Metrics {
  const start = periodStart(todayKey, period);
  const pastDates = new Map(services.filter((s) => s.date <= todayKey).map((s) => [s.id, s.date]));
  const done = services.filter((s) => s.date <= todayKey && s.date >= start);
  const doneIds = new Set(done.map((s) => s.id));
  const periodSongs = songs.filter((s) => doneIds.has(s.service_id));
  const periodMembers = members.filter((m) => doneIds.has(m.service_id));
  const titles = new Map(catalog.map((s) => [s.id, s.title]));

  const isComplete = (serviceId: string) =>
    getServiceStatus({
      directors: periodMembers.filter((m) => m.service_id === serviceId && isDirectorRole(m.role)).length,
      songs: periodSongs.filter((s) => s.service_id === serviceId).length,
    }) === 'completo';
  const complete = new Set(done.filter((s) => isComplete(s.id)).map((s) => s.id));

  const songCounts = new Map<string, number>();
  const keyCounts = new Map<string, number>();
  for (const s of periodSongs) {
    songCounts.set(s.song_id, (songCounts.get(s.song_id) ?? 0) + 1);
    if (s.key) keyCounts.set(s.key, (keyCounts.get(s.key) ?? 0) + 1);
  }

  const topSongs = [...songCounts]
    .filter(([songId]) => titles.has(songId))
    .map(([songId, count]) => ({ songId, title: titles.get(songId)!, count }))
    .sort(byCountThen((s) => s.title))
    .slice(0, TOP_SONGS);

  const topKeys = [...keyCounts].map(([key, count]) => ({ key, count })).sort(byCountThen((k) => k.key));

  const lastUsed = new Map<string, string>();
  for (const s of songs) {
    const date = pastDates.get(s.service_id);
    if (date && date > (lastUsed.get(s.song_id) ?? '')) lastUsed.set(s.song_id, date);
  }
  // Sin historial no hay nada que retomar: todas saldrían «nunca».
  const dormant =
    pastDates.size === 0
      ? []
      : catalog
          .map((song) => {
            const last = lastUsed.get(song.id);
            return { songId: song.id, title: song.title, daysAgo: last ? daysBetween(last, todayKey) : null };
          })
          .filter((s) => s.daysAgo === null || s.daysAgo >= DORMANT_DAYS)
          .sort(
            (a, b) =>
              (a.daysAgo ?? Infinity) - (b.daysAgo ?? Infinity) || a.title.localeCompare(b.title),
          );

  const teamMap = new Map<string, { profileId: string; directed: number; choir: number }>();
  for (const m of periodMembers) {
    const row = teamMap.get(m.profile_id) ?? { profileId: m.profile_id, directed: 0, choir: 0 };
    if (isDirectorRole(m.role)) row.directed++;
    else row.choir++;
    teamMap.set(m.profile_id, row);
  }
  const team = [...teamMap.values()].sort(
    (a, b) => b.directed + b.choir - (a.directed + a.choir) || b.directed - a.directed,
  );

  // Sin servicios hechos no hay gráfico; si los hay, cada semana o mes del
  // período tiene su lugar aunque esté vacío (no se comprimen los huecos).
  const weekOf = (key: string) => toLocalDateKey(getMondayOfWeek(parseKey(key)));
  const weekKeys: string[] = [];
  const monthKeys: string[] = [];
  if (done.length > 0) {
    for (let d = getMondayOfWeek(parseKey(start)); toLocalDateKey(d) <= todayKey; d = addDays(d, 7)) {
      weekKeys.push(toLocalDateKey(d));
    }
    const first = parseKey(start);
    for (let d = new Date(first.getFullYear(), first.getMonth(), 1, 12); toLocalDateKey(d) <= todayKey; d.setMonth(d.getMonth() + 1)) {
      monthKeys.push(toLocalDateKey(d).slice(0, 7));
    }
  }
  const tally = (keys: string[], bucket: (date: string) => string) => {
    const rows = new Map(keys.map((k) => [k, { count: 0, completeCount: 0 }]));
    for (const s of done) {
      const row = rows.get(bucket(s.date))!;
      row.count++;
      if (complete.has(s.id)) row.completeCount++;
    }
    return [...rows];
  };
  const weekly = tally(weekKeys, weekOf).map(([weekStart, row]) => ({ weekStart, ...row }));
  const monthly = tally(monthKeys, (date) => date.slice(0, 7)).map(([month, row]) => ({ month, ...row }));

  return {
    servicesDone: done.length,
    servicesComplete: complete.size,
    distinctSongs: songCounts.size,
    topSongs,
    dormant,
    team,
    topKeys,
    weekly,
    monthly,
  };
}
