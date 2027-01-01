# «Lo que te falta» (etapa 1) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Cada perfil muestra qué le falta completar, con su instructivo, y los avisos se confirman con uno real.

**Architecture:** La regla es una función pura (`src/lib/registration.ts`) que recibe datos y devuelve los pasos. `registrationStore.ts` lee la base y la llama. Dos
componentes la muestran: la lista entera en Perfil y una tarjeta corta en Inicio. No se guarda ningún «completo».

**Tech Stack:** Next 16.5.3, React 19, Supabase, web-push 4, `node --test`.

**Spec:** `docs/superpowers/specs/2026-12-31-registro-y-organizacion-semanal-design.md`

**Cómo se ejecuta:** en esta sesión, en la rama `registro-etapa-1` (sin Duet, por pedido de Misael). Cálculo: 1 a 2 horas.

## Global Constraints

- Next: leer la guía de `node_modules/next/dist/docs/` antes de tocar páginas o rutas.
- Node: `export PATH="/c/Users/pmpel/AppData/Local/nvm/v$(tr -d 'v\r\n' < .nvmrc):$PATH"`. Nunca `nvm use`.
- La migración solo agrega. Se corre en producción antes de publicar, con el OK de Misael.
- Textos en español rioplatense, sin pronombres que supongan el género de nadie. Botones de al menos 44 px.
- El permiso de avisos se pide solo desde un toque.
- Sin esta etapa: «Equipo», aviso diario, bloqueo. Las columnas se crean ahora para migrar una sola vez.

## Review Focus

1. `toProfileIds: []` en `/api/push`: no le llega a nadie (nunca a todos). → Tarea 2.
2. Un celular con avisos de otra persona: abrir otro perfil no se los saca y la pantalla lo explica. → Tarea 2.
3. Falla la lectura de la base: no se dice que falta algo ni que está completo. → Tarea 3.
4. Dirige solo canciones sin acordes, o menos de tres cantables: el paso 4 no aparece, o pide esas. → Tarea 1.
5. Quien tocó el aviso de prueba vuelve a la app en una ventana nueva: la pregunta «¿Te llegó?» sigue ahí. → Tarea 4.

---

### Task 1: La regla y la migración

**Files:**
- Create: `supabase/migrations/20270101120000_registration.sql`, `src/lib/registration.ts`
- Modify: `src/types/index.ts` (Profile, KeyAttempt), `supabase/schema.sql`
- Test: `tests/registration.test.mjs`, `tests/registration-migration.test.mjs`

**Interfaces — Produces:**

```ts
// types
export const DUTIES = ['dirijo', 'coro', 'instrumento', 'otra'] as const; export type Duty = typeof DUTIES[number];
// Profile suma: duties: Duty[] | null; push_confirmed_at, paused_at, no_push_at: string | null; lead: 'general' | 'cantantes' | null; unlocked_until, unlocked_by: string | null
// KeyAttempt suma: clear: boolean | null

// registration.ts
export type DirectedSong = { id: string; title: string; times: number; singable: boolean; sung: boolean; unsure: boolean; melody: boolean };
export type Facts = {
  profile: Pick<Profile, 'photo_url' | 'instrument' | 'duties' | 'voice_low' | 'voice_high' | 'push_confirmed_at' | 'no_push_at'>;
  subscribed: boolean; roles: MemberRole[]; songs: DirectedSong[];
};
export type SongTask = { id: string; title: string; state: 'todo' | 'melody' | 'done' };
export type Step = { id: 'avisos' | 'perfil' | 'voz' | 'canciones'; done: boolean; lapsed?: true; missing?: ('foto' | 'tarea' | 'instrumento')[]; songs?: SongTask[]; count?: [done: number, of: number] };
export function stepsOf(facts: Facts): Step[];
export const SONGS_NEEDED = 3; export const ROLE_DAYS = 90;
```

Reglas: dirige = `duties` tiene `dirijo` o hay un rol de dirección; canta = dirige, o `coro` en `duties` o en roles. Canción hecha = `sung && (melody || unsure)`;
`sung` sin lo otro es `melody` («Falta guardar la melodía»). `count[1] = min(3, cantables)`; se listan las hechas primero y se completa hasta `count[1]` por `times`.
`lapsed`: confirmado antes y sin suscripción. `no_push_at` da el paso 1 por hecho.

- [ ] **Step 1: Pruebas que fallan** en `tests/registration.test.mjs`:

