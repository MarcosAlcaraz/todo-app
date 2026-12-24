# mobile-update-button

**Objetivo:** que la app Android compruebe si hay versión nueva **cada vez que se abre** y, si la hay, muestre un
botón pequeño y discreto, pero siempre visible, que lleva al Release de GitHub con el APK para descargarlo e
instalarlo a mano.

## Punto de partida (ya existe, `mobile-distribution`)

- `apps/mobile/src/lib/updates.ts`: consulta `GET /repos/<MOBILE_UPDATES_REPO>/releases` de GitHub, elige la versión
  `mobile-v*` más alta con un `.apk` y la compara con la instalada. Sin datos del usuario.
- Solo comprueba **una vez cada 24 h** (`CHECK_EVERY_MS`) y solo al montar la pantalla de inicio.
- Lo muestra como **banner** en el inicio con «Descargar» y «Descartar»; al descartar no vuelve a salir hasta una
  versión aún más nueva. En «Cuenta» se puede desactivar.

Este change cambia cuándo se comprueba y cómo se avisa; la consulta a GitHub y la comparación de versiones se reutilizan.

## User Stories

- **US U1 — Comprobar al abrir** (Usuario de la app)
  1. La app comprueba al arrancar y cada vez que vuelve a primer plano, con un mínimo de 15 min entre consultas para no
     gastar el límite de GitHub (60 por hora por IP sin autenticar).
  2. Sin conexión, o si GitHub falla o responde 403/429, no se muestra error: se conserva el último resultado conocido.
- **US U2 — Botón discreto** (Usuario de la app)
  1. Si hay una versión nueva, aparece en la cabecera del inicio un botón pequeño (icono de descarga con un punto de
     color de acento), con etiqueta accesible «Actualización disponible: v<versión>».
  2. Al tocarlo se abre en el navegador la página del Release de GitHub (`html_url`) de esa versión.
  3. El botón sigue visible mientras no se instale la versión nueva; ya no hay «Descartar» ni banner.
  4. Desactivar la comprobación en «Cuenta» oculta el botón y deja de consultar GitHub.

## Acceptance

| id | Given / When / Then | verify |
|---|---|---|
| U1.1 | Dada una última consulta hace 20 min, cuando la app vuelve a primer plano, entonces consulta GitHub; hace 5 min, no | cmd |
| U1.2 | Dada una respuesta 403 de GitHub, entonces no hay error visible y se mantiene el último resultado | cmd |
| U2.1 | Dado un release más nuevo, el inicio muestra el botón con su etiqueta accesible; con la versión al día, no | cmd |
| U2.2 | Al pulsar el botón se llama a `Linking.openURL` con la URL del Release | cmd |
| U2.4 | Con la comprobación desactivada no hay botón ni consulta | cmd |

Fuera de alcance: descargar o instalar el APK desde la propia app (requiere el permiso
`REQUEST_INSTALL_PACKAGES`); notas de la versión dentro de la app; la web y el panel.

Estimación: pequeño (medio día). Encaja en la misma versión que `shared-lists` (`0.14.0`) o puede salir antes como
`0.13.2`. Ojo: los teléfonos con 0.13.0 no ven ningún aviso porque esa versión se cierra al abrir; necesitan instalar
0.13.1 a mano una vez.
