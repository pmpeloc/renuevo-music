import type { Notation } from './chords.ts';
import { settingChanged } from './settingsSync.ts';
import { PROFILE_KEY } from './utils.ts';

export type ViewPrefs = {
  /** `null`: según el ancho de la pantalla. */
  layout: 'list' | 'full' | null;
  listSize: number;
  /** `null`: la letra más grande con la que entra todo. */
  fullSize: number | null;
  content: 'both' | 'chords' | 'lyrics';
  notation: Notation;
  /** `simple`: sin séptimas, agregados ni bajos, para quien recién empieza. No cambia lo que suena. */
  chords: 'complete' | 'simple';
  /** Cómo se nombran las partes en el recorrido: «Coro» o C. */
  sections: 'full' | 'short';
  speed: number;
  /** Los acordes sobre la letra en Modo ensayo. Es aparte de `content`: esconderlos ahí no los esconde al tocar. */
  singChords: boolean;
  /** La letra en Modo ensayo, en px. Aparte de la de tocar: el celular se mira desde otra distancia. */
  singSize: number;
};

export const NOTATIONS = [
  ['american', 'C D E'],
  ['latin', 'Do Re Mi'],
  ['degrees', 'I II III'],
  ['numbers', '1 2 3'],
] as const;

export const VERSIONS = [
  ['complete', 'Completos'],
  ['simple', 'Simples'],
] as const;

export const SECTIONS = [
  ['full', 'Nombre completo'],
  ['short', 'Abreviatura'],
] as const;

export const VIEW_KEY = 'renuevo:vista';
export const DEFAULT_PREFS: ViewPrefs = {
  layout: null,
  listSize: 18,
  fullSize: null,
  content: 'both',
  notation: 'american',
  chords: 'complete',
  sections: 'full',
  speed: 3,
  singChords: true,
  singSize: 22,
};
export const SIZE_RANGE = { min: 12, max: 40 };
export const SPEED_RANGE = { min: 1, max: 10 };

type Range = { min: number; max: number };
type Storage = Pick<globalThis.Storage, 'getItem' | 'setItem'>;

const inRange = (value: unknown, { min, max }: Range): value is number =>
  Number.isInteger(value) && (value as number) >= min && (value as number) <= max;
const oneOf = <T extends string>(value: unknown, options: readonly T[]): value is T => options.includes(value as T);

/** Las de quien está usando el dispositivo. */
const keyOf = (storage: Storage) => {
  const profileId = storage.getItem(PROFILE_KEY);
  return profileId ? `${VIEW_KEY}:${profileId}` : VIEW_KEY;
};

/** Cómo lee esta persona; si todavía no eligió, lo que tenía el dispositivo. Lo dañado o de otra época vuelve a su valor inicial, campo por campo. */
export function loadPrefs(storage: Storage = localStorage): ViewPrefs {
  let saved: Partial<Record<keyof ViewPrefs, unknown>>;
  try {
    saved = Object(JSON.parse(storage.getItem(keyOf(storage)) ?? storage.getItem(VIEW_KEY) ?? '{}'));
  } catch {
    return DEFAULT_PREFS;
  }
  const { layout, listSize, fullSize, content, notation, chords, sections, speed, singChords, singSize } = saved;
  return {
    layout: oneOf(layout, ['list', 'full']) ? layout : DEFAULT_PREFS.layout,
    listSize: inRange(listSize, SIZE_RANGE) ? listSize : DEFAULT_PREFS.listSize,
    fullSize: inRange(fullSize, SIZE_RANGE) ? fullSize : DEFAULT_PREFS.fullSize,
    content: oneOf(content, ['both', 'chords', 'lyrics']) ? content : DEFAULT_PREFS.content,
    notation: oneOf(notation, ['american', 'latin', 'degrees', 'numbers']) ? notation : DEFAULT_PREFS.notation,
    chords: oneOf(chords, ['complete', 'simple']) ? chords : DEFAULT_PREFS.chords,
    sections: oneOf(sections, ['full', 'short']) ? sections : DEFAULT_PREFS.sections,
    speed: inRange(speed, SPEED_RANGE) ? speed : DEFAULT_PREFS.speed,
    singChords: typeof singChords === 'boolean' ? singChords : DEFAULT_PREFS.singChords,
    singSize: inRange(singSize, SIZE_RANGE) ? singSize : DEFAULT_PREFS.singSize,
  };
}

export function savePrefs(prefs: ViewPrefs, storage: Storage = localStorage): void {
  try {
    storage.setItem(keyOf(storage), JSON.stringify(prefs));
    settingChanged();
  } catch {
    // Sin lugar o en modo privado: vale hasta cerrar.
  }
}
