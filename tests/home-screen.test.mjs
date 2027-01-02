import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = (path) => readFileSync(path, 'utf8');
const page = read('src/app/home/page.tsx');
const HOME = 'src/components/home';
const nextCard = read(`${HOME}/NextServiceCard.tsx`);
const serviceCard = read(`${HOME}/ServiceCard.tsx`);
const weekServices = read(`${HOME}/WeekServices.tsx`);

test('Inicio arma la pantalla con próximo servicio y los servicios de la semana', () => {
  for (const name of ['NextServiceCard', 'WeekServices', 'BrandLockup']) {
    assert.match(page, new RegExp(`import ${name} from`), name);
  }
  assert.match(nextCard, /Tu próximo servicio/);
  assert.match(page, /href='\/perfil'/);
});

test('primero la semana: nada que ya esté en el menú, ni un cartel para decir que no hay nada', () => {
  assert.doesNotMatch(page, /SingCard|Hola, /);
  assert.match(nextCard, /if \(!next\) return null;/);
  // Lo que ya pasó va después de lo que viene; en la compu, en su columna.
  assert.match(weekServices, /folded \? 'order-last lg:order-none' : ''/);
});

test('navegación de semana: flechas, y «Hoy» solo para volver desde otra semana', () => {
  assert.match(page, /\{!thisWeek && \(\s*<Button [^>]*onClick=\{\(\) => setSelected\(today\)\}>\s*Hoy\s*</);
  assert.match(page, /label='Semana anterior'/);
  assert.match(page, /label='Semana siguiente'/);
});

test('carga una semana por rango de fechas, con fecha local', () => {
  assert.match(page, /\.gte\('date', from\)/);
  assert.match(page, /\.lte\('date', to\)/);
  assert.doesNotMatch(page, /\.eq\('date'/);
  assert.match(page, /toLocalDateKey/);
  for (const src of [page, nextCard, serviceCard, weekServices]) {
    assert.doesNotMatch(src, /toISOString/);
  }
});

test('no pide permiso de avisos en frío, pero reengancha la suscripción al perfil activo', async () => {
  const { readFileSync } = await import('node:fs');
  const hook = readFileSync('src/hooks/usePushSubscription.ts', 'utf8');
  assert.match(page, /usePushSubscription\(profile\?\.id\);/);
  // Al montar solo registra si el permiso ya está concedido; requestPermission vive en subscribe().
  const mountEffect = hook.slice(hook.indexOf('useEffect('), hook.indexOf('const subscribe'));
  assert.doesNotMatch(mountEffect, /requestPermission/);
  assert.match(mountEffect, /if \(Notification\.permission !== 'granted'\) return;/);
});

test('estados de carga, error y semana vacía', () => {
  assert.match(page, /Skeleton/);
  assert.match(page, /Reintentar/);
  assert.match(weekServices, /Sin servicios/);
});

test('ServiceCard trunca nombres largos y usa los estados de servicio', () => {
  assert.match(serviceCard, /truncate/);
  assert.match(serviceCard, /min-w-0/);
  assert.match(serviceCard, /getServiceStatus/);
  assert.match(serviceCard, /text-warning/);
  assert.match(serviceCard, /href=\{`\/service\/\$\{service\.id\}`\}/);
});

test('los componentes de Inicio no usan hex sueltos', () => {
  for (const src of [page, nextCard, serviceCard, weekServices]) {
    assert.doesNotMatch(src, /#[0-9A-Fa-f]{6}/);
  }
});

test('ServiceCard no trunca números: la línea de canciones y coro hace wrap', () => {
  assert.match(serviceCard, /flex-wrap/);
  assert.doesNotMatch(serviceCard, /<span className='truncate'>\s*\{songCount\}/);
});

test('las tarjetas de la semana no repiten el día: usan SERVICE_LABELS', () => {
  assert.match(serviceCard, /SERVICE_LABELS\[service\.type\]/);
  assert.doesNotMatch(serviceCard, /serviceDisplayName/);
  assert.match(nextCard, /serviceDisplayName/);
});

test('el conteo de canciones propias se oculta si su consulta falla', () => {
  assert.match(nextCard, /mySongCount: number \| null/);
  assert.match(nextCard, /mySongCount !== null/);
  assert.match(page, /countError \? null : count/);
});

test('el próximo servicio pertenece al perfil activo', () => {
  assert.match(page, /nextState\?\.profileId === profileId/);
});

test('no hay que elegir un día: se ven todos los servicios de la semana, y lo que ya pasó se abre con un toque', () => {
  assert.doesNotMatch(page, /WeekStrip|WeekBoard|dayServices/);
  assert.match(weekServices, /serviceDays\(services, today\)/);
  assert.match(weekServices, /aria-expanded=\{open\}/);
  assert.match(weekServices, /lg:auto-cols-fr/);
});

test('Inicio genera también la semana siguiente y la tarjeta muestra el coro', async () => {
  const { readFileSync } = await import('node:fs');
  const page = readFileSync('src/app/home/page.tsx', 'utf8');
  const card = readFileSync('src/components/home/ServiceCard.tsx', 'utf8');
  assert.equal((page.match(/generate_weekly_services/g) ?? []).length, 2);
  assert.ok(page.includes("addDays(new Date(`${from}T00:00:00`), 7)"));
  assert.match(card, /Sin coro asignado/);
  assert.match(card, /<Avatar profile=\{m\.profile\} size='xs'/);
});
