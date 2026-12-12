# Spec — búsqueda dentro de una lista

## Requirement: buscar por título o notas (US 30.4)
- WHEN el usuario escribe un texto en el buscador de la lista THEN ve solo las tareas pendientes cuyo título o
  notas contienen ese texto, sin distinguir mayúsculas ni acentos (AC-30.4.1).

## Requirement: incluir completadas (US 30.4)
- WHEN `Incluir completadas` está marcado y busca THEN también ve las completadas que coinciden, con el texto
  tachado (AC-30.4.2).
- WHEN `Incluir completadas` está sin marcar y busca un texto que solo está en una completada THEN no ve
  resultados y aparece el mensaje de sin resultados (AC-30.4.3).

## Requirement: limpiar la búsqueda (US 30.4)
- WHEN borra el texto del buscador THEN la lista vuelve a su modo de vista anterior (libre, etiqueta o estrella);
  buscar nunca cambia `viewMode` ni `position` (AC-30.4.4).

## Requirement: búsqueda en la API con datos cifrados (US 30.4)
- `GET /api/v1/lists/{id}/tasks?q=leche&includeCompleted=true` responde 200 solo con las tareas de esa lista cuyo
  título o notas (cifrados en la base) contienen el texto, pendientes y completadas (AC-30.4.5).
- Sin `includeCompleted=true` solo pendientes; lista ajena ⇒ 404; sin sesión ⇒ 401; `q` demasiado largo ⇒ 422.
