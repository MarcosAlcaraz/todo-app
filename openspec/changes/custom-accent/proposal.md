# Change: custom-accent

## Por qué

Hoy hay 6 colores fijos y cada dispositivo guarda el suyo. Los usuarios quieren poner prácticamente cualquier color y que
la web y la app usen el mismo.

## Qué cambia

1. **Cualquier color.**
   - El acento puede ser uno de los 6 de siempre o cualquier `#rrggbb`.
   - De un color propio se calcula, para cada modo, el tono más cercano con contraste AA (4,5:1) sobre el fondo y las
     tarjetas, más el color del texto de los botones. Un color que ya se lee bien se usa tal cual.
   - Lógica común en `@todo/shared` (`accentShades`, `normalizeHex`, `ACCENT_PALETTE`).
2. **Selectores.**
   - Web: el botón «Color» del header abre los 6 colores, una paleta de 77 (24 tonos × 3 intensidades + grises), el
     selector de color del navegador y un campo `#rrggbb`. Un color propio se aplica como `data-accent="custom"` más
     sus variables CSS.
   - App: los 6 colores y «Más colores…», con la misma paleta y un campo `#rrggbb`.
3. **Sincronización.**
   - `users.accent` (migración `0014`, nullable, con `CHECK` de formato). `GET`/`PATCH /me/preferences` incluye
     `accent`: id de preset, `#rrggbb` en minúsculas o `null`.
   - Al cambiar el color, la web y la app lo guardan en la cuenta.
   - Al iniciar sesión y al volver a la pestaña o a la app, se aplica el color de la cuenta. Sin color en la cuenta,
     cada dispositivo conserva el suyo.
   - El tema (sistema, claro u oscuro) sigue siendo de cada dispositivo.

Migración aditiva. App `0.17.0`.

## Criterios de aceptación

- C1: cualquier `#rrggbb` produce, en claro y oscuro, un acento con contraste ≥ 4,5:1 sobre fondo, tarjeta y texto del
  botón (test sobre la paleta y colores extremos).
- C2: `PATCH /me/preferences {accent}` acepta presets, `#rrggbb` en minúsculas y `null`, y rechaza lo demás con 422.
- C3: elegir un color en la web lo aplica y lo guarda en la cuenta; al abrir la app (o volver a ella) se ve el mismo, y
  al revés.
- C4: volver a un color predefinido quita las variables del color propio.
