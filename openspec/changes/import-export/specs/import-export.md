# Spec: import-export (change import-export)

## Requirement: exportar
- `GET /me/export` → JSON `its-done-export` v1 con todas las listas (orden, color, archivada, reutilizable, Entrada,
  padre por índice), tareas (orden y campos de planificación, repetición, completada con fecha, estrella, etiquetas
  por nombre, subtareas, recordatorio pendiente) y etiquetas (nombre, color). Solo datos del usuario; sin sesión `401`.
- `GET /me/export?format=csv` → `text/csv` con cabecera fija y una fila por tarea; valores con `=+-@` al inicio
  prefijados con `'`. Otro `format`: `422`.

## Requirement: importar
- `POST /me/import` con un archivo válido añade listas, tareas, subtareas, etiquetas nuevas y recordatorios futuros;
  devuelve los conteos. Exportar → importar en otra cuenta → exportar conserva nombres, jerarquía, campos y
  etiquetas (reutilizando las del mismo nombre).
- Formato o versión desconocidos, nombres/títulos fuera de rango, hora sin fecha, padre inválido o de más de un
  nivel: `422 invalid_input`, sin cambios. Superar un límite: `422 quota_exceeded`, sin cambios.
