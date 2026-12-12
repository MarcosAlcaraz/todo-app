# Spec — subtareas

## Requirement: agregar subtareas (US 30.3)
- WHEN el usuario, con una tarea abierta en su detalle, agrega dos subtareas THEN aparecen en orden bajo
  la tarea y la tarea muestra `0/2` (AC-30.3.1).

## Requirement: completar subtareas (US 30.3)
- WHEN el usuario completa una subtarea de una tarea con subtareas THEN la subtarea se tacha y el
  contador muestra `1/2` (AC-30.3.2).

## Requirement: borrado en cascada (US 30.3)
- WHEN se borra una tarea con subtareas THEN sus subtareas también se borran (AC-30.3.3).

## Requirement: un nivel y aislamiento
- Las subtareas no tienen subtareas. Una tarea o subtarea de otro usuario responde 404.

## Requirement: límites
- Título de subtarea fuera de 1–500 caracteres, o más de 100 subtareas por tarea ⇒ 422.
