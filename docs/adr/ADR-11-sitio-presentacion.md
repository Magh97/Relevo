# ADR-11 — Sitio de presentación de Relevo (estático, en la LAN)

> **Estado:** aceptado por el operador (2026-12-17); **reemplazado parcialmente por ADR-12** (audiencia comunidad, CTA de descarga, sin `noindex` ni pie interno). Sigue vigente la mecánica: página estática en `web/public/sitio/` servida en `/sitio/` por el `web` nginx existente, sin servicio nuevo. · rol: architect.
> **Insumos:** `docs/ACLARACIONES.md` §9 (D-35, Q1–Q8), `docs/brand/CONCEPTOS.md`, `docs/ARQUITECTURA.md` §0–§2 (ADR-01), `docs/PLAN.md` §10.
> **Alcance:** nueva capacidad de cara al usuario (página que presenta Relevo y sus beneficios). No cambia la API, la BD ni el modelo de autorización.

## Contexto

- Relevo es una herramienta interna de tablero de equipo (v1 cerrada y verificada). Hoy la única superficie web es la SPA autenticada en `/` (login, invitación `/invite/{token}`, tablero y consola admin) detrás de `proxy` (Caddy) → `web` (nginx) → `api` (.NET) → `db`.
- El operador pide un **website** que presente la aplicación y los beneficios de usarla. No hay aún ningún contenido de presentación fuera del `README.md` y del dossier de marca.
- Restricciones fijas que condicionan el diseño:
  - **Exposición sólo en la LAN.** El sitio no se publica en Internet; se sirve por el mismo `proxy` y el mismo puerto `8080` del stack.
  - **Sin servicios nuevos sin ADR** y topología de origen único (ADR-01: 4 servicios `db`, `api`, `web`, `proxy`; sólo `proxy` publica puerto).
  - La **decisión Q6=A** mantiene «Relevo» como nombre interno y no como marca publicada: un sitio de presentación interno es coherente con eso si no se indexa ni se promociona fuera de la LAN.
  - Los **boards de trabajadores de 1,5 GB** y la **cuota compartida de Go** desaconsejan sumar toolchains, generadores pesados o builds nuevos: el sitio debe construirse con lo que ya existe.
  - **Marca decidida:** «Relevo», descriptor «Tablero de equipo», territorio «El turno que se hereda», tagline A «El trabajo cambia de manos; el registro queda.» (permitido en presentación/README), isotipo de dos cuadrados, `#C2410C` reservado a acciones destructivas, microcopy formal/neutro sin emojis, sin datos inventados.

## Decisión

**Publicar un sitio estático de una sola página en `web/public/sitio/`**, servido por el `web` (nginx) existente y enlazado bajo **`/sitio/`** en el mismo origen y puerto del stack (`http://localhost:8080/sitio/` en desarrollo; el host interno de la LAN en operación). Sin JS, sin backend, sin formularios, sin recursos externos.

1. **Ubicación y servicio.** Los archivos (`web/public/sitio/index.html`, `styles.css`, `favicon.svg`/isotipo y, si se usan, fuentes locales) los copia el build de Vite sin procesarlos, porque `web/public/` ya se copia tal cual a `dist/` y la imagen `web` ya lo incluye (corregido en P-23). nginx ya sirve archivos estáticos con `try_files $uri $uri/ /index.html`: `/sitio/` resuelve al `index.html` estático y las rutas de la SPA (`/`, `/login`, `/invite/...`, `/t/...`, `/admin/...`) no se tocan. **No hay servicio nuevo, ni contenedor, ni puerto, ni cambio de compose/Caddyfile.**
2. **Contenido (una página, secciones).** Todo afirmado debe corresponder a una decisión D-01…D-35 o a `docs/ARQUITECTURA.md`; prohibido inventar métricas, testimonios, clientes o capturas con datos reales.
   - **Portada:** isotipo + wordmark «Relevo», descriptor «Tablero de equipo», tagline A, párrafo de qué es y CTA «Abrir Relevo» → `/` (la app existente).
   - **Qué es:** tablero por estado con 4 columnas fijas (To-do / In Progress / Blocked / Completed), multi-equipo y sprints.
   - **Beneficios (agrupados y trazables):** claridad (estados fijos, bloqueo con motivo); foco (el member sólo ve sus tarjetas; el lead ve todo el equipo; contadores privados); continuidad (lead principal + sucesor, relevo en una operación; cierre de sprint con paso de lo no completado y lo completado como histórico); orden (categorías globales + de equipo + solicitudes); control (auditoría inmutable de toda mutación; admin fuera del tablero, sólo emulación de lectura); sencillez operativa (sin tiempo real, polling 30 s; sin correo saliente, invitación por enlace de un solo uso; funciona en la LAN).
   - **Cómo funciona:** roles member / lead / admin; ciclo de sprint (programado → activo → cerrado, autocierre al fin de la fecha en la zona del equipo, sprint temporal); relevo del lead.
   - **Alcance y límites de v1:** sin tiempo real, sin correo saliente, sin métricas calculadas, sin modo oscuro, cierre de sprint irreversible; una declaración breve y honesta.
   - **Acceso:** cómo se entra (enlace a `/`, invitación que envía el lead); sin alta pública.
