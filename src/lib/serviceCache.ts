import type { ServiceMember, ServiceSong, SongChart } from '../types/index.ts';
import { mergeSongs } from './liveSongs.ts';

/** Lo que hace falta para tocar un servicio sin internet. Los capos ya se guardan aparte (`capo.ts`). */
export type Snapshot = {
  songs: ServiceSong[];
  members: Pick<ServiceMember, 'profile_id' | 'role'>[];
  /** El nombre de cada perfil, por id. */
  names: Record<string, string>;
  charts: SongChart[];
};
type Storage = Pick<globalThis.Storage, 'getItem' | 'setItem' | 'removeItem'>;

const LIST_KEY = 'renuevo:servicios'; // los ids, del más nuevo al más viejo
const SERVICE_KEY = 'renuevo:servicio:';
const KEPT = 8;

function parse(key: string, storage: Storage): unknown {
  try {
    return JSON.parse(storage.getItem(key) ?? 'null');
  } catch {
    return null;
  }
}

/** Lo último que se guardó de ese servicio. Puede ser viejo: nunca confirma un tono. */
export function readSnapshot(serviceId: string, storage: Storage = localStorage): Snapshot | null {
  const saved = parse(SERVICE_KEY + serviceId, storage) as Partial<Snapshot> | null;
  const whole =
    Array.isArray(saved?.songs) && Array.isArray(saved.members) && Array.isArray(saved.charts) && !!saved.names;
  return whole ? (saved as Snapshot) : null;
}

/** Guarda los últimos 8 servicios. Si no entra, borra el más viejo y prueba de nuevo. */
export function saveSnapshot(serviceId: string, snapshot: Snapshot, storage: Storage = localStorage): void {
  // Dos pantallas pueden guardar lo que leyeron en distinto momento: de cada canción queda la revisión más alta.
  const songs = mergeSongs(readSnapshot(serviceId, storage)?.songs ?? [], snapshot.songs, true);
  const value = JSON.stringify({ ...snapshot, songs });
  const list = parse(LIST_KEY, storage);
  const others = (Array.isArray(list) ? list : []).filter((id) => id !== serviceId);
  const dropOldest = () => storage.removeItem(SERVICE_KEY + others.pop());
  try {
    while (others.length >= KEPT) dropOldest();
    for (;;) {
      try {
        storage.setItem(LIST_KEY, JSON.stringify([serviceId, ...others]));
        storage.setItem(SERVICE_KEY + serviceId, value);
        return;
      } catch (error) {
        if (!others.length) throw error;
        dropOldest();
      }
    }
  } catch {
    // No entra ni solo, o en modo privado: se toca con conexión.
  }
}
