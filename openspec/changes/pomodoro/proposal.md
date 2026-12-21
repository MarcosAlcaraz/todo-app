# pomodoro

**Objetivo:** convertir la página «Enfoque» (`/focus`) en un temporizador **Pomodoro** configurable, con un aro
visual animado, sesiones y descansos elegibles, pausa/reanudar y un panel opcional de tareas con objetivo de la
sesión. Estilo Apple con `@ds/ui`. Sustituye a la vista actual de enfoque (no habrá dos temporizadores); conserva el
registro de minutos y las estadísticas de `focus-timer`.

## User Stories

- **US P1 — Abrir el Pomodoro** (Usuario)
  1. Un botón «Pomodoro» (barra lateral y detalle de tarea, donde hoy está «Enfoque») abre la vista del temporizador.
- **US P2 — Aro animado** (Usuario)
  1. La vista muestra un aro gris (pista). Al iniciar, sobre él se dibuja con animación un aro blanco, un poco más
     grueso, que se acorta conforme pasa el tiempo; en el centro, la cuenta atrás y la fase (Enfoque / Descanso,
     «Sesión 2 de 4»).
- **US P3 — Configurar** (Usuario)
  1. Debajo del aro configuro la duración de cada sesión en horas y minutos, de 1 minuto a 8 horas.
  2. Elijo cuántas sesiones hacer, de 1 a 12, y los minutos de descanso entre sesiones (0 a 60; 0 = sin descanso).
  3. La configuración se recuerda para la próxima vez y no se puede cambiar con el temporizador en marcha.
- **US P4 — Controlar** (Usuario)
  1. Puedo iniciar, pausar y reanudar; también reiniciar la sesión y terminar el Pomodoro.
  2. Al terminar una sesión empieza su descanso, y al terminar el descanso la siguiente sesión, sin tocar nada; al
     acabar la última sesión el Pomodoro termina. Cada cambio de fase avisa (notificación si di permiso).
  3. El estado sobrevive a recargar la página.
- **US P5 — Tareas en la sesión** (Usuario)
  1. Un botón circular «+» debajo del temporizador muestra bajo él las listas y sus tareas; el botón pasa a «−»
     (circular) y vuelve a ocultarlas.
  2. Desde ahí marco tareas como **objetivo de la sesión**; veo «2 de 5 completadas».
  3. Con «Solo objetivos» veo con foco únicamente las tareas elegidas y puedo completarlas mientras corre el tiempo;
     tocar una abre su modal de detalle.
- **US P6 — Registro** (Usuario)
  1. Cada sesión de enfoque terminada (o cortada al terminar el Pomodoro) guarda sus minutos como hoy, aunque dure
     más de 4 horas; las estadísticas del día y la semana siguen visibles en la vista.

Fuera de alcance: la app Android (sigue con su temporizador actual); sonidos propios; descanso largo cada N sesiones.
