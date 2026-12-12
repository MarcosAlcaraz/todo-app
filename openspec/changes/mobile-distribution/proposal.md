# mobile-distribution

**Objetivo:** que la app avise cuando hay una versión nueva del APK en GitHub Releases, ya que no está en tiendas.

Fase 4 de 4 del plan móvil.

## User Stories

- **US M4.1 — Enterarme de una versión nueva** (Usuario)
  1. Dado que hay un release `mobile-vX.Y.Z` mayor que la versión instalada, cuando abro la app, entonces veo un aviso
     «Versión X.Y.Z disponible» con un botón que abre la página del release en el navegador.
  2. Dado que descarto el aviso, entonces no vuelve a salir para esa versión.
  3. La comprobación se hace como mucho una vez cada 24 h y un fallo de red no muestra nada.
- **US M4.2 — Control de privacidad** (Usuario)
  1. Dado la pantalla de cuenta, cuando desactivo «Buscar actualizaciones», entonces la app no contacta GitHub.
  2. La pantalla de cuenta muestra la versión instalada.
- **US M4.3 — Forks** (Mantenedor)
  1. Dado un APK compilado con `MOBILE_UPDATES_REPO=dueño/repo`, entonces busca en ese repo; con el valor vacío,
     la función queda desactivada.

Fuera de alcance: descargar o instalar el APK desde la app (Android pide permisos extra para eso).
