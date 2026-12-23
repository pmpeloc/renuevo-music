# Acordes, vistas personales y tono sincronizado: plan

> Las Tareas 1 a 10 las programa Claude Duet, repartidas en `docs/duet/tareas/003` a `006`, con el circuito de `docs/duet/README.md`. Las
> revisiones y la Tarea 11 las hace Claude Code. Los pasos usan casillas (`- [ ]`).

**Goal:** que cada músico lea los acordes en Renuevo Music como le sirva, y que todos estén siempre en el mismo tono.

**Architecture:** los acordes se guardan como texto en `song_charts`. Funciones puras los interpretan, transponen y escriben. El tono vive en
`service_songs`; cada cambio sube un número de revisión y llega por Supabase Realtime, con relectura al reconectar y cada 20 s. La
vista es una sola página estática, `/tocar`, que también abre sin internet.

**Tech Stack:** el actual (Next.js 16, React 19, Supabase, Tailwind 4, `node --test`). Sin dependencias nuevas.

**Spec:** `docs/superpowers/specs/2026-12-22-acordes-y-tono-sincronizado-design.md`. Maqueta: `docs/duet/maquetas/vista-en-vivo.html` (vale por
tamaños, columnas y colores; su «Avanzar» sincronizado se descartó).

## Global Constraints

- Se sincronizan el tono y el orden de secciones de un servicio. Nunca la posición en la pantalla.
- Cifra Club: ningún pedido desde el código, el servidor ni un navegador automatizado. Solo lo que una persona manda desde la página que abrió.
- La Cuerda: 5 s entre consultas, identificándose, y se corta ante el primer rechazo. Nunca reemplaza un cifrado existente.
- «Quién soy» sale solo de `getActiveProfileId()` y el cliente solo de `src/lib/supabase.ts`: después se cambian por el ingreso con Google. Ningún dato personal nuevo.
- Ninguna letra ni cifrado de terceros en el repo, tampoco en tests: usar la letra inventada de la maqueta.
- Un acorde que no se reconoce se muestra tal cual y se marca. Nunca se borra ni se adivina.
- Celular desde 360 px, vertical y acostado, y compu. Botones de 44 px, teclado, contraste AA, `prefers-reduced-motion`.
- Voseo. Colores y tipografías de `globals.css`. Reutilizar `Sheet`, `Button`, `IconButton`, `KeyPicker`, `EmptyState`.
- `src/lib/*` nuevo sin React ni Supabase, con import relativo y extensión `.ts`, para probarlo con `node --test`.
- Las migraciones solo agregan. Duet no las aplica.

## Review Focus

1. **Sale una versión nueva mientras tocan:** `/tocar` no se recarga sola; se actualiza al salir. (Tarea 10)
2. **Conexión colgada, sin aviso de corte:** en 25 s como máximo dice que no hay conexión. (Tarea 9)
3. **Cifrado pegado que ya usa capo** (suena en A, escrito en G): el tono original es el de los acordes escritos, G. (Tarea 2)
4. **Avisos que llegan desordenados o cruzados con una relectura:** queda la revisión más alta. (Tarea 9)
5. **La misma canción dos veces en la lista, con distinto tono:** cada una conserva el suyo. (Tarea 9)

---

## Bloque A: motor y datos (Duet 003)

### Tarea 1: Acordes y transposición

**Files:** crear `src/lib/chords.ts`, `tests/chords.test.mjs`.

**Produces:**

```ts
type Notation = 'american' | 'latin' | 'degrees';
type Chord = { root: number; quality: string; bass: number | null }; // 0 = C … 11 = B
parseChord(text: string): Chord | null          // acepta americano y Do-Re-Mi
interval(from: MusicalKey, to: MusicalKey): number // 0 a 11
shiftKey(key: MusicalKey, semitones: number): MusicalKey
isMinor(key: MusicalKey): boolean
renderChord(text: string, o: { original: MusicalKey; sounding: MusicalKey; capo: number; notation: Notation }): string
displayKey(serviceKey: MusicalKey | null, original: MusicalKey): { key: MusicalKey; status: 'ok' | 'unset' | 'mode-mismatch' }
```

- [ ] Tests primero, en `chords.test.mjs`:

