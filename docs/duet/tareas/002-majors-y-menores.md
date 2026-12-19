# Tarea 002 — web-push 4, @types/node 26 y menores al día

**Repo:** `pmpeloc/renuevo-music`. Rama `duet/002-majors-y-menores` desde `main`.
**Tamaño:** chica a mediana. Dependencias y un solo archivo de código (`src/app/api/push/route.ts`), con su test.
Sale del informe de la tarea 001 (`docs/duet/informes/001-seguridad-dependencias.md`, «Majors para evaluar»): leelo
antes de empezar.

## Contexto

Los avisos push son lo más delicado de esta tarea. Avisan al equipo cuando cambia un servicio, y si se rompen, nadie se
entera. `src/app/api/push/route.ts` hoy:

- importa `webpush` por default (`import webpush from 'web-push'`), que en la v4 deja de existir;
- llama a `setVapidDetails` al cargar el módulo y a `sendNotification` por cada suscripción;
- borra de `push_subscriptions` las suscripciones cuyo envío falla con `statusCode` 410 o 404 (endpoint vencido).
  **Esto tiene que seguir andando con la v4**: si el error de la v4 cambia de forma (otro nombre de campo, otra clase),
  adaptá la detección.

## Qué hacer

1. **web-push 4.** `npm install web-push@^4` y pasá `route.ts` a importaciones con nombre. Leé el changelog y el código
   de la v4 (en `node_modules/web-push`) y anotá en el informe:
   - cómo es el error que tira `sendNotification`;
   - si trae sus propios tipos.

   Si los trae, desinstalá `@types/web-push`. Si no, dejalo y confirmá que `next build` tipa bien. Si la v4 cambia algo
   más que el import y no se resuelve limpio, **quedate en la 3.6.x**, no toques `route.ts` y explicá por qué en el
   informe.
2. **Test de los avisos.** Nuevo `tests/push-route.test.mjs`, con el mismo estilo de los tests del repo (lecturas de
   fuente con `node --test`):
   - `route.ts` no importa `web-push` por default;
   - usa `setVapidDetails` y `sendNotification` con nombre;
   - conserva la limpieza por 410/404.

   Además, **una prueba de verdad del envío**:
   - un servidor HTTP local en el test hace de servicio de push;
   - una suscripción falsa con claves generadas con `node:crypto` (ECDH P-256 para `p256dh` y 16 bytes al azar para
     `auth`);
   - claves VAPID de `generateVAPIDKeys()`.

   Comprobá que `sendNotification` le pega al servidor con el cuerpo cifrado (`Content-Encoding: aes128gcm`) y el
   header `Authorization` de VAPID. Comprobá también que, si el servidor responde 410, el error trae el código que
   `route.ts` usa para borrar. Si la v4 no acepta endpoints `http://`, usá su opción de proxy o de agente, o explicá en
   el informe por qué no se pudo y dejá solo la parte de lectura de fuente.
3. **`@types/node` a `^26`**, para que vaya con Node 26. Arreglá los errores de tipos que aparezcan, solo si son
   pocos y obvios. Si exigen cambios grandes, volvé a `^20` y listalos en el informe.
4. **Menores dentro de su mayor** (no son de seguridad, pero dejan todo al día):
   - `@supabase/supabase-js`, `tailwindcss` y `@tailwindcss/postcss`, `lucide-react` y `@types/react`, a su última
     versión;
   - `react` y `react-dom` de 19.2.4 a la 19.3.x que trae Next 16.5.3. Mirá `node_modules/next/package.json`, y dejá
     las dos fijas y en la misma versión.

   Si `lucide-react` sacó o renombró íconos que usa `src/`, el build lo va a marcar: cambiá el import por el nombre
   nuevo, sin cambiar el ícono que se ve.
5. **TypeScript 7 y ESLint 10: no los subas.** Volvé a mirar si `typescript-eslint` y los plugins de
   `eslint-config-next` 16.5.3 ya los aceptan (`npm view <paquete> peerDependencies`) y anotá en el informe qué
   falta para poder subirlos.
6. **Script de instalación:** aprobá `unrs-resolver` con `npm install-scripts approve unrs-resolver` (solo hace una
   verificación, la usa ESLint), para que `npm ci` no avise más. Commiteá lo que eso escriba en `package.json`.

## Criterios

- `npm ci`, `npm test`, `npm run lint` y `npm run build` en verde con Node 26. Pegá en el informe el resumen de cada
  uno. Para la build, usá valores de prueba como en la tarea 001: URL tipo `https://ejemplo.supabase.co`, cualquier
  texto como clave anónima y claves VAPID generadas. **Nunca uses secretos reales** y no los commitees.
- `npm audit` sigue en 0.
- Sin cambios en `src/` fuera de `src/app/api/push/route.ts` y de los imports de íconos, si hicieran falta.
- Un commit por paso, por ejemplo `fix(deps): web-push 4 con importaciones con nombre`,
  `test: envío real de avisos contra un servidor local`, `chore(deps): @types/node 26` y `chore(deps): menores al día`.

## Informe

Va en `docs/duet/informes/002-majors-y-menores.md` y lleva:

- los commits de la rama;
- las versiones de antes y de después de cada paquete;
- cómo es el error de la v4;
- qué probó el test de envío y qué no;
- qué falta para poder subir TS 7 y ESLint 10;
- la salida de cada comando.
