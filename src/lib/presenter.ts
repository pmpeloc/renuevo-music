import { hasWords, parseChart } from './chart.ts';
import { songsInOrder } from './serviceOrder.ts';
import { SERVICE_LABELS, type ServiceMember, type ServiceSong, type ServiceType } from '../types/index.ts';

/** Lo que entra cómodo en una diapositiva, entre los dos renglones. */
const SLIDE_LENGTH = 60;
const DAYS_AHEAD = 7;

type PresenterSong = Pick<ServiceSong, 'id' | 'song_id' | 'profile_id' | 'order_index'> & { song: { title: string } | null };
type PresenterMember = Pick<ServiceMember, 'profile_id' | 'role'> & { created_at?: string };
export type PresenterRow = {
  id: string;
  date: string;
  type: ServiceType;
  service_members: PresenterMember[];
  service_songs: PresenterSong[];
};

/**
 * La letra para proyectar: sin acordes ni nombres de parte. En Renuevo Presenter un renglón en blanco abre otra
 * diapositiva; van de a dos renglones, o uno solo si es largo. Una parte igual a otra anterior no se repite.
 */
export function slideLyrics(body: string): string {
  const seen = new Set<string>();
  const slides: string[] = [];
  for (const { lines } of parseChart(body).chart.sections) {
    const part: string[] = [];
    let previous: string | null = null;
    for (const line of lines) {
      const text = line.map((segment) => segment.text).join('').replace(/\s+/g, ' ').trim();
      if (!text) previous = null; // el renglón en blanco del cifrado también separa
      if (!hasWords(line)) continue;
      if (previous !== null && previous.length + text.length <= SLIDE_LENGTH) {
        part[part.length - 1] = `${previous}\n${text}`;
        previous = null;
      } else {
        part.push(text);
        previous = text;
      }
    }
    const whole = part.join('\n').toLowerCase();
    if (!whole || seen.has(whole)) continue;
    seen.add(whole);
    slides.push(...part);
  }
  return slides.join('\n\n');
}

/** Hoy y los 7 días siguientes, con la fecha de Argentina. */
export function presenterRange(now: Date): { from: string; to: string } {
  const day = (date: Date) => date.toLocaleDateString('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' });
  return { from: day(now), to: day(new Date(now.getTime() + DAYS_AHEAD * 86_400_000)) };
}

/** Los servicios como los lee Renuevo Presenter. El contrato está en docs/architecture.md: no cambiarlo de un solo lado. */
export function presenterServices(rows: PresenterRow[], charts: Map<string, string>) {
  return rows.map(({ id, date, type, service_members, service_songs }) => ({
    id,
    date,
    type,
    name: SERVICE_LABELS[type],
    songs: songsInOrder(service_songs, service_members, null)
      .filter((item) => item.song)
      .map((item) => ({
        itemId: item.id,
        songId: item.song_id,
        title: item.song!.title.trim(),
        lyrics: slideLyrics(charts.get(item.song_id) ?? ''),
      })),
  }));
}
