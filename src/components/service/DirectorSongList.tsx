'use client';

import { Plus } from 'lucide-react';
import type { Profile, ServiceSong } from '@/types';
import Avatar from '@/components/ui/Avatar';
import Button from '@/components/ui/Button';
import SongRow from './SongRow';

type DirectorSongListProps = {
  title: string;
  subtitle: string;
  profile?: Profile;
  songs: ServiceSong[];
  /** Canciones con acordes; `null` si no se sabe. */
  chartedSongs: Set<string> | null;
  /** Las que tienen los instrumentos del video por separado. */
  tracked: Set<string>;
  onPlay: (song: ServiceSong) => void;
  emptyText: string;
  /** Sin onAdd la lista es de solo edición (canciones sin director asignado). */
  onAdd?: () => void;
  onEdit: (song: ServiceSong) => void;
  warning?: boolean;
};

export default function DirectorSongList({
  title,
  subtitle,
  profile,
  songs,
  chartedSongs,
  tracked,
  onPlay,
  emptyText,
  onAdd,
  onEdit,
  warning = false,
}: DirectorSongListProps) {
  return (
    <section className='overflow-hidden rounded-[20px] border border-border bg-surface'>
      <div className='flex items-center justify-between gap-3 py-3 pr-3 pl-4'>
        <div className='flex min-w-0 items-center gap-3'>
          {profile && <Avatar profile={profile} size='sm' />}
          <div className='flex min-w-0 flex-col'>
            <h2 className='truncate font-display text-base font-semibold text-text'>{title}</h2>
            <p className={`truncate text-[13px] ${warning ? 'text-warning' : 'text-muted'}`}>{subtitle}</p>
          </div>
        </div>
        {onAdd && (
          <Button variant='ghost' icon={Plus} onClick={onAdd} className='shrink-0'>
            Agregar
          </Button>
        )}
      </div>

      {songs.length === 0 ? (
        <p className='border-t border-border px-4 py-6 text-center text-[15px] text-muted'>{emptyText}</p>
      ) : (
        <>
          <ol className='border-t border-border xl:hidden'>
            {songs.map((song, index) => (
              <SongRow
                key={song.id}
                song={song}
                index={index}
                layout='row'
                hasChart={chartedSongs && chartedSongs.has(song.song_id)}
                onEdit={() => onEdit(song)}
                onPlay={tracked.has(song.song_id) ? () => onPlay(song) : undefined}
              />
            ))}
          </ol>
          <table className='hidden w-full table-fixed text-left xl:table'>
            <thead>
              <tr className='border-t border-border text-xs font-semibold tracking-wide text-muted uppercase'>
                <th scope='col' className='w-10 py-2 pl-4 font-semibold'>
                  #
                </th>
                <th scope='col' className='py-2 pr-3 font-semibold'>
                  Canción
                </th>
                <th scope='col' className='w-16 py-2 pr-3 font-semibold'>
                  Tono
                </th>
                <th scope='col' className='w-28 py-2 pr-3 font-semibold'>
                  Comienza en
                </th>
                <th scope='col' className='py-2 pr-3 font-semibold'>
                  Notas
                </th>
                <th scope='col' className='w-46 py-2 pr-4 font-semibold'>
                  <span className='sr-only'>Acciones</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {songs.map((song, index) => (
                <SongRow
                  key={song.id}
                  song={song}
                  index={index}
                  layout='table'
                  hasChart={chartedSongs && chartedSongs.has(song.song_id)}
                  onEdit={() => onEdit(song)}
                onPlay={tracked.has(song.song_id) ? () => onPlay(song) : undefined}
                />
              ))}
            </tbody>
          </table>
        </>
      )}
    </section>
  );
}
