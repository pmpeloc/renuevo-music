import type { MemberRole, ServiceType } from '../types/index.ts';

export interface ServiceHistoryItem {
  service_id: string;
  date: string;
  type: ServiceType;
  role: MemberRole;
}

const PAST_LIMIT = 5;

// «Tus servicios»: los que vienen (hoy incluido) del más cercano al más lejano,
// y después los últimos 5 ya hechos, del más reciente al más viejo.
export function orderMyServices(items: ServiceHistoryItem[], todayKey: string): ServiceHistoryItem[] {
  const unique = items.filter((item, index) => items.findIndex((x) => x.service_id === item.service_id) === index);
  const upcoming = unique.filter((item) => item.date >= todayKey).sort((a, b) => a.date.localeCompare(b.date));
  const past = unique
    .filter((item) => item.date < todayKey)
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, PAST_LIMIT);
  return [...upcoming, ...past];
}
