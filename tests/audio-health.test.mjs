import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

process.env.NEXT_PUBLIC_SUPABASE_URL ??= 'https://ejemplo.supabase.co';
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??= 'clave-de-prueba';
const { deviceOf, devicesOf, loadAudioHealth, saveAudioHealth, statusOf } = await import('../src/lib/audioHealth.ts');

const HEALTH = { seconds: 60, gaps: 0, gapSeconds: 0, load: 0.2, peakLoad: 0.3, lowest: 0.34, sampleRate: 48000, baseLatency: 0.25, percussion: true };
const ANDROID = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36';
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
const WHO = { profileId: 'nataly', songId: 'luz' };

test('un corte manda; al límite, si queda poco margen', () => {
  const status = (change) => statusOf({ ...HEALTH, ...change });
  assert.equal(status({}), 'ok');
  assert.equal(status({ gaps: 1 }), 'cuts');
  assert.equal(status({ gaps: 1, peakLoad: 0.9 }), 'cuts');
  assert.equal(status({ peakLoad: 0.5 }), 'limit');
  assert.equal(status({ peakLoad: 0.499 }), 'ok');
  assert.equal(status({ lowest: 0.149 }), 'limit');
  assert.equal(status({ lowest: 0.15 }), 'ok');
});

test('el modelo sale de Android; en iPhone queda vacío', async () => {
  const android = await deviceOf({
    userAgent: ANDROID, hardwareConcurrency: 8, deviceMemory: 4,
    userAgentData: { getHighEntropyValues: async () => ({ model: 'ZTE Blade A54', platformVersion: '13.0.0' }) },
  });
  assert.deepEqual(android, { model: 'ZTE Blade A54', system: 'Android 13', browser: 'Chrome 143', cores: 8, memory_gb: 4 });
  assert.deepEqual(await deviceOf({ userAgent: IPHONE, hardwareConcurrency: 4 }), { model: null, system: 'iPhone 18.1', browser: 'Safari 18', cores: 4, memory_gb: null });
  const denied = await deviceOf({ userAgent: ANDROID, userAgentData: { getHighEntropyValues: async () => { throw new Error('no'); } } });
  assert.deepEqual(denied, { model: null, system: 'Android', browser: 'Chrome 143', cores: null, memory_gb: null });
});

test('guarda cómo le fue, y si no puede no molesta a nadie', async () => {
  const rows = [];
  const client = (insert) => ({ from: (table) => ({ insert: (row) => insert({ table, ...row }) }) });
  await saveAudioHealth(HEALTH, WHO, client(async (row) => (rows.push(row), { error: null })), { userAgent: ANDROID });
  assert.equal(rows.length, 1);
  const [row] = rows;
  assert.deepEqual([row.table, row.profile_id, row.song_id, row.seconds, row.gaps, row.lowest_cushion, row.percussion, row.sample_rate], ['audio_health', 'nataly', 'luz', 60, 0, 0.34, true, 48000]);
  await saveAudioHealth(HEALTH, WHO, client(async () => ({ error: new Error('sin tabla') })), { userAgent: ANDROID });
  await saveAudioHealth(HEALTH, WHO, client(() => { throw new Error('sin red'); }), { userAgent: ANDROID });
});

const row = (profile_id, created_at, change = {}) => ({ profile_id, created_at, model: 'A54', system: 'Android 13', gaps: 0, peak_load: 0.3, lowest_cushion: 0.3, ...change });

test('una fila por persona y modelo con lo peor que le pasó, y primero los que se cortan', () => {
  const devices = devicesOf([
    row('ana', '2027-01-03T10:00:00Z'),
    row('beto', '2027-01-04T10:00:00Z', { peak_load: 0.6 }),
    row('nataly', '2027-01-02T10:00:00Z'),
    row('nataly', '2027-01-01T10:00:00Z', { gaps: 2 }),
    row('nataly', '2027-01-05T10:00:00Z', { model: 'Otro' }),
    row(null, '2027-01-05T10:00:00Z', { gaps: 1 }),
  ]);
  assert.deepEqual(devices.map(({ profileId, model, status, times, last }) => [profileId, model, status, times, last.slice(0, 10)]), [
    ['nataly', 'A54', 'cuts', 2, '2027-01-02'],
    ['beto', 'A54', 'limit', 1, '2027-01-04'],
    ['nataly', 'Otro', 'ok', 1, '2027-01-05'],
    ['ana', 'A54', 'ok', 1, '2027-01-03'],
  ]);
});

test('lee los últimos 30 días enteros, de a mil', async () => {
  const asked = [];
  const pages = [Array(1000).fill(row('ana', '2027-01-03T10:00:00Z')), [row('ana', '2027-01-03T10:00:00Z')]];
  const query = {
    select: () => query,
    gte: (column, since) => (asked.push([column, since]), query),
    order: () => query,
    range: async (from, to) => (asked.push([from, to]), { data: pages.shift(), error: null }),
  };
  const rows = await loadAudioHealth(new Date('2027-01-31T12:00:00Z'), { from: () => query });
  assert.equal(rows.length, 1001);
  assert.deepEqual(asked, [['created_at', '2027-01-01T12:00:00.000Z'], [0, 999], ['created_at', '2027-01-01T12:00:00.000Z'], [1000, 1999]]);
  query.range = async () => ({ data: null, error: new Error('sin tabla') });
  await assert.rejects(loadAudioHealth(new Date(), { from: () => query }));
});

test('la migración solo agrega', () => {
  const sql = readFileSync('supabase/migrations/20270101000000_audio_health.sql', 'utf8').replace(/--.*$/gm, '').replace(/\s+/g, ' ').toLowerCase();
  assert.doesNotMatch(sql, /\bdrop\b|\btruncate\b|\brename\b|\balter column\b|\bdelete from\b|\bupdate public\b|\bcommit\b|\brollback\b/);
  assert.match(sql, /profile_id uuid references public\.profiles\(id\) on delete set null/);
});