```js
const r = (t, original, sounding, capo = 0, notation = 'american') => renderChord(t, { original, sounding, capo, notation });
assert.equal(r('G', 'G', 'A'), 'A');
assert.equal(r('D/F#', 'D', 'C'), 'C/E');
assert.equal(r('G', 'G', 'G', 2), 'F');        // suena en G, capo 2
assert.equal(r('G', 'G', 'A', 2), 'G');        // sube a A, mismo capo
assert.equal(r('E/G#', 'C', 'C'), 'E/G#');     // el bajo se escribe según su acorde
assert.equal(r('Bb', 'C', 'C'), 'Bb');         // bVII, no A#
assert.equal(r('C', 'G', 'Eb'), 'Ab');
assert.equal(r('F#m7(b5)', 'G', 'A'), 'G#m7(b5)');
assert.equal(r('C7M', 'C', 'D', 0, 'latin'), 'Re7M');
assert.equal(r('Solm', 'Gm', 'Am'), 'Am');
assert.equal(r('Em', 'G', 'A', 3, 'degrees'), 'vi'); // el capo no cambia los grados
assert.equal(r('F', 'G', 'G', 0, 'degrees'), 'bVII');
assert.equal(r('G', 'Am', 'Bm', 0, 'degrees'), 'VII');
assert.equal(r('(riff)', 'G', 'A'), '(riff)');
assert.deepEqual(displayKey(null, 'C'), { key: 'C', status: 'unset' });
assert.deepEqual(displayKey('Am', 'C'), { key: 'C', status: 'mode-mismatch' });
for (const word of ['Amor', 'Dios', 'Es', 'Cada', 'Gloria', 'Fe']) assert.equal(parseChord(word), null);
```

  Más un recorrido de los 24 tonos: ir a cada tono y volver da la misma altura en raíz y bajo, con capo de 0 a 11, y ningún nombre sale con `E#`,
  `B#`, `Cb`, `Fb` ni doble alteración.
- [ ] Implementar. Para escribir una nota: letra de la tónica + pasos por semitono `[0,0,1,2,2,3,3,4,5,5,6,6]` (en menor, el semitono 1 usa paso 1) y
  la alteración que corresponda; si queda una de las prohibidas, usar su equivalente simple. El bajo se escribe igual, desde la raíz de su acorde.
  Grados en mayor: `I #I II bIII III IV #IV V bVI VI bVII VII`; en menor: `I bII II III #III IV #IV V VI #VI VII #VII`; minúscula si el acorde es menor o
  disminuido, sin repetir la `m`. `quality` se conserva como vino.
- [ ] `npm test` en verde y commit: `feat: transposición de acordes con capo y tres notaciones`.

### Tarea 2: Formato de los acordes y pegado

**Files:** crear `src/lib/chart.ts`, `src/lib/chartImport.ts`, `tests/chart.test.mjs`, `tests/chart-import.test.mjs`.

**Produces:**

```ts
type Segment = { chord: string | null; text: string };
type Section = { id: string; title: string; lines: Segment[][] }; // id corto y único: In, V1, P, C, C2, Pu, F
type Chart = { sections: Section[]; route: string[] };
type ChartIssue = { line: number; text: string; reason: string };
parseChart(body: string): { chart: Chart; issues: ChartIssue[] }
serializeChart(chart: Chart): string
wordGroups(line: Segment[]): Segment[][]        // lo que no se puede separar al pasar de renglón
importChart(text: string): { body: string; suggestedKey: MusicalKey | null; issues: ChartIssue[] }
```

Formato de `body`: `{Coro}` abre una sección, `[G]letra` ubica el acorde, y `{orden: V1 P C V2 C}` es el recorrido. Sin `{orden}`, vale el orden escrito.

- [ ] Tests de `chart`: `serializeChart(parseChart(x).chart)` conserva `x`; un id desconocido en `{orden}` queda en `issues` y se saltea; texto antes de la primera
  sección va a una llamada «Canción»; un cuerpo vacío no falla; `wordGroups` de `[D]ma[A]ñana azul` deja `ma` y `ñana` juntos y `azul` aparte.
