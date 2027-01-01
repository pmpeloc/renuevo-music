'use client';
import { useCallback, useEffect, useState } from 'react';
import { stepsOf, type Step } from '@/lib/registration';
import { loadFacts } from '@/lib/registrationStore';
import { toLocalDateKey } from '@/lib/utils';
import type { Profile } from '@/types';
import { PROFILE_UPDATED_EVENT } from './useActiveProfile';

/** Lo que le falta completar a esa persona. Se actualiza cuando cambia su perfil y al volver a la app. */
export function useRegistration(profile: Profile | null) {
  const [loaded, setLoaded] = useState<{ profileId: string; steps: Step[] | null } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const reload = useCallback(() => setAttempt((n) => n + 1), []);

  useEffect(() => {
    if (!profile) return;
    let cancelled = false;
    loadFacts(profile, toLocalDateKey(new Date()))
      .then((facts) => {
        if (!cancelled) setLoaded({ profileId: profile.id, steps: stepsOf(facts) });
      })
      .catch((error) => {
        console.warn('Registration error:', error);
        // Si ya se sabía qué falta, un corte no lo borra.
        if (!cancelled) setLoaded((last) => (last?.profileId === profile.id && last.steps ? last : { profileId: profile.id, steps: null }));
      });
    return () => {
      cancelled = true;
    };
  }, [profile, attempt]);

  useEffect(() => {
    // Pudo cambiar algo en otra ventana: se vuelve a leer el perfil, y con él, lo que falta.
    const onVisible = () => {
      if (document.visibilityState === 'visible') window.dispatchEvent(new Event(PROFILE_UPDATED_EVENT));
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, []);

  const mine = loaded?.profileId === profile?.id ? loaded : null;
  return { steps: mine?.steps ?? null, failed: mine !== null && mine.steps === null, reload };
}
