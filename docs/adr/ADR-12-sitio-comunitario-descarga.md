# ADR-12 — Sitio comunitario de Relevo, descarga e instalación autoinstalable

> **Estado:** propuesto / en ejecución (2026-12-17; el operador aprobó `sitio-v1` y pidió orientar la página a la comunidad con enlace de descarga o equivalente). **Nota:** el origen real de la descarga (GitHub Releases, repo `Magh97/Relevo`, MIT) y el host de publicación de la landing (GitHub Pages) quedan fijados en ADR-13. · rol: architect.
> **Insumos:** ADR-11 (aceptado; sitio estático en `/sitio/`), `docs/ACLARACIONES.md` §9–§10 (D-35, D-36, Q1–Q8), `docs/brand/CONCEPTOS.md`, `docs/design/sitio-v1/NOTAS.md`, `README.md` (operación y variables), `docs/ARQUITECTURA.md` §2.
> **Relación con ADR-11:** **reemplaza parcialmente** ADR-11/D-36 en audiencia, encabezado/CTA, pie, indexación y contenido de acceso; **se mantiene** la mecánica: página estática en `web/public/sitio/`, servida en `/sitio/` por el nginx existente, sin JS, sin backend, sin recursos externos y sin cambios de compose/Caddyfile/nginx. **Publicado (2026-12-17):** `web/public/sitio/` en `main` `111aa35` (commit `Task: P-29`) y landing en `https://magh97.github.io/Relevo/`; descarga activa en `https://github.com/Magh97/Relevo/archive/refs/tags/v1.0.0.zip`.

## Contexto

- El operador aprobó la maqueta `sitio-v1` y precisó el propósito: **Relevo es una aplicación para la comunidad, que cada equipo instala en su propio servidor** — on-premise/LAN, VPS o Docker local. El sitio debe ser **solo una página de presentación** de la aplicación y sus beneficios, con un **enlace de descarga** (o equivalente: instrucciones de instalación) para quien todavía no la tiene.
- `sitio-v1` se diseñó como presentación **interna**: `noindex,nofollow`, pie «Uso interno · red local», CTA «Abrir Relevo» → `http://localhost:8080/` y sección «Acceso» que decía «sin alta pública». Nada de eso sirve a un visitante externo que no tiene la app instalada; el CTA principal debe llevar a descargar/instalar.
- Restricciones y estado real que condicionan la solución:
  - **No hay todavía una URL pública de descarga:** el repositorio no tiene remoto configurado, no existen releases publicados ni archivo de licencia. No se pueden inventar URLs, versiones ni licencias (regla: sin datos inventados).
  - La instalación soportada hoy es **Docker Compose** (`db`, `api`, `web`, `proxy`; un solo puerto publicado; sin correo saliente; sin servicios externos). No hay binarios nativos ni imagen publicada en un registry; describir «instalador» o «un clic» sería falso.
  - **Marca/Q6:** D-35/Q6 eligieron «Relevo» como nombre interno con la regla «si se publica, búsqueda formal de registro (clases 9 y 42) y dominio antes de invertir». Pasar a comunidad **reabre Q6**: hay colisiones conocidas (relevo.cc, relevo.com, apps «Relevo», etc.). La publicación pública exige licencia y esa búsqueda previa; este ADR no decide el nombre de nuevo, sólo activa la regla ya acordada.
  - **Exposición:** la página sigue siendo estática dentro de la imagen `web` y se sirve por el `proxy` en la LAN de este entorno; la publicación a Internet (si se hace) es un despliegue del operador en su VPS/proxy TLS, fuera del compose de este repo. Sin nuevos servicios.
  - Presupuesto de workers y cuota de Go: sin cambios (sólo HTML/CSS/copias; build actual de `web`).

## Decisión

