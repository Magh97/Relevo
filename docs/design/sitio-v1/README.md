# Maqueta del sitio de presentación — sitio-v1 (Relevo · Tablero de equipo)

Maqueta estática, de una sola página y sólo para revisión del operador, del sitio interno de presentación de Relevo que se implementará en `web/public/sitio/` y se servirá en `/sitio/` (ADR-11, D-36). HTML + CSS sin JavaScript, sin recursos externos, sin formularios y sin build.

## Contenido

- `index.html` — página única: portada editorial (isotipo, wordmark «Relevo», descriptor «Tablero de equipo», tagline A y CTA «Abrir Relevo»), secciones **01 Qué es**, **02 Beneficios**, **03 Cómo funciona**, **04 Alcance y límites** y **05 Acceso**, más pie.
- `styles.css` — estilos con los tokens de la paleta «Tormenta en el mar» (`docs/design/v1.3/assets/tokens.css`), pilas locales IBM Plex Sans/Mono con fallbacks, responsive a 1280/900/768 px y foco visible.
- `assets/favicon.svg` — isotipo de dos cuadrados, copia literal de `web/public/favicon.svg`.
- `NOTAS.md` — qué es la maqueta, decisiones de composición, trazabilidad del contenido (D-01…D-36 / ADR-11), cumplimiento, cómo revisar y pendientes para el operador.

## Cómo abrirla

Doble clic en `index.html` (funciona con `file://`, sin red ni build). Para revisar el comportamiento pedido, usar Chrome a 1280, 900 y 768 px de ancho y recorrer la página con el teclado.

Detalle completo, base de marca, trazabilidad y pendientes en [`NOTAS.md`](NOTAS.md).
