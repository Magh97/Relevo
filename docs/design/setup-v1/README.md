# Maqueta del setup inicial — setup-v1 (Relevo · Tablero de equipo)

Maqueta estática, para revisión del operador, de la pantalla de **configuración inicial guiada** (`/setup`) de Relevo, previa a su implementación en `web/src/**`. Se apoya en el ADR-14 y en la decisión D-39 (`docs/ACLARACIONES.md` §13) y reutiliza la paleta, tipografía y componentes de `docs/design/v1.3/` (dirección «Tormenta en el mar», marca Relevo). No forma parte del historial `v1`–`v1.3`, del sitio ni de otras maquetas, y no los modifica.

HTML y CSS estáticos: sin JavaScript, sin etiquetas de script, sin importaciones CSS, sin fuentes ni recursos externos y sin envío real. Funciona con `file://` y doble clic.

## Contenido

| Archivo | Qué es |
|---------|--------|
| `index.html` | Índice de la maqueta: enlaces a las pantallas, documentos y referencias locales. |
| `setup.html` | Flujo principal en una sola página: pasos 01–05 (bienvenida y comprobaciones, clave de instalación, cuenta de administrador, dirección de la instancia, resumen y confirmar) y estado de éxito «Instalación completada». |
| `states.html` | Estados de error y borde: carga inicial, `403 SETUP_TOKEN_INVALID`, `422` de validación por campo, `429 RATE_LIMITED`, `409 SETUP_ALREADY_COMPLETED`, API caída con «Reintentar» y estados de botones (normal, foco, envío y deshabilitado). |
| `styles.css` | Tokens de `v1.3`, componentes y utilidades de la maqueta (radios 0–2 px, bordes duros, sin sombras decorativas). |
| `assets/favicon.svg` | Isotipo de dos cuadrados; copia literal de `web/public/favicon.svg`. |
| `NOTAS.md` | Decisiones de diseño y UX, microcopy, cumplimiento, cómo revisar y dudas para el operador. |
| `README.md` | Este archivo. |

## Cómo abrirla

1. Doble clic en `index.html` (se abre con `file://`, sin servidor, sin red y sin build).
2. Desde el índice, abrir `setup.html` (flujo principal) y `states.html` (errores y casos borde).
3. En `setup.html`, el índice de pasos (01–05) y los botones «Comenzar», «Continuar» y «Volver» son anclas locales que llevan al bloque correspondiente. «Ir a iniciar sesión» abre el login de la maqueta `v1.3` (`../v1.3/login.html`); en la app el destino es `/login`.
4. Revisar en Chrome a 1280, 900 y 768 px de ancho, con teclado (`Tab`) y con `prefers-reduced-motion` activo.

## Alcance

Es una maqueta de revisión (compuerta de UI): no tiene lógica, backend, autenticación ni persistencia, y no es prueba de la implementación. Las decisiones de diseño, el microcopy y lo que queda para la implementación (`SetupPage` en `web/src/**`, ADR-14 P-32/P-33) están en `NOTAS.md`.