1. **Reorientar la página a comunidad y autoinstalación** (nueva maqueta `docs/design/sitio-v2/`, copia de `sitio-v1`; `sitio-v1` queda como historial):
   - Retirar el marco interno: pie «Uso interno · red local», `noindex,nofollow`, «sin alta pública» como cierre, y el CTA «Abrir Relevo» que apunta a `localhost`.
   - Portada: mismo isotipo, wordmark, descriptor y tagline A (Q1), pero el párrafo presenta Relevo como tablero de equipo **autoinstalable** (on-premise/LAN, VPS o Docker) y el CTA principal es **«Descargar Relevo»** con secundario **«Cómo instalar»** (ancla a la sección 05).
   - Nueva sección **05 Descarga e instalación** (reemplaza «Acceso»):
     - **Descarga:** versión `v1.0.0` (primera release; el número se confirma al etiquetar), requisito **Docker con Docker Compose**, botón/enlace «Descargar Relevo» al archivo fuente de la release del repositorio público, y una nota de que la imagen se construye en el propio servidor (no hay binario ni instalador nativo).
     - **Tres destinos, mismo compose:** (a) **On-premise / LAN** — `docker compose up -d --build`, único puerto 8080, datos en el volumen `pgdata`; (b) **VPS** — la misma pila detrás de un proxy TLS del host, con `COOKIE_SECURE=true`, `PUBLIC_BASE_URL` con el dominio real y `ALLOWED_ORIGIN` si aplica; (c) **Docker local (prueba)** — igual que (a) en una máquina personal. Sin prometer hosting gestionado, SaaS, un clic ni correo saliente.
     - **Puesta en marcha segura:** cambiar `ADMIN_EMAIL`/`ADMIN_PASSWORD` semilla (los valores del compose son de desarrollo), no reutilizar credenciales de desarrollo, respaldar `pgdata`; si el equipo es nuevo, el admin crea el equipo y designa al lead, y el lead comparte la invitación de un solo uso (D-03, D-12, D-13).
     - **Enlace de descarga:** en el HTML es **un único `href` literal** (sin JS) a la URL real de releases que provea el operador. Mientras no exista esa URL pública, la maqueta `sitio-v2` usa un marcador de ancla (`#descarga`) señalado como pendiente en `NOTAS.md`; **no se implementa en `web/public/sitio/` con una URL muerta ni ficticia**.
2. **Distribución recomendada (para habilitar el enlace):** repositorio público (GitHub/GitLab/Codeberg u otro) con la etiqueta **`v1.0.0`** y su **archivo fuente** (`Source code`/tarball, que el hosting genera gratis) como artefacto de descarga; la página enlaza a esa release o a `…/releases/latest`. No se publican binarios ni imágenes de contenedor en este ADR; pueden añadirse después sin cambiar la página (mismo CTA y versión).
3. **Precondiciones de publicación (bloqueantes para el enlace público, no para la maqueta):**
   - **URL real** del repositorio/release (decisión del operador; hoy no hay remoto).
   - **Licencia** elegida por el operador y archivo `LICENSE` en la raíz (sin licencia no se puede redistribuir legalmente; el ADR no elige la licencia).
   - **Q6 reabierta:** registrar la búsqueda formal de registro (clases 9 y 42) y de dominio antes de publicitar la marca fuera de la LAN interna, dejando el resultado en `docs/ACLARACIONES.md` (Q6–B). Si la búsqueda desaconseja «Relevo», se decide entonces el cambio de nombre antes de publicar la página.
   - **Guía de instalación pública:** README raíz con secciones «Instalación (Docker, on-premise, VPS)», requisitos, variables, TLS y respaldo (hoy el README es de operación/desarrollo) y claramente marcados los secretos demo como solo-desarrollo. Opcionalmente `docs/INSTALACION.md` enlazado desde el sitio.
   - **Checklist de la página:** sin `noindex`, sin «uso interno», sin enlaces muertos, sin métricas/testimonios/capturas inventadas, sin promesas fuera de v1.
4. **Qué no cambia:** topología (4 servicios, sólo `proxy` publica puerto en el compose del repo), ruta `/sitio/` servida por `web` nginx, CSP existente (sin `<script>`, sin `style-src` externo, sin fuentes CDN), sin formularios ni analítica, `#C2410C` fuera del sitio, tagline A sólo en portada, marca e identificadores técnicos intactos, ruta de la app y API. El enlace de descarga es una navegación (`<a href>`) a la página de releases: no requiere cambios de CSP ni de nginx.

**Costo:** bajo. Edición de dos textos/secciones y un `href` en HTML/CSS estáticos; guía de instalación y `LICENSE` en docs; creación de la release en el hosting elegido una sola vez.
**Reversibilidad:** alta. Cambiar el `href` o retirar la sección 05 devuelve la página a presentación pura; no hay datos, migraciones ni contratos.

## Alternativas rechazadas