- [ ] Tests de `importChart`, con letra inventada:
  - acordes sobre letra: `"D           A\nLuz de mi camino"` → `[D]Luz de mi ca[A]mino`; un acorde más allá del final agrega espacios; `\r\n`, tabulaciones y
    espacios duros se normalizan;
  - renglón solo de acordes → renglón instrumental; ChordPro entra igual; renglones Do-Re-Mi se guardan en americano;
  - «A mi Dios» y «La, la, la» son letra: un renglón es de acordes solo si **todas** sus palabras lo son (se aceptan `|`, `-`, `(2x)`, `x2`);
  - títulos `[Coro]`, `Coro:`, `CORO`, `Refrão`, `Estribillo`, `Estrofa 2`, `Verso 2`, `Pré-Refrão`, `Puente`, `Ponte`, `Intro`, `Final`;
  - un segundo «Coro» vacío o igual solo suma al recorrido; si es distinto, crea «Coro 2»;
  - tablaturas (`e|--0--2--|`) se descartan y quedan en `issues`;
  - `Tom: G` y `Tono: G` dan el tono; con capo (`Capotraste na 2ª casa`, `Capo 2`, «forma dos acordes no tom de G») manda el de los acordes escritos y se avisa;
  - sin dato, propone el tono con más acordes diatónicos y desempata con el primero y el último; sin acordes, `null`.
- [ ] Implementar, `npm test` y commit: `feat: formato de acordes y lectura de texto pegado`.

### Tarea 3: Base de datos y tipos

**Files:** crear `supabase/migrations/20261223000000_song_charts.sql`, `tests/song-charts-migration.test.mjs`; modificar `src/types/index.ts`,
`docs/architecture.md`.

**Produces:** tipos `SongChart`, `SongChartVersion`, `ProfileSongCapo`; `ServiceSong` suma `key_changed_by`, `key_changed_at`, `previous_key`, `route: string | null`,
`rev: number`.

- [ ] `song_charts`: `song_id` clave con borrado en cascada, `body`, `original_key`, `source` (`cifraclub`, `lacuerda` o `manual`), `source_url`,
  `reviewed boolean` (en `false` de entrada), `version int` desde 1, `updated_by` (perfil, `on delete set null`),
  `updated_at`. Un trigger antes de actualizar sube `version`, pone la fecha y copia la fila vieja a `song_chart_versions`, dejando las últimas 10.
- [ ] `profile_song_capo`: clave `(profile_id, song_id)`, `capo` entre 0 y 11, borrado en cascada.
- [ ] `service_songs`: columnas nuevas, `rev bigint not null default 0`. Un trigger antes de actualizar hace `rev + 1` siempre y, si cambió `key`, guarda
  `previous_key` y `key_changed_at = clock_timestamp()`.
- [ ] `change_service_song_key(p_id uuid, p_key text, p_profile uuid, p_expected_rev bigint default null) returns setof service_songs`: en una sola sentencia
  bloquea la fila, cambia el tono, anota quién y mueve `starts_in` el mismo intervalo si había tono anterior. Con `p_expected_rev` distinto del actual no
  cambia nada y no devuelve filas (lo usa «Deshacer»). Rechaza un tono fuera de `MUSICAL_KEYS`.
- [ ] RLS y permisos iguales a las tablas actuales (`allow_all`), con el comentario de que se cierran junto con el ingreso con Google. Sumar `song_charts` a
  `supabase_realtime`.
- [ ] Test de lectura del archivo: solo agrega (sin `drop table`, `drop column` ni `delete` sobre tablas existentes) y tiene los triggers y permisos. Commit:
  `feat: tablas de acordes, capo y revisión del tono`.

---

## Bloque B: cargar y ver (Duet 004)

### Tarea 4: Pantalla para cargar y editar

**Files:** crear `src/app/acordes/page.tsx`, `src/components/chart/{ChartEditor,ChartPreview,ChartLine,VersionsSheet}.tsx`, `src/lib/chartSources.ts`,
`src/lib/chartStore.ts`, `tests/chart-editor.test.mjs`; modificar `SongRow.tsx`, `CatalogRow.tsx`, las consultas de `service/[id]/page.tsx` y `canciones/page.tsx`.

