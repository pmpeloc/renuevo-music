import type { MemberRole, ServiceMember } from '../types/index.ts';
import { READ_LIMIT } from './liveSongs.ts';

// Cada rol admite varias personas (como antes del rediseño: un servicio puede
// tener dos directores de alabanzas).
export type TeamDraft = {
  alabanzas: string[];
  adoraciones: string[];
  coro: string[];
};

/** Una persona en un rol. */
export type TeamSlot = Pick<ServiceMember, 'profile_id' | 'role'>;

/** Contra qué se compara el borrador para saber qué tocó esta persona. Cambia después de cada intento de guardar. */
export type TeamBase = {
  /** El equipo que se veía al abrir la hoja, con lo que esta hoja ya logró cambiar. */
  seen: TeamDraft;
  /** Lo que se mandó a la base sin recibir respuesta: pudo haber entrado o no. */
  unsure: TeamSlot[];
};

export type TeamEdit = { base: TeamBase; draft: TeamDraft };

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

const same = (a: TeamSlot, b: TeamSlot) => a.role === b.role && a.profile_id === b.profile_id;

const OTHER_DIRECTOR: Partial<Record<MemberRole, MemberRole>> = {
  director_alabanzas: 'director_adoraciones',
  director_adoraciones: 'director_alabanzas',
};

/**
 * Altas y bajas para llevar al equipo actual solo lo que cambió esta persona: la diferencia entre lo que vio al abrir la
 * hoja y su borrador. A quien no tocó no se lo suma ni se lo quita.
 *
 * `done`: lo que cambió y ya está así en la base, porque otro lo hizo antes o porque entró en un intento sin respuesta.
 * `blocked`: altas que dejarían a la persona dirigiendo alabanzas y adoraciones a la vez.
 */
export function computeTeamChanges(
  current: ServiceMember[],
  { base: { seen, unsure }, draft }: TeamEdit,
): { toRemove: ServiceMember[]; toAdd: TeamSlot[]; blocked: TeamSlot[]; done: TeamSlot[] } {
  const toRemove: ServiceMember[] = [];
  const wanted: TeamSlot[] = [];
  const done: TeamSlot[] = [];
  for (const role of Object.keys(ROLE_KEY) as MemberRole[]) {
    const before = seen[ROLE_KEY[role]];
    const after = draft[ROLE_KEY[role]];
    const doubtful = unsure.filter((s) => s.role === role).map((s) => s.profile_id);
    for (const profile_id of new Set([...before, ...after, ...doubtful])) {
      const keep = after.includes(profile_id);
      if (keep === before.includes(profile_id) && !doubtful.includes(profile_id)) continue;
      const slot = { profile_id, role };
      const row = current.find((m) => same(m, slot));
      if (row && !keep) toRemove.push(row);
      else if (!row && keep) wanted.push(slot);
      else done.push(slot);
    }
  }

  const toAdd: TeamSlot[] = [];
  const blocked: TeamSlot[] = [];
  const staying = current.filter((m) => !toRemove.includes(m));
  for (const slot of wanted) {
    const other = OTHER_DIRECTOR[slot.role];
    const clash = other && [...staying, ...toAdd].some((m) => same(m, { ...slot, role: other }));
    (clash ? blocked : toAdd).push(slot);
  }
  return { toRemove, toAdd, blocked, done };
}

const without = (list: TeamSlot[], slots: TeamSlot[]) => list.filter((a) => !slots.some((b) => same(a, b)));

/** Esos cambios ya están en la base: desde acá, volver a tocarlos es un cambio nuevo y no tocarlos es dejarlos en paz. */
function settle({ seen, unsure }: TeamBase, slots: TeamSlot[], draft: TeamDraft): TeamBase {
  const next = { ...seen };
  for (const { profile_id, role } of slots) {
    const key = ROLE_KEY[role];
    const others = next[key].filter((id) => id !== profile_id);
    next[key] = draft[key].includes(profile_id) ? [...others, profile_id] : others;
  }
  return { seen: next, unsure: without(unsure, slots) };
}

