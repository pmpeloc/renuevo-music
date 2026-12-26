# Tarea 014 — «¿Cómo cantó la gente?» también en las canciones sin tono

**Repo:** `pmpeloc/renuevo-music`. **Sale de `duet/013-recomendar-tono`, no de `main`:** la 013 está revisada y todavía sin publicar. Rama nueva: `duet/014-pregunta-sin-tono`.
**Tamaño:** chica. **Origen:** revisión de la 013 y el «Sí» de Misael del 2026-12-26.

## Por qué

La pregunta sale solo en las canciones con tono confirmado (`service_songs.key`). En los servicios del 26 y del 27 de diciembre no había ninguna, así que no aparecería y la app no aprendería nada.

## Qué hacer

1. Desde el día del servicio, la tarjeta muestra **todas** las canciones, en el mismo orden que hoy.
2. Con tono confirmado: igual que ahora.
3. Sin tono: en lugar del tono, un botón «¿En qué tono la cantaron?» que abre `KeyPicker` en una hoja (`Sheet`). Fuerte, Normal y Le costó quedan deshabilitados hasta elegirlo, con una línea que diga por qué.
4. El tono elegido se guarda **solo** en `song_answers.key`, junto con la respuesta. Elegir el tono sin contestar no guarda nada.
5. Al volver a entrar, una canción sin tono muestra el tono y la respuesta que se contaron. Se puede cambiar el tono: si ya había respuesta, se guarda de nuevo con el tono nuevo.
6. Si después alguien confirma el tono en el servicio, manda ese, con la regla que ya existe: la respuesta se muestra solo si es del mismo tono.

## Cuidado

- **No escribir en `service_songs`** ni tocar `rev`, `song_key_history`, la sincronización en vivo ni los avisos. El tono contado acá es de lo que ya pasó: ninguna otra pantalla lo muestra como confirmado.
- No sugerir ni preseleccionar un tono: si nadie lo sabe, no se contesta.
- **La migración no cambia:** `song_answers.key` ya existe y es obligatorio. Si hiciera falta cambiarla, parar y anotarlo en el informe.
- Mantener lo que hizo la revisión de la 013 en `FoundKey.tsx`: con el tono en duda no se guarda la melodía.
- Sin la migración aplicada, no aparece nada y nada se rompe.

## Archivos

`src/app/service/[id]/page.tsx` (el filtro de `sung`), `src/components/service/HowTheySang.tsx`, sus tests y `docs/qa.md`. Actualizar el test «solo de las que tienen tono».

## Criterios

- Tests primero: canción sin tono, elegir tono y contestar, cambiar el tono después de contestar, falla al guardar (vuelve a lo anterior y avisa), y que no se escriba en `service_songs`.
- A 360 px y con letra agrandada, sin desbordes; botones de 44 px o más; el botón y la hoja nombran la canción para el lector de pantalla.
- `npm test`, `npm run lint`, `npx tsc --noEmit` y `npm run build` en verde con Node 26.
- Informe en `docs/duet/informes/014-pregunta-sin-tono.md`, con lo que no se pudo probar y «PENDIENTE DE REVISIÓN POR CLAUDE CODE».
- No mergear a `main`, no aplicar migraciones y no publicar.
