import type { Levels } from './engine.ts';
import { STEM_NAMES, type StemName } from './file.ts';

/** Con qué se ensaya y cómo suena cada instrumento del video. `level`: de 0 a 10. */
export type Choice = { source: 'video' | 'piano'; stems: Record<StemName, { on: boolean; level: number }> };

const KEY = 'renuevo:banda';
const USUAL = 7;
/** Una grabación terminada llega al tope: así no la aprieta el limitador de la salida. */
const ROOM = 0.6;
export const DEFAULT_CHOICE: Choice = {
  source: 'video',
  stems: Object.fromEntries(STEM_NAMES.map((name) => [name, { on: true, level: USUAL }])) as Choice['stems'],
};

type Storage = Pick<globalThis.Storage, 'getItem' | 'setItem'>;
const isLevel = (value: unknown): value is number => Number.isInteger(value) && (value as number) >= 0 && (value as number) <= 10;

/** Lo que eligió esta persona, para todas las canciones. Lo dañado vuelve al de fábrica, campo por campo. */
export function loadChoice(profileId: string, storage: Storage = localStorage): Choice {
  try {
    const { source, stems } = Object(JSON.parse(storage.getItem(`${KEY}:${profileId}`) ?? '{}'));
    return {
      source: source === 'piano' ? 'piano' : 'video',
      stems: Object.fromEntries(
        STEM_NAMES.map((name) => {
          const { on, level } = Object(Object(stems)[name]);
          return [name, { on: on !== false, level: isLevel(level) ? level : USUAL }];
        }),
      ) as Choice['stems'],
    };
  } catch {
    return DEFAULT_CHOICE;
  }
}

export function saveChoice(profileId: string, choice: Choice, storage: Storage = localStorage): void {
  try {
    storage.setItem(`${KEY}:${profileId}`, JSON.stringify(choice));
  } catch {
    // Sin lugar o en modo privado: vale hasta cerrar.
  }
}

/** Por cuánto se multiplica cada pista. */
export const levelsOf = ({ stems }: Choice): Levels =>
  Object.fromEntries(STEM_NAMES.map((name) => [name, stems[name].on ? ROOM * (stems[name].level / USUAL) ** 1.6 : 0])) as Levels;
