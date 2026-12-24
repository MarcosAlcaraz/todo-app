# Change: mobile-ux

## Por qué

Algunas personas encuentran difícil la app Android:

- Las opciones de las listas están escondidas tras una pulsación larga.
- El detalle de la tarea es largo: todo se ve aunque esté vacío, y «Borrar» está al final, junto a «Mover».
- Los campos son genéricos: no dicen qué esperan ni qué pasa después.
- La hora siempre sale en formato de 24 h, aunque el teléfono use 12 h (a. m./p. m.).

## Qué cambia

1. **Hora del sistema.**
   - Las horas (vencimiento, recordatorios, enfoque, sesiones y selectores) siguen el formato de 12 o 24 h del
     teléfono (`expo-localization` `uses24hourClock`).
   - `formatDue` (shared) acepta un formateador de hora opcional; la web no cambia.
2. **Campos informativos.** Un campo único (`TextField`) muestra etiqueta visible, icono, un ejemplo en el
   placeholder, ayuda debajo, el error en rojo y un borde de color al enfocar. Se usa en:
   - inicio de sesión, servidor, contraseña y correo;
   - búsqueda, subtareas, notas y asignación;
   - diálogos (nombre de lista, etiqueta, invitar).
3. **Alta rápida.**
   - Chips Hoy / Mañana / ★ sobre el campo.
   - Fechas en el texto («Pagar luz mañana 9am», «el viernes a las 6 de la tarde»), en español e inglés.
   - Una línea dice cómo se va a crear la tarea.
   - `POST /lists/:id/tasks` ya aceptaba la planificación; la estrella se aplica después de crear.
4. **Inicio.**
   - Las vistas son tarjetas con su número de tareas.
   - Después vienen «Mis listas» y «Compartidas conmigo».
   - Cada lista tiene un botón ⋮ visible con sus opciones.
   - Cuenta es un avatar con iniciales.
5. **Lista.**
   - La búsqueda se pliega tras una lupa en el header.
   - Las opciones de la lista están tras ⋮.
   - Las pantallas vacías dicen qué hacer.
   - En el menú de la lista, «Agrupar por…» explica cada modo.
6. **Filas de tarea.**
   - Deslizar a la derecha completa la tarea; a la izquierda aparecen «Mañana» y «Borrar», con «Deshacer». Usa
     `PanResponder` del core, sin módulo nativo.
   - Lectores de pantalla: las mismas acciones están en `accessibilityActions`.
   - La estrella solo se ve si está marcada.
   - La casilla anima y vibra al completar.
7. **Detalle de tarea.**
   - Orden: título → lista → Planificación → Subtareas → Notas → Recordatorio → Etiquetas → Asignar.
   - Fecha, hora, inicio, repetición y recordatorio son filas compactas: «＋ Añadir …» con ayuda si están vacías, y
     el valor con ✕ si tienen uno.
   - La prioridad explica cada nivel.
   - Inicio y «Algún día» están en «Más opciones».
   - Mover, Enfocarme y Borrar están en el menú ⋮ del header; Borrar va en rojo.
8. **«Deshacer» dura 8 s** (antes 5 s).
9. **Bienvenida** de 4 pantallas, una sola vez por teléfono.

Sin dependencias nativas nuevas (`@expo/vector-icons` es JS + fuente; la vibración usa `Vibration` del core).
App `0.16.0`.

## Criterios de aceptación

- U1: con el teléfono en 12 h, las horas se ven como «9:30 p. m.»; en 24 h, como «21:30».
- U2: «Pagar luz mañana 9am» crea «Pagar luz» para mañana a las 9:00, y la línea de ayuda lo anuncia antes.
- U3: deslizar una tarea a la derecha la completa (con «Deshacer»); a la izquierda, «Mañana» le pone fecha de
  mañana y «Borrar» la oculta con «Deshacer».
- U4: cada lista de inicio tiene ⋮ con sus opciones; el detalle de tarea tiene ⋮ con Mover / Enfocarme / Borrar.
- U5: los campos muestran etiqueta o ejemplo y una ayuda que explica qué escribir.
- U6: la bienvenida aparece la primera vez y no vuelve a salir.

## Ajustes tras probarla (app `0.16.1`)

Comentarios de usuarios sobre la 0.16.0:

- El color de «Mañana» y «Borrar» asomaba por el borde derecho de cada tarea. Ahora solo se ve al deslizar.
- Se quita la línea de ayuda bajo «Agregar una tarea»; solo aparece cuando hay fecha o estrella.
- El campo dice solo «Agregar una tarea».
- Hoy / Mañana / ★ van en una sola fila con desplazamiento horizontal.
- La cuenta tiene un botón «Ver el proyecto en GitHub».
