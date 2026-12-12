# focus-timer

**Objetivo:** un temporizador de enfoque (rondas de trabajo y descansos) que puede ir ligado a una tarea, con el tiempo
de enfoque del día y de la semana. En la API, la web y la app Android. Inspirado en OpenTodo (#29); implementación
propia.

## User Stories

- **US F1 — Temporizador** (Usuario)
  1. En «Enfoque» elijo 15, 25, 45 o 60 minutos y empiezo; puedo pausar, seguir, terminar la ronda o reiniciar.
  2. Tras cada ronda viene un descanso de 5 minutos (15 cada cuatro rondas); al terminar una fase se me avisa (en
     Android con una notificación aunque la app esté cerrada; en la web, si di permiso) y la siguiente espera a que
     la empiece.
  3. El temporizador sobrevive a recargar la página o cerrar la app.
- **US F2 — En una tarea** (Usuario)
  1. Desde el detalle de una tarea, «Enfocarme en esta tarea» abre el temporizador con ella; también puedo elegir
     una de las de hoy o ninguna.
- **US F3 — Mi tiempo de enfoque** (Usuario)
  1. Cada ronda terminada (o cortada con «Terminar ronda») guarda sus minutos. Veo los minutos y sesiones de hoy, una
     barra por cada uno de los últimos 7 días y las tareas con más enfoque. Borrar una tarea no borra sus minutos.

Fuera de alcance: sonidos propios, bloqueo de apps o sitios, temporizador compartido entre dispositivos en vivo.
