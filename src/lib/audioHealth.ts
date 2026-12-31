import type { SupabaseClient } from '@supabase/supabase-js';
import type { Health } from './sing/engine/feeder.ts';
import { supabase } from './supabase.ts';

/** Cómo le fue al sonido en una canción. `sampleRate` y `baseLatency` son del celular; `percussion`: sonó con cajón o shaker. */
export type AudioHealth = Health & { sampleRate: number; baseLatency: number; percussion: boolean };
export type AudioStatus = 'ok' | 'limit' | 'cuts';
export type AudioHealthRow = {
  profile_id: string | null;
  created_at: string;
  model: string | null;
  system: string | null;
  gaps: number;
  peak_load: number;
  lowest_cushion: number;
};
/** Un celular de una persona, con lo peor que le pasó. */
export type AudioDevice = { profileId: string; model: string | null; system: string | null; status: AudioStatus; times: number; last: string };

// En los tests se pasa un cliente simulado.
type Client = Pick<SupabaseClient, 'from'>;
/** Lo que no está en todos los navegadores. */
type Phone = {
  userAgent: string;
  hardwareConcurrency?: number;
  deviceMemory?: number;
  userAgentData?: { getHighEntropyValues(hints: string[]): Promise<{ model?: string; platformVersion?: string }> };
};

const DAYS = 30;
const PAGE = 1000;
const WORST: AudioStatus[] = ['cuts', 'limit', 'ok'];

/** Al límite: usa la mitad del tiempo que tiene, o la reserva bajó de 0,15 s. */
export function statusOf({ gaps, peakLoad, lowest }: Pick<Health, 'gaps' | 'peakLoad' | 'lowest'>): AudioStatus {
  if (gaps > 0) return 'cuts';
  return peakLoad >= 0.5 || lowest < 0.15 ? 'limit' : 'ok';
}

export async function deviceOf(phone: Phone) {
  const { userAgent } = phone;
  const more = await phone.userAgentData?.getHighEntropyValues(['model', 'platformVersion']).catch(() => undefined);
  const version = more?.platformVersion?.split('.')[0];
  const apple = userAgent.match(/(iPhone|iPad).*? OS (\d+(?:_\d+)?)/);
  const system = apple ? `${apple[1]} ${apple[2].replace('_', '.')}` : (['Android', 'Windows', 'Mac', 'Linux'].find((name) => userAgent.includes(name)) ?? null);
  // El orden importa: todos dicen ser Chrome o Safari.
  const browsers = [['Samsung', /SamsungBrowser\/(\d+)/], ['Edge', /Edg\w*\/(\d+)/], ['Firefox', /(?:Firefox|FxiOS)\/(\d+)/], ['Chrome', /(?:Chrome|CriOS)\/(\d+)/], ['Safari', /Version\/(\d+)/]] as const;
  const browser = browsers.flatMap(([name, pattern]) => (pattern.test(userAgent) ? [`${name} ${userAgent.match(pattern)![1]}`] : []))[0] ?? null;
  return {
    model: more?.model || null,
    // Chrome siempre dice «Android 10»: la versión verdadera es la otra. En Windows no es la que la gente conoce.
    system: system === 'Android' && version ? `Android ${version}` : system,
    browser,
    cores: phone.hardwareConcurrency ?? null,
    memory_gb: phone.deviceMemory ?? null,
  };
}

/** Si no se puede guardar, esa vez se pierde: nunca frena ni avisa. */
export async function saveAudioHealth(health: AudioHealth, who: { profileId: string; songId: string }, client: Client = supabase, phone: Phone = navigator): Promise<void> {
  try {
    await client.from('audio_health').insert({
      ...(await deviceOf(phone)),
      profile_id: who.profileId,
      song_id: who.songId,
      sample_rate: health.sampleRate,
      base_latency: health.baseLatency,
      seconds: health.seconds,
      gaps: health.gaps,
      gap_seconds: health.gapSeconds,
      load: health.load,
      peak_load: health.peakLoad,
      lowest_cushion: health.lowest,
      percussion: health.percussion,
      app_version: process.env.APP_VERSION || null,
    });
  } catch {
    // Es solo una medida.
  }
}

/** Lo de los últimos 30 días. */
export async function loadAudioHealth(now = new Date(), client: Client = supabase): Promise<AudioHealthRow[]> {
  const since = new Date(now.getTime() - DAYS * 24 * 60 * 60 * 1000).toISOString();
  const rows: AudioHealthRow[] = [];
  for (;;) {
    const { data, error } = await client
      .from('audio_health')
      .select('profile_id, created_at, model, system, gaps, peak_load, lowest_cushion')
      .gte('created_at', since)
      .order('created_at', { ascending: false })
      .range(rows.length, rows.length + PAGE - 1);
    if (error) throw error;
    rows.push(...data);
    if (data.length < PAGE) return rows;
  }
}

/** Una fila por persona y modelo. Primero los que se cortan y, entre iguales, el que tocó último. */
export function devicesOf(rows: AudioHealthRow[]): AudioDevice[] {
  const devices = new Map<string, AudioDevice>();
  for (const { profile_id, created_at, model, system, gaps, peak_load, lowest_cushion } of rows) {
    if (!profile_id) continue;
    const status = statusOf({ gaps, peakLoad: peak_load, lowest: lowest_cushion });
    // Sin modelo, al menos se separa un iPhone de una computadora.
    const id = `${profile_id} ${model ?? system?.split(' ')[0]}`;
    const device = devices.get(id);
    if (!device) {
      devices.set(id, { profileId: profile_id, model, system, status, times: 1, last: created_at });
      continue;
    }
    device.times++;
    if (WORST.indexOf(status) < WORST.indexOf(device.status)) device.status = status;
    if (created_at > device.last) Object.assign(device, { last: created_at, system });
  }
  return [...devices.values()].sort((a, b) => WORST.indexOf(a.status) - WORST.indexOf(b.status) || b.last.localeCompare(a.last));
}
