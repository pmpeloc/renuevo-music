# Tarea 006 — Tono sincronizado y uso sin internet

**Repo:** `pmpeloc/renuevo-music`. Rama `duet/006-tono-en-vivo`, desde el último `main`.
**Tamaño:** mediana a grande. Espera a la 005 mergeada.

## Qué hacer

Las **Tareas 9 y 10** (Bloque D) de `docs/superpowers/plans/2026-12-22-acordes-y-tono-sincronizado.md`, en orden, con los tests primero y un commit por tarea.
Valen también sus «Global Constraints» y los puntos de «Review Focus» que nombran esas tareas. Antes de empezar, leé la spec
`docs/superpowers/specs/2026-12-22-acordes-y-tono-sincronizado-design.md`, `DESIGN.md` y la maqueta `docs/duet/maquetas/vista-en-vivo.html`.
Las demás tareas del plan no son tuyas.

## Cuidado

- Lo que no puede pasar: que un celular muestre como confirmado un tono viejo.
- `public/sw.js` también maneja los avisos push: esa parte no se toca.
- Los nombres y tipos de «Produces» no se cambian: otras tareas dependen de ellos. Si algo no cierra, anotalo en el informe.
- No apliques migraciones ni uses secretos reales. Para la build, valores de prueba como en la tarea 001.
- No bajes Chromium: las pruebas con navegador las hace Claude Code.

## Criterios

- `npm ci`, `npm test`, `npm run lint` y `npm run build` en verde con Node 26, con su resumen en el informe.
- Sin dependencias nuevas ni letras de terceros. Lo que ya existe sigue funcionando igual.

## Informe

`docs/duet/informes/006-tono-en-vivo.md`, con «PENDIENTE DE REVISIÓN POR CLAUDE CODE», los commits, las decisiones que tomaste y lo que no pudiste probar.
