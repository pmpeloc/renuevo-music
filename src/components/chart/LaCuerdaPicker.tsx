'use client';

import { useEffect, useMemo, useState } from 'react';
import { RotateCw } from 'lucide-react';
import Button from '@/components/ui/Button';
import Skeleton from '@/components/ui/Skeleton';
import { importChart } from '@/lib/chartImport';
import { saveChart } from '@/lib/chartStore';
import type { LaCuerdaAnswer } from '@/lib/lacuerda';
import { getActiveProfileId } from '@/lib/utils';
import type { MusicalKey, Song } from '@/types';
import ChartPreview from './ChartPreview';

type LaCuerdaPickerProps = {
  song: Song;
  /** Ya hay acordes guardados: los elegidos acá, o los que cargó otra persona mientras tanto. */
  onSaved: () => void;
};

type Option = { version: number; url: string; body: string; key: MusicalKey; notes: number };

const OFFLINE: LaCuerdaAnswer = { result: 'error', error: 'No se pudo buscar en La Cuerda. Revisá la conexión' };

/** Busca la canción en La Cuerda y muestra las versiones. Es un respaldo: lo elegido se guarda sin revisar. */
export default function LaCuerdaPicker({ song, onSaved }: LaCuerdaPickerProps) {
  const [answer, setAnswer] = useState<LaCuerdaAnswer | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [saving, setSaving] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);
  const { title, artist } = song;

  useEffect(() => {
    if (!artist?.trim()) return;
    const abort = new AbortController();
    fetch(`/api/lacuerda?${new URLSearchParams({ titulo: title, artista: artist })}`, { signal: abort.signal })
      .then((response) => response.json() as Promise<LaCuerdaAnswer>)
      .catch(() => OFFLINE)
      .then((loaded) => {
        if (!abort.signal.aborted) setAnswer(loaded);
      });
    return () => abort.abort();
  }, [title, artist, attempt]);

  const options = useMemo<Option[]>(() => {
    if (answer?.result !== 'found') return [];
    return answer.versions.flatMap(({ version, url, text }) => {
      const { body, suggestedKey, issues } = importChart(text);
      return suggestedKey ? [{ version, url, body, key: suggestedKey, notes: issues.length }] : [];
    });
  }, [answer]);

  async function pick({ version, url, body, key }: Option) {
    setSaving(version);
    setFailed(false);
    const result = await saveChart(
      {
        song_id: song.id,
        body,
        original_key: key,
        source: 'lacuerda',
        source_url: url,
        reviewed: false,
        updated_by: getActiveProfileId(),
      },
      null,
    );
    if (result === 'error') {
      setFailed(true);
      setSaving(null);
    } else {
      onSaved();
    }
  }

  return (
    <section
      aria-labelledby='lacuerda-title'
      className='flex flex-col gap-3 rounded-[18px] border border-border bg-surface p-4 lg:p-5'>
      <h2 id='lacuerda-title' className='text-sm font-semibold text-text'>
        En La Cuerda
      </h2>
      {!artist?.trim() ? (
        <p className='text-[15px] text-muted'>Para buscarla ahí hace falta el artista. Agregalo desde Canciones.</p>
      ) : !answer ? (
        <div role='status' className='flex flex-col gap-2'>
          <p className='text-[15px] text-muted'>Buscando… Puede tardar hasta medio minuto. Mientras tanto podés pegarla acá abajo.</p>
          <Skeleton className='h-14 rounded-[14px]' />
        </div>
      ) : answer.result === 'missing' ? (
        <p role='status' className='text-[15px] text-muted'>
          No está con este título y artista. Buscala en Cifra Club o escribila acá abajo.
        </p>
      ) : answer.result !== 'found' ? (
        <div role='status' className='flex flex-wrap items-center gap-3'>
          <p className='text-[15px] text-muted'>{answer.error}.</p>
          {/* Si la rechazaron, no se insiste. */}
          {answer.result !== 'refused' && (
            <Button
              variant='secondary'
              icon={RotateCw}
              onClick={() => {
                setAnswer(null);
                setAttempt((n) => n + 1);
              }}>
              Reintentar
            </Button>
          )}
        </div>
      ) : (
        <>
          <p role='status' className={`text-[15px] ${answer.exact ? 'text-muted' : 'text-warning'}`}>
            {answer.exact
              ? 'Elegí una versión para empezar. Queda «Sin revisar» hasta que alguien la mire.'
              : `Encontramos «${answer.title}», que se parece. Fijate que sea la misma canción antes de elegir.`}
          </p>
          <ul className='flex flex-col'>
            {options.map((option, i) => (
              <li key={option.version} className='border-b border-border py-2 last:border-b-0'>
                <div className='flex items-center gap-2'>
                  <div className='min-w-0 flex-1'>
                    <p className='text-[15px] font-semibold text-text'>Versión {option.version}</p>
                    <p className='text-[13px] text-muted'>
                      Tono {option.key}
                      {option.notes > 0 && ` · ${option.notes === 1 ? '1 aviso' : `${option.notes} avisos`}`}
                    </p>
                  </div>
                  <Button
                    variant='secondary'
                    className='shrink-0'
                    aria-label={`Usar esta: versión ${option.version}`}
                    loading={saving === option.version}
                    disabled={saving !== null}
                    onClick={() => pick(option)}>
                    Usar esta
                  </Button>
                </div>
                <details open={i === 0}>
                  <summary className='flex h-11 w-fit cursor-pointer items-center rounded-xl text-sm text-accent-text'>
                    Vista previa
                  </summary>
                  <div
                    role='region'
                    aria-label={`Vista previa de la versión ${option.version}`}
                    tabIndex={0}
                    className='mb-2 max-h-72 overflow-y-auto rounded-[14px] border border-border bg-bg p-3'>
                    <ChartPreview body={option.body} originalKey={option.key} />
                  </div>
                </details>
              </li>
            ))}
          </ul>
          {answer.more && (
            <p className='text-[13px] text-muted'>Hay más versiones. Volvé a abrir la pantalla en un rato para verlas.</p>
          )}
          {failed && (
            <p role='alert' className='text-sm text-danger'>
              No se pudo guardar. Revisá la conexión y probá de nuevo.
            </p>
          )}
        </>
      )}
    </section>
  );
}
