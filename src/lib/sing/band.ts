import type { MusicalKey } from '../../types/index.ts';
import type { AudioHealth } from '../audioHealth.ts';
import { interval } from '../chords.ts';
import { audioSession } from '../voice/player.ts';
import { USUAL_BEATS, barOf, entrance, restsOf, startAt, type Arrangement, type Bar, type Rhythm, type RiffNote } from './arrange.ts';
import { openRemote, type Remote } from './engine/remote.ts';
import { createPicker, hitsIn, measureBeats, measuresOf, rhythmOf, STEPS, type Hit, type Measure } from './percussion.ts';
import { loadKit, type Kit } from './percussionSound.ts';
import { createSound, loadOrgan, loadSamples, type Mix, type Samples, type Sound } from './sound.ts';
import { voicing } from './voicing.ts';

export type { Mix } from './sound.ts';
export type BandState = { key: MusicalKey; bpm: number; mix: Mix };
/** `listen`: escuchar el tono, antes de la cuenta. `null`: ya se canta. */
export type Count = 3 | 2 | 1 | 'listen' | null;
/** El compás de percusión que empieza: en qué parte, qué está prendido y si la callaron. */
export type PercussionNow = { part: string; cajon: boolean; shaker: boolean; muted: boolean };

export type BandOptions = {
  /** La línea que toca, medio pulso antes de que entre. La primera, apenas empieza a sonar. */
  onLine(line: number): void;
  /** Empieza a cantarse una sílaba de esa línea, y cuántos segundos dura. Solo si se midió en la grabación. */
  onSung?(line: number, index: number, seconds: number): void;
  /** Empieza a sonar un acorde escrito de esa línea, y en cuántos segundos se pinta. */
  onChord?(line: number, index: number, seconds: number): void;
  onCount(n: Count): void;
  /** En una parte sin letra, los compases que le quedan. */
  onRest(bars: number): void;
  /** Ya se escucha: hasta acá se estaba preparando. */
  onStart(): void;
  /** Dejó de sonar sin que se lo pidieran: terminó, se escondió la página o entró una llamada. */
  onEnd(): void;
  /** No llegó a sonar. `load`: no se pudo bajar el piano. `blocked`: el navegador no lo dejó. */
  onProblem(problem: 'load' | 'blocked'): void;
  /** Empieza a escucharse un compás de percusión. */
  onPercussion?(now: PercussionNow): void;
  /** Cómo va la bajada de la percusión. Si falla, el piano sigue igual. */
  onPercussionLoad?(status: 'loading' | 'ready' | 'failed'): void;
  /** Dejó de sonar, después de 10 segundos o más: cómo le fue al celular. */
  onHealth?(health: AudioHealth): void;
};

export type Band = {
  /**
   * Corta lo anterior y empieza desde una línea: la 0 es el comienzo, con su introducción. Llamarlo desde un toque. Termina cuando ya
   * suena. `original`: el tempo de la canción, que no es el que se está probando; sin él no hay percusión.
   */
  play(arrangement: Arrangement, line: number, state: BandState, original?: number): Promise<void>;
  /** El tono y el tempo cambian en el compás siguiente; el cajón, el shaker y su ritmo, en el siguiente de percusión; los volúmenes, al instante. */
  update(change: Partial<BandState & { rhythm: Rhythm }>): void;
  /** Calla la percusión desde el compás que sigue, o la hace volver. Al parar se olvida. */
  mute(muted: boolean): void;
  /** Baja la percusión, si no está. Sola se baja al tocar con el cajón o el shaker prendidos. */
  loadPercussion(): void;
  stop(): void;
  /** Corta todo. Después de esto ya no suena más nada. */
  close(): void;
};

