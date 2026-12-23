import { RotateCw } from 'lucide-react';
import { CONNECTION_TEXT } from '@/components/play/ConnectionBar';
import Button from '@/components/ui/Button';
import type { ServiceNotice as Notice } from '@/lib/serviceWatch';

/** Está siempre montado: los lectores de pantalla solo anuncian lo que cambia adentro de algo que ya estaba. */
export default function ServiceNotice({ notice, onRetry }: { notice: Notice; onRetry: () => void }) {
  return (
    <div
      className={
        notice
          ? 'flex min-h-15 items-center justify-between gap-2 rounded-[18px] border border-border bg-surface py-2 pr-2 pl-4'
          : 'sr-only'
      }>
      <p role='status' className={`text-[13px] ${notice === 'offline' ? 'font-semibold text-warning' : 'text-muted'}`}>
        {notice && CONNECTION_TEXT[notice]}
      </p>
      {notice === 'offline' && (
        <Button variant='ghost' icon={RotateCw} onClick={onRetry} className='shrink-0'>
          Reintentar
        </Button>
      )}
    </div>
  );
}
