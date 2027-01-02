import type { Profile } from '../types/index.ts';
import type { Device, Notice } from './pushSend.ts';
import type { Step } from './registration.ts';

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
type Deps<P extends Person> = {
  people(): Promise<P[]>;
  devices(): Promise<Device[]>;
  stepsFor(person: P): Promise<Step[]>;
  /** Anota a quiénes se les va a mandar hoy, y devuelve solo a los que no estaban anotados. */
  claim(ids: string[]): Promise<string[]>;
  /** Devuelve a cuántos dispositivos salió. */
  send(to: Device[], notice: Notice): Promise<number>;
};

/** El aviso diario a quien tiene algo pendiente: uno por día como máximo. */
export async function remindPending<P extends Person>({ people, devices, stepsFor, claim, send }: Deps<P>) {
  const [everyone, all] = await Promise.all([people(), devices()]);
  const reachable = everyone.filter(({ id, paused_at }) => !paused_at && all.some(({ profile_id }) => profile_id === id));
  const read = await Promise.allSettled(reachable.map(async (person) => ({ id: person.id, notice: reminderOf(await stepsFor(person)) })));
  const pending = read.flatMap((result) => (result.status === 'fulfilled' && result.value.notice ? [{ id: result.value.id, notice: result.value.notice }] : []));
  const mine = new Set(pending.length ? await claim(pending.map(({ id }) => id)) : []);
  const due = pending.filter(({ id }) => mine.has(id));
  const sent = await Promise.all(due.map(({ id, notice }) => send(all.filter(({ profile_id }) => profile_id === id), notice)));
  return { people: due.length, sent: sent.reduce((sum, n) => sum + n, 0), failed: read.filter(({ status }) => status === 'rejected').length };
}
