# Rediseño del frontend con la identidad RENUEVO

Fecha: 2026-11-05 · Estado: aprobado por Pablo sobre el lienzo de prototipos.

Fuente visual: https://claude.ai/artifact/1hMppsm8tpErBtbcPiacaM (páginas Identidad, Elegir perfil, Inicio, Servicio, Canciones, Métricas, Perfil; mobile 390×844 y desktop 1440×900 por módulo). Fuente de marca de la familia: lienzo de identidad de renuevo-media (artboard «Síntesis») y `C:\Users\pmpel\projects\renuevo-media\docs\decisions.md` § Identidad.

## Por qué

Renuevo Music pasa a ser parte de la familia Renuevo (Presenter, Music, Media, Gestión), separada de la marca «Iglesia El Renuevo». La app se hizo sin un sistema de diseño: hay dos sistemas de estilo, hacks globales con `!important`, pasteles claros sobre fondo oscuro, doble encabezado en mobile, desktop desaprovechado, objetivos táctiles chicos y bugs visibles (fecha en UTC, pantallas en blanco, borrados sin confirmar). No es un cambio de colores: se rehace el front respetando lo que la app hace.

## Objetivos

- Aplicar la identidad de la familia: sello de Music, lockup, paleta A «Grafito», Sora + Inter.
- Reestructurar las pantallas como en los prototipos aprobados (mobile y desktop).
- Arreglar los problemas de la auditoría que tocan la UI (lista abajo).
- Un solo sistema de estilos: tokens en `globals.css` + Tailwind v4 `@theme inline`, componentes base reutilizables.

## No objetivos

- Autenticación real o permisos por rol (sigue el modelo «elegí quién sos»).
- Cambios de esquema en Supabase o nuevas tablas.
- Modo claro.

## Anti-objetivos (sería un fracaso aunque funcione)

- Perder funciones existentes: compartir por WhatsApp, copiar lista a servicio hermano, pushes, realtime, historial de tonos, YouTube.
- Usar colores de otros productos de la familia como acento (naranja, rosa, verde).
- Redondear la esquina en punta del sello o poner el símbolo en otro color que blanco sobre el azul lleno.

## Identidad (decidida, no se negocia)

- Sello: `M24 0 H120 V96 C120 109 109 120 96 120 H24 C11 120 0 109 0 96 V24 C0 11 11 0 24 0 Z` (viewBox 120), relleno `#4C7DFF`. Onda: `M48 54 V72 M57 46 V80 M66 52 V74 M75 58 V68`, stroke `#FFFFFF`, round, `transform="translate(60 60) scale(1.3) translate(-62 -62)"`; stroke 6 (grande), 8 (≤32 px), 9 (≤20 px).
- Variante tonal: sello `#16224A`, onda `#4C7DFF`.
- Maskable: fondo `#0D1117` a sangre, sello en `translate(18 18) scale(0.7)`.
- Lockup: sello + «renuevo» (minúsculas, 12 px, tracking 0.08em, `#AEB7C4`) sobre «Music» (Sora 600, ~18 px), 4 px de aire.
- PWA: name «Renuevo Music», short_name «Music».

## Paleta A «Grafito» (elegida)

| Token | Valor | Uso |
|---|---|---|
| `--bg` | `#0D1117` | fondo |
| `--surface` | `#151B24` | tarjetas, sheets |
| `--surface-2` | `#11161E` | sidebar, bottom nav |
| `--border` | `#222B37` | bordes y separadores |
| `--border-strong` | `#3A4554` | botón secundario, scrollbar |
| `--field-border` | `#2C3644` | inputs |
| `--text` | `#F2F4F7` | texto |
| `--muted` | `#9AA4B2` | texto secundario (≥6.8:1 sobre surface) |
| `--wordmark` | `#AEB7C4` | «renuevo» del lockup |
| `--brand` | `#4C7DFF` | sello, barras, foco |
| `--button` | `#2F5FE0` | botón primario, texto blanco 5.48:1 |
| `--accent-text` | `#7FA2FF` | texto/acento sobre oscuro (7.0:1) |
| `--accent-soft` | `#A9C0FF` | texto sobre tinte |
| `--tint` | `#16224A` | fondo de chips de tono, ítem activo, tarjeta destacada |
| `--tint-border` | `#2A3E78` | borde de la tarjeta destacada |
| `--warning` | `#E7B65D` | «Sin director», «Sin canciones», «nunca» |
| `--danger` | `#F36F77` | acciones destructivas |

Avatares (fondo / texto): purple `#2B2550/#C9BEFF`, pink `#3A2330/#FFB8D2`, blue `#1E3340/#9FD8F0`, amber `#3A3020/#F3D08A`, teal y coral se mapean a blue y pink respectivamente para no introducir verde ni naranja.

