# QA manual contra producción

La secuencia autoritativa está en [`$renuevo-production-qa`](../.agents/skills/renuevo-production-qa/SKILL.md). Invocarla después de un despliegue autorizado para validar `https://music.elrenuevo.ar` mediante un navegador real.

Cada ejecución usa un único identificador UTC `QA_AUTOMATION_<timestamp>`, con timestamp `YYYYMMDDTHHMMSSZ`, en todos los perfiles y canciones creados.

Para las preferencias por perfil, crear `<identificador> Perfil director`, registrarlo en el inventario y renombrarlo a `<identificador> Perfil editado`, actualizando ese registro. Crear y registrar inmediatamente `<identificador> Perfil alterno`: son dos perfiles QA distintos con el mismo identificador. En la canción nueva, confirmar que «Crear canción nueva» oculta el buscador del catálogo, pegar y comprobar la persistencia de un enlace de YouTube, y guardar tono y comentario personal distintos para cada perfil. Al alternarlos, cada uno debe recuperar solamente sus propios valores.

## Reglas de seguridad

- Interactuar solo con la UI visible del navegador.
- No usar Playwright, Selenium, consola de desarrollo, API directa ni acceso directo a Supabase.
- No ejecutar en paralelo.
- Eliminar únicamente elementos cuyo texto visible contenga exactamente el identificador de la ejecución.
- Intentar y verificar la limpieza incluso cuando falle un caso funcional.
- En el caso 8, eliminar primero el perfil director/editado inventariado y verificar su ausencia por nombre completo; después eliminar y verificar del mismo modo `<identificador> Perfil alterno`. Solo entonces buscar el identificador global. Si el renombrado falla o se interrumpe antes de confirmarlo, probar los dos nombres registrados (`<identificador> Perfil editado` y `<identificador> Perfil director` como fallback); tocar solo coincidencias con el identificador exacto.

## Menú

- En el celular, la barra tiene Inicio, Canciones, Modo ensayo, Registro vocal y Ver más. A 360 px de ancho se leen enteros, los largos en dos renglones.
- «Ver más» abre Modo Escucha, Métricas y Perfil, y queda marcado al entrar en cualquiera de los tres.
- En la computadora están todos en la barra lateral, con el perfil al pie y sin «Ver más».

## Modo ensayo

Con el sonido encendido, en `/cantar`, sin guardar tiempos de canciones reales: lo de «Guardar para todos» no se puede borrar desde la UI, salvo borrando la canción. Para probarlo, usar la canción QA de la ejecución, con acordes cargados.

- Inicio muestra «Modo ensayo», con «En prueba», debajo del próximo servicio, y abre el selector.
- En un servicio, cada canción tiene el ícono de Modo ensayo, en la compu y en el celular. A 360 px de ancho entran el número, el título en dos renglones, el tono y los tres botones, sin desbordar. En la compu, a 1280 px, el título también usa dos renglones.
- Desde ahí abre en el tono de ese servicio. La flecha de arriba y el atrás del celular vuelven a la misma lista, también mientras carga, con error y en una canción sin acordes. «Cargar los acordes» y «Editar acordes» también vuelven al servicio.
- Con la canción QA en dos servicios próximos, abierta desde el más lejano: abajo se ve el día de ese, y «Voy a cantar en…» cambia solo ese. En un servicio que ya pasó no aparece esa barra.
- Al empezar se escucha el tono, la cuenta 3, 2, 1 y el piano; la marca pasa de línea a tiempo y la lista la sigue.
- Tocar otra línea, dos veces seguidas: suena una sola vez, desde esa línea.
- «Me queda alto», «Me queda bajo», «Más lento» y «Más rápido» se escuchan en el compás siguiente y se ven arriba.
- «Parar», «Atrás», bloquear el celular y una llamada cortan todo, y después se puede empezar de nuevo.
- Los volúmenes siguen iguales al volver a abrir. En «Sonido» se ven los créditos del piano y de los ritmos.
- Percusión: la primera vez, «Cajón» y «Shaker» vienen apagados y todo suena como siempre. Al prenderlos se bajan una vez y entran en el compás siguiente; en la cuenta no suenan.
- Con la percusión sonando, abajo se ve en qué parte va. «Callar» y «Que vuelva» hacen efecto en el compás siguiente, y al parar se olvida. En 360 × 640 la letra sigue teniendo lugar.
- Percusión sin tempo cargado o en 6/8: los botones están deshabilitados y dicen por qué.
- «Ritmo, para todos», solo en la canción QA: otra persona lo ve al abrirla, y «Corregir tiempos» no lo borra.
- En un celular de gama baja, un minuto entero sin cortes, sin percusión y con el cajón y el shaker. Es lo que arregló el motor de audio propio.
- Después de tocar 10 segundos o más y parar, Métricas muestra ese celular en «Sonido por celular».
- Sin internet, con la percusión ya bajada: suena. Si no se había bajado: el piano sigue y el panel ofrece «Probar de nuevo».
- En la canción QA, «Corregir tiempos» guarda y otra persona lo ve al abrirla. En un servicio, el tono y el historial no cambian.

