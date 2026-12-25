'use client';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';

/**
 * Pide confirmación antes de salir con cambios sin guardar: por un enlace de la app, con «atrás» del teléfono o
 * cerrando la pestaña (ahí pregunta el navegador). `leaving` dice si hay que mostrar la pregunta.
 * Con `closing: false`, cerrar la pestaña no pregunta: lo que se pierde es solo una prueba.
 */
export function useLeaveGuard(dirty: boolean, { closing = true } = {}) {
  const router = useRouter();
  // A dónde quería ir: la dirección del enlace, o 'back'.
  const [target, setTarget] = useState<string | null>(null);
  const guarded = useRef(false);
  const confirmed = useRef(false);
  // Con la pregunta abierta: si se guarda ahí mismo, de la entrada repetida se ocupa `leave`.
  const asking = useRef(false);

  useEffect(() => {
    // Una entrada repetida en el historial: el primer «atrás» la gasta y da tiempo a preguntar. Lleva el mismo
    // `history.state` para que el router de Next la trate como esta misma pantalla.
    if (dirty && !guarded.current) {
      window.history.pushState(window.history.state, '', window.location.href);
      guarded.current = true;
    } else if (!dirty && guarded.current && !asking.current) {
      guarded.current = false;
      window.history.back();
    }
    if (!dirty) return;

    function onPopState() {
      if (confirmed.current) return;
      guarded.current = false;
      asking.current = true;
      setTarget('back');
    }
    function onClick(event: MouseEvent) {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = (event.target as Element | null)?.closest?.<HTMLAnchorElement>('a[href]');
      if (!link || link.target === '_blank' || link.origin !== window.location.origin) return;
      event.preventDefault();
      event.stopPropagation();
      asking.current = true;
      setTarget(link.pathname + link.search + link.hash);
    }
    function onBeforeUnload(event: BeforeUnloadEvent) {
      event.preventDefault();
    }

    window.addEventListener('popstate', onPopState);
    window.addEventListener('click', onClick, true);
    if (closing) window.addEventListener('beforeunload', onBeforeUnload);
    return () => {
      window.removeEventListener('popstate', onPopState);
      window.removeEventListener('click', onClick, true);
      window.removeEventListener('beforeunload', onBeforeUnload);
    };
  }, [dirty, closing]);

  function stay() {
    asking.current = false;
    if (target === 'back') {
      window.history.pushState(window.history.state, '', window.location.href);
      guarded.current = true;
    }
    setTarget(null);
  }

  function leave() {
    if (!target) return;
    confirmed.current = true;
    if (target === 'back') window.history.back();
    else router.replace(target); // en lugar de la entrada repetida
  }

  return { leaving: target !== null, stay, leave };
}
