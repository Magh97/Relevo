# NOTAS — Maqueta del setup inicial `setup-v1`

> **Fecha:** 2026-12-17 · **Estado:** maqueta para revisión del operador (compuerta de UI; no es código de producción).
> **Base:** `docs/adr/ADR-14-instalacion-guiada-web.md` (§2–§4 y criterios de aceptación), decisión **D-39** (`docs/ACLARACIONES.md` §13), `docs/brand/CONCEPTOS.md` (§5.2.1 y §5.3) y `docs/design/v1.3/` (login, tokens, base, components). Calidad y estilo de notas: `docs/design/sitio-v2/NOTAS.md`.
> **Sin git, sin commits.** No se tocaron `docs/design/v1`–`v1.3`, `sitio-v1`, `sitio-v2`, `web/**`, `api/**`, `docker-compose*.yml`, `README.md` raíz ni `docs/PLAN.md`. Sólo se creó `docs/design/setup-v1/**` y se agregó la sección «Setup inicial — `setup-v1`» en `docs/design/README.md`.

## 1. Qué es y base

1. Maqueta estática y revisable de la pantalla de **configuración inicial guiada** (`/setup`) de Relevo: la primera visita a una instancia sin inicializar muestra un asistente de una sola vez que crea la cuenta de administrador y guarda la dirección de la instancia (ADR-14, D-39; tarea **P-32**).
2. La maqueta refleja la app real: SPA dentro de la variante de tarjeta centrada del login, **sin shell autenticado**, con la marca Relevo y la línea de marca `Relevo · Tablero de equipo` con el isotipo de dos cuadrados.
3. Tokens, paleta «Tormenta en el mar», tipografía IBM Plex con fallbacks locales, componentes y patrones de estado tomados de `docs/design/v1.3/` (login, `tokens.css`, `base.css`, `components.css`). No se inventan colores ni componentes nuevos.
4. Es la **compuerta de UI** previa a implementar `SetupPage` y el ruteo/estado de `/setup` en `web/src/**`: lo que el operador valide aquí es la referencia de copy, estados y accesibilidad para la implementación.

## 2. Pantallas, archivos y decisiones de composición

- **Archivos:** `index.html` (índice), `setup.html` (flujo principal), `states.html` (errores y casos borde), `styles.css` (tokens + componentes), `assets/favicon.svg` (copia literal de `web/public/favicon.svg`), `README.md`, `NOTAS.md`.
- **Composición anti-slop (3 capas, 60/30/10):**
  - **Macro-layout 60 % — [A] Architectural / Swiss + [Q] Quantitative / Scientific Lab & Telemetry:** tarjeta centrada de una columna (máx. 720 px) sobre fondo claro, retícula de pasos numerados 01–05 con rótulos mono, encabezados con regla superior de 2 px, cifras tabulares, jerarquía por tipografía y espacio, no por adornos.
  - **Superficie y componentes 30 % — [T] Typographic Swiss-Grid Editorial (Archive / Index) + [H] Hardware-Inspired / Industrial:** paneles rectos con borde duro de 1 px, encabezados mono en mayúscula (`11 px`, tracking `0.08em`), campos y botones de radios 0–2 px, botón primario en tinta con borde inferior de 2 px, etiquetas con borde duro, indicador de pasos como índice numerado, checks con icono SVG propio de trazo 1,5 px.
  - **Overlay 10 % — [G] Glassmorphism reservado, 0 % usado:** no hay modales, menús ni toasts en esta pantalla; no se usa vidrio ni sombra de overlay. El 10 % de acento se concentra en tinta y petróleo.
  - **Guardrails anti-clash:** una sola paleta, una sola filosofía de radio (0–2 px), una sola densidad, sin vidrio, sin degradados decorativos, sin sombras suaves, sin emojis, sin ilustraciones ni imágenes generadas.
- **Paleta 60-30-10 (hex):**
  - **60 %** fondo `#F4F6F9`.
  - **30 %** superficies `#FFFFFF` y `#EAEEF3`; bordes `#CBD5E1` y `#64748B`; tinta principal `#1E293B`; texto secundario `#475569`; texto deshabilitado `#94A3B8`.
  - **10 %** tinta `#1E293B` (botón primario, regla superior, filetes) y petróleo `#0F4C5C` (enlaces, foco, números de paso, iconos informativos); hover del primario `#334155`; borde inferior del primario `#0B1220`; selección `#E6F2F5`; hover de enlace `#0B3A47`.
  - **Semánticos de retroalimentación (no botones):** error `#B42318` sobre `#FDECEA`; éxito `#14663C` sobre `#E8F4EE`. El naranja de seguridad no se usa en ninguna parte (no hay acciones destructivas).
