import type { MemberRole, ServiceMember } from '../types/index.ts';

export type TeamDraft = {
  alabanzas: string | null;
  adoraciones: string | null;
  coro: string[];
};

type DirectorRole = 'director_alabanzas' | 'director_adoraciones';

const DRAFT_KEY: Record<DirectorRole, 'alabanzas' | 'adoraciones'> = {
  director_alabanzas: 'alabanzas',
  director_adoraciones: 'adoraciones',
};

// Borrador inicial del sheet: el primer director de cada rol y todo el coro.
export function draftFromMembers(members: ServiceMember[]): TeamDraft {
  const firstOf = (role: DirectorRole) => members.find((m) => m.role === role)?.profile_id ?? null;
  return {
    alabanzas: firstOf('director_alabanzas'),
    adoraciones: firstOf('director_adoraciones'),
    coro: members.filter((m) => m.role === 'coro').map((m) => m.profile_id),
  };
}

// Altas y bajas para pasar de `members` al borrador. Un rol de director que el
// usuario no cambió (draft igual a initial) no se toca, aunque tenga varios directores.
export function computeTeamChanges(
  members: ServiceMember[],
  initial: TeamDraft,
  draft: TeamDraft,
): { toRemove: ServiceMember[]; toAdd: { profile_id: string; role: MemberRole }[] } {
  const toRemove: ServiceMember[] = [];
  const toAdd: { profile_id: string; role: MemberRole }[] = [];

  for (const role of Object.keys(DRAFT_KEY) as DirectorRole[]) {
    const key = DRAFT_KEY[role];
    if (draft[key] === initial[key]) continue;
    const selected = draft[key];
    const current = members.filter((m) => m.role === role);
    toRemove.push(...current.filter((m) => m.profile_id !== selected));
    if (selected && !current.some((m) => m.profile_id === selected)) {
      toAdd.push({ profile_id: selected, role });
    }
  }

  const coro = members.filter((m) => m.role === 'coro');
  toRemove.push(...coro.filter((m) => !draft.coro.includes(m.profile_id)));
  for (const profileId of draft.coro) {
    if (!coro.some((m) => m.profile_id === profileId)) toAdd.push({ profile_id: profileId, role: 'coro' });
  }

  return { toRemove, toAdd };
}
