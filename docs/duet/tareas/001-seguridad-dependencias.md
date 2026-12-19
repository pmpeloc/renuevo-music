# Tarea 001 — Seguridad de dependencias: Next.js, next-pwa y Node

**Repo:** `pmpeloc/renuevo-music`. Rama `duet/001-seguridad-dependencias` desde `main`.
**Tamaño:** chica a mediana. Solo dependencias y configuración, sin cambios de pantallas. Todo se prueba en local, con
los tests (`node --test`), el lint y la build.

## Contexto

El 2026-11-07, `npm audit` daba 28 vulnerabilidades: 1 crítica y 13 altas. Se postergó hasta terminar el rediseño, que
ya está en producción. Lo que se encontró ese día (**los números van a ser otros: volvé a medir**):

- `next` 16.2.4 tiene una vulnerabilidad crítica (también arrastra `postcss` y `sharp`). Se arregla subiendo a la última 16.x.
- `next-pwa` (^5.6.0) **no se usa**: no está en `next.config.ts` y el service worker es propio (`public/sw.js`).
  Arrastra unas 9 vulnerabilidades de workbox y rollup.
- `eslint-config-next` y typescript-eslint tienen vulnerabilidades moderadas, solo en dev.
- Node: local 24.16.0 (`.nvmrc`). La LTS actual es la 26.

## Qué hacer

1. **Medir antes.** Corré `npm ci` y `npm audit`, y pegá el resumen (cuántas hay por severidad y cuáles son críticas o
   altas) en el informe.
2. **Quitar `next-pwa`.** Antes, confirmá con `grep -rn "next-pwa\|workbox" --exclude-dir=node_modules .` que nada lo
   importa. `npm uninstall next-pwa`.
3. **Next.js:** subí `next` y `eslint-config-next` a la **misma** versión 16.x más nueva (versión fija, sin `^`, como
   están hoy). Leé las notas de versión entre 16.2.4 y esa versión y anotá en el informe todo lo que pueda tocar a
   `next.config.ts` (headers de `/sw.js`, `images.remotePatterns`, `allowedDevOrigins`) o al App Router.
4. **`npm audit fix`** (**sin `--force`**). Lo que quede, anotalo en el informe con el motivo (major con cambios
   incompatibles, sin arreglo, etc.). No subas majors de otras librerías en esta tarea (TypeScript 7, ESLint 10,
   web-push 4, @types/node 26): listalas en el informe como «para evaluar», con lo que rompería cada una.
5. **Node 26:** `.nvmrc` pasa a `26` y `package.json` suma `"engines": { "node": ">=26 <27" }`. Si con Node 26 algo
   no instala, no compila o un test falla y no se arregla limpio, **volvé a 24** (`.nvmrc` y `engines` `">=24 <25"`) y
   explicalo en el informe. **No toques Vercel**: la versión de Node del proyecto la cambia Claude Code al desplegar.
6. **Docs:** en `docs/operations.md`, la versión de Node y una línea de que el SW es propio y no hay plugin PWA. Si
   `docs/architecture.md` o `README.md` mencionan next-pwa, corregilos.

## Criterios

- `npm ci`, `npm test`, `npm run lint` y `npm run build` en verde con la versión final de Node. Pegá en el informe el
  resumen de cada uno (en `build`, las últimas líneas con la tabla de rutas). La build necesita variables de entorno:
  usá valores de prueba (ver `docs/operations.md`: URL tipo `https://ejemplo.supabase.co`, cualquier texto como clave
  anónima y claves VAPID generadas con `npx web-push generate-vapid-keys`), **nunca secretos reales**, y no las
  commitees.
- `npm audit`: cero críticas y cero altas en dependencias de producción (`npm audit --omit=dev`). Si alguna no se
  puede, el informe dice cuál y por qué.
- `package-lock.json` regenerado y commiteado. Sin cambios en `src/` salvo que una versión nueva lo exija (si pasa,
  explicalo en el informe).
- Un commit por paso (por ejemplo `chore: quitar next-pwa sin uso`, `fix(deps): next 16.x.y por vulnerabilidad crítica`,
  `chore: Node 26`).

## Informe

`docs/duet/informes/001-seguridad-dependencias.md`: commits de la rama, el `npm audit` de antes y de después, la versión
de Next elegida con los cambios de las notas que importan, lo que quedó sin arreglar y por qué, las majors para evaluar
y la salida de cada comando.
