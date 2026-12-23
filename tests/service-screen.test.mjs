import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

// En Windows git deja los archivos con CRLF.
const read = (file) => readFileSync(file, 'utf8').replaceAll('\r\n', '\n');
const page = read('src/app/service/[id]/page.tsx');
const DIR = 'src/components/service';
const team = read(`${DIR}/TeamPanel.tsx`);
const editTeam = read(`${DIR}/EditTeamSheet.tsx`);
const songList = read(`${DIR}/DirectorSongList.tsx`);
const songRow = read(`${DIR}/SongRow.tsx`);
const copyDialog = read(`${DIR}/CopyListDialog.tsx`);
const modal = read('src/components/AddSongModal.tsx');

test('salir del servicio es un link a Inicio, nunca router.back', () => {
  assert.doesNotMatch(page, /router\.back/);
  assert.match(page, /back=\{\{ href: '\/home', label: 'Inicio' \}\}/);
  assert.match(page, /<PageHeader/);
});

test('un servicio inexistente muestra un estado con salida a /home', () => {
  assert.match(page, /Este servicio no existe/);
  assert.match(page, /<Link[\s\S]{0,200}href='\/home'/);
  assert.doesNotMatch(page, /if \(!service \|\| !profile\) return null/);
});

test('sin directores explica que hay que asignar quién dirige', () => {
  assert.match(page, /directors\.length === 0/);
  assert.match(page, /Asigná quién dirige para cargar canciones/);
});

test('quitar miembro y quitar canción pasan por ConfirmDialog', () => {
  assert.match(page, /import ConfirmDialog from '@\/components\/ConfirmDialog'/);
  assert.match(page, /memberToRemove && \(\s*<ConfirmDialog[\s\S]*?onConfirm=\{confirmRemoveMember\}/);
  assert.match(page, /songToRemove && \(\s*<ConfirmDialog[\s\S]*?onConfirm=\{confirmRemoveSong\}/);
  // El panel de equipo solo pide la confirmación: no borra por su cuenta.
  assert.doesNotMatch(team, /supabase/);
  assert.match(team, /onRemoveMember\(/);
});

test('AddSongModal ofrece «Quitar de la lista» al editar', () => {
  assert.match(modal, /onRemove\?: \(\) => void/);
  assert.match(modal, /editingSong && onRemove && \(/);
  assert.match(modal, /Quitar de la lista/);
  assert.match(page, /onRemove=\{/);
});

test('EditTeamSheet marca varios coristas sin cerrarse', () => {
  assert.match(editTeam, /<Sheet/);
  assert.match(editTeam, /aria-pressed|<Chip/);
  // Alternar un corista solo cambia el borrador; se guarda todo junto.
  assert.match(editTeam, /const toggleCoro = toggle\(setCoro\);/);
  assert.doesNotMatch(editTeam.match(/const toggle = [\s\S]*?;\r?\n/)[0], /onClose/);
  assert.match(editTeam, /Guardar equipo/);
});

test('EditTeamSheet excluye de un rol de director a quien ya tiene el otro', () => {
  // Se excluye si está elegido para el otro rol, salvo que ya tenga este (no desaparece de ambos).
  assert.match(editTeam, /\(p\) => !adoraciones\.includes\(p\.id\) \|\| holdsRole\(p\.id, 'director_alabanzas'\)/);
  assert.match(editTeam, /\(p\) => !alabanzas\.includes\(p\.id\) \|\| holdsRole\(p\.id, 'director_adoraciones'\)/);
});

test('cada rol de director admite varias personas, como el coro', () => {
  assert.match(editTeam, /alabanzas\.includes\(id\), toggle\(setAlabanzas\)/);
  assert.match(editTeam, /adoraciones\.includes\(id\), toggle\(setAdoraciones\)/);
});

test('guardar equipo manda lo que se vio al abrir y el borrador, y recuerda lo ya hecho', () => {
  assert.match(editTeam, /onSave\(\{ base, draft: \{ alabanzas, adoraciones, coro \} \}\)/);
  assert.match(editTeam, /useState<TeamBase>\(\{ seen: initial, unsure: \[\] \}\)/);
  assert.match(editTeam, /setBase\(result\.base\)/);
});

test('guardar equipo no usa el equipo de la pantalla y avisa solo lo que hizo', () => {
  const save = page.match(/async function saveTeam[\s\S]*?\n  \}\n/)[0];
  assert.match(save, /saveTeamChanges\(edit, teamStore\(id\)\)/);
  assert.doesNotMatch(save, /\bmembers\b/);
  assert.match(save, /if \(result\.state === 'unread'\) return result;\s+watchRef\.current\?\.saved\(\);/);
  assert.match(save, /of result\.added\) await notifyAssigned/);
  assert.match(save, /of result\.removed\) await notifyRemoved/);
});

test('sumar a quien ya está no es un error de la base', () => {
  assert.match(page, /onConflict: 'service_id,profile_id,role', ignoreDuplicates: true/);
});

test('sin perfil activo todavía se ve el skeleton, no «no existe»', () => {
  assert.match(page, /if \(profileLoading \|\| loading \|\| !profile\)/);
});

test('cambiar de servicio vuelve a mostrar el skeleton', () => {
  assert.match(page, /<ServiceDetail key=\{id\} id=\{id\} \/>/);
  assert.match(page, /const loading = !loaded && !failed;/);
});

test('SongRow trunca título y artista y tiene dos layouts', () => {
  assert.match(songRow, /layout: 'row' \| 'table'/);
  assert.match(songRow, /min-w-0/);
  const truncated = songRow.match(/className='[^']*\btruncate\b[^']*'/g) ?? [];
  assert.ok(truncated.length >= 4, 'título y artista truncados en ambos layouts');
  assert.match(songRow, /<KeyChip/);
});

test('la lista de cada director usa SongRow en mobile y tabla en desktop', () => {
  assert.match(songList, /layout='row'/);
  assert.match(songList, /layout='table'/);
  assert.match(songList, /<table/);
  for (const col of ['Canción', 'Tono', 'Comienza en', 'Notas']) assert.match(songList, new RegExp(col));
});

test('las canciones de un director quitado siguen visibles', () => {
  assert.match(page, /Sin director asignado/);
  assert.match(page, /orphanSongs/);
});

test('copiar a otro servicio pide escribir «reemplazar»', () => {
  assert.match(copyDialog, /<ConfirmDialog/);
  assert.match(copyDialog, /confirmWord='reemplazar'/);
  assert.match(page, /<CopyListDialog/);
});

test('compartir usa buildWhatsAppText', () => {
  assert.match(page, /import \{ buildWhatsAppText \} from '@\/lib\/shareText'/);
  assert.match(page, /buildWhatsAppText\(\{/);
});

test('desktop en dos columnas con el equipo a 320 px', () => {
  assert.match(page, /lg:grid-cols-\[320px_minmax\(0,1fr\)\]/);
});

test('la pantalla de servicio no usa colores sueltos ni alias viejos', () => {
  for (const src of [page, team, editTeam, songList, songRow, copyDialog]) {
    assert.doesNotMatch(src, /#[0-9A-Fa-f]{6}/);
    assert.doesNotMatch(src, /--purple-|--orange-|bg-white|text-gray-/);
  }
});
