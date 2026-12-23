import ChartLine, { type ChartView } from '@/components/chart/ChartLine';
import type { Section } from '@/lib/chart';

/** Lo que cada sección suma a la altura de su título y sus renglones, en `em`: los márgenes de abajo. */
export const SECTION_EXTRA = 1;

type PlaySectionProps = { section: Section; view: ChartView; current?: boolean; continued?: boolean };

/** Una sección de la canción. Todo en `em`; su primer hijo es el título y cada uno de los demás, un renglón. */
export default function PlaySection({ section, view, current = false, continued = false }: PlaySectionProps) {
  return (
    <section
      data-section={section.id}
      className={`mb-[0.3em] scroll-mt-1 rounded-[0.5em] px-[0.45em] pt-[0.3em] pb-[0.4em] leading-[1.22] ${
        current ? 'bg-tint ring-1 ring-tint-border ring-inset' : ''
      }`}>
      <h2 className={`text-[0.8em] leading-[1.4] font-bold ${current ? 'text-accent-soft' : 'text-muted'}`}>
        {section.title}
        {continued && ' (sigue)'}
      </h2>
      {section.lines.map((line, i) => (
        <ChartLine key={i} line={line} {...view} />
      ))}
    </section>
  );
}
