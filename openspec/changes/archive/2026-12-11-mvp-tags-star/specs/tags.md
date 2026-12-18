# Spec — etiquetas

## Requirement: crear etiquetas (US 40.1)
- WHEN el usuario con sesión crea una etiqueta con nombre y color THEN la etiqueta queda disponible para
  todas sus listas (las etiquetas son del usuario, no de una lista) (AC-40.1.1).

## Requirement: asignar etiquetas a una tarea (US 40.1)
- WHEN el usuario asigna dos etiquetas a una tarea THEN la tarea muestra ambas con su color, también tras
  recargar (AC-40.1.2).

## Requirement: borrar una etiqueta en uso (US 40.1)
- WHEN el usuario borra una etiqueta asignada a tareas THEN desaparece de todas ellas y las tareas siguen
  existiendo (AC-40.1.3).

## Requirement: aislamiento y límites
- Una etiqueta o tarea de otro usuario responde 404; asignar la etiqueta de otro usuario ⇒ 404.
- Nombre 1–50 caracteres tras `trim`, color `#RRGGBB`, máximo 100 etiquetas por usuario (`quota_exceeded`),
  máximo 20 etiquetas por tarea ⇒ 422.
