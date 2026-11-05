# Rediseño con la identidad RENUEVO — Plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rehacer el frontend de Renuevo Music con la identidad de la familia Renuevo (paleta Grafito, sello de Music) y las pantallas aprobadas en el lienzo, arreglando los problemas de UI de la auditoría.

**Architecture:** Tokens CSS en `globals.css` expuestos a Tailwind v4 con `@theme inline`; componentes base en `src/components/ui/`; lógica pura nueva en `src/lib/` con tests unitarios (Node 24 ejecuta `.ts` directo); cada pantalla se reescribe sobre esos componentes. Los hacks globales conviven con alias hacia los tokens nuevos hasta la última tarea, que los borra.

**Tech Stack:** Next.js 16 App Router, React 19, Tailwind v4, lucide-react, Supabase JS, sharp (assets), `node --test`.

**Spec:** `docs/superpowers/specs/2026-11-05-rediseno-identidad-renuevo-design.md` (léase entero; tiene la tabla de tokens, la geometría del sello y la descripción de cada pantalla). Referencia visual: https://claude.ai/artifact/1hMppsm8tpErBtbcPiacaM — abrir la página del módulo antes de cada tarea de pantalla.

## Global Constraints

- Rama `feat/rediseno-renuevo`; un commit por tarea, mensajes en español con prefijo convencional (`feat:`, `fix:`, `refactor:`, `test:`).
- Colores solo vía tokens (`bg-surface`, `text-muted`, `var(--brand)`…); ningún hex en `src/**/*.tsx` salvo dentro de `src/components/brand/`.
- Íconos: `lucide-react`, tamaños 18, 20 o 22, `aria-hidden`; botones de solo ícono con `aria-label`.
- Objetivo táctil mínimo 44×44 px; texto mínimo 12 px; base 16 px.
- Copy en español rioplatense con voseo («Tocá», «Elegí»); sin emojis.
- Navegación con `next/link`; nada de `router.back()` para salir de un servicio.
- `npm test` y `npm run lint` en verde al cerrar cada tarea.
- Verificación visual de cada pantalla con `npm run dev` a 390×844 y 1440×900 contra la página del lienzo correspondiente.

## Review Focus

1. Nombres largos («María Fernanda Rodríguez Benítez», títulos de canción de 60 caracteres) en tarjetas, filas y tablas: truncan con `…` sin romper el layout ni tapar el chip de tono. → tests en Task 6 (`SongRow`) y Task 7 (`ServiceCard`).
2. Consultar a las 22:30 hora Argentina: Inicio muestra los servicios del día local, no del siguiente. → test en Task 3 (`toLocalDateKey`).
3. Servicio sin directores o inexistente: mensaje con salida, nunca pantalla en blanco. → test en Task 6.
4. Quitar canción, miembro o foto siempre pide confirmación. → tests en Tasks 6 y 10.
5. Lista vacía de catálogo, búsqueda sin resultados y métricas sin servicios pasados muestran estados que enseñan qué hacer. → tests en Tasks 8 y 9.

---

### Task 1: Tokens, tipografías y viewport

**Files:**
- Modify: `src/app/globals.css`, `src/app/layout.tsx`
- Replace test: `tests/nocturno-azul-theme.test.mjs` → `tests/grafito-theme.test.mjs`

**Interfaces:**
- Produces: variables `--bg --surface --surface-2 --border --border-strong --field-border --text --muted --wordmark --brand --button --accent-text --accent-soft --tint --tint-border --warning --danger` (valores en la tabla del spec) y utilidades Tailwind `bg-bg`, `bg-surface`, `bg-surface-2`, `border-border`, `text-text`, `text-muted`, `text-accent-text`, `bg-button`, `bg-tint`, `text-warning`, `text-danger`, `font-display` (Sora), `font-sans` (Inter).