/** Cada cuánto se fija qué sigue, y con cuánta anticipación se programa cada compás. */
const TICK = 30;
const AHEAD = 0.9;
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
/** La salida se abre un instante antes de la primera nota: hasta ahí, el motor junta reserva. */
const OPENING = 0.12;
/** Lo que se deja sonar el último acorde. */
const RING = 2.2;
/** Lo que está por sonar ya mismo no se cambia, en segundos. */
const TOO_LATE = 0.05;
/** Hasta acá ya puede estar calculado (`CUSHION`, y un poco más): lo que se agrega a la percusión va después, en segundos. */
const SETTLED = 0.65;
/** Con menos no se sabe cómo anda el celular, en segundos. */
const ENOUGH = 10;
/** Lo que se espera esa respuesta al cerrar, en milisegundos. */
const ANSWER = 500;
/** Empieza con un acorde de tres notas o más: es el acompañamiento escrito, y no una melodía. */
const chordal = (riff: RiffNote[]) => new Set(riff.filter(([beat]) => beat < 0.25).map(([, , step]) => ((step % 12) + 12) % 12)).size >= 3;
const INSTRUMENTS = ['cajon', 'shaker'] as const;
/** Para comparar pulsos que salen de sumar decimales. */
const HAIR = 1e-6;
/** Cuánto antes se corre la marca, en pulsos. */
const LOOK = 0.5;

/** Lo que toca el piano después de atacar el acorde: pulso, duración, fuerza y qué notas. */
type Figure = [beat: number, length: number, strength: number, notes: number[]];

/** El sonido abierto. Hay uno por vez, y se cierra al dejar de sonar: si no, en iPhone el micrófono le cambia la salida. */
type Stage = { context: AudioContext; opening: Promise<Sound> | null; sound: Sound | null };

/**
 * La percusión de una canción. Sus pulsos se cuentan desde el comienzo del arreglo completo: así, empiece donde empiece, los golpes caen
 * en los mismos lugares.
 */
type Drums = {
  arrangement: Arrangement;
  original: number;
  /** Se arman la primera vez que hacen falta. */
  measures: Measure[] | null;
  pick: ReturnType<typeof createPicker>;
  /** Lo que hay que sumarle a la posición del piano, y desde qué pulso se toca: ni en la cuenta ni antes de la primera parte. */
  shift: number;
  from: number;
  /** El próximo compás por preparar. */
  next: number;
  /** Los golpes preparados que todavía no entraron en `AHEAD`: un acorde puede durar varios compases. */
  waiting: { measure: number; beat: number; hit: Hit }[];
  /** Los ya programados, por si hay que sacarlos. */
  struck: { measure: number; hit: Hit; time: number; cancel(): void }[];
  /** A qué hora cae cada pulso, según lo que ya programó el piano. */
  spans: { from: number; to: number; time: number; pulse: number }[];
};

type Song = {
  arrangement: Arrangement;
  drums: Drums | null;
  /** Sonó con cajón o shaker en algún momento. */
  percussed: boolean;
  /** El próximo compás, cuándo empieza y cuántos pulsos se le saltean. */
  bar: number;
  time: number;
  skip: number;
  /** Pulsos desde el comienzo de la canción, para el acento, y desde que empezó a sonar, para la cuenta. */
  beat: number;
  played: number;
  lead: number;
  /** Empezó desde el comienzo. Si eligieron una parte, la cuenta se ve pero no se oye. */
  whole: boolean;
  /** Dónde va en el arreglo, en pulsos, y sus partes sin letra. */
  position: number;
  rests: ReturnType<typeof restsOf>;
  /** La última línea avisada o por avisar. */
  line: number;
  voices: number[] | null;
  /** Las teclas del órgano que siguen apretadas: hasta cuándo, y cómo soltarlas. `tuning`: el tono y el tempo con que se apretaron. */
  held: Map<number, { until: number; release(at: number): void }>;
  tuning: string;
  /** `measure`: el compás de percusión que avisa, y `now`, lo que dice. */
  cues: { time: number; measure?: number; now?: PercussionNow; run(): void }[];
};

