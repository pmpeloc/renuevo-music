import { settingChanged } from '../../settingsSync.ts';
import { clickLevels, DEFAULT_MIX } from '../mix.ts';
import type { Mix } from '../sound.ts';
import type { Levels, Side } from './engine.ts';
import { STEM_NAMES, type StemName } from './file.ts';

/** Lo que puede salir por un lado solo. */
export type Outlet = StemName | 'click';
/** Con qué se ensaya, cómo suena cada instrumento del video y por dónde sale. `level`: de 0 a 10. */
export type Choice = { source: 'video' | 'piano'; stems: Record<StemName, { on: boolean; level: number }>; sides: Record<Outlet, Side> };

const KEY = 'renuevo:banda';
const USUAL = 7;
/** Una grabación terminada llega al tope: así no la aprieta el limitador de la salida. */
const ROOM = 0.6;
export const DEFAULT_CHOICE: Choice = {
  source: 'video',
  stems: Object.fromEntries(STEM_NAMES.map((name) => [name, { on: true, level: USUAL }])) as Choice['stems'],
  // Pedido de Misael: las guías en un oído y la banda en el otro.
  sides: { voz: 'left', bateria: 'right', bajo: 'right', guitarra: 'right', teclado: 'right', otros: 'right', click: 'left' },
};

type Storage = Pick<globalThis.Storage, 'getItem' | 'setItem'>;
const SIDES: unknown[] = ['left', 'both', 'right'] satisfies Side[];
const isLevel = (value: unknown): value is number => Number.isInteger(value) && (value as number) >= 0 && (value as number) <= 10;

/** Lo que eligió esta persona, para todas las canciones. Lo dañado vuelve al de fábrica, campo por campo. */
export function loadChoice(profileId: string, storage: Storage = localStorage): Choice {
  try {
    const { source, stems, sides } = Object(JSON.parse(storage.getItem(`${KEY}:${profileId}`) ?? '{}'));
    return {
      source: source === 'piano' ? 'piano' : 'video',
      stems: Object.fromEntries(
        STEM_NAMES.map((name) => {
          const { on, level } = Object(Object(stems)[name]);
          return [name, { on: on !== false, level: isLevel(level) ? level : USUAL }];
        }),
      ) as Choice['stems'],
      sides: Object.fromEntries(Object.entries(DEFAULT_CHOICE.sides).map(([name, usual]) => [name, SIDES.includes(Object(sides)[name]) ? Object(sides)[name] : usual])) as Choice['sides'],
    };
  } catch {
    return DEFAULT_CHOICE;
  }
}

export function saveChoice(profileId: string, choice: Choice, storage: Storage = localStorage): void {
  try {
    storage.setItem(`${KEY}:${profileId}`, JSON.stringify(choice));
    settingChanged();
  } catch {
    // Sin lugar o en modo privado: vale hasta cerrar.
  }
}

/** Lo que recibe el motor. El metrónomo es el mismo que se elige para el teclado. */
export const levelsOf = ({ stems, sides }: Choice, mix: Mix = DEFAULT_MIX): Levels => ({
  ...(Object.fromEntries(STEM_NAMES.map((name) => [name, stems[name].on ? ROOM * (stems[name].level / USUAL) ** 1.6 : 0])) as Record<StemName, number>),
  sides,
  click: clickLevels(mix),
});
