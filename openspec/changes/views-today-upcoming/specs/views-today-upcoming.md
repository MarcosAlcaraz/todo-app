# Spec: views-today-upcoming (change views-today-upcoming)

## Requirement: Entrada
- Toda cuenta tiene exactamente una lista con `inbox: true`; `ListDto` incluye `inbox`.
- `DELETE /lists/:id`, `PATCH { archived: true }` o `PATCH { parentId: <uuid> }` sobre la Entrada: `422`.
- `PATCH { parentId: <Entrada> }` en otra lista: `422`.

## Requirement: vistas
- `GET /views/today?today=D`: pendientes, `due_date <= D`, `someday = false`, `start_date` nulo o `<= D`, en listas no
  archivadas del usuario.
- `GET /views/upcoming?today=D&days=N`: pendientes, `D < due_date <= D+N`, `someday = false`, `start_date` nulo o
  `<= D+N`.
- `GET /views/completed?limit=L&before=T`: completadas con `completed_at < T`, de la más reciente a la más antigua,
  como mucho `L`.
- Validación: `today` con formato `YYYY-MM-DD`, `days` 1–31, `limit` 1–100, `before` ISO; si no, `422`. Vista
  desconocida: `404`.

## Requirement: procesar la Entrada
- Recorre las pendientes de la Entrada de una en una; cada acción (fecha, algún día, mover, completar, borrar) pasa a
  la siguiente; prioridad no avanza; «Saltar» avanza sin cambios.
