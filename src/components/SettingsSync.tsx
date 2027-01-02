'use client';
import { useEffect } from 'react';
import { ARRIVED, CHANGED, syncSettings } from '@/lib/settingsSync';
import { supabase } from '@/lib/supabase';
import { getActiveProfileId } from '@/lib/utils';

/** Lo que se espera después de un cambio: mover una barra son muchos. */
const PAUSE = 1000;

/** Los ajustes de quien usa la app, iguales en todos sus dispositivos. Se emparejan al abrir, al volver, al recuperar la red y al cambiar algo. */
export default function SettingsSync() {
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let running = false;
    let again = false;
    async function sync() {
      clearTimeout(timer);
      const profileId = getActiveProfileId();
      if (!profileId) return;
      if (running) {
        again = true;
        return;
      }
      running = true;
      const size = Math.min(window.screen.width, window.screen.height) < 700 ? 'celular' : 'grande';
      const arrived = await syncSettings(profileId, { client: supabase, size }).catch(() => false);
      running = false;
      if (arrived) window.dispatchEvent(new Event(ARRIVED));
      if (again) {
        again = false;
        void sync();
      }
    }
    const soon = () => {
      clearTimeout(timer);
      timer = setTimeout(sync, PAUSE);
    };
    const now = () => void sync();
    now();
    window.addEventListener(CHANGED, soon);
    window.addEventListener('online', now);
    // También al irse: que no quede sin mandar lo último.
    document.addEventListener('visibilitychange', now);
    return () => {
      clearTimeout(timer);
      window.removeEventListener(CHANGED, soon);
      window.removeEventListener('online', now);
      document.removeEventListener('visibilitychange', now);
    };
  }, []);
  return null;
}
