import { settingChanged } from '../settingsSync.ts';
import type { Mix } from './sound.ts';

export const MIX_KEY = 'renuevo:cantar';
export const DEFAULT_MIX: Mix = { pad: 6, click: 6, clickStart: true, clickAlways: false, cajon: false, shaker: false, percussion: 6, reverb: 'soft' };

const USUAL = 6;
const CLICK_LEVEL = 0.42;

/** De un volumen de 0 a 10, por cuánto se multiplica. */
export const level = (value: number) => (value / USUAL) ** 1.6;

/** El metrónomo, en la cuenta del inicio y en el resto de la canción. */
export function clickLevels({ click, clickStart, clickAlways }: Mix): { start: number; always: number } {
  const loud = level(click) * CLICK_LEVEL;
  return { start: clickStart ? loud : 0, always: clickAlways ? loud : 0 };
}

type Storage = Pick<globalThis.Storage, 'getItem' | 'setItem'>;

const isLevel = (value: unknown): value is number => Number.isInteger(value) && (value as number) >= 0 && (value as number) <= 10;

const keyOf = (profileId: string) => `${MIX_KEY}:${profileId}`;

/** El sonido que eligió esta persona, para todas las canciones; si todavía no eligió, el que tenía este dispositivo. Lo dañado vuelve al de fábrica, campo por campo. */
export function loadMix(profileId: string, storage: Storage = localStorage): Mix {
  try {
    const { pad, click, clickStart, clickAlways, cajon, shaker, percussion, reverb }: Partial<Record<keyof Mix, unknown>> = Object(JSON.parse(storage.getItem(keyOf(profileId)) ?? storage.getItem(MIX_KEY) ?? '{}'));
    return {
      pad: isLevel(pad) ? pad : DEFAULT_MIX.pad,
      click: isLevel(click) ? click : DEFAULT_MIX.click,
      clickStart: clickStart !== false,
      clickAlways: clickAlways === true,
      cajon: cajon === true,
      shaker: shaker === true,
      percussion: isLevel(percussion) ? percussion : DEFAULT_MIX.percussion,
      reverb: reverb === 'off' || reverb === 'more' ? reverb : 'soft',
    };
  } catch {
    return DEFAULT_MIX;
  }
}

export function saveMix(profileId: string, mix: Mix, storage: Storage = localStorage): void {
  try {
    storage.setItem(keyOf(profileId), JSON.stringify(mix));
    settingChanged();
  } catch {
    // Sin lugar o en modo privado: vale hasta cerrar.
  }
}