**Produces:** `searchLinks(title, artist): { label: string; url: string }[]` ·
`loadChart(songId): Promise<SongChart | null>` · `saveChart(chart, expectedVersion: number | null): Promise<'saved' | 'conflict' | 'error'>` ·
`<ChartLine line original sounding capo notation content>`, con `content: 'both' | 'chords' | 'lyrics'`

- [ ] Ruta `/acordes?cancion=<id>`. Arriba, «Buscar en Cifra Club» y «Buscar en La Cuerda», en ese orden y en otra pestaña. Dentro de `chartSources.ts`, las dos
  direcciones son búsquedas de Google con `site:cifraclub.com` y `site:lacuerda.net`.
- [ ] Al pegar en el editor, si el texto no tiene el formato propio, pasa por `importChart` y se propone el tono. Los avisos se ven al lado de su renglón. Vista previa
  al costado en compu y en pestaña en celular. Tono original obligatorio para guardar.
- [ ] Secciones: subir, bajar, duplicar en el recorrido y quitar del recorrido, además de poder editarlo como texto.
- [ ] Guardar compara `version`. Si otro guardó antes: «Caro guardó cambios mientras editabas» con «Ver los suyos» y «Guardar los míos igual»; nada se pierde.
  «Versiones anteriores» muestra quién y cuándo, y «Volver a esta» guarda una versión nueva. Salir con cambios pide confirmar.
- [ ] En las filas: «Tocar» si hay acordes, «Agregar acordes» si no. Lo que hoy hace tocar la fila no cambia.
- [ ] Tests de `chartSources`, de la decisión importar/no importar y del conflicto con un cliente simulado. Commit: `feat: cargar y editar acordes`.

### Tarea 5: Vista para tocar

**Files:** crear `src/app/tocar/page.tsx`, `src/components/play/{PlayScreen,PlayHeader,RouteBar,ListView,FullView,ViewSheet}.tsx`,
`src/hooks/{useWakeLock,useAutoScroll}.ts`, `src/lib/{viewPrefs,fitText}.ts`, `tests/{view-prefs,fit-text}.test.mjs`.

**Produces:** `/tocar?servicio=<id>&item=<service_song_id>` o `/tocar?cancion=<id>` ·
`type ViewPrefs = { layout: 'list' | 'full' | null; listSize: number; fullSize: number | null; content: 'both' | 'chords' | 'lyrics'; notation: Notation; speed: number }` ·
`bestFit(o: { columns: number[]; min: number; max: number; fits(columns: number, size: number): boolean }): { columns: number; size: number } | null`

- [ ] `manifest.json` pasa de `orientation: 'portrait'` a `'any'`: hoy la app instalada no gira. Las demás pantallas siguen andando acostadas.
- [ ] Página estática, sin `AppShell` ni `useActiveProfile` (redirige a `/` cuando falla la red): el perfil sale de `getActiveProfileId()`; sin perfil, va a `/`.
- [ ] Encabezado: volver, título, «Suena en G», «Capo 2» si hay, y vista. «Comienza en» es el acorde con el que arranca: se escribe con `renderChord`, tomando como
  original el tono del servicio. Debajo, el recorrido; tocar una sección lleva a ella. Las repetidas se muestran una vez.
- [ ] **Lista**, de entrada por debajo de 1024 px: 18 px, de 12 a 40. **Entera**, de entrada desde 1024 px: `bestFit` con 1 a 2 columnas en vertical y 1 a 4 en
  horizontal, de 11 a 30 px, sin renglones partidos. Si da `null` o el músico agranda: páginas, con «1 de 3». Recalcula al girar y al cambiar tono, notación o contenido.
- [ ] Si un renglón no entra ni solo, pasa de línea entre `wordGroups`, con cada acorde sobre su sílaba. Nunca hay desplazamiento lateral.
- [ ] Tocar la mitad inferior del texto baja 85 % de la pantalla o pasa de página; la superior vuelve. Desplazamiento automático en Lista, velocidad 1 a 10, y se
  pausa al tocar la pantalla.
