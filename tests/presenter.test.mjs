import assert from 'node:assert/strict';
import test from 'node:test';
import { presenterRange, presenterServices, slideLyrics } from '../src/lib/presenter.ts';

test('la letra para proyectar va sin acordes ni partes, de a dos renglones', () => {
  assert.equal(
    slideLyrics('{orden: V1 C C}\n{Verso}\n[C]Uno [G]dos\nTres\nCu[F]atro\n\n{Coro}\nCinco\nSeis'),
    'Uno dos\nTres\n\nCuatro\n\nCinco\nSeis',
  );
});

test('un renglón largo va solo y uno en blanco separa', () => {
  const long = 'Este renglón es bastante largo para compartir la misma pantalla';
  assert.equal(slideLyrics(`{Verso}\nUno\n${long}\nDos\nTres\n\nCuatro`), `Uno\n\n${long}\n\nDos\nTres\n\nCuatro`);
});

test('no entran los renglones de solo acordes ni una parte repetida', () => {
  assert.equal(slideLyrics('{Intro}\n[C] [G]\n{Coro}\n[C]Uno\n{Coro 2}\n[D]Uno\n{Final}\n[C] - [G]'), 'Uno');
  assert.equal(slideLyrics('{Intro}\n[C] [G]\n[Am] - [F] |'), '');
  assert.equal(slideLyrics(''), '');
});

test('la semana se cuenta con la fecha de Argentina', () => {
  assert.deepEqual(presenterRange(new Date('2026-12-27T01:30:00Z')), { from: '2026-12-26', to: '2027-01-02' });
});

test('las canciones van en el orden de la reunión y no salen nombres de personas', () => {
  const item = (id, profile_id, order_index) => ({ id, song_id: `s-${id}`, profile_id, order_index, song: { title: ` ${id} ` } });
  const [service] = presenterServices(
    [{
      id: 'x', date: '2026-12-26', type: 'sabado_jovenes',
      service_members: [
        { profile_id: 'b', role: 'director_adoraciones', created_at: '2' },
        { profile_id: 'a', role: 'director_alabanzas', created_at: '1' },
      ],
      service_songs: [item('tercera', 'b', 0), item('segunda', 'a', 1), item('primera', 'a', 0), { ...item('borrada', 'a', 2), song: null }],
    }],
    new Map([['s-primera', '{Coro}\n[C]Uno']]),
  );
  assert.deepEqual(service.songs.map((s) => s.title), ['primera', 'segunda', 'tercera']);
  assert.deepEqual(service.songs.map((s) => s.lyrics), ['Uno', '', '']);
  assert.deepEqual(Object.keys(service), ['id', 'date', 'type', 'name', 'songs']);
  assert.deepEqual(Object.keys(service.songs[0]), ['itemId', 'songId', 'title', 'lyrics']);
});
