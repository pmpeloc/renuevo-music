export type StretchModule = {
  HEAP8?: Int8Array;
  exports?: { memory: WebAssembly.Memory };
  _main?(): void;
  _presetDefault(channels: number, rate: number): void;
  _configure(channels: number, block: number, interval: number, split: boolean): void;
  _inputLatency(): number;
  _outputLatency(): number;
  _setBuffers(channels: number, length: number): number;
  _setTransposeSemitones(semitones: number, tonality: number): void;
  _reset(): void;
  _process(input: number, output: number): void;
};
export default function load(): Promise<StretchModule>;
