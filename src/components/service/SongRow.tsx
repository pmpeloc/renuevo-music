'use client';

import { Pencil } from 'lucide-react';
import type { ServiceSong } from '@/types';
import { extractYoutubeId } from '@/lib/utils';
import VideoButton from '@/components/songs/VideoButton';
import ChartAction from '@/components/chart/ChartAction';
import SingAction from '@/components/sing/SingAction';
import KeyChip from '@/components/ui/KeyChip';
import IconButton from '@/components/ui/IconButton';

type SongRowProps = {
  song: ServiceSong;
  index: number;
  onEdit: () => void;
  /** `null`: no se sabe si tiene acordes. */
  hasChart: boolean | null;
  /** La canción tiene pistas: Play pregunta cómo tocarla. */
  onPlay?: () => void;
  layout: 'row' | 'table';
};

export default function SongRow({ song, index, onEdit, hasChart, onPlay, layout }: SongRowProps) {
  const title = song.song?.title ?? 'Canción';
  const artist = song.song?.artist;
  const place = { songId: song.song_id, serviceId: song.service_id, itemId: song.id };
  const youtubeUrl =
    song.song?.youtube_url && extractYoutubeId(song.song.youtube_url) ? song.song.youtube_url : null;

  if (layout === 'table') {
    return (
      <tr className='border-t border-border'>
        <td className='w-10 py-3 pl-4 align-middle font-display text-sm font-semibold text-muted'>
          {index + 1}
        </td>
        <td className='max-w-0 py-3 pr-3 align-middle'>
          <p className='line-clamp-2 break-words text-[15px] font-semibold text-text'>{title}</p>
          {artist && <p className='truncate text-[13px] text-muted'>{artist}</p>}
        </td>
        <td className='w-16 py-3 pr-3 align-middle'>
          {song.key ? <KeyChip value={song.key} /> : <span className='text-sm text-muted'>—</span>}
        </td>
        <td className='w-28 py-3 pr-3 align-middle text-sm text-text'>
          {song.starts_in ?? <span className='text-muted'>—</span>}
        </td>
        <td className='max-w-0 py-3 pr-3 align-middle'>
          <p className='truncate text-sm text-muted' title={song.notes ?? undefined}>
            {song.notes ?? '—'}
          </p>
        </td>
        <td className='w-46 py-1.5 pr-2 align-middle'>
          <div className='flex items-center justify-end'>
            <ChartAction title={title} place={place} hasChart={hasChart} onPlay={onPlay} />
            <SingAction title={title} place={place} hasChart={hasChart} />
            {youtubeUrl && <VideoButton url={youtubeUrl} title={title} />}
            <IconButton label={`Editar «${title}»`} icon={Pencil} onClick={onEdit} />
          </div>
        </td>
      </tr>
    );
  }

  const meta = [artist, song.starts_in ? `Comienza en ${song.starts_in}` : null]
    .filter(Boolean)
    .join(' · ');

  return (
    <li className='flex items-center border-t border-border pr-1 first:border-t-0 sm:gap-1 sm:pr-2'>
      <button
        type='button'
        onClick={onEdit}
        className='flex min-h-[60px] min-w-0 flex-1 items-center gap-2 py-2.5 pl-3 text-left transition-colors hover:bg-surface-2 sm:gap-3 sm:pl-4'>
        <span className='w-5 shrink-0 text-center font-display text-sm font-semibold text-muted'>
          {index + 1}
        </span>
        <span className='flex min-w-0 flex-1 flex-col'>
          <span className='line-clamp-2 break-words text-[15px] font-semibold text-text'>{title}</span>
          {meta && <span className='truncate text-[13px] text-muted'>{meta}</span>}
          {song.notes && <span className='truncate text-[13px] italic text-muted'>{song.notes}</span>}
        </span>
        {song.key && <KeyChip value={song.key} />}
      </button>
      {youtubeUrl && <VideoButton url={youtubeUrl} title={title} />}
      <SingAction title={title} place={place} hasChart={hasChart} />
      <ChartAction title={title} place={place} hasChart={hasChart} onPlay={onPlay} labelClass='hidden pr-2 sm:inline' />
    </li>
  );
}
