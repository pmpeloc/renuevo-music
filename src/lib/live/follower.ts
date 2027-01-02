import type { Arrangement } from '../sing/arrange.ts';
import type { BandOptions } from '../sing/band.ts';
import { cuesOf, startOf, type Cue } from '../sing/video/timeline.ts';
import { createClock } from './clock.ts';
import type { LiveState } from './state.ts';

const TICK = 30;
/** Si hay que moverse más que esto, en segundos, es que saltaron a otro lugar. */
const JUMP = 0.4;

/** `onSeek`: saltó a otro lugar y lo pintado ya no vale. */
type Options = Pick<BandOptions, 'onStart' | 'onLine' | 'onSung' | 'onChord' | 'onCount' | 'onRest' | 'onEnd'> & { onSeek(): void };

/** Muestra la canción que suena en otro dispositivo, sin sonido. Avisa lo mismo que la banda del video. */
export function createFollower(o: Options, { grid, seconds }: { grid: number[]; seconds: number }, me: string, now = () => Date.now()) {
  const clock = createClock();
  let state: LiveState | null = null;
  let cues: Cue[] = [];
  let source: Arrangement | null = null;
  let next = 0;
  let last: number | null = null;
  let timer: ReturnType<typeof setInterval> | undefined;

  function show(cue: Cue, late: boolean) {
    const speed = state!.speed;
    if (cue.kind === 'line') o.onLine(cue.line);
    else if (cue.kind === 'sung') o.onSung?.(cue.line, cue.index, late ? 0 : cue.seconds / speed);
    else if (cue.kind === 'chord') o.onChord?.(cue.line, cue.index, late ? 0 : cue.seconds / speed);
    else if (cue.kind === 'rest') o.onRest(cue.bars);
    else o.onCount(cue.n);
  }

  /** Se acomoda en cualquier lugar de la canción: la línea de ahora, con lo que ya se cantó de ella pintado. */
  function seek(at: number) {
    o.onSeek();
    o.onCount(null);
    next = cues.findIndex(({ time }) => time > at);
    if (next < 0) next = cues.length;
    const from = cues.slice(0, next).findLastIndex(({ kind }) => kind === 'line');
    if (from < 0) o.onLine(0);
    else for (const cue of cues.slice(from, next)) if (cue.kind !== 'count') show(cue, true);
  }

  function tick() {
    if (!state?.playing) return;
    const at = clock.position(state, now());
    if (at > seconds + 0.3) return halt();
    if (last === null || Math.abs(at - last) > JUMP) seek(at);
    while (next < cues.length && cues[next].time <= at) show(cues[next++], false);
    last = at;
  }

  function halt() {
    clearInterval(timer);
    timer = undefined;
    last = null;
    o.onEnd();
  }

  return {
    /** Por qué segundo del video va. `null`: no suena. */
    position: () => last,
    follow(arrangement: Arrangement, given: LiveState) {
      clock.hear(given, now(), me);
      if (arrangement !== source) {
        source = arrangement;
        last = null;
        const { counts } = startOf(arrangement, grid, 0);
        cues = [...counts.map(({ time, n }): Cue => ({ kind: 'count', time, n })), ...cuesOf(arrangement, grid)].sort((a, b) => a.time - b.time);
      }
      const before = state;
      state = given;
      if (!given.playing) {
        if (timer) halt();
        return;
      }
      // El corte se anuncia con el lugar de donde sigue: si es otro, no espera a notarlo.
      if (before?.playing && given.speed !== before.speed) last = null;
      if (!timer) {
        timer = setInterval(tick, TICK);
        o.onStart();
      }
      tick();
    },
    close() {
      clearInterval(timer);
      timer = undefined;
      state = null;
    },
  };
}
