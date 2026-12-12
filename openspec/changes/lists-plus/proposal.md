# lists-plus

**Objetivo:** listas más útiles y etiquetas administrables: color, archivo, progreso y sublistas; listas
reutilizables; renombrar, recolorear, reordenar y fusionar etiquetas; y deshacer al completar o borrar tareas. En la
API, la web y la app Android. Inspirado en OpenTodo (#9, #14, #17, #19); implementación propia.

## User Stories

- **US L1 — Color, archivo y progreso** (Usuario)
  1. Dado una lista, cuando le elijo un color de la paleta (o ninguno), entonces se ve como punto junto al nombre.
  2. Dado una lista, cuando la archivo, entonces sale de la barra lateral y aparece en «Archivadas», desde donde la
     restauro; sus tareas no se pierden.
  3. Cada lista muestra su progreso: tareas completadas de las totales.
- **US L2 — Sublistas** (Usuario)
  1. Dado una lista sin padre y sin hijas, cuando la pongo dentro de otra lista de primer nivel, entonces aparece
     sangrada bajo ella. Solo hay un nivel; la API rechaza ciclos y anidar más (`invalid_input`).
  2. Borrar o archivar la lista padre deja a sus hijas en primer nivel (borrar) o las archiva con ella (archivar).
- **US L3 — Listas reutilizables** (Usuario)
  1. Dado una lista marcada como reutilizable (p. ej. «Maleta»), cuando pulso «Reiniciar», entonces todas sus tareas y
     subtareas vuelven a pendientes.
- **US L4 — Administrar etiquetas** (Usuario)
  1. En «Etiquetas» veo todas mis etiquetas con su número de tareas; puedo renombrarlas, cambiarles el color,
     reordenarlas (el orden se respeta en todos los selectores) y borrarlas.
  2. Cuando fusiono A en B, las tareas de A pasan a tener B y A desaparece.
- **US L5 — Deshacer** (Usuario)
  1. Al completar o borrar una tarea aparece un aviso con «Deshacer» durante unos segundos; si lo pulso, la tarea
     vuelve a como estaba (el borrado no llega al servidor hasta que el aviso se cierra).

Fuera de alcance: compartir listas, más de un nivel de anidación, deshacer cambios de texto.
