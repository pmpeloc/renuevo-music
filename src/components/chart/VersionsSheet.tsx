'use client';

import { useEffect, useState } from 'react';
import ConfirmDialog from '@/components/ConfirmDialog';
import Button from '@/components/ui/Button';
import Sheet from '@/components/ui/Sheet';
import Skeleton from '@/components/ui/Skeleton';
import { loadVersions, type ChartVersion } from '@/lib/chartStore';
import { formatDate } from '@/lib/utils';
import ChartPreview from './ChartPreview';

type VersionsSheetProps = {
  songId: string;
  /** Hay cambios en el editor que todavía no se guardaron. */
  dirty: boolean;
  onClose: () => void;
  onRestore: (version: ChartVersion) => void;
};

function when(iso: string): string {
  const date = new Date(iso);
  const time = `${date.getHours()}:${String(date.getMinutes()).padStart(2, '0')}`;
  const year = date.getFullYear() === new Date().getFullYear() ? '' : ` de ${date.getFullYear()}`;
  return `${formatDate(date)}${year}, ${time}`;
}

export default function VersionsSheet({ songId, dirty, onClose, onRestore }: VersionsSheetProps) {
  const [versions, setVersions] = useState<ChartVersion[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [chosen, setChosen] = useState<ChartVersion | null>(null);

  useEffect(() => {
    let cancelled = false;
    loadVersions(songId).then(
      (loaded) => !cancelled && setVersions(loaded),
      () => !cancelled && setFailed(true),
    );
    return () => {
      cancelled = true;
    };
  }, [songId]);

  return (
    <>
      <Sheet open title='Versiones anteriores' onClose={onClose}>
        {failed ? (
          <p role='alert' className='text-[15px] text-danger'>
            No se pudieron cargar. Revisá la conexión y volvé a abrir esta hoja.
          </p>
        ) : !versions ? (
          <div role='status' aria-label='Cargando versiones' className='flex flex-col gap-2'>
            <Skeleton className='h-16 rounded-[14px]' />
            <Skeleton className='h-16 rounded-[14px]' />
          </div>
        ) : versions.length === 0 ? (
          <p className='text-[15px] leading-relaxed text-muted'>
            Todavía no hay. Cada vez que alguien guarda cambios, lo que estaba queda acá.
          </p>
        ) : (
          <ul className='flex flex-col'>
            {versions.map((version) => (
              <li key={version.version} className='border-b border-border py-2 last:border-b-0'>
                <div className='flex items-center gap-2'>
                  <div className='min-w-0 flex-1'>
                    <p className='truncate text-[15px] font-semibold text-text'>
                      {version.author?.name ?? 'Alguien que ya no está'}
                    </p>
                    <p className='text-[13px] text-muted'>
                      {when(version.updated_at)} · Tono {version.original_key}
                    </p>
                  </div>
                  <Button variant='ghost' className='shrink-0' onClick={() => setChosen(version)}>
                    Volver a esta
                  </Button>
                </div>
                <details>
                  <summary className='flex h-11 w-fit cursor-pointer items-center rounded-xl text-sm text-accent-text'>
                    Ver cómo estaba
                  </summary>
                  <div className='pb-2'>
                    <ChartPreview body={version.body} originalKey={version.original_key} />
                  </div>
                </details>
              </li>
            ))}
          </ul>
        )}
      </Sheet>
      {chosen && (
        <ConfirmDialog
          title='¿Volver a esta versión?'
          description={
            dirty
              ? 'Tenés cambios sin guardar y se van a perder. La versión que está guardada ahora queda entre las anteriores.'
              : 'Se guarda como una versión nueva. La que está ahora queda entre las anteriores.'
          }
          cancelLabel='Cancelar'
          confirmLabel='Volver a esta'
          pendingLabel='Guardando…'
          pending={false}
          onCancel={() => setChosen(null)}
          onConfirm={() => onRestore(chosen)}
        />
      )}
    </>
  );
}
