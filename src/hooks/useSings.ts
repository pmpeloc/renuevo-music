'use client';
import { useEffect, useState } from 'react';
import { singsIn } from '@/lib/registration';
import { loadRoles } from '@/lib/registrationStore';
import { toLocalDateKey } from '@/lib/utils';
import type { Profile } from '@/types';

// El menú se vuelve a montar en cada pantalla: se pregunta una vez por persona.
const known = new Map<string, boolean>();

/** Si esa persona dirige o está en el coro. Lo de la voz se le muestra solo a quien canta. Mientras no se sabe, no. */
export function useSings(profile: Pick<Profile, 'id' | 'duties'> | null): boolean {
  const id = profile?.id;
  const [, refresh] = useState(0);

  useEffect(() => {
    if (!id || known.has(id)) return;
    let cancelled = false;
    void loadRoles(id, toLocalDateKey(new Date()))
      .then((roles) => {
        const sings = singsIn(null, roles);
        known.set(id, sings);
        return sings;
      })
      // Si no se pudo leer, se muestra: no se le saca a quien le toca.
      .catch(() => true)
      .then((sings) => {
        if (cancelled || !sings) return;
        known.set(id, true);
        refresh((n) => n + 1);
      });
    return () => {
      cancelled = true;
    };
  }, [id]);

  return Boolean(profile && (singsIn(profile.duties, []) || known.get(profile.id)));
}
