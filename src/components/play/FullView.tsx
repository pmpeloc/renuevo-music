'use client';

import { useEffect, useImperativeHandle, useMemo, useRef, useState, type MouseEvent, type Ref } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { ChartView } from '@/components/chart/ChartLine';
import IconButton from '@/components/ui/IconButton';
import type { Section } from '@/lib/chart';
import {
  COLUMN_GAP,
  columnsAt,
  fitWhole,
  lineFits,
  packColumns,
  pageHeight,
  type Box,
  type Measure,
  type Piece,
} from '@/lib/fitText';
import type { ViewHandle } from './ListView';
import PlaySection, { SECTION_EXTRA } from './PlaySection';

export type FullFit = {
  size: number;
  /** Entra toda en una pantalla, sin páginas. */
  whole: boolean;
};

type FullViewProps = {
  ref: Ref<ViewHandle>;
  sections: Section[];
  view: ChartView;
  /** La letra elegida; `null`, la más grande con la que entra todo. */
  size: number | null;
  current: string | null;
  onReach: (sectionId: string) => void;
  onFit: (fit: FullFit) => void;
};

type Layout = FullFit & { columns: number; pages: Piece[][][]; wraps: boolean };

// Si no entra en una pantalla ni con la letra mínima, se pasa a páginas con una que se lea bien.
const PAGE_SIZE = 16;
const MEASURE_SIZE = 20;
const PAGER_HEIGHT = 48;

/** Dibuja la canción sin que se vea y avisa cuánto mide. Con `width`, cortando los renglones largos a ese ancho. */
function Measurer({
  sections,
  view,
  size,
  width,
  onMeasure,
}: {
  sections: Section[];
  view: ChartView;
  size: number;
  width?: number;
  onMeasure: (measure: Measure & { size: number; width?: number }) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);

  // El observador avisa al empezar, si cambia la tipografía y, por las dependencias, si cambian los acordes.
  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    const observer = new ResizeObserver(() => {
      const height = (el: Element) => el.getBoundingClientRect().height / size;
      onMeasure({
        size,
        width,
        widest: root.getBoundingClientRect().width / size,
        blocks: [...root.children].map((section) => {
          const [title, ...lines] = [...section.children].map(height);
          return { title, lines };
        }),
      });
    });
    observer.observe(root);
    return () => observer.disconnect();
  }, [sections, view, size, width, onMeasure]);

  return (
    <div
      ref={ref}
      aria-hidden='true'
      className={`pointer-events-none invisible absolute top-0 left-0 ${width ? 'whitespace-pre-wrap' : 'w-max whitespace-pre'}`}
      style={{ fontSize: size, width }}>
      {sections.map((section) => (
        <PlaySection key={section.id} section={section} view={view} />
      ))}
    </div>
  );
}

const startsBy = (page: Piece[][], anchor: Piece) => {
  const first = page[0]?.[0];
  return !first || first.section < anchor.section || (first.section === anchor.section && first.from <= anchor.from);
};

