import type { SupabaseClient } from '@supabase/supabase-js';

type Storage = Pick<globalThis.Storage, 'getItem' | 'setItem'>;
type Json = Record<string, unknown>;
/** Cada ajuste con su nombre en la nube. */
type Settings = Record<string, Json | number>;
/** El tamaño de la letra depende de la pantalla: uno para el celular y otro para la compu y la tablet. */
export type ScreenSize = 'celular' | 'grande';

/** Alguien cambió un ajuste acá: hay que mandarlo. */
export const CHANGED = 'renuevo:ajuste';
/** Llegaron ajustes de otro dispositivo: las pantallas abiertas los vuelven a leer. */
export const ARRIVED = 'renuevo:ajustes-nuevos';
export const settingChanged = () => void globalThis.dispatchEvent?.(new Event(CHANGED));

const VIEW = 'renuevo:vista';
/** De la vista, lo que es de cada pantalla. */
const BY_SCREEN = ['layout', 'listSize', 'fullSize', 'singSize'];
/** Los que van enteros: nombre en la nube y dónde están acá. */
const WHOLE = { cantar: 'renuevo:cantar', banda: 'renuevo:banda' };
/** Los que tienen uno por canción: así dos dispositivos no se pisan. */
const EACH = { tono: 'renuevo:cantar-tono', 'capo-servicio': 'renuevo:capo-servicio' };

const isObject = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);

function read(storage: Storage, key: string): Json | null {
  try {
    const value: unknown = JSON.parse(storage.getItem(key) ?? 'null');
    return isObject(value) ? value : null;
  } catch {
    return null;
  }
}

/** Siempre igual para el mismo valor: la base devuelve los campos en otro orden. */
const print = (value: unknown): string =>
  JSON.stringify(value, (_, each: unknown) => (isObject(each) ? Object.fromEntries(Object.entries(each).sort(([a], [b]) => (a < b ? -1 : 1))) : each));

const split = (view: Json, own: boolean) => Object.fromEntries(Object.entries(view).filter(([field]) => BY_SCREEN.includes(field) === own));

/** Lo que esta persona eligió en este dispositivo. Lo que nunca tocó no está. */
export function collect(profileId: string, size: ScreenSize, storage: Storage): Settings {
  const found: Settings = {};
  const view = read(storage, `${VIEW}:${profileId}`) ?? read(storage, VIEW);
  if (view) {
    found.vista = split(view, false);
    found[`vista/${size}`] = split(view, true);
  }
  for (const [name, key] of Object.entries(WHOLE)) {
    const value = read(storage, `${key}:${profileId}`) ?? (name === 'cantar' ? read(storage, key) : null);
    if (value) found[name] = value;
  }
  for (const [name, key] of Object.entries(EACH))
    for (const [id, value] of Object.entries(Object(read(storage, key)?.[profileId]))) if (isObject(value) || typeof value === 'number') found[`${name}/${id}`] = value;
  return found;
}

function place(profileId: string, size: ScreenSize, storage: Storage, name: string, value: unknown) {
  const [kind, id] = name.split('/');
  if (kind === 'vista') {
    if (!isObject(value) || (id && id !== size)) return;
    storage.setItem(`${VIEW}:${profileId}`, JSON.stringify({ ...(read(storage, `${VIEW}:${profileId}`) ?? read(storage, VIEW)), ...split(value, Boolean(id)) }));
  } else if (kind in WHOLE && isObject(value)) storage.setItem(`${WHOLE[kind as keyof typeof WHOLE]}:${profileId}`, JSON.stringify(value));
  else if (kind in EACH && id && (isObject(value) || typeof value === 'number')) {
    const key = EACH[kind as keyof typeof EACH];
    const all = read(storage, key) ?? {};
    storage.setItem(key, JSON.stringify({ ...all, [profileId]: { ...Object(all[profileId]), [id]: value } }));
  }
}

type Tools = { client: Pick<SupabaseClient, 'from'>; storage?: Storage; size: ScreenSize };

/**
 * Empareja los ajustes de este dispositivo con los de la nube, uno por uno. Manda lo que cambió acá desde la última vez y trae lo demás.
 * La primera vez en un dispositivo gana la nube. Sin internet no hace nada: queda para la próxima. Dice si trajo algo.
 */
export async function syncSettings(profileId: string, { client, storage = localStorage, size }: Tools): Promise<boolean> {
  const { data, error } = await client.from('profile_settings').select('name, value').eq('profile_id', profileId);
  if (error || !data) return false;
  // Lo que había acá y en la nube la última vez que coincidieron.
  const key = `renuevo:nube:${profileId}`;
  const known = { ...read(storage, key) };
  let arrived = false;
  try {
    // Se lee después de la respuesta: pudo cambiar mientras tanto.
    const here = collect(profileId, size, storage);
    for (const { name, value } of data as { name: string; value: unknown }[]) {
      if (name.startsWith('vista/') && name !== `vista/${size}`) continue;
      const mine = name in here ? print(here[name]) : undefined;
      const theirs = print(value);
      const changedHere = mine !== undefined && known[name] !== undefined && mine !== known[name];
      if (mine !== theirs && changedHere) continue;
      if (mine !== theirs) {
        place(profileId, size, storage, name, value);
        arrived ||= known[name] !== theirs;
      }
      known[name] = theirs;
    }
    const send = Object.entries(collect(profileId, size, storage)).flatMap(([name, value]) => (print(value) === known[name] ? [] : [{ profile_id: profileId, name, value }]));
    if (send.length) {
      const { error } = await client.from('profile_settings').upsert(send);
      if (!error) for (const { name, value } of send) known[name] = print(value);
    }
    storage.setItem(key, JSON.stringify(known));
  } catch {
    // Sin lugar o en modo privado: vale hasta cerrar.
  }
  return arrived;
}
