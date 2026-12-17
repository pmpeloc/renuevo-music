import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { filterCatalog, formatLastUsed, sortCatalog } from '../src/lib/catalogFilters.ts';

const song = (id, title, extra = {}) => ({
  id,
  title,
  artist: null,
  youtube_url: null,
  category: 'alabanza',
  created_at: '2026-01-01',
  uses: 0,
  lastUsed: null,
  topKey: null,
  ...extra,
});

const SONGS = [
  song('1', 'Espíritu y Verdad', { category: 'adoracion', youtube_url: 'https://youtu.be/abcdefghijk', uses: 3 }),
  song('2', 'Cristo Vive', { artist: 'Marcos Witt', uses: 5, youtube_url: 'https://youtu.be/bbbbbbbbbbb' }),
  song('3', 'Al que está sentado', { category: 'adoracion', uses: 0 }),
  song('4', 'Bueno es alabarte', { uses: 3 }),
];

const ids = (list) => list.map((s) => s.id);

test('con búsqueda, primero las que coinciden con más palabras; el orden elegido desempata', () => {
  const list = [
    song('a', 'Milagroso (Abres Camino)'),
    song('b', 'Nuestra Prioridad', { artist: 'MiSion' }),
    song('c', 'Abre Mis Ojos'),
    song('d', 'Abre mis ojos, oh Cristo'),
  ];
  const query = 'Abre Mis Ojos';
  const found = filterCatalog(list, 'todas', query);
  assert.deepEqual(ids(sortCatalog(found, 'az', query)), ['c', 'd', 'a']);
  assert.deepEqual(ids(sortCatalog(found, 'za', query)), ['d', 'c', 'a']);
  assert.equal(ids(sortCatalog(found, 'az', ''))[0], 'c');
});

test('«Sin video» devuelve las canciones sin youtube_url', () => {
  assert.deepEqual(ids(filterCatalog(SONGS, 'sin_video', '')), ['3', '4']);
});

test('«Sin video» incluye las que tienen un link que no es de YouTube (como la fila)', () => {
  const broken = song('5', 'Link roto', { youtube_url: 'https://example.com/cancion' });
  assert.deepEqual(ids(filterCatalog([...SONGS, broken], 'sin_video', '')), ['3', '4', '5']);
});

test('«Sin usar» devuelve las que nunca se cantaron', () => {
  assert.deepEqual(ids(filterCatalog(SONGS, 'sin_usar', '')), ['3']);
});

test('«Adoración» y «Alabanza» filtran por categoría; «Todas» no filtra', () => {
  assert.deepEqual(ids(filterCatalog(SONGS, 'adoracion', '')), ['1', '3']);
  assert.deepEqual(ids(filterCatalog(SONGS, 'alabanza', '')), ['2', '4']);
  assert.deepEqual(ids(filterCatalog(SONGS, 'todas', '')), ['1', '2', '3', '4']);
});

test('la búsqueda ignora acentos y mayúsculas y mira también el artista', () => {
  assert.deepEqual(ids(filterCatalog(SONGS, 'todas', 'espiritu')), ['1']);
  assert.deepEqual(ids(filterCatalog(SONGS, 'todas', 'WITT')), ['2']);
  assert.deepEqual(ids(filterCatalog(SONGS, 'adoracion', 'cristo')), []);
});

test('ordenar por más usadas desempata por título; menos usadas al revés', () => {
  assert.deepEqual(ids(sortCatalog(SONGS, 'mas')), ['2', '4', '1', '3']);
  assert.deepEqual(ids(sortCatalog(SONGS, 'menos')), ['3', '4', '1', '2']);
});

test('ordenar A → Z y Z → A por título, sin mutar la lista original', () => {
  const before = ids(SONGS);
  assert.deepEqual(ids(sortCatalog(SONGS, 'az')), ['3', '4', '2', '1']);
  assert.deepEqual(ids(sortCatalog(SONGS, 'za')), ['1', '2', '4', '3']);
  assert.deepEqual(ids(SONGS), before);
});

test('una lista vacía devuelve []', () => {
  assert.deepEqual(filterCatalog([], 'sin_video', 'algo'), []);
  assert.deepEqual(sortCatalog([], 'mas'), []);
});

