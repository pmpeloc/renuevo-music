'use client';

import { Pencil, Trash2, Video } from 'lucide-react';
import { extractYoutubeId } from '@/lib/utils';
import { formatLastUsed, type CatalogSong } from '@/lib/catalogFilters';
import ChartAction from '@/components/chart/ChartAction';
import KeyChip from '@/components/ui/KeyChip';
import IconButton from '@/components/ui/IconButton';

type CatalogRowProps = {
  song: CatalogSong;
  today: Date;
  onEdit: () => void;
  onDelete: () => void;
  /** `null`: no se sabe si tiene acordes. */
  hasChart: boolean | null;
  layout: 'row' | 'table';
};

const CATEGORY_LABELS = { alabanza: 'Alabanza', adoracion: 'Adoración' } as const;

function YouTubeLink({ url, title }: { url: string; title: string }) {
  return (
    <a
      href={url}
      target='_blank'
      rel='noopener noreferrer'
      aria-label={`Ver referencia de «${title}» en YouTube`}
      title='Ver referencia en YouTube'
      className='inline-flex size-11 shrink-0 items-center justify-center rounded-xl text-muted transition-colors hover:bg-surface-2 hover:text-text'>
      <Video size={20} aria-hidden='true' />
    </a>
  );
}

function usesLabel(uses: number) {
  return `${uses} ${uses === 1 ? 'vez' : 'veces'}`;
}

export default function CatalogRow({ song, today, onEdit, onDelete, hasChart, layout }: CatalogRowProps) {
  const youtubeUrl = song.youtube_url && extractYoutubeId(song.youtube_url) ? song.youtube_url : null;
  const lastUsed = song.lastUsed ? formatLastUsed(song.lastUsed, today) : null;

  if (layout === 'table') {
    return (
      <tr className='border-t border-border'>
        <td className='max-w-0 py-3 pr-3 pl-4 align-middle'>
          <p className='truncate text-[15px] font-semibold text-text'>{song.title}</p>
          <p className='truncate text-[13px] text-muted'>{song.artist || 'Sin artista'}</p>
        </td>
        <td className='w-28 py-3 pr-3 align-middle text-sm'>
          {song.category ? (
            <span className='text-text'>{CATEGORY_LABELS[song.category]}</span>
          ) : (
            <span className='text-warning'>Sin categoría</span>
          )}
        </td>
        <td className='w-16 py-3 pr-3 align-middle text-sm whitespace-nowrap text-text tabular-nums'>
          {song.uses}
        </td>
        <td className='w-28 py-3 pr-3 align-middle text-sm whitespace-nowrap'>
          {lastUsed ? <span className='text-text'>{lastUsed}</span> : <span className='text-warning'>nunca</span>}
        </td>
        <td className='w-28 py-3 pr-3 align-middle'>
          {song.topKey ? <KeyChip value={song.topKey} /> : <span className='text-sm text-muted'>—</span>}
        </td>
        <td className='w-48 py-1.5 pr-2 align-middle xl:w-80'>
          <div className='flex items-center justify-end'>
            <ChartAction
              title={song.title}
              place={{ songId: song.id }}
              hasChart={hasChart}
              labelClass='hidden pr-2 xl:inline'
            />
            {youtubeUrl && <YouTubeLink url={youtubeUrl} title={song.title} />}
            <IconButton label={`Editar «${song.title}»`} icon={Pencil} onClick={onEdit} />
            <IconButton
              label={`Eliminar «${song.title}»`}
              icon={Trash2}
              onClick={onDelete}
              className='hover:text-danger'
            />
          </div>
        </td>
      </tr>
    );
  }

  return (
    <li className='flex items-center gap-1 border-t border-border pr-2 first:border-t-0'>
      <button
        type='button'
        onClick={onEdit}
        className='flex min-h-[60px] min-w-0 flex-1 items-center gap-3 py-2.5 pl-4 text-left transition-colors hover:bg-surface-2'>
        <span className='flex min-w-0 flex-1 flex-col'>
          <span className='truncate text-[15px] font-semibold text-text'>{song.title}</span>
          {song.category ? (
            <span className='truncate text-[13px] text-muted'>{CATEGORY_LABELS[song.category]}</span>
          ) : (
            <span className='truncate text-[13px] text-warning'>Sin categoría</span>
          )}
          <span className='flex min-w-0 gap-1 text-[13px] text-muted'>
            <span className='truncate'>{song.artist || 'Sin artista'} ·</span>
            {song.uses === 0 ? (
              <span className='shrink-0 whitespace-nowrap text-warning'>nunca</span>
            ) : (
              <span className='shrink-0 whitespace-nowrap'>
                {usesLabel(song.uses)}
                {lastUsed && ` · ${lastUsed}`}
              </span>
            )}
          </span>
        </span>
        {song.topKey && <KeyChip value={song.topKey} />}
      </button>
      {youtubeUrl ? (
        <YouTubeLink url={youtubeUrl} title={song.title} />
      ) : (
        <span aria-hidden='true' className='size-11 shrink-0' />
      )}
      <ChartAction
        title={song.title}
        place={{ songId: song.id }}
        hasChart={hasChart}
        labelClass='hidden pr-2 sm:inline'
      />
    </li>
  );
}
