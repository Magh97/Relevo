# Design System — Tablero de tareas por estado (v1)

> **Última actualización:** 2026-12-17 · **Versión:** v1.3 (marca Relevo aplicada para revisión; base v1.2 con D-33 y D-34) · **Estado:** v1 confirmada por el operador; v1.3 aplica D-35 y Q1–Q8 sin cambios de tokens, layout ni pantallas. Implementada en `docs/design/v1.3/` (v1–v1.2 quedan como historial congelado). Tokens en `assets/tokens.css`.
> **Dirección:** «Tormenta en el mar» — claro, sobrio, técnico. El modo oscuro está documentado en §6.5 pero **queda fuera de v1 y de la maqueta**.

---

## 1. Filosofía de diseño

- **Personalidad:** El Sabio con toque minimalista. Habla formal y neutro; explica lo justo, muestra el dato exacto y no adorna.
- **Energía y estructura:** Laboratorio + paneles: paneles rectangulares con encabezado propio, alineados a una grilla de 12 columnas, orden fijo (sin reorganización libre en v1).
- **Materialidad:** Vidrio y luz **sólo** en la capa overlay (modales, popovers, toasts y la banda de emulación); todo lo demás es mate con bordes duros de 1–2 px y radio 0–2 px.
- **Composición A–Z (regla de 3 capas):**
  - Macro-layout **60 %** — **A. Architectural / Swiss** + **Q. Quantitative / Scientific Lab & Telemetry**.
  - Componentes y superficie **30 %** — **T. Typographic Swiss-Grid Editorial (Archive / Index)** + **H. Hardware-Inspired / Industrial**.
  - Overlay **10 %** — **G. Glassmorphism (restraint)**.
- **Anti-Slop Statement:** esta app NUNCA usará vidrio en tarjetas, degradados decorativos, emojis, ilustraciones genéricas, radios mayores a 2 px, sombras suaves en superficies, naranja de seguridad fuera de las 5 acciones destructivas, ni color como único portador de significado.

---

## 2. Paleta de color (60-30-10)

**60 %** fondo neutro frío `#F4F6F9` · **30 %** superficies blancas + bordes `#FFFFFF`, `#EAEEF3`, `#CBD5E1`, `#64748B` · **10 %** acento de seguridad `#C2410C`, azul petróleo `#0F4C5C` y semánticos puntuales.

| Token | Hex | Uso |
|-------|-----|-----|
| `--bg` | `#F4F6F9` | Fondo de app, tablero y páginas |
| `--surface` | `#FFFFFF` | Header, sidebar, paneles, tarjetas, inputs |
| `--surface-2` | `#EAEEF3` | Paneles de columna, pozos, hover de filas, skeleton |
| `--border` | `#CBD5E1` | Divisores y bordes decorativos de panel |
| `--border-strong` | `#64748B` | Borde de controles, tarjetas en hover, overlays, separadores de cabecera de tabla |
| `--ink` | `#1E293B` | Texto principal y títulos |
| `--ink-2` | `#475569` | Texto secundario, metadatos, etiquetas de campo |
| `--ink-disabled` | `#94A3B8` | Sólo controles deshabilitados y detalles decorativos; no para texto informativo |
| `--accent-danger` | `#C2410C` | **Sólo** las 5 acciones destructivas irreversibles (§6.3) |
| `--accent-danger-hover` | `#9A3412` | Hover del botón destructivo |
| `--accent-danger-active` | `#7C2D12` | Active / borde inferior del botón destructivo |
| `--accent-danger-tint` | `#FDEDE6` | Fondo del aviso de confirmación destructiva |
| `--accent-danger-border` | `#F2B8A0` | Borde del aviso destructivo (no texto) |
| `--link` / `--link-hover` | `#0F4C5C` / `#0B3A47` | Enlaces de texto |
| `--focus` | `#0F4C5C` | Anillo de foco (`outline 2px`, `offset 2px`) |
| `--error` / `--error-bg` | `#B42318` / `#FDECEA` | Error (texto, icono, borde izquierdo, fondo de alerta) |
| `--success` / `--success-bg` | `#14663C` / `#E8F4EE` | Éxito |
| `--warning` / `--warning-bg` | `#7A5200` / `#FCF4DC` | Aviso no destructivo (p. ej. sprint temporal) |
| `--emulation-bg` | `#0F4C5C` | Banda de emulación (fallback sólido) |
| `--emulation-border` | `#0B3A47` | Borde inferior de la banda |
| `--emulation-glass` | `rgba(15, 76, 92, 0.94)` | Banda de emulación con blur(10px) |
| `--glass-bg` | `rgba(255, 255, 255, 0.82)` | Modales, popovers, menús y toasts con blur(12px) |
| `--highlight-bg` | `#E6F2F5` | Realce de tarjeta movida/guardada, banner de solo lectura |
| `--blocked-hatch` | líneas `rgba(30,41,59,0.08)` de 1 px cada 6 px a 135° | Trama diagonal de la columna Blocked (patrón, no degradado decorativo) |

**Reglas de uso:** el azul petróleo es el color de «navegación, foco y contexto»; el naranja de seguridad es el color de «cuidado, esto no se deshace». Un mismo elemento no lleva los dos (el foco siempre es petróleo, incluso sobre un botón naranja). Los semánticos son retroalimentación puntual, nunca botones.

### 2.1 Ratios de contraste (fórmula WCAG 2.x, luminancia relativa)

Sin script en esta sesión: los valores se calcularon con la fórmula WCAG `(L1 + 0.05) / (L2 + 0.05)` sobre los hex finales. **Ningún par quedó por debajo de AA**, por lo que **no hubo que ajustar hex** en esta fase (los ajustes de éxito `#14663C` y aviso `#7A5200` se hicieron en la fase de supuestos para pasar AA sobre sus tintes).

