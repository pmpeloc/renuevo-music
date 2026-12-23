'use client';

import { useMemo, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { ExternalLink, History, Play, X } from 'lucide-react';
import KeyPicker from '@/components/songs/KeyPicker';
import ConfirmDialog from '@/components/ConfirmDialog';
import Button from '@/components/ui/Button';
import Chip from '@/components/ui/Chip';
import IconButton from '@/components/ui/IconButton';
import PageHeader from '@/components/ui/PageHeader';
import Sheet from '@/components/ui/Sheet';
import { useLeaveGuard } from '@/hooks/useLeaveGuard';
import { parseChart, type ChartIssue } from '@/lib/chart';
import { SECTION_NAMES, needsImport, placeNotes, prepareInsert, withRoute } from '@/lib/chartEdit';
import { importChart } from '@/lib/chartImport';
import { playHref, type ChartPlace } from '@/lib/chartLinks';
import { searchLinks, sourceOf, webUrl } from '@/lib/chartSources';
import { loadAuthorName, loadChart, markReviewed, saveChart, type ChartDraft, type ChartVersion } from '@/lib/chartStore';
import { getActiveProfileId } from '@/lib/utils';
import type { MusicalKey, Song, SongChart } from '@/types';
import ChartPreview from './ChartPreview';
import ChartTextarea, { type ChartTextareaHandle } from './ChartTextarea';
import RouteList from './RouteList';
import VersionsSheet from './VersionsSheet';

type ChartEditorProps = {
  song: Song;
  /** Lo guardado al abrir; `null` si la canción todavía no tiene acordes. */
  initial: SongChart | null;
  place: ChartPlace;
  /** Para elegir en vez de escribir. Se ve mientras no haya nada escrito ni guardado, porque elegir lo reemplaza. */
  suggestions?: ReactNode;
};

type Conflict = { theirs: SongChart; author: string | null; mine: ChartDraft; showing: boolean };

const CARD = 'rounded-[18px] border border-border bg-surface p-4 lg:p-5';
const CHANGED = 'Alguien guardó otros acordes mientras tanto. Volvé a abrir la pantalla para verlos.';
const NO_CONNECTION = 'No se pudo guardar. Lo que escribiste sigue acá: revisá la conexión y probá de nuevo.';

export default function ChartEditor({ song, initial, place, suggestions }: ChartEditorProps) {
  const [base, setBase] = useState<ChartDraft & { version: number } | null>(initial);
  const [body, setBody] = useState(initial?.body ?? '');
  const [originalKey, setOriginalKey] = useState<MusicalKey | null>(initial?.original_key ?? null);
  const [sourceUrl, setSourceUrl] = useState(initial?.source_url ?? '');
  const [notes, setNotes] = useState<ChartIssue[]>([]);
  const [proposedKey, setProposedKey] = useState<MusicalKey | null>(null);
  const [tab, setTab] = useState<'text' | 'preview'>('text');
  const [versionsOpen, setVersionsOpen] = useState(false);
  const [conflict, setConflict] = useState<Conflict | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');
  const field = useRef<ChartTextareaHandle>(null);

  const { chart, issues } = useMemo(() => parseChart(body), [body]);
  const warnings = useMemo(() => {
    const { placed, loose } = placeNotes(notes, body);
    return {
      byLine: [...issues, ...placed].sort((a, b) => a.line - b.line),
      // Un acorde que no se reconoce ya está marcado en su renglón.
      loose: loose.filter((note) => !issues.some(({ text }) => text === note.text)),
    };
  }, [notes, body, issues]);

  const dirty =
    body !== (base?.body ?? '') ||
    originalKey !== (base?.original_key ?? null) ||
    sourceUrl.trim() !== (base?.source_url ?? '');
  const guard = useLeaveGuard(dirty);

  const badUrl = sourceUrl.trim() !== '' && !webUrl(sourceUrl);
  const empty = !body.trim();
  const missing = empty
    ? null
    : !originalKey
      ? 'Elegí el tono original para guardar.'
      : badUrl
        ? 'El enlace de origen tiene que empezar con http:// o https://.'
        : null;

  function edit(change: () => void) {
    setSaved(false);
    setError('');
    change();
  }

  function handlePaste(text: string, all: boolean): boolean {
    if (!text.trim() || !needsImport(text, !all)) {
      if (all) setNotes([]);
      return false;
    }
    const imported = importChart(text);
    field.current?.insert(all ? imported.body : prepareInsert(imported.body), all);
    setNotes((current) => (all ? imported.issues : [...current, ...imported.issues]));
    if (imported.suggestedKey && (all || !originalKey)) {
      setOriginalKey(imported.suggestedKey);
      setProposedKey(imported.suggestedKey);
    }
    return true;
  }

  async function persist(draft: ChartDraft, expectedVersion: number | null) {
    setSaving(true);
    setError('');
    const result = await saveChart(draft, expectedVersion);
    if (result === 'saved') {
      setBase({ ...draft, version: (expectedVersion ?? 0) + 1 });
      setConflict(null);
      setSaved(true);
    } else if (result === 'error') {
      setError(NO_CONNECTION);
    } else {
      await handleConflict(draft);
    }
    setSaving(false);
  }

  async function handleConflict(mine: ChartDraft) {
    try {
      const theirs = await loadChart(mine.song_id);
      if (!theirs) {
        setError('La canción ya no tiene acordes guardados. Copiá lo tuyo, volvé a abrir la pantalla y guardalo ahí.');
      } else if (
        theirs.body === mine.body &&
        theirs.original_key === mine.original_key &&
        theirs.source_url === mine.source_url
      ) {
        // Lo mío ya había llegado y se cortó la respuesta.
        setBase(theirs);
        setConflict(null);
        setSaved(true);
      } else {
        setConflict({ theirs, author: await loadAuthorName(theirs.updated_by), mine, showing: false });
      }
    } catch {
      setError(NO_CONNECTION);
    }
  }

  /** «Está bien»: lo guardado queda revisado, sin cambiarle nada. */
  async function approve() {
    if (!base) return;
    setSaving(true);
    setError('');
    const { result, chart: marked } = await markReviewed(base, getActiveProfileId());
    setBase(marked);
    if (result === 'saved') setSaved(true);
    else setError(result === 'conflict' ? CHANGED : 'No se pudo marcar. Revisá la conexión y probá de nuevo.');
    setSaving(false);
  }

  function save() {
    if (empty || missing || !originalKey) return;
    const url = sourceUrl.trim();
    void persist(
      {
        song_id: song.id,
        body,
        original_key: originalKey,
        source: base && url === (base.source_url ?? '') ? base.source : sourceOf(url),
        source_url: url || null,
        reviewed: true, // los miró quien los guarda
        updated_by: getActiveProfileId(),
      },
      base?.version ?? null,
    );
  }

  function restore(version: ChartVersion) {
    setVersionsOpen(false);
    setBody(version.body);
    setOriginalKey(version.original_key);
    setSourceUrl(version.source_url ?? '');
    setNotes([]);
    setProposedKey(null);
    void persist(
      {
        song_id: song.id,
        body: version.body,
        original_key: version.original_key,
        source: version.source,
        source_url: version.source_url,
        reviewed: version.reviewed,
        updated_by: getActiveProfileId(),
      },
      base?.version ?? null,
    );
  }

  return (
    <div className='flex h-full flex-col'>
      <div className='min-h-0 flex-1 overflow-y-auto'>
        <div className='mx-auto flex max-w-[1200px] flex-col gap-5 px-4 pt-4 pb-8 lg:px-8 lg:pt-8'>
          <PageHeader
            title={song.title}
            subtitle={song.artist ?? undefined}
            back={
              place.serviceId
                ? { href: `/service/${encodeURIComponent(place.serviceId)}`, label: 'Servicio' }
                : { href: '/canciones', label: 'Canciones' }
            }
          />

          <div className='flex flex-col gap-2'>
            <div className='flex flex-wrap gap-2'>
              {searchLinks(song.title, song.artist).map(({ label, url }) => (
                <a
                  key={url}
                  href={url}
                  target='_blank'
                  rel='noopener noreferrer'
                  className='inline-flex h-11 items-center gap-2 rounded-xl border border-border-strong px-4 text-[15px] font-semibold text-text hover:bg-surface-2'>
                  <ExternalLink size={18} aria-hidden='true' />
                  {label}
                </a>
              ))}
            </div>
            <p className='text-[13px] text-muted'>Se abre en otra pestaña. Copiá la canción y pegala acá abajo.</p>
          </div>

          {base && !base.reviewed && (
            <div className={`flex flex-wrap items-center justify-between gap-3 ${CARD}`}>
              <div className='min-w-0'>
                <p className='text-sm font-semibold text-warning'>Sin revisar</p>
                <p className='text-[13px] text-muted'>
                  {dirty ? 'Al guardar tus cambios, quedan revisados.' : 'Todavía nadie se fijó si estos acordes están bien.'}
                </p>
              </div>
              {!dirty && (
                <Button variant='secondary' disabled={saving} onClick={approve}>
                  Está bien
                </Button>
              )}
            </div>
          )}

          {!base && suggestions && <div hidden={!empty}>{suggestions}</div>}

          <div role='group' aria-label='Qué ver' className='flex gap-2 lg:hidden'>
            <Chip size='lg' pressed={tab === 'text'} onClick={() => setTab('text')}>
              Texto
            </Chip>
            <Chip size='lg' pressed={tab === 'preview'} onClick={() => setTab('preview')}>
              Vista previa
            </Chip>
          </div>

          <div className='grid items-start gap-5 lg:grid-cols-2'>
            <div className={`min-w-0 flex-col gap-5 lg:flex ${tab === 'text' ? 'flex' : 'hidden'}`}>
              <div className='flex flex-col gap-2'>
                <label htmlFor='chart-body' className='text-sm font-semibold text-text'>
                  Letra y acordes
                </label>
                {!empty && (
                  <>
                    <p id='marcar-title' className='text-[13px] text-muted'>
                      Tocá el renglón donde empieza una parte y elegí cuál es:
                    </p>
                    {/* Fijos arriba: en una canción larga, el renglón que se toca queda lejos del principio. */}
                    <div
                      role='group'
                      aria-labelledby='marcar-title'
                      className='no-scrollbar sticky top-0 z-10 flex gap-1.5 overflow-x-auto bg-bg py-1.5'>
                      {SECTION_NAMES.map((name) => (
                        <button
                          key={name}
                          type='button'
                          onClick={() => field.current?.mark(name)}
                          className='relative h-9 shrink-0 rounded-full border border-field-border px-3.5 text-sm font-medium text-text after:absolute after:inset-x-0 after:-inset-y-1 hover:bg-surface-2'>
                          {name}
                        </button>
                      ))}
                    </div>
                  </>
                )}
                <ChartTextarea
                  ref={field}
                  id='chart-body'
                  value={body}
                  issues={warnings.byLine}
                  onChange={(value) => edit(() => setBody(value))}
                  onPaste={handlePaste}
                />
                <p className='text-[13px] leading-relaxed text-muted'>
                  {'{Coro} abre una sección y [G] va justo antes de la sílaba donde cambia el acorde.'}
                </p>
              </div>

              {(warnings.byLine.length > 0 || warnings.loose.length > 0) && (
                <section aria-label='Avisos' className={CARD}>
                  <h2 className='text-sm font-semibold text-warning'>Para revisar</h2>
                  <ul className='mt-1 flex flex-col'>
                    {warnings.byLine.map(({ line, text, reason }, i) => (
                      <li key={`${line}-${i}`} className='border-b border-border last:border-b-0'>
                        <button
                          type='button'
                          onClick={() => field.current?.focusLine(line)}
                          className='flex min-h-11 w-full flex-col justify-center py-2 text-left text-sm hover:text-accent-soft'>
                          <span className='max-w-full truncate text-text'>
                            Renglón {line} · {text}
                          </span>
                          <span className='text-muted'>{reason}</span>
                        </button>
                      </li>
                    ))}
                    {warnings.loose.map((note, i) => (
                      <li key={`pegado-${i}`} className='flex items-center border-b border-border last:border-b-0'>
                        <p className='flex min-w-0 flex-1 flex-col py-2 text-sm'>
                          <span className='truncate text-text'>En lo pegado · {note.text}</span>
                          <span className='text-muted'>{note.reason}</span>
                        </p>
                        <IconButton
                          label='Descartar este aviso'
                          icon={X}
                          onClick={() => setNotes((current) => current.filter((n) => n !== note))}
                        />
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              <div className={CARD}>
                <KeyPicker
                  label='Tono original'
                  value={originalKey}
                  onChange={(key) =>
                    edit(() => {
                      setOriginalKey(key);
                      setProposedKey(null);
                    })
                  }
                  hint={
                    proposedKey
                      ? `Propusimos ${proposedKey} por lo que pegaste. Revisá que sea el tono de los acordes escritos.`
                      : 'Es el tono de los acordes escritos, no el que suena con capo.'
                  }
                />
              </div>

              {chart.sections.length > 0 && (
                <section aria-labelledby='chart-route' className='flex flex-col gap-2'>
                  <h2 id='chart-route' className='text-sm font-semibold text-text'>
                    Recorrido
                  </h2>
                  <RouteList
                    sections={chart.sections}
                    route={chart.route}
                    onChange={(route) => edit(() => setBody(withRoute(body, route)))}
                  />
                </section>
              )}

              <div className='flex flex-col gap-2'>
                <label htmlFor='chart-source' className='text-sm font-semibold text-text'>
                  Enlace de origen (opcional)
                </label>
                <input
                  id='chart-source'
                  type='url'
                  inputMode='url'
                  value={sourceUrl}
                  onChange={(event) => edit(() => setSourceUrl(event.target.value))}
                  placeholder='https://'
                  aria-invalid={badUrl || undefined}
                  className='input-ring h-12 w-full rounded-xl border border-field-border bg-surface-2 px-3.5 text-base text-text'
                />
              </div>
            </div>

            <section
              aria-label='Vista previa'
              className={`min-w-0 lg:sticky lg:top-0 lg:block lg:max-h-[calc(100dvh-200px)] lg:overflow-y-auto ${CARD} ${tab === 'preview' ? 'block' : 'hidden'}`}>
              <ChartPreview body={body} originalKey={originalKey} />
            </section>
          </div>
        </div>
      </div>

      <footer className='shrink-0 border-t border-border bg-surface px-4 py-3 lg:px-8'>
        <div className='mx-auto flex max-w-[1200px] flex-col gap-2'>
          <div aria-live='polite' className='text-sm empty:hidden'>
            {error ? (
              <p className='text-danger'>{error}</p>
            ) : missing ? (
              <p className='text-warning'>{missing}</p>
            ) : saved && !dirty ? (
              <p className='text-muted'>Guardado.</p>
            ) : null}
          </div>
          <div className='flex items-center justify-between gap-2'>
            {base ? (
              <Button variant='ghost' icon={History} className='-ml-2' disabled={saving} onClick={() => setVersionsOpen(true)}>
                <span className='sm:hidden'>Anteriores</span>
                <span className='hidden sm:inline'>Versiones anteriores</span>
              </Button>
            ) : (
              <span />
            )}
            <div className='flex items-center gap-2'>
              {base && !dirty && (
                <Link
                  href={playHref(place)}
                  className='inline-flex h-11 items-center gap-2 rounded-xl border border-border-strong px-4 text-[15px] font-semibold text-text hover:bg-surface-2'>
                  <Play size={18} aria-hidden='true' />
                  Tocar
                </Link>
              )}
              <Button variant='primary' loading={saving} disabled={!dirty || empty || missing !== null} onClick={save}>
                {saving ? 'Guardando…' : 'Guardar'}
              </Button>
            </div>
          </div>
        </div>
      </footer>

      {versionsOpen && (
        <VersionsSheet songId={song.id} dirty={dirty} onClose={() => setVersionsOpen(false)} onRestore={restore} />
      )}

      {conflict && (
        <Sheet
          open
          title={`${conflict.author ?? 'Alguien'} guardó cambios mientras editabas`}
          onClose={() => setConflict(null)}
          footer={
            <div className='flex flex-col gap-2 sm:flex-row'>
              {!conflict.showing && (
                <Button
                  variant='secondary'
                  className='flex-1'
                  disabled={saving}
                  onClick={() => setConflict({ ...conflict, showing: true })}>
                  Ver los suyos
                </Button>
              )}
              <Button
                variant='primary'
                className='flex-1'
                loading={saving}
                onClick={() => persist(conflict.mine, conflict.theirs.version)}>
                Guardar los míos igual
              </Button>
            </div>
          }>
          <p className='text-[15px] leading-relaxed text-muted'>
            Los tuyos siguen en el editor, sin guardar. Si los guardás igual, los suyos quedan en «Versiones anteriores».
          </p>
          {error && (
            <p role='alert' className='mt-3 text-sm text-danger'>
              {error}
            </p>
          )}
          {conflict.showing && (
            <div className='mt-4 rounded-[14px] border border-border bg-bg p-4'>
              <p className='mb-3 text-[13px] text-muted'>Tono original: {conflict.theirs.original_key}</p>
              <ChartPreview body={conflict.theirs.body} originalKey={conflict.theirs.original_key} />
            </div>
          )}
        </Sheet>
      )}

      {guard.leaving && (
        <ConfirmDialog
          title='¿Salir sin guardar?'
          description='Los cambios que hiciste en los acordes se van a perder.'
          cancelLabel='Seguir editando'
          confirmLabel='Salir'
          pendingLabel='Saliendo…'
          pending={false}
          onCancel={guard.stay}
          onConfirm={guard.leave}
        />
      )}
    </div>
  );
}
