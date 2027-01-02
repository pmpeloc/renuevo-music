import type { ReactNode } from 'react';
import { Radio } from 'lucide-react';

/** Una línea sobre los controles: quién transmite, y qué se puede hacer. */
export default function AirBar({ on, text, action }: { on: boolean; text: string; action?: ReactNode }) {
  return (
    <div className='shrink-0 border-t border-border bg-surface-2 px-3 py-1'>
      <div className='mx-auto flex min-h-11 max-w-[640px] items-center justify-between gap-3'>
        <p role='status' className={`flex min-w-0 items-center gap-2 text-[15px] leading-tight ${on ? 'font-semibold text-text' : 'text-muted'}`}>
          <Radio size={20} aria-hidden='true' className={`shrink-0 ${on ? 'text-accent-text' : ''}`} />
          <span className='min-w-0'>{text}</span>
        </p>
        {action}
      </div>
    </div>
  );
}
