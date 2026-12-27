# Trabajo con Claude Duet

Claude Duet (https://claude.ai/duet) hace las tareas que le prepara Claude Code, para usar sus créditos. Claude Code
no puede entrar a Duet, así que el pase es por archivos en este repo (mismo proceso que en Ventaly).

**Tope de gasto: USD 500 en total, compartido con Ventaly** (Misael, 2026-12-17; se ve en «Uso» de Duet). Antes de
cada tarea Misael mira el saldo; si la tarea puede pasarse, no se lanza. Cada tarea trae su tamaño estimado.

## Cómo es el ciclo

1. **Claude Code** escribe la tarea en `docs/duet/tareas/NNN-<nombre>.md` (qué, archivos, criterios, cómo probar),
   la commitea en `main` y la pushea.
2. **Misael** abre Duet y le pega el mensaje de arranque de abajo, con el número de tarea.
3. **Duet** trabaja en la rama `duet/NNN-<nombre>` (desde `main`), commitea, pushea y deja el informe en
   `docs/duet/informes/NNN-<nombre>.md` dentro de esa misma rama. Nunca mergea a `main`.
4. **Claude Code** baja la rama, corre las pruebas, revisa rompiendo a propósito, corrige o devuelve, mergea a `main`
   y publica en producción (https://music.elrenuevo.ar).

Lo que nunca hace Duet: tocar producción (Vercel, Supabase), cargar o pedir secretos, mergear a `main`, mandar
mensajes al equipo de alabanza.

## Mensaje de arranque para Duet (Misael lo pega, cambiando NNN)

Sos Claude Duet trabajando para Claude Code en Renuevo Music. Cloná `pmpeloc/renuevo-music`. Leé `README.md`,
`docs/architecture.md`, `docs/operations.md`, `docs/duet/README.md` y la tarea `docs/duet/tareas/NNN-*.md`, y hacé
solo eso. Trabajá en la rama `duet/NNN-*` desde `main`, commiteá con Conventional Commits en español, pusheá la rama
y dejá el informe en `docs/duet/informes/`. No mergees a main ni toques producción. Si algo de la tarea no se puede
hacer o no está claro, anotalo en el informe en vez de inventar.

## Tareas

| N.º | Tarea | Tamaño | Estado |
| :- | :- | :- | :- |
| 001 | [Seguridad de dependencias: Next.js, next-pwa y Node](tareas/001-seguridad-dependencias.md) | Chica a mediana (solo dependencias y configuración; sin pantallas nuevas) | Hecha; revisada por Claude Code (`/api/avatar` pasa de Edge a Node y se ignora el `AGENTS.md` de `next dev`) y en producción |
| 002 | [web-push 4, @types/node 26 y menores al día](tareas/002-majors-y-menores.md) | Chica a mediana (dependencias, la ruta de avisos y su test) | Hecha; revisada por Claude Code (sin cambios) y en producción |
| 003 | [Motor de acordes y base de datos](tareas/003-motor-de-acordes.md) | Mediana | Hecha; revisada por Claude Code (tres formas más de escribir acordes). Migración aplicada en producción el 2026-12-23 |
| 004 | [Cargar acordes y vista para tocar](tareas/004-cargar-y-tocar.md) | Grande | Hecha; revisada por Claude Code en el navegador (cuatro ajustes) y en producción |
| 005 | [Fuentes de acordes: La Cuerda y Cifra Club](tareas/005-fuentes-de-acordes.md) | Grande | Hecha; revisada por Claude Code con páginas reales de La Cuerda (tres ajustes) y en producción |
| 006 | [Tono sincronizado y uso sin internet](tareas/006-tono-en-vivo.md) | Mediana a grande | Hecha; revisada por Claude Code con dos celulares simulados y el canal real de Supabase (sin cambios) y en producción |
| 007 | [Pantalla del servicio al día](tareas/007-servicio-al-dia.md) | Chica | Hecha; revisada por Claude Code en el navegador con Supabase real (un ajuste: relee sola si falla una lectura). En producción |
| 008 | [Guardar el equipo sin pisar lo que hizo otro](tareas/008-guardar-equipo.md) | Chica | Hecha; revisada por Claude Code en el navegador con Supabase real (un ajuste en un test, por los saltos de línea de Windows). En producción |
| 009 | [Motor para sacar el tono cantando](tareas/009-motor-del-tono.md) | Mediana | Hecha; revisada por Claude Code con una voz real (una prueba más). En producción |
| 010 | [Cantar con el piano, en prueba](tareas/010-cantar-con-el-piano.md) | Grande | Hecha; revisada por Claude Code en el navegador, con el volumen medido contra la maqueta (dos ajustes: letra grande y línea a la vista). En producción |
| 011 | [Sacar el tono con la voz y registro vocal, en prueba](tareas/011-tono-con-la-voz.md) | Mediana a grande | Hecha; revisada por Claude Code en el navegador con voces reales (un ajuste en «Ver más»). Migración aplicada en producción el 2026-12-26. En producción. Falta probarla en un iPhone |
| 012 | [Cajón y shaker en «Modo ensayo», en prueba](tareas/012-percusion-cajon-y-shaker.md) | Mediana a grande | En producción desde el 2026-12-26 |
| 013 | [Recomendar el tono para que cante toda la iglesia](tareas/013-recomendar-tono.md) | Mediana a grande | En producción desde el 2026-12-26, junto con la 014 |
| 014 | [«¿Cómo cantó la gente?» también en las canciones sin tono](tareas/014-pregunta-sin-tono.md) | Chica | En producción desde el 2026-12-26, junto con la 013 |
| 015 | [Ensayar una canción desde la lista del servicio](informes/015-ensayar-desde-el-servicio.md) (sin archivo de tarea: el pedido fue por mensaje) | Chica | Programada en `duet/015-ensayar-desde-el-servicio`. Pendiente de revisión, sin publicar |
