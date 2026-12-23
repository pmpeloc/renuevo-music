# Tarea 004 — Cargar acordes y vista para tocar

**Repo:** `pmpeloc/renuevo-music`. Rama `duet/004-cargar-y-tocar`, desde el último `main`.
**Tamaño:** grande. Espera a la 003 mergeada.

## Qué hacer

Las **Tareas 4 a 6** (Bloque B) de `docs/superpowers/plans/2026-12-22-acordes-y-tono-sincronizado.md`, en orden, con los tests primero y un commit por tarea.
Valen también sus «Global Constraints» y los puntos de «Review Focus» que nombran esas tareas. Antes de empezar, leé la spec
`docs/superpowers/specs/2026-12-22-acordes-y-tono-sincronizado-design.md`, `DESIGN.md` y la maqueta `docs/duet/maquetas/vista-en-vivo.html`.
Las demás tareas del plan no son tuyas.

## Cuidado

- La migración de la 003 puede no estar aplicada: probá con un cliente de Supabase simulado.
- La maqueta manda en tamaños, columnas y colores. Su «Avanzar» sincronizado se descartó: no lo hagas.
- Los nombres y tipos de «Produces» no se cambian: otras tareas dependen de ellos. Si algo no cierra, anotalo en el informe.
- No apliques migraciones ni uses secretos reales. Para la build, valores de prueba como en la tarea 001.
- No bajes Chromium: las pruebas con navegador las hace Claude Code.

## Criterios

- `npm ci`, `npm test`, `npm run lint` y `npm run build` en verde con Node 26, con su resumen en el informe.
- Sin dependencias nuevas ni letras de terceros. Lo que ya existe sigue funcionando igual.

## Informe

`docs/duet/informes/004-cargar-y-tocar.md`, con «PENDIENTE DE REVISIÓN POR CLAUDE CODE», los commits, las decisiones que tomaste y lo que no pudiste probar.