- **Tipografía:** `"IBM Plex Sans", "Segoe UI", system-ui, -apple-system, sans-serif` y `"IBM Plex Mono", "Cascadia Mono", Consolas, ui-monospace, monospace`; escala 11/12/14/16/24/32; títulos con tracking negativo leve; rótulos mono en mayúscula; números tabulares en pasos, códigos y URLs. Sin fuentes ni CDN externos.
- **Espaciado y geometría:** base 4 px (4/8/12/16/24/32/48); radios 0 para tarjeta, pasos y paneles y 2 px para botones, campos y etiquetas; bordes duros de 1–2 px; sin sombras decorativas.
- **Componentes y estados cubiertos:**
  - **Tarjeta de configuración:** cabecera de marca con isotipo de 20 px + `Relevo · Tablero de equipo`, `h1` único `Configuración inicial`, bajada formal, índice de pasos anclado (01–05), pasos como bloques numerados y bloque de éxito.
  - **Campos:** normal, ayuda (`field__hint`), error con icono + texto (`field__error`), inválido con `aria-invalid="true"` y borde izquierdo de 3 px; deshabilitado definido en CSS. El campo de clave es de una línea, `type="password"`, `autocomplete="off"`, vacío y con placeholder de puntos.
  - **Botones:** primario (tinta, no destructivo), secundario y fantasma; normal, hover, `focus-visible` petróleo de 2 px con offset, active con desplazamiento de 1 px y deshabilitado; en `states.html`, además, el estado en curso «Completando instalación…» con `aria-busy="true"`.
  - **Alertas:** informativa (petróleo), error (rojo semántico) y éxito (verde semántico), siempre con icono SVG + texto; nunca sólo color.
  - **Listas:** «Qué se configura» con viñeta cuadrada; «Comprobaciones» con icono de check + texto; resumen en `<dl>` de solo lectura (correo + dirección; nunca contraseña ni clave).
  - **Estados de página:** carga inicial con texto `role="status"` y skeleton estático sin animación; error de API con «Reintentar» sin formulario; instalación ya completa sin formulario; éxito con «Ir a iniciar sesión».
- **Decisiones de UX tomadas:**
  1. **Los cinco pasos se muestran como bloques numerados en una sola página** (en vez de un paso principal con variantes) para que el operador revise de un vistazo todos los campos, ayudas y microcopy. En la app el flujo es lineal, un paso a la vez (ADR-14 §4); se anota como duda en §7.
  2. **Navegación sin JavaScript:** «Comenzar», «Continuar» y «Volver» son enlaces ancla a los bloques; el índice de pasos también enlaza a cada bloque. Así la maqueta es recorrible con teclado y sin scripts.
  3. **«Completar instalación» es un botón primario en tinta** (no destructivo), con el mismo tratamiento que el botón primario de login; no usa el naranja de seguridad. En la maqueta es `type="button"` para no recargar la página; en la app dispara el envío real.
  4. **El resumen nunca muestra contraseña ni clave** y lo dice explícitamente; sólo lista correo y dirección.
  5. **El estado de éxito** se muestra como bloque posterior al paso 05 («Instalación completada» + «Inicie sesión con la cuenta de administrador.» + «Ir a iniciar sesión»). En la app reemplaza al formulario.
  6. **Las anotaciones de maqueta** (qué es ejemplo, qué no envía datos, qué destino abre el enlace) van en un recuadro con borde discontinuo y texto secundario, para no confundirlas con microcopy del producto.
  7. **El pie de página no lleva el tagline** (Q1: el tagline A sólo vive en la portada del sitio y el README; en la app no se muestra). Se conservan enlaces locales de revisión.
  8. **En `states.html`:** el 403 muestra alerta + campo de clave marcado + acceso al paso 02; el 422 usa resumen y cuatro errores por campo en grilla de dos columnas que colapsa a una; el 429 deja el botón deshabilitado; el 409 y la API caída reemplazan al formulario; el envío muestra el botón deshabilitado con texto y `aria-busy`.

## 3. Microcopy y reglas que refleja

