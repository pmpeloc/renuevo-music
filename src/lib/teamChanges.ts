import type { MemberRole, ServiceMember } from '../types/index.ts';

// Cada rol admite varias personas (como antes del rediseño: un servicio puede
// tener dos directores de alabanzas).
export type TeamDraft = {
  alabanzas: string[];
  adoraciones: string[];
  coro: string[];
};

const ROLE_KEY: Record<MemberRole, keyof TeamDraft> = {
  director_alabanzas: 'alabanzas',
  director_adoraciones: 'adoraciones',
  coro: 'coro',
};

// Borrador inicial del sheet: todos los miembros de cada rol.
export function draftFromMembers(members: ServiceMember[]): TeamDraft {
  const of = (role: MemberRole) => members.filter((m) => m.role === role).map((m) => m.profile_id);
  return { alabanzas: of('director_alabanzas'), adoraciones: of('director_adoraciones'), coro: of('coro') };
}

// Altas y bajas para pasar de `members` al borrador: solo se borra a quien se
// desmarcó y solo se agrega a quien se marcó.
export function computeTeamChanges(
  members: ServiceMember[],
  draft: TeamDraft,
): { toRemove: ServiceMember[]; toAdd: { profile_id: string; role: MemberRole }[] } {
  const toRemove: ServiceMember[] = [];
  const toAdd: { profile_id: string; role: MemberRole }[] = [];
  for (const role of Object.keys(ROLE_KEY) as MemberRole[]) {
    const selected = draft[ROLE_KEY[role]];
    const current = members.filter((m) => m.role === role);
    toRemove.push(...current.filter((m) => !selected.includes(m.profile_id)));
    for (const profileId of selected) {
      if (!current.some((m) => m.profile_id === profileId)) toAdd.push({ profile_id: profileId, role });
    }
  }
  return { toRemove, toAdd };
}
