import type { Song, SongChart } from '../types/index.ts';

export type ChartStatus = Pick<SongChart, 'source' | 'reviewed'>;
export type ChartState = 'missing' | 'unreviewed' | 'ready';
export type CompletionRow = { song: Song; uses: number; state: ChartState; done: boolean };

export function chartState(chart: ChartStatus | undefined): ChartState {
  if (!chart) return 'missing';
  return chart.reviewed ? 'ready' : 'unreviewed';
}

/** Primero las que faltan —sin acordes de Cifra Club ni revisados— y, en cada grupo, las más usadas. */
export function completionList(
  songs: Song[],
  uses: Map<string, number>,
  charts: Map<string, ChartStatus>,
): { rows: CompletionRow[]; done: number } {
  const rows = songs.map((song) => {
    const chart = charts.get(song.id);
    return {
      song,
      uses: uses.get(song.id) ?? 0,
      state: chartState(chart),
      done: !!chart && (chart.reviewed || chart.source === 'cifraclub'),
    };
  });
  rows.sort(
    (a, b) => Number(a.done) - Number(b.done) || b.uses - a.uses || a.song.title.localeCompare(b.song.title, 'es'),
  );
  return { rows, done: rows.filter((row) => row.done).length };
}