- **Título y bajada:** «Configuración inicial» · «Complete la configuración inicial de la instancia. Este proceso se realiza una sola vez; al completarlo, Relevo queda listo para iniciar sesión.»
- **Pasos:** `01 Bienvenida` · `02 Clave de instalación` · `03 Administrador` · `04 Dirección` · `05 Resumen`.
- **Bienvenida:** qué se configura (cuenta de administrador que administra equipos, cuentas y permisos y no es miembro de ningún equipo; dirección de la instancia para enlaces de invitación y validación de origen); nota de que la base de datos ya está conectada por Docker Compose y no se piden datos de conexión ni credenciales; comprobaciones «Servicio disponible» y «Base de datos conectada» sin datos técnicos falsos; botón «Comenzar».
- **Clave de instalación:** «La clave aparece una sola vez en los registros del servicio. Ejecute `docker compose logs api` y copie la línea «Clave de instalación».» · «Sin la clave no se puede completar la instalación. Si reinicia el servicio antes de completar, se genera una clave nueva.» Sin token real en la página ni en el HTML.
- **Cuenta de administrador:** «Esta cuenta administra equipos, cuentas y permisos. No es miembro de ningún equipo.» Campos «Correo electrónico», «Contraseña» (ayuda «Al menos 12 caracteres.») y «Confirmar contraseña».
- **Dirección de la instancia:** campo precargado con el dominio ficticio de ejemplo `relevo.ejemplo.test` (sin `localhost` y sin enlace), ayuda «Es la URL con la que se accede a Relevo. Se usa para los enlaces de invitación y la validación de origen. Escríbala sin ruta, parámetros ni barra final.» y nota «Si usa HTTPS detrás de un proxy, configure `COOKIE_SECURE=true` en el servicio.»
- **Resumen y confirmar:** solo lectura de correo y dirección; «Al confirmar se crea la cuenta de administrador y se cierra la configuración inicial. Después podrá iniciar sesión.» Botón «Completar instalación» y enlace «Volver».
- **Éxito:** «Instalación completada» · «Inicie sesión con la cuenta de administrador.» · «Ir a iniciar sesión». En la app no se crea sesión ni cookie: redirige a `/login` (ADR-14 §2). En la maqueta el botón abre `../v1.3/login.html`.
- **Errores (en `states.html`, con código visible como referencia):**
  - `403 SETUP_TOKEN_INVALID`: «La clave de instalación no es válida o ya venció.» / «Revise los registros del servicio e intente nuevamente.»
  - `422 validation_error`: resumen «Revise los campos marcados e intente nuevamente.» y mensajes por campo: correo inválido, contraseña menor a 12, confirmación que no coincide, dirección sin http/https o con ruta.
  - `429 RATE_LIMITED`: «Demasiados intentos.» / «Espere un minuto antes de volver a intentar.»
  - `409 SETUP_ALREADY_COMPLETED`: «La instalación ya está completa» + explicación + «Ir a iniciar sesión», sin formulario.
  - **API caída / estado desconocido:** «No se pudo consultar el estado de la instalación.» / «Verifique que el servicio esté disponible e intente nuevamente.» + «Reintentar», sin formulario.
- **Envío:** botón «Completando instalación…» deshabilitado con `aria-busy="true"`, sin indicador animado.
- **Formal/neutro:** todo el microcopy usa usted («Complete», «Ejecute», «Copie», «Revise», «Intente», «Verifique», «Escriba»); sin voseo ni tuteo, sin emojis y sin exclamaciones.

## 4. Qué NO incluye

- No hay JavaScript real ni archivos de script: la maqueta no valida, no envía, no consulta la API, no redirige ni crea sesión. Los estados se muestran como bloques estáticos.
- No hay backend, autenticación, persistencia, rate limit ni generación de la clave: los códigos `403`, `422`, `429`, `409` y la comprobación de estado son copy de ejemplo.
- No es prueba de la implementación ni sustituye la verificación en Chrome real de la app: es la compuerta de UI para revisar dirección visual, microcopy y estados.

## 5. Cumplimiento (verificado sobre `docs/design/setup-v1/`)

