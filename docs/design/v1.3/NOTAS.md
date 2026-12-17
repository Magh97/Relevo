# NOTAS — v1.3 (marca Relevo aplicada para revisión visual)

> **Base:** copia recursiva de `docs/design/v1.2/` (28 archivos), que queda como historial congelado sin tocar. Se agrega `assets/favicon.svg` (copiado de `web/public/favicon.svg`).
> **Sin cambios de diseño, tokens, layout ni funcionalidad.** Sin emojis; microcopy formal/neutro.

## Cambios numerados respecto de v1.2

1. **Aplicación de la marca Relevo (D-35; decisiones Q1–Q8 en `docs/ACLARACIONES.md` §9 y `docs/brand/CONCEPTOS.md`) sobre v1.2.**
   - **Título de páginas:** `<title>Relevo — Tablero de equipo</title>` en las 18 páginas HTML (antes usaban «Tablero» como marca).
   - **Wordmark de marca:** «Relevo» en el header/topbar de member/lead, páginas del lead, admin (`admin-*`) y `states.html` (`<a class="wordmark">`), y en el header simplificado de las vistas emuladas `emulated.html` y `emulated-lead.html` (`<span class="wordmark">`).
   - **Login e invitación:** línea de marca de login → `Relevo · Tablero de equipo`; línea de marca de invitación → `Relevo · Invitación`; pie de marca en ambas → `Relevo · Tablero de equipo` (se conservan los enlaces de navegación de la maqueta). En `invite.html`, «Este correo ya tiene una cuenta en Tablero» pasa a «…en Relevo».
   - **Favicon/isotipo:** se copió `web/public/favicon.svg` (dos cuadrados desplazados en diagonal, `#1E293B` + `#0F4C5C`, sin naranja) a `assets/favicon.svg` y se enlazó en el `<head>` de las 18 páginas: `<link rel="icon" type="image/svg+xml" href="assets/favicon.svg">`.
   - **Portada de la maqueta:** en `index.html`, etiqueta de versión a `v1.3 · 2026-12-17` y H1 `Relevo — Tablero de equipo`. En `design-system.md`, encabezado de versión y mención del wordmark del header actualizados a «Relevo».
2. **Tagline A en pie opcional de login e invitación (propuesta para revisión; en la app no se muestra por ahora).** «El trabajo cambia de manos; el registro queda.» aparece sólo en `login.html` e `invite.html`, como línea chica al pie (`.small.muted`, tinta secundaria `--ink-2`, sin negrita ni énfasis). Nunca se agrega al header ni al tablero.
3. **«Tablero» se conserva como sección/nav/board.** No se renombran: la navegación «Tablero» de member/lead, `<h1>Tablero</h1>` de las vistas de tablero, los `aria-label` del board («Tablero del equipo…»), los títulos de sección del índice («Tablero y member», «Tablero · member/lead»), «Tablero sin tarjetas» en `states.html`, ni textos genéricos («tablero», «tablero del equipo»). Tampoco se cambian identificadores técnicos (`window.TABLERO_ICONS`, `data-board-role`, clases/ids) ni el nombre de archivos.
4. **Nada más cambió.** Tokens, colores, tipografías, layout, pantallas, estados, `assets/*.css`, `assets/app.js` e `assets/icons.js` quedan iguales que en v1.2 (salvo el nuevo `assets/favicon.svg`). No se agregó isotipo al login (Q4=A: se mantiene la línea textual).
5. **Historial congelado.** `docs/design/v1/`, `v1.1/` y `v1.2/` no se editan y quedan como historial con el nombre genérico «Tablero». Los documentos `CUESTIONARIO.md` y `SUPUESTOS.md` de esta carpeta se conservan como registro de la ronda v1 y mencionan el nombre genérico original; no describen la marca vigente.

## Vistas y estados cubiertos en v1.3

- **Login (`login.html`) e invitación (`invite.html`):** marca Relevo, línea de marca, pie de marca, favicon y tagline A opcional al pie; tres variantes de invitación intactas.
- **Tablero member/lead, gestión del lead, consola admin, emulación y estados:** wordmark «Relevo» en el header, título de pestaña unificado, favicon enlazado; «Tablero» como sección/nav/board intacto.
- **Índice (`index.html`):** portada con H1 y etiqueta de versión v1.3.

## Pendientes y notas

- Revisión visual del operador en la maqueta `v1.3` (login + tablero con marca) antes de decidir si el tagline A se incorpora al pie de login/invitación en la app; en `web/**` no se muestra por ahora.
- No se tocó `docs/design/v1/`, `v1.1/` ni `v1.2/`, ni `README.md` raíz, ni `docs/brand/**`, ni `web/**`. Sin commits.
- `docs/design/README.md` actualizado con la fila v1.3 del changelog.
