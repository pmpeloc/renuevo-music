# Informe 011 — Registro vocal y menú nuevo, en prueba

**Rama:** `duet/011-tono-con-la-voz` desde `main` (`3289eba`). Hecho por Claude Duet el 2026-12-26 en una computadora en la nube, con
Node 26.15.1. **Estado: PENDIENTE DE REVISIÓN POR CLAUDE CODE.** No se mergeó a `main` y no se tocó Vercel, Supabase ni producción.

## Resultado corto

- Las Tareas 5 y 6 del plan (Bloque B) están programadas, sin dependencias nuevas, más lo que pidió Misael el 26/12: «Cantar con el piano» se llama **«Modo ensayo»**, lo de esta tarea **«Registro vocal»**, los dos y **Modo Escucha** están en el menú, y en el celular lo menos usado va en **«Ver más»**.
- `npm ci`, `npm test` (754/754; 728 en `main`), `npm run lint`, `npx tsc --noEmit` y `npm run build` en verde.
- **Hay una migración y no se aplicó.** Primero la migración, después desplegar.
- **Nadie cantó todavía en esto.** No se probó en un navegador, en un celular, con un micrófono real ni con Supabase real.

## Commits de la rama

| Commit | Mensaje |
| :- | :- |
| `aa36d75` | `feat: registro vocal y registro de la prueba` |
| `b53eb9b` | `feat: sacar el tono con la voz, en prueba` |
| `dbca944` | `feat: menú con Modo ensayo, Registro vocal, Modo Escucha y Ver más` |
| (este) | `docs: informe de la tarea 011 de Duet` |

## Mapa del menú

**Lo pidió Misael:** los nombres «Modo ensayo» y «Registro vocal», que los dos y Modo Escucha estén en el menú, y que en el celular Métricas
y lo menos importante se agrupe en «Ver más». **Aprobó la propuesta de Duet** de dejar Canciones a la vista, poner Perfil en «Ver más» y darle pantalla
propia a Registro vocal. **Propuesta de Duet, sin confirmar:** el lugar de Modo Escucha, los íconos y los nombres en dos renglones.

| Sección | Ruta | Celular | Computadora | También queda marcada en |
| :- | :- | :- | :- | :- |
| Inicio | `/home` | Barra | Lateral | `/service` |
| Canciones | `/canciones` | Barra | Lateral | `/acordes`, `/completar`, `/recibir` |
| Modo ensayo | `/cantar` | Barra | Lateral | |
| Registro vocal | `/registro-vocal` | Barra | Lateral | |
| Modo Escucha | `/escuchar` | «Ver más» | Lateral | |
| Métricas | `/metricas` | «Ver más» | Lateral | |
| Perfil | `/perfil` | «Ver más» | Tarjeta al pie | |

**Cómo se suma una herramienta** (propuesta de Duet; también está en `docs/architecture.md`):

1. Una fila en `NAV_ITEMS` de `src/components/AppShell.tsx`, en el lugar en que va en la computadora, con un ícono que no use otra sección y sus rutas en `matchPrefixes`. Cada ruta va en una sola sección.
2. Su ruta en `MORE`: en el celular va a «Ver más». La barra ya tiene sus cinco lugares ocupados; para entrar ahí, otra tiene que pasar a «Ver más».
3. El orden nuevo en `tests/app-shell.test.mjs` y una fila en la tabla de `docs/architecture.md`.
4. Si usa el micrófono o tiene algo a medio escribir, su ruta en `ServiceWorkerRegister`, para que una versión nueva no la recargue.

**Lo que pidió cuidar la sesión de Modo Escucha:**

- **360 px:** cada lugar mide 70,4 px y la palabra más larga, «Canciones», 61,5 px en Inter 600 de 12 px. «Registro» mide 48,5 y «ensayo» 42,3. Entran por medida de la tipografía; falta verlo en pantalla.
- **Sección marcada:** `/cantar` marca Modo ensayo y ya no Inicio, se entre desde donde se entre.
- **Metrónomo:** sus dos controles no se tocaron.
- **Modo Escucha:** no se tocó su pantalla ni su función. Su flecha sigue volviendo a Canciones y el botón de Canciones queda igual.

