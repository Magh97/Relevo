# ADR-13 — Publicación gratuita de la landing en GitHub Pages y distribución desde GitHub Releases

> **Estado:** publicado y verificado (2026-12-17; el operador proveyó el repositorio `https://github.com/Magh97/Relevo.git`, eligió licencia **MIT** y aprobó GitHub Pages: `main` `111aa35` + tag `v1.0.0` + release; landing `https://magh97.github.io/Relevo/` 200; descarga `archive/refs/tags/v1.0.0.zip` 200; workflow `pages` success tras habilitar Pages por API; QA Chrome 1280/900/768 OK). · rol: architect.
> **Insumos:** `docs/adr/ADR-12-sitio-comunitario-descarga.md` (D-37), `docs/adr/ADR-11-sitio-presentacion.md`, `docs/ACLARACIONES.md` §10–§11, `docs/brand/CONCEPTOS.md` (Q6), `docs/ARQUITECTURA.md` §0–§2.
> **Relación con ADR-12:** agrega el **destino de publicación** y el **origen real de la descarga**; se mantiene la página estática en `web/public/sitio/`, servida también en `/sitio/` por el `web` nginx del compose. No cambia el stack de 4 servicios ni el build de la app.

## Contexto

- El operador aprobó `sitio-v1`, pidió convertir la página a sitio comunitario con descarga/instalación (ADR-12/D-37) y ahora define:
  - Repositorio remoto: **`https://github.com/Magh97/Relevo.git`** (público, hoy vacío; el repo local de trabajo aún no tenía remoto configurado).
  - Licencia: **MIT** (el operador la acepta; falta el archivo `LICENSE` en la raíz con titular y año).
  - Presupuesto de hosting: **cero**; necesita una opción gratuita para publicar la landing.
- La landing es **sólo estática** (HTML + CSS + isotipo, sin JS, sin backend, sin formularios, sin cookies ni analítica, sin recursos externos salvo el `href` de descarga). Pesa decenas de KB. No necesita build ni funciones de servidor.
- La distribución acordada en ADR-12 es el **archivo fuente de una release**; al estar el código en GitHub, GitHub genera automáticamente los archivos fuente (`.zip`/`.tar.gz`) por etiqueta, sin costo ni pipeline de artefactos.
- Restricciones fijas que se respetan: los **4 servicios** del compose (`db`, `api`, `web`, `proxy`) siguen siendo los únicos; **no se publica** ni la API, ni la BD, ni la app autenticada, ni la cookie de sesión, ni secretos; sólo se publica el contenido estático de la landing y el código fuente bajo MIT. Sin toolchain nuevo (ni Go), sin build adicional en workers de 1,5 GB, versión fijada de OpenCode intacta. La página dentro de `/sitio/` de la instancia local sigue funcionando; el CTA de descarga apunta a GitHub.
- **Q6 (colisión de marca):** el operador eligió publicar una landing gratuita con el nombre «Relevo» y no contratar dominio/registro por ahora. Se registra el riesgo aceptado: existen otros productos/servicios «Relevo» (relevo.cc, relevo.com, etc.); con la landing gratuita en un subdominio de GitHub no se adquiere dominio ni se invierte en registro, y no se debe invertir en marca/dominio sin búsqueda formal (clases 9 y 42) si el proyecto crece. MIT concede derechos de autor sobre el código, no derechos de marca.

## Decisión

1. **Publicar la landing con GitHub Pages** (opción gratuita recomendada para este caso):
   - **Qué se publica:** únicamente el contenido estático de `web/public/sitio/` (`index.html`, `styles.css`, «assets/favicon.svg»/isotipo). **No** se publican la app, la API, la base de datos ni variables de entorno.
   - **Cómo:** un workflow de GitHub Actions, `.github/workflows/pages.yml`, en el repo `Magh97/Relevo`, que sube `web/public/sitio` como artefacto de Pages y lo despliega (`actions/upload-pages-artifact` + `actions/deploy-pages`, permisos `pages: write`, `id-token: write`, entorno `github-pages`). **No** ejecuta `npm install`, build de .NET, Docker ni Go: sólo empaqueta archivos estáticos; el consumo en boards/CI es mínimo. Alternativa equivalente sin Actions: pagina directa desde una rama que contenga el sitio en la raíz o en `/docs`, pero el repo ya usa `web/public/sitio/` y el workflow evita duplicar copias.
   - **URL pública resultante:** `https://magh97.github.io/Relevo/` (subruta `/Relevo/`). Requisito: el repo debe ser **público** (lo es) y la página usa **sólo rutas relativas** (`styles.css`, `assets/favicon.svg`, anclas `#que-es`/`#descarga`/`#instalacion`), nunca rutas absolutas `/...`, para funcionar igual en la subruta de GitHub Pages y en `/sitio/` del stack local. El `<link rel="icon">` y los `<img>` ya son relativos; se verifica que ningún `href="/..."` ni `src="/..."` quede en el sitio.
   - **HTTPS y caché:** GitHub Pages provee TLS y caché estática. No hay headers personalizados en el tier gratuito; el sitio no los necesita (no hay sesión/cookies ni datos; la CSP actual queda como defensa en la copia local; GitHub Pages sirve sin CSP propia, aceptado porque no hay JS ni contenido dinámico). Sin dominio propio: no hay costo; un dominio custom más adelante es opcional y se decide con Q6.
