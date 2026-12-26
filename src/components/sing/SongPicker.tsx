import AppShell from '@/components/AppShell';
import PageHeader from '@/components/ui/PageHeader';
import SongList from './SongList';

export default function SongPicker({ profileId }: { profileId: string }) {
  return (
    <AppShell>
      <div className='h-full overflow-y-auto'>
        <div className='mx-auto flex max-w-[1200px] flex-col gap-6 px-4 pt-3 pb-8 lg:px-8 lg:pt-8'>
          <PageHeader title='Modo ensayo' subtitle='Elegí una canción y cantala con el piano. En prueba: no cambia nada de tus servicios.' />
          <SongList profileId={profileId} hrefFor={(songId) => `/cantar?${new URLSearchParams({ cancion: songId })}`} />
        </div>
      </div>
    </AppShell>
  );
}