- [ ] **Step 1: Escribir `tests/grafito-theme.test.mjs`** y borrar `tests/nocturno-azul-theme.test.mjs`. Asserts sobre `globals.css`: `--bg:\s*#0D1117`, `--surface:\s*#151B24`, `--button:\s*#2F5FE0`, `--accent-text:\s*#7FA2FF`, `--brand:\s*#4C7DFF`, `@theme inline`, `--font-display`; que NO contenga `#42c8b7`. Sobre `layout.tsx`: `themeColor: '#0D1117'`, `next/font/google`, `Sora`, `Inter`, y que NO contenga `userScalable` ni `maximumScale`.
- [ ] **Step 2: Correr** `node --test tests/grafito-theme.test.mjs` → FAIL.
- [ ] **Step 3: Implementar.** En `globals.css`: `:root` con los tokens del spec; `@theme inline` mapeando `--color-*` y `--font-sans: var(--font-inter)`, `--font-display: var(--font-sora)`; `html { font-size: 16px }`; scrollbars finas (thumb `--border-strong`, hover `--brand`); `::selection` con `--tint`; foco visible `outline: 2px solid var(--brand); outline-offset: 2px`; cursor pointer en botones (copiar el bloque `@layer base` de renuevo-media `src/app/globals.css`). Re-apuntar los alias viejos (`--app-bg`, `--text-primary`, `--purple-*`, etc.) a los tokens nuevos para que las pantallas aún no migradas no se rompan; `--accent-secondary` pasa a `var(--accent-text)`. En `layout.tsx`: Inter y Sora con `next/font/google` (`variable: '--font-inter'` / `'--font-sora'`, Sora pesos 600 y 700) aplicadas en `<html>`; `themeColor: '#0D1117'`; quitar `maximumScale` y `userScalable`.
- [ ] **Step 4: Correr** `npm test` → PASS (ajustar `tests/readability-scale.test.mjs` si fija 17 px: debe esperar 16 px).
- [ ] **Step 5: Commit** `feat: tokens Grafito, Sora e Inter, zoom habilitado`.

### Task 2: Marca de Music y assets PWA

**Files:**
- Create: `src/components/brand/MusicMark.tsx`, `src/components/brand/BrandLockup.tsx`, `public/brand/music-mark.svg`, `public/brand/music-maskable.svg`
- Modify: `scripts/generate-brand-assets.mjs`, `src/app/manifest.json/route.ts`, `src/lib/pwaIdentity.ts`, todos los usos de `BrandLogo`
- Delete: `src/components/BrandLogo.tsx`, `public/brand/renuevo-mark.svg`, `public/file.svg`, `public/globe.svg`, `public/next.svg`, `public/vercel.svg`, `public/window.svg`
- Test: reescribir `tests/brand-identity.test.mjs`

**Interfaces:**
- Produces: `MusicMark({ size = 36, variant = 'filled' | 'tonal', title?: string })` — SVG inline con la geometría exacta del spec; `strokeWidth` 6 si `size > 32`, 8 si `20 < size ≤ 32`, 9 si `size ≤ 20`; con `title` lleva `role="img"` + `aria-label`, sin `title` va `aria-hidden`. `BrandLockup({ size = 36, large = false })` — sello + «renuevo» (`text-wordmark`, `tracking-[0.08em]`, 12 px o 14 px si `large`) y «Music» (`font-display font-semibold`, 18 px o 26 px), contenedor de texto `flex flex-col gap-1 leading-none`.

