import type { MusicalKey } from '../../types/index.ts';
import { settingChanged } from '../settingsSync.ts';

const KEY = 'renuevo:cantar-tono';
type Storage = Pick<globalThis.Storage, 'getItem' | 'setItem'>;
/** `from`: el tono en que abría la canción cuando se eligió este. */
type Chosen = { key: MusicalKey; from: MusicalKey };

function readAll(storage: Storage): Record<string, Record<string, Chosen>> {
  try {
    return Object(JSON.parse(storage.getItem(KEY) ?? '{}'));
  } catch {
    return {};
  }
}

/**
 * El tono que esta persona dejó puesto al cantar, o `opening`. Va con el capo, que también se recuerda:
 * sin esto, el capo elegido para un tono aparecía sobre otro. Si la canción ahora abre en otro tono
 * (se lo cambiaron en el servicio), vale el nuevo.
 */
export function rememberedKey(profileId: string, songId: string, opening: MusicalKey, storage: Storage = localStorage): MusicalKey {
  const chosen = Object(readAll(storage)[profileId])[songId] as Partial<Chosen> | undefined;
  return chosen?.from === opening && chosen.key ? chosen.key : opening;
}

export function rememberKey(profileId: string, songId: string, chosen: Chosen, storage: Storage = localStorage): void {
  try {
    const all = readAll(storage);
    storage.setItem(KEY, JSON.stringify({ ...all, [profileId]: { ...Object(all[profileId]), [songId]: chosen } }));
    settingChanged();
  } catch {
    // Sin lugar o en modo privado: vale hasta cerrar.
  }
}
