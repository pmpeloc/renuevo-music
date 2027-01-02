import type { MusicalKey } from '../../../types/index.ts';
import { interval } from '../../chords.ts';
import { audioSession } from '../../voice/player.ts';
import type { Arrangement } from '../arrange.ts';
import type { Band, BandOptions, BandState } from '../band.ts';
import { openRemote as openWorker, type Remote } from '../engine/remote.ts';
import type { Beat, Levels, VideoEvent } from './engine.ts';
import type { Track } from './store.ts';
import { beatsIn, cuesOf, startOf, type Cue } from './timeline.ts';

export type VideoBand = Pick<Band, 'play' | 'update' | 'stop' | 'close'> & {
  levels(next: Levels): void;
  /** Por qué segundo del video va lo que se está escuchando, y a qué velocidad. `null`: no suena. */
  position(): { at: number; speed: number } | null;
};
/** `onWait`: se quedó sin canción bajada y espera. Cuando sigue, vuelve `onStart`. */
type Options = Omit<BandOptions, 'onPercussion' | 'onPercussionLoad'> & { onWait?(): void };

export type VideoOrder =
  | { type: 'open'; url: string; name: string; size: number }
  /** Avisar cuando ya esté bajado ese rato. */
  | { type: 'need'; id: number; at: number; span: number }
  | { type: 'video'; event: VideoEvent };
export type VideoNotice = { notice: 'has'; id: number } | { notice: 'failed' } /** Este hilo no sirve: hay que abrir otro. */ | { notice: 'broken' } | { notice: 'starved' };

/** El decodificador trabaja siempre a esta velocidad: así no hay que convertir nada. */
const RATE = 48000;
const TICK = 30;
const RESERVE = 0.25;
const PATIENCE = 3000;
const QUICK = 0.1;
const GENTLE = 0.48;
/** Lo que se espera a tener bajado, en segundos de canción: para empezar, y para seguir después de quedarse sin nada. */
const FIRST = 3;
const AGAIN = 6;
/** Hasta que sale lo primero: el motor junta reserva. */
const OPENING = 0.25;
/** La salida tarda un poco en abrir el volumen: sin esto, el primer golpe de la cuenta casi no se oye. */
const RISE = 0.08;
/** Lo que ya está calculado no cambia (`CUSHION`, y un poco más). */
const SETTLED = 0.65;
const ENOUGH = 10;

/** Cuántos semitonos hay que mover la grabación, por el lado más corto. */
export function stepsTo(from: MusicalKey, to: MusicalKey): number {
  const up = ((interval(from, to) % 12) + 12) % 12;
  return up > 6 ? up - 12 : up;
}

type Anchor = { time: number; at: number; speed: number };
type Output = Awaited<ReturnType<Remote['attach']>>;
type Stage = { context: AudioContext; output: Output | null };
type Song = { arrangement: Arrangement; original: number; beats: Beat[]; cues: Cue[]; next: number; anchors: Anchor[]; playing: boolean };

const waits = new WeakMap<Remote, Map<number, { done(): void; fail(error: Error): void }>>();
let asks = 0;

const DEPS = {
  openRemote: (): Remote => openWorker(() => new Worker(new URL('./video.worker.ts', import.meta.url), { type: 'module' })),
  makeContext: () => new AudioContext({ latencyHint: RESERVE, sampleRate: RATE }),
  ready(remote: Remote, at: number, span: number): Promise<void> {
    const id = ++asks;
    return new Promise((done, fail) => {
      if (!remote.alive) return fail(new Error('No se pudo abrir el sonido'));
      // Vale solo el último pedido.
      for (const { fail } of waits.get(remote)?.values() ?? []) fail(new Error('Se pidió otra cosa'));
      waits.set(remote, new Map());
      waits.get(remote)!.set(id, { done, fail });
      remote.send({ type: 'need', id, at, span });
    });
  },
};

