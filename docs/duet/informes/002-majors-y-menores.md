# Informe 002 — web-push 4, @types/node 26 y menores al día

**Rama:** `duet/002-majors-y-menores` desde `main` (`57ba673`). Hecho por Claude Duet el 2026-12-19 en una computadora
en la nube, con Node 26.15.1 (npm 11.21.3). **Estado: PENDIENTE DE REVISIÓN POR CLAUDE CODE.** No se mergeó a `main`
ni se tocó Vercel, Supabase ni producción.

## Resultado corto

- **web-push 4.0.0** con importaciones con nombre en `src/app/api/push/route.ts`. La v4 no trae tipos, así que
  `@types/web-push` 3.6.4 se queda; `tsc` y `next build` tipan bien.
- **Test nuevo** `tests/push-route.test.mjs` (6 pruebas): lectura de fuente y **envío real** contra un servicio de push
  local, con el cuerpo descifrado y el JWT de VAPID verificado; 410 y 404 llegan como `WebPushError` con su
  `statusCode`.
- **`@types/node` 26.6.12** sin errores de tipos nuevos.
- **Menores al día** y **React 19.3.1 fija** (`react` y `react-dom`). Ningún ícono de `lucide-react` cambió de nombre.
- **TypeScript 7 y ESLint 10 no se subieron**: todavía los frena `eslint-config-next` 16.5.3 (detalle abajo).
- **`unrs-resolver` aprobado**: `npm ci` ya no avisa.
- `npm ci`, `npm test` (186/186), `npm run lint`, `npm run build` en verde. `npm audit`: 0 (total y `--omit=dev`).
- En `src/` solo cambió `src/app/api/push/route.ts` (3 líneas).

## Commits de la rama

| Commit | Mensaje |
| :- | :- |
| `fab2d28` | `fix(deps): web-push 4 con importaciones con nombre` |
| `0621bd1` | `test: envío real de avisos contra un servidor local` |
| `e25fc46` | `chore(deps): @types/node 26` |
| `8e8be7a` | `chore(deps): menores al día` |
| `0d0c1fe` | `chore(deps): aprobar el script de instalación de unrs-resolver` |
| (este) | `docs: informe de la tarea 002 de Duet` |

Todos llevan el trailer `Made-by: Claude Duet`.

## Versiones antes y después (las instaladas, según `package-lock.json`)

| Paquete | Antes (`main`) | Después | En `package.json` |
| :- | :- | :- | :- |
| `web-push` | 3.6.7 | 4.0.0 | `^4.0.0` |
| `@types/web-push` | 3.6.4 | 3.6.4 (se queda) | `^3.6.4` |
| `@types/node` | 20.19.39 | 26.6.12 | `^26.6.12` |
| `@supabase/supabase-js` | 2.105.3 | 2.120.1 | `^2.120.1` |
| `tailwindcss` | 4.2.4 | 4.3.5 | `^4.3.5` |
| `@tailwindcss/postcss` | 4.2.4 | 4.3.5 | `^4.3.5` |
| `lucide-react` | 1.14.0 | 1.94.0 | `^1.94.0` |
| `@types/react` | 19.2.14 | 19.3.4 | `^19.3.4` |
| `react` | 19.2.4 | 19.3.1 | `19.3.1` (fija) |
| `react-dom` | 19.2.4 | 19.3.1 | `19.3.1` (fija) |

Sin tocar: `next` y `eslint-config-next` 16.5.3, `typescript` 5.9.3, `eslint` 9.39.4, `@types/react-dom` 19.2.3 (la
tarea no lo nombra; hay 19.3.0, y la 19.2.3 acepta `@types/react` `^19.2.0`, así que no hubo conflicto).

npm escribió los rangos con el piso nuevo (`^4.3.5` en vez de `^4`, `^26.6.12` en vez de `^26`). Es lo normal de
`npm install`; si se prefieren los rangos cortos, se pueden dejar a mano sin cambiar el lock.

## 1. web-push 4

### Qué cambia