| Texto / elemento | Fondo | Ratio | Nivel |
|------------------|-------|-------|-------|
| `--ink #1E293B` | `#FFFFFF` | **14.6:1** | AAA |
| `--ink #1E293B` | `#F4F6F9` (`--bg`) | **13.5:1** | AAA |
| `--ink #1E293B` | `#EAEEF3` (`--surface-2`) | 12.6:1 | AAA |
| `--ink #1E293B` | `#FDEDE6` (tinte destructivo) | 12.8:1 | AAA |
| `--ink-2 #475569` | `#FFFFFF` | **7.6:1** | AAA |
| `--ink-2 #475569` | `#F4F6F9` (`--bg`) | **7.0:1** | AAA |
| `--ink-2 #475569` | `#EAEEF3` (`--surface-2`) | 6.5:1 | AA |
| Blanco `#FFFFFF` | `--accent-danger #C2410C` | **5.2:1** | AA |
| Blanco `#FFFFFF` | `--accent-danger-hover #9A3412` | **7.3:1** | AAA |
| Blanco `#FFFFFF` | `--accent-danger-active #7C2D12` | **9.4:1** | AAA |
| `--accent-danger #C2410C` (texto) | `#FFFFFF` | 5.2:1 | AA |
| `--accent-danger #C2410C` (texto) | `#F4F6F9` | 4.8:1 | AA |
| `--link / --focus #0F4C5C` | `#FFFFFF` | **9.5:1** | AAA |
| `--link / --focus #0F4C5C` | `#F4F6F9` (`--bg`) | **8.8:1** | AAA |
| Blanco `#FFFFFF` | `--emulation-bg #0F4C5C` | 9.5:1 | AAA |
| Blanco `#FFFFFF` | `--link-hover #0B3A47` | 12.3:1 | AAA |
| `--error #B42318` | `#FFFFFF` | **6.6:1** | AA |
| `--error #B42318` | `#FDECEA` (`--error-bg`) | **5.7:1** | AA |
| Blanco `#FFFFFF` | `--error #B42318` | 6.6:1 | AA |
| `--success #14663C` | `#FFFFFF` | **7.0:1** | AAA |
| `--success #14663C` | `#E8F4EE` (`--success-bg`) | **6.2:1** | AA |
| `--warning #7A5200` | `#FFFFFF` | **6.9:1** | AA |
| `--warning #7A5200` | `#FCF4DC` (`--warning-bg`) | **6.3:1** | AA |
| `--border-strong #64748B` (borde de control, UI) | `#FFFFFF` | **4.8:1** | AA (≥ 3:1 UI) |
| `--border #CBD5E1` | `#FFFFFF` | 1.5:1 | Sólo divisor decorativo (no identifica controles) |
| `--ink-disabled #94A3B8` | `#FFFFFF` | 2.6:1 | Sólo elementos deshabilitados (exentos); nunca texto informativo |

**Foco:** `#0F4C5C` sobre blanco (9.5:1) y sobre `--bg` (8.8:1); sobre la banda petróleo el foco es blanco (contraste > 12:1 contra `#0B3A47`).

---

## 3. Tipografía

**Familias (pilas finales, sin CDN):**
- UI y cuerpo: `"IBM Plex Sans", "Segoe UI", system-ui, -apple-system, sans-serif`
- Datos, fechas, IDs, contadores, log y rótulos: `"IBM Plex Mono", "Cascadia Mono", Consolas, ui-monospace, monospace`

> La maqueta usa las pilas fallback (si IBM Plex no está instalada se ve Segoe UI / Cascadia Mono). La app real autoaloja IBM Plex (OFL); no se descargaron `.woff2` a la maqueta (decisión M5).

| Rol | Fuente | Peso | Tamaño / line-height | Tracking | Uso |
|-----|--------|------|----------------------|----------|-----|
| Display | Plex Sans | 600 | 32 / 1.15 | −0.02em | Login, invitación, índice |
| Título de página | Plex Sans | 600 | 24 / 1.2 | −0.02em | `<h1>` de cada pantalla de app |
| Título de panel | Plex Sans | 600 | 16 / 1.25 | −0.01em | `<h2>` de paneles, diálogos de 20 px |
| Título de tarjeta | Plex Sans | 600 | 14 / 1.35 | 0 | Tarjetas del tablero |
| Cuerpo / UI | Plex Sans | 400 | 14 / 1.45 | 0 | Base |
| Texto secundario | Plex Sans | 400 | 14 / 1.45 | 0 | `--ink-2` |
| Metadatos / fechas / IDs | Plex Mono | 400/500 | 12 / 1.4 | 0 | `tabular-nums` siempre |
| Rótulo / etiqueta | Plex Mono | 500/600 | 11 / 1.3 | 0.08em | Mayúsculas vía CSS (rótulos de columna, labels de sección, cabeceras de tabla) |
| Botón | Plex Sans | 600 | 14 / 1.2 | 0 | Botón compacto: 12 px |

- Escala estricta: **11 / 12 / 14 / 16 / 20 / 24 / 32 / 40**. Los pasos 20 (títulos de diálogo, cifras destacadas) y 40 (reservado) están disponibles pero no se usan para texto corrido.
- Números tabulares (`font-variant-numeric: tabular-nums`) en contadores, fechas, horas, IDs y log.
- Fechas y horas en hora nativa del usuario; abreviatura de zona (`ART`) cuando aporta contexto (sprints, invitaciones, log).
- Sentence case en todo; mayúsculas sólo en rótulos cortos con `text-transform`.

---

## 4. Espaciado y grilla

