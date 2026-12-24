'use client';
import { useEffect, useState } from 'react';
import VideoButton from '@/components/songs/VideoButton';
import { extractYoutubeId } from '@/lib/utils';

export type SongInfo = { id: string; title: string; artist: string | null; youtubeUrl: string | null };

/** De quién es la versión y de qué video salió, para saber si es la que se canta. */
export default function SongSource({ song }: { song: SongInfo }) {
  const videoId = song.youtubeUrl ? extractYoutubeId(song.youtubeUrl) : null;
  const [video, setVideo] = useState<{ title: string; channel: string } | 'failed' | null>(null);

  useEffect(() => {
    if (!videoId) return;
    let cancelled = false;
    fetch(`/api/youtube-video?id=${videoId}`)
      .then((res) => (res.ok ? res.json() : 'failed'))
      .catch(() => 'failed' as const)
      .then((next) => {
        if (!cancelled) setVideo(next);
      });
    return () => {
      cancelled = true;
    };
  }, [videoId]);

  return (
    <div className='flex shrink-0 items-center gap-2 rounded-[14px] border border-border bg-surface py-2 pr-1 pl-3.5'>
      <div className='min-w-0 flex-1'>
        <p className='text-[15px] font-semibold text-text'>{song.artist || 'Sin artista cargado'}</p>
        <p className='text-[13px] leading-snug break-words text-muted'>
          {!videoId
            ? 'Sin video de referencia'
            : video === null
              ? 'Buscando el video…'
              : video === 'failed'
                ? 'No pudimos leer el nombre del video. Tocá la cámara para verlo.'
                : `Video: ${video.title} · Canal: ${video.channel}`}
        </p>
      </div>
      {song.youtubeUrl && videoId && <VideoButton url={song.youtubeUrl} title={song.title} />}
    </div>
  );
}
