import type { MusicalKey } from '../../types/index.ts';
import { interval } from '../chords.ts';
import { audioSession } from '../voice/player.ts';
import { USUAL_BEATS, barOf, entrance, restsOf, startAt, type Arrangement, type Bar } from './arrange.ts';
import { createSound, loadOrgan, loadSamples, type Mix, type Samples, type Sound } from './sound.ts';
import { voicing } from './voicing.ts';

export type { Mix } from './sound.ts';
export type BandState = { key: MusicalKey; bpm: number; mix: Mix };
/** `listen`: escuchar el tono, antes de la cuenta. `null`: ya se canta. */
export type Count = 3 | 2 | 1 | 'listen' | null;

export type BandOptions = {
  /** La línea que toca, medio pulso antes de que entre. La primera, apenas empieza a sonar. */
  onLine(line: number): void;
  /** Empieza a cantarse una sílaba de esa línea, y cuántos segundos dura. Solo si se midió en la grabación. */
  onSung?(line: number, index: number, seconds: number): void;
  onCount(n: Count): void;
  /** En una parte sin letra, los compases que le quedan. */
  onRest(bars: number): void;
  /** Ya se escucha: hasta acá se estaba preparando. */
  onStart(): void;
  /** Dejó de sonar sin que se lo pidieran: terminó, se escondió la página o entró una llamada. */
  onEnd(): void;
  /** No llegó a sonar. `load`: no se pudo bajar el piano. `blocked`: el navegador no lo dejó. */
  onProblem(problem: 'load' | 'blocked'): void;
};

export type Band = {
  /** Corta lo anterior y empieza desde una línea: la 0 es el comienzo, con su introducción. Llamarlo desde un toque. Termina cuando ya suena. */
  play(arrangement: Arrangement, line: number, state: BandState): Promise<void>;
  /** El tono y el tempo cambian en el compás siguiente; los volúmenes, al instante. */
  update(change: Partial<BandState>): void;
  stop(): void;
  /** Corta todo. Después de esto ya no suena más nada. */
  close(): void;
};

/** Cada cuánto se fija qué sigue, y con cuánta anticipación se programa cada compás. */
const TICK = 30;
const AHEAD = 0.6;
/**
 * El sonido ya hecho que se guarda por delante, en segundos: si el celular se distrae menos que eso, no se corta. Chrome da hasta
 * 0,17. Con 'playback' daba 0,02 y al empezar se cortaba.
 */
const RESERVE = 0.25;
/** Lo que se espera a que el navegador conteste si deja sonar. */
const PATIENCE = 3000;
/** Lo que tarda en apagarse cuando paran, y cuando termina o se pasa a otra línea. */
const QUICK = 0.1;
const GENTLE = 0.48;
/** Al pasar a otra línea, el silencio entre una y otra. */
const BREATH = 0.65;
/** Lo que se deja sonar el último acorde. */
const RING = 2.2;
/** Cuánto antes se corre la marca, en pulsos. */
const LOOK = 0.5;

/** Lo que toca el piano después de atacar el acorde: pulso, duración, fuerza y qué notas. */
type Figure = [beat: number, length: number, strength: number, notes: number[]];

/** El sonido abierto. Hay uno por vez, y se cierra al dejar de sonar: si no, en iPhone el micrófono le cambia la salida. */
type Stage = { context: AudioContext; sound: Sound | null };

type Song = {
  arrangement: Arrangement;
  /** El próximo compás, cuándo empieza y cuántos pulsos se le saltean. */
  bar: number;
  time: number;
  skip: number;
  /** Pulsos desde el comienzo de la canción, para el acento, y desde que empezó a sonar, para la cuenta. */
  beat: number;
  played: number;
  lead: number;
  /** Dónde va en el arreglo, en pulsos, y sus partes sin letra. */
  position: number;
  rests: ReturnType<typeof restsOf>;
  /** La última línea avisada o por avisar. */
  line: number;
  voices: number[] | null;
  /** Las teclas del órgano que siguen apretadas: hasta cuándo, y cómo soltarlas. `tuning`: el tono y el tempo con que se apretaron. */
  held: Map<number, { until: number; release(at: number): void }>;
  tuning: string;
  cues: { time: number; run(): void }[];
};

