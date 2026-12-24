import type { ReactNode } from 'react';
import { Minus, Plus } from 'lucide-react';
import IconButton from './IconButton';

/** Un valor con sus botones de menos y más. */
export default function Stepper({
  less,
  more,
  value,
  onLess,
  onMore,
}: {
  less: string;
  more: string;
  value: ReactNode;
  /** Sin la función, el botón queda deshabilitado: se llegó al límite. */
  onLess: (() => void) | false;
  onMore: (() => void) | false;
}) {
  return (
    <div className='inline-flex items-center rounded-xl border border-field-border'>
      <IconButton label={less} icon={Minus} disabled={!onLess} onClick={onLess || undefined} />
      <span aria-live='polite' className='min-w-14 text-center text-[15px] font-semibold text-text'>
        {value}
      </span>
      <IconButton label={more} icon={Plus} disabled={!onMore} onClick={onMore || undefined} />
    </div>
  );
}
