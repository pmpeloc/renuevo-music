// Corre dentro de Chrome, para measure.mjs: toca lo mismo con el motor de antes y con el de ahora, y devuelve volumen y gasto.
const RATE = 48000;
const AHEAD = 0.9;
const STEP = 0.25;
const BANDS = [63, 200, 630, 2000, 6300, 12000];
const MIX = { pad: 6, click: 6, clickStart: true, clickAlways: false, cajon: false, shaker: false, percussion: 6, reverb: 'soft' };

/** Azar con semilla: dos corridas tocan igual. */
function seed(state) {
  Math.random = () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const chord = (at) => (sound) => {
  [[48, 0.62], [60, 0.34], [64, 0.46], [67, 0.46], [72, 0.46]].forEach(([midi, strength], i) => sound.note(midi, at + i * 0.012, 1.8, strength));
  [[1, 72], [1.5, 67], [1.75, 64]].forEach(([later, midi]) => sound.note(midi, at + later, 0.8, 0.27));
};
const every = (gap, until, make) => Array.from({ length: Math.ceil(until / gap) }, (_, i) => [0.1 + i * gap, make(0.1 + i * gap, i)]);
const hit = (instrument, kind, at) => (sound, kit, pick) => sound.percussion(kit).hit({ instrument, kind, step: 0, shift: 0, v: 0.85, f: 0.9 }, at, pick);
const hits = (instrument, kinds) => every(0.3, 4.5, (at, i) => hit(instrument, kinds[i % kinds.length], at));

/** Cada uno: qué volúmenes, cuánto dura y qué se toca a qué hora. */
const CASES = {
  piano: { seconds: 6, events: every(2, 5, chord) },
  pad: {
    seconds: 8,
    events: [[0.1, (sound) => sound.hold(0, 0.1)], ...every(3, 6, (at) => (sound) => sound.pad([[60, 0.9], [64, 0.8], [67, 0.8], [72, 0.8], [84, 0.25]], at, 2.9)), [5, (sound) => sound.hold(5, 5)]],
  },
  organ: { seconds: 6, organ: true, events: every(3, 6, (at) => (sound) => [48, 60, 64, 67, 72].forEach((midi) => sound.organ(midi, at, 2.7, 0.5))) },
  clicks: { seconds: 5, mix: { clickAlways: true }, events: every(0.5, 4, (at, i) => (sound) => sound.click(at, i % 4 ? 'weak' : 'strong', i < 4)) },
  cajon: { seconds: 5.5, mix: { cajon: true, reverb: 'off' }, events: hits('cajon', 'GtAtMi') },
  shaker: { seconds: 5.5, mix: { shaker: true, reverb: 'off' }, events: hits('shaker', 'SZF') },
  'cajon-reverb': { seconds: 5.5, mix: { cajon: true, reverb: 'more' }, events: hits('cajon', 'GtAtMi') },
  'nota-sola': { seconds: 5, slices: true, events: [[0.1, (sound) => sound.note(60, 0.1, 0.3, 0.6)]] },
  'golpe-solo': { seconds: 2, slices: true, mix: { cajon: true, reverb: 'more' }, events: [[0.1, hit('cajon', 'A', 0.1)]] },
};

function band(data, frequency) {
  const w = (2 * Math.PI * frequency) / RATE;
  const alpha = Math.sin(w) / 2;
  const [b, a1, a2] = [alpha / (1 + alpha), (-2 * Math.cos(w)) / (1 + alpha), (1 - alpha) / (1 + alpha)];
  const out = new Float32Array(data.length);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < data.length; i++) {
    const y = b * (data[i] - x2) - a1 * y1 - a2 * y2;
    x2 = x1; x1 = data[i]; y2 = y1; y1 = y;
    out[i] = y;
  }
  return out;
}
const db = (data, from = 0, to = data.length) => {
  let sum = 0;
  for (let i = from; i < to; i++) sum += data[i] * data[i];
  return 10 * Math.log10(sum / (to - from) + 1e-12);
};
function describe([left, right], slices) {
  const peak = Math.max(left.reduce((max, v) => Math.max(max, Math.abs(v)), 0), right.reduce((max, v) => Math.max(max, Math.abs(v)), 0));
  const size = RATE * 0.25;
  return {
    peak,
    left: db(left),
    right: db(right),
    bands: BANDS.map((frequency) => (db(band(left, frequency)) + db(band(right, frequency))) / 2),
    slices: slices ? Array.from({ length: Math.floor(left.length / size) }, (_, i) => db(left, i * size, (i + 1) * size)) : [],
  };
}

