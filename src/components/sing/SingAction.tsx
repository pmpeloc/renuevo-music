import Link from 'next/link';
import { Piano } from 'lucide-react';
import { singHref, type ChartPlace } from '@/lib/chartLinks';

type SingActionProps = {
  title: string;
  place: ChartPlace;
  /** `false`: sin acordes. Se ofrece igual, porque ahí se pueden cargar o sacar el tono cantando. */
  hasChart: boolean | null;
};

/** Abre la canción en Modo ensayo, con el mismo ícono del menú. */
export default function SingAction({ title, place, hasChart }: SingActionProps) {
  return (
    <Link
      href={singHref(place)}
      aria-label={`Modo ensayo: «${title}»`}
      title='Modo ensayo'
      className={`inline-flex size-11 shrink-0 items-center justify-center rounded-xl transition-colors ${
        hasChart === false ? 'text-muted hover:bg-surface-2 hover:text-text' : 'text-accent-text hover:bg-tint hover:text-accent-soft'
      }`}>
      <Piano size={20} aria-hidden='true' />
    </Link>
  );
}
