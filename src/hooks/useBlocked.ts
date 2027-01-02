'use client';
import { useEffect, useMemo, useState } from 'react';
import type { Step } from '@/lib/registration';
import { BLOCK_FROM, blockedBy, localDay } from '@/lib/teamStatus';
import { loadMembers } from '@/lib/teamStore';
import type { Profile } from '@/types';

const NONE: Map<string, Step[]> = new Map();

/** Quiénes no pueden armar su lista, y qué les falta. Mientras se lee, o si no se puede leer, no bloquea a nadie. */
export function useBlocked(profiles: Profile[]): Map<string, Step[]> {
  const [blocked, setBlocked] = useState<{ key: string; map: Map<string, Step[]> } | null>(null);
  // La pantalla relee el servicio seguido: solo se vuelve a mirar si cambió alguien.
  const key = JSON.stringify(profiles);
  const people = useMemo(() => JSON.parse(key) as Profile[], [key]);

  useEffect(() => {
    const day = localDay(new Date());
    if (day < BLOCK_FROM || !people.length) return;
    let cancelled = false;
    void loadMembers(people, day).then((members) => {
      if (cancelled) return;
      const missing = members.map(({ profile, steps }) => [profile.id, steps ? blockedBy(profile, steps, day) : []] as const);
      setBlocked({ key, map: new Map(missing.filter(([, steps]) => steps.length)) });
    });
    return () => {
      cancelled = true;
    };
  }, [key, people]);

  return blocked?.key === key ? blocked.map : NONE;
}