- [ ] **Step 1: Reescribir `tests/brand-identity.test.mjs`**: `music-mark.svg` contiene el path del sello y el de la onda literales del spec y `fill="#4C7DFF"`; `music-maskable.svg` contiene `fill="#0D1117"` y `translate(18 18) scale(0.7)`; `MusicMark.tsx` contiene ambos paths y la regla de grosores (`size <= 20`, `size <= 32`); manifest con `short_name: 'Music'`, `name: 'Renuevo Music'`, `background_color: '#0D1117'`, un ícono con `purpose: 'maskable'` apuntando a `maskable-512.png` y ninguno con `'any maskable'`; los PNG raster (misma lista que hoy más `public/icons/maskable-512.png` 512×512) existen con el tamaño correcto y su primer píxel es `[13, 17, 23]`; `pwaIdentity.ts` con `PWA_ASSET_VERSION = '20261105'`.
- [ ] **Step 2: Correr** `node --test tests/brand-identity.test.mjs` → FAIL.
- [ ] **Step 3: Crear los SVG** copiando el patrón de `C:\Users\pmpel\projects\renuevo-media\public\icons\icon.svg` y `maskable.svg`, con color y símbolo de Music.
- [ ] **Step 4: Actualizar `generate-brand-assets.mjs`**: fuente `public/brand/music-mark.svg`; fondo `{ r: 13, g: 17, b: 23 }`; íconos ≤ 32 px con el sello al 100 % sin fondo visible alrededor (render a sangre), resto con sello al 80 %; `maskable-512.png` desde `music-maskable.svg`; `badge-72` = solo la onda en blanco sobre transparente; splash con el lockup: sello centrado, «renuevo» en minúsculas `#AEB7C4` y «Music» `#F2F4F7` debajo, fuente `Arial, sans-serif` (sharp no carga Sora). Correr `npm run brand:assets`.
- [ ] **Step 5: Componentes y reemplazos**: crear `MusicMark` y `BrandLockup`; reemplazar `BrandLogo` en `AppShell.tsx` y `page.tsx`; manifest y versión según el test. Borrar los archivos listados.
- [ ] **Step 6: Correr** `npm test` → PASS. Mirar los PNG generados (192, maskable-512, splash 1170×2532) con la herramienta de lectura de imágenes y compararlos con la página Identidad del lienzo.
- [ ] **Step 7: Commit** `feat: sello y lockup de Renuevo Music, assets PWA nuevos`.

### Task 3: Fechas locales y semana

**Files:**
- Modify: `src/lib/utils.ts`, `src/app/home/page.tsx` (solo las llamadas a `toISOString`), `src/types/index.ts`
- Test: `tests/local-dates.test.mjs`

**Interfaces:**
- Produces: `toLocalDateKey(date: Date): string` (`YYYY-MM-DD` con la fecha local); `getWeekDays(anchor: Date): Date[]` (7 días, lunes a domingo, reusa `getMondayOfWeek`); `daysUntil(from: Date, dateKey: string): number` (0 = hoy); `serviceDisplayName(type: ServiceType): string` («Jueves · Reunión general», «Domingo · Reunión general», resto igual a `SERVICE_LABELS`).

- [ ] **Step 1: Test** `tests/local-dates.test.mjs`: con `process.env.TZ = 'America/Argentina/Buenos_Aires'` antes de importar, `toLocalDateKey(new Date('2026-11-06T01:30:00Z'))` es `'2026-11-05'`; `getWeekDays(new Date(2026, 10, 5)).map(toLocalDateKey)` es `['2026-11-02', …, '2026-11-08']`; `daysUntil(new Date(2026, 10, 5), '2026-11-08')` es `3`; `serviceDisplayName('jueves')` es `'Jueves · Reunión general'` y `serviceDisplayName('sabado_jovenes')` es `'Jóvenes'`.
- [ ] **Step 2: Correr** → FAIL.
- [ ] **Step 3: Implementar** en `utils.ts`; reemplazar todo `toISOString().split('T')[0]` del repo (`grep -rn "toISOString().split" src`) por `toLocalDateKey`; borrar `SERVICE_WEEKDAYS` de `types/index.ts`.
- [ ] **Step 4: Correr** `npm test` → PASS.
- [ ] **Step 5: Commit** `fix: fechas locales en vez de UTC y helpers de semana`.

### Task 4: Componentes base

**Files:**
- Create en `src/components/ui/`: `Button.tsx`, `IconButton.tsx`, `Sheet.tsx`, `Chip.tsx`, `KeyChip.tsx`, `Avatar.tsx` (mueve y reemplaza `src/components/Avatar.tsx`), `EmptyState.tsx`, `Skeleton.tsx`, `Switch.tsx`, `PageHeader.tsx`
- Modify: `src/components/ConfirmDialog.tsx` (pasa a usar `Sheet`), `src/types/index.ts` (`AVATAR_COLORS` con los pares oscuros del spec)
- Test: `tests/ui-primitives.test.mjs` (sustituye a `confirm-dialog.test.mjs`, conservando sus casos)

