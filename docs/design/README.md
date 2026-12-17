# Diseño de UI — índice y changelog de versiones

Maqueta estática de la UI del tablero de tareas por estado (v1). Cada ronda de observaciones del operador se publica como una **versión nueva** en su propia carpeta; las versiones revisadas no se editan.

## Regla de versionado

1. Cada revisión del operador que pida cambios abre una carpeta nueva `docs/design/vX.Y/` (v1.1, v1.2, v1.3, …): copia de la versión anterior con los cambios aplicados.
2. La versión anterior queda como **historial congelado** (no se toca).
3. Cada versión incluye su `NOTAS.md` con la lista numerada de cambios respecto de la anterior, sus vistas/estados cubiertos y pendientes, además de `README.md`, `design-system.md` y los documentos de la ronda.
4. Este archivo es el índice y changelog; se actualiza al publicar cada versión.
5. La versión **validada por el operador** es la que `dev` implementa en `web/**` (P-13 a P-16, gate de UI de `docs/PLAN.md`). Ninguna versión es código de producción: es HTML + CSS + JS básico, offline, con datos falsos.

## Versiones

| Versión | Fecha | Documento | Estado | Resumen |
|---------|-------|-----------|--------|---------|
| **v1** | 2026-12-16 | [`v1/README.md`](v1/README.md) | Historial (revisada por el operador; no se edita) | Primera maqueta completa: cuestionario y supuestos anti-slop, design system, 17 pantallas HTML + `states.html` + `index.html`, assets (`tokens.css`, `base.css`, `components.css`, `icons.js`, `app.js`), datos falsos en español. Dirección «Tormenta en el mar», `[A+Q 60% + T+H 30% + G 10%]`, tipografía IBM Plex con fallbacks, acento de seguridad `#C2410C` sólo en 5 acciones destructivas. |
| **v1.1** (ronda C-03) | 2026-12-16 | [`v1.1/README.md`](v1.1/README.md) · [`v1.1/NOTAS.md`](v1.1/NOTAS.md) | Validada por el operador (2026-12-16) | **D-33:** lead principal obligatorio + lead en preparación (sucesor) opcional, máximo 2 leads; `admin-teams.html` con los cuatro estados (sin principal / sin sucesor / con sucesor / designar), confirmaciones destructivas para acciones sobre personas, error `409 primary_lead_required`; textos cruzados en `admin-users.html`, `admin-audit.html` (`leadKind`), `index.html`, `README.md`. **D-34:** combobox autocompletado accesible (ARIA 1.2, filtrado case- y acento-insensible, «Sin resultados», teclado) en los 15 `<select>` de formularios y en el selector de equipo del header (7 → total 22 comboboxes); documentado en `design-system.md` §9.10; `states.html` suma el bloque 12. |
| **v1.2** | 2026-12-16 | [`v1.2/NOTAS.md`](v1.2/NOTAS.md) | Sync de corrección responsive (sin cambios de diseño) | Fix de sidebar admin en `md` alineado con la app (`web/src/styles/base.css`, commit `2edb92b`): en `v1.2/assets/base.css`, bloque `@media (max-width: 1023px)`, `.admin-shell { align-content: start; }` y `.sidebar { align-self: start; align-items: center; }`. Copia recursiva de v1.1 (28 archivos); v1.1 intacta como historial congelado. |
| **v1.3** | 2026-12-17 | [`v1.3/NOTAS.md`](v1.3/NOTAS.md) | Marca Relevo aplicada (vista para revisión) | Aplica la marca **Relevo** (D-35; Q1–Q8) sobre la copia de v1.2 (28 archivos + `assets/favicon.svg`): título `Relevo — Tablero de equipo` en las 18 páginas, wordmark «Relevo» en headers/topbars/login/invitación/admin/emulado, línea de marca «Relevo · Tablero de equipo» en login y «Relevo · Invitación» en invitación, favicon/isotipo de dos cuadrados enlazado en todas las páginas, y tagline A «El trabajo cambia de manos; el registro queda.» como pie opcional sólo en login e invitación (en la app no se muestra por ahora). «Tablero» se conserva como sección/nav/board; sin cambios de tokens, layout, pantallas ni JS. `v1`–`v1.2` quedan como historial congelado con el nombre genérico «Tablero». |

