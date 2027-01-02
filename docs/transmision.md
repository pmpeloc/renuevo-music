# Transmisión del Modo Multitrack

Lo que manda el dispositivo que transmite, para las pantallas que lo siguen y para **Renuevo Presenter**. Es un contrato: no cambiar ni sacar campos de un solo lado. Agregar campos sí se puede.

## Dónde

Supabase Realtime, *broadcast*, en el proyecto de Renuevo Music. La dirección y la clave pública son `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_ANON_KEY`. No se guarda nada en la base.

- Canal: `multitrack-<id del servicio>`, el mismo `id` que devuelve `GET /api/presenter/servicios`.
- Evento `estado`: el estado entero. Sale en cada cambio y cada 2 segundos.
- Evento `quien`: lo manda quien recién entra, `{from, t}` (`from`: un nombre propio al azar; `t`: su hora en milisegundos). Quien transmite contesta enseguida con un `estado` que trae `echo: {to, t}`.

## El estado

| Campo | Qué es |
|---|---|
| `v` | `1`. Si es otro número, no usarlo. |
| `from`, `name` | El dispositivo que transmite y el nombre de la persona. |
| `since` | Cuándo empezó, en milisegundos. Si llegan de dos dispositivos, vale el `since` más alto. |
| `sentAt` | La hora del que transmite al mandarlo, en milisegundos. Los relojes pueden no coincidir. |
| `serviceId`, `itemId`, `songId`, `title` | Qué canción, con los mismos ids de `/api/presenter/servicios`. |
| `key`, `bpm` | Tono y velocidad en que suena. |
| `playing` | Está sonando. |
| `at`, `speed` | Por qué segundo del video iba en `sentAt`, y a qué velocidad avanza. |
| `line` | El renglón de ahora, contando las repeticiones. |
| `slide` | La diapositiva de ahora, o `null` si no está sonando. |
| `over` | `true`: terminó la transmisión. |

`slide` es `{n, total, part, text, next}`: qué número es desde 0 en el orden en que se canta, cuántas hay, la parte («Coro»), el texto de hasta dos renglones separados por `\n` y el de la próxima que tenga letra. `text` vacío quiere decir que esa parte no se canta.

## Cómo usarlo en Presenter

- Mostrar `slide.text` cuando cambia `itemId` o `slide.n`. Llega medio pulso antes de que entre la voz.
- El texto ya viene en orden y con repeticiones: no hace falta buscarlo en la canción de la biblioteca.
- Con `text` vacío no hay letra para mostrar. Con `slide` en `null` está parada: esperar un segundo antes de sacar la letra, porque al saltar a otra parte se corta un instante.
- Si pasan 7 segundos sin recibir nada, se cortó internet: dejar lo que está y avisarle al operador.
- Tiene que poder prenderse y apagarse, y el operador siempre puede tomar el control.
- El canal es abierto, como los demás datos de la app: cualquiera con la clave pública podría mandar algo. Hasta que haya cuentas, prenderlo solo durante la reunión.