2. **Distribución con GitHub Releases:**
   - El repo remoto es `origin` = `https://github.com/Magh97/Relevo.git`. Se publica la rama principal `main` con el código v1 y la etiqueta **`v1.0.0`** (release correspondiente). Las ramas locales `task/*` no es necesario subirlas; el historial de la release queda en `main`.
   - **Descarga:** el botón «Descargar Relevo» apunta al archivo fuente de la etiqueta: `https://github.com/Magh97/Relevo/archive/refs/tags/v1.0.0.zip` (o `.tar.gz`); en el panel de la sección 05 se indica que es el **código fuente** y que la imagen se construye en el servidor con `docker compose up -d --build`. La URL visible en la página (versión `v1.0.0`) debe coincidir con la etiqueta publicada. Si se corta una versión nueva, se actualiza la etiqueta y el `href`/versión en el mismo commit de release.
   - **Licencia:** archivo `LICENSE` en la raíz con **MIT** (`Copyright (c) 2026 Magh97` — confirmar titular si prefiere otro nombre; el titular lo define el operador). Se enlaza/menciona en README y en el pie de la página en la implementación (texto «MIT» o enlace al archivo del repo).
3. **Ajustes de contenido de la página (en `sitio-v2`/implementación):**
   - `<head>` sin `noindex,nofollow`; título `Relevo — Tablero de equipo`; descripción comunitaria; isotipo/favicon relativos.
   - CTAs: «Descargar Relevo» (cabecera y portada) → URL absoluta de descarga de GitHub Releases/archivo; «Cómo instalar» → `#descarga`/`#instalacion`; retirar todo CTA «Abrir Relevo»/`localhost`.
   - Sección 05 «Descarga e instalación»: panel de descarga con versión `v1.0.0`, requisito Docker + Docker Compose, enlace real de descarga y nota «código fuente; la imagen se construye en su servidor»; tres destinos (on-premise/LAN, VPS con TLS del host y `COOKIE_SECURE=true`/`PUBLIC_BASE_URL`, Docker local); puesta en marcha segura (cambiar `ADMIN_EMAIL`/`ADMIN_PASSWORD` —los del compose son sólo desarrollo—, respaldar `pgdata`, admin → lead → invitación de un solo uso); sin formularios, sin promesas de SaaS/demo/hosting gestionado/un clic.
   - Enlace al repositorio y a la licencia MIT (anchor `href` a `https://github.com/Magh97/Relevo` y al archivo `LICENSE` del repo) como único tráfico saliente, además del de descarga; sin scripts ni terceros.
   - Pie: `Relevo · Tablero de equipo`, «Sitio estático · sin scripts · sin cookies», «MIT», `© 2026`, sin «Uso interno · red local».
4. **Qué permanece fuera de la publicación:** el stack de la app (compose, contenedores, API, PostgreSQL, admin, cookies) no se despliega en GitHub Pages ni en ningún host gratuito; cada usuario lo corre en su servidor. En el repo local, `/sitio/` sigue sirviéndose por el `web` nginx existente (sin cambios de compose/Caddyfile/nginx). Si se publica la app a futuro en un VPS, es un ADR/despliegue aparte del operador.

**Costo:** cero en dinero; Pages/Releases dentro de los límites gratuitos de GitHub para repos públicos (el sitio pesa decenas de KB; el workflow no compila). **Reversibilidad:** alta: desactivar Pages, cambiar el `href` o quitar la sección 05 y el workflow devuelve todo al estado local sin datos ni migraciones.

## Alternativas rechazadas

