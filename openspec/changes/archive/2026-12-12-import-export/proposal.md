# import-export

**Objetivo:** que los datos sean del usuario: exportar toda la cuenta (JSON para restaurar, CSV para hojas de
cálculo) e importar una copia en cualquier cuenta o servidor. En la API, la web y la app Android. Inspirado en
OpenTodo (#41); implementación propia.

## User Stories

- **US E1 — Exportar** (Usuario)
  1. En Ajustes (web) descargo un JSON con todas mis listas (sublistas, color, archivadas), tareas (notas, fechas,
     prioridad, repetición, estrella, completadas), subtareas, etiquetas y recordatorios pendientes; o un CSV con una
     fila por tarea.
  2. En Android, «Exportar (JSON)» en Cuenta abre el menú de compartir del sistema con el archivo.
- **US E2 — Importar** (Usuario)
  1. Elijo un JSON exportado (web o Android) y se añade a mi cuenta sin borrar nada: las etiquetas con el mismo nombre
     se reutilizan, la Entrada importada llega como lista normal y solo vuelven los recordatorios que aún pueden sonar.
  2. Si el archivo no es válido o supera los límites de la cuenta, no se importa nada y se me dice por qué.

Fuera de alcance: importar desde otras apps (Todoist, Microsoft To Do), sincronización programada, adjuntos.
