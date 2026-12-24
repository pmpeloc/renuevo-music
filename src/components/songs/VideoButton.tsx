'use client';

import { useState } from 'react';
import { ExternalLink, Video } from 'lucide-react';
import Sheet from '@/components/ui/Sheet';
import { youtubeEmbedUrl } from '@/lib/utils';

/** Abre la referencia de YouTube dentro de la app. Al cerrar, el video se corta. */
export default function VideoButton({ url, title }: { url: string; title: string }) {
  const [open, setOpen] = useState(false);
  const embed = youtubeEmbedUrl(url);
  if (!embed) return null;

  return (
    <>
      <button
        type='button'
        onClick={() => setOpen(true)}
        aria-haspopup='dialog'
        aria-label={`Ver video de «${title}»`}
        title='Ver video'
        className='inline-flex size-11 shrink-0 items-center justify-center rounded-xl text-muted transition-colors hover:bg-surface-2 hover:text-text'>
        <Video size={20} aria-hidden='true' />
      </button>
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
