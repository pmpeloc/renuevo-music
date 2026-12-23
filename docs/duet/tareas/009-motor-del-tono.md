# Tarea 009 — Motor para sacar el tono cantando

**Repo:** `pmpeloc/renuevo-music`. Rama `duet/009-motor-del-tono`, desde el último `main`.
**Tamaño:** mediana.

## Qué hacer

Las **Tareas 1 a 4** (Bloque A) de `docs/superpowers/plans/2026-12-23-sacar-el-tono-cantando.md`, en orden, con los tests primero y un commit por tarea. Valen también sus
«Global Constraints» y los puntos de «Review Focus» que nombran esas tareas. Antes de empezar, leé la spec
`docs/superpowers/specs/2026-12-23-sacar-el-tono-cantando-design.md`. Las demás tareas del plan no son tuyas: no hay pantallas ni base de datos en esta entrega.

## Cuidado

- Lo que no puede pasar: dar por seguro un tono equivocado.
- Los nombres y tipos de «Produces» no se cambian: la 010 depende de ellos. Si algo no cierra, anotalo en el informe.
- No ajustes el cálculo solo para las melodías de los tests: probalo también con otras que no queden en el repo, y contá en el informe cuántas acertó, y en cuáles falló.
- Una librería solo si es chica, de licencia compatible con un repo público (no GPL ni AGPL) y mejora lo medido. Decilo en el informe, con los números de antes y después.
- No bajes Chromium, canciones ni grabaciones de internet. Sin migraciones ni secretos reales.

## Criterios

- `npm ci`, `npm test`, `npm run lint`, `npx tsc --noEmit` y `npm run build` en verde con Node 26, con su resumen en el informe. Para la build, valores de prueba como en la tarea 001.
- La app publicada no cambia: nada de esto se usa todavía en ninguna pantalla.

## Informe

`docs/duet/informes/009-motor-del-tono.md`, con «PENDIENTE DE REVISIÓN POR CLAUDE CODE», los commits, los aciertos medidos, las decisiones que tomaste y lo que no pudiste probar.