1. **Servir el zip/tarball del código desde `/sitio/descargas/` dentro de la misma imagen `web` (generado o commiteado).** Rechazado: el contexto de build de `web` es `./web`, no la raíz del repo; habría que commitear binarios en el historial (crece y se desactualiza en cada release) o cambiar el build/compose; la página quedaría atada a un archivo que hay que regenerar manualmente y sin control de versión real. Un hosting de código con tags resuelve el artefacto y el versionado sin tocar compose; si más adelante se exige distribución 100 % offline por LAN, se reconsidera con un script de empaquetado y un ADR.
2. **Publicar una imagen Docker en un registry como «descarga» principal.** Rechazado por ahora: exige cuenta/registry, pipeline de publicación, manejo de credenciales y nombres de imagen, y el usuario igual necesita un `docker-compose`/variables/TLS; no reemplaza el archivo fuente y es más superficie que mantener para v1. Se puede sumar como complemento del mismo CTA sin cambiar el diseño.
3. **Mantener el CTA «Abrir Relevo» / un enlace a una demo alojada.** Rechazado: no hay demo pública ni hosting gestionado; un visitante externo no tiene una instancia en `localhost:8080` y el sitio que corre dentro de una instalación no debe confundir «abrir la app de este servidor» con «probar el producto». La página es de presentación y descarga; la app se abre tras instalar (o desde `/` en la propia instancia, sin CTA de marketing).
4. **Instalador nativo, binario por sistema operativo o `curl | bash`.** Rechazado: hoy sólo existe despliegue Docker Compose; no hay binarios multiplataforma ni se van a mantener; un one-liner remoto añade riesgo de seguridad sin beneficio frente a descargar el fuente y correr el compose incluido.
5. **Crear un segundo sitio/SSG/landing separado para la comunidad.** Ya rechazado en ADR-11: nueva superficie, build y despliegue que no caben en las restricciones (1,5 GB, cuota Go, sin servicio nuevo). La misma página estática en `/sitio/` sirve a la LAN y a un VPS del operador.
6. **Publicar el repo/enlace ya con una URL supuesta o un botón «próximamente».** Rechazado: viola «sin datos inventados» y deja enlaces muertos; el enlace se cablea cuando el operador provea la URL real y la licencia.

## Consecuencias

- **Documentos que cambian:**
  - `docs/adr/ADR-12-sitio-comunitario-descarga.md` (nuevo, este documento) y nota en `docs/adr/ADR-11-sitio-presentacion.md` (reemplazo parcial: audiencia/CTA/indexación; mecánica vigente).
  - `docs/ACLARACIONES.md` §11 **D-37** (sitio comunitario, descarga/instalación, Q6 reabierta, sin cambio de topología).
  - `docs/ARQUITECTURA.md` §0 (fila ADR-12) y §2 (nota del sitio comunitario; sin servicios nuevos).
  - `docs/PLAN.md` (P-28 maqueta `sitio-v2`; P-29 implementación y publicación, bloqueada por URL/licencia/Q6; P-30 docs/README/instalación si se separa).
  - `docs/brand/CONCEPTOS.md` §5.2.1 (audiencia comunidad, CTA descarga, sin `noindex`, prohibición de prometer SaaS/demo/hosting gestionado).
  - `docs/design/sitio-v2/**` + fila en `docs/design/README.md` (maqueta revisada; `sitio-v1` intacta).
  - Al implementar: `web/public/sitio/**`, `README.md` (instalación pública, secretos demo marcados), `LICENSE` (elección del operador), opcional `docs/INSTALACION.md`, `scripts/smoke.sh` y `tests/e2e/run-e2e.mjs` (aserciones de `/sitio/` sin `noindex` y con enlace de descarga real).
- **Requisitos afectados:** ADR-01 (origen único/4 servicios, intacto), ADR-11/D-36 (parcialmente reemplazados), Q1 (tagline A sigue sólo en portada), Q4 (sin isotipo en login; el sitio sí lo usa en portada), Q6 (reabierta: búsqueda formal antes de publicar), D-35 (marca), D-03/D-12/D-13/D-14/D-25/D-26/D-33 (instalación y puesta en marcha descritas sin inventar), §9 de `docs/ARQUITECTURA.md` (CSP/seguridad; sin `<script>` ni externos), §10 de `docs/PLAN.md` (Chrome real 1280/900/768; sin push).
- **Riesgos y mitigación:** (a) URL de descarga muerta o de terceros → gate de implementación: no se publica el `href` hasta que la URL real exista y responda 200, y se fija un solo literal revisable; (b) la página promete más de lo instalable (SaaS, un clic, correo) → texto limitado a Docker Compose, on-premise/VPS y límites de v1, con QA que revisa contra README/compose; (c) sin licencia no es distribuible → bloqueante previo a publicar; (d) Q6/colisión de nombre → búsqueda formal registrada antes de publicitar; (e) secretos demo en la guía → marcar solo-desarrollo y exigir cambio en la puesta en marcha; (f) si el sitio se publica en un VPS, la responsabilidad TLS/cabeceras/backup es del host → el sitio no cambia el compose y la guía lo indica.
- **Qué no cambia:** API, BD, auth, cookie, roles, stack de 4 servicios, build de `web` (1,5 GB), cuota Go, versión fijada de OpenCode, maquetas `v1`–`v1.3` y `sitio-v1`.

