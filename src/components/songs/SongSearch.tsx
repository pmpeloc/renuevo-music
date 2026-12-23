import { Search } from 'lucide-react';

type SongSearchProps = { value: string; onChange: (value: string) => void };

export default function SongSearch({ value, onChange }: SongSearchProps) {
  return (
    <div className='relative'>
      <Search
        size={18}
        aria-hidden='true'
        className='pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-muted'
      />
      <input
        type='search'
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder='Buscá por título o artista'
        aria-label='Buscar canciones'
        autoComplete='off'
        className='input-ring h-12 w-full rounded-xl border border-field-border bg-surface pr-3.5 pl-10 text-base text-text placeholder:text-muted'
      />
    </div>
  );
}