**Interfaces:**
- Produces:
  - `Button({ variant: 'primary' | 'secondary' | 'ghost' | 'danger', size?: 'md' | 'lg', icon?: LucideIcon, loading?: boolean, ...ButtonHTMLAttributes })` — md alto 44, lg alto 52, radio 12.
  - `IconButton({ label: string, icon: LucideIcon, ...ButtonHTMLAttributes })` — 44×44, `aria-label={label}`.
  - `Sheet({ open, onClose, title: string, children, footer? })` — `role="dialog"`, `aria-modal`, `aria-labelledby`, cierra con Escape y tocando el fondo, foco al primer control y devuelto al cerrar, bottom sheet con radio superior 24 en mobile, centrado (max-w 520) desde `lg`; respeta `prefers-reduced-motion`.
  - `Chip({ pressed: boolean, onClick, children })` — `aria-pressed`, alto 36 (o 40 si `size="lg"`).
  - `KeyChip({ value: string })` — Sora 600 14 px sobre `bg-tint`, `text-accent-soft`.
  - `Avatar({ profile: Profile, size: 'xs' | 'sm' | 'md' | 'lg' | 'xl' })` — 28/30/36/84/112 px, foto o iniciales.
  - `EmptyState({ title, description, action? })`, `Skeleton({ className })`, `Switch({ checked, onChange, label })` (`role="switch"`, `aria-checked`), `PageHeader({ title, subtitle?, back?: { href, label }, actions? })`.
  - `ConfirmDialog` mantiene su API actual y agrega `confirmWord?: string` (exige tipear la palabra antes de habilitar Confirmar).
- [ ] **Step 1: Test** con lecturas de fuente como el resto del repo: `Sheet.tsx` contiene `role="dialog"`, `aria-modal`, `Escape`, `prefers-reduced-motion` o `motion-reduce`; `IconButton.tsx` declara `label: string` obligatorio y lo pasa a `aria-label`; `Chip.tsx` y `Switch.tsx` usan `aria-pressed` / `role="switch"`; `ConfirmDialog.tsx` importa `Sheet` y soporta `confirmWord`; ningún archivo de `src/components/ui` contiene `#[0-9A-Fa-f]{6}`. Copiar los casos vigentes de `confirm-dialog.test.mjs`.
- [ ] **Step 2: Correr** → FAIL.
- [ ] **Step 3: Implementar** los componentes con utilidades Tailwind sobre los tokens. Reemplazar los imports de `@/components/Avatar` por `@/components/ui/Avatar`.
- [ ] **Step 4: Correr** `npm test` → PASS.
- [ ] **Step 5: Commit** `feat: componentes base de la interfaz`.

### Task 5: Navegación (AppShell) y elegir perfil

**Files:**
- Modify: `src/components/AppShell.tsx`, `src/app/page.tsx`, `src/components/Providers.tsx` (registra el service worker en todas las rutas)
- Test: `tests/app-shell.test.mjs`

**Interfaces:**
- Consumes: `BrandLockup`, `Avatar`, `Sheet`, `Button` (Tasks 2 y 4).
- Produces: AppShell sin encabezado mobile global; cada página pone su `PageHeader`.

- [ ] **Step 1: Test**: `AppShell.tsx` importa `next/link`, usa `aria-current`, contiene las cuatro etiquetas en la bottom nav, no contiene `router.push` ni `mobile-brand`; el sidebar no tiene ítem «Perfil» en la lista de nav sino la tarjeta de perfil con `href="/perfil"`; `Providers.tsx` monta `ServiceWorkerRegister` y `page.tsx` ya no lo importa; `page.tsx` contiene «¿Quién sos?» y «Nuevo perfil» y no contiene «Toca para continuar».
- [ ] **Step 2: Correr** → FAIL.
- [ ] **Step 3: Implementar** según páginas «Inicio» (sidebar) y «Elegir perfil» del lienzo. Nuevo perfil: `Sheet` con nombre (label asociado), 4 colores con `aria-label` en español y vista previa; después de crear, el perfil queda seleccionado y entra a `/home`. Estado de error si falla la carga de perfiles, con «Reintentar».
- [ ] **Step 4: Correr** `npm test` y verificar visualmente `/` y la navegación a 390 y 1440.
- [ ] **Step 5: Commit** `feat: navegación nueva y pantalla Elegir perfil`.

### Task 6: Servicio

