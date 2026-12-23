import { parseChart } from '@/lib/chart';
import type { MusicalKey } from '@/types';
import ChartLine from './ChartLine';

type ChartPreviewProps = {
  body: string;
  /** Sin tono elegido se muestran los acordes como están escritos. */
  originalKey: MusicalKey | null;
};

export default function ChartPreview({ body, originalKey }: ChartPreviewProps) {
  const { sections, route } = parseChart(body).chart;
  const key = originalKey ?? 'C';

  if (!sections.length) {
    return <p className='text-[15px] leading-relaxed text-muted'>Acá se va a ver la canción a medida que la cargás.</p>;
  }
  return (
    <div className='flex flex-col gap-3'>
      <p className='text-[13px] text-muted'>
        Recorrido: <span className='text-text'>{route.map((id) => sections.find((section) => section.id === id)?.title ?? id).join(' · ')}</span>
      </p>
      {sections.map((section) => (
        <section key={section.id} className='text-[15px] leading-[1.22] whitespace-pre-wrap text-text'>
          <h3 className='mb-1 text-[13px] font-bold text-muted'>{section.title}</h3>
          {section.lines.map((line, i) => (
            <ChartLine key={i} line={line} original={key} sounding={key} capo={0} notation='american' content='both' />
          ))}
        </section>
      ))}
    </div>
  );
}
