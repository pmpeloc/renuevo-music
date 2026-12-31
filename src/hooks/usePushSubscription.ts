'use client';
import { useCallback, useEffect, useState } from 'react';

export type PushPermission = 'unknown' | 'unsupported' | 'default' | 'granted' | 'denied';

function isSupported() {
  return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}

async function registerSubscription(sub: PushSubscription, profileId: string) {
  const res = await fetch('/api/push', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ profileId, subscription: sub.toJSON() }),
  });
  if (!res.ok) throw new Error('No se pudo registrar la suscripción');
}

/**
 * Estado de los avisos push. Al montar solo lee el permiso y la suscripción que
 * ya existen: el permiso se pide únicamente dentro de `subscribe()`, que se
 * invoca desde un gesto del usuario (el interruptor de Perfil).
 */
export function usePushSubscription(profileId: string | undefined) {
  const [permission, setPermission] = useState<PushPermission>('unknown');
  const [active, setActive] = useState(false);

  useEffect(() => {
    if (!profileId || typeof window === 'undefined') return;
    if (!isSupported()) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setPermission('unsupported');
      return;
    }
    setPermission(Notification.permission);
    if (Notification.permission !== 'granted') return;

    let cancelled = false;
    (async () => {
      try {
        const reg = await navigator.serviceWorker.ready;
        const existing = await reg.pushManager.getSubscription();
        if (cancelled) return;
        setActive(!!existing);
        // Ya suscripto: asegurarse de que el servidor lo tenga.
        if (existing) await registerSubscription(existing, profileId);
      } catch (err) {
        console.warn('Push check error:', err);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [profileId]);

  /** Pide el permiso (si hace falta) y suscribe. Devuelve true si quedó activo. */
  const subscribe = useCallback(async (): Promise<boolean> => {
    if (!profileId || !isSupported()) return false;
    const result = await Notification.requestPermission();
    setPermission(result);
    if (result !== 'granted') return false;

    const reg = await navigator.serviceWorker.ready;
    const sub =
      (await reg.pushManager.getSubscription()) ??
      (await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!,
      }));
    await registerSubscription(sub, profileId);
    setActive(true);
    return true;
  }, [profileId]);

  /** Apaga los avisos de este dispositivo (el permiso del navegador queda como está). */
  const unsubscribe = useCallback(async (): Promise<void> => {
    if (!isSupported()) return;
    const reg = await navigator.serviceWorker.ready;
    const existing = await reg.pushManager.getSubscription();
    if (existing) {
      const res = await fetch('/api/push', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ endpoint: existing.endpoint }),
      });
      if (!res.ok) throw new Error('No se pudo quitar la suscripción');
      await existing.unsubscribe();
    }
    setActive(false);
  }, []);

  /** Muestra un aviso solo en este dispositivo, sin pasar por el servidor. Mismas opciones que public/sw.js. */
  const sendTest = useCallback(async (icon: string): Promise<void> => {
    const reg = await navigator.serviceWorker.ready;
    const options: NotificationOptions & { renotify: boolean; vibrate: number[] } = {
      body: 'Así se ven los avisos del equipo en este dispositivo.',
      icon,
      badge: '/icons/badge-72.png',
      vibrate: [200, 100, 200],
      tag: 'renuevo-prueba',
      renotify: true,
      data: { url: '/perfil' },
    };
    await reg.showNotification('Aviso de prueba', options);
  }, []);

  return { permission, active, subscribe, unsubscribe, sendTest };
}