- El paquete pasa a ESM puro (`"type": "module"`, `main: src/index.js`). `src/index.js` exporta solo con nombre:
  `setVapidDetails`, `sendNotification`, `generateVAPIDKeys`, `generateRequestDetails`, `setGCMAPIKey`, `encrypt`,
  `getVapidHeaders`, `supportedContentEncodings` y `WebPushError`. **No hay export default**, así que
  `import webpush from 'web-push'` deja de andar.
- Las [notas de la v4.0.0](https://github.com/web-push-libs/web-push/releases) no marcan nada como "breaking"; listan
  la migración a ESM (#961), el paso a clases (#966), la CLI con `parseArgs` (#968), la quita de `mkdirp`/`del` (#946),
  dependencias transitivas al día (#999) y un aviso en el README contra sujetos VAPID en `localhost` (#988). No dicen
  nada del error ni de los tipos, así que eso lo saqué del código.
- `setVapidDetails` guarda las claves en una variable del módulo, no en `this`, así que se puede llamar suelta.
  `sendNotification` viene con `.bind`. Las dos funcionan importadas con nombre.
- La validación del sujeto VAPID es igual a la de la 3.6.7 (`https:` o `mailto:`; aviso si es `localhost`).
- `engines` de la v4: Node `>= 16`.

### Cómo es el error de `sendNotification`

Igual que en la v3: si el servicio de push responde fuera de 200–299, la promesa se rechaza con
`new WebPushError('Received unexpected response code', statusCode, headers, body, endpoint)`. Es una `class` que
extiende `Error`, con `name: 'WebPushError'` y los campos `statusCode`, `headers`, `body` y `endpoint`. En la v3 era
una función con `util.inherits` y los mismos campos. Los errores de red (conexión rechazada, timeout) llegan como el
`Error` de Node, sin `statusCode`, igual que antes.

Por eso **la limpieza de `route.ts` sigue andando sin cambios**: el `'statusCode' in err` y la comparación con 410/404
encuentran el mismo campo. El test lo comprueba con un 410 y un 404 reales.

### Tipos

La v4 no trae `.d.ts` ni campo `types`. Dejé `@types/web-push` 3.6.4: declara `setVapidDetails`, `sendNotification` y
`WebPushError` como exportaciones con nombre, que es justo lo que exporta la v4. `tsc --noEmit` y la parte de
TypeScript de `next build` pasan. Son los tipos de la v3, pero la superficie que usamos no cambió.

### Cambio en `route.ts`

```diff
-import webpush from 'web-push';
+import { sendNotification, setVapidDetails } from 'web-push';
 ...
-webpush.setVapidDetails(
+setVapidDetails(
 ...
-          await webpush.sendNotification(
+          await sendNotification(
```

Además de la build, levanté `next start` con valores de prueba y `DELETE /api/push` con `{}` respondió 400
`{"error":"Falta el endpoint"}`: el módulo de la ruta carga con la v4 y `setVapidDetails` acepta las claves al cargar.

## 2. Test de los avisos (`tests/push-route.test.mjs`)

Corre con `npm test` como los demás (`node --test`), sin paquetes nuevos: solo `node:*` y `web-push`.

**Lectura de fuente (3 pruebas):**

- `route.ts` no importa `web-push` por default ni como `* as`, y no queda ningún `webpush.`;
- importa `setVapidDetails` y `sendNotification` con nombre y los usa;
- conserva `'statusCode' in err`, la comparación `410 || 404`, el `toDelete.push(sub.endpoint)` y el borrado en
  `push_subscriptions`.

**Envío real (3 pruebas):**

- Un servidor HTTP local (`127.0.0.1`, puerto libre) hace de servicio de push y guarda cada pedido.
- Suscripción falsa: `p256dh` es la clave pública de un ECDH P-256 de `node:crypto`; `auth` son 16 bytes al azar.
- Claves VAPID de `generateVAPIDKeys()` y `setVapidDetails('mailto:equipo@example.com', …)`.
- **Endpoints `http://`**: la v4 siempre usa `https.request`, así que un `http://` solo no anda. Usé su opción `agent`
  (que exige un `https.Agent`) con una subclase que abre la conexión TCP sin TLS. Así no hacen falta certificados ni
  `openssl`, y el test anda igual en Windows.

Con respuesta 201 el test comprueba:

- un solo `POST` al path de la suscripción;
- `Content-Encoding: aes128gcm`, `Content-Type: application/octet-stream` y `TTL` > 0;
- que el cuerpo no viaja en claro y que, **descifrado con la clave privada del navegador falso** (RFC 8291 + RFC 8188
  con `hkdfSync` y AES-128-GCM de `node:crypto`), devuelve exactamente el payload;
- el header `Authorization: vapid t=<JWT>, k=<clave pública>`: `k` es la clave VAPID, el JWT es `ES256` con
  `aud` = origen del endpoint, `sub` = el `mailto:` y `exp` futuro, y **la firma se verifica** con la clave pública.

Con 410 y con 404 comprueba que la promesa se rechaza con `WebPushError`, que `'statusCode' in err` es verdadero, que
`statusCode` es el del servidor y que `endpoint` es el de la suscripción.

**Para ver que el test muerde:** con el `route.ts` de `main` (import por default), fallan las 2 pruebas de fuente que
corresponden y pasan las otras 4.

**Lo que no prueba:**

- No llama a la función `POST` de `route.ts`: necesita Supabase (`getSupabaseAdmin`) y Next. Que la ruta borre las
  suscripciones vencidas queda probado por partes: la forma del error con la v4 (envío real) y el código que lo usa
  (lectura de fuente).
- No prueba contra servicios de push reales (FCM, Mozilla, Apple) ni que el navegador muestre el aviso. Eso necesita
  un navegador y una suscripción real; en la nube no hay Chromium.
- No prueba el camino GCM (`setGCMAPIKey`), que la app no usa.

## 3. `@types/node` 26

`npm install -D @types/node@^26` dejó la 26.6.12. `tsc --noEmit` y `next build` no marcaron ningún error, así que no
hubo nada que arreglar ni volver a `^20`.

## 4. Menores

- `@supabase/supabase-js`, `tailwindcss`, `@tailwindcss/postcss`, `lucide-react` y `@types/react` a su última versión
  (tabla de arriba).
- **React:** `node_modules/next/package.json` no fija React; pide `react`/`react-dom` `^18.2.0 || ^19.0.0`. Lo que trae
  Next 16.5.3 adentro para el App Router (`next/dist/compiled/react`) es `19.3.0-canary-89d7b2b4-20261123`, un canary,
  no una versión publicada. Las 19.3.x estables en npm son 19.3.0 y 19.3.1, así que fijé las dos en **19.3.1**, la
  última. Si Claude Code prefiere 19.3.0, es cambiar el número en `package.json` y correr `npm install`.
- **lucide-react 1.14 → 1.94:** `src/` importa íconos de `lucide-react` en 21 archivos. `tsc` y la build no marcaron
  ningún import faltante, así que no hubo renombres que arreglar.

## 5. TypeScript 7 y ESLint 10 (no se subieron)

`npm view <paquete> peerDependencies` al 2026-12-19:

| Paquete (versión que usa `eslint-config-next` 16.5.3) | `eslint` | `typescript` |
| :- | :- | :- |
| `eslint-config-next` 16.5.3 (también el canary 16.6.0-canary.26) | `>=9.0.0` | `>=4.8.4 <6.1.0` |
| `typescript-eslint` 8.76.0 (también parser y plugin) | `^8.57.0 \|\| ^9.0.0 \|\| ^10.0.0` | `>=4.8.4 <6.1.0` |
| `eslint-plugin-react` 7.37.5 | hasta `^9.7` | — |
| `eslint-plugin-import` 2.32.0 | hasta `^9` | — |
| `eslint-plugin-jsx-a11y` 6.10.2 | hasta `^9` | — |
| `eslint-plugin-react-hooks` 7.1.1 | hasta `^10.0.0` | — |

**Para TypeScript 7 falta:** que `typescript-eslint` acepte TS 7 (hoy tope `<6.1.0`, también en su canary 8.76.1) y
que `eslint-config-next` suba su propio peer de `typescript`, que tiene el mismo tope.

**Para ESLint 10 falta:** que `eslint-plugin-react`, `eslint-plugin-import` y `eslint-plugin-jsx-a11y` declaren
ESLint 10 (las tres son las últimas publicadas y siguen en `^9`). `typescript-eslint` y `react-hooks` ya lo aceptan, y
`eslint-config-next` pide `>=9.0.0`, así que por su lado no frena.

Lo mismo que en el informe 001: no cambió nada desde entonces.

## 6. Script de instalación

`npm install-scripts approve unrs-resolver` escribió en `package.json`:

```json
"allowScripts": {
  "unrs-resolver@1.11.1": true
}
```

Queda fijado a la **1.11.1**. Si `eslint-config-next` pasa a otra versión de `unrs-resolver`, npm va a volver a avisar
y habrá que aprobarla de nuevo. Con esto `npm ci` ya no muestra el aviso (salida abajo).

## Salida de los comandos (Node 26.15.1, desde cero: sin `node_modules` ni `.next`)

`npm ci`:

```text
added 389 packages, and audited 396 packages in 13s

148 packages are looking for funding
  run `npm fund` for details

found 0 vulnerabilities
```

`npm test`:

```text
ℹ tests 186
ℹ suites 0
ℹ pass 186
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
```

(180 de antes + 6 nuevas de `push-route.test.mjs`.)

`npm run lint`: sin errores ni avisos (salida vacía después de `> eslint`).

`npm run build` (variables de prueba: `NEXT_PUBLIC_SUPABASE_URL=https://ejemplo.supabase.co`, textos cualquiera para
las claves de Supabase y YouTube, `VAPID_SUBJECT=mailto:equipo@example.com` y claves VAPID generadas con
`npx web-push generate-vapid-keys`; nada commiteado):

```text
▲ Next.js 16.5.3 (Turbopack)
✓ Compiled successfully in 3.8s
  Finished TypeScript in 4.9s ...
✓ Generating static pages using 3 workers (13/13) in 288ms

Route (app)
┌ ○ /
├ ○ /_not-found
├ ƒ /api/avatar
├ ƒ /api/push
├ ƒ /api/services
├ ƒ /api/youtube-search
├ ○ /canciones
├ ○ /home
├ ○ /manifest.json
├ ○ /metricas
├ ○ /offline
├ ○ /perfil
└ ƒ /service/[id]
```

Sin avisos: ya no aparecen el de Edge Runtime ni el `DEP0205` que salían en la 001.

`npm audit` y `npm audit --omit=dev`: `found 0 vulnerabilities`.

## Lo que no se pudo hacer o no estaba claro

- "La 19.3.x que trae Next 16.5.3": Next no fija una versión publicada (trae un canary adentro). Elegí la 19.3.1
  estable; está explicado arriba.
- No probé la app en un navegador (en la nube no hay Chromium): ni la suscripción real, ni que el aviso se vea, ni la
  PWA.
- No llamé a `POST /api/push` de punta a punta porque necesita Supabase.
- No actualicé la tabla de `docs/duet/README.md`; la dejo para Claude Code.

## Para que Claude Code revise

1. Correr `npm ci`, `npm test`, `npm run lint` y `npm run build` con Node 26 en local.
2. Probar en un navegador con datos reales que llega un aviso al cambiar un servicio, y que una suscripción vencida
   se borra de `push_subscriptions`.
3. Mirar la app por encima con React 19.3.1 y Tailwind 4.3.5 (no debería verse distinta; no lo pude comprobar).
4. Decidir si se dejan los rangos nuevos de `package.json` (`^4.3.5`, `^26.6.12`, …) o los cortos.
