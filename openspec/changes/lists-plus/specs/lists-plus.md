# Spec: lists-plus (change lists-plus)

## Requirement: listas con color, archivo y progreso
- `PATCH /api/v1/lists/:id` acepta `color` (`#RRGGBB` de la paleta o null), `archived` (boolean) y `reusable`
  (boolean); otros valores: `422 invalid_input`.
- Toda respuesta de lista incluye `color`, `archived`, `parentId`, `reusable`, `taskCount` y `doneCount`.
- Archivar una lista archiva también sus hijas; restaurar una hija cuyo padre está archivado la deja en primer nivel.

## Requirement: sublistas de un nivel
- `parentId` acepta un uuid de otra lista del usuario o null.
- Se rechaza (`422 invalid_input`): la propia lista, un padre que ya tiene padre, una lista que ya tiene hijas, un
  padre archivado. Un padre ajeno o inexistente: `404 not_found`.
- Borrar el padre deja a las hijas con `parentId: null`.

## Requirement: listas reutilizables
- `POST /api/v1/lists/:id/reset` marca pendientes todas las tareas y subtareas de la lista y devuelve la lista.

## Requirement: administrar etiquetas
- `GET /tags` las devuelve en orden `position` con `taskCount`.
- `PUT /tags/order { ids }` con exactamente los ids del usuario (sin repetir) fija el orden; si no: `422`.
- `POST /tags/:id/merge { into }`: las tareas con la etiqueta origen pasan a tener la destino (una sola vez) y la
  origen se borra. `into` igual al id: `422`; ajena o inexistente: `404`.

## Requirement: deshacer
- Completar o borrar una tarea muestra un aviso «Deshacer» de 5 s en la web y en Android; deshacer restaura el estado
  anterior y un borrado deshecho nunca llega a la API.
