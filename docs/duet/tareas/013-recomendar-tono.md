# Tarea 013 — Recomendar el tono para que cante toda la iglesia

**Repo:** `pmpeloc/renuevo-music`. Rama `duet/013-recomendar-tono`, desde `main` con la 011 adentro (`59ec808`). Se empezó sobre `duet/011-tono-con-la-voz` (`e0adaaa`), antes de que la 011 pasara a `main`.
**Tamaño:** mediana a grande. **Origen:** pedido de Misael del 2026-12-26 y su «Sí, programala» a la propuesta «Recomendar el tono para que cante toda la congregación».

## Qué hacer

Al elegir el tono de una canción, la app recomienda uno cómodo y con fuerza para mujeres y varones juntos. **Nunca lo cambia sola.**

1. **La regla.** La melodía va de La (A3) a Re agudo (D5), que se toca de paso; los varones, una octava abajo.
   Entre los tonos que entran, el que deja la parte alta más arriba sin quedarse mucho tiempo sobre Do agudo. Si empatan, el que más usa la banda.
2. **Quien dirige.** Se compara con su voz medida en Registro vocal: el tono se corre hasta dos semitonos. Si no alcanza, no se fuerza: se dice.
3. **La melodía de cada canción.** Cantándola una vez en Registro vocal, o a mano con la nota más grave y la más aguda.
4. **Dónde se ve.** Debajo de «Tono» al agregar o editar una canción de un servicio, y en Modo ensayo.
5. **Cómo aprende.** Desde el día del servicio, «¿Cómo cantó la gente?» por canción: Fuerte, Normal o Le costó (alta o baja).
   Dos veces fuerte en un tono: ese va antes que la regla. Cinco respuestas parecidas en tres canciones distintas: el límite se corre un semitono y se avisa. Nunca más de dos.

## Cuidado

- Una migración que solo agrega, sin aplicar. Sin ella, nada se rompe: no se ve la recomendación ni la pregunta.
- No tocar `rev`, el historial de tonos, la sincronización en vivo ni los avisos push. Un celular no puede mostrar como confirmado un tono viejo.
- El audio no sale del celular. Sin pedidos a Cifra Club ni a La Cuerda. Sin dependencias nuevas.
- La 012 (percusión) también toca Modo ensayo: anotar los cruces.

## Criterios

- Tests primero. `npm ci`, `npm test`, `npm run lint`, `npx tsc --noEmit` y `npm run build` en verde con Node 26.
- La migración, probada dos veces en un Postgres descartable.
- Informe en `docs/duet/informes/013-recomendar-tono.md`, con lo que no se pudo probar.
