/** El tono y la fuerza de cada golpe del metrónomo. `half`: el cuarto pulso de un 6/8. */
export const CLICKS = { strong: [1760, 1], half: [1480, 0.85], weak: [1175, 0.72] } as const;
export type Accent = keyof typeof CLICKS;
/** Lo que dura, en segundos. */
export const CLICK_LENGTH = 0.08;

const triangle = (phase: number) => {
  const at = phase - Math.floor(phase);
  return at < 0.25 ? 4 * at : at < 0.75 ? 2 - 4 * at : 4 * at - 4;
};

/** El sonido de un golpe, `t` segundos después de que empieza. */
export function clickAt(t: number, pitch: number, strength: number): number {
  const shape = (strength: number) => (t < 0.001 ? (strength * t) / 0.001 : strength * (0.0005 / strength) ** Math.min(1, (t - 0.001) / 0.069));
  return triangle(pitch * t) * shape(strength) + triangle(2 * pitch * t) * shape(strength * 0.35);
}