- Base **4 px**; escala **4 / 8 / 12 / 16 / 24 / 32 / 48** (`--sp-1` … `--sp-12`). Sin valores arbitrarios.
- Grilla de 12 columnas, gap 16 px; panel de gestión típico 8 + 4 (colapsa a 12 en < 1024 px).
- Padding de página: 16 px arriba/abajo, 24 px a los costados (12 px en < 768 px).
- Tablero: 4 columnas `minmax(280px, 1fr)`, gap 12 px, scroll horizontal del tablero si no entran.
- Header 48 px; banda de emulación 40 px; sidebar admin 224 px; contenido máximo de auth 400 px.
- Densidad compacta: filas de tabla/lista 28–32 px; controles 28 px (`btn--sm`) o 32 px; tarjetas con padding 8–10 px; scroll vertical propio por columna (`max-height: calc(100vh - 300px)`).
- Breakpoints documentados para la migración futura: `--bp-sm 640`, `--bp-md 768`, `--bp-lg 1024`, `--bp-xl 1280`. Objetivo v1: ≥ 1280 px; usable desde 768 px (2 columnas visibles + scroll horizontal).

---

## 5. Radios, bordes, reglas y profundidad

| Elemento | Radio | Borde | Sombra |
|----------|-------|-------|--------|
| Paneles, columnas, header, sidebar, tarjeta de auth | 0 | 1 px `--border`; primarios con regla superior 2 px `--ink` | Ninguna |
| Tarjetas | 2 px | 1 px `--border`; hover 1 px `--border-strong`; bloqueada con borde izquierdo 3 px `--ink` | Ninguna |
| Inputs, selects, textarea | 2 px | 1 px `--border-strong`; foco `outline 2px --focus` offset 1 px; inválido con borde `--error` de 3 px a la izquierda | Ninguna |
| Botones | 2 px | 1 px `--border-strong`; primario y destructivo con borde inferior 2 px más oscuro; `:active` baja 1 px | Ninguna |
| Tags / chips | 2 px | 1 px (color según variante) | Ninguna |
| Menús, popovers, modales, toasts | 2 px | 1 px `--border-strong` (+ luz interior en vidrio) | `0 12px 32px rgba(15,23,42,0.16)` |
| LED de estado | 0 | — | Ninguna |

- **Regla dura:** ningún radio mayor a 2 px en todo el producto (sin pills, sin squircles).
- Divisores de tabla y panel: 1 px `--border`; cabecera de tabla con 1 px `--border-strong`; cabeceras de panel con 1 px `--border`.
- El único patrón es la trama diagonal de Blocked (`--blocked-hatch`), hecha con líneas de 1 px.
- Sin sombras difusas en superficies: la profundidad se construye con borde + regla + cambio de superficie.

---

## 6. Color semántico y acento de seguridad

### 6.1 Mapa de estados

| Estado | Señal visual (no sólo color) | Componente |
|--------|------------------------------|------------|
| Activo / en línea | LED verde cuadrado + texto | `.refresh`, `.tag--ok` |
| Sin conexión / atención | LED ámbar + texto + botón «Reintentar» | `.refresh`, `.tag--warn` |
| Error | Icono de alerta + borde izquierdo rojo + texto + detalle mono | `.alert--error` |
| Éxito | Borde izquierdo verde + texto | `.alert--ok`, `.tag--ok` |
| Bloqueo | Trama diagonal + candado + etiqueta «Bloqueada» + borde izquierdo tinta + columna fija + motivo y origen en el detalle | `.column--blocked`, `.card--blocked`, `.tag--blocked` |
| Emulación | Banda petróleo fija + icono de ojo + texto «Emulando a X — solo lectura» + chip «Solo lectura» + ausencia de controles de escritura | `.emulation-band`, `.tag--info` |
| Sprint cerrado | Franja de solo lectura con candado + texto + sin botones | `.readonly-strip` |
| Refresco | LED + texto mono «Actualizado hace N s» (o «Sin conexión. Último dato: hace N min.») | `.refresh` |

### 6.2 Azul petróleo vs naranja

- **Petróleo `#0F4C5C`:** enlaces, foco, banda de emulación, banners de solo lectura, realce de cambio.
- **Naranja de seguridad `#C2410C`:** sólo acciones destructivas irreversibles y sus diálogos de confirmación.

### 6.3 Lista exacta de acciones destructivas (acento de seguridad)

| Acción | Quién / dónde | Endpoint (`docs/openapi.yaml`) | Pantalla de la maqueta |
|--------|---------------|--------------------------------|------------------------|
| Dar de baja a un miembro del equipo | Lead · Miembros | `DELETE /teams/{teamId}/members/{userId}` | `lead-members.html` |
| Cerrar un sprint | Lead · Sprints | `POST /teams/{teamId}/sprints/{sprintId}/close` | `lead-sprints.html` |
| Revocar lead de un equipo | Admin · Equipos | `DELETE /admin/teams/{teamId}/leads/{userId}` | `admin-teams.html` |
| Desactivar una cuenta | Admin · Cuentas | `PATCH /admin/users/{userId}` (`isActive=false`) | `admin-users.html` |
| Resetear la contraseña de una cuenta | Admin · Cuentas | `POST /admin/users/{userId}/password-reset` | `admin-users.html` |
| Promover sucesor a principal (relevo) | Admin · Equipos | Operación sobre la membresía lead: el sucesor pasa a `leadKind: principal` y el principal anterior sale del equipo. Irreversible | `admin-teams.html` |
| Retirar sucesor (lead en preparación) | Admin · Equipos | `DELETE /admin/teams/{teamId}/leads/{userId}` sobre el lead en preparación | `admin-teams.html` |

> **D-33:** «Retirar lead principal» sin sucesor no es un botón activo: queda deshabilitado con la ayuda visible «Un equipo necesita un lead principal. Designe un sucesor para poder cambiar de lead.» (la API lo rechaza con `409 primary_lead_required`). Con sucesor designado, el relevo es «Promover sucesor a principal». «Asignar lead principal» y «Designar sucesor» no son destructivos (botón primario/secundario, sin naranja).

