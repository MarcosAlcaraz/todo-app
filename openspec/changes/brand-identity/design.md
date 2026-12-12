# Design: brand-identity

| Pieza | Archivo(s) | Notas |
|---|---|---|
| Tokens | `packages/shared/src/brand.ts` | Nombre, radios (10/16/24/píldora), fuente, 6 acentos con valores claro/oscuro y su texto encima, superficies, preferencias y contraste WCAG. `readAppearance`/`applyAppearance`/`saveAppearance` para web y panel. |
| CSS | `packages/shared/styles/base.css` | Variables por `[data-accent]` y `[data-theme]` (sin atributo sigue al sistema); `--on-accent`, imágenes de check y «+» por modo; radios como variables. Una prueba compara el CSS con los tokens. |
| Logo | `packages/shared/brand/*.svg`, `scripts/brand-assets.sh` | Lista abstracta (check + dos puntos y líneas). El script genera con ImageMagick los PNG de la web (192, 512, maskable, apple-touch), favicon SVG y los de Android (icono, capa frontal, capa monocroma, notificación). |
| Web y panel | `AppearanceSelector.tsx`, `BrandMark.tsx`, `main.tsx`, `index.html`, `vite.config.ts` | Selector de tema y color junto al idioma (localStorage del dispositivo); Inter con `@fontsource-variable/inter` (servida por la propia app); logo en la cabecera; manifiesto PWA con el nombre nuevo. |
| Android | `src/ui/theme.tsx`, `src/ui/appearance.tsx`, `app.config.ts` | `AppearanceProvider` (preferencias en `expo-secure-store`), Inter incrustada con el plugin `expo-font`, botones píldora, icono adaptable con capa monocroma (iconos temáticos de Android 13+), icono de notificación propio. |

## Decisiones

- **Preferencia por dispositivo**, no por cuenta: no requiere cambios en la API y cada pantalla puede verse distinta.
- **Contraste AA garantizado por prueba**: cada acento cumple 4,5:1 como texto sobre el fondo y la tarjeta, y con su
  texto encima; en oscuro el texto sobre el acento es casi negro.
- **Sin fuentes de terceros en tiempo de ejecución**: Inter va dentro del bundle web y del APK.

## Testing strategy

Vitest: tokens (contraste, validación, lectura/escritura/aplicación de preferencias, CSS sincronizado), App web
(tema y acento aplicados y recordados) y textos de cabecera; e2e actualizados al nombre nuevo.
