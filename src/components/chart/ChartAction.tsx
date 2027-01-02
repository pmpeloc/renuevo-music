import Link from 'next/link';
import { FilePlus2, Play } from 'lucide-react';
import { editHref, playHref, type ChartPlace } from '@/lib/chartLinks';

type ChartActionProps = {
  title: string;
  place: ChartPlace;
  /** `null`: no se sabe si tiene acordes; no se ofrece nada. */
  hasChart: boolean | null;
  /** Hay más de una forma de tocarla: pregunta. */
  onPlay?: () => void;
  /** Clase que decide desde qué ancho se ve el texto; siempre lo tienen los lectores de pantalla. */
  labelClass?: string;
};

export default function ChartAction({ title, place, hasChart, onPlay, labelClass = 'hidden' }: ChartActionProps) {
  if (hasChart === null) return null;
  const Icon = hasChart ? Play : FilePlus2;
  const text = hasChart ? 'Tocar' : 'Agregar acordes';
  const look = `inline-flex h-11 min-w-11 shrink-0 items-center justify-center gap-2 rounded-xl text-[15px] font-semibold transition-colors ${
    hasChart ? 'text-accent-text hover:bg-tint hover:text-accent-soft' : 'text-muted hover:bg-surface-2 hover:text-text'
  }`;
  const inside = (
    <>
      <Icon size={20} aria-hidden='true' className='shrink-0' />
      <span className={labelClass}>{text}</span>
    </>
  );
  if (hasChart && onPlay)
    return (
      <button type='button' aria-haspopup='dialog' aria-label={`${text}: «${title}»`} title={text} onClick={onPlay} className={look}>
        {inside}
      </button>
    );
  return (
    <Link
      href={hasChart ? playHref(place) : editHref(place)}
      aria-label={`${text}: «${title}»`}
      title={text}
      className={look}>
      {inside}
    </Link>
  );
}