**Patrón del botón destructivo:** `.btn--danger` (relleno `#C2410C`, texto blanco, icono + verbo concreto: «Dar de baja», «Cerrar sprint», «Revocar lead», «Desactivar cuenta», «Resetear contraseña», «Promover sucesor a principal», «Retirar sucesor»). Abre `#confirm-dialog` (`.dialog--danger`): borde izquierdo naranja, aviso con icono, texto de consecuencia exacta, «Cancelar» con foco inicial y el botón destructivo con el verbo y el objeto. `Esc` y clic fuera cancelan. Nunca «OK» ni «Aceptar».

**No usan el acento de seguridad:** bloquear/desbloquear tarjeta; iniciar/salir de emulación; revocar invitación pendiente; rechazar solicitud; activar/desactivar categorías; descartar cambios; cerrar sesión; errores; avisos no destructivos.

### 6.4 Tickets y etiquetas

`.tag` (2 px, 1 px de borde): variantes `--muted` (texto `--ink-2`, borde `--border`), `--blocked` (tinta, negrita, candado), `--ok`, `--warn`, `--err`, `--info`, `--sm`. Siempre con texto; el color acompaña, no informa solo.

### 6.5 Modo oscuro — sólo documentado, fuera de v1

No hay conmutador ni respuesta a `prefers-color-scheme` en v1. Los tokens quedan semánticos para agregarlo luego como `[data-theme="dark"]` (a validar en v1.x; no se usan en la maqueta):

| Token | Hex futuro |
|-------|------------|
| `--bg` | `#0A0A0C` |
| `--surface` | `#121215` |
| `--surface-2` | `#1A1A1F` |
| `--border` | `#2A2A30` |
| `--border-strong` | `#3F3F48` |
| `--ink` | `#EDEDEF` |
| `--ink-2` | `#9CA3AF` |
| `--accent-danger` | `#FB923C` |
| `--link` / `--focus` | `#7DD3FC` |
| `--error` / `--success` / `--warning` | `#FF6B6B` / `#34D399` / `#FBBF24` |
| `--emulation-bg` | `#0B3A47` |

---

## 7. Movimiento (sutil con propósito)

| Tipo | Especificación | Técnica |
|------|----------------|---------|
| Micro-interacciones (hover, focus, active) | 120 ms, color/borde; `:active` en botones `translateY(1px)` | CSS transition, `--dur-fast`, `--ease-out: cubic-bezier(0.16, 1, 0.3, 1)` |
| Entrada/salida de overlays (diálogos, popovers, menús, toasts) | 200 ms como máximo; opacidad + 4 px de desplazamiento; sin escala ni rebote | CSS |
| Realce de tarjeta movida/guardada | 200 ms de entrada a `--highlight-bg` + borde petróleo; permanece 1.4 s; sale en 200 ms; sin desplazamiento | `.card.is-updated` vía JS |
| Banda de emulación | 200 ms de opacidad + 4 px de desplazamiento; queda fija arriba | CSS/JS |
| Carga | Skeleton **estático** (bloques `--surface-2`, sin shimmer) + texto «Cargando…»; botón en curso «Guardando…»/«Ingresando…» con `disabled` y `aria-busy="true"` | CSS |
| Polling | Texto mono «Actualizado hace N s» que avanza; LED + texto; sin spinner permanente | JS `initPoll` |
| `prefers-reduced-motion: reduce` | Duraciones a 0; sin desplazamientos; el realce de cambio no se anima (sigue el texto de refresco) | Media query en `base.css` y `components.css` |

**Prohibido:** animaciones de entrada de página, parallax, pulsos, rebotes, contadores animados, skeletons con shimmer, spinners genéricos permanentes, transiciones de layout.

---

## 8. Iconografía e ilustración

- Set propio en `assets/icons.js`: SVG inline (`<symbol>`) sobre grilla 24×24, `fill: none`, `stroke: currentColor`, trazo **1.5 px**, `stroke-linecap/linejoin: round`. Se inyecta como sprite al cargar (funciona offline con `file://`).
- Iconos disponibles: candado, candado abierto, mover, más, lápiz, copiar, check, x, alerta, reloj, chevron, ojo, salir, buscar, refrescar, usuarios, calendario, escudo, usuario+, usuario−, llave, historial, etiqueta, edificio, lista, bandeja, play, capas.
- Tamaños de uso: 16 px (12 px dentro de tags), 20 px en alertas y Cabecera de diálogo. LED de estado: cuadrado de 6 px, radio 0.
- Todo icono va con texto visible o `aria-label` + `title` en el botón; los decorativos llevan `aria-hidden="true"`. Nunca un icono solo sin nombre accesible.
- **Sin ilustraciones:** los vacíos usan tipografía + la figura geométrica `.empty__fig` (cuadrado de 24 px con cruz de registro, 1.5 px). Cero emojis en la interfaz.

---

## 9. Componentes y estados

Convenciones: cada componente tiene estados **normal, hover, focus-visible, active, disabled**; los estados de datos se listan abajo. El foco es siempre `outline: 2px solid var(--focus); outline-offset: 2px` (en la banda de emulación, blanco).

