# Tarea 003 — Motor de acordes y base de datos

**Repo:** `pmpeloc/renuevo-music`. Rama `duet/003-motor-de-acordes`, desde el último `main`.
**Tamaño:** mediana. No depende de otra tarea.

## Qué hacer

Las **Tareas 1 a 3** (Bloque A) de `docs/superpowers/plans/2026-12-22-acordes-y-tono-sincronizado.md`, en orden, con los tests primero y un commit por tarea.
Valen también sus «Global Constraints» y los puntos de «Review Focus» que nombran esas tareas. Antes de empezar, leé la spec
`docs/superpowers/specs/2026-12-22-acordes-y-tono-sincronizado-design.md`, `DESIGN.md` y la maqueta `docs/duet/maquetas/vista-en-vivo.html`.
Las demás tareas del plan no son tuyas.

## Cuidado

- Es lo más delicado del plan: un error acá deja a la banda en otro tono. No ajustes un test para que pase.
- No toca pantallas.
- Los nombres y tipos de «Produces» no se cambian: otras tareas dependen de ellos. Si algo no cierra, anotalo en el informe.
- No apliques migraciones ni uses secretos reales. Para la build, valores de prueba como en la tarea 001.
- No bajes Chromium: las pruebas con navegador las hace Claude Code.

## Criterios

- `npm ci`, `npm test`, `npm run lint` y `npm run build` en verde con Node 26, con su resumen en el informe.
- Sin dependencias nuevas ni letras de terceros. Lo que ya existe sigue funcionando igual.

## Informe

`docs/duet/informes/003-motor-de-acordes.md`, con «PENDIENTE DE REVISIÓN POR CLAUDE CODE», los commits, las decisiones que tomaste y lo que no pudiste probar.
