import { connection, NextResponse } from 'next/server';
import { presenterRange, presenterServices, type PresenterRow } from '@/lib/presenter';
import { supabase } from '@/lib/supabase';

/** Los servicios de la semana con sus canciones, para la lista de Renuevo Presenter. */
export async function GET() {
  await connection();
  const { from, to } = presenterRange(new Date());
  const services = await supabase
    .from('services')
    .select(
      'id, date, type, service_members(profile_id, role, created_at), service_songs(id, song_id, profile_id, order_index, song:songs(title))',
    )
    .gte('date', from)
    .lte('date', to)
    .order('date')
    .order('type')
    .returns<PresenterRow[]>();
  const ids = [...new Set((services.data ?? []).flatMap((s) => s.service_songs.map((item) => item.song_id)))];
  const charts = await supabase.from('song_charts').select('song_id, body').in('song_id', ids);
  const headers = { 'Cache-Control': 'no-store' };
  // Con un error a medias no se manda nada: una lista incompleta sacaría canciones en la compu del templo.
  if (services.error || charts.error)
    return NextResponse.json({ error: 'No se pudo leer el servicio' }, { status: 503, headers });
  const bodies = new Map(charts.data.map((chart) => [chart.song_id as string, chart.body as string]));
  return NextResponse.json({ services: presenterServices(services.data, bodies) }, { headers });
}
