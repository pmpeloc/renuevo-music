'use client';
import { useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';

export default function ServiceWorkerRegister() {
  const [updating, setUpdating] = useState(false);
  const pendingReload = useRef(false);
  // En plena reunión no se recarga nada: la versión nueva espera a que se salga de «Tocar». Tampoco mientras cantan ni
  // con los acordes abiertos, porque se perdería lo que se está escribiendo.
  const playing = ['/tocar', '/cantar', '/registro-vocal', '/acordes'].includes(usePathname());
  const playingRef = useRef(playing);

  function reloadWhenPossible() {
    if (playingRef.current || document.visibilityState !== 'visible') {
      pendingReload.current = true;
      return;
    }
    pendingReload.current = false;
    setUpdating(true);
    setTimeout(() => {
      if (playingRef.current) {
        // Entró a tocar mientras se avisaba.
        pendingReload.current = true;
        setUpdating(false);
      } else window.location.reload();
    }, 2000);
  }

  useEffect(() => {
    playingRef.current = playing;
    if (pendingReload.current) reloadWhenPossible();
  }, [playing]);

  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    // La primera vez que se abre la app no hay versión anterior: no hace falta recargar.
    let firstVisit = !navigator.serviceWorker.controller;

    navigator.serviceWorker
      .register('/sw.js')
      .then((reg) => {
        // Revisar actualizaciones cada vez que el usuario vuelve a la pestaña
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') {
            reg.update();
            // Si había un reload pendiente (app estaba en background), ejecutarlo ahora
            if (pendingReload.current) reloadWhenPossible();
          }
        });
      })
      .catch((err) => console.error('SW error:', err));

    // Escuchar el mensaje SW_UPDATED que manda el SW al activarse
    const handleMessage = (event: MessageEvent) => {
      if (event.data?.type !== 'SW_UPDATED') return;
      if (!firstVisit) reloadWhenPossible();
      firstVisit = false;
    };

    navigator.serviceWorker.addEventListener('message', handleMessage);
    return () => navigator.serviceWorker.removeEventListener('message', handleMessage);
  }, []);

  if (!updating) return null;

  return (
    <div
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        zIndex: 9999,
        background: 'var(--surface-2)',
        color: 'var(--text)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '10px',
        padding: '12px 16px',
        fontSize: '14px',
        fontWeight: 500,
      }}
    >
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        className='animate-spin motion-reduce:animate-none'
        style={{ flexShrink: 0 }}
      >
        <path d="M21 12a9 9 0 1 1-6.219-8.56" />
      </svg>
      Actualizando a la versión más reciente...
    </div>
  );
}
