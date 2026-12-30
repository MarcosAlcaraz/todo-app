# Change: mobile-subtareas-arrastre

## Por qué

La web ya muestra las subtareas en la lista y las arrastra en dos niveles (`header-subtareas-cuenta`). En la app Android
solo se ven dentro de la tarea y las tareas no se pueden reordenar. Pedido del usuario del 2026-12-30: planificarlo al
detalle y después codificarlo. Sale en el mismo release conjunto (app `0.18.0`), sin migraciones ni API nueva.

## Qué verá el usuario

1. **Subtareas en la lista.** Debajo de cada tarea pendiente, sangradas, con su casilla. Tocar una abre su tarea; deslizarla
   a la derecha la completa. Se ven con cualquier agrupación; no en «Completadas» ni en la búsqueda.
2. **«Mostrar / Ocultar subtareas»** en el menú ⋮ de la lista. Activo por defecto y recordado en el teléfono.
3. **Arrastrar.** Mantener presionada una fila la levanta (vibra) y se mueve con el dedo.
   - Arriba y abajo eligen el sitio; hacia los lados, el nivel, igual que en la web.
   - Barra larga del color de la app: queda como tarea. Barra corta y sangrada: queda como subtarea de la de encima.
   - Vibra al cambiar de nivel. Cerca de los bordes, la lista se desplaza sola.
   - Soltar en el mismo sitio, o sin mover el dedo, no cambia nada.
4. **Confirmación** antes de convertir en subtarea una tarea con datos que se perderían.
5. **Sin arrastrar (TalkBack).** Cada fila ofrece «Subir», «Bajar», «Convertir en subtarea» y «Sacar como tarea», solo
   cuando se puede, y el resultado se anuncia.

Se arrastra solo con la lista «Sin agrupar» y sin búsqueda: en las demás el orden lo decide la agrupación.

## Cómo

- **Reglas compartidas.** `dropTarget`, la clave de posición provisional y «¿pierde datos?» pasan de la web a
  `@todo/shared`: web y app deciden el destino con el mismo código y las mismas pruebas.
- **Lógica pura** en `src/lib/task-rows.ts`: filas de la lista, fila bajo el dedo, desplazamiento en los bordes y
  destinos de las acciones accesibles. Se prueba en node.
- **Gesto** en `src/ui/row-drag.tsx`, con `PanResponder` y `Animated` (sin módulos nativos nuevos). La pulsación larga arma
  el arrastre; el contenedor de la lista captura el primer movimiento. Desde ahí Android no deja que la lista robe el gesto,
  y además se desactivan su desplazamiento y el de «tirar para recargar».
- **Posiciones.** Se miden las filas montadas en cada movimiento y se usa el centro de la fila levantada: sirve con filas de
  distinta altura y durante el desplazamiento automático.
- **Convivencia.** Deslizar sigue siendo horizontal e inmediato; arrastrar exige la pulsación larga. La recarga de listas
  compartidas espera a que se suelte la fila.
- **Al soltar.** Mover una tarea se ve al instante y se revierte si falla. Los cambios de nivel recargan la lista, y los
  recordatorios se sincronizan si la tarea deja de existir.
- **Servidor anterior.** Si no conoce `GET /lists/:id/subtasks`, la lista carga igual, sin subtareas.

## Fuera de alcance

Arrastrar a otra lista, arrastrar en vistas agrupadas o en Hoy/Próximas, y borrar o renombrar subtareas desde la lista (se
hace en la tarea).

## Riesgos

El gesto no se puede probar en este servidor (sin emulador ni teléfono): las reglas quedan cubiertas por pruebas, pero la
sensación del arrastre, la vibración y el desplazamiento en los bordes hay que comprobarlos en un teléfono.

## Criterios de aceptación

- C1: las subtareas salen bajo su tarea, en su orden, y la preferencia se conserva al reabrir la app.
- C2: la barra indica el destino real, con las mismas reglas que la web.
- C3: nunca se pierden datos al convertir sin confirmación; un fallo deja la lista como estaba y muestra el error.
- C4: tocar, deslizar, desplazar y tirar para recargar funcionan como antes.
- C5: todo lo que se logra arrastrando se puede hacer con las acciones accesibles.
