// Corre en el hilo del sonido. Recibe de src/lib/sing/engine/ los bloques ya calculados, les pone volumen, los suma y los limita.
// Hace lo mínimo: si acá se tarda, el sonido se corta. El orden de los grupos es el de STEMS, en types.ts.
const STEMS = ['music', 'pad', 'clickStart', 'clickAlways', 'cajon', 'shaker', 'cajonRoom', 'shakerRoom'];
const BLOCK = 1024;
const QUANTUM = 128;
/** Cada cuántas vueltas avisa por dónde va. */
const REPORT = 12;
/** El limitador de siempre: desde -3 dB aprieta 20 a 1, con la compensación de volumen de Web Audio y los 0,93 de la salida. */
const THRESHOLD = 10 ** (-3 / 20);
const OUTPUT = (1 / 10 ** (-2.85 / 20)) ** 0.6 * 0.93;
/** Lo que tarda en bajar y en volver el sonido alrededor de un corte, en segundos. */
const SOFT = 0.005;

const reach = (slow) => 1 - Math.exp(-QUANTUM / (sampleRate * slow));

class EngineOutput extends AudioWorkletProcessor {
  constructor() {
    super();
    this.gains = STEMS.map(() => ({ value: 0, target: 0, speed: 1 }));
    this.gates = STEMS.map(() => ({ value: 1, target: 1, speed: reach(0.003), changes: [] }));
    this.master = { value: 0, target: 0, speed: 1, open: Infinity, cut: Infinity };
    this.blocks = [];
    this.turn = -1;
    this.next = null;
    this.count = 0;
    this.heard = false;
    this.gaps = this.gapFrames = 0;
    this.missing = false;
    this.last = [0, 0];
    this.presence = 0;
    this.mixed = [new Float32Array(QUANTUM), new Float32Array(QUANTUM)];
    this.held = [new Float32Array(QUANTUM), new Float32Array(QUANTUM)];
    this.heldLimit = 1;
    this.limit = 1;
    this.port.onmessage = ({ data }) => this.receive(data);
  }

  receive(message) {
    switch (message.type) {
      case 'port':
        this.feed = message.port;
        this.feed.onmessage = ({ data }) => this.blocks.push(data);
        break;
      case 'gain': {
        const gain = this.gains[STEMS.indexOf(message.stem)];
        gain.target = message.value;
        gain.speed = reach(message.slow);
        break;
      }
      // Calla un instrumento, o lo hace volver, a una hora: lo que ya estaba calculado no se puede sacar, pero sí tapar.
      case 'gate':
        for (const stem of [message.stem, `${message.stem}Room`]) {
          const { changes } = this.gates[STEMS.indexOf(stem)];
          while (changes.length && changes[changes.length - 1].frame >= message.frame) changes.pop();
          changes.push({ frame: message.frame, open: message.open, slow: message.open || stem === message.stem ? 0.003 : 0.12 });
        }
        break;
      case 'turn':
        this.next = message;
        break;
      case 'open':
        this.master.open = message.frame;
        break;
      case 'fade':
        this.master.open = Infinity;
        this.master.target = 0;
        this.master.speed = reach(message.seconds / 4);
        this.master.cut = currentFrame + message.seconds * 1.25 * sampleRate;
    }
  }

  /** El bloque que toca ahora. De paso devuelve los que ya no sirven. */
  find(frame) {
    let found = null;
    for (let i = 0; i < this.blocks.length; i++) {
      const block = this.blocks[i];
      const old = block.turn < this.turn || block.frame + BLOCK <= frame || (block.turn === this.turn && frame >= this.master.cut);
      if (old) {
        this.blocks.splice(i--, 1);
        this.feed.postMessage({ free: block.data }, [block.data.buffer]);
      } else if (block.turn === this.turn && block.frame <= frame) found = block;
    }
    return found;
  }

