'use client';
import { useEffect, useState } from 'react';
import { Search, Play } from 'lucide-react';
import Image from 'next/image';
import Sheet from './ui/Sheet';
import Button from './ui/Button';

interface YouTubeResult {
  id: { videoId: string };
  snippet: {
    title: string;
    channelTitle: string;
    thumbnails: { medium: { url: string } };
  };
}

interface YouTubeSearchModalProps {
  initialQuery: string;
  onSelect: (url: string) => void;
  onClose: () => void;
}

// Se abre encima de otro Sheet (agregar/editar canción): la pila de Sheet hace que
// Escape y el foco atrapado apliquen solo a este, sin perder el borrador de abajo.
export default function YouTubeSearchModal({
  initialQuery,
  onSelect,
  onClose,
}: YouTubeSearchModalProps) {
  const [query, setQuery] = useState(initialQuery);
  const [results, setResults] = useState<YouTubeResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Búsqueda automática al abrir con el título de la canción
  useEffect(() => {
    if (initialQuery.trim()) {
      doSearch(initialQuery);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function doSearch(q: string) {
    if (!q.trim()) return;
    setLoading(true);
    setError('');
    try {
      const res = await fetch(`/api/youtube-search?q=${encodeURIComponent(q)}`);
      const data = await res.json();
      if (data.error) {
        setError(data.error);
        setResults([]);
      } else setResults(data.items ?? []);
    } catch {
      setError('Error al buscar. Revisá tu conexión.');
    } finally {
      setLoading(false);
    }
  }

  function handleSelect(videoId: string) {
    onSelect(`https://www.youtube.com/watch?v=${videoId}`);
    onClose();
  }

  return (
    <Sheet open title='Buscar en YouTube' onClose={onClose}>
      <div className='flex flex-col gap-4'>
        <form
          className='flex gap-2'
          onSubmit={(e) => {
            e.preventDefault();
            doSearch(query);
          }}>
          <div className='relative min-w-0 flex-1'>
            <Search
              size={18}
              aria-hidden='true'
              className='pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-muted'
            />
            <input
              type='search'
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder='Buscá un video'
              aria-label='Buscar en YouTube'
              autoComplete='off'
              className='input-ring h-12 w-full rounded-xl border border-field-border bg-bg pr-3.5 pl-10 text-base text-text placeholder:text-muted'
            />
          </div>
          <Button type='submit' variant='primary' loading={loading} className='h-12 shrink-0'>
            Buscar
          </Button>
        </form>

        <div aria-live='polite'>
          {error && (
            <p role='alert' className='py-6 text-center text-sm text-danger'>
              {error}
            </p>
          )}
          {!loading && !error && results.length === 0 && (
            <p className='py-8 text-center text-sm text-muted'>
              {query.trim() ? 'Sin resultados. Probá con otras palabras.' : 'Escribí el nombre de la canción para buscar.'}
            </p>
          )}
        </div>

        {results.length > 0 && (
          <ul className='flex flex-col gap-1'>
            {results.map((item) => (
              <li key={item.id.videoId}>
                <button
                  type='button'
                  onClick={() => handleSelect(item.id.videoId)}
                  className='flex w-full items-center gap-3 rounded-xl p-2 text-left transition-colors hover:bg-surface-2'>
                  <span className='relative shrink-0 overflow-hidden rounded-lg' style={{ width: 96, height: 54 }}>
                    <Image
                      src={item.snippet.thumbnails.medium.url}
                      alt=''
                      fill
                      sizes='96px'
                      className='object-cover'
                    />
                    <span className='absolute inset-0 flex items-center justify-center bg-black/30'>
                      <Play size={18} aria-hidden='true' className='text-white' fill='currentColor' />
                    </span>
                  </span>
                  <span className='flex min-w-0 flex-1 flex-col'>
                    <span className='line-clamp-2 text-[15px] leading-snug font-medium text-text'>
                      {item.snippet.title}
                    </span>
                    <span className='mt-0.5 truncate text-[13px] text-muted'>{item.snippet.channelTitle}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Sheet>
  );
}
