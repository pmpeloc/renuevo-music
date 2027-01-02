import type { SupabaseClient } from '@supabase/supabase-js';
import { sendNotification, setVapidDetails } from 'web-push';

setVapidDetails(
  process.env.VAPID_SUBJECT!,
  process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!,
  process.env.VAPID_PRIVATE_KEY!
);

export type Device = { profile_id: string; endpoint: string; p256dh: string; auth: string };
export type Notice = { title?: string; body?: string; url?: string; icon?: string; tag?: string };

/** Manda un aviso a esos dispositivos y borra los que ya no existen. Solo en el servidor. Devuelve a cuántos salió. */
export async function sendPush(subs: Device[], notice: Notice, supabase: SupabaseClient): Promise<number> {
  const payload = JSON.stringify(notice);
  let sent = 0;
  const toDelete: string[] = [];

  await Promise.allSettled(
    subs.map(async (sub) => {
      try {
        await sendNotification(
          { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
          payload
        );
        sent++;
      } catch (err: unknown) {
        // Si el endpoint expiró, eliminarlo
        if (err && typeof err === 'object' && 'statusCode' in err) {
          const statusCode = (err as { statusCode: number }).statusCode;
          if (statusCode === 410 || statusCode === 404) {
            toDelete.push(sub.endpoint);
          }
        }
      }
    })
  );

  // Limpiar suscripciones expiradas
  if (toDelete.length > 0) {
    await supabase.from('push_subscriptions').delete().in('endpoint', toDelete);
  }
  return sent;
}
