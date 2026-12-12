# Spec — agrupar por etiqueta o estrella

## Requirement: agrupar por etiqueta (US 40.4)
- WHEN el usuario elige agrupar por etiqueta THEN ve un grupo por etiqueta; una tarea con dos etiquetas aparece
  en ambos grupos; las tareas sin etiqueta van en `Sin etiqueta` (AC-40.4.1).

## Requirement: agrupar por estrella (US 40.4)
- WHEN el usuario elige agrupar por estrella THEN ve primero `Importantes` y después `Otras` (AC-40.4.2).

## Requirement: agrupar no altera el orden libre (US 40.4)
- Con orden libre C, A, B, al agrupar por etiqueta y volver a orden libre las tareas aparecen como C, A, B
  (AC-40.4.3). Agrupar es solo una vista: nunca escribe `position`. Dentro de cada grupo se respeta el orden libre.
- En modos agrupados no se arrastra.

## Requirement: el modo se conserva (US 40.4)
- El modo (`free` | `tag` | `star`) se guarda en `lists.view_mode` vía `PATCH /lists/:id` `{ viewMode }`; al
  recargar o entrar desde otro dispositivo la lista conserva su modo (AC-40.4.4).
- `viewMode` fuera del enum ⇒ 422; lista ajena ⇒ 404.
