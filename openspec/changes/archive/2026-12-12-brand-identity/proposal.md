# brand-identity

**Objetivo:** dar identidad propia a la app (Android, web PWA y panel de administración), que hoy usa un nombre
genérico, el icono por defecto de Expo y el azul de Apple.

## Decisiones (acordadas con el propietario, 2026-12-12)

| Tema | Decisión |
|---|---|
| Nombre | **It's Done - ToDo** (nombre corto en el lanzador: «It's Done») |
| Personalidad | Sobria y minimalista |
| Color de marca | Azul propio (no el de Apple), predeterminado |
| Personalización | Cada usuario elige tema (sistema/claro/oscuro) y color de acento |
| Acentos | Paleta sobria de 6: azul, índigo, verde azulado, verde, ámbar y grafito |
| Logo | Lista abstracta: tres líneas con un check o punto en la primera |
| Icono Android | Adaptable al tema (icono temático monocromo de Android 13+), azul por defecto |
| Tipografía | Inter (OFL) |
| Forma | Muy redondeado: radios grandes y botones tipo píldora |
| Alcance | App Android, web PWA y panel; tokens compartidos desde `@todo/shared` |

## User Stories

- **US B1 — Marca reconocible** (Usuario): el nombre, el logo y el icono son los mismos en el lanzador de Android, la
  pestaña del navegador, la PWA instalada y el panel.
- **US B2 — Apariencia a mi gusto** (Usuario): elijo tema y color de acento; la elección se recuerda en ese
  dispositivo y se respeta el contraste mínimo AA.
- **US B3 — Consistencia** (Mantenedor): colores, radios y tipografía salen de un único conjunto de tokens.

Fuera de alcance: temas completos, fuentes elegidas por el usuario.
