'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { Profile } from '@/types';
import { getActiveProfileId } from '@/lib/utils';

export const PROFILE_UPDATED_EVENT = 'renuevo:profile-updated';

export function useActiveProfile() {
  const router = useRouter();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const id = getActiveProfileId();
    if (!id) {
      router.replace('/');
      return;
    }
    let cancelled = false;
    function load(redirectOnError: boolean) {
      supabase
        .from('profiles')
        .select('*')
        .eq('id', id!)
        .single()
        .then(({ data, error }) => {
          if (cancelled) return;
          if (error || !data) {
            if (redirectOnError) router.replace('/');
          } else {
            setProfile(data);
          }
          setLoading(false);
        });
    }
    load(true);
    // Perfil avisa cuando guarda cambios para que el menú se actualice.
    const onUpdated = () => load(false);
    window.addEventListener(PROFILE_UPDATED_EVENT, onUpdated);
    return () => {
      cancelled = true;
      window.removeEventListener(PROFILE_UPDATED_EVENT, onUpdated);
    };
  }, [router]);

  return { profile, loading };
}
