import type { Profile } from '../types/index.ts';
import type { Device, Notice } from './pushSend.ts';
import type { Step } from './registration.ts';
import type { WeekReminder } from './weekReminders.ts';

const TEXTS: Record<Step['id'], string> = {
  avisos: 'Te falta confirmar que te llegan los avisos. Es 1 minuto.',
  perfil: 'Te falta tu foto y qué hacés en el equipo. Es 1 minuto.',
  voz: 'Te falta tu registro vocal. Son 3 minutos, en un lugar sin ruido.',
  canciones: 'Te falta cantar tus canciones. Son 2 minutos cada una, en un lugar sin ruido.',
};

/** Lo que le dice el aviso diario. `null`: no le falta nada. */
export function reminderOf(steps: Step[]): Notice | null {
  const next = steps.find(({ done }) => !done);
  return next ? { title: 'Lo que te falta', body: TEXTS[next.id], url: '/perfil', tag: 'lo-que-te-falta' } : null;
}

/** El envío programado de Vercel manda la clave. Sin clave cargada no pasa nadie. */
export const isCron = (header: string | null, secret: string | undefined): boolean => Boolean(secret) && header === `Bearer ${secret}`;

type Person = Pick<Profile, 'id' | 'paused_at'>;
type Kind = WeekReminder['kind'] | 'pendientes';
type Deps<P extends Person> = {
  people(): Promise<P[]>;
  devices(): Promise<Device[]>;
  stepsFor(person: P): Promise<Step[]>;
  /** Lo que falta para armar los servicios de la semana. */
  week(everyone: P[]): Promise<WeekReminder[]>;
  /** Anota a quiénes se les va a mandar hoy, y devuelve solo a los que no estaban anotados. */
  claim(ids: string[], kind: Kind): Promise<string[]>;
  /** Devuelve a cuántos dispositivos salió. */
  send(to: Device[], notice: Notice): Promise<number>;
};

/** Los avisos del día: lo que falta para la semana y, a los demás, lo que les falta completar. Uno por persona como máximo. */
export async function remindPending<P extends Person>({ people, devices, stepsFor, week, claim, send }: Deps<P>) {
  const [everyone, all] = await Promise.all([people(), devices()]);
  const reachable = everyone.filter(({ id, paused_at }) => !paused_at && all.some(({ profile_id }) => profile_id === id));
  // Si no se puede leer la semana, lo demás sale igual.
  const [planned] = await Promise.allSettled([week(everyone)]);
  const ofWeek = planned.status === 'fulfilled' ? planned.value.filter(({ id }) => reachable.some((person) => person.id === id)) : [];
  const others = reachable.filter(({ id }) => !ofWeek.some((reminder) => reminder.id === id));
  const read = await Promise.allSettled(others.map(async (person) => ({ id: person.id, notice: reminderOf(await stepsFor(person)) })));
  const daily = read.flatMap((result) => (result.status === 'fulfilled' && result.value.notice ? [{ id: result.value.id, kind: 'pendientes' as const, notice: result.value.notice }] : []));

  const pending: { id: string; kind: Kind; notice: Notice }[] = [...ofWeek, ...daily];
  const due = (
    await Promise.all(
      [...new Set(pending.map(({ kind }) => kind))].map(async (kind) => {
        const mine = pending.filter((reminder) => reminder.kind === kind);
        const claimed = await claim(mine.map(({ id }) => id), kind);
        return mine.filter(({ id }) => claimed.includes(id));
      }),
    )
  ).flat();
  const sent = await Promise.all(due.map(({ id, notice }) => send(all.filter(({ profile_id }) => profile_id === id), notice)));
  return { people: due.length, sent: sent.reduce((sum, n) => sum + n, 0), failed: [planned, ...read].filter(({ status }) => status === 'rejected').length };
}
