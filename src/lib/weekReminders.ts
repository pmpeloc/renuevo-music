import type { Profile, Service, ServiceMember, ServiceSong, ServiceType } from '../types/index.ts';
import type { Notice } from './pushSend.ts';
import { isDirectorRole } from './serviceStatus.ts';
import { sundayOf } from './teamStatus.ts';
import { DAY_NAMES_LONG, addDays, toLocalDateKey } from './utils.ts';

/** El domingo de niños nunca tuvo quien dirija cargado. */
const WITH_DIRECTOR: ServiceType[] = ['jueves', 'sabado_adolescentes', 'sabado_jovenes', 'domingo_general'];
/** Cuántos días antes del servicio se le recuerda su lista a quien dirige. */
export const LIST_DAYS = 2;

export type PlannedService = Pick<Service, 'id' | 'date' | 'type'> & {
  service_members: Pick<ServiceMember, 'profile_id' | 'role'>[];
  service_songs: Pick<ServiceSong, 'profile_id'>[];
};
export type WeekReminder = { id: string; kind: 'directores' | 'lista'; notice: Notice };
type Person = Pick<Profile, 'id' | 'lead' | 'paused_at'>;

const dateOf = (day: string) => new Date(`${day}T12:00:00`);
/** Ej.: «el sábado 9». */
const theDay = (day: string) => `el ${DAY_NAMES_LONG[dateOf(day).getDay()].toLowerCase()} ${dateOf(day).getDate()}`;

/** Lo que falta para armar los servicios de la semana, y a quién recordárselo ese día. */
export function weekReminders(services: PlannedService[], people: Person[], day: string): WeekReminder[] {
  const active = people.filter(({ paused_at }) => !paused_at);
  const counted = services.filter(({ type }) => WITH_DIRECTOR.includes(type)).sort((a, b) => a.date.localeCompare(b.date));
  return [...(dateOf(day).getDay() === 1 ? missingDirectors(counted, active, day) : []), ...missingLists(counted, active, day)];
}

function missingDirectors(services: PlannedService[], people: Person[], day: string): WeekReminder[] {
  const open = services.filter(({ date, service_members }) => date >= day && date <= sundayOf(day) && !service_members.some(({ role }) => isDirectorRole(role)));
  if (!open.length) return [];
  const days = new Intl.ListFormat('es', { type: 'conjunction' }).format([...new Set(open.map(({ date }) => theDay(date)))]);
  const notice = {
    title: 'Falta quién dirige',
    body: `Esta semana falta definir quién dirige ${days}.`,
    url: open.length === 1 ? `/service/${open[0].id}` : '/home',
    tag: 'falta-quien-dirige',
  };
  return people.filter(({ lead }) => lead === 'cantantes').map(({ id }) => ({ id, kind: 'directores', notice }));
}

function missingLists(services: PlannedService[], people: Person[], day: string): WeekReminder[] {
  const date = toLocalDateKey(addDays(dateOf(day), LIST_DAYS));
  return people.flatMap(({ id }) => {
    const empty = services.find(
      (service) =>
        service.date === date &&
        service.service_members.some((member) => member.profile_id === id && isDirectorRole(member.role)) &&
        !service.service_songs.some((song) => song.profile_id === id),
    );
    if (!empty) return [];
    const body = `Dirigís ${theDay(date)} y todavía no cargaste tus canciones.`;
    return [{ id, kind: 'lista' as const, notice: { title: 'Falta tu lista', body, url: `/service/${empty.id}`, tag: 'falta-tu-lista' } }];
  });
}