/** El motor de antes, sobre un OfflineAudioContext que se frena cada STEP para programar lo que sigue. */
async function before(seconds, begin) {
  const context = new OfflineAudioContext(2, RATE * seconds, RATE);
  const resume = context.resume.bind(context);
  const tick = await begin(context, '/old');
  let spent = 0;
  let since = 0;
  for (let k = 1; k * STEP < seconds; k++) {
    void context.suspend(k * STEP).then(() => {
      spent += performance.now() - since;
      tick();
      since = performance.now();
      void resume();
    });
  }
  since = performance.now();
  const out = await context.startRendering();
  spent += performance.now() - since;
  return { sound: [out.getChannelData(0), out.getChannelData(1)], load: spent / 1000 / seconds };
}

const stages = { before };
const kits = {};
const banks = {};

/** Una serie de sonidos sueltos. */
async function play(stage, { seconds, events, mix, organ }) {
  return stages[stage](seconds, async (context, base) => {
    const [module, percussion, picker] = await Promise.all(['sound', 'percussionSound', 'percussion'].map((name) => import(`${base}/src/lib/sing/${name}.ts`)));
    banks[base] ??= await module.loadSamples();
    if (organ) banks[base].organ ??= await module.loadOrgan();
    const kit = events.some(([, run]) => run.length > 1) ? (kits[base] ??= await percussion.loadKit()) : null;
    seed(1);
    const sound = await module.createSound(context, banks[base]);
    seed(2);
    sound.mix({ ...MIX, ...mix });
    sound.open(0);
    const pick = picker.createPicker();
    const waiting = [...events];
    const tick = () => {
      while (waiting.length && waiting[0][0] < context.currentTime + AHEAD) waiting.shift()[1](sound, kit, pick);
    };
    tick();
    return tick;
  });
}

/** La canción de prueba, tocada por la banda de verdad. */
async function song(stage, seconds, mix) {
  return stages[stage](seconds, async (context, base) => {
    const [{ createBand }, { arrange }, { parseChart }] = await Promise.all(['sing/band', 'sing/arrange', 'chart'].map((name) => import(`${base}/src/lib/${name}.ts`)));
    const { chart } = parseChart(window.SONG);
    seed(3);
    Object.defineProperty(context, 'state', { get: () => 'running' });
    context.resume = async () => {};
    const { AudioContext, setInterval } = window;
    let tick;
    let problem;
    let loaded;
    window.AudioContext = function () { return context; };
    window.setInterval = (run) => ((tick = run), 0);
    try {
      const full = { ...MIX, ...mix };
      const ready = new Promise((resolve) => (loaded = resolve));
      const band = createBand({ onLine() {}, onCount() {}, onRest() {}, onStart() {}, onEnd() {}, onProblem: (what) => (problem = what), onPercussionLoad: (status) => status !== 'loading' && loaded() });
      if (full.cajon) { band.loadPercussion(); await ready; }
      await band.play(arrange(chart, 'C', chart.route, null), 0, { key: 'C', bpm: 75, mix: full }, 75);
    } finally {
      Object.assign(window, { AudioContext, setInterval });
    }
    if (problem || !tick) throw new Error(`La banda no sonó: ${problem}`);
    return tick;
  });
}

function wav([left, right]) {
  const view = new DataView(new ArrayBuffer(44 + left.length * 4));
  const text = (at, value) => [...value].forEach((letter, i) => view.setUint8(at + i, letter.charCodeAt(0)));
  text(0, 'RIFF'); view.setUint32(4, 36 + left.length * 4, true); text(8, 'WAVEfmt ');
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 2, true); view.setUint32(24, RATE, true);
  view.setUint32(28, RATE * 4, true); view.setUint16(32, 4, true); view.setUint16(34, 16, true); text(36, 'data'); view.setUint32(40, left.length * 4, true);
  left.forEach((value, i) => {
    view.setInt16(44 + i * 4, Math.max(-1, Math.min(1, value)) * 32767, true);
    view.setInt16(46 + i * 4, Math.max(-1, Math.min(1, right[i])) * 32767, true);
  });
  return new Blob([view]);
}

const FULL = { cajon: true, shaker: true };
window.audio = {
  stages,
  cases: Object.keys(CASES),
  async compare(stage, name) {
    const { sound } = await play(stage, CASES[name]);
    return describe(sound, CASES[name].slices);
  },
  load: async (stage, percussion) => (await song(stage, 7, percussion ? FULL : {})).load,
  async save(stage, name, percussion) {
    const { sound } = await song(stage, 30, percussion ? FULL : {});
    await fetch(`/guardar/${name}.wav`, { method: 'POST', body: wav(sound) });
    return describe(sound).peak;
  },
};