3. **Marca y tono.** Wordmark tipográfico, isotipo de dos cuadrados, tagline A en portada; paleta clara «Tormenta en el mar»; IBM Plex Sans/Mono con los mismos fallbacks locales que la app (sin CDN; si no se incorporan fuentes locales, se usan los fallbacks del sistema); sin ilustraciones ni emojis; sin naranja de seguridad como color decorativo. Microcopy español formal/neutro. `<meta name="robots" content="noindex,nofollow">` por Q6=A; sin analítica, cookies ni terceros.
4. **Seguridad y cabeceras.** El sitio cumple la CSP ya existente en Caddy/nginx (`default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'`): cualquier script inline estaría prohibido; el diseño no necesita JS, así que no se agrega. Los enlaces externos no existen; no hay formularios ni envío de datos. La ruta `/sitio/*` no toca `/api/*` ni la cookie `tablero_session`.
5. **Proceso de entrega.** Primero una maqueta estática revisable en Chrome real (1280/900/768) con la marca y el contenido de §2; con aprobación del operador, `ui`/`dev` la implementa en `web/public/sitio/`; `qa` verifica en Chrome real y con smoke/E2E; `docs` actualiza README y docs. Rama `task/*` encadenada, sin push, como el resto del proyecto.

**Costo:** bajo. Un HTML + un CSS + isotipo (~15–30 KB) copiados por el build ya existente; sin dependencias npm nuevas, sin toolchain extra, sin memoria adicional fuera de la del build actual de `web` (compatible con el board de 1,5 GB); sin uso de la cuota de Go.

**Reversibilidad:** alta. Borrar `web/public/sitio/` y la aserción de smoke/E2E devuelve el estado anterior; el sitio es estático, sin datos, sin migraciones y sin contrato de API del que dependan otros módulos.

## Alternativas rechazadas

1. **Sitio público con generador/SSG y despliegue aparte (Astro/Vite marketing, Vercel/Netlify, subdominio con TLS).** Rechazado por: nueva superficie pública y nuevo servicio/servidor, contradice la exposición sólo-LAN y Q6=A (marca interna con colisiones conocidas); suma dependencias y build que no caben con holgura en boards de 1,5 GB; DNS/TLS/renovación y una revisión de seguridad nueva para una herramienta interna. Si algún día se decide publicar, se reabre con búsqueda formal de registro (Q6=B) y un ADR propio.
2. **Landing como ruta pública de la SPA React existente (`/conocer` dentro de `web/src`).** Rechazado por: mete contenido de marketing en el bundle y el router de la aplicación autenticada, obliga a excepciones en los guards de sesión y en el layout del shell, y hace que un cambio de texto pase por Vitest/build de React; la página no necesita estado ni componentes. Un HTML/CSS estático en `web/public/sitio/` logra lo mismo con cero JS y sin tocar la SPA.
3. **Contenedor o servicios separados (nuevo servicio `site` con nginx/Caddy, `file_server` en Caddy con volumen montado, o segundo puerto/subdominio).** Rechazado por: nueva imagen y/o configuración de proxy, más puertos o rutas que asegurar, y acoplamiento del proxy a un release adicional; además delata un servicio nuevo sin necesidad real. La regla es no agregar servicio salvo que ninguna opción existente alcance, y aquí `web` ya sirve estáticos en el origen único.
4. **CMS/landing SaaS externo (Notion, Framer, WordPress).** Rechazado por: depende de terceros y de salida a Internet, no funciona en la LAN, introduce cookies/analytics ajenos y datos fuera del control del equipo, y contradice el sistema de marca propio (tipografía, tokens, CSP, sin terceros).
5. **Generador estático en Go (Hugo) o toolchain adicional.** Rechazado por: una página HTML/CSS no justifica un binario y un paso de build extra; consume cuota compartida de Go y tiempo de workers de 1,5 GB sin beneficio.

## Consecuencias

- **Documentos que cambian al aprobar:**
  - `docs/ARQUITECTURA.md` §0 (fila ADR-11) y §2 (ruta `/sitio/*` servida por `web` nginx; topología y compose sin cambios).
  - `docs/PLAN.md` (nuevas tareas: maqueta del sitio revisable; implementación `ui`/`dev` en `web/public/sitio/`; verificación `qa`; docs/README).
  - `docs/ACLARACIONES.md` §10, **D-36**: «Sitio interno de presentación en `/sitio/`, estático, LAN-only, `noindex`, tagline A habilitado en presentación; sin nueva superficie pública ni cambio en Q6».
  - `docs/brand/CONCEPTOS.md` §5 (aplicación de marca al sitio: tagline A, isotipo, territorio «El turno que se hereda», regla del naranja) y nota del uso del descriptor.
  - `README.md` (sección breve: qué es `/sitio/` y cómo abrirlo en LAN).
  - `scripts/smoke.sh` y `tests/e2e/run-e2e.mjs` (aserción de `/sitio/` → 200 y título) — los editan los agentes de implementación, no el architect.
  - `web/nginx.conf` **no** cambia (ya sirve `try_files`); `docker-compose.yml` y `proxy/Caddyfile` **no** cambian.
