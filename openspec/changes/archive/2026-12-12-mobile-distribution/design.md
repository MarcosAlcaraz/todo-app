# Design: mobile-distribution

| Pieza | Archivo(s) | Notas |
|---|---|---|
| Lógica pura | `src/lib/updates.ts` | `parseVersion`, `compareVersions`, `latestMobileRelease` (ignora borradores, prereleases y releases sin `.apk`), `shouldCheck` (24 h). |
| Comprobación | `src/updates.ts` | `GET https://api.github.com/repos/<repo>/releases?per_page=30` sin credenciales (límite 60/h por IP, sobra con una vez al día). Preferencias en `expo-secure-store`: activado, última comprobación y versión descartada. |
| Configuración | `app.config.ts` | `extra.updatesRepo` desde `MOBILE_UPDATES_REPO` (por defecto el repo público del proyecto; vacío = desactivado). |
| UI | `app/index.tsx`, `app/account.tsx` | Aviso en la pantalla de listas; interruptor y versión instalada en cuenta. |

## Decisiones

- **Solo avisar**: abrir la página del release en el navegador evita el permiso `REQUEST_INSTALL_PACKAGES`.
- **Una petición al día a GitHub** y desactivable: es el único servicio externo que contacta la app.

## Testing strategy

Vitest de `src/lib/updates.ts` (versiones, selección del release, ventana de 24 h). Typecheck, lint y `expo export`.
