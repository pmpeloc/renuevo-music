import type { Service, ServiceMember, ServiceSong } from '../types/index.ts';
import { ROLE_LABELS, SERVICE_LABELS } from '../types/index.ts';
import { formatDate } from './utils.ts';

type ShareInput = {
  service: Service;
  members: ServiceMember[];
  songs: ServiceSong[];
  url: string;
  /** Perfil cuya sección va primero (quien comparte); el resto mantiene su orden. */
  firstProfileId?: string;
};

// Texto del listado para pegar en WhatsApp (negritas con *, cursivas con _).
export function buildWhatsAppText({ service, members, songs, url, firstProfileId }: ShareInput): string {
  const directors = members.filter(
    (m) => m.role === 'director_alabanzas' || m.role === 'director_adoraciones',
  );
  const coro = members.filter((m) => m.role === 'coro');
  const sections = [...directors]
    .sort((a, b) => Number(b.profile_id === firstProfileId) - Number(a.profile_id === firstProfileId))
    .map((member) => ({
      member,
      songs: songs.filter((s) => s.profile_id === member.profile_id),
    }));

  const lines: string[] = [];
  const dateFormatted = formatDate(new Date(service.date + 'T12:00:00'));
  const titulo = dateFormatted.charAt(0).toUpperCase() + dateFormatted.slice(1);
  lines.push(`*${SERVICE_LABELS[service.type]} — ${titulo}*`);
  lines.push('');
  directors.forEach((m) => {
    lines.push(`*${ROLE_LABELS[m.role]}:* ${m.profile?.name ?? ''}`);
  });
  if (coro.length > 0) {
    const nombres = coro.map((m) => m.profile?.name ?? '').filter(Boolean);
    const listaCoro =
      nombres.length === 1
        ? nombres[0]
        : nombres.slice(0, -1).join(', ') + ' y ' + nombres[nombres.length - 1];
    lines.push(`*Coro:* ${listaCoro}`);
  }
  lines.push('');
  let songCounter = 1;
  const youtubeLinks: string[] = [];
  sections.forEach(({ member, songs: sectionSongs }) => {
    if (sections.length > 1) {
      lines.push(`*Canciones — ${member.profile?.name?.split(' ')[0]}:*`);
    } else {
      lines.push(`*Canciones:*`);
    }
    if (sectionSongs.length === 0) {
      lines.push('_(sin canciones cargadas)_');
    } else {
      sectionSongs.forEach((ss) => {
        let songLine = `${songCounter}. ${ss.song?.title ?? ''}`;
        if (ss.key) songLine += ` — *${ss.key}*`;
        if (ss.starts_in) songLine += ` _(comienza en ${ss.starts_in})_`;
        if (ss.notes) songLine += `\n   _${ss.notes}_`;
        lines.push(songLine);
        if (ss.song?.youtube_url) youtubeLinks.push(ss.song.youtube_url);
        songCounter++;
      });
    }
    lines.push('');
  });
  if (youtubeLinks.length > 0) {
    lines.push('*Referencias:*');
    youtubeLinks.forEach((link, i) => lines.push(`${i + 1}. ${link}`));
    lines.push('');
  }
  lines.push(`_Editá el listado: ${url}_`);
  return lines.join('\n');
}
