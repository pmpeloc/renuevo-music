import assert from 'node:assert/strict';
import test from 'node:test';

const { blockedText, computeTeamChanges, draftFromMembers, saveTeamChanges } = await import('../src/lib/teamChanges.ts');
const { READ_LIMIT } = await import('../src/lib/liveSongs.ts');

const ALABANZAS = 'director_alabanzas';
const ADORACIONES = 'director_adoraciones';

const m = (id, role, profileId) => ({ id, service_id: 's', profile_id: profileId, role, created_at: '' });

// Dos directores de alabanzas (la base lo permite), uno de adoraciones y coro.
const members = [
  m('a1', ALABANZAS, 'pablo'),
  m('a2', ALABANZAS, 'ana'),
  m('d1', ADORACIONES, 'lucia'),
  m('c1', 'coro', 'tomas'),
];
const opened = draftFromMembers(members);

const ids = (list) => list.map((x) => x.id ?? `${x.role}:${x.profile_id}`).sort();
const slots = (list) => list.map((x) => `${x.role}:${x.profile_id}`).sort();
const plan = (current, draft) => {
  const { toRemove, toAdd, blocked } = computeTeamChanges(current, { base: { seen: opened, unsure: [] }, draft });
  return { toRemove: ids(toRemove), toAdd: ids(toAdd), blocked: ids(blocked) };
};
const NOTHING = { toRemove: [], toAdd: [], blocked: [] };

// ── Qué se cambia ──

test('draftFromMembers toma todos los directores de cada rol y todo el coro', () => {
  assert.deepEqual(opened, { alabanzas: ['pablo', 'ana'], adoraciones: ['lucia'], coro: ['tomas'] });
});

test('sin cambios no hay altas ni bajas, aunque un rol tenga dos directores', () => {
  assert.deepEqual(plan(members, opened), NOTHING);
});

test('cambiar solo el coro no toca a los directores', () => {
  assert.deepEqual(plan(members, { ...opened, coro: ['carla'] }), { ...NOTHING, toRemove: ['c1'], toAdd: ['coro:carla'] });
});

test('sumar un segundo director de adoraciones no quita al primero', () => {
  const draft = { ...opened, adoraciones: ['lucia', 'carla'] };
  assert.deepEqual(plan(members, draft), { ...NOTHING, toAdd: ['director_adoraciones:carla'] });
});

test('desmarcar a un director de alabanzas deja al otro', () => {
  assert.deepEqual(plan(members, { ...opened, alabanzas: ['ana'] }), { ...NOTHING, toRemove: ['a1'] });
});

test('desmarcar a todos quita a todos los directores del rol', () => {
  assert.deepEqual(plan(members, { ...opened, alabanzas: [] }), { ...NOTHING, toRemove: ['a1', 'a2'] });
});

test('pasar a alguien de alabanzas a adoraciones no choca con el rol que deja', () => {
  const draft = { ...opened, alabanzas: ['ana'], adoraciones: ['lucia', 'pablo'] };
  assert.deepEqual(plan(members, draft), { ...NOTHING, toRemove: ['a1'], toAdd: ['director_adoraciones:pablo'] });
});

test('dirigir y estar en el coro a la vez se puede', () => {
  const draft = { ...opened, coro: ['tomas', 'ana'] };
  assert.deepEqual(plan(members, draft), { ...NOTHING, toAdd: ['coro:ana'] });
});

test('nadie se suma a los dos roles de director, tampoco en un mismo guardado', () => {
  const draft = { ...opened, alabanzas: ['pablo', 'ana', 'carla'], adoraciones: ['lucia', 'carla'] };
  assert.deepEqual(plan(members, draft), {
    ...NOTHING,
    toAdd: ['director_alabanzas:carla'],
    blocked: ['director_adoraciones:carla'],
  });
});

test('quien ya tenía los dos roles de director queda como estaba si no se lo toca', () => {
  const both = [...members, m('d2', ADORACIONES, 'pablo')];
  const seen = draftFromMembers(both);
  const { toRemove, toAdd, blocked } = computeTeamChanges(both, {
    base: { seen, unsure: [] },
    draft: { ...seen, coro: ['tomas', 'carla'] },
  });
  assert.deepEqual([ids(toRemove), ids(toAdd), ids(blocked)], [[], ['coro:carla'], []]);
});

