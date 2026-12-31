import { readFileSync } from 'node:fs';
import vm from 'node:vm';

/** La salida de verdad (`public/engine-worklet.js`), con un navegador de mentira alrededor. */
export function loadWorklet(rate = 48000) {
  let Processor;
  const scope = {
    sampleRate: rate, currentFrame: 0, Float32Array, Math, Object,
    registerProcessor: (_, made) => (Processor = made),
    AudioWorkletProcessor: class { port = { postMessage() {} }; },
  };
  vm.runInNewContext(readFileSync('public/engine-worklet.js', 'utf8'), scope);
  const processor = new Processor();
  return {
    scope,
    tell: (message) => processor.port.onmessage({ data: message }),
    /** El cable directo con el Worker. */
    wire(postMessage) {
      const port = { postMessage };
      processor.port.onmessage({ data: { type: 'port', port } });
      return (block) => port.onmessage({ data: block });
    },
    process() {
      const out = [new Float32Array(128), new Float32Array(128)];
      processor.process([], [out]);
      scope.currentFrame += 128;
      return out;
    },
  };
}
