import type { Chart } from './chart.ts';

/** El recorrido de un servicio (`V1 C V2 C`) o, si no tiene o ya no existe ninguna de sus secciones, el habitual. */
export function resolveRoute(chart: Chart, override: string | null): string[] {
  const known = new Set(chart.sections.map(({ id }) => id));
  const ids = (override ?? '').split(/\s+/).filter((id) => known.has(id));
  return ids.length ? ids : chart.route;
}

/** Lo que va en `service_songs.route`. Igual al habitual es `null`: así sigue los cambios de la canción. */
export function routeToSave(chart: Chart, route: string[]): string | null {
  const text = route.join(' ');
  return text === chart.route.join(' ') ? null : text;
}
