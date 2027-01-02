import assert from 'node:assert/strict';
import test from 'node:test';
import { collect, syncSettings } from '../src/lib/settingsSync.ts';
import { loadPrefs, savePrefs, DEFAULT_PREFS } from '../src/lib/viewPrefs.ts';
import { loadMix, saveMix, DEFAULT_MIX } from '../src/lib/sing/mix.ts';
import { rememberKey, rememberedKey } from '../src/lib/sing/myKey.ts';
import { loadServiceCapos, setServiceCapo } from '../src/lib/serviceCapo.ts';
import { DEFAULT_CHOICE, loadChoice, saveChoice } from '../src/lib/sing/video/choice.ts';

const device = (profile = 'ana') => {
  const saved = { renuevo_active_profile_id: profile };
  return { saved, getItem: (key) => saved[key] ?? null, setItem(key, value) { saved[key] = String(value); } };
};
/** La nube: como jsonb, no conserva el orden de los campos. */
function cloud({ fail = false } = {}) {
  const rows = new Map();
  const shuffle = (value) => (value && typeof value === 'object' && !Array.isArray(value) ? Object.fromEntries(Object.entries(value).reverse().map(([k, v]) => [k, shuffle(v)])) : value);
  const state = { rows, fail, writes: 0 };
  state.client = {
    from: () => ({
      select: () => ({ eq: async (_, profile) => (state.fail ? { data: null, error: {} } : { data: [...rows.values()].filter((row) => row.profile_id === profile).map(({ name, value }) => ({ name, value: shuffle(value) })), error: null }) }),
      upsert: async (list) => {
        if (state.fail) return { error: {} };
        state.writes++;
        for (const row of list) rows.set(`${row.profile_id}/${row.name}`, structuredClone(row));
        return { error: null };
      },
    }),
  };
  return state;
}
const sync = (net, storage, size = 'celular', profile = 'ana') => syncSettings(profile, { client: net.client, storage, size });

test('lo que se prepara en la compu aparece en el celular', async () => {
  const net = cloud();
  const [pc, phone] = [device(), device()];
  savePrefs({ ...DEFAULT_PREFS, notation: 'latin', chords: 'simple' }, pc);
  saveMix('ana', { ...DEFAULT_MIX, clickAlways: true }, pc);
  saveChoice('ana', { ...DEFAULT_CHOICE, sides: { ...DEFAULT_CHOICE.sides, bajo: 'both' } }, pc);
  rememberKey('ana', 'luz', { key: 'D', from: 'Bb' }, pc);
  setServiceCapo('ana', 'item1', 3, pc);
  assert.equal(await sync(net, pc, 'grande'), false);
  assert.equal(await sync(net, phone), true, 'avisa que llegó algo');
  assert.equal(loadPrefs(phone).notation, 'latin');
  assert.equal(loadPrefs(phone).chords, 'simple');
  assert.equal(loadMix('ana', phone).clickAlways, true);
  assert.equal(loadChoice('ana', phone).sides.bajo, 'both');
  assert.equal(rememberedKey('ana', 'luz', 'Bb', phone), 'D');
  assert.deepEqual(loadServiceCapos('ana', phone), { item1: 3 });
});

test('el tamaño de letra de la compu no le cambia el del celular', async () => {
  const net = cloud();
  const [pc, phone, tablet] = [device(), device(), device()];
  savePrefs({ ...DEFAULT_PREFS, singSize: 36, listSize: 30, layout: 'full' }, pc);
  savePrefs({ ...DEFAULT_PREFS, singSize: 20 }, phone);
  await sync(net, pc, 'grande');
  await sync(net, phone);
  assert.deepEqual([loadPrefs(phone).singSize, loadPrefs(phone).listSize, loadPrefs(phone).layout], [20, DEFAULT_PREFS.listSize, null]);
  await sync(net, tablet, 'grande');
  assert.equal(loadPrefs(tablet).singSize, 36);
});

test('la primera vez gana la nube; después, lo último que cambió', async () => {
  const net = cloud();
  const [pc, phone] = [device(), device()];
  savePrefs({ ...DEFAULT_PREFS, notation: 'latin' }, pc);
  savePrefs({ ...DEFAULT_PREFS, notation: 'degrees' }, phone);
  await sync(net, pc, 'grande');
  await sync(net, phone);
  assert.equal(loadPrefs(phone).notation, 'latin');
  savePrefs({ ...loadPrefs(phone), notation: 'american' }, phone);
  await sync(net, phone);
  await sync(net, pc, 'grande');
  assert.equal(loadPrefs(pc).notation, 'american');
});

test('lo cambiado sin internet se manda al volver, y no se pierde lo de otra canción', async () => {
  const net = cloud();
  const [pc, phone] = [device(), device()];
  await sync(net, pc, 'grande');
  net.fail = true;
  rememberKey('ana', 'luz', { key: 'E', from: 'C' }, phone);
  assert.equal(await sync(net, phone), false);
  net.fail = false;
  rememberKey('ana', 'paz', { key: 'G', from: 'A' }, pc);
  await sync(net, pc, 'grande');
  await sync(net, phone);
  await sync(net, pc, 'grande');
  for (const each of [pc, phone]) assert.deepEqual([rememberedKey('ana', 'luz', 'C', each), rememberedKey('ana', 'paz', 'A', each)], ['E', 'G']);
});

test('sin cambios no escribe, aunque la base devuelva los campos en otro orden', async () => {
  const net = cloud();
  const pc = device();
  saveChoice('ana', DEFAULT_CHOICE, pc);
  savePrefs(DEFAULT_PREFS, pc);
  await sync(net, pc);
  const { writes } = net;
  assert.equal(await sync(net, pc), false);
  assert.equal(net.writes, writes);
});

test('cada perfil tiene lo suyo, también en el mismo dispositivo', async () => {
  const net = cloud();
  const shared = device('ana');
  savePrefs({ ...DEFAULT_PREFS, notation: 'latin' }, shared);
  await sync(net, shared);
  shared.setItem('renuevo_active_profile_id', 'beto');
  savePrefs({ ...DEFAULT_PREFS, notation: 'degrees' }, shared);
  await sync(net, shared, 'celular', 'beto');
  shared.setItem('renuevo_active_profile_id', 'ana');
  assert.equal(loadPrefs(shared).notation, 'latin');
});

test('lo dañado no viaja ni rompe nada', async () => {
  const net = cloud();
  const pc = device();
  pc.setItem('renuevo:cantar:ana', '{roto');
  pc.setItem('renuevo:cantar-tono', '[]');
  assert.deepEqual(collect('ana', 'celular', pc), {});
  await sync(net, pc);
  net.rows.set('ana/cantar', { profile_id: 'ana', name: 'cantar', value: 'cualquier cosa' });
  await sync(net, pc);
  assert.deepEqual(loadMix('ana', pc), DEFAULT_MIX);
});

test('un cambio hecho mientras se sincroniza no se pisa', async () => {
  const net = cloud();
  const [pc, phone] = [device(), device()];
  savePrefs({ ...DEFAULT_PREFS, notation: 'latin' }, pc);
  await sync(net, pc, 'grande');
  await sync(net, phone);
  savePrefs({ ...loadPrefs(pc), notation: 'degrees' }, pc);
  await sync(net, pc, 'grande');
  const running = sync(net, phone);
  savePrefs({ ...loadPrefs(phone), notation: 'american' }, phone);
  await running;
  assert.equal(loadPrefs(phone).notation, 'american');
  await sync(net, phone);
  await sync(net, pc, 'grande');
  assert.equal(loadPrefs(pc).notation, 'american');
});
