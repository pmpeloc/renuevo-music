# Tarea 007 — Pantalla del servicio al día

**Repo:** `pmpeloc/renuevo-music`. Rama `duet/007-servicio-al-dia`, desde el último `main`.
**Tamaño:** chica.

## Por qué

«Tocar» ya avisa cuando el tono puede ser viejo (tarea 006), pero la pantalla del servicio (`src/app/service/[id]/page.tsx`) muestra los tonos y no avisa.
Solo se actualiza con los avisos de Supabase: si el celular estuvo bloqueado o sin red, lo que cambió en el medio se pierde.
Además, `loadData` hace `setSongs(songsRes.data ?? [])` (y lo mismo con el equipo): si una actualización falla, la lista que se veía queda vacía.

## Qué hacer

1. **Releer** al volver a la app (`visibilitychange` a visible), al recuperar la red (`online`) y cada vez que el canal queda `SUBSCRIBED`, también después de un corte.
2. **No borrar lo que se ve.** Si falla una actualización, quedan las canciones, el equipo y los perfiles que ya estaban. La primera carga fallida sigue mostrando el error de hoy.
3. **Avisar.** Si no hay red, el canal se cortó o falló la última lectura, mostrar arriba de la lista «Sin conexión, el tono puede haber cambiado» con «Reintentar». Se va cuando termina bien una lectura posterior. Mientras se relee al volver, «Comprobando el tono…».
4. **Respuestas cruzadas.** Si hay dos lecturas a la vez, una respuesta vieja nunca pisa a una más nueva. Cada lectura tiene un tope de 5 s (`READ_LIMIT` de `src/lib/liveSongs.ts`); si se pasa, cuenta como fallida.
5. Al cambiar de servicio no puede quedar nada del anterior: ni datos ni avisos.

Reutilizá lo de la 006 donde sirva (`liveSongs.ts`, `ConnectionBar.tsx`, los mismos textos) sin cambiar cómo se comporta «Tocar». La lógica de cuándo releer y cuándo avisar va en un módulo de `src/lib/` con sus tests; la pantalla solo la usa.

## Cuidado

- Ninguna lectura manda avisos push: `notifyTeam` y `notifyAssigned` no se tocan.
- `keepService` se sigue llamando solo con datos recién leídos de la base.
- Con un modal abierto (agregar canción, equipo, copiar, borrar), una relectura no lo cierra ni pierde lo escrito.
- Sin migraciones, dependencias nuevas ni secretos reales. Para la build, valores de prueba como en la tarea 001.
- No hagas pedidos a Cifra Club ni a La Cuerda. No bajes Chromium: las pruebas con navegador las hace Claude Code.

## Criterios

- Tests, escritos primero: volver a la app relee; falla al releer y la lista queda; el aviso aparece y se va; una respuesta vieja que llega tarde no pisa; pasan 5 s y cuenta como fallida; cambio de servicio con una lectura en curso.
- `npm ci`, `npm test`, `npm run lint` y `npm run build` en verde con Node 26, con su resumen en el informe.
- Se ve bien a 360 px, según `DESIGN.md`.

## Informe

`docs/duet/informes/007-servicio-al-dia.md`, con «PENDIENTE DE REVISIÓN POR CLAUDE CODE», los commits, las decisiones que tomaste y lo que no pudiste probar.