```js
import assert from 'node:assert/strict';
import test from 'node:test';
import { stepsOf } from '../src/lib/registration.ts';

const profile = { photo_url: 'f.jpg', instrument: null, duties: ['otra'], voice_low: null, voice_high: null, push_confirmed_at: '2027-01-02', no_push_at: null };
const facts = (over = {}, mine = {}) => ({ profile: { ...profile, ...mine }, subscribed: true, roles: [], songs: [], ...over });
const song = (id, times, over = {}) => ({ id, title: id, times, singable: true, sung: false, unsure: false, melody: false, ...over });
const ids = (f) => stepsOf(f).map((s) => s.id);
const step = (f, id) => stepsOf(f).find((s) => s.id === id);

test('a quien no canta ni dirige le tocan dos pasos', () => assert.deepEqual(ids(facts()), ['avisos', 'perfil']));
test('el coro suma la voz, y dirigir suma las canciones', () => {
  assert.deepEqual(ids(facts({}, { duties: ['coro'] })), ['avisos', 'perfil', 'voz']);
  assert.deepEqual(ids(facts({ songs: [song('a', 1)] }, { duties: ['dirijo'] })), ['avisos', 'perfil', 'voz', 'canciones']);
});
test('destildar no saca lo que sale de los servicios', () =>
  assert.deepEqual(ids(facts({ roles: ['director_adoraciones'], songs: [song('a', 1)] }, { duties: [] })), ['avisos', 'perfil', 'voz', 'canciones']));
test('los avisos: hacen falta la suscripción y la confirmación', () => {
  assert.equal(step(facts(), 'avisos').done, true);
  assert.equal(step(facts({}, { push_confirmed_at: null }), 'avisos').done, false);
  assert.deepEqual(step(facts({ subscribed: false }), 'avisos'), { id: 'avisos', done: false, lapsed: true });
  assert.equal(step(facts({ subscribed: false }, { push_confirmed_at: null, no_push_at: '2027-01-03' }), 'avisos').done, true);
});
test('la foto y la tarea dicen qué falta; tocar pide con cuál', () => {
  assert.deepEqual(step(facts({}, { photo_url: null, duties: null }), 'perfil').missing, ['foto', 'tarea']);
  assert.deepEqual(step(facts({}, { duties: ['instrumento'] }), 'perfil').missing, ['instrumento']);
  assert.equal(step(facts({}, { duties: ['instrumento'], instrument: 'Bajo' }), 'perfil').done, true);
});
test('propone las tres que más dirigió y vale cualquier otra', () => {
  const songs = [song('a', 1, { sung: true, melody: true }), song('b', 5), song('c', 4), song('d', 3)];
  const { count, songs: list, done } = step(facts({ roles: ['director_alabanzas'], songs }), 'canciones');
  assert.deepEqual([count, done, list.map((s) => s.id)], [[1, 3], false, ['a', 'b', 'c']]);
});
test('cantada sin melodía todavía falta, salvo que el tono haya quedado en duda', () => {
  const one = (over) => step(facts({ roles: ['director_alabanzas'], songs: [song('a', 1, { sung: true, ...over })] }), 'canciones');
  assert.deepEqual([one({}).done, one({}).songs[0].state], [false, 'melody']);
  assert.equal(one({ unsure: true }).done, true);
  assert.equal(one({ melody: true }).done, true);
});
test('solo cuentan las que se pueden cantar: con menos de tres alcanza con esas, y sin ninguna no hay paso', () => {
  const of = (songs) => step(facts({ roles: ['director_alabanzas'], songs }), 'canciones');
  assert.deepEqual(of([song('a', 2), song('b', 9, { singable: false })]).count, [0, 1]);
  assert.equal(of([song('b', 9, { singable: false })]), undefined);
});
```

`tests/registration-migration.test.mjs`, con el estilo de `voice-range-migration`: no tiene `drop|delete|update|insert|truncate|rename`; agrega a `profiles` exactamente
`duties, push_confirmed_at, lead, unlocked_until, unlocked_by, paused_at, no_push_at` y a `key_attempts` `clear`; `reminders_sent` tiene clave primaria `(profile_id, kind, day)`, RLS activado y
ninguna política (solo escribe el servidor); `schema.sql` tiene las columnas de `profiles`.

- [ ] **Step 2:** `node --test tests/registration*.test.mjs` → FAIL (no existe el módulo ni la migración).
- [ ] **Step 3:** Escribir migración, tipos y `stepsOf`. `duties` con `check (duties <@ array['dirijo','coro','instrumento','otra'])`; `lead` con `check in ('general','cantantes')`; `unlocked_by uuid references profiles on delete set null`.
- [ ] **Step 4:** Mismo comando → PASS.
- [ ] **Step 5:** Commit `feat: regla de lo que le falta completar a cada perfil`.

### Task 2: Avisos que se confirman y no se mudan solos

**Files:**
- Create: `src/lib/pushTargets.ts`
- Modify: `src/app/api/push/route.ts`, `src/hooks/usePushSubscription.ts`
- Test: `tests/push-targets.test.mjs`, `tests/push-route.test.mjs`, `tests/profile-screen.test.mjs`, `tests/home-screen.test.mjs`

**Interfaces — Produces:**

```ts
// pushTargets.ts
export type Targets = { toProfileIds?: unknown; excludeProfileId?: unknown };
export function narrow<Q extends { in(c: string, v: string[]): Q; neq(c: string, v: string): Q }>(query: Q, targets: Targets): Q | null; // null: a nadie
// PUT /api/push acepta claim: boolean y responde { ok, mine }
// usePushSubscription devuelve además: elsewhere: boolean; sendTest(icon): Promise<boolean> (viaja por el servidor, a esa persona)
```

