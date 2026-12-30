# Change: filtro-asignacion

## Por qué

Pedido del usuario del 2026-12-30: en las listas compartidas, poder filtrar por asignaciones.

## Qué cambia (web y app)

- En una lista compartida aparece un filtro: «Todas», «Asignadas a mí», «Sin asignar» y cada persona con tareas asignadas.
  En la web es un selector junto a «Agrupar por»; en la app, una fila de botones sobre las tareas.
- Se aplica a pendientes, completadas y búsqueda, con cualquier agrupación. Las subtareas siguen a su tarea.
- Es de cada quien y temporal: no cambia la lista para los demás y al salir de la lista vuelve a «Todas».
- Si se agrega una tarea que el filtro ocultaría, el filtro vuelve a «Todas» para que se vea.
- Una lista sin compartir no muestra el filtro.

La regla vive en `@todo/shared`. Sin API nueva ni migraciones. App `0.19.0`.

## Criterios de aceptación

- C1: cada opción muestra solo las tareas que le corresponden, también al buscar.
- C2: el progreso de la lista cuenta todas las tareas, no solo las filtradas.
- C3: arrastrar con el filtro puesto respeta el orden de las tareas ocultas.
