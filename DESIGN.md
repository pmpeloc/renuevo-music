---
name: Renuevo Music
description: Coordinación de servicios del equipo de alabanza de Iglesia El Renuevo, en la identidad Grafito de la familia Renuevo.
colors:
  bg: "#0D1117"
  surface: "#151B24"
  surface-2: "#11161E"
  border: "#222B37"
  border-strong: "#3A4554"
  field-border: "#2C3644"
  text: "#F2F4F7"
  muted: "#9AA4B2"
  wordmark: "#AEB7C4"
  brand: "#4C7DFF"
  button: "#2F5FE0"
  accent-text: "#7FA2FF"
  accent-soft: "#A9C0FF"
  tint: "#16224A"
  tint-border: "#2A3E78"
  warning: "#E7B65D"
  danger: "#F36F77"
typography:
  headline:
    fontFamily: "Sora, Inter, system-ui, sans-serif"
    fontSize: "24px"
    fontWeight: 700
  title:
    fontFamily: "Sora, Inter, system-ui, sans-serif"
    fontSize: "20px"
    fontWeight: 600
  body:
    fontFamily: "Inter, system-ui, sans-serif"
    fontSize: "15px"
    fontWeight: 400
    lineHeight: 1.625
  body-sm:
    fontFamily: "Inter, system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 500
  caption:
    fontFamily: "Inter, system-ui, sans-serif"
    fontSize: "13px"
    fontWeight: 400
  label:
    fontFamily: "Inter, system-ui, sans-serif"
    fontSize: "12px"
    fontWeight: 600
    letterSpacing: "0.025em"
rounded:
  key: "8px"
  control: "12px"
  tile: "14px"
  card: "18px"
  feature: "20px"
  sheet: "24px"
  pill: "9999px"
spacing:
  gutter-mobile: "16px"
  gutter-desktop: "32px"
  stack-sm: "8px"
  stack-md: "12px"
  stack-lg: "20px"
  stack-xl: "24px"
  container: "1200px"
components:
  button-primary:
    backgroundColor: "{colors.button}"
    textColor: "#FFFFFF"
    rounded: "{rounded.control}"
    height: "44px"
    padding: "0 16px"
  button-secondary:
    backgroundColor: "transparent"
    textColor: "{colors.text}"
    rounded: "{rounded.control}"
    height: "44px"
    padding: "0 16px"
  button-secondary-hover:
    backgroundColor: "{colors.surface-2}"
  button-ghost:
    backgroundColor: "transparent"
    textColor: "{colors.accent-text}"
    rounded: "{rounded.control}"
    height: "44px"
  button-ghost-hover:
    backgroundColor: "{colors.tint}"
    textColor: "{colors.accent-soft}"
  button-danger:
    backgroundColor: "{colors.danger}"
    textColor: "{colors.bg}"
    rounded: "{rounded.control}"
    height: "44px"
  icon-button:
    textColor: "{colors.muted}"
    rounded: "{rounded.control}"
    size: "44px"
  chip:
    backgroundColor: "transparent"
    textColor: "{colors.text}"
    rounded: "{rounded.pill}"
    height: "36px"
    padding: "0 14px"
  chip-pressed:
    backgroundColor: "{colors.tint}"
    textColor: "{colors.accent-soft}"
  key-chip:
    backgroundColor: "{colors.tint}"
    textColor: "{colors.accent-soft}"
    rounded: "{rounded.key}"
    height: "28px"
  input:
    backgroundColor: "{colors.bg}"
    textColor: "{colors.text}"
    rounded: "{rounded.control}"
    height: "48px"
    padding: "0 14px"
  card:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.card}"
    padding: "16px"
  card-feature:
    backgroundColor: "{colors.tint}"
    rounded: "{rounded.feature}"
    padding: "16px"
  sheet:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.sheet}"
    width: "520px"
  nav-item-active:
    backgroundColor: "{colors.tint}"
    textColor: "{colors.accent-soft}"
    rounded: "{rounded.control}"
    height: "44px"
---

# Design System: Renuevo Music

## Overview

**Creative North Star: "La consola del ensayo"**