### 9.1 Botones (`.btn`)
- **Primario** (`.btn--primary`): relleno `--ink`, texto blanco, borde inferior 2 px `#0B1220`. Hover `#334155`; active baja 1 px. Usos: acción principal de la pantalla («Nueva tarjeta», «Guardar cambios», «Iniciar sesión», «Crear equipo»).
- **Secundario** (`.btn`): blanco, borde `--border-strong`, hover `--surface-2`. Acciones neutras y de bajo impacto.
- **Destructivo** (`.btn--danger`): sólo las 5 acciones de §6.3; siempre abre `#confirm-dialog`.
- **Fantasma** (`.btn--ghost`): acciones terciarias del header y enlaces de navegación.
- **Sobre oscuro** (`.btn--on-dark`): «Salir de emulación» en la banda petróleo; borde blanco translúcido.
- **Compacto** (`.btn--sm`): 28 px de alto, 12 px de texto; acciones dentro de tarjetas y filas de tabla.
- **Disabled / en curso**: fondo `--surface-2`, texto `--ink-disabled`, sin hover; en curso cambia el texto al verbo en gerundio y fija `aria-busy="true"`.

### 9.2 Formularios
- Campos: `.field` con etiqueta visible (`label`), control (`input`, `select`, `textarea`), texto de ayuda `.field__hint` y error `.field__error` (icono + texto + `aria-describedby`). El placeholder nunca reemplaza a la etiqueta.
- Normal: borde `--border-strong`, 32 px de alto. Foco: outline petróleo. Inválido: `aria-invalid="true"` + borde izquierdo rojo de 3 px + mensaje. Disabled: `--surface-2` + texto deshabilitado.
- Checkbox con `accent-color: var(--link)`; área de toque de 16 px + etiqueta clicable.
- **Combobox (D-34):** los `<select>` de formularios se muestran como combobox autocompletado accesible (§9.10); el `<select>` original queda oculto como fuente de valor (mejora progresiva en `assets/app.js`).

### 9.3 Paneles y tablero
- `.panel` / `.panel--primary` (regla superior de 2 px tinta), `.panel__head` (rótulo mono opcional + título + tag), `.panel__body`, `.panel__body--flush` (tablas), `.panel__foot` (nota al pie).
- **Columnas** (`.column`): panel `--surface-2`, borde 1 px, regla superior 2 px tinta, cabecera con rótulo mono mayúscula + LED + contador mono; cuerpo con scroll vertical. `Blocked` suma `--blocked-hatch`.
- **Tarjeta** (`.card`): borde 1 px, radio 2 px; título (botón subrayado en hover que abre el detalle), tag de categoría, línea de metadatos (responsable + ID mono), flags (tag «Bloqueada» con candado), motivo visible si está bloqueada, fila de acciones.
  - **Normal:** acciones «Mover a…» (menú de vidrio con las 4 columnas), «Bloquear…», «Editar», «Detalle» (+ «Reasignar» para el lead).
  - **Bloqueada** (`.card--blocked`): borde izquierdo 3 px tinta, trama en la columna, tag «Bloqueada» + candado, motivo en una línea; acciones: «Desbloquear» (vuelve a la columna de origen), «Editar», «Detalle». No tiene «Mover a…».
  - **Movida/guardada** (`.is-updated`): realce temporal (§7).
  - **Arrastrando** (`.is-dragging`): opacidad 0.5; la columna destino se marca con `outline dashed` petróleo.
  - **Editable vs solo lectura:** en tableros editables la tarjeta es `draggable="true"` y tiene acciones; en `[data-board-readonly]` no hay `draggable` ni controles de escritura.
- **Bloqueo en línea:** formulario dentro de la tarjeta (`.block-form`) con campo «Motivo del bloqueo (obligatorio)», «Confirmar bloqueo» y «Cancelar». No es un modal: no tapa el tablero y exige motivo (`required` + validación). Al confirmar, la tarjeta pasa a Blocked recordando `data-origin`; «Desbloquear» la devuelve ahí.
- **Detalle de tarjeta** (`#card-dialog`): título, descripción y `<dl class="dl">` con ID, Estado, Categoría, Responsable; si está bloqueada agrega **tag «Bloqueada» + candado**, Motivo y **Columna de origen** (`previousColumn`).
- **Nueva tarjeta / Editar / Reasignar:** diálogos de vidrio con formulario; el alta crea en To-do y asigna a sí mismo (member) o permite elegir responsable (lead). Título obligatorio, máximo 120 caracteres.

### 9.4 Tablas y listas
- `.table`: cabecera mono mayúscula 11 px con borde inferior `--border-strong`; filas con borde `--border` y hover `--surface-2`; acciones en la última columna; `caption` (visible o `sr-only`), `th scope="col"`. Fechas y números en mono con `tabular-nums`. Envuelta en `.table-wrap` con scroll horizontal.
- `.list-rows` / `.list-row` para invitaciones pendientes (enlace de un solo uso + expiración + estado + acciones).
- **Pager** (`.pager`): info mono «Mostrando 1–7 de 132» + «Anterior» (disabled en la primera página) + «Siguiente».

### 9.5 Menús, popovers y dropdowns (vidrio)
- `.popover` del header: selector de equipo (equipo + rol; `aria-current="true"` en el actual) y menú de usuario (correo + «Cerrar sesión»). `.menu` dentro de la tarjeta: «Mover a…» con las 4 columnas. Fondo `--glass-bg` + `blur(12px)`, borde 1 px, radio 2 px, sombra de overlay. Teclado: `Enter`/`Espacio`/`Esc`; cierre al hacer clic fuera.

### 9.6 Diálogos y toasts (vidrio)
- `dialog.dialog`: ancho máx. 560 px (720 px en `--wide`), cabecera con título y botón cerrar, cuerpo blanco, pie con acciones. `showModal()` atrapa el foco; `Esc`, botón cerrar y clic en el backdrop cierran; el foco vuelve al disparador. `dialog.dialog--danger` para confirmación destructiva.
- `.toast-region` fijo abajo a la derecha (`aria-live="polite"`), toasts de vidrio con borde izquierdo petróleo; se retiran solos a los ~4.8 s.