export function createBand(o: BandOptions): Band {
  let closed = false;
  /** Cambia con cada `play` y cada corte: el que esperaba al piano sabe que ya no le toca. */
  let turn = 0;
  let state: BandState;
  let stage: Stage | null = null;
  let song: Song | null = null;
  let timer: ReturnType<typeof setInterval> | undefined;
  /** Se abre con la pantalla y espera al primer toque. */
  let spare: Remote | null = openRemote();
  let samples: Promise<Samples> | null = null;
  let kit: Kit | null = null;
  let loadingKit = false;
  let muted = false;
  /** La última pregunta de cómo le fue, hasta que contesta. */
  let asking: Promise<void> | null = null;
  /** El ritmo que eligieron mientras se preparaba la canción. */
  let picked: Rhythm | undefined;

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
    return { context, opening: null, sound: null };
  }

  /** Deja de tocar, con el sonido todavía abierto. Dice si estaba sonando. */
  function silence(seconds: number): boolean {
    turn++;
    clearInterval(timer);
    const playing = song !== null;
    if (song && o.onHealth) report(song.percussed);
    song = null;
    if (playing) stage?.sound?.fade(seconds);
    return playing;
  }

  /** Se pregunta antes de apagar: el hilo contesta en orden, y lo que siga arranca la cuenta de cero. */
  function report(percussion: boolean) {
    if (!stage?.sound) return;
    const { sampleRate, baseLatency } = stage.context;
    const mine = stage.sound.health().then(
      (health) => {
        if (health.seconds >= ENOUGH) o.onHealth?.({ ...health, sampleRate, baseLatency, percussion });
      },
      () => {},
    ).finally(() => {
      if (asking === mine) asking = null;
    });
    asking = mine;
  }

  function shut(seconds: number) {
    const faded = silence(seconds);
    muted = false;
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
    if (samples) return samples;
    const remote = spare?.alive ? spare : openRemote();
    spare = null;
    const loading = loadSamples(remote).then(
      (loaded) => {
        loaded.remote.onBroken = () => {
          forget();
          if (song) finish();
        };
        return loaded;
      },
      (error) => {
        if (samples === loading) samples = null; // la próxima vez se intenta de nuevo
        throw error;
      },
    );
    return (samples = loading);
  }

  /** Cierra el hilo que hace las cuentas, con todas las grabaciones: son unos 40 MB. */
  function forget() {
    spare?.close();
    spare = null;
    samples?.then(({ remote }) => remote.close(), () => {});
    samples = null;
    kit = null;
  }

  /** La percusión va aparte: si no se puede bajar, el piano ni se entera. */
  function loadPercussion() {
    if (closed || kit || loadingKit) return;
    loadingKit = true;
    o.onPercussionLoad?.('loading');
    loadKit().then(
      (loaded) => {
        loadingKit = false;
        if (closed) return;
        kit = loaded;
        o.onPercussionLoad?.('ready');
        retake();
      },
      () => {
        loadingKit = false;
        if (!closed) o.onPercussionLoad?.('failed');
      },
    );
  }

  const percussionOn = () => state.mix.cajon || state.mix.shaker;

  function tick() {
    if (!song || !stage?.sound) return;
    const { context, sound } = stage;
    const { bars } = song.arrangement;
    while (song.bar < bars.length && song.time < context.currentTime + AHEAD) playBar(song, sound);
    if (song.drums) playDrums(song, song.drums, sound);
    // Lo que se está escuchando ahora: la reserva todavía no salió.
    const heard = context.currentTime - (context.outputLatency || 0);
    song.cues.sort((a, b) => a.time - b.time);
    while (song?.cues.length && song.cues[0].time <= heard) song.cues.shift()!.run();
    if (song && song.bar >= bars.length && heard > song.time + RING) finish();
  }

  /** A qué hora cae un pulso. Lo que el piano todavía no programó no se sabe; lo de antes de empezar ya pasó. */
  function timeOf({ spans }: Drums, beat: number): number {
    const span = spans.find(({ to }) => beat < to - HAIR);
    if (!span) return Infinity;
    return beat < span.from - HAIR ? -Infinity : span.time + (beat - span.from) * span.pulse;
  }

  /** Prepara los compases que están por empezar y suelta los golpes que ya entran. El reloj es el del piano: acá no se corre nada. */
  function playDrums(song: Song, drums: Drums, sound: Sound) {
    const { currentTime } = stage!.context;
    const { spans } = drums;
    while (spans.length > 1 && spans[1].time < currentTime) spans.shift();
    drums.struck = drums.struck.filter(({ time }) => time > currentTime);
    if (!kit) return;
    if (percussionOn()) {
      drums.measures ??= measuresFor(drums);
      for (; drums.next < drums.measures.length; drums.next++) {
        const measure = drums.measures[drums.next];
        const time = timeOf(drums, Math.max(measure.from, drums.from));
        if (time > currentTime + AHEAD) break;
        prepare(song, drums, measure, time);
      }
    }
    drums.waiting = drums.waiting.filter(({ measure, beat, hit }) => {
      const time = timeOf(drums, beat) + hit.shift;
      if (time > currentTime + AHEAD) return true;
      song.percussed = true;
      drums.struck.push({ measure, hit, time, cancel: sound.percussion(kit!).hit(hit, time, drums.pick) });
      return false;
    });
  }

  function measuresFor({ arrangement, original }: Drums): Measure[] {
    const { rhythm, pace } = rhythmOf(original, arrangement.feel, arrangement.quick);
    return measuresOf(arrangement, arrangement.rhythm ?? rhythm, pace);
  }

  function prepare(song: Song, drums: Drums, measure: Measure, time: number) {
    const { cajon, shaker } = state.mix;
    const now: PercussionNow = { part: measure.part, cajon, shaker, muted };
    song.cues.push({ time, measure: drums.next, now, run: () => o.onPercussion?.(now) });
    if (muted) return;
    const { pulse } = drums.spans.find(({ to }) => Math.max(measure.from, drums.from) < to - HAIR)!;
    const perStep = measureBeats(measure.pace) / STEPS;
    for (const hit of hitsIn(measure, 60 / pulse / (measure.pace === 'half' ? 2 : 1), { cajon, shaker })) {
      const beat = measure.from + hit.step * perStep;
      if (beat >= drums.from - HAIR) drums.waiting.push({ measure: drums.next, beat, hit });
    }
  }

  /**
   * Cambió algo de la percusión. El compás que está sonando termina como empezó. Lo que se calla, calla en el siguiente; lo que se
   * agrega entra ahí o, si ya está calculado, un compás después. `settled`: hasta dónde está calculado, en segundos.
   */
  function retake(settled = SETTLED) {
    if (!song?.drums || !stage) return;
    const { drums } = song;
    const { currentTime } = stage.context;
    if (!drums.measures && !percussionOn()) return;
    const measures = (drums.measures ??= measuresFor(drums));
    const starts = ({ from }: Measure) => timeOf(drums, Math.max(from, drums.from));
    const after = (wait: number) => {
      const next = measures.findIndex((measure) => measure.from + measure.beats > drums.from + HAIR && starts(measure) > currentTime + wait);
      return next < 0 ? measures.length : next;
    };
    const soon = after(TOO_LATE);
    const later = Math.max(soon, after(settled));
    const on = (instrument: Hit['instrument']) => state.mix[instrument] && !muted;
    const stays = ({ measure, hit }: { measure: number; hit: Hit }) => measure < soon || (measure < later && on(hit.instrument));

    if (kit && stage.sound && settled) {
      const percussion = stage.sound.percussion(kit);
      for (const instrument of INSTRUMENTS) {
        if (on(instrument)) percussion.wake(instrument, currentTime + settled);
        else if (soon < measures.length && starts(measures[soon]) < Infinity) percussion.silence(instrument, starts(measures[soon]));
      }
    }
    drums.next = later;
    drums.waiting = drums.waiting.filter(stays);
    for (const struck of drums.struck) if (!stays(struck)) struck.cancel();
    drums.struck = drums.struck.filter(stays);
    song.cues = song.cues.filter(({ measure }) => measure === undefined || measure < later);
    for (const { measure, now } of song.cues) {
      if (!now || measure! < soon) continue;
      for (const instrument of INSTRUMENTS) now[instrument] &&= state.mix[instrument];
      now.muted ||= muted;
    }
    tick();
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
    if (song.drums) {
      const from = song.position + song.skip + song.drums.shift;
      song.drums.spans.push({ from, to: from + beats, time: start, pulse });
    }

    const { bass, upper } = voicing(bar.chord, tonic, song.voices);
    const [low, middle, high] = upper;
    song.voices = upper;

    const organ = song.arrangement.sound === 'organ';
    const play = organ ? sound.organ : sound.note;
    const bare = bar.force === 0;
    const drive = song.arrangement.feel === 'drive' && meter === 4 && !bare;
    const riff = !last && !bar.quiet && bar.riff;
    // Una banda no tiene pad: acompaña la cuenta y los acordes largos. En una melodía, un corte o acordes que corren, los embarraba.
    if (!drive || bar.quiet) sound.hold(tonic, start);
    else sound.release(start);
    if (!drive || bar.quiet || ((!riff || bar.over || chordal(riff)) && bar.beats >= USUAL_BEATS)) sound.pad([[bass + 12, 0.9], [low, 0.8], [middle, 0.8], [high, 0.8], [high + 12, 0.25]], start, length - 0.1);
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
    const force = bare ? 0 : song.arrangement.feel === 'drive' ? 2 : bar.force ?? 2;
    const calm: Figure[] = [[half, half, 0.3, upper]];
    const full: Figure[] = [
      [half, half, 0.56, [bass]],
      ...Array.from({ length: meter - 1 }, (_, i): Figure => [i + 1, 1, i + 1 === half ? 0.5 : 0.3, upper]),
    ];
    const played = force === 0 ? [] : force === 1 ? calm : force === 3 ? full : figures;
    const push = force === 0 ? 0.55 : force === 1 ? 0.7 : force === 3 ? 1.2 : 1;
    const strikes = [0];
    if ((song.arrangement.feel === 'steady' || bare) && !last) for (let beat = meter - (song.beat % meter); beat < beats; beat += meter) strikes.push(beat);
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
      // El último acorde queda sonando solo.
      if (left > 0 || !last) sound.click(time, song.beat % meter === 0 ? 'strong' : meter === 6 && song.beat % 3 === 0 ? 'half' : 'weak', left > 0 && song.whole);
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
    for (const { line, index, beat, length } of bar.shown ?? []) {
      if (beat < song.skip) continue;
      song.cues.push({ time: start + (beat - song.skip) * pulse, run: () => o.onChord?.(line, index, length * pulse) });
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
    const strength = [0.3, 0.38, 0.5, 0.66][bar.force ?? 2];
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
    async play(arrangement, line, next, original) {
      const wasPlaying = silence(GENTLE);
      if (closed) return;
      const mine = turn;
      state = { ...next };
      picked = undefined;
      try {
        stage ??= open();
      } catch {
        audioSession('auto');
        return fail('blocked');
      }
      const { context } = stage;
      const drummed = original !== undefined && arrangement.meter !== 6 && arrangement.bars.some(({ part }) => part !== undefined);
      const wanted = drummed && percussionOn();
      if (wanted) loadPercussion();

      // Lo primero, todavía dentro del toque: después el navegador puede no dejarlo sonar.
      const resumed = Promise.race([context.resume(), new Promise((resolve) => setTimeout(resolve, PATIENCE))]).catch(() => {});
      let notes: Samples;
      try {
        notes = await load();
        if (arrangement.sound === 'organ') notes.organ ??= await loadOrgan(notes);
      } catch {
        if (mine === turn) fail('load');
        return;
      }
      if (mine !== turn) return;
      const opened = stage;
      let sound: Sound;
      try {
        sound = opened.sound = await (opened.opening ??= createSound(context, notes));
      } catch {
        if (mine !== turn) return;
        forget();
        return fail(navigator.onLine === false ? 'load' : 'blocked'); // sin internet no se bajó; si no, al navegador le falta algo
      }
      await resumed;
      if (mine !== turn) return;
      if (context.state !== 'running') return fail('blocked');
      if (!notes.remote.alive) return fail('blocked');
      const top = entrance(arrangement, line);
      const { bars } = top.arrangement;
      const { bar, skip, lead } = startAt(top.arrangement, line);
      const start = context.currentTime + (wasPlaying ? BREATH : 0.05);
      sound.mix(state.mix);
      sound.open(start + OPENING);
      const position = total(bars.slice(0, bar));
      // El comienzo cambia según desde dónde se cante; el final no. Por eso se cuenta desde ahí.
      const shift = total(arrangement.bars) - total(bars);
      const first = total(bars.slice(0, Math.max(0, bars.findIndex(({ quiet }) => !quiet))));
      song = {
        arrangement: top.arrangement,
        drums: drummed
          ? { arrangement: picked ? { ...arrangement, rhythm: picked } : arrangement, original, measures: null, pick: createPicker(), shift, from: Math.max(first, position + skip) + shift, next: 0, waiting: [], struck: [], spans: [] }
          : null,
        percussed: false,
        bar,
        time: start + 0.2,
        skip,
        beat: top.beat + position + skip,
        played: 0,
        lead,
        whole: line === 0,
        position,
        rests: restsOf(top.arrangement),
        line,
        voices: null,
        held: new Map(),
        tuning: '',
        cues: [{ time: start + 0.2, run: o.onStart }],
      };
      o.onLine(line);
      if (drummed && !wanted && percussionOn()) loadPercussion(); // la prendieron mientras cargaba el piano
      timer = setInterval(tick, TICK);
      if (kit && percussionOn()) retake(0);
      else tick();
      sound.go();
    },
    update({ rhythm, ...change }) {
      const before = state?.mix;
      state = { ...state, ...change };
      if (change.mix) stage?.sound?.mix(change.mix);
      if (rhythm) picked = rhythm;
      const { drums } = song ?? {};
      if (!drums) return;
      if (rhythm) {
        drums.arrangement = { ...drums.arrangement, rhythm };
        drums.measures = null;
      }
      const switched = change.mix && (change.mix.cajon !== before.cajon || change.mix.shaker !== before.shaker);
      if (switched && percussionOn()) loadPercussion();
      if (rhythm || switched) retake();
    },
    mute(next) {
      if (!stage || muted === next) return;
      muted = next;
      retake();
    },
    loadPercussion,
    stop: () => shut(QUICK),
    close() {
      closed = true;
      shut(QUICK);
      if (asking) void Promise.race([asking, new Promise((resolve) => setTimeout(resolve, ANSWER))]).then(forget);
      else forget();
    },
  };
}

const total = (bars: Bar[]) => bars.reduce((sum, { beats }) => sum + beats, 0);

/** La nota del acorde más cercana a la quinta del bajo: con el bajo en la raíz, es la quinta. */
function fifth(bass: number, upper: number[]): number {
  const notes = upper.map((midi) => midi % 12);
  const step = [7, 8, 6, 9, 5, 10, 4, 3].find((step) => notes.includes((bass + step) % 12)) ?? 12;
  return bass + step;
}
