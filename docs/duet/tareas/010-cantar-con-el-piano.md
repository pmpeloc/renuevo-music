# Tarea 010 — Cantar con el piano, en prueba

**Repo:** `pmpeloc/renuevo-music`. Rama `duet/010-cantar-con-el-piano`, **desde `duet/009-motor-del-tono`** (ya revisada; todavía no está en `main`).
**Tamaño:** grande.

## Qué hacer

El **Bloque A** (Tareas 1 a 4) de `docs/superpowers/plans/2026-12-23-cantar-con-el-piano.md`, en orden, con los tests primero y un commit por tarea. Valen también sus «Global
Constraints» y los puntos de «Review Focus» que nombran esas tareas. Antes de empezar, leé la spec `docs/superpowers/specs/2026-12-23-cantar-con-el-piano-design.md`, `DESIGN.md` y la
maqueta aprobada `docs/duet/maquetas/cantar-con-piano.html`. Su código es de descarte, pero de ahí salen los números del sonido y de los tiempos. El Bloque B es otra tarea.

## Cuidado

- Misael probó once versiones hasta aprobar esta. Si algo te parece mejor de otra forma, anotalo en el informe y hacelo como está.
- No apliques la migración ni uses secretos reales. Para la build, valores de prueba como en la tarea 001.
- La app tiene que andar igual con `song_tempo` vacía.
- No bajes Chromium: las pruebas con navegador las hace Claude Code. No bajes canciones ni otros sonidos.
- No conviertas ni achiques los MP3 del piano.

## Criterios

- `npm ci`, `npm test`, `npm run lint`, `npx tsc --noEmit` y `npm run build` en verde con Node 26, con su resumen en el informe.
- Sin dependencias nuevas. Lo que ya existe sigue funcionando igual.

## Informe

`docs/duet/informes/010-cantar-con-el-piano.md`, con «PENDIENTE DE REVISIÓN POR CLAUDE CODE», los commits, las decisiones que tomaste y lo que no pudiste probar.
