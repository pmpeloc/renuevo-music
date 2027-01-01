import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { DUTIES } from '../src/types/index.ts';

const plain = (text) => text.replace(/--.*$/gm, '').replace(/\s+/g, ' ').trim().toLowerCase();
const sql = plain(readFileSync('supabase/migrations/20270101120000_registration.sql', 'utf8'));
const schema = plain(readFileSync('supabase/schema.sql', 'utf8'));
const added = (table) => [...sql.match(new RegExp(`alter table public\\.${table} (add .*?);`))[1].matchAll(/add column if not exists (\w+)/g)].map((m) => m[1]);

test('solo agrega: no borra, no cambia ni carga nada', () => {
  assert.doesNotMatch(sql, /\bdrop\b|\btruncate\b|\brename\b|\balter column\b|\bdelete from\b|\bupdate public\b|\binsert into\b|\bcommit\b|\brollback\b/);
});

test('las columnas de cada perfil, todas opcionales, y si el tono quedó claro', () => {
  assert.deepEqual(added('profiles'), ['duties', 'push_confirmed_at', 'lead', 'unlocked_until', 'unlocked_by', 'paused_at', 'no_push_at']);
  assert.deepEqual(added('key_attempts'), ['clear']);
  const columns = sql.match(/alter table public\.profiles (add .*?);/)[0];
  assert.doesNotMatch(columns, /not null|default/);
  assert.deepEqual([...columns.match(/duties <@ array\[(.*?)\]/)[1].matchAll(/'(\w+)'/g)].map((m) => m[1]), [...DUTIES]);
  assert.ok(schema.includes(columns));
});

test('cada aviso sale una vez por día, y esa lista la escribe solo el servidor', () => {
  assert.match(sql, /create table if not exists public\.reminders_sent \(.*primary key \(profile_id, kind, day\) ?\);/);
  assert.match(sql, /alter table public\.reminders_sent enable row level security/);
  assert.match(sql, /revoke all on public\.reminders_sent from anon, authenticated/);
  assert.doesNotMatch(sql, /create policy/);
});