## Los tests, primero fallando

Los archivos de prueba de esta rama, corridos sobre el código de `main` y sobre el de la rama:

| Archivo | Sobre `main` | En la rama |
| :- | :- | :- |
| `voice-range-migration` | no arranca: falta `voiceStore.ts` | 11/11 |
| `find-key` | no arranca: falta `sing/find.ts` | 11/11 |
| `sing-fit` | no arranca: falta `sing/fit.ts` | 8/8 |
| `voice-screens` | no arranca | 9/9 |
| `sing-screen` | no arranca | 37/37 |
| `app-shell` | 5 de 10 | 10/10 |
| `service-worker` | 13 de 14 | 14/14 |

**No todo fue tests primero:** `sing-fit` se escribió junto con su código y `voice-screens`, después de las pantallas. Cuando el archivo no arranca, cuenta como un
solo test. Además se rompió el código a propósito en siete puntos (irse mientras pide permiso, cancelar sin apagar, fallar al guardar, el mínimo de
5 semitonos, la sugerencia de 6 semitonos o más, la vuelta de acordes y «Ver más»): en los siete falló algún test.

## Para mirar primero

1. **En un iPhone, sacar el tono y tocar «Empezar»:** el piano tiene que salir por el parlante y a volumen normal. Es lo más dudoso de la tarea.
2. **Cantar canciones reales** y comparar con un teclado: el resultado se anota en «¿Alguien tiene un teclado?».
3. **La barra del celular a 360 px**, y con la letra del sistema agrandada.
4. **Irse a mitad de una grabación:** «Atrás», bloquear, una llamada. Se tiene que apagar el micrófono.
5. **Una canción sin acordes:** saca el tono y el piano toca una vuelta de acordes comunes.

## Migración

`supabase/migrations/20261226000000_voice_range.sql` solo agrega: `voice_low`, `voice_high` y `voice_measured_at` en `profiles`, y la tabla `key_attempts`.
**Se llama distinto que en el plan** porque `20261225000000` ya la usa Modo Escucha.

En un Postgres local descartable se aplicó después de `schema.sql` y las demás, y una segunda vez sin errores. Acepta «A2», rechaza «H9», rechaza tonos y estados que no
existen, y al borrar la canción se van sus intentos. La de Modo Escucha no se pudo aplicar entera ahí, porque ese Postgres no tiene el Storage de Supabase.

`key_attempts` no está en `schema.sql`: necesita `musical_keys()`, que nace en una migración. Las columnas de `profiles` sí están. Los permisos son `allow_all`, como los
demás: quien use la app puede leer los intentos y la voz medida de todos.

Sin la migración se puede sacar el tono igual, pero no se guarda «Mi voz» ni queda registro.

## Diferencias con el plan

- **«No sé mi tono» vive en `SingScreen`**, no en `src/app/cantar/page.tsx`, y Registro vocal abre lo mismo. Hay una sola función para grabar y una para medir.
- **El micrófono se maneja en `src/lib/voice/listener.ts` y `useListener`**, y lo que se decide y se guarda, en `src/lib/sing/find.ts`. El plan no los nombraba; así se prueban sin navegador.
- **`practice(minor)`** arma la vuelta de acordes en Do o La menor, y el transporte la lleva al tono. El plan decía `practice(key, null)`.
- **La sugerencia de tono** llega hasta 7 semitonos para cada lado, para que siempre haya una si la canción entra en la voz.
- **Una canción sin acordes o con muy pocos** ahora se puede abrir, con «Sacar mi tono cantando». Antes solo avisaba.

## Decisiones

