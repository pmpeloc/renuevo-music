import type { ServiceMember, ServiceSong } from '../types/index.ts';

type DirectorRole = 'director_alabanzas' | 'director_adoraciones';

/** Quienes dirigen, en el orden en que se ven sus listas: la propia primero, y después como se los fue sumando. La base los devuelve en cualquier orden. */
export function directorsInOrder<T extends Pick<ServiceMember, 'profile_id' | 'role'> & { created_at?: string }>(
  members: T[],
  myProfileId: string | null,
): (T & { role: DirectorRole })[] {
  const directors = members
    .filter((m): m is T & { role: DirectorRole } => m.role === 'director_alabanzas' || m.role === 'director_adoraciones')
    .sort((a, b) => (a.created_at ?? '').localeCompare(b.created_at ?? ''));
  return [
    ...directors.filter((m) => m.profile_id === myProfileId),
    ...directors.filter((m) => m.profile_id !== myProfileId),
  ];
}

/** Las canciones del servicio como se leen en la pantalla; al final, las de quien ya no dirige. */
export function songsInOrder<T extends Pick<ServiceSong, 'profile_id' | 'order_index'>>(
  songs: T[],
  members: (Pick<ServiceMember, 'profile_id' | 'role'> & { created_at?: string })[],
  myProfileId: string | null,
): T[] {
  const sorted = [...songs].sort((a, b) => a.order_index - b.order_index);
  const owners = new Set(directorsInOrder(members, myProfileId).map((m) => m.profile_id));
  return [
    ...[...owners].flatMap((id) => sorted.filter((s) => s.profile_id === id)),
    ...sorted.filter((s) => !owners.has(s.profile_id)),
  ];
}
