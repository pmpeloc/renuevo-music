import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = (file) => readFileSync(file, 'utf8');
const page = read('src/app/perfil/page.tsx');
const push = read('src/hooks/usePushSubscription.ts');
const install = read('src/components/PWAInstallButton.tsx');
const { orderMyServices } = await import('../src/lib/profileServices.ts');

test('la página no recarga, no usa alert ni habla de cerrar sesión', () => {
  assert.doesNotMatch(page, /window\.location\.reload/);
  assert.doesNotMatch(page, /\balert\(/);
  assert.doesNotMatch(page, /Cerrar sesión/);
});

test('tiene las secciones y textos del diseño', () => {
  for (const text of ['Cambiar de perfil', 'Qué hacés en el equipo', 'Tus servicios', 'Avisos del equipo', 'Eliminar mi perfil']) {
    assert.ok(page.includes(text), `falta «${text}»`);
  }
  assert.match(page, /<Avatar[^>]*size='xl'/);
  assert.match(page, /<Chip/);
  assert.match(page, /<Switch/);
  assert.match(page, /<PageHeader/);
});

test('quitar foto y eliminar perfil pasan por ConfirmDialog', () => {
  assert.match(page, /import ConfirmDialog from '@\/components\/ConfirmDialog'/);
  assert.match(page, /confirmWord=['"{]+eliminar/);
  assert.match(page, /showRemovePhoto && \(\s*<ConfirmDialog[\s\S]*?onConfirm=\{confirmRemovePhoto\}/);
  assert.match(page, /showDelete && \(\s*<ConfirmDialog[\s\S]*?onConfirm=\{confirmDelete\}/);
});

test('instalar en iOS abre la guía', () => {
  assert.match(page, /installState === 'ios'/);
  assert.match(page, /<InstallGuideSheet/);
  assert.match(install, /export function InstallGuideSheet/);
  assert.match(install, /<Sheet/);
});

test('los guardados no recargan y muestran error si fallan', () => {
  assert.match(page, /setMe\(/);
  assert.match(page, /role='alert'/);
  assert.match(page, /No pudimos guardar/);
});

test('el permiso de avisos solo se pide desde una función del usuario', () => {
  assert.match(push, /export function usePushSubscription/);
  assert.match(push, /subscribe/);
  const effects = push.match(/useEffect\(\(\) => \{[\s\S]*?\n  \}, \[[^\]]*\]\);/g) ?? [];
  assert.ok(effects.length > 0);
  for (const effect of effects) assert.doesNotMatch(effect, /requestPermission/);
  assert.match(push, /Notification\.requestPermission\(\)/);
  assert.doesNotMatch(page, /requestPermission/);
});

test('textos viejos fuera', () => {
  assert.doesNotMatch(page, /Habilitálas/);
  assert.doesNotMatch(page, /toda tu historial/);
});

test('sin colores hex ni window.confirm en la página', () => {
  assert.doesNotMatch(page, /#[0-9a-fA-F]{3,8}\b/);
  assert.doesNotMatch(page, /confirm\(/);
});

test('Tus servicios: próximos primero (más cercano arriba), luego los últimos 5', () => {
  const mk = (id, date) => ({ service_id: id, date, type: 'jueves', role: 'coro' });
  const items = [
    mk('a', '2026-12-01'), mk('b', '2026-12-10'), mk('c', '2026-12-24'), mk('d', '2026-12-17'),
    mk('e', '2026-11-01'), mk('f', '2026-11-08'), mk('g', '2026-11-15'), mk('h', '2026-11-22'), mk('i', '2026-11-29'),
    mk('a', '2026-12-01'),
  ];
  const ordered = orderMyServices(items, '2026-12-17');
  assert.deepEqual(ordered.map((i) => i.service_id), ['d', 'c', 'b', 'a', 'i', 'h', 'g']);
});

test('el DELETE de push revisa el error de Supabase antes de responder ok', () => {
  const route = read('src/app/api/push/route.ts');
  const handler = route.slice(route.indexOf('export async function DELETE'));
  assert.match(handler, /const \{ error \} = await supabase[\s\S]*?\.delete\(\)/);
  assert.match(handler, /if \(error\) throw error/);
});

test('guardar en Perfil avisa al menú para que refresque el perfil', () => {
  const hook = read('src/hooks/useActiveProfile.ts');
  assert.match(hook, /renuevo:profile-updated/);
  assert.match(hook, /addEventListener\(PROFILE_UPDATED_EVENT/);
  assert.match(hook, /removeEventListener\(PROFILE_UPDATED_EVENT/);
  assert.equal((page.match(/dispatchEvent\(new Event\(PROFILE_UPDATED_EVENT\)\)/g) ?? []).length, 3); // la tercera: prender o apagar los avisos
});

test('muestra el instrumento bajo el nombre', () => {
  assert.match(page, /me\.instrument && <p[^>]*>\{me\.instrument\}<\/p>/);
});

test('el aviso de prueba viaja por el servidor, solo a esa persona, y dice si salió', () => {
  const sendTest = push.slice(push.indexOf('const sendTest'), push.indexOf('return { permission'));
  assert.match(sendTest, /method: 'POST'/);
  assert.match(sendTest, /toProfileIds: \[profileId\]/);
  assert.match(sendTest, /url: '\/perfil\?aviso=prueba'/);
  // Si el servidor no tenía a dónde mandarlo, renueva la suscripción y prueba una vez más.
  assert.match(sendTest, /if \(await post\(\)\) return true;[\s\S]*unsubscribe\(\)[\s\S]*return \(await subscribe\(\)\) && post\(\);/);
  assert.doesNotMatch(sendTest, /showNotification/);
});

test('mirar otro perfil no le saca los avisos a nadie: solo se mudan al activarlos', () => {
  const mount = push.slice(push.indexOf('useEffect('), push.indexOf('const subscribe'));
  const subscribe = push.slice(push.indexOf('const subscribe'), push.indexOf('const unsubscribe'));
  assert.match(mount, /registerSubscription\(existing, profileId, false\)/);
  assert.match(mount, /setActive\(mine\)/);
  assert.match(mount, /setElsewhere\(!mine\)/);
  assert.match(subscribe, /registerSubscription\(sub, profileId, true\)/);

  const route = read('src/app/api/push/route.ts');
  const put = route.slice(route.indexOf('export async function PUT'), route.indexOf('export async function DELETE'));
  assert.match(put, /ignoreDuplicates: claim !== true/);
  assert.match(put, /mine: data\.profile_id === profileId/);
  assert.equal((put.match(/if \((?:error|readError)\) throw/g) ?? []).length, 2);
});