// ── Guardar, con una base de mentira que cambian varios a la vez ──

const NET = new Error('sin red');

/** Hace lo que hace la base: quitar lo que ya no está y sumar lo que ya está no es un error, y devuelve solo lo que cambió. */
function base(start = members) {
  let next = 0;
  const db = {
    team: [...start],
    calls: [],
    fail: {},
    /** Lo que hace otro justo antes de esa llamada. */
    before: {},
    join(role, profileId) {
      db.team.push(m(`n${++next}`, role, profileId));
    },
    leave(role, profileId) {
      db.team = db.team.filter((x) => x.role !== role || x.profile_id !== profileId);
    },
    store: {
      async read() {
        enter('read');
        return [...db.team];
      },
      async remove(list) {
        enter('remove');
        const gone = db.team.filter((x) => list.some((y) => y.id === x.id));
        db.team = db.team.filter((x) => !gone.includes(x));
        return gone.map(({ id }) => ({ id }));
      },
      async add(list) {
        enter('add');
        const fresh = list.filter((x) => !slots(db.team).includes(slots([x])[0]));
        for (const x of fresh) db.join(x.role, x.profile_id);
        return fresh;
      },
    },
  };
  function enter(name) {
    db.calls.push(name);
    db.before[name]?.();
    if (db.fail[name]) throw NET;
  }
  return db;
}

/** Una hoja abierta: recuerda entre intentos lo mismo que la de verdad. */
function sheet(db) {
  const seen = draftFromMembers(db.team);
  let base = { seen, unsure: [] };
  return {
    seen,
    async save(change) {
      const result = await saveTeamChanges({ base, draft: { ...seen, ...change } }, db.store);
      base = result.base;
      return { state: result.state, added: slots(result.added), removed: slots(result.removed), blocked: slots(result.blocked) };
    },
  };
}

const DONE = { state: 'saved', added: [], removed: [], blocked: [] };

test('otro suma a alguien con la hoja abierta: queda, y no se avisa por él', async () => {
  const db = base();
  const ana = sheet(db);
  db.join('coro', 'caro');
  assert.deepEqual(await ana.save({ coro: ['tomas', 'carla'] }), { ...DONE, added: ['coro:carla'] });
  assert.deepEqual(slots(db.team.filter((x) => x.role === 'coro')), ['coro:carla', 'coro:caro', 'coro:tomas']);
});

test('otro quita a alguien con la hoja abierta: no vuelve', async () => {
  const db = base();
  const ana = sheet(db);
  db.leave('coro', 'tomas');
  assert.deepEqual(await ana.save({ alabanzas: ['ana'] }), { ...DONE, removed: ['director_alabanzas:pablo'] });
  assert.ok(!slots(db.team).includes('coro:tomas'));
});

test('guardar sin haber tocado nada no escribe, aunque otro haya cambiado el equipo', async () => {
  const db = base();
  const ana = sheet(db);
  db.join('coro', 'caro');
  db.leave(ALABANZAS, 'pablo');
  assert.deepEqual(await ana.save({}), DONE);
  assert.deepEqual(db.calls, ['read']);
});

test('los dos suman a la misma persona: no se repite, no es un error y no se avisa', async () => {
  const db = base();
  const ana = sheet(db);
  db.join('coro', 'caro');
  assert.deepEqual(await ana.save({ coro: ['tomas', 'caro'] }), DONE);
  assert.deepEqual(db.calls, ['read']);
});

test('los dos suman a la misma persona justo a la vez: el choque no es un error y entra lo demás', async () => {
  const db = base();
  const ana = sheet(db);
  db.before.add = () => db.join('coro', 'caro');
  assert.deepEqual(await ana.save({ coro: ['tomas', 'caro', 'carla'] }), { ...DONE, added: ['coro:carla'] });
  assert.equal(slots(db.team).filter((x) => x === 'coro:caro').length, 1);
});

test('los dos quitan a la misma persona: no es un error y no se avisa', async () => {
  const db = base();
  const ana = sheet(db);
  db.leave('coro', 'tomas');
  assert.deepEqual(await ana.save({ coro: [] }), DONE);
  assert.deepEqual(db.calls, ['read']);
});