export default function FullView({ ref, sections, view, size: chosen, current, onReach, onFit }: FullViewProps) {
  const root = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<Box | null>(null);
  const [natural, setNatural] = useState<Measure | null>(null);
  const [wrapped, setWrapped] = useState<(Measure & { size: number; width?: number }) | null>(null);
  // Lo primero que se está leyendo, y no el número de página: al girar el teléfono las páginas cambian.
  const [anchor, setAnchor] = useState<Piece>({ section: 0, from: 0, to: 0 });

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      setBox({ width, height });
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const best = useMemo(() => box && natural && fitWhole(natural, box, SECTION_EXTRA), [box, natural]);
  const whole = best !== null && (chosen === null || chosen <= best.size);
  const size = whole ? best.size : (chosen ?? PAGE_SIZE);
  const columns = whole ? best.columns : box && natural ? columnsAt(natural, box, size) : 1;
  // Con una sola columna, un renglón más largo que la pantalla sí se corta, y hay que volver a medir.
  const wraps = !whole && !!box && !!natural && !lineFits(natural.widest, box, columns, size);

  const layout = useMemo((): Layout | null => {
    if (!box || !natural) return null;
    const area = whole ? box : { ...box, height: box.height - PAGER_HEIGHT };
    const measure = !wraps ? natural : wrapped?.size === size && wrapped.width === box.width ? wrapped : null;
    if (!measure) return null;
    const packed = packColumns(measure.blocks, pageHeight(area, size), SECTION_EXTRA);
    const pages: Piece[][][] = [];
    for (let i = 0; i < packed.length; i += columns) pages.push(packed.slice(i, i + columns));
    return { size, whole: pages.length <= 1, columns, pages, wraps };
  }, [box, natural, wrapped, whole, size, columns, wraps]);

  useEffect(() => {
    if (layout) onFit({ size: layout.size, whole: layout.whole });
  }, [layout, onFit]);

  let page = 0;
  layout?.pages.forEach((candidate, i) => {
    if (startsBy(candidate, anchor)) page = i;
  });
  const shown = layout?.pages[page] ?? [];

  function turn(by: 1 | -1) {
    const next = layout?.pages[page + by];
    const first = next?.[0]?.[0];
    if (!next || !first) return;
    setAnchor(first);
    if (!next.flat().some((piece) => sections[piece.section]?.id === current)) onReach(sections[first.section].id);
  }

  useImperativeHandle(ref, () => ({
    goTo(id) {
      const target = layout?.pages.find((candidate) =>
        candidate.flat().some((piece) => piece.from === 0 && sections[piece.section]?.id === id),
      );
      if (target?.[0]?.[0]) setAnchor(target[0][0]);
    },
  }));

  function handleTap(event: MouseEvent<HTMLDivElement>) {
    const { top, height } = event.currentTarget.getBoundingClientRect();
    turn(event.clientY - top > height / 2 ? 1 : -1);
  }

  return (
    <div className='h-full px-3 pb-1'>
      <div ref={root} className='relative h-full overflow-hidden [text-rendering:geometricPrecision]'>
        <Measurer sections={sections} view={view} size={MEASURE_SIZE} onMeasure={setNatural} />
        {wraps && box && (
          <Measurer sections={sections} view={view} size={size} width={box.width} onMeasure={setWrapped} />
        )}

        {layout && (
          <div className='flex h-full flex-col'>
            <div
              onClick={handleTap}
              className={`flex min-h-0 flex-1 overflow-hidden text-text ${layout.wraps ? 'whitespace-pre-wrap' : 'whitespace-pre'}`}
              style={{ fontSize: layout.size, gap: COLUMN_GAP }}>
              {Array.from({ length: layout.columns }, (_, i) => (
                <div key={i} className='min-w-0 flex-1'>
                  {(shown[i] ?? []).map(({ section: index, from, to }) => {
                    const section = sections[index];
                    return (
                      section && (
                        <PlaySection
                          key={`${section.id}-${from}`}
                          section={{ ...section, lines: section.lines.slice(from, to) }}
                          view={view}
                          current={section.id === current}
                          continued={from > 0}
                        />
                      )
                    );
                  })}
                </div>
              ))}
            </div>
            {!layout.whole && (
              <div className='flex h-12 shrink-0 items-center justify-center gap-3'>
                <IconButton
                  label='Página anterior'
                  icon={ChevronLeft}
                  disabled={page === 0}
                  onClick={() => turn(-1)}
                />
                <span aria-live='polite' className='text-sm text-muted'>
                  {page + 1} de {layout.pages.length}
                </span>
                <IconButton
                  label='Página siguiente'
                  icon={ChevronRight}
                  disabled={page === layout.pages.length - 1}
                  onClick={() => turn(1)}
                />
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
