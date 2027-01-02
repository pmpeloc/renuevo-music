# Modo Multitrack, transmisión y ajustes en la nube

Pedido de Misael (2027-01-02): «avanza con todo lo que te pedí». Las ministraciones y las repeticiones en vivo se resuelven la semana siguiente.

## Qué hace

1. **Ajustes en la nube.** Lo que cada persona elige queda en su perfil: cómo lee, el sonido del Modo Ensayo, la banda del video, el metrónomo, los tonos y el capo de las canciones que dirige otro (el suyo ya estaba). Los tamaños de letra se guardan aparte para celular y pantalla grande. En el dispositivo quedan los avisos y el perfil abierto.
2. **Play en la lista de un servicio.** Con pistas pregunta: Multitrack o Manual. Sin pistas abre la vista de siempre.
3. **Transmisión.** Un dispositivo en Multitrack puede transmitir: el sonido sale solo ahí. Los demás siguen el avance, el tono y el cambio de canción, cada uno con su capo y su forma de leer. Si se corta internet siguen solos desde lo último que llegó.
4. **Letra en Presenter.** La misma transmisión lleva la diapositiva que toca, en el orden en que se canta. El contrato está en `docs/transmision.md`; la parte de Presenter la hace su sesión.

## Cómo

- `profile_settings`: una fila por ajuste. El teléfono sigue leyendo de `localStorage`; `settingsSync.ts` compara lo local, lo último sincronizado y la nube. Gana lo que cambió; si cambiaron los dos, lo de este dispositivo. La primera vez gana la nube.
- Transmisión por Supabase Realtime (broadcast), un canal por servicio, sin guardar nada en la base. Cada 2 segundos y en cada cambio va el estado entero, así quien entra tarde se pone al día. Los relojes se alinean midiendo ida y vuelta.
- Si dos transmiten, vale quien empezó último; el otro deja de transmitir.

## Otras opciones

- Transmitir el audio a los demás: llega tarde y distinto a cada uno; descartado.
- Guardar el avance en una tabla: más lento y gasta la base; descartado.

## Afuera

Repetir o saltear partes en vivo, cuántos están siguiendo, y permisos de quién puede transmitir (llega con el registro).
