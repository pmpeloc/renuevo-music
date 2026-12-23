# Entrega 1: acordes, vistas personales y tono sincronizado

**Estado:** aprobado por Misael el 22/12/2026.
Lo marcado con **[propuesta]** lo decidió Claude Code y Misael lo aprobó.

## Para qué

Renuevo Music hoy solo lista las canciones de cada servicio. El equipo quiere tocar leyendo los acordes desde la app, gratis,
con lo que usaban de ChartBuilder y lo útil de OnStage. Lo que no puede fallar: **todos en el mismo tono**.

## Lo que decidió Misael

- Se sincroniza el tono, no el avance: no hay quien opere y el que toca no tiene las manos libres. No usan secuencias.
- Cada músico elige cómo ve: tamaño de letra, americano, Do-Re-Mi o grados, con letra o sin letra.
- El capo es de cada uno y se calcula sobre el tono común.
- Cualquiera del equipo puede cambiar el tono.
- Por internet. La mayoría usa celular; algunos, compu.
- Prioridad: ver la mayor cantidad posible de letra y acordes sin desplazarse, con vista en columnas.
- Acordes desde Cifra Club primero, por calidad, y La Cuerda como respaldo automático; también crear propios y editar los cargados.
- Sale antes que el ingreso con Google, con «elegí quién sos».
- Le gustaron los tamaños de la maqueta `.superpowers/brainstorm/vista-en-vivo.html` (no se versiona).

## Fuera de esta entrega

- Avance sincronizado o un director que mueva las pantallas: descartado.
- Buscar la letra desde el video y enviarla con la lista a Presenter: entrega 2. Reutiliza el canal web–Presenter que se arma en
  `elrenuevo_app` (plan `2026-12-22-envio-al-presenter.md`).
- Diagramas de guitarra, bajo y teclado: entrega 3.
- Metrónomo, pedal, notas sobre la canción, asistencia: después. Chat: no, usan WhatsApp.
- Ingreso con Google y cierre de la base: paso 4 del mapa de apps, todavía sin diseño técnico. Para no complicarlo, «quién soy» y el
  cliente de Supabase quedan cada uno en un solo archivo, y no se guardan datos personales nuevos. Ese diseño tiene que incluir un
  token que acepte el Supabase de Music, porque el tono en vivo lo necesita.

## Enfoques

1. **Tono guardado en la base y avisado por Supabase Realtime (elegido).** Hay un solo valor verdadero, y quien se reconecta lo
   vuelve a leer. Es apenas más lento que un mensaje directo.
2. **Mensaje directo (Broadcast).** Más rápido, pero quien se pierde un aviso queda en otro tono.
3. **Servidor WebSocket propio.** Suma mantenimiento sin una mejora que se note.

Se mantiene la PWA (Next.js y Supabase): alcanza y se actualiza sola. Una app nativa agregaría tiendas y versiones distintas entre músicos.

## Cómo funciona

### Cargar acordes

- **Cifra Club, fuente principal.** El sitio rechaza a los programas (403, también en `robots.txt`) y no se arma nada que lo esquive.
  Una persona abre la canción en su navegador y la manda a Music con un toque:
  - en compu, con el botón «Enviar a Renuevo Music», que queda en la barra de favoritos;
  - en Android, seleccionando el texto y tocando Compartir → Music;
  - copiar y pegar sigue disponible en cualquier equipo.
- **«Completar acordes»:** las canciones del catálogo, primero las más usadas que no tienen cifrado de Cifra Club. Al tocar una se abre
  su búsqueda; cuando llega el cifrado, queda en esa canción y espera la siguiente.
- **La Cuerda, respaldo automático.** Permite programas con 5 segundos entre consultas. Una carga inicial busca las 211 canciones
  existentes; en las nuevas, Music trae las versiones y la persona elige.
- Lo de La Cuerda entra como «sin revisar». Se puede usar igual. Nunca reemplaza un cifrado que ya esté; el de Cifra Club sí
  reemplaza a uno de La Cuerda sin revisar.
- El aviso legal de La Cuerda limita el contenido a uso privado. Usarlo dentro del equipo lo decidió Misael (22/12).
- Al pegar, la app reconoce renglones de acordes sobre letra, ChordPro (`[G]letra`) y títulos de sección (Intro, Verso, Pre-coro,
  Coro, Puente, Final y sus variantes). Descarta tablaturas. Acepta acordes americanos y Do-Re-Mi.
- Antes de guardar se ve el resultado y se elige el tono original; la app propone uno. Lo dudoso se marca, no se borra.
- Editor de texto con vista previa: crear desde cero, corregir acordes, agregar, reordenar y repetir secciones.
- Un juego de acordes por canción **[propuesta]**. Se guarda el enlace de origen, si lo hay.
- Cualquiera del equipo puede editarlos **[propuesta]**. Se guardan las últimas 10 versiones, con quién y cuándo, y se puede volver a
  una. Si otro guardó mientras uno editaba, la app avisa antes de pisar.
