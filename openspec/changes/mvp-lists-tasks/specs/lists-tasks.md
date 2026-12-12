# Spec — listas y tareas

## Requirement: lista inicial (US 30.1)
- WHEN un usuario se registra THEN existe una lista `Tareas` suya (AC-30.1.1).

## Requirement: gestión de listas (US 30.1)
- WHEN el usuario crea, renombra y borra confirmando una lista THEN aparece, cambia de nombre y
  desaparece junto con sus tareas (AC-30.1.2).
- WHEN un usuario pide `GET /api/v1/lists/{id}` de una lista de otro THEN recibe 404 (AC-30.1.3).

## Requirement: tareas (US 30.2)
- WHEN escribe un título y presiona Enter THEN la tarea queda al final de las pendientes (AC-30.2.1).
- WHEN edita título y notas THEN persisten tras recargar (AC-30.2.2).
- WHEN marca una tarea THEN pasa a `Completadas` al final, con el texto tachado (AC-30.2.3).
- WHEN hace clic en el encabezado de `Completadas` THEN se pliega o despliega y muestra el conteo (AC-30.2.4).
- WHEN desmarca una completada THEN vuelve a su posición libre anterior (AC-30.2.5).
- WHEN borra una tarea THEN `GET /api/v1/tasks/{id}` responde 404 (AC-30.2.6).

## Requirement: límites (D-013)
- Más de 100 listas por usuario o 2 000 tareas por lista, o un campo fuera de rango ⇒ 422.