**Files:**
- Modify: `src/app/service/[id]/page.tsx` (queda como orquestador de datos y realtime)
- Create: `src/components/service/TeamPanel.tsx`, `EditTeamSheet.tsx`, `DirectorSongList.tsx`, `SongRow.tsx`, `CopyListDialog.tsx`, `src/lib/shareText.ts`
- Test: `tests/service-screen.test.mjs`, `tests/share-text.test.mjs`

**Interfaces:**
- Consumes: `PageHeader`, `Sheet`, `ConfirmDialog`, `KeyChip`, `IconButton`, `EmptyState`, `serviceDisplayName`.
- Produces: `buildWhatsAppText(input: { service: Service; members: ServiceMember[]; songs: ServiceSong[]; url: string }): string` — mismo formato que hoy (`service/[id]/page.tsx:294-346`), extraído sin cambios. `SongRow({ song: ServiceSong, index: number, onEdit, layout: 'row' | 'table' })`.

- [ ] **Step 1: Tests.** `share-text.test.mjs`: con un servicio de ejemplo, el texto empieza con `*Domingo · Reunión general — `, incluye `Coro: Lucía, Tomás y Carla`, la línea `1. Tu fidelidad — *G* _(comienza en E)_` y termina con `Editá el listado: https://x/service/1`. `service-screen.test.mjs`: la página no contiene `router.back`; contiene el estado «Este servicio no existe» con link a `/home`; con cero directores renderiza «Asigná quién dirige para cargar canciones»; quitar miembro y quitar canción pasan por `ConfirmDialog`; `EditTeamSheet` permite marcar varios coristas sin cerrarse y excluye de un rol de director a quien ya tiene el otro; `SongRow` usa `min-w-0` y `truncate` en título y artista.
- [ ] **Step 2: Correr** → FAIL.
- [ ] **Step 3: Implementar** según la página «Servicio» del lienzo: mobile en una columna (fila tocable abre `AddSongModal` en edición, que incluye «Quitar de la lista»); desktop `lg:` dos columnas (Equipo 320 px + tablas). Mantener pushes, realtime, copia a servicio hermano (`CopyListDialog` con `ConfirmDialog confirmWord="reemplazar"`) y compartir (usa `buildWhatsAppText`). Canciones de un director quitado: se muestran bajo «Sin director asignado» en vez de desaparecer.
- [ ] **Step 4: Correr** `npm test` y verificar visualmente a 390 y 1440 con un servicio con y sin directores.
- [ ] **Step 5: Commit** `feat: pantalla de servicio rediseñada`.

### Task 7: Inicio

**Files:**
- Modify: `src/app/home/page.tsx`
- Create: `src/components/home/NextServiceCard.tsx`, `WeekStrip.tsx`, `WeekBoard.tsx`, `ServiceCard.tsx`, `src/lib/serviceStatus.ts`
- Delete: estilos `.service-card*`, `.date-strip*` y similares de `globals.css`; `tests/home-date-strip.test.mjs` (reemplazado)
- Test: `tests/home-screen.test.mjs`, `tests/service-status.test.mjs`

**Interfaces:**
- Produces: `getServiceStatus(input: { directors: number; songs: number }): 'completo' | 'sin_director' | 'sin_canciones'`; `pickNextService(services: Service[], members: ServiceMember[], profileId: string, todayKey: string): { service: Service; role: MemberRole } | null` (primer servicio con fecha ≥ hoy donde el perfil es director; si no dirige ninguno, donde está en el coro).

- [ ] **Step 1: Tests.** `service-status.test.mjs`: `{directors:0,songs:3}` → `'sin_director'`; `{directors:2,songs:0}` → `'sin_canciones'`; `{directors:1,songs:4}` → `'completo'`; `pickNextService` devuelve el domingo 8 como director aunque el sábado 7 esté en el coro, y `null` sin asignaciones futuras. `home-screen.test.mjs`: la página contiene «Tu próximo servicio», un botón «Hoy», botones con `aria-label` «Semana anterior»/«Semana siguiente», no llama a `usePushSubscription` ni contiene `toISOString`; `ServiceCard` usa `truncate`.
- [ ] **Step 2: Correr** → FAIL.
- [ ] **Step 3: Implementar** según la página «Inicio» del lienzo. Mobile: encabezado con `BrandLockup` y avatar (link a `/perfil`), `WeekStrip` de 7 días con selección; servicios del día. Desktop: `WeekBoard` con los 7 días y sus servicios. Los servicios se cargan por semana visible (una consulta por rango), no por día. Estados: skeleton al cargar, error con «Reintentar», día sin servicios.
- [ ] **Step 4: Correr** `npm test`, verificar visualmente a 390 y 1440 y a las 22:30 local (cambiar la hora del sistema o mockear `Date`).
- [ ] **Step 5: Commit** `feat: Inicio con próximo servicio y semana`.

