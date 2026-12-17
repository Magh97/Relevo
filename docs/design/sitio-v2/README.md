# Maqueta del sitio comunitario — sitio-v2 (Relevo · Tablero de equipo)

Maqueta estática, de una sola página y sólo para revisión del operador, del sitio comunitario de presentación y descarga de Relevo, previa a su implementación en `web/public/sitio/` y servicio en `/sitio/` (ADR-12, D-37). HTML + CSS sin JavaScript, sin recursos externos, sin formularios y sin build. `sitio-v1` queda intacta como historial.

## Contenido

- `index.html` — página única: portada editorial (isotipo, wordmark «Relevo», descriptor «Tablero de equipo», tagline A, CTA «Descargar Relevo» → `#descarga` y «Cómo instalar» → `#instalacion`), secciones **01 Qué es**, **02 Beneficios**, **03 Cómo funciona**, **04 Alcance y límites** y **05 Descarga e instalación** (`#descarga`, con el bloque «Cómo instalar» en `#instalacion`), más pie «Autoinstalable · Docker Compose».
- `styles.css` — estilos con los tokens de la paleta «Tormenta en el mar» (`docs/design/v1.3/assets/tokens.css`), pilas locales IBM Plex Sans/Mono con fallbacks, sección 05 (panel de descarga, tres destinos, puesta en marcha segura), responsive a 1280/900/768 px y foco visible.
- `assets/favicon.svg` — isotipo de dos cuadrados, copia literal de `web/public/favicon.svg`.
- `NOTAS.md` — cambios respecto de `sitio-v1`, dirección de diseño, trazabilidad del contenido (D-01…D-37, ADR-12, README raíz), cumplimiento, bloqueantes explícitos (URL real de la release, `LICENSE`, Q6, guía pública del README), decisiones abiertas y cómo revisar.

## Cómo abrirla

Doble clic en `index.html` (funciona con `file://`, sin red ni build). Para revisar el comportamiento pedido, usar Chrome a 1280, 900 y 768 px de ancho y recorrer la página con el teclado. El botón «Descargar Relevo» usa `#descarga` como marcador (ancla a la sección 05) hasta que el operador provea la URL real de la release.

Detalle completo, base de marca, trazabilidad y pendientes en [`NOTAS.md`](NOTAS.md).
