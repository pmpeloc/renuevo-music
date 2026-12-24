import type { MusicalKey, ServiceType, Song } from '../../types/index.ts';
import { MUSICAL_KEYS } from '../../types/index.ts';
import { isMinor } from '../chords.ts';

/** Una canción de un servicio, como se lee de la base. */
export type SongRow = {
  key: MusicalKey | null;
  order_index: number;
  song: Song | null;
  service: { date: string; type: ServiceType } | null;
};
export type UpcomingSong = { song: Song; key: MusicalKey | null; date: string; type: ServiceType };

/** Desde hoy, en el orden en que se van a cantar. La que se repite queda una vez, con el tono del servicio más cercano. */
export function upcomingSongs(rows: SongRow[], todayKey: string): UpcomingSong[] {
  const known = new Set<string>();
  return rows
    .flatMap(({ key, order_index, song, service }) =>
      song && service && service.date >= todayKey ? [{ song, key, order_index, ...service }] : [],
    )
    .sort((a, b) => a.date.localeCompare(b.date) || a.type.localeCompare(b.type) || a.order_index - b.order_index)
    .filter(({ song }) => !known.has(song.id) && known.add(song.id))
    .map(({ song, key, date, type }) => ({ song, key, date, type }));
}

/** El primero que sirva. Un tono menor no sirve para una canción en mayor, ni al revés. */
export function openingKey(o: {
  /** El de la dirección. */
  asked: string | null;
  next: MusicalKey | null;
  last: MusicalKey | null;
  original: MusicalKey;
}): MusicalKey {
  const fits = (key: string | null): key is MusicalKey =>
    MUSICAL_KEYS.includes(key as MusicalKey) && isMinor(key as MusicalKey) === isMinor(o.original);
  return [o.asked, o.next, o.last].find(fits) ?? o.original;
}

/** El tempo de una canción a la que nadie le cargó el suyo. */
export const USUAL_BPM = 72;
/** Lo que mueven «Más lento» y «Más rápido», y hasta dónde llegan si el original no está más lejos. */
export const BPM_STEP = 3;
const SING_BPM = { min: 45, max: 112 };

/** Nunca saltea el original: así siempre se puede volver. */
export function nextBpm(bpm: number, original: number, by: number): number {
  const next = Math.max(Math.min(SING_BPM.min, original), Math.min(Math.max(SING_BPM.max, original), bpm + by));
  return (bpm - original) * (next - original) < 0 ? original : next;
}

const decimal = (bpm: number) => String(bpm).replace('.', ',');

/** `known`: el original está cargado; si no, es estimado. */
export function tempoText(bpm: number, original: number, known: boolean): string {
  const kind = known ? 'original' : 'estimado';
  return `${decimal(bpm)} BPM (${bpm === original ? kind : `${kind}: ${decimal(original)}`})`;
}
