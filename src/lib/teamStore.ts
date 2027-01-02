import type { SupabaseClient } from '@supabase/supabase-js';
import type { Profile } from '../types/index.ts';
import { stepsOf, type Step } from './registration.ts';
import { loadFacts } from './registrationStore.ts';
import { supabase } from './supabase.ts';

type Client = Pick<SupabaseClient, 'from'>;
/** `steps`: `null` si no se pudo leer. */
export type Member = { profile: Profile; steps: Step[] | null };
export type MemberPatch = Partial<Pick<Profile, 'unlocked_until' | 'unlocked_by' | 'paused_at' | 'no_push_at'>>;

/** Lo que le falta a cada una de esas personas. Si una no se puede leer, las demás sí. */
export const loadMembers = (profiles: Profile[], day: string, client: Client = supabase): Promise<Member[]> =>
  Promise.all(
    profiles.map((profile) =>
      loadFacts(profile, day, client).then(
        (facts) => ({ profile, steps: stepsOf(facts) }),
        () => ({ profile, steps: null }),
      ),
    ),
  );

export async function loadTeam(day: string, client: Client = supabase): Promise<Member[]> {
  const { data, error } = await client.from('profiles').select('*').order('name');
  if (error) throw new Error(`No se pudo leer el equipo: ${error.message}`);
  return loadMembers(data as Profile[], day, client);
}

export async function changeMember(id: string, patch: MemberPatch, client: Client = supabase): Promise<boolean> {
  const { error } = await client.from('profiles').update(patch).eq('id', id);
  return !error;
}

/** A quien suman a un servicio, vuelve a participar. */
export async function resumePaused(ids: string[], client: Client = supabase): Promise<void> {
  if (ids.length) await client.from('profiles').update({ paused_at: null }).in('id', ids).not('paused_at', 'is', null);
}
