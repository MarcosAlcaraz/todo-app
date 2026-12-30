# Change: aviso-deshacer-corto

Pedido del usuario del 2026-12-30: en el aviso de «Deshacer», un título largo se salía por las esquinas.

- Web y app: el título se acorta a 40 caracteres, por palabra completa, y siempre se lee «completada» o «eliminada».
- El aviso tiene esquinas menos redondeadas, para que quepan dos líneas.

Regla en `packages/shared/src/task-title.ts`.