- **Un solo `h1` por página:** `setup.html` («Configuración inicial»), `states.html` («Estados de la configuración inicial») e `index.html` («Setup inicial — Relevo · Tablero de equipo»). Jerarquía `h2`/`h3` por sección y panel.
- **Sin scripts ni recursos externos:** cero etiquetas de script y cero atributos de evento en línea en las tres páginas; sin archivos `.js`; sin importaciones CSS; sin fuentes, imágenes ni enlaces externos; sólo se enlazan `styles.css`, `assets/favicon.svg` y páginas locales.
- **Sin el naranja de seguridad:** no aparece en `styles.css` ni en las páginas; los errores usan el rojo semántico y el éxito el verde semántico de `v1.3`. Sin el tagline A en ningún archivo de la maqueta. Sin meta de bloqueo de indexación. Sin emojis.
- **Marca:** `Relevo · Tablero de equipo` en la cabecera de `setup.html`, en el estado 409 y en el pie; isotipo enlazado como favicon y junto a la línea de marca; `assets/favicon.svg` es copia literal de `web/public/favicon.svg` (mismos dos rectángulos, sin redibujar).
- **Formal y accesible:** `lang="es"`, `<main>`, `<nav aria-label>` para los pasos, `<form>` semántico con `label for` en todos los campos, `aria-describedby` en ayudas y errores, `aria-invalid="true"` en los ejemplos inválidos de `states.html`, `role="alert"`/`role="status"` en mensajes, `aria-busy` en el botón en curso, enlace «Saltar al contenido» en las tres páginas, foco visible petróleo de 2 px con offset, contrastes AA tomados de `v1.3` (`#1E293B` sobre `#F4F6F9` 13,5:1; `#475569` sobre `#F4F6F9` 7,0:1; `#0F4C5C` sobre `#F4F6F9` 8,8:1; blanco sobre `#1E293B` 14,6:1), y señales que no dependen del color (iconos + texto en alertas, checks, errores y éxito).
- **Enlaces locales y destinos:** `index.html` → `setup.html`, `states.html`, `README.md`, `NOTAS.md`, `../v1.3/login.html`, `../v1.3/index.html`. `setup.html` → anclas `#paso-01`…`#paso-05`, `states.html`, `index.html`, `../v1.3/login.html` (éxito). `states.html` → `setup.html#paso-02`, `setup.html`, `index.html`, `../v1.3/login.html` (409). Todos existen en el repo. En la app, el destino de «Ir a iniciar sesión» es `/login`.
- **Recursos y URLs:** no hay peticiones ni enlaces externos. La única aparición de un esquema de URL es el valor de ejemplo del campo Dirección y su línea en el resumen (dominio ficticio de ejemplo, sin enlace ni petición).
- **Responsive:** 1280/900/768 sin scroll horizontal (tarjeta de 720 px máx., índice de pasos en 5 columnas que pasa a 2 bajo 760 px, grillas con `minmax(0, 1fr)`, textos mono con `overflow-wrap: anywhere`); `prefers-reduced-motion` anula transiciones y el desplazamiento de `:active`; apertura con doble clic y `file://` sin red.
- **Micro-interacciones:** sólo transiciones de color/fondo/borde de 120 ms en botones, enlaces y pasos; sin animaciones de entrada ni scroll suave forzado.

## 6. Cómo revisar y qué sigue

1. Abrir `docs/design/setup-v1/index.html` con doble clic en Chrome (funciona con `file://`, sin red ni build) a **1280, 900 y 768 px** de ancho (vista responsive de DevTools); comprobar que no hay scroll horizontal.
2. En `setup.html`: recorrer con teclado (`Tab`) el índice de pasos, los campos, «Comenzar», «Continuar», «Volver», «Completar instalación» y «Ir a iniciar sesión»; verificar anillo de foco petróleo, hover y active; revisar el orden de lectura y que los errores de `states.html` enlazan a sus campos con `aria-describedby`.
3. En `states.html`: revisar carga, 403, 422, 429, 409, API caída y botones; comprobar que cada uno tiene código visible, icono + texto (no sólo color) y microcopy formal.
4. Probar con `prefers-reduced-motion: reduce` en DevTools (Rendering) que no hay transiciones ni desplazamiento.
5. **Qué sigue:** validación del operador sobre esta maqueta (compuerta de UI) → implementación de `SetupPage`, ruta `/setup` y bootstrap de estado en `web/src/**` según ADR-14 (P-32/P-33), con las pruebas Vitest correspondientes; luego split de compose y QA/seguridad en P-33.

## 7. Dudas para el operador

1. **Isotipo en la línea de marca:** P-32 pidió la línea de marca como el login «con isotipo/favicon»; `v1.3` (Q4=A) mantiene en el login sólo la línea textual. `setup-v1` agrega el isotipo de 20 px junto a `Relevo · Tablero de equipo`. ¿Se adopta en `SetupPage` (y se iguala luego el login) o se deja sólo texto como en `v1.3`?
2. **Pasos en una sola página:** la maqueta muestra los cinco bloques juntos para revisión; ADR-14 §4 describe un flujo lineal paso a paso. ¿Se confirma que en la app se avanza de a un paso (con «Volver» y el resumen final) y que la vista de bloques es sólo de la maqueta?
3. **Foco tras `403 SETUP_TOKEN_INVALID`:** ¿conviene llevar automáticamente al paso 02 con foco en el campo de la clave, o mantener el foco en la alerta del resumen y ofrecer el enlace al paso 02 como en `states.html`?
4. **Título de pestaña en `/setup`:** la maqueta usa «Configuración inicial — Relevo · Tablero de equipo»; la app unifica hoy «Relevo — Tablero de equipo». ¿Se mantiene el título específico de la pantalla o el unificado?
5. **Resumen:** hoy muestra sólo correo y dirección (más la nota de que contraseña y clave no se muestran). ¿Se agrega una línea estática «Contraseña: definida» o se deja tal cual?
