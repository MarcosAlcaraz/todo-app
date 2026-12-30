# Change: header-subtareas-cuenta

## Por qué

Peticiones del usuario del 2026-12-30: el header se veía desordenado, las opciones de una lista estaban lejos de ella, las
subtareas solo se veían dentro de la tarea y no se podía cambiar el nombre de usuario. Sale en el próximo release conjunto.

## Qué cambia

1. **Header (web).** Tema, color e idioma pasan a un menú «⋮», cada uno con su icono, su nombre y su selector.
2. **Menú contextual de listas (web).** Clic derecho, pulsación larga o el botón «⋮» de cada lista: renombrar, compartir,
   color, reutilizable, reiniciar, opciones, archivar y borrar. En una lista compartida conmigo, solo mis acciones.
3. **Subtareas en la lista y arrastre en dos niveles (web).**
   - Interruptor «Mostrar subtareas» (activo por defecto, se recuerda en el navegador).
   - Arriba y abajo eligen el sitio; hacia los lados, el nivel. Barra larga: se mueve como tarea. Barra corta y sangrada:
     queda como subtarea de la tarea de encima. Las subtareas también se reordenan, cambian de tarea o salen como tarea.
   - Con teclado: flechas arriba/abajo y derecha/izquierda.
   - Una subtarea solo tiene título y estado. Si la tarea tiene notas, fechas, prioridad, estrella, etiquetas,
     recordatorio o asignación, se pide confirmación porque se pierden. Sus propias subtareas la siguen como hermanas.
   - API: `GET /lists/:id/subtasks`, `POST /tasks/:id/nest`, `POST /subtasks/:id/move`, `POST /subtasks/:id/promote`.
4. **Modal de tarea (web).** «Cancelar» (antes «Listo») a la izquierda, «Guardar» a la derecha, sin X.
5. **Datos de la cuenta (web y app).** Cambiar el usuario con la contraseña actual (`POST /auth/change-username`); el
   correo ya se podía. En la app, además, cambiar la contraseña desde «Cuenta».

Sin migraciones. App `0.18.0`. Las subtareas en la lista de la app Android van en `mobile-subtareas-arrastre`.

## Criterios de aceptación

- C1: el menú del header se abre y se cierra con el botón, Escape o un clic fuera.
- C2: el menú de una lista actúa sobre esa lista aunque no esté abierta.
- C3: la barra indica el destino real; anidar, mover y sacar respetan el acceso, la lista y los límites.
- C4: nunca se pierden datos al anidar sin confirmación.
- C5: cambiar el usuario exige la contraseña, rechaza nombres en uso y mantiene la sesión.
