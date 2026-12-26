'use client';
import { useEffect, useId, useMemo, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { Song, SongCategory, SongKeyHistory, MusicalKey, ServiceSong } from '@/types';
import { useKeyFacts } from '@/hooks/useKeyFacts';
import { bothNames } from '@/lib/playView';
import { extractYoutubeId, getActiveProfileId, getYoutubeThumbnail, searchSongs } from '@/lib/utils';
import KeyAdvice from './songs/KeyAdvice';
import KeyPicker from './songs/KeyPicker';
import CategoryPicker from './CategoryPicker';
import { X, Search, Video, Info, Plus, RotateCw } from 'lucide-react';
import YouTubeSearchModal from './YouTubeSearchModal';
import VideoButton from './songs/VideoButton';
import Image from 'next/image';
import Sheet from './ui/Sheet';
import Button from './ui/Button';
import IconButton from './ui/IconButton';

interface AddSongModalProps {
  /**
   * service (por defecto): agrega o edita una canción en el listado de un servicio.
   * catalog-new / catalog-edit: alta o edición en el catálogo, sin tono, comienzo ni notas.
   */
  mode?: 'service' | 'catalog-new' | 'catalog-edit';
  serviceId?: string;
  profileId?: string;
  onClose: () => void;
  onSaved?: (ss: ServiceSong) => void;
  editingSong?: ServiceSong | null;
  /** Solo al editar: pide quitar la canción del listado (la página confirma). */
  onRemove?: () => void;
  /** catalog-edit: la canción del catálogo que se edita. */
  catalogSong?: Song | null;
  /** Modos catálogo: recibe la canción creada o actualizada. */
  onSongSaved?: (song: Song) => void;
  /** catalog-edit: pide eliminar la canción del catálogo (la página confirma). */
  onDelete?: () => void;
}

const SAVE_ERROR = 'No pudimos guardar. Revisá la conexión y probá de nuevo.';
const FIELD =
  'input-ring h-12 w-full rounded-xl border border-field-border bg-bg px-3.5 text-text placeholder:text-muted disabled:opacity-50';
const LABEL = 'mb-1.5 block text-sm font-semibold text-text';

function YoutubeField({
  value,
  onChange,
  onSearch,
}: {
  value: string;
  onChange: (url: string) => void;
  onSearch: () => void;
}) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className={LABEL}>
        Referencia de YouTube
      </label>
      <div className='flex gap-2'>
        <input
          id={id}
          type='url'
          inputMode='url'
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder='https://youtube.com/watch?v=…'
          className={`${FIELD} min-w-0 flex-1 text-base`}
        />
        <Button variant='secondary' icon={Search} onClick={onSearch} className='h-12 shrink-0'>
          Buscar
        </Button>
      </div>
      <VideoButton url={value} title='Video elegido' preview />
    </div>
  );
}

function SongFields({
  title,
  onTitle,
  artist,
  onArtist,
  category,
  onCategory,
  youtube,
  onYoutube,
  onSearchYoutube,
  warnMissingCategory,
}: {
  title: string;
  onTitle: (value: string) => void;
  artist: string;
  onArtist: (value: string) => void;
  category: SongCategory | null;
  onCategory: (value: SongCategory) => void;
  youtube: string;
  onYoutube: (value: string) => void;
  onSearchYoutube: () => void;
  warnMissingCategory: boolean;
}) {
  const titleId = useId();
  const artistId = useId();
  return (
    <div className='flex flex-col gap-4'>
      <div>
        <label htmlFor={titleId} className={LABEL}>
          Título <span aria-hidden='true'>*</span>
        </label>
        <input
          id={titleId}
          type='text'
          value={title}
          onChange={(e) => onTitle(e.target.value)}
          placeholder='Nombre de la canción'
          className={`${FIELD} text-base`}
        />
      </div>
      <div>
        <label htmlFor={artistId} className={LABEL}>
          Artista <span className='font-normal text-muted'>(opcional)</span>
        </label>
        <input
          id={artistId}
          type='text'
          value={artist}
          onChange={(e) => onArtist(e.target.value)}
          placeholder='Ej: Elevation Worship'
          className={`${FIELD} text-base`}
        />
      </div>
      <div>
        <p className={LABEL}>Categoría <span aria-hidden='true'>*</span></p>
        <CategoryPicker value={category} onChange={onCategory} />
        {warnMissingCategory && !category && (
          <p className='mt-1.5 text-[13px] text-warning'>
            Esta canción no tiene categoría. No se guardarán los cambios hasta que definás la categoría.
          </p>
        )}
      </div>
      <YoutubeField value={youtube} onChange={onYoutube} onSearch={onSearchYoutube} />
    </div>
  );
}

