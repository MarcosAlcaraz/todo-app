# Spec: mobile-distribution (change mobile-distribution)

Cubre US M4.1 a M4.3.

## Requirement: comprobar versiones
- Fuente: releases del repo `extra.updatesRepo` con tag `mobile-v<semver>`, no borrador, no prerelease y con un
  asset `.apk`. Se elige el de versión mayor; si supera la instalada (`expoConfig.version`), se avisa.
- Como mucho una petición cada 24 h; errores de red o de GitHub se ignoran en silencio.
- Descartar guarda esa versión; una versión aún mayor vuelve a avisar.

## Requirement: privacidad y control
- Interruptor «Buscar actualizaciones» en Cuenta (activado por defecto); desactivado no hay petición.
- `MOBILE_UPDATES_REPO` vacío desactiva la función en ese APK.
