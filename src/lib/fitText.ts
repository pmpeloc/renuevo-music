export type Fit = { columns: number; size: number };
export type Box = { width: number; height: number };
/** Alturas de una sección, en `em`: su título y cada renglón. */
export type Block = { title: number; lines: number[] };
/** Lo que mide una canción sin cortar renglones, en `em`. */
export type Measure = { widest: number; blocks: Block[] };
/** Un tramo de una sección: los renglones de `from` a `to`, sin incluir el último. */
export type Piece = { section: number; from: number; to: number };

/** Separación entre columnas, en px. */
export const COLUMN_GAP = 10;
const MIN_SIZE = 11;
const MAX_SIZE = 30;
// Los navegadores redondean cada letra: sin este margen, lo que «entra justo» a veces corta un renglón.
const SAFETY = 1.02;

/**
 * La letra más grande con la que entra todo, y con cuántas columnas; si empatan, menos columnas. `null` si no entra ni
 * con `min`. Si entra con una letra, tiene que entrar con las más chicas.
 */
export function bestFit(o: {
  columns: number[];
  min: number;
  max: number;
  fits(columns: number, size: number): boolean;
}): Fit | null {
  let best: Fit | null = null;
  for (const columns of [...o.columns].sort((a, b) => a - b)) {
    let low = best ? best.size + 1 : o.min;
    let high = o.max;
    while (low <= high) {
      const size = Math.floor((low + high) / 2);
      if (o.fits(columns, size)) {
        best = { columns, size };
        low = size + 1;
      } else {
        high = size - 1;
      }
    }
  }
  return best;
}

/**
 * Reparte las secciones en columnas de `height`. Una sección pasa entera a la columna siguiente; solo se parte la que no
 * entra ni sola. `extra` es lo que cada tramo suma a su título y sus renglones. Todo en la misma unidad.
 */
export function packColumns(blocks: Block[], height: number, extra: number): Piece[][] {
  const columns: Piece[][] = [];
  let left = 0;
  const open = () => {
    columns.push([]);
    left = height;
  };

  blocks.forEach(({ title, lines }, section) => {
    const whole = title + extra + lines.reduce((sum, line) => sum + line, 0);
    const splits = whole > height;
    // Para empezar una sección partida al pie de una columna, que entren al menos dos renglones.
    const start = splits ? title + extra + (lines[0] ?? 0) + (lines[1] ?? 0) : whole;
    if (!columns.length || (start > left && columns[columns.length - 1].length)) open();

    let from = 0;
    do {
      if (from) open();
      let used = title + extra;
      let to = from;
      while (to < lines.length && (to === from || used + lines[to] <= left)) used += lines[to++];
      columns[columns.length - 1].push({ section, from, to });
      left -= used;
      from = to;
    } while (from < lines.length);
  });
  return columns;
}

const columnWidth = (box: Box, columns: number) => (box.width - COLUMN_GAP * (columns - 1)) / columns;
/** Apaisada entran hasta cuatro columnas; vertical, dos. */
const columnChoices = (box: Box) => (box.width > box.height ? [1, 2, 3, 4] : [1, 2]);

export const lineFits = (widest: number, box: Box, columns: number, size: number) =>
  widest * size * SAFETY <= columnWidth(box, columns);

/** Cómo mostrar la canción entera en una pantalla, sin cortar renglones. `null` si no entra. */
export function fitWhole({ widest, blocks }: Measure, box: Box, extra: number): Fit | null {
  return bestFit({
    columns: columnChoices(box),
    min: MIN_SIZE,
    max: MAX_SIZE,
    fits: (columns, size) =>
      lineFits(widest, box, columns, size) && packColumns(blocks, pageHeight(box, size), extra).length <= columns,
  });
}

/** El alto de la pantalla en `em`, con el mismo margen. */
export const pageHeight = (box: Box, size: number) => box.height / size / SAFETY;

/** Cuántas columnas entran por página con esa letra. */
export function columnsAt({ widest }: Pick<Measure, 'widest'>, box: Box, size: number): number {
  return Math.max(1, ...columnChoices(box).filter((columns) => lineFits(widest, box, columns, size)));
}