export function createBand(o: BandOptions): Band {
  let closed = false;
  /** Cambia con cada `play` y cada corte: el que esperaba al piano sabe que ya no le toca. */
  let turn = 0;
  let state: BandState;
  let stage: Stage | null = null;
  let song: Song | null = null;
  let timer: ReturnType<typeof setInterval> | undefined;
  let samples: Promise<Samples> | null = null;

  const onHide = () => {
    if (document.hidden) finish();
  };

  function open(): Stage {
    audioSession('playback');
    const context = new AudioContext({ latencyHint: RESERVE });
    // Una llamada o el bloqueo del celular lo cortan sin avisar.
    context.onstatechange = () => {
      if (song && context.state !== 'running') finish();
    };
    document.addEventListener('visibilitychange', onHide);
    return { context, sound: null };
  }

  /** Deja de tocar, con el sonido todavía abierto. Dice si estaba sonando. */
  function silence(seconds: number): boolean {
    turn++;
    clearInterval(timer);
    const playing = song !== null;
    song = null;
    if (playing) stage?.sound?.fade(seconds);
    return playing;
  }

  function shut(seconds: number) {
    const faded = silence(seconds);
    if (!stage) return;
    const { context } = stage;
    stage = null;
    context.onstatechange = null;
    document.removeEventListener('visibilitychange', onHide);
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

  function load(): Promise<Samples> {
    samples ??= loadSamples().catch((error) => {
      samples = null; // la próxima vez se intenta de nuevo
      throw error;
    });
    return samples;
  }

  function tick() {
    if (!song || !stage?.sound) return;
    const { context, sound } = stage;
    const { bars } = song.arrangement;
    while (song.bar < bars.length && song.time < context.currentTime + AHEAD) playBar(song, sound);
    // Lo que se está escuchando ahora: la reserva todavía no salió.
    const heard = context.currentTime - (context.outputLatency || 0);
    song.cues.sort((a, b) => a.time - b.time);
    while (song?.cues.length && song.cues[0].time <= heard) song.cues.shift()!.run();
    if (song && song.bar >= bars.length && heard > song.time + RING) finish();
  }

  /** Programa el compás que sigue. */
  function playBar(song: Song, sound: Sound) {
    const { bars } = song.arrangement;
    const bar = bars[song.bar];
    const last = song.bar === bars.length - 1;
    const meter = barOf(song.arrangement);
    // En 6/8 el tempo se da en negras (82, y no 164) y el pulso es la corchea.
    const pulse = 60 / state.bpm / (meter === 6 ? 2 : 1);
    const tonic = interval('C', state.key);
    const start = song.time;
    if (bar.down && !song.skip) song.beat = bar.half ? meter / 2 : 0;
    const beats = bar.beats - song.skip;
    const length = beats * pulse;

    const { bass, upper } = voicing(bar.chord, tonic, song.voices);
    const [low, middle, high] = upper;
    song.voices = upper;

    const organ = song.arrangement.sound === 'organ';
    const play = organ ? sound.organ : sound.note;
    const drive = song.arrangement.feel === 'drive' && meter === 4;
    const riff = !last && !bar.quiet && bar.riff;
    // Una banda no tiene pad: acompaña la cuenta y los acordes largos. En un riff, un corte o acordes que corren, los embarraba.
    if (!drive || bar.quiet) sound.hold(tonic, start);
    else sound.release(start);
    if (!drive || bar.quiet || ((!riff || bar.over) && bar.beats >= USUAL_BEATS)) sound.pad([[bass + 12, 0.9], [low, 0.8], [middle, 0.8], [high, 0.8], [high + 12, 0.25]], start, length - 0.1);
    if (organ) sound.swell(bar.quiet ? [1, 1] : bar.rise ?? [1, 1], start, length);
    if (organ) holdChord(song, sound, tonic, bass, start, pulse, length);
    if (riff) {
      const root = voicing({ root: 0, steps: [0, 4, 7], bass: 0 }, tonic, null).bass;
      for (const [at, long, step, strength = 0.5] of riff) {
        const beat = at - song.skip;
        if (beat < 0) continue;
        play(root + step, start + beat * pulse, long * pulse, strength * (beat % 1 === 0 ? 1 : 0.8));
      }
    }
    if ((!riff || bar.over) && !bar.quiet && drive && !last && !organ) {
      // El bajo en corcheas, ligado, y la derecha sostiene el acorde y lo repite, más suave, cada dos pulsos.
      for (let i = 0; i < beats * 2; i++) play(bass, start + (i / 2) * pulse, 0.48 * pulse, i % 2 ? 0.34 : 0.5);
      for (let beat = 0; beat < beats; beat += 2) {
        const long = Math.min(2, beats - beat) * pulse - 0.03;
        upper.forEach((midi, i) => play(midi, start + beat * pulse + 0.004 + i * 0.008, long, beat ? 0.36 : 0.5));
      }
    }
    // En 6/8, dos grupos de tres: el segundo se apoya como el pulso 2 de un compás de cuatro.
    const six: Figure[] = [
      [1, 2, 0.2, [middle]],
      [2, 1, 0.24, [high]],
      [3, 2.8, 0.34, [fifth(bass, upper)]],
      [3, 2.8, 0.3, upper],
      [4, 1.5, 0.18, [middle]],
      [5, 0.95, 0.24, [high]],
    ];
    const figures: Figure[] = meter === 6 ? six : [
      [1, 2.6, 0.27, [high]],
      [1.5, 2.2, 0.2, [middle]],
      [2, 1.9, 0.34, [fifth(bass, upper)]],
      [2, 1.9, 0.32, upper],
      [3, 0.95, 0.26, [high]],
      [3.5, 0.5, 0.17, [middle]],
    ];
    // Con la banda pareja, el acorde se vuelve a marcar donde empieza cada compás; sin eso suena una vez, dure lo que dure.
    // Con más o menos fuerza cambia también el dibujo: suave, dos acordes por compás; fuerte, el acorde lleno en cada pulso.
    const half = meter / 2;
    const force = song.arrangement.feel === 'drive' ? 2 : bar.force ?? 2;
    const calm: Figure[] = [[half, half, 0.3, upper]];
    const full: Figure[] = [
      [half, half, 0.56, [bass]],
      ...Array.from({ length: meter - 1 }, (_, i): Figure => [i + 1, 1, i + 1 === half ? 0.5 : 0.3, upper]),
    ];
    const played = force === 1 ? calm : force === 3 ? full : figures;
    const push = force === 1 ? 0.7 : force === 3 ? 1.2 : 1;
    const strikes = [0];
    if (song.arrangement.feel === 'steady' && !last) for (let beat = meter - (song.beat % meter); beat < beats; beat += meter) strikes.push(beat);
    if (!organ && !bar.quiet && (!riff || bar.over) && (!drive || last)) strikes.forEach((from, n) => {
      const time = start + from * pulse;
      const room = (strikes[n + 1] ?? beats) - from;
      const rings = room * pulse;
      play(bass, time, rings - 0.05, 0.62 * push);
      play(bass + 12, time + 0.006, rings - 0.05, 0.34 * push);
      upper.forEach((midi, i) => play(midi, time + 0.01 + i * 0.013, rings - 0.1, 0.46 * push));
      for (const [beat, long, strength, notes] of last ? [] : played) {
        if (beat >= room) continue;
        notes.forEach((midi, i) => play(midi, time + beat * pulse + i * 0.012, Math.min(long, room - beat) * pulse, strength));
      }
    });

    for (let i = 0; i < beats; i++, song.beat++, song.played++) {
      const time = start + i * pulse;
      const left = song.lead - song.played;
      const cue = (n: Count) => song.cues.push({ time, run: () => o.onCount(n) });
      // Donde la banda deja sola a la batería, el metrónomo hace de batería.
      const alone = Boolean(riff) && !bar.over && bar.beats >= USUAL_BEATS && !(riff || []).some(([at]) => at > i + song.skip - 1 && at <= i + song.skip);
      // El último acorde queda sonando solo.
      if (left > 0 || !last) sound.click(time, song.beat % meter === 0 ? 'strong' : meter === 6 && song.beat % 3 === 0 ? 'half' : 'weak', left > 0 || alone);
      if (song.played === 0 && left > 3) cue('listen');
      if (left === 3 || left === 2 || left === 1) cue(left);
      if (left === 0 && song.lead > 0) cue(null);

      // Antes de que vuelva la voz también se cuenta. Mientras corre la del comienzo, esa alcanza.
      const now = song.position + song.skip + i;
      const rest = left > 0 ? undefined : song.rests.findLast(({ from, to }) => to !== null && now >= from && now <= to);
      if (!rest) continue;
      const wait = rest.to! - now;
      if (rest.sung && (wait === 3 || wait === 2 || wait === 1)) cue(wait);
      else if (rest.sung && wait === 0 && left < 0) cue(null);
      // Si la voz entra en medio de un compás, el pedazo no se cuenta; pero se avisa desde el comienzo.
      if (wait > 0 && (wait % meter === 0 || now === rest.from)) song.cues.push({ time, run: () => o.onRest(Math.max(1, Math.floor(wait / meter))) });
    }
    song.position += bar.beats;

    const look = meter === 6 ? 2 * LOOK : LOOK;
    for (const { line, index, beat, length } of bar.sung ?? []) {
      if (beat < song.skip) continue;
      song.cues.push({ time: start + (beat - song.skip) * pulse, run: () => o.onSung?.(line, index, length * pulse) });
    }
    mark(song, bar, start - song.skip * pulse, pulse, look);
    song.time += length;
    song.skip = 0;
    song.bar++;
    // Las que entran apenas empieza el compás que sigue se marcan durante este.
    const next = bars[song.bar];
    if (next) mark(song, { ...next, entries: next.entries.filter(({ beat }) => beat < look) }, song.time, pulse, look);
  }

  /**
   * El órgano no vuelve a marcar: aprieta el acorde y lo sostiene hasta el que sigue. Lo que tienen en común los dos no se
   * suelta.
   */
  function holdChord(song: Song, sound: Sound, tonic: number, bass: number, start: number, pulse: number, length: number) {
    const { bars } = song.arrangement;
    const bar = bars[song.bar];
    // Si cambió el tono o el tempo, lo que se dejó apretado ya no sirve.
    const tuning = `${tonic} ${pulse}`;
    if (song.tuning !== tuning) for (const { release } of song.held.values()) release(start);
    if (song.tuning !== tuning) song.held.clear();
    song.tuning = tuning;
    const holds = (at: Bar | undefined) => at && !at.quiet && (!at.riff || at.over);
    if (!holds(bar)) return;
    const strength = [0.38, 0.5, 0.66][(bar.force ?? 2) - 1];
    const keys = (low: number, voices: number[]) => new Set([low, low + 12, ...voices]);
    for (const midi of keys(bass, song.voices!)) {
      if ((song.held.get(midi)?.until ?? 0) > start + 0.01) continue;
      let until = start + length;
      let voices = song.voices!;
      for (let i = song.bar + 1; holds(bars[i]); i++) {
        const next = voicing(bars[i].chord, tonic, voices);
        voices = next.upper;
        if (!keys(next.bass, voices).has(midi)) break;
        until += bars[i].beats * pulse;
      }
      song.held.set(midi, { until, release: sound.organ(midi, start, until - start, midi === bass ? strength + 0.1 : strength) });
    }
  }

  function mark(song: Song, { entries }: Bar, start: number, pulse: number, look: number) {
    for (const { line, beat } of entries) {
      if (line <= song.line) continue;
      song.line = line;
      song.cues.push({ time: start + (beat - look) * pulse, run: () => o.onLine(line) });
    }
  }

  return {
    async play(arrangement, line, next) {
      const wasPlaying = silence(GENTLE);
      if (closed) return;
      const mine = turn;
      state = { ...next };
      try {
        stage ??= open();
      } catch {
        audioSession('auto');
        return fail('blocked');
      }
      const { context } = stage;

      // Lo primero, todavía dentro del toque: después el navegador puede no dejarlo sonar.
      const resumed = Promise.race([context.resume(), new Promise((resolve) => setTimeout(resolve, PATIENCE))]).catch(() => {});
      let notes: Samples;
      try {
        notes = await load();
        if (arrangement.sound === 'organ') notes.organ ??= await loadOrgan();
      } catch {
        if (mine === turn) fail('load');
        return;
      }
      await resumed;
      if (mine !== turn) return;
      if (context.state !== 'running') return fail('blocked');

      let sound: Sound;
      try {
        sound = stage.sound ??= createSound(context, notes);
      } catch {
        return fail('blocked'); // un navegador al que le falta algo
      }
      const top = entrance(arrangement, line);
      const { bars } = top.arrangement;
      const { bar, skip, lead } = startAt(top.arrangement, line);
      const start = context.currentTime + (wasPlaying ? BREATH : 0.05);
      sound.mix(state.mix);
      sound.open(start);
      song = {
        arrangement: top.arrangement,
        bar,
        time: start + 0.2,
        skip,
        beat: top.beat + bars.slice(0, bar).reduce((sum, { beats }) => sum + beats, 0) + skip,
        played: 0,
        lead,
        position: bars.slice(0, bar).reduce((sum, { beats }) => sum + beats, 0),
        rests: restsOf(top.arrangement),
        line,
        voices: null,
        held: new Map(),
        tuning: '',
        cues: [{ time: start + 0.2, run: o.onStart }],
      };
      o.onLine(line);
      timer = setInterval(tick, TICK);
      tick();
    },
    update(change) {
      state = { ...state, ...change };
      if (change.mix) stage?.sound?.mix(change.mix);
    },
    stop: () => shut(QUICK),
    close() {
      closed = true;
      shut(QUICK);
      samples = null; // son unos 80 MB
    },
  };
}

/** La nota del acorde más cercana a la quinta del bajo: con el bajo en la raíz, es la quinta. */
function fifth(bass: number, upper: number[]): number {
  const notes = upper.map((midi) => midi % 12);
  const step = [7, 8, 6, 9, 5, 10, 4, 3].find((step) => notes.includes((bass + step) % 12)) ?? 12;
  return bass + step;
}