- [ ] **Step 1: Pruebas que fallan:** `narrow` con `toProfileIds: ['a']` llama `in('profile_id', ['a'])`; con `[]` o algo que no es lista da `null`; sin él respeta `excludeProfileId`.
  En la ruta: `PUT` usa `ignoreDuplicates: !claim`, lee de quién quedó y falla si la base falla. En el hook: al montar manda `claim: false` y `subscribe` manda `claim: true`;
  `sendTest` hace `POST` con `toProfileIds: [profileId]` y da `false` si `sent` es 0. Cambiar las dos pruebas viejas que pedían lo contrario (aviso local y reenganche).
- [ ] **Step 2:** Correr las cuatro → FAIL.
- [ ] **Step 3:** Implementar. `active` solo si `mine`; `elsewhere` si el celular está suscripto para otro perfil. El aviso de prueba abre `/perfil?aviso=prueba`.
- [ ] **Step 4:** PASS. **Step 5:** Commit `feat: el aviso de prueba viaja por el servidor y mirar otro perfil no muda los avisos`.

### Task 3: Leer los datos

**Files:**
- Create: `src/lib/registrationStore.ts`, `src/hooks/useRegistration.ts`
- Modify: `src/lib/voiceStore.ts` (`saveAttempt` guarda `clear`), quien la llama en `src/components/sing/`
- Test: `tests/registration-store.test.mjs`, `tests/voice-range-migration.test.mjs`

**Interfaces — Produces:**

```ts
export async function loadFacts(profile: Profile, today: string, client?: Client): Promise<Facts>; // falla si no se pudo leer
export async function confirmPush(profileId: string, client?: Client): Promise<boolean>;
export function useRegistration(profile: Profile | null): { steps: Step[] | null; failed: boolean; reload(): void };
```

- [ ] **Step 1: Pruebas que fallan** con cliente simulado: junta veces por canción desde `service_songs.profile_id`; `singable` sale de `parseChart` + `arrange` (una canción con letra y cuatro acordes sí, otra sin
  letra no); `sung` solo con `status = 'sung'` propio; `unsure` si ese intento no tiene `clear = true` y tampoco `real_key`; los roles se piden desde hoy − 90 días; cualquier error de lectura rechaza.
- [ ] **Step 2:** FAIL. **Step 3:** Implementar; el hook recarga con `PROFILE_UPDATED_EVENT` y al volver a la pestaña (`visibilitychange`). **Step 4:** PASS.
- [ ] **Step 5:** Commit `feat: junta los datos de lo que le falta a cada perfil`.

### Task 4: La lista en Perfil y la tarjeta en Inicio

**Files:**
- Create: `src/lib/registrationText.ts` (títulos, tiempos e instructivos), `src/components/registration/StepList.tsx`, `src/components/registration/PushStep.tsx`, `src/components/registration/PendingCard.tsx`
- Modify: `src/app/perfil/page.tsx` («Qué tocás» pasa a «Qué hacés en el equipo», con instrumento si toca), `src/app/home/page.tsx`, `src/components/PWAInstallButton.tsx` (sin cambios de texto, solo reutilizar la guía)
- Test: `tests/registration-screens.test.mjs`, `tests/profile-screen.test.mjs`

**Interfaces — Produces:** `pushSituation({ permission, active, elsewhere, installState }): 'loading' | 'install-ios' | 'old-ios' | 'unsupported' | 'blocked' | 'ready' | 'elsewhere' | 'confirm'` en `registrationText.ts`.

- [ ] **Step 1: Pruebas que fallan:** `pushSituation` por cada fila de la tabla «Avisos según el celular» del diseño; cada instructivo tiene de 3 a 5 renglones y nombra botones que existen en el código
  («Medir mi voz», «Guardar la melodía», «Activar avisos»); Perfil pone `<StepList` antes de la identidad; Inicio pone `<PendingCard` antes de la semana; la pregunta aparece con `?aviso=prueba`.
- [ ] **Step 2:** FAIL. **Step 3:** Implementar según el dibujo del diseño: abierto el primer paso pendiente, hoja «¿Cómo se hace?», paso 3 abre `MeasureVoice` ahí mismo, paso 4 enlaza cada canción a
  `/registro-vocal?cancion=<id>`. Sin datos: «No pudimos cargar lo que te falta» y «Reintentar» en Perfil; en Inicio, nada. Completo: «Completaste todo» en Perfil; en Inicio, nada.
- [ ] **Step 4:** PASS. **Step 5:** Commit `feat: cada perfil ve lo que le falta completar, con su instructivo`.

### Task 5: Cierre

- [ ] `npm test`, `npx tsc --noEmit`, `npm run lint` y `npm run build`, completos.
- [ ] En navegador (servidor local, base simulada: no se escribe en la real): lista con 0, 2 y 4 pasos; iPhone sin instalar; permiso bloqueado; celular de otro perfil; 360 px sin desborde.
- [ ] Una revisión de toda la rama con contexto nuevo; arreglar lo importante.
- [ ] Pedir el OK de Misael: correr la migración y publicar. Después, un aviso real solo a su perfil.
- [ ] Mensaje de WhatsApp para el equipo.
