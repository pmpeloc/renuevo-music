'use client';
import { useEffect } from 'react';

/** Mantiene la pantalla prendida mientras se usa. Si el teléfono no lo permite, no pasa nada. */
export function useWakeLock(active = true) {
  useEffect(() => {
    if (!active || !('wakeLock' in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let closed = false;

    // El sistema lo suelta al salir de la app o apagar la pantalla: se vuelve a pedir al regresar.
    async function request() {
      if (document.visibilityState !== 'visible' || (lock && !lock.released)) return;
      try {
        const granted = await navigator.wakeLock.request('screen');
        if (closed) void granted.release();
        else lock = granted;
      } catch {
        // Batería baja o permiso negado.
      }
    }

    void request();
    document.addEventListener('visibilitychange', request);
    return () => {
      closed = true;
      document.removeEventListener('visibilitychange', request);
      void lock?.release();
    };
  }, [active]);
}
