import assert from 'node:assert/strict';
import test from 'node:test';
import { createAir } from '../src/lib/live/air.ts';
import { createClock } from '../src/lib/live/clock.ts';
import { createFollower } from '../src/lib/live/follower.ts';
import { readState, slideAt, slidesOf } from '../src/lib/live/state.ts';

/** Un canal para todos, con demora. */
function net(t, delay = 80) {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'] });
  const channels = new Set();
  const state = { down: false, sent: 0 };
  const client = () => ({
    channel(topic) {
      const on = {};
      const mine = {
        topic, on(_, { event }, run) { on[event] = run; return mine; },
        subscribe(run) { channels.add(mine); setTimeout(() => run('SUBSCRIBED'), 10); return mine; },
        async send({ event, payload }) {
          state.sent++;
          if (state.down) return 'error';
          const copy = JSON.stringify(payload);
          for (const other of channels) if (other !== mine && other.topic === topic) setTimeout(() => !state.down && other.hear(event, JSON.parse(copy)), typeof delay === 'function' ? delay() : delay);
          return 'ok';
        },
        hear: (event, payload) => on[event]?.({ payload }),
      };
      return mine;
    },
    removeChannel(mine) { channels.delete(mine); },
  });
  const join = (me) => {
    const air = createAir('s1', { client: client(), me, now: () => Date.now() });
    const seen = [];
    const leave = air.subscribe((next) => seen.push(next));
    return { air, seen, leave };
  };
  return { state, join, pass: (ms) => { for (let i = 0; i < ms; i += 10) t.mock.timers.tick(10); }, channels };
}
const song = (more = {}) => ({ itemId: 'i1', songId: 'c1', title: 'Uno', key: 'D', bpm: 74, playing: true, at: 10, speed: 1, line: 0, slide: null, ...more });

test('quien entra tarde se pone al día enseguida', (t) => {
  const { join, pass } = net(t);
  const ana = join('ana');
  pass(100);
  ana.air.start('Ana', () => song());
  pass(900);
  const beto = join('beto');
  pass(300);
  assert.equal(beto.air.now.live.name, 'Ana');
  assert.equal(beto.air.now.mine, false);
  assert.equal(ana.air.now.mine, true);
});

test('un cambio llega sin esperar al próximo aviso', (t) => {
  const { join, pass } = net(t);
  const [ana, beto] = [join('ana'), join('beto')];
  let now = song();
  pass(100);
  ana.air.start('Ana', () => now);
  pass(200);
  now = song({ itemId: 'i2', songId: 'c2', title: 'Dos' });
  ana.air.tell();
  pass(100);
  assert.equal(beto.air.now.live.songId, 'c2');
});

test('si empieza otro, el primero deja de transmitir', (t) => {
  const { join, pass } = net(t);
  const [ana, beto, caro] = [join('ana'), join('beto'), join('caro')];
  pass(100);
  ana.air.start('Ana', () => song());
  pass(500);
  beto.air.start('Beto', () => song({ title: 'Otra' }));
  pass(3000);
  assert.equal(ana.air.now.mine, false);
  for (const each of [ana, caro]) assert.equal(each.air.now.live.name, 'Beto');
  assert.equal(beto.air.now.mine, true);
});

test('al dejar de transmitir, los demás se enteran', (t) => {
  const { join, pass } = net(t);
  const [ana, beto] = [join('ana'), join('beto')];
  pass(100);
  ana.air.start('Ana', () => song());
  pass(200);
  ana.air.stop();
  pass(200);
  assert.equal(beto.air.now.live, null);
  assert.equal(ana.air.now.live, null);
});

test('sin internet avisa pero no se pierde lo que sonaba; y vuelve solo', (t) => {
  const { join, pass, state } = net(t);
  const [ana, beto] = [join('ana'), join('beto')];
  pass(100);
  ana.air.start('Ana', () => song());
  pass(200);
  state.down = true;
  pass(60_000);
  assert.equal(beto.air.now.quiet, true);
  assert.equal(beto.air.now.live.songId, 'c1');
  state.down = false;
  pass(2100);
  assert.equal(beto.air.now.quiet, false);
});

