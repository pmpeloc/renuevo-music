/** Un micrófono de mentira para `startRecorder`: anota en `log` lo que pasa y se maneja desde el test. */
export function fakeMic({ samples = new Float32Array(4800), sampleRate = 48000, wait } = {}) {
  const mic = {
    log: [],
    options: null,
    async start(o) {
      mic.log.push('pide');
      mic.options = o;
      await wait;
      return {
        async stop() {
          mic.log.push('apaga');
          await null;
          mic.log.push('apagado');
          return { samples, sampleRate };
        },
        cancel: () => mic.log.push('descarta'),
      };
    },
    /** Pasó una décima de segundo, y van tantos de voz clara. */
    sing(seconds, level = 0.5) {
      mic.options.onLevel(level);
      mic.options.onVoiced(seconds);
    },
  };
  return mic;
}

export const settle = () => new Promise((resolve) => setTimeout(resolve, 5));
