import type { Stems } from '../engine/types.ts';
import { STEM_NAMES, type StemFile, type StemName } from './file.ts';
import loadModule, { type StretchModule } from './signalsmith.js';

const RATE = 48000;
const FRAME = 960;
/** Cuántos cuadros antes empieza a decodificar una pista que estaba apagada o en otro lugar: el códec necesita tomar carrera. */
const RUN_UP = 4;
/** Lo que se le da al cambiador de tono antes de donde tiene que empezar a sonar. */
const WARM = 4800;
/** De a cuántas muestras trabaja, como mucho. */
const MOST = 4096;
/** Hasta dónde se corre cada armónico con el tono; más arriba se corre menos, y el brillo no molesta. */
const TONALITY = 8000 / RATE;
/** Lo que tarda en irse lo que sonaba, al saltar a otro lugar. */
const FADE = 240;
const DRUMS = STEM_NAMES.indexOf('bateria');

/** Por cuánto se multiplica cada pista. */
export type Levels = Record<StemName, number>;
/** Desde el cuadro `frame` suena la canción desde el segundo `at`. */
export type Place = { frame: number; at: number; steps: number; speed: number };
export type VideoEvent = ({ type: 'place' } & Place) | { type: 'levels'; levels: Levels };
type Decode = (packet: Uint8Array) => [left: Float32Array, right: Float32Array];
type Sides = [left: Float32Array, right: Float32Array];
export type Stretch = Awaited<ReturnType<typeof loadStretch>>;

const sides = (length: number): Sides => [new Float32Array(length), new Float32Array(length)];

/**
 * Un cambiador de tono y velocidad. Cada uno ocupa su propia memoria. El de fábrica, de 120 ms, deja los graves 17 centésimas arriba: un
 * bajista lo nota. Con 200 ms quedan dentro de 4. Para la batería, que no cambia de tono, va el corto: cuida los golpes.
 */
export async function loadStretch(what: 'notes' | 'drums') {
  const wasm: StretchModule = await loadModule();
  wasm._main?.();
  if (what === 'notes') wasm._configure(2, 9600, 1440, false);
  else wasm._presetDefault(2, RATE);
  const inputDelay = wasm._inputLatency();
  const outputDelay = wasm._outputLatency();
  const at = wasm._setBuffers(2, MOST) / 4;
  const memory = () => new Float32Array(wasm.exports ? wasm.exports.memory.buffer : wasm.HEAP8!.buffer);
  return {
    inputDelay,
    outputDelay,
    begin(steps: number) {
      wasm._reset();
      wasm._setTransposeSemitones(steps, TONALITY);
    },
    process(input: Sides, inputs: number, output: Sides, outputs: number) {
      const heap = memory();
      heap.set(input[0].subarray(0, inputs), at);
      heap.set(input[1].subarray(0, inputs), at + MOST);
      wasm._process(inputs, outputs);
      const after = memory();
      output[0].set(after.subarray(at + 2 * MOST, at + 2 * MOST + outputs));
      output[1].set(after.subarray(at + 3 * MOST, at + 3 * MOST + outputs));
    },
  };
}

/**
 * La banda del video. Tiene la misma forma que `engine/engine.ts`: la usan el mismo `feeder.ts` y la misma salida. Todo sale por `music`.
 * El tono se cambia una sola vez, sobre la mezcla sin batería; en el original no se toca nada.
 */
