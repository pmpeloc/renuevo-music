'use client';
import { useEffect, useState } from 'react';
import { devicesOf, loadAudioHealth, type AudioDevice, type AudioStatus } from '@/lib/audioHealth';
import { MONTH_NAMES, toLocalDateKey } from '@/lib/utils';
import type { Profile } from '@/types';
import Avatar from '@/components/ui/Avatar';
import Card from './Card';

const STATUS: Record<AudioStatus, { label: string; color: string }> = {
  cuts: { label: 'Se corta', color: 'text-danger' },
  limit: { label: 'Al límite', color: 'text-warning' },
  ok: { label: 'Bien', color: 'text-muted' },
};

const day = (date: string) => { const at = new Date(date); return toLocalDateKey(at) === toLocalDateKey(new Date()) ? 'hoy' : `${at.getDate()} ${MONTH_NAMES[at.getMonth()].slice(0, 3)}`; };

/** En qué celulares se corta Modo ensayo. Se lee aparte: si falla, el resto de Métricas sigue igual. */
export default function AudioDevices({ profiles }: { profiles: Map<string, Profile> }) {
  const [devices, setDevices] = useState<AudioDevice[] | 'failed' | null>(null);

  useEffect(() => {
    let cancelled = false;
    loadAudioHealth().then(
      (rows) => !cancelled && setDevices(devicesOf(rows)),
      () => !cancelled && setDevices('failed'),
    );
    return () => {
      cancelled = true;
    };
  }, []);

  if (!devices) return null;
  const known = devices === 'failed' ? [] : devices.filter(({ profileId }) => profiles.has(profileId));

  return (
    <Card id='metricas-sonido' title='Sonido por celular' subtitle='Modo ensayo, últimos 30 días'>
      {known.length === 0 ? (
        <p className='text-[15px] text-muted'>
          {devices === 'failed' ? 'No se pudo leer cómo anduvo el sonido.' : 'Todavía nadie tocó con esta versión.'}
        </p>
      ) : (
        <ul className='grid grid-cols-1 gap-x-8 gap-y-3 lg:grid-cols-2'>
          {known.map(({ profileId, model, system, status, times, last }) => {
            const profile = profiles.get(profileId)!;
            const { label, color } = STATUS[status];
            return (
              <li key={`${profileId} ${model ?? system}`} className='flex items-center gap-3 text-[15px]'>
                <Avatar profile={profile} size='sm' />
                <div className='min-w-0 flex-1'>
                  <p className='truncate text-text'>{profile.name}</p>
                  <p className='text-sm text-muted'>
                    {[model, system].filter(Boolean).join(' · ') || 'Celular sin identificar'}
                  </p>
                </div>
                <div className='shrink-0 text-right'>
                  <p className={`font-semibold ${color}`}>{label}</p>
                  <p className='text-sm tabular-nums text-muted'>
                    {times} {times === 1 ? 'vez' : 'veces'} · {day(last)}
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
