import { MAX_CAPO } from './capo.ts';
import { settingChanged } from './settingsSync.ts';

const KEY = 'renuevo:capo-servicio';
type Storage = Pick<globalThis.Storage, 'getItem' | 'setItem'>;
/** Por `service_songs.id`. */
export type ServiceCapos = Record<string, number>;

/**
 * El capo de esta persona en las canciones que dirige otro, en este dispositivo. No se mezcla con el suyo de siempre:
 * el tono es el de quien dirige, y arranca sin capo.
 */
export function loadServiceCapos(profileId: string, storage: Storage = localStorage): ServiceCapos {
  try {
    const saved: Record<string, unknown> = Object(Object(JSON.parse(storage.getItem(KEY) ?? '{}'))[profileId]);
    return Object.fromEntries(
      Object.entries(saved).filter((entry): entry is [string, number] => Number.isInteger(entry[1]) && (entry[1] as number) >= 0 && (entry[1] as number) <= MAX_CAPO),
    );
  } catch {
    return {};
  }
}

export function setServiceCapo(profileId: string, itemId: string, capo: number, storage: Storage = localStorage): ServiceCapos {
  const capos = { ...loadServiceCapos(profileId, storage), [itemId]: capo };
  try {
    storage.setItem(KEY, JSON.stringify({ ...Object(JSON.parse(storage.getItem(KEY) ?? '{}')), [profileId]: capos }));
    settingChanged();
  } catch {
    // Sin lugar o en modo privado: vale hasta cerrar.
  }
  return capos;
}
