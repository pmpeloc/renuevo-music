import type { LiveState } from './state.ts';

/** Cuántos avisos se recuerdan: los relojes de dos celulares se corren de a poco. */
const MEMORY = 40;

/**
 * A qué hora de acá pasó algo que se mandó con la hora de allá. Cada aviso tarda distinto: vale el que menos tardó. Si además se midió una
 * ida y vuelta, se sabe cuánto tarda de verdad.
 */
export function createClock() {
  let sender = '';
  let heard: number[] = [];
  let round: { time: number; offset: number } | null = null;
  return {
    /** `now`: la hora de acá al recibirlo, en milisegundos. `me`: quién pregunta. */
    hear({ from, sentAt, echo }: Pick<LiveState, 'from' | 'sentAt' | 'echo'>, now: number, me: string) {
      if (from !== sender) {
        sender = from;
        heard = [];
        round = null;
      }
      heard = [...heard.slice(1 - MEMORY), now - sentAt];
      if (echo?.to !== me || now < echo.t) return;
      const time = now - echo.t;
      // La última que no fue mucho peor: así también sigue a los relojes.
      if (!round || time < round.time * 1.5 + 20) round = { time, offset: now - time / 2 - sentAt };
    },
    /** Por qué segundo de la canción va ahora. */
    position({ at, speed, playing, sentAt }: Pick<LiveState, 'at' | 'speed' | 'playing' | 'sentAt'>, now: number): number {
      const offset = round?.offset ?? Math.min(...heard);
      return playing ? at + ((now - sentAt - offset) / 1000) * speed : at;
    },
  };
}
