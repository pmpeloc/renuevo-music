'use client';

import { useEffect, useState } from 'react';
import Button from '@/components/ui/Button';

const SHOWN_FOR = 10_000;

type KeyNoticeProps = {
  /** `n` cambia con cada aviso: el siguiente empieza de cero. */
  change: { n: number; text: string } | null;
  /** `false` si alguien tocó la canción después. Si no se pudo, falla. */
  onUndo: () => Promise<boolean>;
  onDone: () => void;
};

/** «Ahora en A · lo cambió Caro». Va debajo de los acordes, en su propio lugar: no tapa la letra ni la corre. */
export default function KeyNotice({ change, onUndo, onDone }: KeyNoticeProps) {
  return (
    <div aria-live='polite' className='shrink-0'>
      {change && <Announcement key={change.n} text={change.text} onUndo={onUndo} onDone={onDone} />}
    </div>
  );
}

function Announcement({ text, onUndo, onDone }: { text: string } & Pick<KeyNoticeProps, 'onUndo' | 'onDone'>) {
  const [undoing, setUndoing] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    if (undoing) return;
    const timer = setTimeout(onDone, SHOWN_FOR);
    return () => clearTimeout(timer);
  }, [undoing, problem, onDone]);

  async function undo() {
    setUndoing(true);
    try {
      if (!(await onUndo())) setProblem('Ya lo cambiaron de nuevo');
    } catch {
      setProblem('No se pudo deshacer. Revisá la conexión.');
    }
    setUndoing(false);
  }

  return (
    <div className='flex items-center justify-between gap-3 border-t border-tint-border bg-tint px-4 pt-2 pb-[max(8px,env(safe-area-inset-bottom))]'>
      <p className='min-w-0 font-display text-xl leading-tight font-semibold text-accent-soft'>{problem ?? text}</p>
      {!problem && (
        <Button variant='secondary' className='shrink-0' loading={undoing} onClick={undo}>
          Deshacer
        </Button>
      )}
    </div>
  );
}
