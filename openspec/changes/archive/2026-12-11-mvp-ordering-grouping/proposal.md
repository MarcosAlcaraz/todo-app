# mvp-ordering-grouping

**Objetivo:** Orden libre con arrastrar (índice fraccionario) y agrupación por etiqueta o estrella que no altera el orden libre.

## User Stories

- **US 40.3 — Ordenar tareas arrastrando (orden libre)** (Front-end Developer)
  1. Dado una lista en orden libre con tres tareas A, B y C, cuando arrastra C antes de A, entonces el orden queda C, A, B y se mantiene al recargar.
  2. Dado una lista en orden libre, cuando se reordena con arrastrar, entonces solo cambia la `position` de la tarea movida.
  3. Dado un teléfono con la PWA, cuando mantiene presionada una tarea y la arrastra, entonces la tarea se reordena igual que en escritorio.
- **US 40.4 — Agrupar por etiqueta o por estrella sin perder el orden libre** (Front-end Developer)
  1. Dado una lista con tareas etiquetadas, cuando elige agrupar por etiqueta, entonces ve un grupo por etiqueta, una tarea con dos etiquetas aparece en ambos grupos y las tareas sin etiqueta van en `Sin etiqueta`.
  2. Dado una lista con tareas con y sin estrella, cuando elige agrupar por estrella, entonces ve primero el grupo `Importantes` y después `Otras`.
  3. Dado un orden libre C, A, B, cuando agrupa por etiqueta y luego vuelve a orden libre, entonces las tareas aparecen de nuevo como C, A, B.
  4. Dado un modo de agrupación elegido en una lista, cuando recarga la página o entra desde otro dispositivo, entonces la lista conserva ese modo.

Fuente: `docs/features/mvp/PRDs/PRD_TodoApp_2026-12-11_v2.md`.

Ver `docs/features/mvp/changes_plan/openspec-changes-creation-v2.md`, sección 4 (detalle del change 09).

> Este proposal es un stub. El planner del harness lo completa (design.md, tasks.md) antes de implementar.
