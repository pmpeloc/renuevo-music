import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = (path) => readFileSync(path, 'utf8');
const page = read('src/app/home/page.tsx');
const HOME = 'src/components/home';
const nextCard = read(`${HOME}/NextServiceCard.tsx`);
const serviceCard = read(`${HOME}/ServiceCard.tsx`);
const weekStrip = read(`${HOME}/WeekStrip.tsx`);
const weekBoard = read(`${HOME}/WeekBoard.tsx`);

test('Inicio arma la pantalla con próximo servicio, tira semanal y tablero', () => {
  for (const name of ['NextServiceCard', 'WeekStrip', 'WeekBoard', 'BrandLockup']) {
    assert.match(page, new RegExp(`import ${name} from`), name);
  }
  assert.match(nextCard, /Tu próximo servicio/);
  assert.match(page, /href='\/perfil'/);
});

test('navegación de semana: Hoy y flechas con aria-label', () => {
  assert.match(page, />\s*Hoy\s*</);
  assert.match(page, /label='Semana anterior'/);
  assert.match(page, /label='Semana siguiente'/);
});

test('carga una semana por rango de fechas, con fecha local', () => {
  assert.match(page, /\.gte\('date', from\)/);
  assert.match(page, /\.lte\('date', to\)/);
  assert.doesNotMatch(page, /\.eq\('date'/);
  assert.match(page, /toLocalDateKey/);
  for (const src of [page, nextCard, serviceCard, weekStrip, weekBoard]) {
    assert.doesNotMatch(src, /toISOString/);
  }
});

test('no pide permiso de avisos en frío', () => {
  assert.doesNotMatch(page, /usePushSubscription/);
});

test('estados de carga, error y día vacío', () => {
  assert.match(page, /Skeleton/);
  assert.match(page, /Reintentar/);
  assert.match(page + weekBoard, /Sin servicios/);
});

test('ServiceCard trunca nombres largos y usa los estados de servicio', () => {
  assert.match(serviceCard, /truncate/);
  assert.match(serviceCard, /min-w-0/);
  assert.match(serviceCard, /getServiceStatus/);
  assert.match(serviceCard, /text-warning/);
  assert.match(serviceCard, /href=\{`\/service\/\$\{service\.id\}`\}/);
});

test('los componentes de Inicio no usan hex sueltos', () => {
  for (const src of [page, nextCard, serviceCard, weekStrip, weekBoard]) {
    assert.doesNotMatch(src, /#[0-9A-Fa-f]{6}/);
  }
});