### 9.7 Tabs
- `.tabs` / `.tab` con `role="tablist"`, `role="tab"`, `aria-selected`, `role="tabpanel"`; flechas izquierda/derecha mueven el foco. Usados en `invite.html` (3 variantes de invitación) y `lead-sprints.html` (con/sin sprint programado).

### 9.8 Banda de emulación y solo lectura
- `.emulation-band` fija arriba (encima del header): fondo `rgba(15,76,92,0.94)` + `blur(10px)`, borde inferior `#0B3A47`, texto blanco: icono de ojo + «Emulando a X — solo lectura» + nota «Equipo · Rol» + «Salir de emulación» (`.btn--on-dark`). `role="status"`. La única acción interactiva de la pantalla emulada.
- `.tag--info` «Solo lectura» junto al título del tablero y en la cabecera.
- `.readonly-strip` para sprints cerrados: franja con candado + texto.

### 9.9 Estados especiales (Anti-Slop Zone)

| Estado | Copy exacto / estructura |
|--------|--------------------------|
| **Vacío · tablero member** | Figura geométrica + «Aún no hay tarjetas en este sprint.» + «Cree la primera tarjeta para empezar.» + botón «Nueva tarjeta» |
| **Vacío · tablero lead** | «El equipo aún no tiene tarjetas en este sprint.» + «Nueva tarjeta» |
| **Vacío · columna** | «Sin tarjetas en esta columna.» + «Cree una tarjeta o mueva una aquí.» (en solo lectura, sólo el título) |
| **Vacío · solicitudes (member)** | «No ha enviado solicitudes de categoría.» + «Solicitar categoría» |
| **Vacío · bandeja (lead)** | Figura geométrica + «No hay solicitudes pendientes.» + «Las solicitudes nuevas de los miembros aparecerán aquí.» |
| **Vacío · log** | «No hay registros para los filtros seleccionados.» + «Ajuste el rango de fechas o quite algún filtro.» + «Limpiar filtros» |
| **Carga** | Skeleton estático (sin shimmer) + «Cargando el tablero…» / «Cargando solicitudes…»; botón «Guardando…» / «Ingresando…» con `aria-busy` |
| **Error 401** | «La sesión expiró. Inicie sesión nuevamente.» + enlace «Iniciar sesión» + `Detalle: 401 session_expired · application/problem+json` |
| **Error 403 (emulación)** | «Esta acción no está disponible durante la emulación.» + «La emulación es de solo lectura.» + detalle mono |
| **Error 409 (categoría)** | «Ya existe una categoría con ese nombre en el equipo.» + «Elija otro nombre o reactive la categoría existente.» + detalle |
| **Error 422 (bloqueo sin motivo)** | «Se requiere un motivo para bloquear la tarjeta.» + «Escriba el motivo en el campo «Motivo del bloqueo» e intente nuevamente.» + detalle |
| **Error de red / carga** | «No fue posible cargar el tablero. Revise la conexión e intente nuevamente.» + «Reintentar» + detalle |
| **Error de credenciales** | «El correo o la contraseña no son correctos.» + «Verifique los datos e intente nuevamente.» + `Detalle: 401 invalid_credentials · application/problem+json` |
| **Invitación inválida** | «La invitación no es válida o ya fue utilizada.» + «El enlace es de un solo uso y puede haber vencido. Solicite una nueva invitación al lead del equipo.» + «Ir al inicio de sesión» |
| **Solo lectura por emulación** | Banda petróleo + chip «Solo lectura» + aviso «Está viendo el tablero como X (Rol). La emulación es de solo lectura: no hay controles de escritura.»; tarjetas sin acciones ni `draggable` |
| **Sprint cerrado** | Franja de solo lectura + «Sprint 13 cerrado. Vista de solo lectura. Lo completado quedó como histórico; lo no completado pasó al Sprint 14.» + tabla sin acciones |
| **Sprint temporal** | «Sprint temporal sin fecha fin. El cierre automático no se aplicará hasta que se fije una fecha.» + formulario «Fijar fecha de fin» |
| **Polling normal** | LED verde + «Actualizado hace 12 s» |
| **Polling caído** | LED ámbar + «Sin conexión. Último dato: hace 1 min.» + «Reintentar» |

Todos los estados viven también en `states.html` para revisión del operador.

### 9.10 Combobox autocompletado (D-34)

**Dónde se usa.** En todos los controles de selección de formularios: categoría y responsable en los diálogos de tarjeta, reasignar responsable, zona horaria IANA y cuentas en `admin-teams.html` (crear equipo, designar lead, designar sucesor, asignar lead principal), filtros de equipo/entidad en `admin-audit.html`, y el **selector de equipo del header** (member y lead). Los menús de acciones («Mover a…», menú de usuario) no son catálogos: siguen siendo menús/popovers.

**Anatomía (`.combo`).**
- `div.combo` (position relative, ancho 100 %).
- `input.combo__input[role="combobox"]` con `aria-expanded`, `aria-controls="<id>-list"`, `aria-autocomplete="list"`, `aria-activedescendant` (id de la opción activa), `autocomplete="off"`, `spellcheck="false"`. Hereda `id` base del `<select>` (el `<label for>` se reapunta al input), `required`/`aria-required`, `aria-describedby`, `aria-invalid`, `disabled` y el texto de la opción vacía como placeholder.
- `button.combo__toggle` (icono chevron 1.5 px, `tabindex="-1"`, `aria-hidden="true"`): sólo mouse; el foco de teclado vive siempre en el input.
- `div.combo__list[role="listbox"]` de vidrio (`--glass-bg`, blur 12 px, borde 1 px `--border-strong`, radio 2 px, sombra de overlay, máx. 240 px con scroll). Cada opción es `div[role="option"]` con `aria-selected="true|false"`; las deshabilitadas llevan `aria-disabled="true"`. Sin coincidencias se muestra `div.combo__empty[role="status"]` con el texto **«Sin resultados»**.
- En la maqueta el `<select class="select">` original queda oculto (`hidden`, `tabindex="-1"`) como fuente de valor; al elegir se sincroniza su `value` y se dispara `change`. El reset del formulario re-sincroniza el combobox. El `required` se mueve al input para que la validación nativa no apunte a un control oculto.
- Selector de equipo del header: misma mecánica en versión compacta (28 px de alto, `aria-label="Equipo"`, opciones «Equipo · Rol», valor = URL destino; al elegir navega). Reemplaza al popover anterior.

