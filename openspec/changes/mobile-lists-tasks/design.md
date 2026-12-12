# Design: mobile-lists-tasks

Contexto: `mobile-foundation` (cliente con Bearer y refresh), ADR-002 (API REST `/api/v1`) y los contratos de
`@todo/shared` (`ListDto`, `TaskDto`, `SubtaskDto`, `TagFullDto`). Sin cambios en la API ni en la base.

## Piezas

| Pieza | Archivo(s) | Notas |
|---|---|---|
| Cliente de datos | `apps/mobile/src/lib/todo-api.ts` | Envoltura tipada sobre `api.request`: listas, tareas (incluye `q`/`includeCompleted`, mover de lista y `PUT /tasks/:id/tags`), subtareas y etiquetas. |
| Lógica de presentación | `apps/mobile/src/lib/tasks.ts` | Orden por `position`, separar pendientes y completadas, agrupar por etiqueta o estrella (misma regla que la web) y reemplazar por id. Funciones puras. |
| Errores | `apps/mobile/src/i18n/errors.ts` | `dataErrorKey`: `invalid_input`, `quota_exceeded`, `not_found`, red y genérico. |
| Pantallas | `app/index.tsx` (listas), `app/list/[id].tsx` (tareas), `app/task/[id].tsx` (detalle), `app/account.tsx` | Expo Router; cabecera nativa con título. Confirmaciones con `Alert`; nombres con un `Modal` propio (Android no tiene `Alert.prompt`). |
| Componentes | `apps/mobile/src/ui/` | Fila de tarea, casilla, estrella, chips de etiqueta, cuadro de texto modal. Sin dependencias nuevas. |
| Versión | `apps/mobile/package.json` | `0.2.0` (versionCode 200). |

## Decisiones

- **Sin librerías nuevas**: estado con hooks de React y recarga al volver a la pantalla (`useFocusEffect`);
  actualizaciones optimistas solo en marcar y estrella, con reversión si la API falla.
- **Misma regla de grupos que la web**: una tarea con dos etiquetas aparece en ambos grupos; «Sin etiqueta» al
  final; grupos por nombre.
- **Las etiquetas se crean pero no se editan** desde el teléfono: basta para el uso diario y evita duplicar la
  gestión de la web.

## Testing strategy

Vitest (proyecto `mobile`, node): cliente de datos contra un servidor falso (rutas, métodos, cuerpos, query de
búsqueda, errores), lógica de presentación (orden, grupos, completadas) y paridad de catálogos. La UI se valida
con typecheck, lint y `expo export --platform android`; el APK se prueba a mano en el teléfono.
