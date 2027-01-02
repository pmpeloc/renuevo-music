import { NextRequest, NextResponse } from 'next/server';
import { sendPush } from '@/lib/pushSend';
import { recipientsOf } from '@/lib/pushTargets';
import { getSupabaseAdmin } from '@/lib/supabase';

// POST /api/push — Enviar push a todo el equipo (excepto el emisor), o solo a `toProfileIds`
export async function POST(req: NextRequest) {
  try {
    const { title, body, url, icon, tag, excludeProfileId, toProfileIds } = await req.json();
    const supabase = getSupabaseAdmin();

    const to = recipientsOf({ toProfileIds, excludeProfileId });
    if (!to) return NextResponse.json({ sent: 0 });
    let query = supabase.from('push_subscriptions').select('*');
    if ('only' in to) query = query.in('profile_id', to.only);
    else if (to.except) query = query.neq('profile_id', to.except);
    const { data: subs } = await query;

    if (!subs || subs.length === 0) {
      return NextResponse.json({ sent: 0 });
    }

    const sent = await sendPush(subs, { title, body, url, icon, tag }, supabase);
    return NextResponse.json({ sent });
  } catch (err) {
    console.error('Push error:', err);
    return NextResponse.json({ error: 'Error enviando push' }, { status: 500 });
  }
}

// PUT /api/push — Registrar los avisos de un dispositivo. Si ya son de otro perfil, solo se mudan con `claim`.
// `mine`: si le quedaron a quien preguntó.
export async function PUT(req: NextRequest) {
  try {
    const { profileId, subscription, claim } = await req.json();
    const supabase = getSupabaseAdmin();

    const { error } = await supabase.from('push_subscriptions').upsert(
      {
        profile_id: profileId,
        endpoint: subscription.endpoint,
        p256dh: subscription.keys.p256dh,
        auth: subscription.keys.auth,
      },
      { onConflict: 'endpoint', ignoreDuplicates: claim !== true }
    );
    if (error) throw error;

    const { data, error: readError } = await supabase
      .from('push_subscriptions')
      .select('profile_id')
      .eq('endpoint', subscription.endpoint)
      .single();
    if (readError) throw readError;

    return NextResponse.json({ ok: true, mine: data.profile_id === profileId });
  } catch (err) {
    console.error('Subscribe error:', err);
    return NextResponse.json({ error: 'Error al suscribir' }, { status: 500 });
  }
}

// DELETE /api/push — Quitar la suscripción de un dispositivo
export async function DELETE(req: NextRequest) {
  try {
    const { endpoint } = await req.json();
    if (!endpoint) return NextResponse.json({ error: 'Falta el endpoint' }, { status: 400 });
    const supabase = getSupabaseAdmin();
    const { error } = await supabase.from('push_subscriptions').delete().eq('endpoint', endpoint);
    if (error) throw error;
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('Unsubscribe error:', err);
    return NextResponse.json({ error: 'Error al quitar la suscripción' }, { status: 500 });
  }
}