export default function AddSongModal({
  mode = 'service',
  serviceId,
  profileId,
  onClose,
  onSaved = () => {},
  editingSong,
  onRemove,
  catalogSong,
  onSongSaved,
  onDelete,
}: AddSongModalProps) {
  const isCatalog = mode !== 'service';
  const searchId = useId();
  const notesId = useId();

  // Búsqueda en catálogo (local, sin acentos)
  const [searchQuery, setSearchQuery] = useState('');
  const [catalog, setCatalog] = useState<Song[] | null>(null);
  const [selectedSong, setSelectedSong] = useState<Song | null>(null);

  // Campos de nueva canción
  const [newTitle, setNewTitle] = useState('');
  const [newArtist, setNewArtist] = useState('');
  const [newYoutube, setNewYoutube] = useState('');
  const [newCategory, setNewCategory] = useState<SongCategory | null>(null);
  const [showNewForm, setShowNewForm] = useState(mode === 'catalog-new');
  const [createdSongInModal, setCreatedSongInModal] = useState<Song | null>(null);

  // YouTube de canción existente (catálogo o edición)
  const [youtubeUrl, setYoutubeUrl] = useState(catalogSong?.youtube_url ?? '');

  // Campos editables de título/artista en modo edición
  const [editTitle, setEditTitle] = useState(catalogSong?.title ?? '');
  const [editArtist, setEditArtist] = useState(catalogSong?.artist ?? '');
  const [editCategory, setEditCategory] = useState<SongCategory | null>(catalogSong?.category ?? null);

  // Tono
  const [selectedKey, setSelectedKey] = useState<MusicalKey | null>(null);
  const [startsIn, setStartsIn] = useState<MusicalKey | null>(null);
  const [notes, setNotes] = useState('');
  const [keyHistory, setKeyHistory] = useState<SongKeyHistory | null>(null);
  const [preferencesLoading, setPreferencesLoading] = useState(false);
  const [preferencesError, setPreferencesError] = useState<string | null>(null);
  const [preferencesReload, setPreferencesReload] = useState(0);

  // En qué tono canta más fuerte toda la iglesia, según la voz de quien dirige.
  const { facts, reload: reloadFacts } = useKeyFacts(selectedSong?.id ?? null, profileId ?? null);
  const activeId = getActiveProfileId();

  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [showYoutubeSearch, setShowYoutubeSearch] = useState(false);

  // Inicializar si estamos editando
  useEffect(() => {
    if (editingSong) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setSelectedKey(editingSong.key);
      setStartsIn(editingSong.starts_in);
      setNotes(editingSong.notes ?? '');
      if (editingSong.song) {
        setSelectedSong(editingSong.song);
        setYoutubeUrl(editingSong.song.youtube_url ?? '');
        setEditTitle(editingSong.song.title ?? '');
        setEditArtist(editingSong.song.artist ?? '');
        setEditCategory(editingSong.song.category ?? null);
      }
    }
  }, [editingSong]);

  // Cargar catálogo una vez; el filtrado es local para tolerar acentos
  // ponytail: trae todo el catálogo (cientos de canciones); paginar si crece a miles
  useEffect(() => {
    if (editingSong || isCatalog) return;
    supabase
      .from('songs')
      .select('*')
      .order('title')
      .then(({ data }) => setCatalog(data ?? []));
  }, [editingSong, isCatalog]);

  const catalogResults = useMemo(() => {
    if (!catalog || !searchQuery.trim() || searchQuery.length < 2) return [];
    // El catálogo llega ordenado por título: desempata entre igual de relevantes.
    return searchSongs(catalog, searchQuery).slice(0, 8);
  }, [catalog, searchQuery]);

  const searching =
    !catalog && !!searchQuery.trim() && searchQuery.length >= 2;

  // Cargar historial de tono cuando se selecciona una canción
  useEffect(() => {
    let cancelled = false;

    if (createdSongInModal) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setKeyHistory(null);
      setPreferencesLoading(false);
      setPreferencesError(null);
      return;
    }

    if (!selectedSong || editingSong) {
      setKeyHistory(null);
      setPreferencesLoading(false);
      setPreferencesError(null);
      if (!editingSong) {
        setSelectedKey(null);
        setStartsIn(null);
        setNotes('');
      }
      return;
    }

    const songId = selectedSong.id;
    setKeyHistory(null);
    setSelectedKey(null);
    setStartsIn(null);
    setNotes('');
    setPreferencesError(null);
    setPreferencesLoading(true);

    async function loadPreference() {
      try {
        const { data, error } = await supabase
          .from('song_key_history')
          .select('*')
          .eq('profile_id', profileId)
          .eq('song_id', songId)
          .maybeSingle();
        if (cancelled) return;
        if (error) {
          setPreferencesError('No pudimos cargar tus preferencias.');
          return;
        }
        setKeyHistory(data);
        if (data) {
          setSelectedKey(data.key);
          setStartsIn(data.starts_in);
          setNotes(data.notes ?? '');
        }
      } catch {
        if (!cancelled) {
          setPreferencesError('No pudimos cargar tus preferencias.');
        }
      } finally {
        if (!cancelled) setPreferencesLoading(false);
      }
    }

    void loadPreference();
    return () => {
      cancelled = true;
    };
  }, [selectedSong, profileId, editingSong, createdSongInModal, preferencesReload]);

  function selectFromCatalog(song: Song) {
    setPreferencesLoading(true);
    setPreferencesError(null);
    setCreatedSongInModal(null);
    setSelectedSong(song);
    setYoutubeUrl(song.youtube_url ?? '');
    setEditCategory(song.category ?? null);
    setSearchQuery('');
    setShowNewForm(false);
  }

  async function saveNewSong(): Promise<Song | null> {
    if (!newTitle.trim() || !newCategory) return null;
    const { data, error } = await supabase
      .from('songs')
      .insert({
        title: newTitle.trim(),
        artist: newArtist.trim() || null,
        youtube_url: newYoutube.trim() || null,
        category: newCategory,
      })
      .select()
      .single();
    if (error || !data) return null;
    return data;
  }

  // Alta o edición en el catálogo (sin listado de servicio).
  async function handleCatalogSave(): Promise<boolean> {
    setSaving(true);
    let song: Song | null = null;
    if (mode === 'catalog-new') {
      song = await saveNewSong();
    } else if (catalogSong) {
      const { data, error } = await supabase
        .from('songs')
        .update({
          title: editTitle.trim(),
          artist: editArtist.trim() || null,
          youtube_url: youtubeUrl.trim() || null,
          category: editCategory,
        })
        .eq('id', catalogSong.id)
        .select()
        .single();
      if (!error && data) song = data;
    }
    setSaving(false);
    if (!song) return false;
    onSongSaved?.(song);
    onClose();
    return true;
  }

  // Devuelve true si guardó; cualquier salida temprana es un guardado fallido.
  async function handleSave() {
    setSaving(true);
    let song = selectedSong ?? createdSongInModal;
    let createdInThisModal = !!createdSongInModal;
    const createdNewSong = !song && showNewForm;

    if (createdNewSong) {
      song = await saveNewSong();
      if (!song) {
        setSaving(false);
        return;
      }
      createdInThisModal = true;
      setCreatedSongInModal(song);
    }

    if (!song) {
      setSaving(false);
      return;
    }

    // Actualizar campos del catálogo si cambiaron (título, artista, youtube, categoría)
    const cleanUrl = (createdInThisModal ? newYoutube : youtubeUrl).trim() || null;
    const cleanTitle = editingSong ? editTitle.trim() : song.title;
    const cleanArtist = editingSong ? (editArtist.trim() || null) : (song.artist ?? null);
    const cleanCategory = createdInThisModal ? (song.category ?? null) : editCategory;
    const needsCatalogUpdate =
      cleanUrl !== (song.youtube_url ?? null) ||
      cleanCategory !== (song.category ?? null) ||
      (editingSong && (cleanTitle !== song.title || cleanArtist !== (song.artist ?? null)));
    if (needsCatalogUpdate) {
      const updatePayload: Record<string, string | null> = { youtube_url: cleanUrl, category: cleanCategory };
      if (editingSong) {
        updatePayload.title = cleanTitle || song.title;
        updatePayload.artist = cleanArtist;
      }
      const { error } = await supabase
        .from('songs')
        .update(updatePayload)
        .eq('id', song.id);
      if (error) {
        setSaving(false);
        return;
      }
      if (createdInThisModal) {
        song = { ...song, youtube_url: cleanUrl };
        setCreatedSongInModal(song);
      }
    }

    let result;
    if (editingSong) {
      const { data, error } = await supabase
        .from('service_songs')
        .update({
          notes: notes.trim() || null,
          // Lo que no se tocó no se manda: mientras tanto otro pudo cambiarlo desde «Tocar».
          ...(startsIn !== editingSong.starts_in && { starts_in: startsIn }),
          ...(selectedKey !== editingSong.key && { key: selectedKey, key_changed_by: getActiveProfileId() }),
        })
        .eq('id', editingSong.id)
        .select('*, song:songs(*), profile:profiles(*)')
        .single();
      if (error || !data) {
        setSaving(false);
        return;
      }
      result = data;
    } else {
      // Obtener el próximo order_index
      const { data: existing } = await supabase
        .from('service_songs')
        .select('order_index')
        .eq('service_id', serviceId)
        .eq('profile_id', profileId)
        .order('order_index', { ascending: false })
        .limit(1);
      const nextIndex =
        existing && existing.length > 0 ? existing[0].order_index + 1 : 0;

      const { data, error } = await supabase
        .from('service_songs')
        .insert({
          service_id: serviceId,
          profile_id: profileId,
          song_id: song.id,
          order_index: nextIndex,
          key: selectedKey,
          starts_in: startsIn,
          notes: notes.trim() || null,
        })
        .select('*, song:songs(*), profile:profiles(*)')
        .single();
      if (error || !data) {
        setSaving(false);
        return;
      }
      result = data;
    }

    if (result) {
      onSaved(result);
      onClose();
    }
    setSaving(false);
    return true;
  }

  async function submit() {
    setSaveError(null);
    const saved = isCatalog ? await handleCatalogSave() : await handleSave();
    if (!saved) setSaveError(SAVE_ERROR);
  }

  const ytId = youtubeUrl
    ? extractYoutubeId(youtubeUrl)
    : selectedSong?.youtube_url
      ? extractYoutubeId(selectedSong.youtube_url)
      : null;
  // En catalog-edit se exigen título y categoría; en el resto, una canción elegida o una nueva completa.
  const canSave =
    mode === 'catalog-edit'
      ? !!editTitle.trim() && !!editCategory
      : !!(selectedSong || (showNewForm && newTitle.trim() && newCategory));
  const preferencesBlocked = preferencesLoading || !!preferencesError;
  // Categoría obligatoria: al editar y al agregar una canción del catálogo sin categoría.
  const editBlocked = !!selectedSong && !editCategory;

  // Qué falta para poder guardar una canción nueva o editada (no aplica al elegir del catálogo).
  const missingHint =
    mode === 'catalog-edit' || mode === 'catalog-new' || (showNewForm && !selectedSong)
      ? (() => {
          const t = mode === 'catalog-edit' ? editTitle : newTitle;
          const c = mode === 'catalog-edit' ? editCategory : newCategory;
          if (!t.trim()) return 'El título es obligatorio.';
          if (!c) return 'Elegí la categoría para poder guardar.';
          return '';
        })()
      : '';

  // Título para la búsqueda de YouTube
  const youtubeSearchQuery = selectedSong?.title ?? (mode === 'catalog-edit' ? editTitle : newTitle);
  const openYoutubeSearch = () => setShowYoutubeSearch(true);

  const sheetTitle =
    mode === 'catalog-new'
      ? 'Nueva canción'
      : mode === 'catalog-edit' || editingSong
        ? 'Editar canción'
        : 'Agregar canción';
  const saveLabel = isCatalog
    ? mode === 'catalog-new'
      ? 'Guardar canción'
      : 'Guardar cambios'
    : editingSong
      ? 'Guardar cambios'
      : 'Agregar a la lista';

  const footer = (
    <div className='flex flex-col gap-2'>
      {saveError && (
        <p role='alert' className='text-sm text-danger'>
          {saveError}
        </p>
      )}
      {missingHint && !saving && (
        <p className='text-[13px] text-warning'>{missingHint}</p>
      )}
      <Button
        variant='primary'
        size='lg'
        onClick={submit}
        loading={saving}
        disabled={!canSave || saving || preferencesBlocked || editBlocked}
        className='w-full'>
        {preferencesLoading
          ? 'Cargando preferencias...'
          : saving
            ? 'Guardando…'
            : saveLabel}
      </Button>
      {editingSong && onRemove && (
        <button
          type='button'
          onClick={onRemove}
          disabled={saving}
          className='min-h-11 w-full rounded-xl text-base font-semibold text-danger transition-colors hover:bg-surface-2 disabled:opacity-50'>
          Quitar de la lista
        </button>
      )}
      {mode === 'catalog-edit' && onDelete && (
        <button
          type='button'
          onClick={onDelete}
          disabled={saving}
          className='min-h-11 w-full rounded-xl text-base font-semibold text-danger transition-colors hover:bg-surface-2 disabled:opacity-50'>
          Eliminar del catálogo
        </button>
      )}
    </div>
  );

  return (
    <>
      <Sheet open title={sheetTitle} onClose={onClose} footer={footer}>
        {/* ── MODOS CATÁLOGO: solo datos de la canción ── */}
        {mode === 'catalog-new' ? (
          <SongFields
            title={newTitle}
            onTitle={setNewTitle}
            artist={newArtist}
            onArtist={setNewArtist}
            category={newCategory}
            onCategory={setNewCategory}
            youtube={newYoutube}
            onYoutube={setNewYoutube}
            onSearchYoutube={openYoutubeSearch}
            warnMissingCategory={false}
          />
        ) : mode === 'catalog-edit' ? (
          <SongFields
            title={editTitle}
            onTitle={setEditTitle}
            artist={editArtist}
            onArtist={setEditArtist}
            category={editCategory}
            onCategory={setEditCategory}
            youtube={youtubeUrl}
            onYoutube={setYoutubeUrl}
            onSearchYoutube={openYoutubeSearch}
            warnMissingCategory
          />
        ) : (
          <div className='flex flex-col gap-5'>
            {/* ── BUSCAR EN CATÁLOGO ── */}
            {!editingSong && !showNewForm && (
              <div>
                <label htmlFor={searchId} className={LABEL}>
                  Buscá en el catálogo
                </label>
                <div className='relative'>
                  <Search
                    size={18}
                    aria-hidden='true'
                    className='pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-muted'
                  />
                  <input
                    id={searchId}
                    type='search'
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder='Título de la canción'
                    autoComplete='off'
                    className={`${FIELD} pl-10 text-base`}
                  />
                  {searching && (
                    <span
                      aria-hidden='true'
                      className='absolute top-1/2 right-3.5 size-4 -translate-y-1/2 animate-spin rounded-full border-2 border-border-strong border-t-brand motion-reduce:animate-none'
                    />
                  )}
                </div>
                {catalogResults.length > 0 && (
                  <ul className='mt-2 overflow-hidden rounded-xl border border-border'>
                    {catalogResults.map((song) => (
                      <li key={song.id} className='border-t border-border first:border-t-0'>
                        <button
                          type='button'
                          onClick={() => selectFromCatalog(song)}
                          className='flex min-h-12 w-full items-center gap-3 px-3.5 py-2 text-left transition-colors hover:bg-surface-2'>
                          <span className='flex min-w-0 flex-1 flex-col'>
                            <span className='truncate text-[15px] font-medium text-text'>{song.title}</span>
                            {song.artist && (
                              <span className='truncate text-[13px] text-muted'>{song.artist}</span>
                            )}
                          </span>
                          {song.youtube_url && (
                            <>
                              <Video size={18} aria-hidden='true' className='shrink-0 text-muted' />
                              <span className='sr-only'>, con video</span>
                            </>
                          )}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                {catalog && searchQuery.trim().length >= 2 && catalogResults.length === 0 && (
                  <p className='mt-2 text-[13px] text-muted'>
                    No está en el catálogo. Creala con «Crear canción nueva».
                  </p>
                )}
                {!showNewForm && (
                  <Button
                    variant='ghost'
                    icon={Plus}
                    className='mt-2 w-full'
                    onClick={() => {
                      setShowNewForm(true);
                      setCreatedSongInModal(null);
                      setSelectedSong(null);
                      setSelectedKey(null);
                      setStartsIn(null);
                      setNotes('');
                      setPreferencesError(null);
                      setSearchQuery('');
                    }}>
                    Crear canción nueva
                  </Button>
                )}
              </div>
            )}

            {/* ── CANCIÓN SELECCIONADA ── */}
            {selectedSong && (
              <div className='flex flex-col gap-4'>
                {editingSong ? (
                  <SongFields
                    title={editTitle}
                    onTitle={setEditTitle}
                    artist={editArtist}
                    onArtist={setEditArtist}
                    category={editCategory}
                    onCategory={setEditCategory}
                    youtube={youtubeUrl}
                    onYoutube={setYoutubeUrl}
                    onSearchYoutube={openYoutubeSearch}
                    warnMissingCategory
                  />
                ) : (
                  <>
                    <div className='flex items-center gap-3 rounded-xl border border-tint-border bg-tint p-2 pl-3'>
                      {ytId && (
                        <Image
                          src={getYoutubeThumbnail(ytId)}
                          alt=''
                          width={56}
                          height={40}
                          className='shrink-0 rounded-lg object-cover'
                          style={{ width: 56, height: 40 }}
                        />
                      )}
                      <div className='flex min-w-0 flex-1 flex-col'>
                        <p className='truncate text-[15px] font-semibold text-text'>{selectedSong.title}</p>
                        {selectedSong.artist && (
                          <p className='truncate text-[13px] text-accent-soft'>{selectedSong.artist}</p>
                        )}
                      </div>
                      <IconButton
                        label='Elegir otra canción'
                        icon={X}
                        onClick={() => {
                          setSelectedSong(null);
                          setYoutubeUrl('');
                        }}
                      />
                    </div>
                    <div>
                      <p className={LABEL}>Categoría <span aria-hidden='true'>*</span></p>
                      <CategoryPicker value={editCategory} onChange={setEditCategory} />
                      {!editCategory && (
                        <p className='mt-1.5 text-[13px] text-warning'>
                          Esta canción no tiene categoría. Elegila para poder agregarla.
                        </p>
                      )}
                    </div>
                    <YoutubeField value={youtubeUrl} onChange={setYoutubeUrl} onSearch={openYoutubeSearch} />
                  </>
                )}
              </div>
            )}

            {/* ── FORM NUEVA CANCIÓN (desde un servicio) ── */}
            {showNewForm && !selectedSong && (
              <div className='flex flex-col gap-3 rounded-[18px] border border-border bg-surface-2 p-4'>
                <div className='flex items-center justify-between gap-3'>
                  <p className='font-display text-base font-semibold text-text'>Nueva canción</p>
                  <Button
                    variant='ghost'
                    onClick={() => {
                      setShowNewForm(false);
                      setCreatedSongInModal(null);
                    }}>
                    Cancelar
                  </Button>
                </div>
                <SongFields
                  title={newTitle}
                  onTitle={setNewTitle}
                  artist={newArtist}
                  onArtist={setNewArtist}
                  category={newCategory}
                  onCategory={setNewCategory}
                  youtube={newYoutube}
                  onYoutube={setNewYoutube}
                  onSearchYoutube={openYoutubeSearch}
                  warnMissingCategory={false}
                />
              </div>
            )}

            {/* ── TONO ── */}
            {(selectedSong || (showNewForm && newTitle)) && (
              <div className='flex flex-col gap-5'>
                {keyHistory && (
                  <div className='flex items-start gap-2.5 rounded-xl border border-tint-border bg-tint p-3'>
                    <Info size={18} aria-hidden='true' className='mt-px shrink-0 text-accent-text' />
                    <p className='text-sm text-accent-soft'>
                      La última vez usaste{' '}
                      <strong className='font-display font-semibold text-text'>
                        {keyHistory.key ?? 'sin tono'}
                      </strong>
                      {keyHistory.starts_in
                        ? ` (comienza en ${keyHistory.starts_in})`
                        : ''}
                      . Ya lo dejamos elegido.
                    </p>
                  </div>
                )}
                {preferencesError && (
                  <div
                    role='alert'
                    className='flex items-center justify-between gap-3 rounded-xl border border-border bg-surface-2 p-3 text-sm text-danger'>
                    <p>No pudimos cargar tus preferencias.</p>
                    <Button
                      variant='ghost'
                      icon={RotateCw}
                      onClick={() => setPreferencesReload((value) => value + 1)}>
                      Reintentar
                    </Button>
                  </div>
                )}
                <KeyPicker
                  label='Tono (opcional)'
                  value={selectedKey}
                  onChange={setSelectedKey}
                  disabled={preferencesBlocked}
                />
                {selectedSong && facts && activeId && !preferencesBlocked && (
                  <KeyAdvice
                    key={selectedSong.id}
                    songId={selectedSong.id}
                    facts={facts}
                    value={selectedKey}
                    own={profileId === activeId}
                    profileId={activeId}
                    name={bothNames}
                    onUse={setSelectedKey}
                    onMelody={reloadFacts}
                  />
                )}
                <KeyPicker
                  label='Comienza en (opcional)'
                  value={startsIn}
                  onChange={setStartsIn}
                  hint='Si la intro empieza en otro tono.'
                  disabled={preferencesBlocked}
                />
                <div>
                  <label htmlFor={notesId} className={LABEL}>
                    Notas <span className='font-normal text-muted'>(opcional)</span>
                  </label>
                  <input
                    id={notesId}
                    type='text'
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    disabled={preferencesBlocked}
                    placeholder='Ej: tempo lento, a cappella al inicio…'
                    className={`${FIELD} text-base`}
                  />
                </div>
              </div>
            )}
          </div>
        )}
      </Sheet>

      {/* ── MODAL BÚSQUEDA YOUTUBE ── */}
      {showYoutubeSearch && (
        <YouTubeSearchModal
          initialQuery={youtubeSearchQuery}
          onSelect={(url) => {
            if (selectedSong || mode === 'catalog-edit') setYoutubeUrl(url);
            else setNewYoutube(url);
          }}
          onClose={() => setShowYoutubeSearch(false)}
        />
      )}
    </>
  );
}
