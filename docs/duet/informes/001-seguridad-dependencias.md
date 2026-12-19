# Informe 001 — Seguridad de dependencias: Next.js, next-pwa y Node

**Rama:** `duet/001-seguridad-dependencias` desde `main` (`235c9b0`). Hecho por Claude Duet el 2026-12-18/19 en una
computadora en la nube. **Estado: PENDIENTE DE REVISIÓN POR CLAUDE CODE.** No se mergeó a `main` ni se tocó Vercel,
Supabase ni producción.

## Resultado corto

- `npm audit` pasó de **33** vulnerabilidades (2 críticas, 13 altas) a **0**, tanto en total como con `--omit=dev`.
- `next` y `eslint-config-next` quedaron en **16.5.3** (fijas, sin `^`). `next-pwa` se quitó.
- **Node 26** quedó como versión final (`.nvmrc` = `26`, `engines` = `">=26 <27"`). Con Node 26.15.1 pasan `npm ci`,
  `npm test` (180/180), `npm run lint` y `npm run build`. No hizo falta volver a 24.
- Sin cambios en `src/`.

## Commits de la rama

| Commit | Mensaje |
| :- | :- |
| `0089a61` | `chore: quitar next-pwa sin uso` |
| `464e02e` | `fix(deps): next 16.5.3 por vulnerabilidad crítica` |
| `cdd4621` | `fix(deps): npm audit fix sin --force` |
| `1853104` | `chore: Node 26` |
| `9baa578` | `docs: Node 26 y service worker propio en operación` |
| (este) | `docs: informe de la tarea 001 de Duet` |

Todos llevan el trailer `Made-by: Claude Duet`.

## 1. `npm audit` antes (sobre `main`, con `npm ci`)

Total: **33** (1 baja, 17 moderadas, 13 altas, 2 críticas). Solo producción (`--omit=dev`): **23** (1 baja,
10 moderadas, 11 altas, 1 crítica).

Críticas y altas (total):

| Severidad | Paquete | Rango vulnerable | Origen / arreglo |
| :- | :- | :- | :- |
| crítica | `next` (directa) | `<= 16.4.4` | Varias RCE: Image Optimization con AVIF y SVG (GHSA-2xp9-vwfh-vxw4, GHSA-2464-fhr4-w9xw), `next/og` ImageResponse (GHSA-vcvr-r3jv-pc5j), `use cache` con typed arrays (GHSA-673q-mjm6-r5xr), servidores Windows (GHSA-p293-qw3h-jr36), más SSRF, bypass de proxy y DoS. Arreglo: next 16.5.3 |
| crítica | `cross-spawn` | `7.0.0 - 7.1.0` | Inyección de comandos en Windows (solo dev, vía ESLint). `npm audit fix` |
| alta | `postcss` | `<= 8.5.22` | Vía `next` y `@tailwindcss/postcss`. next 16.5.3 |
| alta | `sharp` | `<= 0.35.5-rc.1` | Vía `next` (libvips, libheif, librsvg). next 16.5.3 |
| alta | `workbox-build`, `rollup-plugin-terser`, `serialize-javascript` | — | Solo por `next-pwa`. Se van al quitarlo |
| alta | `ws`, `zod`, `nanoid`, `brace-expansion`, `browserslist`, `fast-uri`, `js-yaml`, `source-map-js` | — | Transitivas. `npm audit fix` |

La salida completa no se commitea; está resumida acá.

## 2. Quitar `next-pwa`

`grep -rn "next-pwa\|workbox" --exclude-dir=node_modules .` solo encontró `package.json` y los propios documentos de
Duet (la tarea y la tabla). Nada lo importa: `next.config.ts` no lo usa y el SW es `public/sw.js`, registrado por
`src/components/ServiceWorkerRegister.tsx`. Después de `npm uninstall next-pwa`: 21 vulnerabilidades (2 críticas,
9 altas).

## 3. Next.js 16.2.4 → 16.5.3

Elegí **16.5.3**, la `latest` de npm al 2026-12-19 y la que propone `npm audit`. Es la primera fuera del rango
`<= 16.4.4` de la crítica. `eslint-config-next` va a la misma versión. Peers de next 16.5.3: `react` `^19` (seguimos
en 19.2.4), Node `>=20.9.0`. Después de este paso: 17 vulnerabilidades (1 crítica: `cross-spawn`).

