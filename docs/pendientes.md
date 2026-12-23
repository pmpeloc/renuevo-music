# Pendientes

Pedidos anotados, todavía sin diseño. Cada uno se diseña y se aprueba con Misael antes de programarlo.

## En qué tono estamos cantando, y cuál nos conviene

Pedido de Misael, 2026-12-23. **Sigue después de la tarea 006** (tono sincronizado).

- Se graba o se envía un audio a Renuevo Music y devuelve el tono en que se está cantando.
- Sugiere un tono más cómodo según el rango vocal de quien canta.

A definir en el diseño:

- De dónde sale el rango vocal: una prueba corta por persona (la nota más grave y la más aguda que canta cómoda) o lo que se
  mida en sus audios.
- Qué se hace si solo hay voz, sin instrumento: el tono es menos seguro. Conviene mostrar las dos o tres opciones más probables.
- Si el audio se analiza en el teléfono, sin subirlo, o en un servidor. La voz es un dato personal.
- Que el tono sugerido se pueda pasar a la lista con un toque.

## Letra y acordes desde un audio propio

Pedido de Misael, 2026-12-23. Para canciones creadas por el equipo, que no están en ninguna web. **Sigue después del anterior**, que
ya resuelve cómo grabar y enviar el audio.

- Se envía un audio y devuelve la letra con los acordes ubicados.
- El resultado entra al editor de `/acordes` como «sin revisar», para corregirlo antes de guardar.

A definir en el diseño:

- Con qué se transcribe la letra y con qué se detectan los acordes, cuánto cuesta por canción y qué tan bien anda con grabaciones de
  ensayo. Probarlo con dos o tres canciones reales antes de elegir.
- Cómo se ubica cada acorde sobre su sílaba, a partir de los tiempos de cada palabra.
- Dónde se procesa y cuánto tiempo se guarda el audio.
