# Spec: pomodoro (change pomodoro)

## Requirement: plan
- `focusMinutes` entero 1–480 (configurable en horas 0–8 y minutos 0–59), `sessions` 1–12, `breakMinutes` 0–60;
  fuera de rango no se puede iniciar. Por defecto 25 / 4 / 5. Se recuerda en `localStorage`.
- La configuración está deshabilitada mientras hay una fase en marcha o en pausa.

## Requirement: fases
- Orden: enfoque 1, descanso, enfoque 2, …, enfoque n (sin descanso tras la última ni si `breakMinutes = 0`).
- Al llegar a 0 una fase en marcha, la siguiente empieza sola en el instante exacto en que acabó la anterior; si la
  pestaña estuvo dormida se encadenan las fases que ya pasaron. Tras la última, el Pomodoro queda terminado.
- `remainingMs` nunca es negativo; pausar acumula lo transcurrido; reanudar continúa desde ahí.
- «Reiniciar sesión» deja la fase actual en su duración completa, parada. «Terminar» acaba el Pomodoro.
- Un estado guardado inválido se descarta.

## Requirement: aro
- Pista gris completa; arco superpuesto más grueso cuyo largo = restante / duración de la fase; al iniciar se
  anima desde 0; con `prefers-reduced-motion: reduce` aparece sin animación.
- El centro muestra la cuenta atrás (`H:MM:SS` si ≥ 1 h, si no `MM:SS`), la fase y «Sesión k de n».
- El aro tiene `role="progressbar"` con `aria-valuenow` en porcentaje restante y etiqueta accesible.

## Requirement: controles
- Parado: «Iniciar». En marcha: «Pausar». En pausa: «Reanudar». Siempre un solo botón `filled`.

## Requirement: tareas de la sesión
- Botón circular «+» (`aria-expanded="false"`) bajo el temporizador; al pulsarlo muestra listas y tareas y pasa a
  «−» (`aria-expanded="true"`); al pulsar «−» las oculta.
- Se pueden marcar/desmarcar tareas como objetivo; el contador muestra completadas / objetivos.
- «Solo objetivos» muestra únicamente las tareas objetivo; completarlas actualiza el contador.
- `/focus?task=<id>` añade esa tarea a los objetivos de un Pomodoro sin empezar.
- Los objetivos persisten con el estado del Pomodoro.

## Requirement: registro
- Cada sesión de enfoque completada registra `minutes = focusMinutes` vía `POST /focus/sessions`; al terminar antes,
  los minutos transcurridos (≥ 1). Los descansos no se registran.
- API y base aceptan `minutes` 1–480; 0 o 481 → `422`.
