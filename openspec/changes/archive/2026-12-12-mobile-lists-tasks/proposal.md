# mobile-lists-tasks

**Objetivo:** que la app Android sirva para el uso diario: ver y gestionar listas, tareas, subtareas, estrella
y etiquetas contra la API que ya usa la web. Sin cambios en la API.

Fase 2 de 4 del plan móvil: `mobile-foundation` → **`mobile-lists-tasks`** → `mobile-reminders`
(notificaciones locales) → `mobile-distribution` (aviso de versión nueva).

## User Stories

- **US M2.1 — Listas** (Usuario)
  1. Dado una sesión abierta, cuando abre la app, entonces ve sus listas en el orden de la web y puede
     refrescarlas deslizando hacia abajo.
  2. Dado la pantalla de listas, cuando crea una lista con un nombre válido, entonces aparece al final; con
     nombre vacío, demasiado largo o al llegar al máximo ve el motivo en su idioma.
  3. Dado una lista, cuando la renombra, entonces se guarda el nuevo nombre.
  4. Dado una lista, cuando la borra y confirma, entonces desaparece junto con sus tareas.
- **US M2.2 — Tareas de una lista** (Usuario)
  1. Dado una lista abierta, cuando carga, entonces ve las tareas pendientes en orden (agrupadas por etiqueta
     o estrella si la lista lo tiene configurado) y un grupo plegable «Completadas (n)».
  2. Dado el campo de agregar, cuando escribe un título y envía, entonces la tarea se crea al final.
  3. Dado una tarea, cuando la marca o desmarca, o le pone o quita la estrella, entonces el cambio se ve al
     instante y se guarda; si falla, se revierte y se avisa.
  4. Dado el buscador, cuando escribe, entonces ve solo las coincidencias (título y notas), con la opción de
     incluir completadas.
  5. Cada fila muestra estrella, etiquetas y el avance de subtareas `hechas/total`.
- **US M2.3 — Detalle de una tarea** (Usuario)
  1. Dado una tarea, cuando abre su detalle, entonces puede editar título y notas, marcarla y ponerle estrella.
  2. Puede agregar, completar y borrar subtareas.
  3. Puede asignar o quitar etiquetas existentes y crear una etiqueta nueva con un color de la paleta.
  4. Puede moverla a otra lista y borrarla tras confirmar.
- **US M2.4 — Cuenta** (Usuario)
  1. Dado la pantalla de cuenta, entonces ve su usuario y el servidor, y puede cambiar de servidor o cerrar
     sesión.

Fuera de alcance: reordenar arrastrando, cambiar el modo de agrupación de una lista, renombrar o borrar
etiquetas (se hacen desde la web), recordatorios (fase 3) y uso sin conexión.