**Filtrado.** Al escribir, filtra por *contains* normalizado: `NFD` → se quitan diacríticos → minúsculas → trim (insensible a mayúsculas y acentos: «diseno» encuentra «Diseño»). Al enfocar se abre la lista completa y se selecciona el texto del input para que la primera tecla reemplace el filtro. La opción seleccionada arranca como activa al abrir.

**Teclado.** `ArrowDown` / `ArrowUp`: abren si está cerrado; si está abierto mueven la opción activa con wrap. `Home` / `End`: primera / última opción. `Enter`: elige la opción activa y cierra. `Escape`: cierra y restaura el texto de la selección actual. `Tab`: cierra y restaura (no atrapa el foco). `blur`: cierra y restaura. El foco nunca sale del input mientras la lista está abierta (`aria-activedescendant`).

**Estados.** Normal (input `.input`, borde `--border-strong`, foco outline 2 px `--focus` con offset 1 px) · abierto (`aria-expanded="true"`, lista visible) · opción activa (fondo `--surface-2`) · opción seleccionada (`aria-selected="true"`, borde izquierdo 2 px `--link`, negrita y tilde dibujada con CSS — no sólo color) · sin resultados (texto «Sin resultados») · deshabilitado (input y toggle deshabilitados, fondo `--surface-2`, texto `--ink-disabled`, no abre) · error (`aria-invalid="true"` heredado del select, borde izquierdo rojo) · obligatorio (`required` + `aria-required="true"` en el input).

**Tokens.** `--glass-bg`, `--border-strong`, `--radius`, `--shadow-overlay`, `--surface-2`, `--link`, `--focus`, `--ink-disabled`, `--dur-fast`, `--ease-out`. Nada nuevo: reutiliza los tokens existentes.

**App real (React).** El componente se implementa con la misma anatomía y ARIA sin dependencias. Catálogos paginados o grandes (log de auditoría, cuentas, usuarios) filtran y consultan contra el servidor (debounce, estado de carga y error propios del combobox); el resto de los catálogos filtra en cliente.

### 9.11 Lead principal y lead en preparación (D-33)

- **Regla:** cada equipo tiene exactamente un **Lead principal** (obligatorio) y, opcionalmente, un **Lead en preparación** (sucesor), máximo dos leads por equipo. El sucesor tiene los mismos permisos de lead; la diferencia es de designación.
- **Etiquetas visibles:** «Lead principal» y «Lead en preparación» (en la lista de equipos, la sucesión se muestra como «En preparación: <nombre>» o «Sin sucesor»).
- **Estados y acciones en `admin-teams.html`:**
  - *Sin lead principal* (equipo recién creado): etiqueta «Sin lead principal» (`tag--warn`) + «Asignar lead principal» (diálogo con combobox de cuentas). No es destructivo.
  - *Con principal y sin sucesor*: «Designar sucesor» (diálogo con combobox de cuentas; ayuda «No puede ser el lead principal actual; el sucesor tiene los mismos permisos de lead») + «Retirar lead principal» **deshabilitado** con la ayuda visible «Un equipo necesita un lead principal. Designe un sucesor para poder cambiar de lead.».
  - *Con principal y sucesor*: «Promover sucesor a principal» y «Retirar sucesor», ambos `.btn--danger` con `#confirm-dialog` (foco inicial en «Cancelar»). La consecuencia de la promoción es exacta: «<Sucesor> pasará a ser Lead principal. <Principal> saldrá del equipo. Esta acción no se puede deshacer.». El relevo es la misma operación: no se duplica «Retirar lead principal» cuando hay sucesor.
- **Error de borde:** `409 primary_lead_required` traducido: «Un equipo necesita un lead principal. Designe un sucesor para poder cambiar de lead.» (visible como ejemplo en `admin-teams.html` y en `states.html`).
- **Textos cruzados:** al desactivar una cuenta en `admin-users.html`, si es Lead principal sin sucesor no se puede desactivar; si tiene sucesor, el sucesor pasa a ser Lead principal. El log de auditoría muestra `membership` con `role: 'lead'` y `leadKind: 'principal' | 'sucesor'`.

---

## 10. Layout y navegación