## Registro vocal

En un celular de verdad y con auriculares desconectados. Medir y borrar «Mi voz» solo en el perfil QA: al borrar ese perfil se van también sus pruebas.

- Antes de pedir el micrófono dice «Se analiza en tu celular. Tu voz no se guarda ni se envía».
- «Medir mi voz»: la grave, la aguda y guardar. Se ve igual en «Registro vocal» y en Perfil; «Borrar» la saca de los dos.
- «Sacar mi tono»: elegir la canción, cantar una estrofa y el coro, «Listo» recién se activa a los 10 segundos de voz. Abre Modo ensayo en el tono que salió, y el piano se escucha por el parlante.
- «No sé mi tono», desde Modo ensayo, hace lo mismo.
- Sin permiso de micrófono, en silencio, con una llamada o al bloquear el celular: lo dice, descarta lo grabado y deja empezar de nuevo.
- En una canción sin acordes, el piano toca una vuelta de acordes en ese tono.

## Tono recomendado

Solo con la canción QA y el servicio QA: la melodía y las respuestas son para todos y cambian lo que se recomienda.

- Al elegir la canción QA en un servicio, debajo de «Tono» dice que todavía no conoce la melodía. «Cargar la melodía» pide el tono, la nota más grave y la más aguda, y al guardar recomienda un tono.
- «Usar…» solo cambia lo elegido en el formulario; se guarda con el botón de siempre. Con otro tono puesto, dice si queda alto o bajo.
- Con «Mi voz» medida en el perfil que dirige, el tono se corre hasta dos semitonos o avisa que a esa voz no le queda.
- En Modo ensayo, sin la melodía: con un tono ya usado dice «Tu último tono en esta canción»; sin ninguno, «Todavía no conozco esta melodía».
- En Modo ensayo se ve con el piano parado. Después de «Sacar mi tono», «Guardar la melodía» la deja para todos.
- «¿Cómo cantó la gente?» aparece desde el día del servicio y no antes, con todas las canciones. Tocar de nuevo la misma respuesta la borra. El tono, el historial y los avisos del equipo no cambian.
- Con la canción QA sin tono, Fuerte, Normal y Le costó están apagados hasta tocar «¿En qué tono la cantaron?». Elegir el tono y salir sin contestar no guarda nada. Con respuesta, al volver a entrar se ven el tono y la respuesta, y «Cambiar» la guarda con el tono nuevo. La canción sigue sin tono en el servicio.
- Si después se le pone otro tono en el servicio, la respuesta deja de verse; con el mismo, se ve.
- Al terminar, dejar las respuestas sin marcar; borrar la canción QA se lleva su melodía.

## Resultados

- `PASS`: casos ejecutados correctos y limpieza verificada.
- `FAIL`: existe un fallo funcional, pero la limpieza fue verificada.
- `FAIL-CLEANUP`: no se pudo completar o verificar la limpieza; tiene prioridad.
- `BLOCKED`: no es seguro iniciar o continuar sin afectar datos ajenos.

Conservar el reporte Markdown como evidencia. Si hay residuos, escalar de inmediato el identificador exacto, tipo de dato, texto visible, última URL y pasos de limpieza pendientes. Retirar esos datos solo desde la UI y no cerrar el incidente hasta verificar su ausencia en el listado correspondiente.