/** La banda del video, con cada instrumento por separado. Se usa igual que la de `band.ts`. */
export function createVideoBand(o: Options, track: Track, levels: Levels, given: Partial<typeof DEPS> = {}): VideoBand {
  const deps = { ...DEPS, ...given };
  let closed = false;
  let turn = 0;
  let remote: Remote | null = null;
  let stage: Stage | null = null;
  let song: Song | null = null;
  let state: BandState;
  let timer: ReturnType<typeof setInterval> | undefined;
  let volumes = levels;

  const page = typeof document === 'undefined' ? null : document;
  const onHide = () => {
    if (page?.hidden) finish();
  };

  function connect(): Remote {
    if (remote?.alive) return remote;
    const opened = deps.openRemote();
    remote = opened;
    opened.onNotice = (data) => {
      const notice = data as VideoNotice;
      const waiting = waits.get(opened);
      if (notice.notice === 'has') {
        waiting?.get(notice.id)?.done();
        waiting?.delete(notice.id);
      } else if (notice.notice === 'failed' || notice.notice === 'broken') {
        if (notice.notice === 'broken') {
          opened.close();
          if (remote === opened) remote = null;
        }
        for (const { fail } of waiting?.values() ?? []) fail(new Error('No se pudo bajar'));
        waiting?.clear();
      } else void pause();
    };
    opened.onBroken = () => {
      for (const { fail } of waits.get(opened)?.values() ?? []) fail(new Error('Se cerró el sonido'));
      if (remote === opened) remote = null;
      if (song?.playing) finish();
    };
    opened.send({ type: 'open', url: track.url, name: track.name, size: track.size });
    opened.send({ type: 'video', event: { type: 'levels', levels: volumes } });
    return opened;
  }

  function open(): Stage {
    audioSession('playback');
    const context = deps.makeContext();
    context.onstatechange = () => {
      if (song?.playing && context.state !== 'running') finish();
    };
    page?.addEventListener('visibilitychange', onHide);
    return { context, output: null };
  }

  function silence(seconds: number): boolean {
    turn++;
    clearInterval(timer);
    const playing = Boolean(song?.playing);
    song = null;
    if (!playing || !stage?.output) return false;
    const { sampleRate, baseLatency } = stage.context;
    void stage.output.health().then(
      (health) => {
        if (health.seconds >= ENOUGH) o.onHealth?.({ ...health, sampleRate, baseLatency, percussion: false });
      },
      () => {},
    );
    stage.output.fade(seconds);
    return true;
  }

  function shut(seconds: number) {
    const faded = silence(seconds);
    if (!stage) return;
    const { context } = stage;
    stage = null;
    context.onstatechange = null;
    page?.removeEventListener('visibilitychange', onHide);
    audioSession('auto');
    setTimeout(() => void context.close().catch(() => {}), faded ? (seconds * 1.5 + (context.outputLatency || 0)) * 1000 : 0);
  }

  function finish() {
    if (!stage) return;
    shut(GENTLE);
    o.onEnd();
  }

  function fail(problem: 'load' | 'blocked') {
    shut(0);
    o.onProblem(problem);
  }

  const speedOf = ({ original }: Song) => state.bpm / original;
  const positionAt = ({ anchors }: Song, time: number) => {
    const { at, speed, time: from } = anchors.findLast((anchor) => anchor.time <= time) ?? anchors[0];
    return at + (time - from) * speed;
  };

  /** Desde `time` suena la canción desde `at`. */
  function place(song: Song, time: number, at: number) {
    const frame = Math.round(time * stage!.context.sampleRate);
    const speed = speedOf(song);
    song.anchors = [...song.anchors.filter((anchor) => anchor.time < time), { time, at, speed }];
    remote!.send({ type: 'video', event: { type: 'place', frame, at, steps: stepsTo(track.key, state.key), speed } });
  }

  function begin(song: Song, at: number) {
    const { context, output } = stage!;
    const start = context.currentTime + OPENING;
    song.anchors = [];
    output!.begin(start);
    remote!.send({ type: 'video', event: { type: 'beats', beats: song.beats } });
    place(song, start + RISE, at);
    output!.go();
    song.playing = true;
    timer = setInterval(tick, TICK);
    o.onStart();
  }

  function tick() {
    if (!song?.playing || !stage) return;
    const heard = stage.context.currentTime - (stage.context.outputLatency || 0);
    if (heard < song.anchors[0].time) return;
    const now = positionAt(song, heard);
    const speed = speedOf(song);
    while (song?.playing && song.next < song.cues.length && song.cues[song.next].time <= now) show(song.cues[song.next++], speed);
    if (song && now > track.seconds + 0.3) finish();
  }

  function show(cue: Cue, speed: number) {
    if (cue.kind === 'line') o.onLine(cue.line);
    else if (cue.kind === 'sung') o.onSung?.(cue.line, cue.index, cue.seconds / speed);
    else if (cue.kind === 'chord') o.onChord?.(cue.line, cue.index, cue.seconds / speed);
    else if (cue.kind === 'rest') o.onRest(cue.bars);
    else if (cue.kind === 'count') o.onCount(cue.n);
  }

  /** Se acabó lo bajado. Vuelve al último lugar que se escuchó: nunca sigue con los instrumentos corridos. */
  async function pause() {
    if (!song?.playing || !stage || !remote) return;
    const { context, output } = stage;
    const mine = turn;
    const at = Math.max(0, positionAt(song, context.currentTime - (context.outputLatency || 0)));
    song.playing = false;
    clearInterval(timer);
    output!.fade(QUICK);
    o.onWait?.();
    const worker = remote;
    // Sin internet espera lo que haga falta: la bajada vuelve a probar sola, y siempre se puede parar.
    for (let ready = false; !ready; ) {
      ready = await deps.ready(worker, at, AGAIN).then(() => true, () => false);
      if (mine !== turn) return;
      if (!ready && !worker.alive) return fail('load');
    }
    if (song) begin(song, at);
  }

  return {
    async play(arrangement, line, next, original) {
      silence(GENTLE);
      if (closed) return;
      const mine = turn;
      state = { ...next };
      try {
        stage ??= open();
      } catch {
        audioSession('auto');
        return fail('blocked');
      }
      const opened = stage;
      const { context } = opened;
      // Lo primero, todavía dentro del toque: después el navegador puede no dejarlo sonar.
      const resumed = Promise.race([context.resume(), new Promise((resolve) => setTimeout(resolve, PATIENCE))]).catch(() => {});
      const { at, counts } = startOf(arrangement, track.grid, line);
      const voice = counts.at(-1)?.time ?? at;
      const worker = connect();
      try {
        await deps.ready(worker, Math.max(0, at), FIRST);
      } catch {
        if (mine === turn) fail('load');
        return;
      }
      if (mine !== turn) return;
      try {
        if (!opened.output) {
          const output = await worker.attach(context);
          output.gain('music', 1, 0.001);
          opened.output = output;
        }
      } catch {
        if (mine === turn) fail('blocked');
        return;
      }
      await resumed;
      if (mine !== turn) return;
      if (context.state !== 'running') return fail('blocked');
      // Hasta que entra la voz solo se cuenta: lo de la línea de antes no se pinta.
      const cues = [
        ...counts.map(({ time, n }): Cue => ({ kind: 'count', time, n })),
        ...cuesOf(arrangement, track.grid).filter((cue) => cue.time >= voice - 1e-6 || (cue.time >= at && (cue.kind === 'chord' ? cue.line >= line : cue.kind === 'line' && cue.line === line))),
      ].sort((a, b) => a.time - b.time);
      song = { arrangement, original: original ?? next.bpm, beats: beatsIn(arrangement, track.grid, line), cues, next: 0, anchors: [], playing: false };
      o.onLine(line);
      begin(song, at);
    },
    update({ key, bpm }) {
      if (!state) return;
      const before = state;
      state = { ...state, ...(key && { key }), ...(bpm && { bpm }) };
      if (!song?.playing || !stage || (before.key === state.key && before.bpm === state.bpm)) return;
      const time = Math.max(stage.context.currentTime + SETTLED, song.anchors[0].time);
      place(song, time, positionAt(song, time));
    },
    levels(next) {
      volumes = next;
      remote?.send({ type: 'video', event: { type: 'levels', levels: next } });
    },
    position() {
      if (!song?.playing || !stage) return null;
      const heard = stage.context.currentTime - (stage.context.outputLatency || 0);
      const { speed } = song.anchors.findLast((anchor) => anchor.time <= heard) ?? song.anchors[0];
      return { at: positionAt(song, heard), speed };
    },
    stop: () => shut(QUICK),
    close() {
      closed = true;
      shut(QUICK);
      const old = remote;
      remote = null;
      // Deja que conteste cómo le fue antes de cerrarlo.
      if (old) setTimeout(() => old.close(), 500);
    },
  };
}
