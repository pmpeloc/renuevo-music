# Registro del equipo y organización semanal

**Estado:** aprobado por Misael el 31/12/2026 (enfoque por etapas y este documento).
Lo marcado con **[propuesta]** lo decidió Claude Code.

## Para qué

Que Misael no tenga que recordarle a cada uno lo que le toca, y que toda la comunicación del equipo pase por la app. Hoy solo 6 de 23 perfiles
tienen los avisos activados, 1 tiene el registro vocal y no hay ninguna melodía cargada.

**Funciona si** el martes a la noche están los directores y las canciones de la semana sin que Misael le haya escrito a nadie.
**Fracasa si** alguien quiere cumplir y la app no lo deja, o si los avisos cansan tanto que la gente los apaga.

## Lo que decidió Misael

- La app la usan todos. Cada perfil muestra la lista de lo que esa persona tiene que completar, con su instructivo.
- A quien no completó le llega un aviso todos los días hasta que lo haga.
- Desde el **lunes 11/1/2027** (era el 4/1; Misael lo pasó el 2/1, porque nadie había completado los pasos), quien tiene algo pendiente no puede armar su lista cuando le toca dirigir.
- Alex es la persona encargada de quienes cantan: define quién dirige y tiene a cargo el coro.
- Domingo a la noche: directores definidos. Lunes, o martes a más tardar: canciones cargadas, con avisos más insistentes el martes.
- Tres canciones por director, las que más dirige.
- Por ahora **no**: definir músicos por día (Rodrigo, a futuro) ni ingreso con Google.

## Enfoques

1. **A. Por etapas (elegido).** Primero la lista guiada, después el bloqueo y el aviso diario, después la semana. Cada etapa se publica y se usa sola.
2. **B. Todo junto.** Un solo anuncio, pero no llega bien al lunes 4.
3. **C. Sin bloqueo.** Lo más simple, pero depende de la voluntad de cada uno.

## Límite conocido

Elegir un perfil no es identificarse. Los encargos y el bloqueo son de la pantalla: alguien puede entrar con otro perfil y saltearlos. Misael lo aceptó
al dejar el ingreso con Google para más adelante. No se guarda ningún dato sensible nuevo.

## Etapa 1: «Lo que te falta» (en producción el sábado 2/1)

### Los pasos y cuándo se dan por hechos

| Paso | A quién | Hecho cuando |
| --- | --- | --- |
| 1. Activá los avisos | Todos | Hay una suscripción de esa persona **y** tocó «Sí, me llegó» después de un aviso de prueba que viajó por el servidor |
| 2. Tu foto y qué hacés en el equipo | Todos | Tiene foto y eligió al menos una opción: «Dirijo», «Canto en el coro», «Toco un instrumento» (con cuál), «Otra tarea» (sonido, medios) |
| 3. Tu registro vocal | Quien dirige o canta en el coro | `voice_low` y `voice_high` cargados |
| 4. Cantá tus canciones | Quien dirige | Cantó tres canciones distintas de las que dirigió (`key_attempts.status` en `listened` o `sung`: no hace falta tocar después el piano) y su melodía quedó guardada |

- **A quién le toca** sale de lo que eligió en el paso 2 **o** de haber estado en ese rol en los últimos 90 días o en un servicio que viene. Así nadie se saca
  una tarea destildando una opción. **[propuesta]**
- **Paso 4:** propone las tres que más dirigió, y vale cualquier otra que haya dirigido. Solo cuentan las que se pueden cantar en la app, es decir, con acordes
  suficientes: si tiene menos de tres, alcanza con esas; si no tiene ninguna, el paso no aparece. Cada una lleva a `/registro-vocal?cancion=<id>`.
  **[propuesta]**
- **La melodía** es una por canción y para todos: si otra persona ya la guardó, alcanza con cantarla. Si la app no quedó segura del tono, también alcanza, para no
  pedirle un teclado a quien no tiene. El instructivo nombra el botón de guardar. **[propuesta]**
- **Si la suscripción vence,** el paso 1 vuelve a quedar pendiente y la app lo explica: «Dejaron de llegarte los avisos. Activalos de nuevo.» No bloquea, porque
  puede pasar sin que la persona haga nada. **[propuesta]**
- **Mirar otro perfil no le saca los avisos a nadie.** Hoy, al abrir la app con otro perfil, los avisos de ese celular pasan solos al último. Cambia: solo se
  mudan cuando alguien toca «Activar avisos» con su perfil. **[propuesta]**
- El resultado se calcula cada vez a partir de los datos. No se guarda ningún «completo».

### Cómo se ve

En Perfil, arriba de todo. En Inicio, una tarjeta corta con lo mismo hasta completarlo; después desaparece.

```
┌──────────────────────────────────────┐
│ Lo que te falta               2 de 4 │
│ ✓ Activá los avisos                  │
│ ✓ Tu foto y qué hacés en el equipo   │
│ ○ Tu registro vocal        3 minutos │
│   Necesitás un lugar sin ruido.      │
│   [ Empezar ]     ¿Cómo se hace?     │
│ ○ Cantá tus canciones         0 de 3 │
└──────────────────────────────────────┘
```

- Está abierto el primer paso pendiente; los demás se abren al tocarlos.
- «¿Cómo se hace?» abre una hoja con el instructivo: 3 a 5 renglones numerados con los nombres exactos de los botones. Son textos, no videos. **[propuesta]**
- Al volver de un paso, la lista se actualiza sola.

### Avisos según el celular

