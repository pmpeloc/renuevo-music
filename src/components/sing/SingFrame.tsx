import type { ReactNode } from 'react';
import PlayHeader, { type HeaderStep } from '@/components/play/PlayHeader';
import Skeleton from '@/components/ui/Skeleton';

type SingFrameProps = {
  title?: string;
  /** La lista de donde vino: la de elegir canción o la de un servicio. */
  backHref?: string;
  /** Tono y capo. */
  details?: ReactNode;
  /** La canción anterior y la siguiente, en un servicio. */
  step?: HeaderStep;
  /** Abre los ajustes. Sin esto no aparecen. */
  onSettings?: () => void;
  /** Debajo del título: el recorrido o la cuenta. */
  strip?: ReactNode;
  /** Cuánto va de la canción: una línea a todo el ancho. */
  progress?: ReactNode;
  /** La barra de abajo. */
  dock?: ReactNode;
  /** La barra es de una sola línea: queda abajo también con el celular acostado. */
  slim?: boolean;
  /** Al costado, solo en pantallas anchas. */
  aside?: ReactNode;
  children: ReactNode;
};

/** Qué dice el enlace que vuelve a `backHref`. */
export const backText = (backHref: string) => {
  if (backHref.startsWith('/service/')) return 'Volver al servicio';
  return backHref === '/perfil' ? 'Volver a Perfil' : 'Elegir otra canción';
};

/** La pantalla entera, sin el menú: la letra se queda con todo el lugar que se pueda. */
export default function SingFrame({ title = '', backHref = '/cantar', details, step, onSettings, strip, progress, dock, slim = false, aside, children }: SingFrameProps) {
  return (
    <div className='fixed inset-0 flex flex-col bg-bg'>
      <PlayHeader backHref={backHref} backLabel={backText(backHref)} title={title} details={details} step={step} onView={onSettings}>
        {strip}
      </PlayHeader>
      {progress}
      {/* Con el celular acostado los controles pasan al costado: la letra se queda con todo el alto. */}
      <div className={`flex min-h-0 flex-1 flex-col ${slim ? '' : 'short:flex-row'}`}>
        <div className='flex min-h-0 min-w-0 flex-1'>
          <main
            className={`mx-auto flex min-h-0 w-full max-w-[640px] flex-1 flex-col gap-3 overflow-y-auto px-3 pt-2 short:max-w-none ${
              dock ? '' : 'pb-[max(16px,env(safe-area-inset-bottom))]'
            }`}>
            {children}
          </main>
          {aside && <aside className='hidden w-[312px] shrink-0 overflow-y-auto border-l border-border p-5 lg:block'>{aside}</aside>}
        </div>
        {dock &&
          (slim ? (
            dock
          ) : (
            // Al revés: si no entra todo, lo que se ve primero es el botón de empezar.
            <div className='shrink-0 short:flex short:w-[272px] short:flex-col-reverse short:overflow-y-auto short:border-l short:border-border short:bg-surface-2'>
              <div>{dock}</div>
            </div>
          ))}
      </div>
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