  process(_, [output]) {
    const frame = currentFrame;
    const { master, mixed } = this;
    if (this.next && frame + QUANTUM > this.next.frame) {
      this.turn = this.next.turn;
      this.next = null;
      this.heard = this.missing = false;
      this.gaps = this.gapFrames = 0;
      this.presence = 0;
      master.cut = Infinity;
      for (const gate of this.gates) {
        gate.changes.length = 0;
        gate.value = gate.target = 1;
      }
    }
    if (frame + QUANTUM > master.open) {
      master.target = 1;
      master.speed = reach(0.02);
      master.open = Infinity;
    }
    const block = this.find(frame);
    const over = this.turn < 0 || frame >= master.cut;
    if (block) this.heard = true;
    // Mientras se apaga, que falte algo no es un corte.
    const missing = !block && this.heard && !over && master.cut === Infinity;
    if (missing) {
      if (!this.missing) this.gaps++;
      this.gapFrames += QUANTUM;
    }
    this.missing = missing;

    mixed[0].fill(0);
    mixed[1].fill(0);
    const from = master.value;
    master.value += (master.target - from) * master.speed;
    for (let stem = 0; stem < STEMS.length; stem++) {
      const gain = this.gains[stem];
      const gate = this.gates[stem];
      while (gate.changes.length && frame + QUANTUM > gate.changes[0].frame) {
        const { open, slow } = gate.changes.shift();
        gate.target = open ? 1 : 0;
        gate.speed = reach(slow);
      }
      const start = gain.value * gate.value * from;
      gain.value += (gain.target - gain.value) * gain.speed;
      gate.value += (gate.target - gate.value) * gate.speed;
      const step = (gain.value * gate.value * master.value - start) / QUANTUM;
      if (!block || (start < 1e-6 && step < 1e-9)) continue;
      const at = frame - block.frame;
      for (let side = 0; side < 2; side++) {
        const base = (stem * 2 + side) * BLOCK + at;
        const out = mixed[side];
        for (let i = 0; i < QUANTUM; i++) out[i] += block.data[base + i] * (start + step * i);
      }
    }
    // Alrededor de un corte, baja y sube en vez de saltar.
    const ramp = 1 / (SOFT * sampleRate);
    if (block) {
      this.last[0] = mixed[0][QUANTUM - 1];
      this.last[1] = mixed[1][QUANTUM - 1];
    }
    if (block && this.presence < 1) {
      for (let i = 0; i < QUANTUM; i++) {
        this.presence = Math.min(1, this.presence + ramp);
        mixed[0][i] *= this.presence;
        mixed[1][i] *= this.presence;
      }
    } else if (!block && this.presence > 0) {
      for (let i = 0; i < QUANTUM; i++) {
        this.presence = Math.max(0, this.presence - ramp);
        mixed[0][i] = this.last[0] * this.presence;
        mixed[1][i] = this.last[1] * this.presence;
      }
    }
    this.finish(output);

    if (++this.count % REPORT === 0 && this.feed && !over) this.feed.postMessage({ turn: this.turn, played: frame + QUANTUM, gaps: this.gaps, gapFrames: this.gapFrames });
    return true;
  }

  /** Sale lo de la vuelta anterior: así el limitador sabe lo que viene y llega a tiempo. */
  finish(output) {
    const { mixed, held } = this;
    let loud = 0;
    for (let i = 0; i < QUANTUM; i++) loud = Math.max(loud, Math.abs(mixed[0][i]), Math.abs(mixed[1][i]));
    if (!Number.isFinite(loud)) {
      // Un número roto no puede quedarse a vivir acá.
      mixed[0].fill(0);
      mixed[1].fill(0);
      loud = 0;
    }
    const limit = loud <= THRESHOLD ? 1 : (THRESHOLD * (loud / THRESHOLD) ** 0.05) / loud;
    const from = this.limit;
    this.limit = Math.min(limit, this.heldLimit, from + (1 - from) * reach(0.15));
    const step = (this.limit - from) / QUANTUM;
    for (let side = 0; side < 2; side++) {
      const out = output[side];
      if (!out) continue;
      for (let i = 0; i < QUANTUM; i++) out[i] = held[side][i] * (from + step * i) * OUTPUT;
    }
    this.heldLimit = limit;
    this.held = mixed;
    this.mixed = held;
  }
}

registerProcessor('renuevo-engine', EngineOutput);
