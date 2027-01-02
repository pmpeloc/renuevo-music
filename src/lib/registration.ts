import type { MemberRole, Profile } from '../types/index.ts';
import { isDirectorRole } from './serviceStatus.ts';

/** Una canción que dirigió. */
export type DirectedSong = {
  id: string;
  title: string;
  /** En cuántas listas suyas estuvo. */
  times: number;
  /** Tiene acordes y letra suficientes para cantarla en la app. */
  singable: boolean;
  /** Ya la cantó en «Registro vocal» y salió un tono. */
  sung: boolean;
  /** La app no quedó segura del tono: no le ofrece guardar la melodía. */
  unsure: boolean;
  /** Ya hay una melodía guardada, suya o de otra persona. */
  melody: boolean;
};

export type Facts = {
  profile: Pick<Profile, 'photo_url' | 'instrument' | 'duties' | 'voice_low' | 'voice_high' | 'push_confirmed_at' | 'no_push_at'>;
  /** Hay un celular o una computadora con los avisos de esta persona. */
  subscribed: boolean;
  /** Los roles que tuvo en los últimos `ROLE_DAYS` días o va a tener. */
  roles: MemberRole[];
  songs: DirectedSong[];
};

/** `melody`: la cantó y falta guardar la melodía. */
export type SongTask = { id: string; title: string; state: 'todo' | 'melody' | 'done' };

export type Step = {
  id: 'avisos' | 'perfil' | 'voz' | 'canciones';
  done: boolean;
  /** Los avisos le llegaban y dejaron de llegarle. */
  lapsed?: true;
  missing?: ('foto' | 'tarea' | 'instrumento')[];
  songs?: SongTask[];
  count?: [done: number, of: number];
};

export const SONGS_NEEDED = 3;
export const ROLE_DAYS = 90;

/** Dirige o está en el coro. También cuenta el servicio: nadie se saca una tarea destildando una opción. */
export const singsIn = (duties: string[] | null | undefined, roles: MemberRole[]): boolean =>
  Boolean(duties?.includes('dirijo') || duties?.includes('coro')) || roles.some((role) => isDirectorRole(role) || role === 'coro');

/** Qué le toca completar a esa persona y qué le falta, en orden. */
export function stepsOf({ profile, subscribed, roles, songs }: Facts): Step[] {
  const duties = profile.duties ?? [];
  const directs = duties.includes('dirijo') || roles.some(isDirectorRole);

  const steps: Step[] = [pushStep(profile, subscribed), profileStep(profile, duties)];
  if (singsIn(duties, roles)) steps.push({ id: 'voz', done: Boolean(profile.voice_low && profile.voice_high) });
  const step = directs && songsStep(songs);
  if (step) steps.push(step);
  return steps;
}

function pushStep(profile: Facts['profile'], subscribed: boolean): Step {
  if (profile.no_push_at || (subscribed && profile.push_confirmed_at)) return { id: 'avisos', done: true };
  return { id: 'avisos', done: false, ...(profile.push_confirmed_at ? { lapsed: true as const } : {}) };
}

function profileStep(profile: Facts['profile'], duties: string[]): Step {
  const missing: Step['missing'] = [];
  if (!profile.photo_url) missing.push('foto');
  if (!duties.length) missing.push('tarea');
  if (duties.includes('instrumento') && !profile.instrument) missing.push('instrumento');
  return { id: 'perfil', done: !missing.length, missing };
}

function songsStep(songs: DirectedSong[]): Step | null {
  const tasks = songs
    .filter((song) => song.singable)
    .map((song) => ({ ...song, state: stateOf(song) }))
    .sort((a, b) => Number(b.state === 'done') - Number(a.state === 'done') || b.times - a.times || a.title.localeCompare(b.title, 'es'));
  const of = Math.min(SONGS_NEEDED, tasks.length);
  if (!of) return null;
  const shown = tasks.slice(0, of).map(({ id, title, state }) => ({ id, title, state }));
  const done = shown.filter(({ state }) => state === 'done').length;
  return { id: 'canciones', done: done === of, songs: shown, count: [done, of] };
}

function stateOf({ sung, melody, unsure }: DirectedSong): SongTask['state'] {
  if (!sung) return 'todo';
  return melody || unsure ? 'done' : 'melody';
}