/** La base. Cada función falla (tira) si no se pudo; `remove` y `add` devuelven solo lo que cambiaron de verdad. */
export type TeamStore = {
  read: (signal: AbortSignal) => Promise<ServiceMember[]>;
  /** Quitar a quien ya no está no es un error. */
  remove: (members: ServiceMember[]) => Promise<{ id: string }[]>;
  /** Sumar a quien ya está no es un error. */
  add: (slots: TeamSlot[]) => Promise<TeamSlot[]>;
};

export type TeamSave = {
  /** `unread`: no se pudo leer el equipo y no se escribió nada. `incomplete`: falló al escribir y puede faltar algo. */
  state: 'saved' | 'incomplete' | 'unread';
  /** Lo que hizo este guardado, no lo que ya habían hecho otros: es lo que se avisa. */
  removed: ServiceMember[];
  added: TeamSlot[];
  blocked: TeamSlot[];
  /** Para el próximo intento desde la misma hoja. */
  base: TeamBase;
};

/** Lee el equipo, con el mismo tope que las demás lecturas. `null` si falló o tardó de más. */
async function readTeam(read: TeamStore['read']): Promise<ServiceMember[] | null> {
  const began = Date.now();
  const controller = new AbortController();
  let limit: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<null>((resolve) => {
    limit = setTimeout(() => {
      controller.abort();
      resolve(null);
    }, READ_LIMIT);
  });
  try {
    const team = await Promise.race([read(controller.signal), late]);
    // Con el teléfono dormido los temporizadores no corren: el tope se mira también al llegar la respuesta.
    return Date.now() - began > READ_LIMIT ? null : team;
  } catch {
    return null;
  } finally {
    clearTimeout(limit);
  }
}

/** Guarda lo que cambió esta persona sobre el equipo que hay ahora en la base, no sobre el que muestra la pantalla. */
export async function saveTeamChanges(edit: TeamEdit, store: TeamStore): Promise<TeamSave> {
  const result: TeamSave = { state: 'unread', removed: [], added: [], blocked: [], base: edit.base };
  const current = await readTeam(store.read);
  if (!current) return result;

  const { toRemove, toAdd, blocked, done } = computeTeamChanges(current, edit);
  result.blocked = blocked;
  result.base = settle(edit.base, done, edit.draft);

  /** Hasta que llega la respuesta no se sabe si entró: si se pierde, el próximo intento lo mira en la base. */
  async function send<T>(slots: TeamSlot[], write: () => Promise<T>): Promise<T> {
    const { seen, unsure } = result.base;
    const sent = slots.map(({ profile_id, role }) => ({ profile_id, role }));
    result.base = { seen, unsure: [...without(unsure, slots), ...sent] };
    const answer = await write();
    result.base = settle(result.base, slots, edit.draft);
    return answer;
  }

  try {
    if (toRemove.length > 0) {
      const gone = await send(toRemove, () => store.remove(toRemove));
      result.removed = toRemove.filter((m) => gone.some(({ id }) => id === m.id));
    }
    if (toAdd.length > 0) {
      const fresh = await send(toAdd, () => store.add(toAdd));
      result.added = toAdd.filter((s) => fresh.some((x) => same(x, s)));
    }
    result.state = 'saved';
  } catch {
    result.state = 'incomplete';
  }
  return result;
}

const DIRECTS: Partial<Record<MemberRole, string>> = {
  director_alabanzas: 'alabanzas',
  director_adoraciones: 'adoraciones',
};

/** Por qué no se sumó a alguien, para mostrar en la hoja. */
export function blockedText(blocked: TeamSlot[], nameOf: (profileId: string) => string | undefined): string {
  const lines = blocked.map(({ profile_id, role }) => {
    const other = OTHER_DIRECTOR[role] ?? role;
    return `No sumamos a ${nameOf(profile_id) ?? 'un miembro'} a ${DIRECTS[role]} porque ya dirige ${DIRECTS[other]}.`;
  });
  return [...lines, 'Lo demás quedó guardado.'].join(' ');
}