Leí las notas de [16.3](https://nextjs.org/blog/next-16-3), [16.4](https://nextjs.org/blog/next-16-4),
[16.5](https://nextjs.org/blog/next-16-5) y la
[versión de seguridad de noviembre](https://nextjs.org/blog/november-2026-security-release). Lo que importa acá:

- **`next.config.ts`**: ninguna nota cambia `headers()`, `images.remotePatterns` ni `allowedDevOrigins`. Lo comprobé
  con `next start` y la build de 16.5.3: `/sw.js` responde 200 con `Cache-Control: no-cache, no-store,
  must-revalidate`, `Content-Type: application/javascript; charset=utf-8` y `Service-Worker-Allowed: /`; `/` y
  `/offline` responden 200. `remotePatterns` y `allowedDevOrigins` no los pude probar en ejecución (las imágenes de
  YouTube o Supabase y el dev desde la LAN necesitan red y datos reales); el test `dev-origin-config` pasa.
- **`next dev` escribe un bloque en `AGENTS.md`** (16.3: "versioned docs for AI agents"). El repo hoy no tiene
  `AGENTS.md`; en local puede aparecer uno nuevo o modificado al correr `next dev`. Decidir si se commitea o se ignora.
- **Avisos de actualización (16.4)**: `experimental.agentUpgrade` vale `'security'` por defecto, así que `next dev` y
  `next build` pueden mostrar avisos cuando salga un parche de seguridad. Se apaga con `agentUpgrade: false`. No lo
  toqué.
- **Edge Runtime deprecado**: la build avisa `The Edge Runtime is deprecated` por `src/app/api/avatar/route.tsx`
  (`export const runtime = 'edge'`). No rompe nada hoy; no lo cambié porque la tarea pide no tocar `src/`. Para
  evaluar: pasar esa ruta a `nodejs`.
- **App Router**: los cambios grandes (Cache Components, Partial Prefetching, `ensureStatic`, `catchError`, root
  params, Go Route Handlers) son opcionales y la app no los activa. Por defecto cambia: caché en disco de Turbopack
  también en `next build` (16.3), recolector de basura de esa caché `turbopackGc` (16.5), menos pedidos de prefetch
  agrupados (16.3), nombres de clases de CSS Modules más cortos en producción (16.4) y SSR con streams nativos de
  Node (16.3). Nada de esto exigió cambios.
- **Seguridad de noviembre**: los avisos de `use cache` y Cache Components no aplican (la app no usa Cache Components);
  el de cookies en Edge (`GHSA-f3mh-rxg3-f5g2`) tampoco, porque `/api/avatar` no setea cookies.
- **La crítica que sí tocaba a esta app**: `/api/avatar` usa `ImageResponse` de `next/og`, afectado por la RCE
  GHSA-vcvr-r3jv-pc5j (`>=16.2.0 <16.3.6`). `main`, que es lo que se despliega, sigue en 16.2.4, así que conviene desplegar esta rama pronto.

## 4. `npm audit fix` (sin `--force`)

Solo cambió `package-lock.json`: transitivas dentro de sus rangos (`cross-spawn` 7.1.2, `ws` 8.23.4, `zod` 4.6.7,
`js-yaml` 4.3.3, `source-map-js` 1.3.0, `browserslist` 4.29.6, `typescript-eslint` 8.76.0, babel 7.29.x). Hay un salto
de major anidado y elegido por npm dentro del rango de su padre: `minimatch` 10 → 11 bajo
`@typescript-eslint/typescript-estree`. Resultado: **0 vulnerabilidades** (total y `--omit=dev`). No quedó nada sin
arreglar.

### Majors para evaluar (no se subieron)

| Paquete | Hoy | Última | Qué rompería |
| :- | :- | :- | :- |
| `typescript` | 5.9.3 | 7.1.2 | `typescript-eslint` 8.76.0 (vía `eslint-config-next` 16.5.3) pide `typescript >=4.8.4 <6.1.0`: el lint quedaría con peer inválido y puede fallar. Next 16.3+ soporta TS 7 para el chequeo de tipos de `next build`. Esperar a que `typescript-eslint` acepte TS 7 |
| `eslint` | 9.39.4 | 10.17.0 | `eslint-plugin-react` 7.37.5, `eslint-plugin-import` 2.32.0 y `eslint-plugin-jsx-a11y` 6.10.2 (vía `eslint-config-next`) solo declaran hasta `^9`. `typescript-eslint` y `react-hooks` ya aceptan 10 |
| `web-push` | 3.6.7 | 4.0.0 | Pasa a ESM puro (`"type": "module"`) con exportaciones con nombre y **sin export default**: `import webpush from 'web-push'` en `src/app/api/push/route.ts` deja de andar; hay que pasar a `import { setVapidDetails, sendNotification } from 'web-push'`. `@types/web-push` sigue en 3.6.4 (tipos de la v3) |
| `@types/node` | 20.19.39 | 26.6.12 | Debería ir con Node 26 (`^26`). No lo probé; puede mostrar errores de tipos nuevos en `next build` o en `src/app/api/*` |

Menores disponibles dentro del rango (no tocados, no son de seguridad): `@supabase/supabase-js` 2.120.1,
`tailwindcss`/`@tailwindcss/postcss` 4.3.5, `lucide-react` 1.94.0, `@types/react` 19.3.4. `react`/`react-dom`
están fijas en 19.2.4; la última es 19.3.1 (Next 16.4+ trae React 19.3 para el App Router).

## 5. Node 26

`.nvmrc` → `26`; `package.json` → `"engines": { "node": ">=26 <27" }`. Probado con **Node 26.15.1** (npm 11.21.3),
bajado del sitio oficial de nodejs.org con su suma SHA-256 verificada, solo en la computadora en la nube (con el sí de
Misael). Todo pasó, así que no se volvió a 24.

Para que lo tengas en cuenta:

- **npm 11 reescribe el lock** al regenerarlo: sumó la entrada `engines` en la raíz y registró las dependencias
  empaquetadas del paquete opcional `@tailwindcss/oxide-wasm32-wasi` (+67 líneas). Es normal.
- **npm 11 avisa de scripts de instalación no aprobados**: `unrs-resolver@1.11.1` (postinstall
  `napi-postinstall ... check`, vía `eslint-config-next`). No lo aprobé; lint y build pasan igual. Si se quiere
  silenciar: `npm install-scripts approve unrs-resolver`.
- **Aviso de Node 26 en la build**: `[DEP0205] DeprecationWarning: module.register() is deprecated`. Viene de una
  dependencia de la build (no de `src/`); no rompe nada.
- `npm test` **no corre con Node 22**: `--test-isolation=none` no existe ahí. Con 24 o 26, sí.
- **Vercel no se tocó**: la versión de Node del proyecto en Vercel la cambia Claude Code al desplegar. Con `engines`
  `>=26 <27`, Vercel debería tomar 26 si la ofrece; conviene confirmarlo antes del deploy.

## 6. Docs

- `docs/operations.md`: línea de Node 26 en «Verificación local» y frase en «Despliegue» de que el SW es propio
  (`public/sw.js`, `ServiceWorkerRegister`) y no hay plugin PWA.
- `README.md` y `docs/architecture.md` no mencionan next-pwa: no hubo que corregirlos.
- No actualicé la tabla de `docs/duet/README.md` (estado «Lista para lanzar»): la dejo para Claude Code.

## Salida de los comandos (Node 26.15.1)

`npm ci`:

```text
added 390 packages, and audited 391 packages in 12s
147 packages are looking for funding
found 0 vulnerabilities
npm warn install-scripts 1 package has install scripts not yet covered by allowScripts:
npm warn install-scripts   unrs-resolver@1.11.1 (postinstall: napi-postinstall unrs-resolver 1.11.1 check)
```

`npm test`:

```text
ℹ tests 180
ℹ suites 0
ℹ pass 180
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
```

`npm run lint`: sin errores ni avisos (salida vacía después de `> eslint`).

`npm run build` (variables de prueba: `NEXT_PUBLIC_SUPABASE_URL=https://ejemplo.supabase.co`, textos cualquiera para
las claves y claves VAPID generadas con `npx web-push generate-vapid-keys`; nada commiteado):

```text
▲ Next.js 16.5.3 (Turbopack)
✓ Compiled successfully in 3.1s
  Finished TypeScript in 3.1s ...
⚠ The Edge Runtime is deprecated. You can use the "nodejs" runtime instead.
⚠ Using edge runtime on a page currently disables static generation for that page
✓ Generating static pages using 3 workers (12/12) in 196ms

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

○  (Static)   prerendered as static content
ƒ  (Dynamic)  server-rendered on demand
```

`npm audit` y `npm audit --omit=dev`: `found 0 vulnerabilities`.

## Lo que no se pudo hacer o no estaba claro

- La tarea dice que `docs/operations.md` explica las variables de prueba para la build (URL tipo
  `https://ejemplo.supabase.co`, etc.), pero ese archivo no las trae. Usé las que describe la propia tarea.
- No probé la app en un navegador (en la nube no hay Chromium) ni con Supabase real: no se corrió
  `$renuevo-production-qa`, que de todas formas es contra producción y le toca a Claude Code después del deploy.
- No probé las imágenes remotas (`remotePatterns`) ni el dev desde la LAN (`allowedDevOrigins`) en ejecución.

## Para que Claude Code revise

1. Correr `npm ci`, `npm test`, `npm run lint` y `npm run build` con Node 26 en local.
2. Probar a mano el SW, la PWA instalada, las notificaciones push y `/api/avatar` (Edge) con datos reales.
3. Decidir sobre el `AGENTS.md` que escribe `next dev` y sobre el aviso de Edge Runtime.
4. Poner Node 26 en Vercel antes del deploy y confirmar que la build allá toma 26.
