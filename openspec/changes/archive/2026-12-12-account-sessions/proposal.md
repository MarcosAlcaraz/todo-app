# account-sessions

**Objetivo:** ver en qué dispositivos está abierta la cuenta y cerrarlos a distancia (por ejemplo, un teléfono
perdido), además de cerrar sesión en la web. En la API, la web y la app Android. Inspirado en OpenTodo (#45);
implementación propia.

## User Stories

- **US S1 — Mis dispositivos** (Usuario)
  1. En Ajustes (web) y Cuenta (Android) veo cada sesión abierta: tipo (navegador o app), nombre del dispositivo
     («Firefox · Linux», «Pixel 8 · Android 15»), último uso y desde cuándo; la actual va marcada.
- **US S2 — Cerrar sesiones** (Usuario)
  1. Puedo cerrar cualquier otra sesión, o todas las demás de una vez; ese dispositivo pierde el acceso en su
     siguiente petición (en Android también su renovación).
  2. En la web, «Cerrar sesión aquí» cierra la sesión actual y vuelve al inicio de sesión.

Fuera de alcance: dirección IP o ubicación (no se guardan, por privacidad), alertas de inicio de sesión nuevo.