## Criterios de aceptación

Todos afirmables **verdaderos o falsos** con evidencia:

1. **URL de descarga real:** el HTML de `/sitio/` contiene un `<a>` «Descargar Relevo» con `href` `https://…` (no `localhost`, no `#`, no placeholder) que responde **200**; la página de releases referida existe con la etiqueta `v1.0.0` (o la versión declarada en la página) y la versión visible coincide con la etiqueta.
2. **Instalación reproducible desde la descarga:** en un directorio limpio, a partir del archivo descargado, `docker compose up -d --build` levanta los 4 servicios, `GET /api/health` → `{"status":"ok"}`, `GET /` → 200 y se puede iniciar sesión con `ADMIN_EMAIL`/`ADMIN_PASSWORD` configurados (sin depender de los defaults de desarrollo); los pasos de la sección 05 coinciden con lo ejecutado.
3. **Sin marco interno ni indexación bloqueada:** `grep -rE 'noindex|Uso interno|localhost:8080' web/public/sitio/` no devuelve coincidencias; el texto dice que la app se instala en servidor propio (on-premise/VPS) o Docker y no promete SaaS, demo alojada, hosting gestionado ni un clic.
4. **Sin regresión técnica:** `grep -RE '<script|https://|@import|#C2410C' web/public/sitio/` sólo admite la URL del `href` de descarga (y recursos propios si los hubiera) — sin scripts, sin CSS/fuentes externas; `docker compose config --services` sigue siendo `db`, `api`, `web`, `proxy`; sólo `proxy` publica puerto; `docker-compose.yml`, `proxy/Caddyfile` y `web/nginx.conf` sin diff; `npm test` 71/71, `npm run build` OK, E2E 10/10, `scripts/smoke.sh` exit 0.
5. **Contenido y marca:** afirmaciones de beneficios trazables a D-01…D-37/ADR (sin cifras, testimonios ni capturas inventadas); tagline A sólo en portada; isotipo de dos cuadrados; `#C2410C` ausente; sin emojis; español formal/neutro; pie sin «Uso interno · red local».
6. **UI real:** Chrome 1280/900/768 sin scroll horizontal, un solo `h1`, foco visible, `prefers-reduced-motion` respetado, sin errores de consola bajo la CSP existente; enlace «Cómo instalar» lleva a `#instalacion`/`#descarga` y el foco llega a la sección.
7. **Licencia y Q6 antes de publicar:** existe `LICENSE` en la raíz elegido por el operador; en `docs/ACLARACIONES.md` está registrado el resultado de la búsqueda formal de registro/dominio (Q6) antes de exponer la página fuera de la LAN. Si cualquiera de las dos no existe, el criterio es falso y la publicación queda bloqueada.
8. **Guía pública:** `README.md` contiene secciones de instalación para on-premise/LAN, VPS y Docker local, con requisitos, variables principales, TLS (`COOKIE_SECURE=true`, `PUBLIC_BASE_URL`) y respaldo de `pgdata`, y marca los secretos de desarrollo como sólo-desarrollo.

## Documentos que cambian

- Nuevo: `docs/adr/ADR-12-sitio-comunitario-descarga.md`.
- `docs/adr/ADR-11-sitio-presentacion.md` (nota de reemplazo parcial).
- `docs/ACLARACIONES.md` (§11, D-37).
- `docs/ARQUITECTURA.md` (§0 ADR-12; §2 nota).
- `docs/PLAN.md` (P-28, P-29 y precondiciones).
- `docs/brand/CONCEPTOS.md` (§5.2.1).
- `docs/design/sitio-v2/**` + `docs/design/README.md` (maqueta revisada).
- Al implementar (agentes `ui`/`dev`/`qa`/`docs`): `web/public/sitio/**`, `README.md`, `LICENSE`, opcional `docs/INSTALACION.md`, `scripts/smoke.sh`, `tests/e2e/run-e2e.mjs`.