> **Known issue v1.1 (detectado en Chrome sobre la app, 2026-12-16):** en `assets/base.css`, el bloque `@media (max-width: 1023px)` deja la sidebar admin estirada (272 px) con enlaces de 255 px bajo el header; faltan `.admin-shell { align-content: start; }` y `.sidebar { align-self: start; align-items: center; }`. Se corrigió en la app (`web/src/styles/base.css`, commit `2edb92b`, verificado en Chrome a 900/768/1280). `v1.1` no se edita (historial congelado): quedó sincronizado en `v1.2` y ya no aplica a la última versión. **Regla del master (`docs/PLAN.md` §10):** la verificación de UI se hace en Chrome real a 1280/900/768; la maqueta no es prueba.

## Sitio de presentación — `sitio-v1`

Maqueta estática aparte del sitio interno de presentación de Relevo en `/sitio/` (ADR-11, D-36), previa a su implementación en `web/public/sitio/`. No forma parte del historial `v1`–`v1.3` y no las modifica.

| Versión | Fecha | Documento | Estado | Resumen |
|---------|-------|-----------|--------|---------|
| **sitio-v1** | 2026-12-17 | [`sitio-v1/README.md`](sitio-v1/README.md) · [`sitio-v1/NOTAS.md`](sitio-v1/NOTAS.md) | Maqueta para revisión del operador | Página única HTML + CSS sin JavaScript, sin recursos externos, sin formularios y con `noindex,nofollow`: portada editorial con isotipo de dos cuadrados, wordmark «Relevo», descriptor «Tablero de equipo», tagline A (sólo en la portada) y CTA «Abrir Relevo»; secciones 01 Qué es, 02 Beneficios (trazables a D-01…D-36), 03 Cómo funciona, 04 Alcance y límites de v1 y 05 Acceso; paleta «Tormenta en el mar» y tokens de `v1.3`, responsive 1280/900/768, foco visible y «Saltar al contenido». |
| **sitio-v2** | 2026-12-17 | [`sitio-v2/README.md`](sitio-v2/README.md) · [`sitio-v2/NOTAS.md`](sitio-v2/NOTAS.md) | Maqueta para revisión del operador | Copia de `sitio-v1` orientada a la comunidad (ADR-12, D-37), sin meta de bloqueo de indexación: portada con CTA principal «Descargar Relevo» (marcador `#descarga` con TODO de URL real de la release) y secundario «Cómo instalar» (`#instalacion`), tagline A sólo en portada; secciones 01 Qué es, 02 Beneficios, 03 Cómo funciona, 04 Alcance y límites de v1 y nueva 05 Descarga e instalación (panel de release `v1.0.0`, requisito Docker con Docker Compose, tres destinos —on-premise/LAN, VPS, Docker local— con el mismo compose, puesta en marcha segura y nota de alcance); pie «Autoinstalable · Docker Compose»; mismo sistema visual, tokens, responsive 1280/900/768 y accesibilidad; `sitio-v1` intacta. |

## Setup inicial — `setup-v1`

Maqueta estática de la pantalla de instalación inicial guiada (`/setup` de Relevo; ADR-14, D-39), previa a su implementación en `web/src/**`. No forma parte del historial `v1`–`v1.3` ni de las maquetas del sitio, y no los modifica.

| Versión | Fecha | Documento | Estado | Resumen |
|---------|-------|-----------|--------|---------|
| **setup-v1** | 2026-12-17 | [`setup-v1/README.md`](setup-v1/README.md) · [`setup-v1/NOTAS.md`](setup-v1/NOTAS.md) | Maqueta para revisión del operador | Pantalla de configuración inicial en HTML + CSS estáticos: flujo de una sola página con los pasos 01–05 (bienvenida y comprobaciones, clave de instalación con ayuda de `docker compose logs api`, cuenta de administrador, dirección de la instancia, resumen y confirmar) y estado de éxito «Instalación completada»; `states.html` con carga inicial, 403 SETUP_TOKEN_INVALID, 422 por campo, 429 RATE_LIMITED, 409 SETUP_ALREADY_COMPLETED, API caída con «Reintentar» y estados de botones; misma paleta «Tormenta en el mar» y tokens de `v1.3`, marca `Relevo · Tablero de equipo` con isotipo, sin el tagline en la app, sin naranja de seguridad, sin etiquetas de script ni recursos externos; accesible y responsive 1280/900/768. |

## Cómo revisar una versión

Abrir con doble clic el `index.html` de la carpeta de la versión (funciona con `file://`, sin red ni build). El índice enlaza todas las pantallas y estados; las diferencias respecto de la versión anterior están en el `NOTAS.md` de esa carpeta.
