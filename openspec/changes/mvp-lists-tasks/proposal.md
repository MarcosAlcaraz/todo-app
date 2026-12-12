# mvp-lists-tasks

**Objetivo:** Listas de tareas y CRUD de tareas, con el grupo plegable de completadas con texto tachado, y cifrado en reposo de los datos de usuario.

## User Stories

- **US 30.1 — Varias listas de tareas** (Full-Stack Developer)
  1. Dado un usuario nuevo, cuando entra por primera vez, entonces tiene una lista inicial llamada `Tareas`.
  2. Dado un usuario con sesión, cuando crea una lista, la renombra y la borra confirmando, entonces la lista aparece, cambia de nombre y desaparece junto con sus tareas.
  3. Dado dos usuarios distintos, cuando uno pide `GET /api/v1/lists/{id}` de una lista del otro, entonces recibe 404.
- **US 30.2 — Agregar, modificar, completar y borrar tareas** (Full-Stack Developer)
  1. Dado una lista abierta, cuando escribe un título y presiona Enter, entonces la tarea aparece al final de las pendientes de esa lista.
  2. Dado una tarea existente, cuando edita su título y sus notas, entonces los cambios se guardan y siguen ahí al recargar la página.
  3. Dado una tarea pendiente, cuando la marca como completada, entonces pasa al grupo `Completadas` al final de la lista, con el texto tachado.
  4. Dado el grupo `Completadas` con tareas, cuando hace clic en su encabezado, entonces el grupo se pliega o despliega y muestra cuántas tareas contiene.
  5. Dado una tarea completada, cuando la desmarca, entonces regresa a las pendientes en su posición de orden libre anterior.
  6. Dado una tarea existente, cuando la borra, entonces desaparece y `GET /api/v1/tasks/{id}` responde 404.
- **US 30.6 — Cifrado de los datos de usuario** (Back-end Developer)
  1. Dado una tarea creada con el título `Comprar leche` y notas, cuando se consulta su fila directamente en PostgreSQL, entonces el título, las notas y el nombre de la lista están cifrados y el texto no aparece en claro.
  2. Dado varias tareas creadas, cuando se hace un volcado de la base con `pg_dump`, entonces ningún título, nota ni nombre de lista aparece en claro en el volcado.
  3. Dado la API con su clave `DATA_ENCRYPTION_KEY`, cuando el usuario pide sus tareas, entonces las recibe descifradas.
  4. Dado un valor cifrado alterado directamente en la base, cuando la API lo lee, entonces detecta la alteración (cifrado autenticado), registra el error y no devuelve el dato alterado.
  5. Dado la API sin `DATA_ENCRYPTION_KEY` o con una clave inválida, cuando arranca, entonces se niega a arrancar con un mensaje claro.

Fuente: `docs/features/mvp/PRDs/PRD_TodoApp_2026-12-11_v2.md`.

Ver `docs/features/mvp/changes_plan/openspec-changes-creation-v2.md`, sección 4 (detalle del change 03).

> Este proposal es un stub. El planner del harness lo completa (design.md, tasks.md) antes de implementar.