- [ ] Anterior y siguiente de la lista con `history.replaceState`, sin volver a cargar. Mismo orden que se ve en el servicio. Canción sin acordes: título, tono y «Agregar acordes».
- [ ] Capo de 0 a 11 en la hoja de vista, siempre con «Capo 2: tocás en F, suena en G». Se guarda primero en el dispositivo y después en `profile_song_capo`; lo que
  no se pudo subir se reintenta al volver a abrir.
- [ ] `useWakeLock` lo vuelve a pedir al volver a la app; si el navegador no lo tiene, no falla. Preferencias en `localStorage`, clave `renuevo:vista`; datos dañados
  vuelven a los valores de entrada.
- [ ] Tests de `bestFit` (elige la letra más grande y, a igual letra, menos columnas; `null` si no entra) y de `viewPrefs`. Commit: `feat: vista para tocar`.

### Tarea 6: Orden de secciones para un servicio

**Files:** crear `src/components/play/RouteSheet.tsx`, `src/lib/route.ts`, `tests/route.test.mjs`; modificar `RouteBar.tsx`.

**Produces:** `resolveRoute(chart: Chart, override: string | null): string[]`

- [ ] «Cambiar el orden solo para este servicio»: mover, repetir, quitar y «Volver al habitual» (`route = null`). No aparece al abrir desde el catálogo.
- [ ] Test: ids que ya no existen se saltean; si no queda ninguno, vale el habitual. Commit: `feat: orden de secciones por servicio`.

---

## Bloque C: de dónde salen los acordes (Duet 005)

### Tarea 7: La Cuerda automática

**Files:** crear `src/lib/lacuerda.ts`, `src/app/api/lacuerda/route.ts`, `src/components/chart/LaCuerdaPicker.tsx`, `scripts/importar-lacuerda.mjs`,
`tests/lacuerda.test.mjs`, `tests/lacuerda-route.test.mjs`; modificar `src/app/acordes/page.tsx`.

**Produces:**

```ts
artistSlug(artist: string): string                                   // «Jesús Adrián Romero» → jesus_adrian_romero
parseArtistIndex(html: string): { slug: string; title: string }[]
matchSong(title: string, index: { slug: string; title: string }[]): { slug: string; exact: boolean } | null
parseVersions(html: string): number[]                                // en el orden de la página
versionUrl(artist: string, song: string, version: number): string
parseVersion(html: string): string | null                            // texto listo para importChart
```

- [ ] Estructura vista el 22/12: el artista está en `https://acordes.lacuerda.net/<artista>/`, con `<li><a href="<cancion>">Título <em>acordes</em></A></li>`. La página
  `/<artista>/<cancion>` **solo trae adelantos** de cada versión; el cifrado completo está en `<cancion>.shtml` (versión 1) y `<cancion>-N.shtml`. Los acordes vienen en
  `<pre>` como `<A>D</A>`. No se bajó ninguna página `.shtml`: confirmar su forma con una sola antes de escribir `parseVersion`. Tests con HTML armado y letra inventada.
- [ ] `matchSong` ignora tildes, mayúsculas, signos y lo que va entre paréntesis. Con más de un artista en el campo, prueba cada uno. Una coincidencia parcial va con
  `exact: false`; ante la duda, `null`. Nunca elige por parecido de letra.
- [ ] Ruta `GET /api/lacuerda?titulo=&artista=`: solo arma direcciones de `acordes.lacuerda.net` a partir de slugs `[a-z0-9_]+`. Se identifica como
  `RenuevoMusic/1.0`, deja 5 s entre consultas, guarda los índices 7 días y las páginas 1 día, corta a los 25 s y, con 403 o 429, no insiste: «No pudimos leer La
  Cuerda ahora».
- [ ] En `/acordes` de una canción sin acordes, busca sola y muestra las versiones con vista previa. Elegir una la guarda con `source = 'lacuerda'` y `reviewed = false`.
- [ ] `scripts/importar-lacuerda.mjs`: por defecto solo informa; con `--guardar`, escribe. Agrupa por artista, respeta los 5 s, se puede retomar y corta al primer 403
  o 429. Usa la primera versión de la página que tenga acordes. Guarda solo con `insert`: si la canción ya tiene acordes, la saltea. El informe (encontradas, dudosas y
  faltantes) va a la ruta de `--informe`, fuera del repo, sin letras. Las dudosas no se guardan. Tampoco las que tienen un aviso «Parece un renglón de acordes»:
  esos acordes quedaron como letra y no cambiarían de tono. Van a la lista para revisar a mano.