Tipografía: Sora 600/700 para títulos, nombre del producto y chips de tono; Inter 400/500/600 para todo lo demás. Base 16 px (hoy 17), metadatos 13–14 px, nunca menos de 12.

Radios: 12 px botones e inputs, 18–20 px tarjetas, 24 px borde superior de sheets, 999 chips. Objetivos táctiles ≥ 44 px. Íconos: lucide-react, trazo 2, tamaños 18/20/22 únicamente. Sin emojis ni caracteres como íconos.

## Pantallas (resumen de los prototipos)

- **Navegación**: mobile sin encabezado de marca global (cada pantalla tiene su encabezado); bottom nav Inicio · Canciones · Métricas · Perfil con `<Link>` y `aria-current`. Desktop: sidebar 248 px con lockup, Inicio · Canciones · Métricas, y tarjeta de perfil abajo (lleva a Perfil, resaltada cuando está activa).
- **Elegir perfil (`/`)**: lockup grande, «¿Quién sos?», grilla de avatares de 84 px (3 columnas mobile), tile «Nuevo perfil».
- **Inicio (`/home`)**: mobile con lockup + avatar arriba, «Hola, {nombre}», tarjeta «Tu próximo servicio · en N días» con rol y «Cargaste X de tus canciones»; semana Lun–Dom con flechas y «Hoy»; servicios del día elegido. Desktop: tarjeta de próximo servicio a lo ancho + semana completa en 7 columnas con los servicios dentro de cada día.
- **Servicio (`/service/[id]`)**: «‹ Inicio» (link, no `router.back()`), Compartir, título + fecha + cantidad de canciones; Equipo (directores con rol, coro) con «Editar equipo»; una lista por director (la propia primero, con «Agregar»). Mobile: fila = número, título, artista/meta, chip de tono, botón YouTube; tocar la fila abre edición (con quitar, confirmado). Desktop: equipo a la izquierda (320 px), listas como tabla (#, Canción, Tono, Comienza en, Notas, acciones) y acciones «Usar esta lista en {hermano}» y «Compartir por WhatsApp» arriba.
- **Agregar canción**: sheet (centrado en desktop) con canción elegida, aviso del último tono usado ya precargado, selector de tono por botones (12 tonos + Mayor/Menor), comienza en, referencia de YouTube, notas, «Agregar a mi lista».
- **Canciones (`/canciones`)**: título + «Nueva» (crea desde el catálogo), búsqueda, chips Todas · Alabanza · Adoración · Sin video · Sin usar, ordenar. Mobile: lista con meta «artista · N veces · fecha», chip de tono habitual, YouTube. Desktop: tabla con Canción, Categoría, Veces, Última vez, Tono habitual, acciones.
- **Métricas (`/metricas`)**: período Mes · 3 meses · Año; solo servicios ya pasados; resumen (servicios hechos, con lista completa, canciones distintas); Las más cantadas, Equipo, Para retomar, Tonos más usados, Servicios por semana. Filas llevan a la canción.
- **Perfil (`/perfil`)**: avatar con cámara, nombre editable, instrumento como chips («Qué tocás»), Tus servicios (próximo primero), App (interruptor de avisos, instalar, cambiar de perfil), «Eliminar mi perfil».

## Problemas de la auditoría que entran

1. Fecha local en vez de `toISOString()` (servicios del día equivocados después de las 21 h).
2. Overlay de carga claro → sin flash; skeletons o spinner oscuro.
3. Eliminar hacks `!important` y alias `--purple-*`/`--orange-*`; sin hex sueltos en componentes.
4. Instalar en iOS muestra la guía (hoy no hace nada).
5. Confirmación en quitar canción, quitar miembro y quitar foto.
6. Servicio sin directores: estado vacío que explica que hay que asignar quién dirige.
7. Servicio inexistente / perfil inválido: estado con salida, no pantalla en blanco.
8. Volver desde un push o WhatsApp: link a `/home`.
9. Permiso de avisos solo desde el interruptor de Perfil (no en frío en Inicio).
10. Service worker registrado en todas las rutas.
11. Zoom habilitado (sin `maximumScale`/`userScalable`).
12. Modales accesibles: `role="dialog"`, Escape, foco inicial y devuelto, un solo componente Sheet.
13. Labels asociados, `aria-pressed` en chips, `aria-label` en botones de ícono.
14. Asignar equipo con selección múltiple; no repetir a la misma persona en ambos roles de director.
15. «Reunión general» se distingue por día («Jueves · Reunión general»).
16. Copy en voseo consistente; errores visibles en guardados fallidos.

## Queda a criterio de quien implementa

Diálogos no dibujados (editar equipo, confirmar, buscar en YouTube, agregar canción en desktop), estados de carga/error/vacío y hover/focus: con el mismo lenguaje de los prototipos.
