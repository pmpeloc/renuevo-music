/** Los grupos que salen por separado: su volumen se aplica al final, y por eso cambia al instante. */
export const STEMS = ['music', 'pad', 'clickStart', 'clickAlways', 'cajon', 'shaker', 'cajonRoom', 'shakerRoom'] as const;
export type Stem = (typeof STEMS)[number];
export type Bank = 'piano' | 'pad' | 'drone' | 'organ' | 'kit';
export type Chain = 'low' | 'dry' | 'open' | 'tips' | 'shaker';

/** Lo que hay que hacer sonar. Las horas, en segundos del AudioContext. `id`: para soltar o sacar ese sonido después. */
export type EngineEvent =
  | { type: 'note'; id: number; midi: number; time: number; length: number; strength: number }
  | { type: 'organ'; id: number; midi: number; time: number; length: number; strength: number }
  | { type: 'pad'; notes: [midi: number, strength: number][]; time: number; length: number }
  | { type: 'hold'; tonic: number; time: number }
  | { type: 'release'; time: number }
  | { type: 'click'; time: number; accent: 'strong' | 'half' | 'weak'; counting: boolean }
  | { type: 'hit'; id: number; take: number; time: number; rate: number; gain: number; chain: Chain }
  | { type: 'swell'; from: number; to: number; time: number; length: number }
  | { type: 'off'; id: number; time: number };

/** Una grabación en 16 bits: ocupa la mitad. `scale`: por cuánto multiplicar. `right`: vacío si es de un solo canal. `loop`: en cuadros. */
export type Sample = { left: Int16Array; right: Int16Array | null; rate: number; scale: number; loop?: [start: number, end: number] };
export type Stems = Record<Stem, [left: Float32Array, right: Float32Array]>;
