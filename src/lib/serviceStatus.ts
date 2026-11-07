import type { MemberRole, Service, ServiceMember } from '../types/index.ts';

export type ServiceStatus = 'completo' | 'sin_director' | 'sin_canciones';

// Sin director pesa más: sin quien dirija no hay quien cargue canciones.
export function getServiceStatus({ directors, songs }: { directors: number; songs: number }): ServiceStatus {
  if (directors === 0) return 'sin_director';
  if (songs === 0) return 'sin_canciones';
  return 'completo';
}

export const isDirectorRole = (role: MemberRole) =>
  role === 'director_alabanzas' || role === 'director_adoraciones';

// Primer servicio desde hoy (todayKey = YYYY-MM-DD local) que el perfil dirige;
// si no dirige ninguno, el primero donde está en el coro.
export function pickNextService(
  services: Service[],
  members: ServiceMember[],
  profileId: string,
  todayKey: string,
): { service: Service; role: MemberRole } | null {
  const upcoming = services
    .filter((s) => s.date >= todayKey)
    .sort((a, b) => a.date.localeCompare(b.date) || a.type.localeCompare(b.type));
  const mine = members.filter((m) => m.profile_id === profileId);

  for (const wantsDirector of [true, false]) {
    for (const service of upcoming) {
      const member = mine.find(
        (m) => m.service_id === service.id && isDirectorRole(m.role) === wantsDirector,
      );
      if (member) return { service, role: member.role };
    }
  }
  return null;
}
