import type { Mix } from './sound.ts';

export const MIX_KEY = 'renuevo:cantar';
export const DEFAULT_MIX: Mix = { pad: 6, click: 6, clickAlways: false };

type Storage = Pick<globalThis.Storage, 'getItem' | 'setItem'>;

const isLevel = (value: unknown): value is number => Number.isInteger(value) && (value as number) >= 0 && (value as number) <= 10;

/** Los volúmenes de este dispositivo. Lo dañado vuelve al de fábrica, campo por campo. */
export function loadMix(storage: Storage = localStorage): Mix {
  try {
    const { pad, click, clickAlways }: Partial<Record<keyof Mix, unknown>> = Object(JSON.parse(storage.getItem(MIX_KEY) ?? '{}'));
    return {
      pad: isLevel(pad) ? pad : DEFAULT_MIX.pad,
      click: isLevel(click) ? click : DEFAULT_MIX.click,
      clickAlways: clickAlways === true,
    };
  } catch {
    return DEFAULT_MIX;
  }
}

export function saveMix(mix: Mix, storage: Storage = localStorage): void {
  try {
    storage.setItem(MIX_KEY, JSON.stringify(mix));
  } catch {
    // Sin lugar o en modo privado: vale hasta cerrar.
  }
}
