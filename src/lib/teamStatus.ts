import type { Profile } from '../types/index.ts';
import type { Step } from './registration.ts';
import { addDays, toLocalDateKey } from './utils.ts';

/** Desde este día, a quien le falta algo no puede armar su lista. Lo decidió Misael. */
export const BLOCK_FROM = '2027-01-11';

/** El día en Argentina (UTC−3, sin cambio de hora), también en el servidor. */
export const localDay = (now: Date): string => new Date(now.getTime() - 3 * 3_600_000).toISOString().slice(0, 10);

/** El domingo que cierra la semana de ese día. */
export function sundayOf(day: string): string {
  const date = new Date(`${day}T12:00:00`);
  return toLocalDateKey(addDays(date, (7 - date.getDay()) % 7));
}

/** Lo que tiene que completar para poder armar su lista. Vacío: puede. */
export function blockedBy(profile: Pick<Profile, 'paused_at' | 'unlocked_until'>, steps: Step[], day: string): Step[] {
  if (day < BLOCK_FROM || profile.paused_at || (profile.unlocked_until && profile.unlocked_until >= day)) return [];
  // Una suscripción puede vencer sola: se recuerda, pero no bloquea.
  return steps.filter(({ done, lapsed }) => !done && !lapsed);
}

/** Cómo se nombra cada paso después de «le falta» y de «te falta», y en la lista de otra persona. */
export const NEEDS: Record<Step['id'], string> = { avisos: 'avisos', perfil: 'foto y tarea', voz: 'registro vocal', canciones: 'canciones' };
export const THEIRS: Record<Step['id'], string> = {
  avisos: 'Activar los avisos',
  perfil: 'Su foto y qué hace en el equipo',
  voz: 'Su registro vocal',
  canciones: 'Cantar sus canciones',
};
export const MY_NEEDS: Record<Step['id'], string> = {
  avisos: 'activar los avisos',
  perfil: 'tu foto y qué hacés en el equipo',
  voz: 'tu registro vocal',
  canciones: 'cantar tus canciones',
};

export const needsText = (steps: Step[], names: Record<Step['id'], string>) =>
  new Intl.ListFormat('es', { type: 'conjunction' }).format(steps.map(({ id }) => names[id]));

/** `name`: de quién es la lista; `null` si es de quien mira. */
export const blockedText = (steps: Step[], name: string | null): string =>
  name ? `${name} todavía no puede armar su lista. Le falta: ${needsText(steps, NEEDS)}.` : `Para armar tu lista te falta: ${needsText(steps, MY_NEEDS)}.`;

/** Para pegar en el grupo de WhatsApp: a quien no activó los avisos, la app no le puede avisar. */
export function teamMessage(day: string): string {
  return [
    'Hola, equipo. En Renuevo Music cada uno tiene una lista corta con lo que le falta completar.',
    '',
    '1. Abrí https://music.elrenuevo.ar/perfil y elegí tu nombre.',
    '2. Arriba de todo dice «Lo que te falta». Empezá por «Activá los avisos».',
    '3. Poné tu foto y qué hacés en el equipo.',
    '4. Si cantás o dirigís, medí tu registro vocal en un lugar sin ruido. Son 3 minutos.',
    '5. Si dirigís, cantá tus canciones. Son 2 minutos cada una.',
    '',
    'En cada paso, «¿Cómo se hace?» te explica qué tocar.',
    day < BLOCK_FROM
      ? 'Desde el lunes 11 de enero, para armar tu lista vas a necesitar tener todo completo.'
      : 'Para armar tu lista necesitás tener todo completo.',
  ].join('\n');
}
