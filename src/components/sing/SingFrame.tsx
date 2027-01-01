import type { ReactNode } from 'react';
import PlayHeader from '@/components/play/PlayHeader';
import Skeleton from '@/components/ui/Skeleton';

type SingFrameProps = {
  title?: string;
  /** La lista de donde vino: la de elegir canción o la de un servicio. */
  backHref?: string;
  /** Tono y capo. */
  details?: ReactNode;
  /** Abre los ajustes. Sin esto no aparecen. */
  onSettings?: () => void;
  /** Debajo del título: el recorrido o la cuenta. */
  strip?: ReactNode;
  /** La barra de abajo. */
  dock?: ReactNode;
  children: ReactNode;
};

/** Qué dice el enlace que vuelve a `backHref`. */
export const backText = (backHref: string) => {
  if (backHref.startsWith('/service/')) return 'Volver al servicio';
  return backHref === '/perfil' ? 'Volver a Perfil' : 'Elegir otra canción';
};

/** La pantalla entera, sin el menú: la letra se queda con todo el lugar que se pueda. */
export default function SingFrame({ title = '', backHref = '/cantar', details, onSettings, strip, dock, children }: SingFrameProps) {
  return (
    <div className='fixed inset-0 flex flex-col bg-bg'>
      <PlayHeader backHref={backHref} backLabel={backText(backHref)} title={title} details={details} onView={onSettings}>
        {strip}
      </PlayHeader>
      <main
        className={`mx-auto flex min-h-0 w-full max-w-[640px] flex-1 flex-col gap-3 overflow-y-auto px-3 pt-2 ${
          dock ? '' : 'pb-[max(16px,env(safe-area-inset-bottom))]'
        }`}>
        {children}
      </main>
      {dock}
    </div>
  );
}

export function SingLoading() {
  return (
    <div role='status' aria-label='Cargando la canción' className='flex flex-col gap-3'>
      <Skeleton className='h-8 w-56' />
      <Skeleton className='h-72 rounded-[14px]' />
      <Skeleton className='h-13' />
    </div>
  );
}
