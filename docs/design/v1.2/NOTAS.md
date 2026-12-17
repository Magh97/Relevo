# NOTAS — v1.2 (sincronización de corrección responsive)

> **Base:** copia recursiva de `docs/design/v1.1/` (28 archivos), que queda como historial congelado sin tocar.
> **Sin cambios de diseño, tokens ni pantallas.** Sin emojis; microcopy formal/neutro.

## Cambios numerados respecto de v1.1

1. **Sincronización del fix responsive de la sidebar admin en `md` desde la app.** En `assets/base.css`, dentro del bloque `@media (max-width: 1023px)`, se agregó `align-content: start;` a la regla `.admin-shell` y `align-self: start; align-items: center;` a la regla `.sidebar`, tomados de `web/src/styles/base.css` (commit `2edb92b`). Corrige el known issue de v1.1: la sidebar admin ya no queda estirada (272 px) con enlaces de 255 px bajo el header en `md`.
2. **Nada más cambió respecto de v1.1.** Mismo diseño, tokens, pantallas, estados, assets (salvo `base.css`) y documentos; `docs/design/v1.1/` permanece intacta como historial congelado.

## Vistas y estados cubiertos en v1.2

- **Responsive de la consola admin en `md` (≤ 1023 px):** `admin-teams.html`, `admin-users.html`, `admin-categories.html`, `admin-audit.html` y `admin-emulate.html` muestran la sidebar como barra horizontal contenida debajo del header, sin estirarse en altura. La verificación real se hace en Chrome a 1280/900/768 (la maqueta no es prueba).

## Pendientes y notas

- No se tocó `docs/design/v1.1/` ni ningún otro CSS fuera del bloque `@media (max-width: 1023px)` de `docs/design/v1.2/assets/base.css`. Sin commits.
- `docs/design/README.md` actualizado con la fila v1.2 del changelog y la nota del known issue v1.1 sincronizado.