test('los dos quitan a la misma persona justo a la vez: se avisa solo por lo que quitó este guardado', async () => {
  const db = base();
  const ana = sheet(db);
  db.before.remove = () => db.leave('coro', 'tomas');
  assert.deepEqual(await ana.save({ coro: [], alabanzas: ['ana'] }), { ...DONE, removed: ['director_alabanzas:pablo'] });
});

test('quita con la fila de ahora: si otro quitó y volvió a sumar a alguien, también sale', async () => {
  const db = base();
  const ana = sheet(db);
  db.leave('coro', 'tomas');
  db.join('coro', 'tomas');
  assert.deepEqual(await ana.save({ coro: [] }), { ...DONE, removed: ['coro:tomas'] });
});

test('si falla la lectura previa no se escribe nada', async () => {
  const db = base();
  const ana = sheet(db);
  db.fail.read = true;
  assert.deepEqual(await ana.save({ coro: ['carla'] }), { ...DONE, state: 'unread' });
  assert.deepEqual(db.calls, ['read']);
  assert.deepEqual(db.team, members);
});

test('si la lectura previa tarda más de 5 segundos se corta y no se escribe nada', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  const db = base();
  let signal;
  let answer;
  db.store.read = (s) => {
    signal = s;
    return new Promise((resolve) => (answer = resolve));
  };
  const saving = sheet(db).save({ coro: ['carla'] });
  t.mock.timers.tick(READ_LIMIT - 1);
  assert.equal(signal.aborted, false);
  t.mock.timers.tick(1);
  assert.equal(signal.aborted, true);
  assert.equal((await saving).state, 'unread');
  answer(members); // llega tarde: ya no cuenta
  await new Promise(setImmediate);
  assert.deepEqual(db.calls, []);
  assert.deepEqual(db.team, members);
});

test('si el teléfono se durmió durante la lectura, la respuesta es vieja y no se usa', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  const db = base();
  let answer;
  db.store.read = () => new Promise((resolve) => (answer = resolve));
  const saving = sheet(db).save({ coro: ['carla'] });
  t.mock.timers.setTime(READ_LIMIT + 1); // pasa el tiempo sin que corra el temporizador
  answer(members);
  assert.equal((await saving).state, 'unread');
  assert.deepEqual(db.calls, []);
});

test('se quitó pero no se pudo sumar: se informa lo quitado, y reintentar completa lo que faltó', async () => {
  const db = base();
  const ana = sheet(db);
  db.fail.add = true;
  const change = { coro: ['carla'] };
  assert.deepEqual(await ana.save(change), { ...DONE, state: 'incomplete', removed: ['coro:tomas'] });

  db.fail.add = false;
  db.join('coro', 'caro'); // y en el medio otro sumó a Caro
  assert.deepEqual(await ana.save(change), { ...DONE, added: ['coro:carla'] });
  assert.deepEqual(slots(db.team.filter((x) => x.role === 'coro')), ['coro:carla', 'coro:caro']);
});

test('reintentar no deshace lo que otro cambió después del primer intento', async () => {
  const db = base();
  const ana = sheet(db);
  db.join('coro', 'caro'); // Ana también la suma: ya estaba hecho
  db.fail.add = true;
  const change = { coro: ['caro', 'carla'] };
  assert.deepEqual(await ana.save(change), { ...DONE, state: 'incomplete', removed: ['coro:tomas'] });

  db.fail.add = false;
  db.join('coro', 'tomas');
  db.leave('coro', 'caro');
  assert.deepEqual(await ana.save(change), { ...DONE, added: ['coro:carla'] });
  assert.deepEqual(slots(db.team.filter((x) => x.role === 'coro')), ['coro:carla', 'coro:tomas']);
});

test('si no se pudo quitar no se suma, y reintentar hace las dos cosas', async () => {
  const db = base();
  const ana = sheet(db);
  db.fail.remove = true;
  assert.deepEqual(await ana.save({ coro: ['carla'] }), { ...DONE, state: 'incomplete' });
  assert.deepEqual(db.calls, ['read', 'remove']);
  db.fail.remove = false;
  assert.deepEqual(await ana.save({ coro: ['carla'] }), { ...DONE, added: ['coro:carla'], removed: ['coro:tomas'] });
});

test('después de una falla a medias, volver a marcar a quien ya se quitó lo suma de nuevo', async () => {
  const db = base();
  const ana = sheet(db);
  db.fail.add = true;
  await ana.save({ coro: ['carla'] });
  db.fail.add = false;
  assert.deepEqual(await ana.save({ coro: ['tomas'] }), { ...DONE, added: ['coro:tomas'] });
});

