# Tarea 010 — Pantallas para sacar el tono cantando, en prueba

**Repo:** `pmpeloc/renuevo-music`. Rama `duet/010-pantallas-del-tono`, desde el último `main`.
**Tamaño:** mediana a grande. Espera a la 009 revisada y mergeada.

## Qué hacer

Las **Tareas 5 a 7** (Bloque B) de `docs/superpowers/plans/2026-12-23-sacar-el-tono-cantando.md`, en orden, con los tests primero y un commit por tarea. Valen también sus
«Global Constraints» y los puntos de «Review Focus» que nombran esas tareas. Antes de empezar, leé la spec
`docs/superpowers/specs/2026-12-23-sacar-el-tono-cantando-design.md`, `DESIGN.md` y la maqueta aprobada `docs/duet/maquetas/tono-cantando.html`.

## Cuidado

- El audio no sale del celular. Ninguna lista, historial ni aviso push cambia con esta pantalla.
- No apliques la migración ni uses secretos reales. Para la build, valores de prueba como en la tarea 001.
- La app tiene que andar igual si se publica con la migración ya aplicada y todavía nadie midió su voz.
- No bajes Chromium: las pruebas con navegador las hace Claude Code.

## Criterios

- `npm ci`, `npm test`, `npm run lint`, `npx tsc --noEmit` y `npm run build` en verde con Node 26, con su resumen en el informe.
- Sin dependencias nuevas. Lo que ya existe sigue funcionando igual.

## Informe

`docs/duet/informes/010-pantallas-del-tono.md`, con «PENDIENTE DE REVISIÓN POR CLAUDE CODE», los commits, las decisiones que tomaste y lo que no pudiste probar.