test('parada y sin noticias, se da por terminada', (t) => {
  const { join, pass, state } = net(t);
  const [ana, beto] = [join('ana'), join('beto')];
  pass(100);
  ana.air.start('Ana', () => song({ playing: false }));
  pass(200);
  state.down = true;
  pass(40_000);
  assert.equal(beto.air.now.live, null);
});

test('cambiar de pantalla no corta la transmisión; sin nadie, el canal se cierra', (t) => {
  const { join, pass, channels } = net(t);
  const [ana, beto] = [join('ana'), join('beto')];
  pass(100);
  ana.air.start('Ana', () => song());
  ana.leave();
  beto.leave();
  pass(10_000);
  assert.equal(channels.size, 1, 'queda solo el de quien transmite');
  const again = join('caro');
  pass(300);
  assert.equal(again.air.now.live.name, 'Ana');
});

test('al salir de la canción queda parada, sin letra, y se sigue transmitiendo', (t) => {
  const { join, pass } = net(t);
  const [ana, beto] = [join('ana'), join('beto')];
  pass(100);
  ana.air.start('Ana', () => song({ slide: { n: 0, total: 1, part: null, text: 'uno', next: null } }));
  pass(200);
  ana.air.pause();
  pass(5000);
  const { live } = beto.air.now;
  assert.deepEqual([live.playing, live.slide, live.songId], [false, null, 'c1']);
  assert.equal(ana.air.now.mine, true);
});

test('al volver a entrar enseguida espera a que se cierre el canal anterior', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'] });
  let closed;
  const log = [];
  const client = {
    channel() { log.push('abre'); const mine = { on: () => mine, subscribe: () => mine, send: async () => 'ok' }; return mine; },
    removeChannel: () => { log.push('cierra'); return new Promise((done) => { closed = done; }); },
  };
  const air = createAir('s1', { client, me: 'ana' });
  air.subscribe(() => {})();
  t.mock.timers.tick(4000);
  air.subscribe(() => {});
  assert.deepEqual(log, ['abre', 'cierra']);
  closed('ok');
  for (let i = 0; i < 5; i++) await Promise.resolve();
  assert.deepEqual(log, ['abre', 'cierra', 'abre']);
});

test('lo que llega de afuera se revisa', () => {
  const good = { v: 1, from: 'a', since: 1, sentAt: 2, name: 'Ana', serviceId: 's', ...song() };
  assert.ok(readState(good));
  for (const bad of [null, 'x', { ...good, v: 2 }, { ...good, at: 'x' }, { ...good, speed: 0 }, { ...good, key: '<b>' }, { ...good, title: 3 }, { ...good, at: NaN }]) assert.equal(readState(bad), null);
});

test('los relojes de dos celulares no tienen que coincidir', () => {
  const clock = createClock();
  const skew = 3_600_000; // el que transmite atrasa una hora
  const state = (real, more) => ({ from: 'ana', at: real / 1000, speed: 1, playing: true, sentAt: real - skew, ...more });
  // Llegan con 60 a 300 ms de demora.
  for (const [real, late] of [[0, 300], [2000, 60], [4000, 220]]) clock.hear(state(real), real + late, 'beto');
  assert.ok(Math.abs(clock.position(state(4000), 5000) - 5) < 0.061);
  // Con una ida y vuelta se descuenta la demora.
  clock.hear(state(6000, { echo: { to: 'beto', t: 5920 } }), 6080, 'beto');
  assert.ok(Math.abs(clock.position(state(6000), 7000) - 7) < 0.001);
  assert.equal(clock.position({ ...state(6000), playing: false }, 9000), 6);
});

const bar = (more = {}) => ({ chord: { root: 0, steps: [0, 4, 7], bass: 0 }, beats: 4, entries: [], ...more });
const word = (line, beat) => ({ line, index: beat, beat, length: 1 });
const arrangement = {
  signature: '', lines: [{ text: 'uno dos', part: 'Verso' }, { text: 'tres', part: null }, { text: '', part: 'Final', music: true }],
  bars: [bar({ entries: [{ line: 0, beat: 0 }], sung: [word(0, 0), word(0, 1)] }), bar({ entries: [{ line: 1, beat: 0 }], sung: [word(1, 0), word(1, 2)] }), bar({ entries: [{ line: 2, beat: 0 }] }), bar()],
};
const track = { grid: [4, 8, 12, 16, 20], seconds: 24 };

