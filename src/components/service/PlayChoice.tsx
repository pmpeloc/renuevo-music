import Link from 'next/link';
import { AudioLines, Hand, type LucideIcon } from 'lucide-react';
import Sheet from '@/components/ui/Sheet';
import { multitrackHref, playHref, type ChartPlace } from '@/lib/chartLinks';

type PlayChoiceProps = {
  title: string;
  place: ChartPlace;
  /** Quién está transmitiendo desde otro dispositivo. */
  sender: string | null;
  onClose: () => void;
};

/** Cómo tocar una canción que tiene sus instrumentos por separado. */
export default function PlayChoice({ title, place, sender, onClose }: PlayChoiceProps) {
  const options: [href: string, icon: LucideIcon, name: string, text: string][] = [
    [
      multitrackHref(place),
      AudioLines,
      'Modo Multitrack',
      sender ? `${sender} está transmitiendo: tu pantalla avanza sola con lo que suena ahí.` : 'Suena la banda del video y la letra avanza sola. Podés transmitir el avance a los demás.',
    ],
    [playHref(place), Hand, 'Modo Manual', 'Los acordes y la letra, sin sonido. Avanzás vos.'],
  ];
  return (
    <Sheet open onClose={onClose} title={title}>
      <ul className='flex flex-col gap-2'>
        {options.map(([href, Icon, name, text]) => (
          <li key={name}>
            <Link href={href} className='flex min-h-16 items-center gap-3.5 rounded-2xl border border-border bg-surface-2 px-4 py-3 hover:border-border-strong'>
              <Icon size={24} aria-hidden='true' className='shrink-0 text-accent-text' />
              <span className='flex min-w-0 flex-col'>
                <span className='text-base font-semibold text-text'>{name}</span>
                <span className='text-[13px] leading-snug text-muted'>{text}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </Sheet>
  );
}