### Task 8: Agregar/editar canción y Canciones

**Files:**
- Modify: `src/components/AddSongModal.tsx` (pasa a `Sheet`, agrega modo catálogo), `src/app/canciones/page.tsx`
- Create: `src/components/songs/KeyPicker.tsx`, `src/components/songs/CatalogRow.tsx`, `src/lib/catalogFilters.ts`
- Delete: `src/components/KeySelector.tsx`, `EditSongModal` dentro de `canciones/page.tsx`
- Test: `tests/key-picker.test.mjs`, `tests/catalog-filters.test.mjs`, mantener `tests/add-song-modal.test.mjs` (sus asserts de lógica deben seguir pasando)

**Interfaces:**
- Produces: `KeyPicker({ value: MusicalKey | null, onChange, label: string })` — 12 botones + segmento Mayor/Menor (`aria-pressed`), opción «Sin especificar»; deriva menor como `${key}m`. `AddSongModal` acepta `mode: 'service' | 'catalog-new' | 'catalog-edit'`; en modos catálogo oculta tono, comienzo y notas. `filterCatalog(songs: CatalogSong[], filter: 'todas' | 'alabanza' | 'adoracion' | 'sin_video' | 'sin_usar', query: string): CatalogSong[]` y `sortCatalog(songs, order: 'az' | 'za' | 'mas' | 'menos')`.

- [ ] **Step 1: Tests.** `key-picker.test.mjs`: archivo contiene los 12 tonos de `MUSICAL_KEYS`, «Mayor», «Menor», `aria-pressed`. `catalog-filters.test.mjs`: con 4 canciones de ejemplo, `'sin_video'` devuelve las sin `youtube_url`, `'sin_usar'` las de `uses === 0`, `'adoracion'` filtra por categoría, la búsqueda `'espiritu'` encuentra «Espíritu y Verdad», `sortCatalog(…, 'mas')` ordena por usos desc y desempata por título; lista vacía devuelve `[]`.
- [ ] **Step 2: Correr** → FAIL.
- [ ] **Step 3: Implementar** según las láminas «Agregar canción» y «Canciones». En el catálogo: botón «Nueva» abre `AddSongModal mode="catalog-new"`; fila mobile = botón de la fila (abre edición) con el botón de YouTube como hermano, no anidado; tabla desde `lg`. Guardados fallidos muestran un error en el sheet. Estados: catálogo vacío («Todavía no hay canciones. Agregá la primera.»), sin resultados con «Limpiar filtros», skeleton.
- [ ] **Step 4: Correr** `npm test` y verificar visualmente sheet y catálogo a 390 y 1440.
- [ ] **Step 5: Commit** `feat: selector de tono, catálogo y alta de canciones desde Canciones`.

### Task 9: Métricas

**Files:**
- Modify: `src/app/metricas/page.tsx`
- Create: `src/lib/metrics.ts`
- Test: `tests/metrics.test.mjs`

**Interfaces:**
- Produces: `periodStart(todayKey: string, period: 'mes' | '3m' | 'anio'): string`; `computeMetrics(input: { services: Service[]; members: ServiceMember[]; songs: ServiceSong[]; todayKey: string; period }): { servicesDone: number; servicesComplete: number; distinctSongs: number; topSongs: { songId; title; count }[]; dormant: { songId; title; daysAgo: number | null }[]; team: { profileId; directed: number; choir: number }[]; topKeys: { key; count }[]; weekly: { weekStart: string; complete: boolean }[] }`.

