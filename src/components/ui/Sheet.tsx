'use client';

import { useEffect, useId, useRef, useSyncExternalStore, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import IconButton from './IconButton';

type SheetProps = {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  footer?: ReactNode;
  /** id de un texto dentro del sheet que describe su propósito. */
  describedBy?: string;
};

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

// Pila de sheets abiertos: solo el de arriba responde a Escape y atrapa el Tab,
// así un ConfirmDialog abierto sobre otro sheet no cierra los dos.
const openSheets: object[] = [];

const noopSubscribe = () => () => {};

// El portal necesita document: en el servidor y durante la hidratación no se monta.
function useIsClient() {
  return useSyncExternalStore(noopSubscribe, () => true, () => false);
}

export default function Sheet({ open, onClose, title, children, footer, describedBy }: SheetProps) {
  const isClient = useIsClient();
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!open || !isClient) return;

    const previousFocus = document.activeElement as HTMLElement | null;
    const panel = panelRef.current;

    // Foco al primer control del contenido (o del pie); si no hay, al botón de cerrar.
    // Si un hijo ya tomó el foco con autoFocus, se respeta.
    if (panel && !panel.contains(document.activeElement)) {
      const first =
        contentRef.current?.querySelector<HTMLElement>(FOCUSABLE) ??
        panel.querySelector<HTMLElement>(FOCUSABLE);
      first?.focus();
    }

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const token = {};
    openSheets.push(token);

    function handleKeyDown(event: KeyboardEvent) {
      if (openSheets[openSheets.length - 1] !== token) return;
      if (event.key === 'Escape') {
        onCloseRef.current();
        return;
      }
      if (event.key !== 'Tab' || !panel) return;

      // Mantiene el foco dentro del sheet mientras está abierto.
      const focusables = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE));
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      openSheets.splice(openSheets.indexOf(token), 1);
      document.body.style.overflow = previousOverflow;
      previousFocus?.focus?.();
    };
  }, [open, isClient]);

  if (!open || !isClient) return null;

  // Las animaciones de entrada van con motion-safe: con prefers-reduced-motion el sheet aparece sin movimiento.
  return createPortal(
    <div
      className='fixed inset-0 z-50 flex flex-col justify-end bg-black/60 motion-safe:animate-[sheet-fade_0.2s_ease-out] lg:items-center lg:justify-center lg:p-6'
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}>
      <div
        ref={panelRef}
        role='dialog'
        aria-modal='true'
        aria-labelledby={titleId}
        aria-describedby={describedBy}
        className='flex max-h-[90dvh] w-full flex-col rounded-t-[24px] border-t border-field-border bg-surface shadow-[0_-12px_40px_rgba(0,0,0,0.45)] motion-safe:animate-[sheet-up_0.28s_cubic-bezier(0.32,0.72,0,1)] lg:max-w-[520px] lg:rounded-[24px] lg:border lg:shadow-[0_24px_60px_rgba(0,0,0,0.5)] lg:motion-safe:animate-[sheet-fade_0.2s_ease-out]'>
        <span
          aria-hidden='true'
          className='mt-2 h-[5px] w-10 self-center rounded-full bg-border-strong lg:hidden'
        />
        <div className='flex items-center justify-between gap-3 pt-2 pr-2 pl-4 lg:pt-4 lg:pl-6'>
          <h2 id={titleId} className='font-display text-xl font-semibold text-text'>
            {title}
          </h2>
          <IconButton label='Cerrar' icon={X} onClick={onClose} />
        </div>
        <div ref={contentRef} className='flex min-h-0 flex-1 flex-col'>
          <div className='min-h-0 overflow-y-auto px-4 pt-2 pb-4 lg:px-6'>{children}</div>
          {footer && (
            <div className='border-t border-border px-4 pt-3 pb-[max(16px,env(safe-area-inset-bottom))] lg:px-6 lg:pb-5'>
              {footer}
            </div>
          )}
        </div>
        {!footer && <div aria-hidden='true' className='pb-[env(safe-area-inset-bottom)]' />}
      </div>
    </div>,
    document.body,
  );
}
