import Link from 'next/link';
import { FilePlus2, Play } from 'lucide-react';
import { editHref, playHref, type ChartPlace } from '@/lib/chartLinks';

type ChartActionProps = {
  title: string;
  place: ChartPlace;
  /** `null`: no se sabe si tiene acordes; no se ofrece nada. */
  hasChart: boolean | null;
  /** Clase que decide desde qué ancho se ve el texto; siempre lo tienen los lectores de pantalla. */
  labelClass?: string;
};

export default function ChartAction({ title, place, hasChart, labelClass = 'hidden' }: ChartActionProps) {
  if (hasChart === null) return null;
  const Icon = hasChart ? Play : FilePlus2;
  const text = hasChart ? 'Tocar' : 'Agregar acordes';
  return (
    <Link
      href={hasChart ? playHref(place) : editHref(place)}
      aria-label={`${text}: «${title}»`}
      title={text}
      className={`inline-flex h-11 min-w-11 shrink-0 items-center justify-center gap-2 rounded-xl text-[15px] font-semibold transition-colors ${
        hasChart ? 'text-accent-text hover:bg-tint hover:text-accent-soft' : 'text-muted hover:bg-surface-2 hover:text-text'
      }`}>
      <Icon size={20} aria-hidden='true' className='shrink-0' />
      <span className={labelClass}>{text}</span>
    </Link>
  );
}
