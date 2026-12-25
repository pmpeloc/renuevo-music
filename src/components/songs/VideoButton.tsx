'use client';

import { useState } from 'react';
import Image from 'next/image';
import { ExternalLink, Play, Video } from 'lucide-react';
import Sheet from '@/components/ui/Sheet';
import { extractYoutubeId, getYoutubeThumbnail, youtubeEmbedUrl } from '@/lib/utils';

/** Abre la referencia de YouTube dentro de la app. Al cerrar, el video se corta. `preview`: con la miniatura, para ver el video antes de guardar la canción. */
export default function VideoButton({ url, title, preview = false }: { url: string; title: string; preview?: boolean }) {
  const [open, setOpen] = useState(false);
  const embed = youtubeEmbedUrl(url);
  const videoId = extractYoutubeId(url);
  if (!embed || !videoId) return null;

  return (
    <>
      {preview ? (
        <button
          type='button'
          onClick={() => setOpen(true)}
          aria-haspopup='dialog'
          className='mt-2 flex w-full items-center gap-3 rounded-xl border border-border p-2 text-left transition-colors hover:border-border-strong hover:bg-surface-2'>
          <span className='relative h-[54px] w-24 shrink-0 overflow-hidden rounded-lg'>
            <Image src={getYoutubeThumbnail(videoId)} alt='' fill sizes='96px' className='object-cover' />
            <span className='absolute inset-0 flex items-center justify-center bg-black/30'>
              <Play size={20} aria-hidden='true' className='text-white' fill='currentColor' />
            </span>
          </span>
          <span className='flex min-w-0 flex-col'>
            <span className='text-[15px] font-semibold text-accent-text'>Ver el video</span>
            <span className='text-[13px] text-muted'>Para confirmar que es el que buscás</span>
          </span>
        </button>
      ) : (
        <button
          type='button'
          onClick={() => setOpen(true)}
          aria-haspopup='dialog'
          aria-label={`Ver video de «${title}»`}
          title='Ver video'
          className='inline-flex size-11 shrink-0 items-center justify-center rounded-xl text-muted transition-colors hover:bg-surface-2 hover:text-text'>
          <Video size={20} aria-hidden='true' />
        </button>
      )}
      <Sheet open={open} onClose={() => setOpen(false)} title={title}>
        {/* YouTube pide saber desde qué sitio se mira: sin referrer no reproduce. */}
        <iframe
          src={embed}
          title={`Video de «${title}»`}
          allow='autoplay; encrypted-media; fullscreen; picture-in-picture'
          allowFullScreen
          referrerPolicy='strict-origin-when-cross-origin'
          className='aspect-video w-full rounded-xl bg-black'
        />
        {/* Algunos videos no se dejan ver fuera de YouTube. */}
        <a
          href={url}
          target='_blank'
          rel='noopener noreferrer'
          className='mt-2 inline-flex min-h-11 items-center gap-2 text-sm text-muted transition-colors hover:text-text'>
          <ExternalLink size={16} aria-hidden='true' />
          Si no se ve, abrir en YouTube
        </a>
      </Sheet>
    </>
  );
}
