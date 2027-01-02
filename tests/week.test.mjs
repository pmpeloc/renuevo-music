import assert from 'node:assert/strict';
import test from 'node:test';
import { dayName, serviceDays, weekRange, weekTitle } from '../src/lib/week.ts';

const today = new Date(2027, 0, 2);
const on = (date, type = 'jueves') => ({ service: { date, type } });

test('solo aparecen los días con servicio, aunque uno caiga en un día que no es el de siempre', () => {
  const days = serviceDays([on('2026-12-30'), on('2026-12-31'), on('2027-01-02'), on('2027-01-03', 'domingo_general'), on('2027-01-03', 'domingo_ninos')], today);
  assert.deepEqual(days.map(({ key, services }) => [key, services.length]), [['2026-12-30', 1], ['2026-12-31', 1], ['2027-01-02', 1], ['2027-01-03', 2]]);
  assert.deepEqual(serviceDays([], today), []);
});

test('lo que ya pasó de esta semana va plegado; una semana anterior se ve entera', () => {
  const folded = (services) => serviceDays(services, today).map(({ folded }) => folded);
  assert.deepEqual(folded([on('2026-12-31'), on('2027-01-02'), on('2027-01-03')]), [true, false, false]);
  assert.deepEqual(folded([on('2026-12-24'), on('2026-12-26')]), [false, false]);
});

test('hoy y mañana se dicen así', () => {
  assert.deepEqual(['2026-12-31', '2027-01-02', '2027-01-03', '2027-01-07'].map((key) => dayName(key, today)), [
    { near: null, day: 'Jueves 31' }, { near: 'Hoy', day: 'Sábado 2' }, { near: 'Mañana', day: 'Domingo 3' }, { near: null, day: 'Jueves 7' },
  ]);
});

test('el título dice qué semana es, también cuando cruza de mes o de año', () => {
  const week = (days) => new Date(2027, 0, 2 + days);
  assert.deepEqual([0, 1, 2, 7, -7, 14].map((days) => weekTitle(week(days), today)), ['Esta semana', 'Esta semana', 'La semana que viene', 'La semana que viene', 'La semana pasada', 'Semana del 11 de enero']);
  assert.equal(weekRange(today), '28 dic – 3 ene');
  assert.equal(weekRange(week(7)), '4 – 10 ene');
});