test('si el alta entró pero la respuesta se perdió, desmarcar a esa persona la quita', async () => {
  const db = base();
  const ana = sheet(db);
  db.before.add = () => db.join('coro', 'carla'); // entró…
  db.fail.add = true; // …y la respuesta no llegó
  assert.equal((await ana.save({ coro: ['tomas', 'carla'] })).state, 'incomplete');
  db.before = {};
  db.fail = {};
  assert.deepEqual(await ana.save({}), { ...DONE, removed: ['coro:carla'] });
  assert.deepEqual(slots(db.team), slots(members));
});

test('una lectura fallida entre dos intentos no olvida lo que ya se hizo', async () => {
  const db = base();
  const ana = sheet(db);
  db.fail.add = true;
  await ana.save({ coro: ['carla'] });
  db.fail = { read: true };
  assert.equal((await ana.save({ coro: ['tomas'] })).state, 'unread');
  db.fail = {};
  assert.deepEqual(await ana.save({ coro: ['tomas'] }), { ...DONE, added: ['coro:tomas'] });
});

test('otro sumó a la persona como director del otro rol: no se la suma, se dice, y lo demás se guarda', async () => {
  for (const [mine, theirs, key] of [
    [ALABANZAS, ADORACIONES, 'alabanzas'],
    [ADORACIONES, ALABANZAS, 'adoraciones'],
  ]) {
    const db = base();
    const ana = sheet(db);
    db.join(theirs, 'caro');
    const change = { [key]: [...ana.seen[key], 'caro'], coro: ['tomas', 'carla'] };
    assert.deepEqual(await ana.save(change), { ...DONE, added: ['coro:carla'], blocked: [`${mine}:caro`] });
    assert.ok(slots(db.team).includes(`${theirs}:caro`));
    assert.ok(!slots(db.team).includes(`${mine}:caro`));

    // Guardar otra vez dice lo mismo, sin repetir nada ni avisar de nuevo.
    assert.deepEqual(await ana.save(change), { ...DONE, blocked: [`${mine}:caro`] });
  }
});

test('con la hoja abierta por un rol que no entró, guardar otra vez no deshace lo que hizo otro', async () => {
  const db = base();
  const ana = sheet(db);
  db.join(ADORACIONES, 'caro');
  const change = { alabanzas: ['pablo', 'ana', 'caro'], coro: ['carla'] };
  assert.deepEqual(await ana.save(change), {
    ...DONE,
    added: ['coro:carla'],
    removed: ['coro:tomas'],
    blocked: ['director_alabanzas:caro'],
  });
  db.leave('coro', 'carla');
  db.join('coro', 'tomas');
  assert.deepEqual(await ana.save(change), { ...DONE, blocked: ['director_alabanzas:caro'] });
  // Y desmarcar a Caro del rol que no entró cierra sin tocar nada.
  assert.deepEqual(await ana.save({ coro: ['carla'] }), DONE);
});

test('si el otro rol se libera, reintentar la suma', async () => {
  const db = base();
  const ana = sheet(db);
  db.join(ADORACIONES, 'caro');
  const change = { alabanzas: ['pablo', 'ana', 'caro'] };
  assert.deepEqual((await ana.save(change)).blocked, ['director_alabanzas:caro']);
  db.leave(ADORACIONES, 'caro');
  assert.deepEqual(await ana.save(change), { ...DONE, added: ['director_alabanzas:caro'] });
});

test('el texto dice a quién no se sumó y por qué', () => {
  const names = { caro: 'Caro Díaz' };
  const nameOf = (id) => names[id];
  assert.equal(
    blockedText([{ profile_id: 'caro', role: ALABANZAS }], nameOf),
    'No sumamos a Caro Díaz a alabanzas porque ya dirige adoraciones. Lo demás quedó guardado.',
  );
  assert.equal(
    blockedText([{ profile_id: 'caro', role: ADORACIONES }, { profile_id: 'otro', role: ALABANZAS }], nameOf),
    'No sumamos a Caro Díaz a adoraciones porque ya dirige alabanzas. No sumamos a un miembro a alabanzas porque ya dirige adoraciones. Lo demás quedó guardado.',
  );
});