- **Member / Lead (shell 12 → 1):** header fijo de 48 px con wordmark «Relevo» · selector de equipo (equipo + rol, popover de vidrio) · navegación por rol (member: Tablero · Solicitudes; lead: Tablero · Sprints · Miembros · Categorías · Solicitudes) · estado de refresco · menú de usuario (correo + Cerrar sesión). Debajo, el contenido a ancho completo.
- **Tablero:** encabezado con sprint activo, fecha de fin (o «Sprint temporal — sin fecha fin»), próximo sprint (lead), chip «Solo lectura» si aplica y «Nueva tarjeta»; luego la grilla de 4 columnas fijas (To-do → In Progress → Blocked → Completed) con scroll horizontal si no entran.
- **Gestión del lead:** páginas con paneles 8 + 4 (lista ledger + panel de acción), tabs donde hay escenarios (sprints), tablas con acciones por fila.
- **Consola admin:** header con wordmark + tag «Administración» + menú de usuario; sidebar izquierda de 224 px (Equipos · Cuentas · Categorías globales · Log de auditoría · Emulación) y área de contenido con paneles. El admin no tiene selector de equipo ni tablero.
- **Emulación:** banda petróleo fija arriba + header simplificado (sin selector de equipo ni navegación) + tablero del emulado en solo lectura (member: sólo sus tarjetas; lead: todas las del equipo).
- **Login e invitación:** columna centrada de 400 px, panel blanco con regla superior de 2 px, sin fondo decorativo.
- **Evolución a responsive completo (punto 4 del cuestionario):** sin anchos fijos en contenedores (`minmax`/`clamp`, tokens `--header-h`, `--sidebar-w`, `--col-min`); el tablero usa `grid-auto-flow: column` + `grid-auto-columns: minmax(280px, 1fr)` + scroll horizontal (en móvil pasará a una columna + pestañas de estado reutilizando la tarjeta); navegación como lista semántica que puede colapsar; sin acciones sólo-hover; breakpoints tokenizados; áreas táctiles suben a 44 px por media query en tablet/móvil.

---

## 11. Accesibilidad

- **Contraste:** AA en todos los pares informativos (§2.1); los bordes de control llegan a 4.8:1; los divisores decorativos no identifican controles por sí solos.
- **Foco:** visible siempre: `outline: 2px solid var(--focus)` con `outline-offset: 2px` (offset 1 px en campos); en la banda de emulación el anillo es blanco. Nunca `outline: none` sin reemplazo.
- **Teclado:** enlace «Saltar al contenido» en cada página; orden de tabulación lógico; menús y popovers operables con Enter/Espacio/Esc y cierre al clic fuera; diálogos con `showModal()` (foco atrapado) y retorno de foco al disparador; en el diálogo destructivo el foco inicial queda en «Cancelar»; tabs con flechas; «Mover a…», «Bloquear…» y «Desbloquear» son botones reales (el arrastre es sólo un atajo con mouse).
- **Formularios:** etiquetas visibles y asociadas con `for`; `required` nativo; ayuda y error vinculados por `aria-describedby`; `aria-invalid` en login tras error; el motivo de bloqueo inválido se reporta con el mensaje formal.
- **No sólo color:** bloqueo = trama + candado + etiqueta + borde; emulación = banda + ojo + texto + chip; LEDs siempre con texto; errores con icono + texto + detalle; tags con palabra.
- **Regiones vivas:** toasts y estado en `aria-live="polite"`; banda de emulación `role="status"`; alertas de error `role="alert"`; el contador de polling no se anuncia cada segundo (sólo es texto visible).
- **Movimiento y transparencia:** `prefers-reduced-motion` neutraliza transiciones y realce animado; `prefers-reduced-transparency` y fallback sin `backdrop-filter` pasan overlays a blanco sólido y la banda a petróleo sólido.
- **Semántica:** `<html lang="es">`, `header/nav/main/aside`, `table` con `caption` y `th scope`, `dialog` nativo, `details/summary` para «Mover a…», `dl` para metadatos.
- **Emulación:** los controles de escritura no existen en el HTML (no se ocultan con CSS); el orden de tabulación llega primero al enlace de salto y a «Salir de emulación».

---

## 12. Manifiesto anti-slop (prohibiciones explícitas)

- [ ] **Nada de vidrio/blur** en tarjetas, columnas, tablas, header, sidebar, inputs ni botones. Sólo modales, popovers, menús, toasts y banda de emulación.
- [ ] **Sin degradados decorativos** ni el clásico púrpura→azul. El único patrón permitido es la trama diagonal de Blocked (líneas de 1 px, no degradado).
- [ ] **Sin emojis** en UI, microcopy, títulos ni documentación de pantalla.
- [ ] **Sin ilustraciones genéricas**, mascotas, personajes, fotos de stock ni iconos Material sin personalizar.
- [ ] **Sin Inter ni Roboto** como fuente principal; sin serif decorativa ni manuscritas.
- [ ] **Sin radios mayores a 2 px**: nada de pills, squircles, 8/16/24 px; sin sombras suaves en superficies.
- [ ] **Sin `#C2410C` fuera de las 5 acciones destructivas** (ni bloqueo, ni emulación, ni enlaces, ni foco, ni decoración).
- [ ] **Sin color como único portador de significado.**
- [ ] **Sin animaciones decorativas**: rebotes, pulsos infinitos, shimmer, parallax, contadores animados, spinners genéricos permanentes, transiciones de página.
- [ ] **Sin «No hay datos», «Algo salió mal», «Oops»** ni vacíos/errores mudos.
- [ ] **Sin modo oscuro ni conmutador** en v1 ni en la maqueta.
- [ ] **Sin bento de tarjetas repetidas con sombra** ni hero centrado; sin reorganización libre de paneles en v1.
- [ ] **Sin arrastre como único camino** para mover tarjetas: «Mover a…» es el camino principal y el arrastre un atajo con mouse.
- [ ] **Sin datos inventados**: nada de métricas, prioridad, fecha límite por tarjeta, comentarios, adjuntos ni notificaciones.

---

## 13. Referencias visuales (para calibrar el tono, no para copiar)

- **Linear** — densidad contenida y jerarquía por tipografía y líneas, no por sombras.
- **Bloomberg Terminal** — filas compactas, cifras tabulares, rótulos monoespaciados (en su versión clara y sobria).
- **Teenage Engineering / Braun** — controles mate con relieve mínimo y un único acento de seguridad.
- **Inspect / documentación técnica impresa** — reglas de 1 px, paneles con encabezado y rótulos numerados.
- **Sistemas GOV.UK** — copy formal que dice exactamente qué pasó y qué hacer, y foco muy visible.