Una herramienta de trabajo oscura y tranquila, hecha para el celular en la mano antes del servicio y para la pantalla grande cuando se arma la lista. El fondo Grafito casi negro deja que una sola voz azul (el color de Music, #4C7DFF y su familia) marque lo que es tuyo, lo activo y lo que se toca. La densidad es media: tarjetas con aire, controles de 44 px como mínimo, texto base de 15 px.

Pertenece a la familia Renuevo: comparte paleta Grafito, sello asimétrico y lockup «renuevo Music». La profundidad se construye por capas de tono, no por sombras; el azul aparece como tinte de fondo (#16224A) más que como relleno chillón.

**Key Characteristics:**
- Tema oscuro único (`color-scheme: dark`), sin modo claro.
- Un solo acento cromático (azul Music) en cuatro intensidades; ámbar y rojo solo para estado.
- Sora para títulos y números; Inter para todo lo demás.
- Esquinas suaves y generosas; las cosas que se eligen son píldoras.
- Mobile-first con barra inferior; en `lg` se vuelve sidebar de 248 px.

## Colors

Grafito frío y profundo con un único acento azul; el estado (aviso, peligro) se reserva para lo que de verdad lo es.

### Primary
- **Azul Music** (`brand`): el color de la marca. Sello, anillo de foco, borde de chip activo, foco de inputs, hover de la barra de scroll.
- **Azul Botón** (`button`): relleno del botón primario y del switch encendido; un paso más oscuro que la marca para sostener texto blanco.
- **Azul Texto** (`accent-text`): enlaces, botón ghost, «volver», ítem activo de la barra inferior.
- **Azul Suave** (`accent-soft`): texto sobre tinte (chip activo, ítem activo del sidebar, tarjeta del próximo servicio, tono de la canción).
- **Tinte Noche** (`tint`) con **Borde de Tinte** (`tint-border`): fondo de lo que es tuyo o está seleccionado; también color de selección de texto.

### Neutral
- **Grafito** (`bg`): fondo de la app, `theme-color` y fondo de inputs dentro de hojas.
- **Pizarra** (`surface`): tarjetas, hojas, notificaciones.
- **Pizarra Hundida** (`surface-2`): sidebar, barra inferior, hover de controles neutros, skeletons, inputs por defecto.
- **Línea** (`border`), **Línea Fuerte** (`border-strong`), **Línea de Campo** (`field-border`): divisores y bordes de tarjeta; bordes de botón secundario, track del switch apagado y thumb de scroll; bordes de inputs y chips sin elegir.
- **Tiza** (`text`) y **Niebla** (`muted`): texto principal y secundario.
- **Plata de Firma** (`wordmark`): solo la palabra «renuevo» del lockup.

### Estado
- **Ámbar** (`warning`) y **Coral Alerta** (`danger`): avisos y acciones destructivas. El botón danger lleva texto Grafito.

### Named Rules
**The One Voice Rule.** El único acento es el azul Music. No se suman verdes, violetas ni gradientes; ámbar y rojo existen solo como estado.

**The Tint, Not Fill Rule.** Lo seleccionado o propio se marca con fondo `tint` y texto `accent-soft`, no con un bloque azul pleno. El azul pleno queda para el botón primario, el switch y el sello.

## Typography

**Display Font:** Sora 600/700 (con Inter, system-ui)
**Body Font:** Inter (con system-ui, sans-serif)

**Character:** Sora, geométrica y firme, nombra cosas (páginas, servicios, títulos de hoja, iniciales del avatar, tonos); Inter, neutra, hace el trabajo.

### Hierarchy
- **Headline** (Sora 700, 24 px; 28 px en `lg`): título de página en `PageHeader`.
- **Title** (Sora 600, 20 px): título de hoja y nombre del servicio en tarjetas; 18 px en estados vacíos.
- **Body** (Inter 400, 15 px, interlineado 1.625 en párrafos): texto base, subtítulos, descripciones, botones `md`.
- **Body-sm** (Inter 500/600, 14 px): chips, etiquetas de campo, encabezados de tarjeta, nombres en listas.
- **Caption** (Inter 400, 13 px): datos secundarios (instrumento, fechas).
- **Label** (Inter 600, 12 px, `tracking-wide`, mayúsculas): solo encabezados de columna de tabla y de grupo dentro de un panel («Dirigen», «Coro»).

### Named Rules
**The Sora Names Things Rule.** Sora va en títulos, iniciales y tonos; nunca en párrafos ni en botones.

## Layout

Mobile-first. Contenido en columna con `max-width` 1200 px centrado, márgenes de 16 px (32 px en `lg`), 16 px arriba (32 px en `lg`) y 32 px abajo. El ritmo vertical se arma con gaps de 8, 12, 20 y 24 px. En `lg` (1024 px) la barra inferior se reemplaza por un sidebar fijo de 248 px y las hojas pasan de abajo a centradas. Respeta `safe-area-inset-bottom` en barra inferior y pie de hoja. Todo lo tocable mide 44 px como mínimo (los chips de 36/40 px extienden su área con un pseudo-elemento).

## Elevation & Depth

Plano por capas de tono: `surface-2` (hundido) < `bg` < `surface` (elevado), separadas por bordes de 1 px. La sombra solo aparece en lo que flota sobre el contenido.

### Shadow Vocabulary
- **Hoja móvil** (`box-shadow: 0 -12px 40px rgba(0,0,0,0.45)`): hoja que sube desde abajo.
- **Hoja desktop** (`box-shadow: 0 24px 60px rgba(0,0,0,0.5)`): hoja centrada en `lg`.
- **Aviso flotante** (`box-shadow: 0 16px 40px rgba(0,0,0,0.2)`): aviso de actualización de la app.
- **Foco de campo** (`box-shadow: 0 0 0 3px rgba(76,125,255,0.24)` con borde `brand`).

### Named Rules
**The Float-Only Shadow Rule.** Tarjetas, listas y botones no llevan sombra; solo hojas y avisos que flotan.

## Shapes

Esquinas suaves y escalonadas por tamaño: 8 px en el chip de tono, 12 px en botones, inputs, ítems de navegación e icon buttons, 14 px en celdas chicas (métricas, skeletons de fila), 18 px en tarjetas y listas, 20 px en la tarjeta destacada, 24 px en hojas (solo arriba en móvil). Chips, avatares, switch y manija de la hoja son píldoras o círculos.

**El sello.** La marca es un cuadrado con tres esquinas redondeadas y la superior derecha recta, con la silueta blanca del cantante sobre azul `#2A6AFF` (`MusicMark`, variante `tonal` sobre tinte). Se usa dentro de la app. Desde el 2026-12-26 reemplaza a la onda; es el mismo dibujo del ícono, en un solo trazo y recortado al sello. `public/brand/*.svg` conserva la onda anterior y la app no lo usa.

**Los íconos.** Desde el 2026-12-26 los del teléfono, la pestaña, los avisos y las pantallas de arranque llevan la silueta blanca de un varón que canta con micrófono sobre azul `#2A6AFF` a sangre: dos colores, la misma familia que Renuevo Media, Presenter y Gestión. Sin sello ni marco: el launcher recorta con su propia forma. Los dibujos de origen son `public/icons/icon.svg` y `maskable.svg`; `scripts/generate-brand-assets.mjs` quedó en desuso porque dibuja la onda. Al cambiarlos se sube `PWA_ASSET_VERSION`, y quien tiene la app instalada tiene que borrarla y volver a instalarla.

## Components

### Buttons
- **Shape:** esquinas de 12 px; alto 44 px (`md`, 15 px) o 52 px (`lg`, 16 px); Inter 600; ícono Lucide opcional a la izquierda (18/20 px), que pasa a spinner al cargar.
- **Primary:** azul botón con texto blanco; hover `brightness(110%)`.
- **Secondary:** transparente con borde `border-strong`; hover `surface-2`.
- **Ghost:** texto `accent-text`; hover tinte con `accent-soft`.
- **Danger:** relleno `danger` con texto Grafito.
- **Disabled:** opacidad 50%.

### Icon Button
Cuadrado de 44 px, esquinas de 12 px, ícono de 22 px en `muted`; hover `surface-2` y `text`. Siempre con `aria-label` y `title`.

### Chips
- **Style:** píldora de 36 px (o 40 px), 14 px, borde `field-border`, fondo transparente.
- **State:** `aria-pressed`; elegido = borde `brand`, fondo `tint`, texto `accent-soft` en 600.

### Key Chip
Tono de la canción: 28 px de alto, mínimo 34 px de ancho, esquinas de 8 px, fondo `tint`, Sora 600 14 px en `accent-soft`.

### Cards / Containers
- **Corner Style:** 18 px (20 px la destacada).
- **Background:** `surface` con borde `border`; la tarjeta del próximo servicio usa `tint` con `tint-border`.
- **Shadow Strategy:** ninguna (ver Elevation).
- **Hover:** tarjetas enlace suben el borde a `border-strong` o aplican `brightness(110%)`.
- **Internal Padding:** 16 px (20 px en `lg`).

### Inputs / Fields
- **Style:** 48 px, esquinas de 12 px, borde `field-border`, texto 16 px (evita el zoom de iOS); fondo `bg` dentro de hojas, `surface-2` por defecto.
- **Focus:** borde `brand` y halo de 3 px azul al 24%.
- **Error:** texto `danger` 14 px debajo, con `role="alert"`.

### Switch
Track de 48×28 px en píldora (`button` encendido, `border-strong` apagado), thumb de 22 px en `text`; área táctil de 44 px.

### Avatar
Círculo de 28 a 112 px; foto o iniciales en Sora 600 sobre un par oscuro de fondo y texto claro (violeta, verde agua, coral, ámbar).

### Sheet (diálogo)
Hoja que sube desde abajo con manija de 40×5 px, título en Sora 20 px y botón de cerrar; en `lg` es un panel centrado de 520 px con todas las esquinas a 24 px. Fondo `surface`, overlay oscuro con fade, pie con borde superior. Entrada `sheet-up` 0.28 s `cubic-bezier(0.32,0.72,0,1)`, solo con `motion-safe`. `ConfirmDialog` es una hoja con Secondary + Danger a lo ancho y, si hace falta, una palabra para tipear.

### Navigation
- **Móvil:** barra inferior `surface-2` con borde superior; cinco lugares de 60 px, ícono 22 px + texto 12 px en 600, los nombres largos en dos renglones y los íconos alineados arriba; el último es «Ver más», que abre una hoja con el resto; activo en `accent-text`, resto `muted`.
- **Desktop:** sidebar de 248 px en `surface-2` con el lockup arriba; ítems de 44 px, esquinas de 12 px, 15 px; activo con fondo `tint` y texto `accent-soft`. El perfil vive en una tarjeta al pie.

### Brand Lockup
Sello de 36 px + «renuevo» (12 px, `wordmark`, tracking 0.08em) sobre «Music» (Sora 600, 18 px); variante grande de 14/26 px.

## Do's and Don'ts

### Do:
- **Do** usar siempre los tokens de `globals.css` (`bg-surface`, `text-accent-soft`…), nunca hex sueltos en pantallas.
- **Do** marcar lo elegido o propio con `tint` + `accent-soft`, y el foco con anillo `brand` de 2 px.
- **Do** mantener 44 px de área táctil mínima y respetar `safe-area-inset-bottom`.
- **Do** animar solo con `motion-safe` y apagar spinners y pulsos con `motion-reduce`.
- **Do** usar el sello asimétrico adentro de la app, y la silueta sobre azul a sangre en los íconos del teléfono y la pestaña.

### Don't:
- **Don't** sumar un segundo acento ni gradientes; ámbar y rojo son solo estado.
- **Don't** poner sombra en tarjetas, listas o botones.
- **Don't** usar Sora en párrafos o botones.
- **Don't** meter el sello asimétrico dentro de los íconos maskable o apple-touch: el launcher le suma su propia forma.
- **Don't** usar mayúsculas con tracking fuera de encabezados de tabla y de grupo.
