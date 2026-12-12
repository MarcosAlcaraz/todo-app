# Spec — orden libre con arrastrar

## Requirement: reordenar arrastrando (US 40.3)
- WHEN el usuario, en una lista en orden libre con tareas A, B y C, arrastra C antes de A THEN el orden queda
  C, A, B y se mantiene tras recargar (AC-40.3.1).
- WHEN el usuario mantiene presionada una tarea en un teléfono y la arrastra THEN se reordena igual que en
  escritorio (AC-40.3.3).
- Hay una alternativa de teclado al arrastre (botón de asa «Reordenar «X»» con teclado).

## Requirement: solo cambia la tarea movida (US 40.3)
- WHEN se reordena con `POST /tasks/:id/move` THEN solo cambia la `position` (y `updated_at`) de la tarea movida;
  las demás filas quedan idénticas (AC-40.3.2).
- La nueva `position` queda estrictamente entre la de la tarea que la precede y la de `beforeId`, bajo
  `COLLATE "C"`; `beforeId = null` la lleva al final.
- `beforeId` inválido, igual al id de la tarea o de otra lista ⇒ error y ningún cambio.

## Requirement: las completadas no se arrastran
- Completar no cambia `position` (AC-30.2.5 de mvp-lists-tasks); solo las pendientes son arrastrables.
