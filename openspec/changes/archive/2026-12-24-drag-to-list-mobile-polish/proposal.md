# Change: drag-to-list-mobile-polish

## Por qué

- En la web de escritorio, mover una tarea a otra lista exige abrirla y usar «Mover a».
- La app Android no muestra su nombre ni su icono: el header de inicio dice solo «Listas».
- En Android, al abrir el teclado no se ve el campo en el que se escribe. La app se dibuja de borde a borde
  (edge-to-edge, obligatorio desde Expo SDK 54), así que la ventana ya no se encoge con el teclado.

## Qué cambia

1. **Web: arrastrar una tarea a otra lista de la barra lateral.** Un único contexto de arrastre (`TaskDndProvider`)
   envuelve la barra lateral y la lista abierta.
   - Cada lista de la barra es un destino; mientras se arrastra, las demás listas se marcan y la que está bajo el
     puntero se resalta.
   - Al soltar, la tarea se mueve con `PATCH /tasks/:id {listId}`, como con «Mover a».
   - El reordenamiento dentro de la lista no cambia. En las vistas agrupadas, que no reordenan, el asa solo arrastra
     a otra lista.
   - El teclado sigue solo reordenando; para cambiar de lista queda «Mover a».
2. **App: «It's Done» con su icono a la izquierda del header de inicio.** El logo se dibuja con `View`, sin módulo
   SVG.
3. **App: el campo en el que se escribe queda sobre el teclado.**
   - La lista deja un hueco del alto del teclado, para que «Agregar una tarea» suba.
   - Los formularios (tarea, cuenta, inicio de sesión) se desplazan hasta el campo enfocado.
   - Los diálogos con campo de texto se colocan arriba de la pantalla.
   - Sin dependencias nativas nuevas.

App `0.15.0`.

## Criterios de aceptación

- D1: en la web, soltar una tarea sobre otra lista de la barra la mueve allí y desaparece de la lista abierta;
  soltarla sobre su propia lista no hace nada.
- D2: el orden por arrastre dentro de la lista sigue funcionando (ratón, toque y teclado).
- M1: el header de inicio de la app muestra el icono y «It's Done» a la izquierda.
- M2: con el teclado abierto se ve el campo «Agregar una tarea» y el campo enfocado del detalle de tarea.