- Cada canción tiene un recorrido habitual (V1, P, C…). En un servicio se puede cambiar solo para ese día, sin tocar el
  habitual **[propuesta]**. Le llega a todos igual que el tono.

### Vista para tocar

- Se abre desde cada canción del servicio, o desde el catálogo en el tono original. Se pasa a la anterior y a la siguiente de la lista.
- Arriba: título, «Suena en G», capo si hay, y la fila de secciones en orden (V1, P, C…), que al tocarla lleva a esa sección.
- Las secciones repetidas aparecen una sola vez; la fila muestra el recorrido completo.
- **Lista:** una columna con letra cómoda. De entrada en el celular **[propuesta]**.
- **Canción entera:** calcula columnas y la letra más grande que entre. De entrada en la compu **[propuesta]**. Mínimo 11 px: si no
  entra, arma páginas.
- Tamaño de letra con − y +; en canción entera, agrandar pasa a páginas. Mostrar: letra y acordes, solo acordes o solo letra.
- Acordes: americano, Do-Re-Mi o grados.
- Manos ocupadas: tocar la mitad inferior baja una pantalla o pasa de página; desplazamiento automático con velocidad propia.
- Ningún renglón parte una palabra entre acordes. La pantalla no se apaga mientras la vista está abierta.
- Vista, letra y notación se guardan en el dispositivo; el capo, por perfil y canción **[propuesta]**.

### Tono

- Es uno por canción de la lista (`service_songs.key`). Si no tiene, se muestra el original y se avisa «Tono sin definir».
- Cambiarlo: tocar el tono, elegir otro y confirmar. A todos los que ven esa canción les aparece «Ahora en A · lo cambió Caro».
  Durante 10 segundos se ofrece deshacer.
- Si dos lo cambian a la vez, vale el último que llegó a la base y todos terminan con ese.
- Al reconectarse, volver a la app o recuperar internet, se vuelve a leer el tono antes de mostrarlo como confirmado.
- Sin conexión: «Sin conexión, el tono puede haber cambiado». Los acordes siguen visibles y no se puede cambiar el tono.
- Solo se ofrecen tonos del mismo modo que el original (mayor o menor). Si la lista ya tenía uno del otro modo (acordes en C, lista en
  Am), se muestra el original y un aviso para corregirlo; no se convierte solo **[propuesta]**.
- Capo: posiciones = tono común menos los trastes. En G con capo 2 se ven las de F; si pasa a A, las de G. «Suena en» siempre dice el
  tono real. Los grados no cambian con el capo.
- «Comienza en» (`starts_in`) es el acorde con el que arranca la canción, no otro tono (Misael, 22/12). Se muestra como dato. Al
  cambiar el tono se mueve el mismo intervalo: en A comienza en G; en B, comienza en A.
- Sostenidos o bemoles según el tono; los bajos (`D/F#`) también se transponen.

### Sin internet

Al abrir un servicio se descargan todas sus canciones. Después se pueden abrir sin conexión, también cerrando y volviendo a abrir la app.

## Datos

- `song_charts`: `song_id` (clave, borrado en cascada), `body` en ChordPro con secciones y recorrido, `original_key`, `source` (Cifra Club, La Cuerda o
  propio), `source_url`, `reviewed`, `updated_by`, `updated_at`.
- `song_chart_versions`: copia de cada versión anterior, con autor y fecha; quedan las últimas 10.
- `profile_song_capo`: `profile_id`, `song_id`, `capo` de 0 a 11. Clave compuesta, borrado en cascada.
- `service_songs`: se agregan `key_changed_by`, `key_changed_at`, `previous_key` y `route` (vacío = recorrido habitual).
- El historial de tonos por persona (`trg_update_key_history`) sigue funcionando igual.
- Las migraciones solo agregan. Aplicarlas en producción se confirma antes con Misael.

## Para darla por terminada

1. Con tres dispositivos en un mismo servicio, cambiar el tono 20 veces: todos terminan siempre en el mismo. Se anota la demora medida.
2. Un celular en modo avión durante un cambio avisa que está sin conexión y al volver se corrige solo.
3. La transposición tiene tests en los 12 tonos, mayores y menores, con capo, bajos, bemoles y las tres notaciones.
4. Enviar cinco canciones reales de Cifra Club y revisar diez de las cargadas desde La Cuerda, elegidas por el equipo: acordes sobre la
   sílaba correcta. No se
   guardan letras de terceros en el repositorio.
5. Se usa a 360 px, con el celular acostado y en compu, sin renglones cortados.
6. Termina en producción y con una guía corta para que el equipo la pruebe.

## Queda a criterio de quien programe

Componentes y archivos, algoritmo de ajuste, reglas finas para reconocer acordes y forma de guardar los datos sin conexión.
