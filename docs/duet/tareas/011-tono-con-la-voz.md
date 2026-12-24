# Tarea 011 — Sacar el tono con la voz y registro vocal, en prueba

**Repo:** `pmpeloc/renuevo-music`. Rama `duet/011-tono-con-la-voz`, desde el último `main`.
**Tamaño:** mediana a grande. Espera a la 010 revisada y mergeada.

## Qué hacer

El **Bloque B** (Tareas 5 y 6) de `docs/superpowers/plans/2026-12-23-cantar-con-el-piano.md`, en orden, con los tests primero y un commit por tarea. Valen también sus «Global Constraints» y
los puntos de «Review Focus» que nombran esas tareas. Antes de empezar, leé las dos specs que nombra el plan, `DESIGN.md` y las dos maquetas.

## Cuidado

- El audio no sale del celular. Ninguna lista, historial ni aviso push cambia con esto.
- No apliques la migración ni uses secretos reales. Para la build, valores de prueba como en la tarea 001.
- No bajes Chromium: las pruebas con navegador las hace Claude Code.

## Criterios

- `npm ci`, `npm test`, `npm run lint`, `npx tsc --noEmit` y `npm run build` en verde con Node 26, con su resumen en el informe.
- Sin dependencias nuevas. Lo que ya existe sigue funcionando igual.

## Informe

`docs/duet/informes/011-tono-con-la-voz.md`, con «PENDIENTE DE REVISIÓN POR CLAUDE CODE», los commits, las decisiones que tomaste y lo que no pudiste probar.
