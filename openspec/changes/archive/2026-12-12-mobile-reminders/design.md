# Design: mobile-reminders

Sin cambios en la API: `PUT|DELETE /tasks/:id/reminder` y `TaskDto.reminder` ya existen (mvp-pwa-reminders).

| Pieza | Archivo(s) | Notas |
|---|---|---|
| Lógica pura | `src/lib/reminders.ts` | `desiredReminders` (pendientes, futuros, de tareas abiertas, los 64 más próximos), `planSync` (cancelar/programar por diferencia, incluido cambio de título), `fetchEverything` (todas las listas, 4 a la vez), utilidades de fecha. |
| Notificaciones | `src/notifications.ts` | `expo-notifications`: canal `reminders` (importancia alta), sincronización de vuelo único, `requestSync` con espera de 1,5 s, borrado al cerrar sesión. Identificador `reminder:<taskId>`. |
| Segundo plano | `src/notifications.ts`, `src/session-context.tsx` | `expo-background-task` + `expo-task-manager`, intervalo mínimo 60 min; lee servidor y tokens guardados. |
| UI | `src/ui/reminder.tsx`, `app/task/[id].tsx`, `src/ui/todo.tsx` | Selector nativo de fecha y hora (`@react-native-community/datetimepicker`); insignia «⏰ fecha» en la fila. |
| Permisos | `app.config.ts` | `POST_NOTIFICATIONS`, `RECEIVE_BOOT_COMPLETED`, `VIBRATE` y los de WorkManager; bloqueadas las alarmas exactas. |

## Decisiones

- **Locales, no push**: el teléfono programa los avisos con lo que lee del servidor; no hace falta FCM ni cuenta de
  Google. A cambio, un recordatorio puesto en la web llega al teléfono en la siguiente sincronización.
- **Entrega por defecto** (sin `SCHEDULE_EXACT_ALARM`): menos permisos; algún fabricante puede retrasar minutos.
- **La web sigue con Web Push**: si el mismo usuario tiene ambos, puede recibir el aviso en los dos sitios.

## Testing strategy

Vitest: `reminders.test.ts` (filtrado, tope, plan de sincronización, recorrido de listas, fechas) y cliente de datos
(`PUT|DELETE /reminder`). Typecheck, lint y `expo export`; el APK se compila y se revisa su manifiesto.
