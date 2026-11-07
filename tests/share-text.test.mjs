import assert from 'node:assert/strict';
import test from 'node:test';

const { buildWhatsAppText } = await import('../src/lib/shareText.ts');

const profile = (id, name) => ({
  id,
  name,
  photo_url: null,
  initials: name.slice(0, 2).toUpperCase(),
  color: 'blue',
  instrument: null,
  created_at: '',
});

const member = (id, role, p) => ({
  id,
  service_id: '1',
  profile_id: p.id,
  role,
  created_at: '',
  profile: p,
});

const song = (id, profileId, title, extra = {}) => ({
  id,
  service_id: '1',
  profile_id: profileId,
  song_id: `s-${id}`,
  order_index: 0,
  key: null,
  starts_in: null,
  notes: null,
  created_at: '',
  song: { id: `s-${id}`, title, artist: null, youtube_url: null, category: null, created_at: '' },
  ...extra,
});

const pablo = profile('p1', 'Pablo Peloc');
const ana = profile('p2', 'Ana Díaz');

const input = {
  service: { id: '1', date: '2026-11-08', type: 'domingo_general', created_at: '' },
  members: [
    member('m1', 'director_alabanzas', pablo),
    member('m2', 'director_adoraciones', ana),
    member('m3', 'coro', profile('p3', 'Lucía')),
    member('m4', 'coro', profile('p4', 'Tomás')),
    member('m5', 'coro', profile('p5', 'Carla')),
  ],
  songs: [
    song('a', 'p1', 'Tu fidelidad', { key: 'G', starts_in: 'E' }),
    song('b', 'p1', 'Rey de reyes', { notes: 'tempo lento' }),
    song('c', 'p2', 'Santo', {
      key: 'D',
      song: { id: 's-c', title: 'Santo', artist: null, youtube_url: 'https://youtu.be/abcdefghijk', category: null, created_at: '' },
    }),
  ],
  url: 'https://x/service/1',
};

test('el encabezado mantiene el formato de siempre: servicio y fecha', () => {
  const text = buildWhatsAppText(input);
  assert.ok(text.startsWith('*Reunión general — Domingo 8 de noviembre*\n'), text);
});

test('firstProfileId pone primero la sección de quien comparte, sin reordenar el resto', () => {
  const lines = buildWhatsAppText({ ...input, firstProfileId: 'p2' }).split('\n');
  const anaIdx = lines.indexOf('*Canciones — Ana:*');
  const pabloIdx = lines.indexOf('*Canciones — Pablo:*');
  assert.ok(anaIdx !== -1 && pabloIdx !== -1 && anaIdx < pabloIdx);
  assert.ok(lines.includes('1. Santo — *D*'));
  assert.ok(lines.includes('2. Tu fidelidad — *G* _(comienza en E)_'));
  // Las líneas de roles no cambian de orden.
  assert.ok(lines.indexOf('*Alabanzas:* Pablo Peloc') < lines.indexOf('*Adoraciones:* Ana Díaz'));
});

test('sin firstProfileId conserva el orden de los directores', () => {
  const lines = buildWhatsAppText(input).split('\n');
  assert.ok(lines.indexOf('*Canciones — Pablo:*') < lines.indexOf('*Canciones — Ana:*'));
});

test('lista directores y coro', () => {
  const text = buildWhatsAppText(input);
  assert.ok(text.includes('*Alabanzas:* Pablo Peloc'));
  assert.ok(text.includes('*Adoraciones:* Ana Díaz'));
  // Mismo formato que antes: «Coro:» va en negrita de WhatsApp.
  assert.ok(text.includes('*Coro:* Lucía, Tomás y Carla'));
});

test('numera las canciones con tono, comienza en y notas', () => {
  const lines = buildWhatsAppText(input).split('\n');
  assert.ok(lines.includes('*Canciones — Pablo:*'));
  assert.ok(lines.includes('1. Tu fidelidad — *G* _(comienza en E)_'));
  assert.ok(lines.includes('2. Rey de reyes'));
  assert.ok(lines.includes('   _tempo lento_'));
  assert.ok(lines.includes('*Canciones — Ana:*'));
  assert.ok(lines.includes('3. Santo — *D*'));
  assert.ok(lines.includes('*Referencias:*'));
  assert.ok(lines.includes('1. https://youtu.be/abcdefghijk'));
});

test('termina con el link para editar el listado', () => {
  const text = buildWhatsAppText(input);
  assert.ok(text.endsWith('_Editá el listado: https://x/service/1_'), text);
});

test('un solo director y sin canciones', () => {
  const text = buildWhatsAppText({
    ...input,
    members: [member('m1', 'director_alabanzas', pablo)],
    songs: [],
  });
  const lines = text.split('\n');
  assert.ok(lines.includes('*Canciones:*'));
  assert.ok(lines.includes('_(sin canciones cargadas)_'));
  assert.ok(!text.includes('Coro'));
  assert.ok(!text.includes('Referencias'));
});
