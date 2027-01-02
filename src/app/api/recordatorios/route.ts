import { NextRequest, NextResponse } from 'next/server';
import { sendPush, type Device } from '@/lib/pushSend';
import { stepsOf } from '@/lib/registration';
import { loadFacts } from '@/lib/registrationStore';
import { isCron, remindPending } from '@/lib/reminders';
import { getSupabaseAdmin } from '@/lib/supabase';
import { localDay, sundayOf } from '@/lib/teamStatus';
import { weekReminders, type PlannedService } from '@/lib/weekReminders';
import type { Profile } from '@/types';

export const maxDuration = 60;

// GET /api/recordatorios — Los avisos del día: lo que falta para la semana y lo que le falta completar a cada uno. Lo llama Vercel (`crons` en vercel.json), con `CRON_SECRET`.
export async function GET(req: NextRequest) {
  if (!isCron(req.headers.get('authorization'), process.env.CRON_SECRET)) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  try {
    const supabase = getSupabaseAdmin();
    const day = localDay(new Date());
    const read = async <T>(table: string): Promise<T[]> => {
      const { data, error } = await supabase.from(table).select('*');
      if (error) throw error;
      return data as T[];
    };
    const result = await remindPending({
      people: () => read<Profile>('profiles'),
      devices: () => read<Device>('push_subscriptions'),
      stepsFor: async (profile) => stepsOf(await loadFacts(profile, day, supabase)),
      async week(everyone) {
        const { data, error } = await supabase
          .from('services')
          .select('id, date, type, service_members(profile_id, role), service_songs(profile_id)')
          .gte('date', day)
          .lte('date', sundayOf(day));
        if (error) {
          console.error('Week reminders error:', error);
          throw error;
        }
        return weekReminders(data as PlannedService[], everyone, day);
      },
      async claim(ids, kind) {
        const { data, error } = await supabase
          .from('reminders_sent')
          .upsert(ids.map((profile_id) => ({ profile_id, kind, day })), { onConflict: 'profile_id,kind,day', ignoreDuplicates: true })
          .select('profile_id');
        if (error) throw error;
        return data.map(({ profile_id }) => profile_id);
      },
      send: (to, notice) => sendPush(to, notice, supabase),
    });
    return NextResponse.json(result);
  } catch (err) {
    console.error('Reminders error:', err);
    return NextResponse.json({ error: 'No se pudieron mandar los recordatorios' }, { status: 500 });
  }
}