- [ ] Commit: `feat: acordes de La Cuerda como respaldo`.

### Tarea 8: Enviar desde Cifra Club y «Completar acordes»

**Files:** crear `src/app/completar/page.tsx`, `src/app/recibir/page.tsx`, `src/lib/bookmarklet.ts`, `src/lib/incoming.ts`, `tests/{bookmarklet,incoming}.test.mjs`;
modificar `src/app/manifest.json/route.ts`, `public/sw.js`, `src/app/canciones/page.tsx`.

**Produces:** `bookmarkletCode(origin: string): string` ·
`readIncoming(raw: { text: string; url: string | null; title: string | null }): { text: string; source: 'cifraclub' | 'manual'; sourceUrl: string | null; title: string | null }` ·
`decideIncoming(expected: Song | null, current: SongChart | null, incomingTitle: string | null): 'save' | 'confirm' | 'choose-song'`

- [ ] `/completar`: primero las más usadas sin cifrado de Cifra Club ni revisado; estado de cada una («Falta», «Sin revisar», «Lista»), avance «34 de 211» y buscador. Tocar
  una guarda en `localStorage` cuál se espera, por 30 minutos, y abre la búsqueda en Cifra Club. Se entra desde Canciones.
- [ ] Botón para favoritos, con su explicación en tres pasos. Al tocarlo en la página abierta, toma el `<pre>` más largo, los renglones visibles con «Tom», «Tono» o
  «Capo», el título y la dirección, y abre `/recibir#…`. El contenido va después del `#`, así no llega a ningún servidor. No lee nada más, no recorre otras páginas y
  no hace pedidos. React bloquea `javascript:` en `href`: se pone con `setAttribute` desde un `ref`.
- [ ] Android: `share_target` por POST a `/recibir`. El service worker guarda el texto en una caché propia y redirige a `/recibir`, que lo lee una vez y lo borra. La parte de
  avisos push no se toca.
- [ ] `/recibir`: pasa el texto por `importChart`. `save` si se esperaba esa canción, el título coincide y lo que hay es de La Cuerda sin revisar o nada; guarda, dice «Listo:
  Exáltate» y ofrece la siguiente. `confirm` si ya hay uno revisado, propio o de Cifra Club, o si el título no coincide. `choose-song` si no se esperaba ninguna. Un texto
  sin acordes o de más de 100 KB se rechaza con el motivo. Todo se muestra como texto, nunca como HTML.
- [ ] En `/acordes` y `/tocar`: «Sin revisar» visible y botón «Está bien» que lo marca revisado. Editar y guardar también.
- [ ] Commit: `feat: enviar acordes desde Cifra Club y completar el catálogo`.

---

## Bloque D: tono en vivo y sin internet (Duet 006)

### Tarea 9: Tono sincronizado

> `key_changed_by` no tiene clave foránea (rompería `profile:profiles(*)`): el nombre se busca entre los perfiles cargados y, si no está,
> el aviso va sin nombre.

**Files:** crear `src/lib/liveSongs.ts`, `src/hooks/useLiveService.ts`, `src/components/play/{KeySheet,KeyNotice,ConnectionBar}.tsx`, `tests/live-songs.test.mjs`;
modificar `PlayScreen.tsx`, `AddSongModal.tsx`, `KeyPicker.tsx`.

**Produces:**

```ts
type LiveState = 'confirming' | 'live' | 'offline';
mergeSongs(current: ServiceSong[], incoming: ServiceSong[], full: boolean): ServiceSong[] // full: la lista completa; quita las que faltan
keyChanges(before: ServiceSong[], after: ServiceSong[]): { id: string; key: MusicalKey; by: string | null }[]
useLiveService(serviceId): { songs: ServiceSong[]; state: LiveState; changeKey(id, key): Promise<boolean>; undo(id): Promise<boolean> }
```

- [ ] Tests primero: una revisión menor o igual no pisa; una mayor sí; `song` y `profile` anidados se conservan cuando el aviso no los trae; una relectura vieja que
  llega después de un aviso nuevo no vuelve atrás; la misma canción dos veces cambia solo en la fila tocada; `keyChanges` no avisa en la primera carga.
