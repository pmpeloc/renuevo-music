'use client';
import { useCallback, useEffect, useState } from 'react';

export type PushPermission = 'unknown' | 'unsupported' | 'default' | 'granted' | 'denied';

function isSupported() {
  return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}

/** Con `claim`, los avisos del dispositivo pasan a este perfil. Devuelve si le quedaron a este perfil. */
async function registerSubscription(sub: PushSubscription, profileId: string, claim: boolean): Promise<boolean> {
  const res = await fetch('/api/push', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ profileId, subscription: sub.toJSON(), claim }),
  });
  if (!res.ok) throw new Error('No se pudo registrar la suscripción');
  return (await res.json()).mine;
}

/**
 * Estado de los avisos push. Al montar solo lee el permiso y la suscripción que
 * ya existen: el permiso se pide únicamente dentro de `subscribe()`, que se
 * invoca desde un gesto del usuario (el interruptor de Perfil).
 */
export function usePushSubscription(profileId: string | undefined) {
  const [permission, setPermission] = useState<PushPermission>('unknown');
  const [active, setActive] = useState(false);
  // Los avisos de este dispositivo le llegan a otro perfil.
  const [elsewhere, setElsewhere] = useState(false);
  const [checks, setChecks] = useState(0);

  // Quien los desbloqueó en los ajustes del celular vuelve con la app todavía abierta.
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') setChecks((n) => n + 1);
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, []);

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
        if (!existing) {
          setActive(false);
          return;
        }
        // Ya suscripto: asegurarse de que el servidor lo tenga, sin sacárselo a otro perfil.
        const mine = await registerSubscription(existing, profileId, false);
        if (cancelled) return;
        setActive(mine);
        setElsewhere(!mine);
      } catch (err) {
        console.warn('Push check error:', err);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [profileId, checks]);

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
    await registerSubscription(sub, profileId, true);
    setActive(true);
    setElsewhere(false);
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

  /** Manda un aviso de verdad, por el servidor, a los dispositivos de esta persona. Dice si salió. */
  const sendTest = useCallback(async (icon: string): Promise<boolean> => {
    const post = async () => {
      const res = await fetch('/api/push', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: 'Aviso de prueba',
          body: 'Así te van a llegar los avisos del equipo.',
          url: '/perfil?aviso=prueba',
          icon,
          tag: 'renuevo-prueba',
          toProfileIds: [profileId],
        }),
      });
      if (!res.ok) throw new Error('No se pudo mandar el aviso');
      return (await res.json()).sent > 0;
    };
    if (await post()) return true;
    // La suscripción estaba vencida y el servidor la borró: se hace una nueva y se prueba una vez más.
    const reg = await navigator.serviceWorker.ready;
    await (await reg.pushManager.getSubscription())?.unsubscribe();
    return (await subscribe()) && post();
  }, [profileId, subscribe]);

  return { permission, active, elsewhere, subscribe, unsubscribe, sendTest };
}