1. **Cloudflare Pages** (free tier, conectar repo o subida directa, `*.pages.dev`, muy buen ancho de banda). Rechazado como primera opción porque exige cuenta y autorización de Cloudflare sobre el repo —una plataforma externa más— cuando GitHub Pages ya viene con el repositorio elegido; queda como plan B si GitHub Pages impone límites o se quiere Pages para un repo privado.
2. **Netlify / Vercel free (Hobby).** Mismos motivos: cuenta y configuración extra para un sitio puro HTML/CSS; Vercel Hobby tiene condiciones de uso no comercial que conviene no evaluar para un proyecto comunitario; no aportan nada que Pages no cubra.
3. **GitLab Pages / Codeberg Pages.** Obligan a espejar o migrar el repositorio a otro host; el operador ya eligió GitHub; no se duplica gobernanza ni remotos.
4. **Autoalojar la landing en la LAN detrás de un túnel gratuito (Cloudflare Tunnel, etc.) o abrir puertos del servidor.** Agrega un servicio/proceso que mantener, expone la red doméstica/LAN y contradice la restricción de exposición sólo LAN y la simplicidad; además requiere uptime y endurecimiento que no se justifican para una página estática.
5. **Publicar también la app/API o una demo en un host gratuito.** Fuera de alcance y de las restricciones: la app necesita PostgreSQL, contenedores y secretos; exponerla a Internet en un tier gratuito multiplica la superficie de seguridad y contradice ADR-12 (instalación autoalojada). No se hace.
6. **Servir la descarga como zip commiteado en `/sitio/descargas/` o en la rama Pages.** Rechazado ya en ADR-12 (contexto de build `./web`, binarios en el historial, desactualización); GitHub genera el archivo fuente por etiqueta gratis y versionado.

## Consecuencias

- **Documentos que cambian:**
  - Nuevo `docs/adr/ADR-13-publicacion-landing-github-pages.md` (este documento).
  - `docs/adr/ADR-12-sitio-comunitario-descarga.md`: nota de que la URL de descarga y el destino de publicación quedan fijados por ADR-13 (GitHub Releases y GitHub Pages).
  - `docs/ACLARACIONES.md` §12 **D-38**: repo `https://github.com/Magh97/Relevo.git`, licencia MIT, publicación de landing en GitHub Pages (`https://magh97.github.io/Relevo/`), descarga desde archivo fuente `v1.0.0`; Q6: riesgo de colisión aceptado sin dominio/inversión, no invertir sin búsqueda formal si crece.
  - `docs/ARQUITECTURA.md` §0 (fila ADR-13) y §2 (nota: landing estática pública sólo en Pages; app/API/BD nunca publicadas; `/sitio/` local se mantiene).
  - `docs/PLAN.md`: P-29 ampliada (LICENSE MIT, remoto GitHub + `main` + tag `v1.0.0`, workflow Pages, cableado de `href` real, README de instalación, QA y push) y P-30 (seguimiento de publicación/verificación de URL).
  - `docs/brand/CONCEPTOS.md` §5.2.1: CTA/enlaces salientes (descarga GitHub, repo, MIT) y nota Q6 de publicación gratuita sin dominio; mantener tagline sólo en portada y `#C2410C` ausente.
  - Al implementar: `LICENSE` (MIT, raíz), `.github/workflows/pages.yml`, `web/public/sitio/**` con `href` reales, `README.md` (instalación on-premise/VPS/Docker, licencia, enlace a la landing, secretos demo marcados), `scripts/smoke.sh` y `tests/e2e/run-e2e.mjs` (aserciones actualizadas: sin `noindex`, `href` de descarga real, sin `localhost`, enlaces relativos).
- **Requisitos afectados:** ADR-01 (sin cambios de topología/servicios), ADR-11/12 (mecánica estática y contenido comunitario; ADR-12 actualizado con el destino), Q1 (tagline sólo en portada), Q6 (registro de riesgo aceptado por publicación gratuita sin dominio), §9 de `docs/ARQUITECTURA.md` (página sin JS/terceros; en Pages no hay CSP propia — aceptado por ser estática), §10 de `docs/PLAN.md` (verificación Chrome 1280/900/768 sobre URL pública y sobre `/sitio/` local), D-03/D-12/D-13 (invitación y puesta en marcha descritas).
- **Riesgos y mitigación:** (a) repo público expone el historial y credenciales de desarrollo (p. ej. `admin-dev-password` en compose/README): son valores de desarrollo y el README debe marcarlos como solo-desarrollo; antes del push se verifica que no haya secretos reales ni `.env` versionados; (b) Pages sirve sin CSP/cabeceras propias: aceptado porque el sitio no tiene JS, formularios, cookies ni datos, y los enlaces salen a GitHub por `href`; (c) subruta `/Relevo/` rompe rutas absolutas: todos los recursos deben ser relativos y se verifica con `curl`/Chrome sobre la URL de Pages; (d) si la etiqueta `v1.0.0` no existe, el `href` de descarga da 404: el orden de publicación es push → tag `v1.0.0` → verificar URL 200 → recién entonces desplegar/validar la página con el enlace; (e) colisión de marca al hacerse pública: registrada en Q6, sin compra de dominio ni inversión; si el proyecto crece, búsqueda formal antes de dominio/registro; (f) Pages puede tener demora de propagación/caché tras el primer despliegue: se documenta y se verifica con `curl` tras el workflow.
- **Qué no cambia:** API, BD, auth, roles, 4 servicios del compose, Caddyfile, `web/nginx.conf`, build de `web`/Docker, cuota Go, versión fijada de OpenCode, maquetas `v1`–`v1.3` y `sitio-v1`.

