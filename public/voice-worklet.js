// Corre en el hilo del sonido: junta lo que entra por el micrófono de a 100 ms y se lo pasa a src/lib/voice/recorder.ts.
class VoiceRecorder extends AudioWorkletProcessor {
  constructor() {
    super();
    this.chunk = new Float32Array(Math.round(sampleRate / 10));
    this.used = 0;
  }

  process([input]) {
    const samples = input[0];
    for (let i = 0; samples && i < samples.length; i++) {
      this.chunk[this.used++] = samples[i];
      if (this.used === this.chunk.length) {
        this.port.postMessage(this.chunk);
        this.used = 0;
        this.chunk = new Float32Array(this.chunk.length);
      }
    }
    return true;
  }
}

registerProcessor('voice-recorder', VoiceRecorder);