| Situación | Qué muestra |
| --- | --- |
| iPhone sin la app instalada | Hoy Perfil esconde la opción. Pasa a explicar: Compartir → «Agregar a inicio» → abrir desde el ícono → activar |
| iPhone con iOS anterior a 16.4 | «Este iPhone no recibe avisos. Actualizalo o avisale a Alex.» Alex lo marca en Equipo como «No puede recibir avisos» y el paso queda hecho |
| Android | Botón «Activar avisos»; la instalación se ofrece, pero no es obligatoria |
| Permiso bloqueado | Cómo desbloquearlo desde la configuración, sin botón que no haga nada |
| Tocó «No me llegó» | Revisar volumen, modo No molestar y ahorro de batería, y «Mandar otro» |

## Etapa 2: aviso diario, bloqueo y encargados (en producción el domingo 3/1)

- **Encargados.** Misael (general) y Alex (quienes cantan) se marcan en la base una sola vez. Rodrigo no se marca todavía. Solo ellos ven «Equipo» en el menú.
- **Pantalla «Equipo».** Cada persona con lo que le falta. Por persona: «Habilitar esta semana» y «No puede recibir avisos» y «No participa por ahora».
  Esta última apaga recordatorios y bloqueo, y se saca sola si la ponen en un servicio.
  Arriba, «Copiar mensaje»: un texto para WhatsApp con el instructivo, para quienes no tienen avisos y por eso no se enteran por la app. **[propuesta]**
- **Aviso diario a las 20 (lunes, martes, miércoles y viernes) y a las 12 (jueves, sábado y domingo, que hay servicio),** a quien tenga algo pendiente: nombra el próximo paso y lo abre. Uno por día como máximo.
- **Bloqueo desde el lunes 11/1 a las 0, hora argentina,** con cualquiera de los cuatro pasos pendiente, como lo pidió Misael. En la lista de un director con pendientes, «Agregar canción» se reemplaza por «Para armar tu lista
  te falta: …», con el botón al paso. Manda quién dirige esa lista, no quién la está cargando. Lo ya cargado se ve, se edita y se ensaya como siempre.
  **[propuesta]**
- **«Habilitar esta semana»** levanta el bloqueo hasta el domingo a las 24. Queda registrado quién habilitó.
- **Si no se pueden leer los datos, no bloquea:** un problema de conexión nunca deja a alguien sin su lista.

## Etapa 3: la semana (en producción antes del domingo 10/1)

**Cambio aprobado por Misael el 2/1/2027, y es lo que se publicó:** un aviso a Alex el lunes y uno a cada quien dirige dos días antes de su servicio, solo si falta algo y en los
horarios del aviso diario. Reemplaza la tabla de abajo; el aviso al asignar, el resumen del martes y la semana en Equipo quedan sin hacer.

La semana va de lunes a domingo. Cuentan jueves, sábado y domingo general. Domingo de niños no, porque nunca tuvo directores cargados. **[propuesta]**

| Cuándo | A quién | Solo si |
| --- | --- | --- |
| Domingo 20 h | Alex | Falta definir quién dirige en algún servicio de la semana que empieza |
| Lunes 10 h | Alex | Sigue faltando |
| Al asignar a alguien | Esa persona | Le toca dirigir: qué día y hasta cuándo tiene para cargar su lista |
| Lunes 19 h | Quien dirige | No cargó ninguna canción |
| Martes 10, 15 y 20 h | Quien dirige | Sigue sin cargar |
| Martes 21 h | Alex y Misael | Resumen de quiénes faltan |

- «Lista cargada» es tener al menos una canción propia en ese servicio. **[propuesta]**
- En Equipo, Alex ve la semana con sus huecos y abre desde ahí la hoja de equipo que ya existe.
- Editar el equipo sigue abierto para todos, como hoy; el recordatorio es lo que recae en Alex. **[propuesta]**
- El aviso diario del registro no se manda a quien ese día ya recibió uno de su lista.

## Datos

Una migración que solo agrega. En `profiles`: `duties text[]`, `push_confirmed_at`, `lead` (`general`, `cantantes`), `unlocked_until date`, `unlocked_by`,
`paused_at`, `no_push_at`. Tabla nueva `reminders_sent` (`profile_id`, `kind`, `day`, únicos los tres): evita que un aviso salga dos veces si el programador se repite.

## Envío programado

`crons` en `vercel.json`, que llaman a `/api/recordatorios` con `CRON_SECRET`. Los horarios van en UTC (Argentina es UTC−3). Según el plan de Vercel pueden salir
hasta 59 minutos después: los textos no mencionan la hora. Confirmar el plan y sus límites antes de programar. `/api/push` suma el envío a personas puntuales.

## Fuera de esta entrega

Músicos por día, ingreso con Google, avisos por WhatsApp o mail automáticos, estadísticas de cumplimiento y cambios en cómo se mide la voz.

## Cómo se prueba

- Unitarios de la regla: qué le toca a cada uno, qué falta, cuándo bloquea (23:59 del domingo y 0:00 del lunes, hora argentina), habilitación vencida y quién
  recibe cada aviso. Sin enviar nada real.
- En navegador: la lista con 0, 2 y 4 pasos; iPhone sin instalar; permiso bloqueado; director bloqueado, habilitado y sin conexión.
- En producción, antes de anunciar: un aviso real solo a Misael.
- Cada etapa termina con el mensaje de WhatsApp para el equipo.

## Antes de publicar, con el OK de Misael

Correr la migración, marcar a los encargados, cargar `CRON_SECRET` y publicar cada etapa.