## Criterios de aceptación

Todos afirmables **verdaderos o falsos** con evidencia:

1. **Repo y licencia:** `git ls-remote https://github.com/Magh97/Relevo.git` muestra la rama `main` y la etiqueta `v1.0.0`; `LICENSE` en la raíz contiene el texto MIT con titular/año; `https://github.com/Magh97/Relevo` responde 200 y el release/tag `v1.0.0` existe.
2. **URL de descarga real:** el HTML de `/sitio/` contiene un `<a>` «Descargar Relevo» con `href="https://github.com/Magh97/Relevo/archive/refs/tags/v1.0.0.zip"` (o la URL de release equivalente publicada) que responde **200**; la versión visible (`v1.0.0`) coincide con la etiqueta; no hay `localhost`, `#` como destino de descarga ni placeholders en `web/public/sitio/`.
3. **Landing publicada:** `curl -sI https://magh97.github.io/Relevo/` devuelve **200** (o 301 a barra final y luego 200); el HTML publicado contiene `Relevo — Tablero de equipo`, el tagline A y la sección «Descarga e instalación»; `styles.css` y `assets/favicon.svg` cargan con 200 (rutas relativas, sin `src="/` ni `href="/` en el sitio); no hay `<script>`, `@import`, `#C2410C` ni `noindex`.
4. **Aislamiento de la app:** el workflow de Pages sólo sube `web/public/sitio` (no `web/dist`, no `api`, no `db`, no `docker-compose.yml` ni variables); `docker compose config --services` sigue siendo `db`, `api`, `web`, `proxy`; sólo `proxy` publica puerto; `docker-compose.yml`, `proxy/Caddyfile` y `web/nginx.conf` sin diff; la app/API/BD no se publican en ningún host público.
5. **Instalación reproducible desde la descarga:** en directorio limpio, con el zip descargado, `docker compose up -d --build` levanta los 4 servicios, `/api/health` → `{"status":"ok"}`, `/` → 200 y el login funciona con `ADMIN_EMAIL`/`ADMIN_PASSWORD` configurados sin depender de defaults de desarrollo; los pasos de la sección 05 coinciden con lo ejecutado.
6. **Contenido, marca y Q6:** beneficios trazables a D-01…D-38/ADR sin cifras/testimonios/capturas inventadas; tagline A sólo una vez en portada; isotipo de dos cuadrados; `#C2410C` ausente; sin emojis; español formal/neutro; pie con MIT y sin «Uso interno · red local»; en `docs/ACLARACIONES.md` §12 consta D-38 con repo, licencia, host y riesgo Q6 aceptado.
7. **UI real:** Chrome 1280/900/768 sobre la URL de Pages y sobre `http://localhost:8080/sitio/`: sin scroll horizontal, un solo `h1`, foco visible, `prefers-reduced-motion`, sin errores de consola; «Cómo instalar» lleva a la sección 05 y los CTAs «Descargar Relevo» apuntan a la URL real.
8. **Sin regresión:** `npm test` 71/71, `npm run build` OK, `tests/e2e` 10/10, `scripts/smoke.sh` exit 0; `/`, `/login`, `/invite/...`, `/t/...`, `/admin/...` funcionan como antes; la verificación de secretos sobre el árbol remoto no encuentra claves reales (sólo valores de desarrollo documentados como tales).

## Documentos que cambian

- Nuevo: `docs/adr/ADR-13-publicacion-landing-github-pages.md`.
- `docs/adr/ADR-12-sitio-comunitario-descarga.md` (nota: URL de descarga y publicación fijadas por ADR-13).
- `docs/ACLARACIONES.md` (§12, D-38).
- `docs/ARQUITECTURA.md` (§0 ADR-13; §2 nota de publicación estática).
- `docs/PLAN.md` (P-29 ampliada, P-30 seguimiento).
- `docs/brand/CONCEPTOS.md` (§5.2.1 enlaces salientes/CTA y nota Q6).
- Implementación (agentes `ui`/`dev`/`qa`/`docs`): `LICENSE`, `.github/workflows/pages.yml`, `web/public/sitio/**`, `README.md`, `scripts/smoke.sh`, `tests/e2e/run-e2e.mjs`, remoto GitHub + `main` + tag `v1.0.0`.