export function createVideoEngine({ file, decoders, stretches }: { file: StemFile; decoders: Decode[]; stretches: { notes: Stretch; drums: Stretch } }) {
  const readers = decoders.map((decode, stem) => createReader(file, stem, decode));
  const input = sides(MOST);
  const output = sides(MOST);
  const tail = [0, 0];
  const last = [0, 0];
  let fading = 0;
  let places: Place[] = [];
  let paths: { read(out: Sides, from: number, count: number): boolean }[] | null = null;
  let starved = false;
  /** Lo que está sonando, y el cuadro que sigue. */
  let current: Place | null = null;
  let due = 0;

  /** Las pistas de un grupo, sumadas, desde una muestra de la canción. Falso si falta bajar. */
  const sum = (group: typeof readers, out: Sides, at: number, count: number) => {
    out[0].fill(0, 0, count);
    out[1].fill(0, 0, count);
    return group.every((reader) => reader.add(out, at, count));
  };

  function straight(group: typeof readers, start: number) {
    let at = start;
    return {
      read(out: Sides, from: number, count: number) {
        if (!sum(group, output, at, count)) return false;
        at += count;
        mix(out, from, count);
        return true;
      },
    };
  }

  function stretched(group: typeof readers, start: number, stretch: Stretch, steps: number, speed: number) {
    stretch.begin(steps);
    let fed = 0;
    let made = 0;
    let skip = Math.round((WARM + stretch.inputDelay) / speed + stretch.outputDelay);
    const step = (count: number) => {
      const need = Math.round((made + count) * speed) - fed;
      if (!sum(group, input, start - WARM + fed, need)) return false;
      stretch.process(input, need, output, count);
      fed += need;
      made += count;
      return true;
    };
    return {
      read(out: Sides, from: number, count: number) {
        for (; skip > 0; ) {
          const count = Math.min(skip, 1024);
          if (!step(count)) return false;
          skip -= count;
        }
        if (!step(count)) return false;
        mix(out, from, count);
        return true;
      },
    };
  }

  function mix(out: Sides, from: number, count: number) {
    for (let side = 0; side < 2; side++) for (let i = 0; i < count; i++) out[side][from + i] += output[side][i];
  }

  function start(place: Place) {
    const { at, steps, speed } = place;
    current = place;
    const first = Math.round(at * RATE);
    const drums = [readers[DRUMS]];
    const rest = readers.filter((_, stem) => stem !== DRUMS);
    starved = false;
    for (const reader of readers) reader.settle();
    paths =
      speed !== 1
        ? [stretched(rest, first, stretches.notes, steps, speed), stretched(drums, first, stretches.drums, 0, speed)]
        : steps !== 0
          ? [stretched(rest, first, stretches.notes, steps, 1), straight(drums, first)]
          : [straight(readers, first)];
  }

  function leave() {
    fading = FADE;
    tail[0] = last[0];
    tail[1] = last[1];
  }

  function play(out: Sides, from: number, count: number) {
    if (!count) return;
    const had = fading > 0;
    if (paths && !starved && !paths.every((path) => path.read(out, from, count))) {
      starved = true;
      out[0].fill(0, from, from + count);
      out[1].fill(0, from, from + count);
      leave();
    }
    if (had || fading) {
      for (let i = 0; i < count && fading > 0; i++, fading--) {
        const old = fading / FADE;
        for (let side = 0; side < 2; side++) out[side][from + i] = out[side][from + i] * (1 - old) + tail[side] * old;
      }
    }
    last[0] = out[0][from + count - 1];
    last[1] = out[1][from + count - 1];
  }

  const engine = {
    /** Faltó bajar algo: está en silencio hasta que lo manden a otro lugar. */
    get starved() { return starved; },
    place(next: Place) {
      places = places.filter(({ frame }) => frame < next.frame);
      places.push(next);
    },
    levels(next: Levels) {
      readers.forEach((reader, stem) => reader.level(next[STEM_NAMES[stem]]));
    },
    push(event: VideoEvent) {
      if (event.type === 'place') engine.place(event);
      else engine.levels(event.levels);
    },
    reset() {
      places = [];
      current = null;
      paths = null;
      starved = false;
      fading = 0;
      last[0] = last[1] = 0;
    },
    render(frame: number, stems: Stems, frames: number) {
      const out = stems.music;
      out[0].fill(0, 0, frames);
      out[1].fill(0, 0, frames);
      // El celular no llegó y se saltearon cuadros: sigue por donde va la canción, o la letra quedaría adelantada.
      if (current && !starved && frame !== due && !(places[0]?.frame <= frame)) {
        leave();
        start({ ...current, frame, at: current.at + ((frame - current.frame) / RATE) * current.speed });
      }
      due = frame + frames;
      let done = 0;
      while (places.length && places[0].frame < frame + frames) {
        const next = places.shift()!;
        const at = Math.max(done, next.frame - frame);
        play(out, done, at - done);
        if (paths && !starved) leave();
        // Si llegó tarde, entra por donde ya tendría que ir.
        start({ ...next, frame: Math.max(frame, next.frame), at: next.at + (Math.max(0, frame - next.frame) / RATE) * next.speed });
        done = at;
      }
      play(out, done, frames - done);
    },
  };
  return engine;
}

/** Lee una pista desde cualquier muestra. Apagada, no decodifica. */
function createReader(file: StemFile, stem: number, decode: Decode) {
  let current = -Infinity;
  let sound: Sides | null = null;
  let level = 0;
  let target = 0;

  /** Deja listo un cuadro. */
  function open(frame: number): boolean {
    if (frame === current) return true;
    for (let each = frame === current + 1 ? frame : frame - RUN_UP; each <= frame; each++) {
      const packet = file.packet(stem, each);
      if (packet === null) return false;
      // Lo que devuelve el códec vale hasta el próximo cuadro: solo se usa el último.
      sound = packet === 'silence' ? null : decode(packet);
      current = each;
    }
    return true;
  }

  return {
    level(next: number) {
      target = next;
    },
    /** Al empezar en otro lugar, el volumen ya es el que tiene que ser. */
    settle() {
      level = target;
    },
    add(out: Sides, at: number, count: number): boolean {
      if (level === 0 && target === 0) return true;
      const first = at + file.header!.preSkip;
      const step = (target - level) / Math.max(1, count);
      for (let i = 0; i < count; ) {
        const frame = Math.floor((first + i) / FRAME);
        if (!open(frame)) return false;
        const from = first + i - frame * FRAME;
        const length = Math.min(count - i, FRAME - from);
        if (sound)
          for (let side = 0; side < 2; side++) {
            const data = sound[side];
            const to = out[side];
            for (let j = 0; j < length; j++) to[i + j] += data[from + j] * (level + step * (i + j + 1));
          }
        i += length;
      }
      level = target;
      return true;
    },
  };
}