- [ ] **Step 1: Test**: servicios futuros (fecha > hoy) no cuentan en `servicesDone`; un servicio de hoy sí; `dormant` incluye canciones sin uso en 30+ días con `daysAgo` y nunca usadas con `null`; `topSongs` máximo 10 ordenado desc; sin servicios pasados todo da 0 y listas vacías.
- [ ] **Step 2: Correr** → FAIL.
- [ ] **Step 3: Implementar** según la página «Métricas»: segmento de período, resumen, tarjetas en grilla de 3 columnas desde `lg`; filas de canción enlazan a `/canciones?q=<título>` (Canciones lee `q` como búsqueda inicial); sin emojis; estado «Todavía no hay servicios hechos en este período».
- [ ] **Step 4: Correr** `npm test` y verificar visualmente a 390 y 1440.
- [ ] **Step 5: Commit** `feat: métricas por período sobre servicios hechos`.

### Task 10: Perfil

**Files:**
- Modify: `src/app/perfil/page.tsx`, `src/hooks/usePushSubscription.ts` (exporta `subscribe()` explícito, sin pedir permiso al montar), `src/components/PWAInstallButton.tsx` (se reutiliza la guía de iOS como `InstallGuideSheet`)
- Test: `tests/profile-screen.test.mjs`

**Interfaces:**
- Consumes: `Avatar size="xl"`, `Chip`, `Switch`, `ConfirmDialog`, `Sheet`.

- [ ] **Step 1: Test**: la página no contiene `window.location.reload`, `alert(` ni «Cerrar sesión»; contiene «Cambiar de perfil», «Qué tocás», «Tus servicios», «Avisos del equipo»; quitar foto pasa por `ConfirmDialog`; eliminar perfil usa `confirmWord="eliminar"`; instalar en iOS abre la guía; `usePushSubscription.ts` no llama a `Notification.requestPermission` fuera de una función invocada por el usuario; no contiene «Habilitálas» ni «toda tu historial».
- [ ] **Step 2: Correr** → FAIL.
- [ ] **Step 3: Implementar** según la página «Perfil». Guardados (nombre, color, instrumento) actualizan estado local sin recargar y muestran error si fallan. «Tus servicios» ordena por fecha del servicio: próximos primero, luego los últimos 5.
- [ ] **Step 4: Correr** `npm test` y verificar visualmente a 390 y 1440.
- [ ] **Step 5: Commit** `feat: perfil rediseñado y avisos con permiso explícito`.

### Task 11: Limpieza, estados globales y documentación de diseño

**Files:**
- Modify: `src/app/globals.css` (borrar alias viejos y overrides `!important`), `src/context/LoadingContext.tsx`, `src/app/offline/page.tsx`, `src/components/PWAIdentityUpdateNotice.tsx`, `src/components/ServiceWorkerRegister.tsx`
- Create: `PRODUCT.md`, `DESIGN.md`
- Test: `tests/no-legacy-styles.test.mjs`

- [ ] **Step 1: Test**: `globals.css` no contiene `!important`, `--purple-`, `--orange-`, `--app-bg`; ningún `src/**/*.tsx` fuera de `src/components/brand/` contiene un hex de 6 dígitos ni `bg-white`, `text-gray-`, `bg-gray-`; `LoadingContext.tsx` no contiene `248,247,255`; `offline/page.tsx` contiene `BrandLockup` y un botón «Reintentar».
- [ ] **Step 2: Correr** → FAIL; corregir cada archivo que aparezca.
- [ ] **Step 3: Implementar**: overlay de carga solo si la navegación pasa 300 ms, fondo `--bg` al 70 %; offline con lockup y reintentar; avisos de actualización con tokens. Correr `C:/Users/pmpel/.claude/skills/impeccable/scripts/impeccable detect --json src` y arreglar lo mecánico. Escribir `PRODUCT.md` (usuarios: equipo de alabanza; propósito; modelo «elegí quién sos»; familia Renuevo) y generar `DESIGN.md` con el agente `impeccable-documenter` a partir de lo construido.
- [ ] **Step 4: Correr** `npm test`, `npm run lint`, `npm run build`; recorrer todas las pantallas a 390 y 1440 contra el lienzo.
- [ ] **Step 5: Commit** `refactor: quitar estilos heredados, estados globales y DESIGN.md`.