- [ ] Con `UPDATE` se aplica la fila del aviso, sin recargar todo; con `INSERT` o `DELETE` se vuelve a leer. También se escucha `song_charts` de las canciones abiertas.
- [ ] Estados: suscripto → relectura → `live`. `online`, volver a la app o reconectar → `confirming` y relectura. Cada 20 s con la app a la vista, relectura con tope de
  5 s; si falla, `offline`. También con error del canal o evento `offline`. En `confirming`, el tono se ve con «Comprobando el tono…».
- [ ] Barra en `offline`: «Sin conexión, el tono puede haber cambiado». Cambiar el tono queda deshabilitado, con ese motivo a la vista.
- [ ] Cambiar: tocar «Suena en G» → `KeyPicker` limitado al modo del original → «Cambiar a A para todos». Usa la función SQL. A todos: «Ahora en A · lo cambió Caro»,
  grande, 10 s, sin tapar la letra, con `aria-live`. «Deshacer» usa la revisión recibida; si alguien lo cambió después: «Ya lo cambiaron de nuevo».
- [ ] Avisos especiales: «Tono sin definir» y, con otro modo, «La lista dice Am y los acordes están en C. Revisalo.»
- [ ] `AddSongModal` manda `key_changed_by` cuando cambia el tono. Abrir desde el catálogo no se suscribe a nada.
- [ ] Commit: `feat: tono sincronizado para todo el equipo`.

### Tarea 10: Sin internet y sin recargas en pleno servicio

**Files:** crear `src/lib/serviceCache.ts`, `tests/{service-cache,service-worker}.test.mjs`; modificar `public/sw.js`, `ServiceWorkerRegister.tsx`,
`service/[id]/page.tsx`, `PlayScreen.tsx`, `docs/architecture.md`.

**Produces:** `saveSnapshot(serviceId, snapshot)`, `readSnapshot(serviceId): Snapshot | null`; se guardan los últimos 8 servicios. Si el espacio se llena, se borra el más viejo.

- [ ] Abrir un servicio, o `/tocar`, guarda canciones, acordes, nombres y capos. Sin red, `/tocar` abre desde ahí en `offline`.
- [ ] `sw.js`, caché `renuevo-v4`: guarda `/tocar` y los archivos `/_next/static/` que nombra su HTML, al instalar y cuando la pantalla del servicio se lo pide. Una
  navegación a `/tocar` sin red responde con esa copia, sin mirar los parámetros. Las respuestas `_rsc` nunca se mezclan con el HTML. `/tocar` no usa imports dinámicos.
- [ ] `ServiceWorkerRegister`: en `/tocar`, `SW_UPDATED` no recarga, tampoco al volver a la app; recarga al salir de esa pantalla.
- [ ] Tests ejecutando `sw.js` con `node:vm` y cachés simuladas: navegación sin red, `_rsc` separado, caché vieja borrada. Commit: `feat: acordes sin internet`.

---

## Tarea 11: Revisión y puesta en marcha (Claude Code)

- [ ] Al llegar cada rama: informe, diff, tests, lint, build y prueba con navegador de lo tocado, a 360 px, acostado y en compu.
- [ ] Antes de publicar el bloque B: respaldo y migración en producción, con el OK de Misael. Probar los triggers y la función en una transacción que se deshace.
- [ ] Publicar **B** (acordes y vistas), **C** (fuentes) y **D** (tono en vivo), cada uno con su mensaje de prueba para el equipo.
- [ ] Con C publicado: correr la carga de La Cuerda sin guardar, revisar diez a mano, y recién ahí guardar. Pasarle a Misael la lista de faltantes y dudosas.
- [ ] Probar con Misael el botón en cinco canciones de Cifra Club: no se pudo ver la página por dentro, así que puede necesitar un ajuste. Probar Compartir en Android.
- [ ] Con tres dispositivos: 20 cambios de tono, dos a la vez, modo avión y vuelta. Anotar la demora medida.
- [ ] Actualizar la tabla de Duet y dejar anotadas la entrega 2 (letras y lista en Presenter) y la 3 (diagramas).