- **El resultado abre Modo ensayo en la misma pantalla.** La dirección sigue siendo `/registro-vocal?cancion=…`: si se recarga, se empieza de nuevo.
- **El tono encontrado** queda recordado en el celular, salvo que esa persona dirija la canción en el próximo servicio. Ninguna lista ni historial cambia.
- **En `key_attempts`** se guardan las notas, las opciones y en qué tono siguió cantando. Se completa de a poco y, si falla, la pantalla no lo nota.
- **Modo ensayo perdió la flecha a Inicio**, porque ahora es una sección del menú. La tarjeta de Inicio queda, con el nombre nuevo.
- **La dirección `/cantar` no cambió**, para no romper enlaces.
- **`public/sw.js` no se tocó.**

## Comandos

| Comando | Resultado |
| :- | :- |
| `npm ci` | bien, sin cambios en `package.json` ni en el lock |
| `npm test` | 754 de 754 |
| `npm run lint` | sin errores ni avisos |
| `npx tsc --noEmit` | sin errores |
| `npm run build` | bien, con valores de prueba y claves VAPID descartables, sin secretos |

También se recorrieron las pantallas en un navegador simulado (jsdom, fuera del repo), con micrófono, piano y base de mentira: medir y guardar la voz, sacar el tono con y
sin acordes, silencio, fallas al guardar, irse a mitad y el menú. Sin errores en la consola.

## Lo que no se pudo probar

- Navegador real, celulares, micrófono, parlante del iPhone, lector de pantalla y Supabase real.
- Si acierta el tono con voces reales en un celular, y cuánto tarda.
- Que en la red no salga audio. En el código no hay ningún pedido en el camino de las muestras y un test lo cuida; falta mirarlo con el navegador.

## Dudas

1. **¿El lugar de Modo Escucha está bien en «Ver más»?** Se eligió porque se usa solo cuando falta una canción.
2. **La tarjeta «Modo ensayo» en Inicio** ahora repite lo que está en el menú. Se dejó porque Misael no pidió sacarla.

## Para el cierre

- **Le toca a Claude Code:** revisar la rama, probar en navegador y celulares, aplicar la migración **con el OK de Misael**, recién después publicar, y actualizar la tabla de `docs/duet/README.md`.
- **La 012 (percusión)** nombra «Cantar con el piano»: hay que ajustarla a estos nombres y a la pantalla nueva antes de lanzarla.
- Se actualizaron `docs/architecture.md`, `docs/operations.md`, `docs/qa.md`, `docs/pendientes.md`, `DESIGN.md` y la skill de QA.
- El repo no tiene `progress.md`, `CLAUDE.md` ni `AGENTS.md` en la raíz. Si se crean, el cierre de esta tarea va ahí también.

## Revisión de Claude Code (2026-12-26)

Leído el código y probado en Chrome a 360, 390 y 1280 px, con voces cantadas de verdad en el lugar del micrófono y sin escribir en la base.

**Corregido en esta rama**

- «Ver más» salía con letra de 16 px y desalineado: `globals.css` hace que los botones hereden la letra y le gana a `text-xs`.
- El interlineado de la barra crece con la letra del sistema.
- `voice-screens.test.mjs` fallaba en Windows por los fines de línea.

**Comprobado**

- Tono: «Tumbas a Jardines» (Si) y «Tu Sangre» (Fa#), acertados. «Mírenlo» (Do): avisó que no estaba seguro y ofreció Sol, Do y Re.
- El micrófono se apaga al terminar, al volver atrás, al bloquear, con una llamada (simulada) y al irse mientras se pide permiso.
- Por la red salen solo las notas y los datos del intento, unos 4 KB. Nada de audio.
- El piano arranca con el micrófono apagado y su contexto cerrado, en modo `playback`.
- Sin la migración: el tono sale igual y «Medir mi voz» avisa que no se pudo guardar.
- Quien dirige la canción recibe la pregunta antes de salir; el equipo no ve nada hasta que confirma.

**Falta:** iPhone y Android reales, y la migración con el OK de Misael.

**Menor, sin corregir:** en silencio total sigue diciendo «Te estamos escuchando» hasta los 90 segundos.
