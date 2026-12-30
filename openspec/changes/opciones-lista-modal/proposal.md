# Change: opciones-lista-modal

## Por qué

Pedido del usuario del 2026-12-30: las opciones de la lista también deben abrirse en una modal, como la tarea. Hasta
ahora se desplegaban encima de las tareas y las empujaban hacia abajo.

## Qué cambia (web)

- «Opciones de la lista» y «Compartir / Personas» se abren en la misma modal que la tarea: centrada en pantallas anchas y
  hoja desde abajo en el teléfono. Se cierran con «Cerrar», Escape o un clic fuera.
- Desde el menú «⋮» de una lista se abren sin salir de la lista que se está viendo.
- Los cambios se guardan al hacerlos, como antes. Archivar o salir de la lista cierra la modal.
- La app Android ya mostraba estas opciones en una ventana: no cambia.

La modal de la tarea pasa a ser un componente común (`features/modal/Modal.tsx`).

## Criterios de aceptación

- C1: color, lista superior, reutilizable, archivar y personas funcionan igual desde la modal.
- C2: Escape en la confirmación de «Salir de la lista» solo cierra la confirmación.