test('la última vez muestra día y mes, y el año solo si no es el actual', () => {
  const today = new Date(2026, 10, 7);
  assert.equal(formatLastUsed('2026-03-12', today), '12 mar');
  assert.equal(formatLastUsed('2025-12-01', today), '1 dic 2025');
});

test('Canciones enseña qué hacer con el catálogo vacío o sin resultados', () => {
  const page = readFileSync('src/app/canciones/page.tsx', 'utf8');
  assert.match(page, /Todavía no hay canciones/);
  assert.match(page, /Agregá la primera/);
  assert.match(page, /Limpiar filtros/);
  assert.match(page, /<Skeleton/);
  assert.match(page, /<AddSongModal\s+mode=\{editor\.mode\}/);
  assert.match(page, /setEditor\(\{ mode: 'catalog-new' \}\)/);
  assert.match(page, /setEditor\(\{ mode: 'catalog-edit', song \}\)/);
});

test('la fila del catálogo es un botón con el link de YouTube como hermano, y tabla desde lg', () => {
  const row = readFileSync('src/components/songs/CatalogRow.tsx', 'utf8');
  assert.match(row, /layout: 'row' \| 'table'/);
  // El <a> de YouTube no puede quedar dentro del <button> de la fila.
  const rowButton = row.match(/<button[\s\S]*?<\/button>/)[0];
  assert.doesNotMatch(rowButton, /<a\b|YouTubeLink/);
  assert.match(row, /min-w-0/);
  assert.ok((row.match(/\btruncate\b/g) ?? []).length >= 3, 'título y artista truncan');
  const page = readFileSync('src/app/canciones/page.tsx', 'utf8');
  assert.match(page, /lg:hidden/);
  assert.match(page, /className='hidden [^']*\blg:block\b/);
});

test('la búsqueda de YouTube se abre en un Sheet con tokens, no en un overlay claro', () => {
  const modal = readFileSync('src/components/YouTubeSearchModal.tsx', 'utf8');
  assert.match(modal, /import Sheet from '\.\/ui\/Sheet'/);
  assert.match(modal, /<Sheet/);
  assert.doesNotMatch(modal, /bg-white\b/);
  assert.doesNotMatch(modal, /text-gray-/);
  assert.doesNotMatch(modal, /fixed inset-0/);
});

test('en mobile la búsqueda de Canciones va a lo ancho y el orden debajo', () => {
  const page = readFileSync('src/app/canciones/page.tsx', 'utf8');
  assert.match(page, /className='flex flex-col gap-2 lg:flex-row'/);
});

test('la relevancia separa la consulta por espacios, sin importar el orden de las palabras', () => {
  const songs = [song('a', 'Cristo Rey'), song('b', 'Vive Cristo'), song('c', 'Vive')];
  // «Cristo Vive»: solo «Vive Cristo» tiene las dos palabras, aunque estén al revés.
  assert.deepEqual(sortCatalog(songs, 'az', 'Cristo Vive').map((s) => s.id), ['b', 'a', 'c']);
});

test('filtro «Sin categoría» y cantidades por chip', async () => {
  const { countByFilter } = await import('../src/lib/catalogFilters.ts');
  const list = [...SONGS, song('5', 'Sin cat', { category: null })];
  assert.deepEqual(ids(filterCatalog(list, 'sin_categoria', '')), ['5']);
  const counts = countByFilter(list, ['todas', 'alabanza', 'adoracion', 'sin_categoria', 'sin_usar'], '');
  assert.deepEqual(counts, { todas: 5, alabanza: 2, adoracion: 2, sin_categoria: 1, sin_usar: 2 });
});

test('fila y página: categoría en mobile, «Sin artista», chips con cantidad', () => {
  const row = readFileSync('src/components/songs/CatalogRow.tsx', 'utf8');
  const page = readFileSync('src/app/canciones/page.tsx', 'utf8');
  assert.match(row, /Sin artista/);
  assert.match(row, /text-warning'>Sin categoría/);
  assert.match(page, /sin_categoria/);
  assert.match(page, /filterCounts\[f\.value\]/);
});