- **Requisitos afectados:** ADR-01 (origen único y 4 servicios, se preserva); CSP/seguridad §9 (el sitio debe cumplirla sin scripts inline; sin terceros); Q1–Q8 (tagline A y `#C2410C` sólo destructivo; descriptor en primera exposición; sin mascota); Q6=A (noindex, sin publicación); D-01…D-35 (todo texto del sitio debe ser trazable; no prometer tiempo real, correo saliente ni métricas, que están fuera de v1); proceso §10 de `docs/PLAN.md` (verificación de UI en Chrome real 1280/900/768).
- **Riesgos y mitigación:** (a) el sitio viaja en cada imagen `web`, pero pesa kilobytes y no toca el runtime; (b) contenido desactualizado si cambian reglas: cada afirmación cita una decisión y el sitio se revisa en el mismo cambio que la decisión; (c) si alguien expone la imagen fuera de la LAN, `noindex` no es control de acceso: la regla LAN-only sigue en la capa de red y el sitio no contiene datos sensibles; (d) suma una ruta no autenticada: sólo contiene información pública del producto, sin formularios ni datos.
- **Qué no cambia:** API, BD, cookie, roles, flujos de invitación/login, tests existentes (salvo la aserción nueva), stack de 4 servicios y versión fijada de OpenCode.

## Criterios de aceptación

Todos deben poder afirmarse **verdaderos o falsos** con evidencia:

1. **Ruta servida:** `curl -s -o /dev/null -w '%{http_code}' http://localhost:8080/sitio/` devuelve `200` y el cuerpo contiene `Relevo — Tablero de equipo` y el tagline exacto «El trabajo cambia de manos; el registro queda.».
2. **Sin recursos externos ni JS:** `grep -RE 'https?://|@import|<script' web/public/sitio/` no devuelve coincidencias (salvo comentarios de texto si existieran); la respuesta de `/sitio/` cumple la CSP existente sin errores en consola de Chrome.
3. **Sin servicio nuevo:** `docker compose config --services` lista exactamente `db`, `api`, `web`, `proxy`; sólo `proxy` publica puerto (`8080:80`); `docker-compose.yml` y `proxy/Caddyfile` sin cambios en el diff.
4. **Sin regresión de la app:** `npm test` (Vitest) 71/71, `npm run build` OK, `node tests/e2e/run-e2e.mjs` 10/10, `scripts/smoke.sh` exit 0; `/`, `/login`, `/invite/...`, `/t/...` y `/admin/...` responden como antes.
5. **Contenido trazable y tono:** toda afirmación de beneficios corresponde a una decisión D-01…D-35 o ADR existente; no hay cifras, testimonios, clientes ni capturas con datos reales inventados; no hay emojis; el microcopy es español formal/neutro; `noindex,nofollow` está presente en el `<head>`.
6. **Marca:** se ven isotipo de dos cuadrados y wordmark tipográfico; el tagline A aparece sólo en la portada del sitio (no se agrega al header ni al tablero de la app); `#C2410C` no se usa como color decorativo del sitio; el descriptor «Tablero de equipo» acompaña la primera exposición.
7. **UI real:** en Chrome a 1280, 900 y 768 px no hay scroll horizontal, los encabezados son jerárquicos (un `h1`), el foco es visible con teclado y `prefers-reduced-motion` desactiva animaciones; la maqueta `v1`–`v1.3` no se toca.
8. **Reversibilidad:** quitar `web/public/sitio/` y la aserción de smoke/E2E deja el stack funcionando sin otros cambios.

## Documentos que cambian

- Nuevo: `docs/adr/ADR-11-sitio-presentacion.md` (este documento).
- `docs/ARQUITECTURA.md` (§0 ADR-11, §2 ruta `/sitio/`).
- `docs/ACLARACIONES.md` (§10, D-36).
- `docs/PLAN.md` (tareas de maqueta, implementación, QA y docs del sitio).
- `docs/brand/CONCEPTOS.md` (§5, aplicación al sitio).
- `README.md` (cómo abrir `/sitio/` en la LAN).
- Implementación (agentes `ui`/`dev`/`qa`, no este rol): `web/public/sitio/**`, aserción en `scripts/smoke.sh` y `tests/e2e/run-e2e.mjs`.
