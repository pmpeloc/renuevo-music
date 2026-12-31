import { SERVICE_DAY, SERVICE_LABELS, type Profile, type Service } from '../types/index.ts';

type Notice = {
  /** Quién lo hizo: va su foto, y a esa persona no le llega. */
  profile: Pick<Profile, 'id' | 'photo_url' | 'initials' | 'color'> | null;
  service: Pick<Service, 'id'> & Partial<Pick<Service, 'type'>>;
  body: string;
  /** Un aviso con el mismo `tag` reemplaza al anterior. */
  tag?: string;
};

export function iconOf(profile: Notice['profile']): string {
  if (profile?.photo_url) return profile.photo_url;
  const query = new URLSearchParams({ initials: profile?.initials ?? '?', color: profile?.color ?? 'purple' });
  return `${window.location.origin}/api/avatar?${query}`;
}

/** Notifica al equipo sobre un servicio. Si no sale, no se le dice a nadie: el cambio ya está guardado. */
export async function notifyTeam({ profile, service, body, tag = `service-${service.id}` }: Notice): Promise<void> {
  try {
    await fetch('/api/push', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      keepalive: true, // confirmar y salir enseguida no la corta
      body: JSON.stringify({
        title: service.type ? `${SERVICE_DAY[service.type]} — ${SERVICE_LABELS[service.type]}` : 'Renuevo Music',
        body,
        url: `/service/${service.id}`,
        icon: iconOf(profile),
        tag,
        excludeProfileId: profile?.id,
      }),
    });
  } catch {
    /* silencioso */
  }
}