function following(t) {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'] });
  const seen = [];
  const follower = createFollower({
    onStart: () => seen.push('empieza'), onLine: (n) => seen.push(`línea ${n}`), onSung: (line, i, s) => seen.push(`canta ${line}.${i} ${s}`), onChord() {}, onCount: (n) => n && seen.push(`cuenta ${n}`), onRest() {}, onEnd: () => seen.push('fin'), onSeek: () => seen.push('salta'),
  }, track, 'yo');
  const send = (at, more = {}) => follower.follow(arrangement, { from: 'ana', sentAt: Date.now(), at, speed: 1, playing: true, ...more });
  const pass = (ms) => { for (let i = 0; i < ms; i += 10) t.mock.timers.tick(10); };
  return { seen, follower, send, pass };
}

test('quien sigue ve la cuenta, la línea y cada palabra a su tiempo', (t) => {
  const { seen, send, pass } = following(t);
  send(0);
  pass(2000);
  send(2);
  pass(3100);
  assert.deepEqual(seen, ['empieza', 'salta', 'línea 0', 'cuenta 3', 'cuenta 2', 'cuenta 1', 'línea 0', 'canta 0.0 1', 'canta 0.1 1'].filter(Boolean));
});

test('quien entra por la mitad ve la línea de ahora con lo cantado ya pintado', (t) => {
  const { seen, send } = following(t);
  send(9);
  assert.deepEqual(seen, ['empieza', 'salta', 'línea 1', 'canta 1.0 0']);
});

test('sin avisos sigue sola, y cuando vuelven no salta si iba bien', (t) => {
  const { seen, send, pass } = following(t);
  send(4);
  pass(5000);
  send(9.05);
  pass(1200);
  assert.equal(seen.filter((what) => what === 'salta').length, 1);
  assert.ok(seen.includes('canta 1.2 1'));
});

test('si saltan a otra parte o paran, lo sigue', (t) => {
  const { seen, send, pass } = following(t);
  send(9);
  pass(500);
  seen.length = 0;
  send(5);
  assert.deepEqual(seen.slice(0, 2), ['salta', 'línea 0']);
  send(5.2, { playing: false });
  assert.equal(seen.at(-1), 'fin');
  pass(3000);
  assert.equal(seen.at(-1), 'fin');
});

test('las diapositivas van en el orden en que se canta, con las repeticiones', () => {
  const line = (text, part = null, music) => ({ text, part, ...(music && { music: true }) });
  const slides = slidesOf({ lines: [line('', 'Intro', true), line('uno', 'Coro'), line('dos'), line('tres'), line('', 'Instrumental', true), line('uno', 'Coro'), line('dos'), line('x'.repeat(50), 'Puente'), line('y'.repeat(30))] });
  assert.deepEqual(slides.map(({ text, from }) => [from, text.slice(0, 7)]), [[0, ''], [1, 'uno\ndos'], [3, 'tres'], [4, ''], [5, 'uno\ndos'], [7, 'xxxxxxx'], [8, 'yyyyyyy']]);
  assert.deepEqual(slideAt(slides, 2), { n: 1, total: 7, part: 'Coro', text: 'uno\ndos', next: 'tres' });
  assert.deepEqual(slideAt(slides, 0), { n: 0, total: 7, part: 'Intro', text: '', next: 'uno\ndos' });
  assert.equal(slideAt(slides, null), null);
});

test('quien sigue sabe por qué segundo va, para la barra de avance', (t) => {
  const { follower, send, pass } = following(t);
  assert.equal(follower.position(), null);
  send(9);
  pass(1000);
  assert.ok(Math.abs(follower.position() - 10) < 0.1, String(follower.position()));
  send(10, { playing: false });
  assert.equal(follower.position(), null);
});
