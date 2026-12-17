# Supuestos anti-slop — Tablero de tareas por estado (v1)

> **Qué es:** la Fase 2 de la guía anti-slop. Traduce las 12 respuestas del operador (ver `CUESTIONARIO.md`) a decisiones concretas de diseño. **Todavía no hay maqueta ni `design-system.md` final:** eso es la fase 2b, después de que el operador confirme o corrija.
> **Cómo confirmar:** responder «todo bien» o numerar los supuestos que no gustan (p. ej. `3, 4, 9`). Las **micro-decisiones abiertas** están en §15, cada una con recomendación y con lo que cambia si se corrige. Los **hex de color están a nivel borrador** (§6) para que el operador valide el color antes del design-system.
> **Base:** guía `anti-slop-ui.md` (A–Z, regla de 3 capas 60/30/10, guardrails anti-clash) y los hechos de producto de `index.md` §2/§5/§6, `docs/PLAN.md` P-13 a P-16 y `docs/openapi.yaml`. No se inventan funciones ni datos.

## 0. De las respuestas a la dirección

| # | Respuesta del operador | Decisión que fija |
|---|------------------------|-------------------|
| 1 | `1 con un toque minimalista.` | El Sabio, sobrio; sin ornamento |
| 2 | `1 con toque de acento de seguridad para tareas "peligrosas".` | Herramientas sobrias de trabajo + un solo acento de seguridad para acciones destructivas (§6.3) |
| 3 | `3.` | Laboratorio + paneles: paneles modulares con orden fijo (§3) |
| 4 | `3 con toques de bordes duros.` | Vidrio sólo en overlays/banda de emulación; todo lo demás mate, borde 1–2 px, radio 0–2 px (§4) |
| 5 | `1 y con modo oscuro como opción (v1 aún no lo tendrá).` | Claro «Tormenta en el mar»; tokens oscuros documentados, fuera de v1 y de la maqueta (§6.5) |
| 6 | `3.` | IBM Plex Sans + IBM Plex Mono con fallbacks del sistema (§5) |
| 7 | `O: Aún no está decidido; usaremos un nombre genérico como (1) pero a futuro crearemos una marca sencilla.` | «Tablero» / «Tablero de tareas», sin logotipo; marca futura sencilla (§7) |
| 8 | `1, pero evolucionado poco a poco a 4.` | Desktop-first compacto con reglas estructurales para migrar a responsive completo (§8) |
| 9 | `1.` | Iconos SVG propios de trazo 1.5 px; sin ilustraciones (§11) |
| 10 | `2.` | Movimiento sutil con propósito (§9) |
| 11 | `2.` | Microcopy formal y neutro (§10) |
| 12 | `1 está bien.` | Header + tablero a ancho completo; consola admin con sidebar propia (§8) |

---

## 1. Composición de estilos (regla de 3 capas)

| Capa | Estilos A–Z | Peso | Qué gobierna |
|------|-------------|------|--------------|
| **Macro-layout** | **A. Architectural / Swiss International** + **Q. Quantitative / Scientific Lab & Telemetry** | **60%** | Grilla estricta de 12 columnas, todo alineado a la izquierda, paneles rectangulares con encabezado propio, retículas y divisores de 1 px, rótulos de sección numerados en mono, cifras tabulares, LED de estado |
| **Componente y superficie** | **T. Typographic Swiss-Grid Editorial (Archive / Index)** + **H. Hardware-Inspired / Industrial (Rams)** | **30%** | Listas y tablas tipo ledger con reglas de 1 px y cabeceras en mono mayúscula espaciada; controles mate con borde 1–2 px y relieve mínimo; radio 0–2 px; un acento naranja de seguridad |
| **Overlay** | **G. Glassmorphism (restraint)** | **10%** | Sólo diálogos modales, popovers (selector de equipo, menú de usuario), toasts y la banda de emulación |

**Por qué esta combinación.** «Laboratorio + paneles» es Q; A aporta la alineación y la disciplina tipográfica de «El Sabio». T reemplaza a E (editorial con serif) porque el operador eligió tipografía técnica: la sensación de archivo/índice se logra con filas, reglas y rótulos mono, no con serif. H aporta la materialidad mate y el «toque de bordes duros». G es el único lugar donde aparece el vidrio que pidió el operador, en dosis mínima.

**Guardrails anti-clash (lo que NO se combina):**

- **Un solo sistema de radios:** 0 px en paneles, columnas, header y sidebar; 2 px en tarjetas, controles, tags y overlays. Ningún radio mayor a 2 px. Nada de pills ni squircles.
- **Una sola paleta y un solo acento:** claro «Tormenta en el mar». El naranja de seguridad `#C2410C` es el único acento y sólo marca acciones destructivas. El azul petróleo `#0F4C5C` es enlaces y foco; los semánticos (error, éxito, aviso) son retroalimentación puntual, no decoración.
- **El vidrio no cambia la geometría:** un overlay de vidrio también tiene radio 2 px y borde de 1 px. El vidrio aporta profundidad, no redondez. Nunca en tarjetas, columnas, tablas, header, sidebar, inputs ni botones.
- **Una sola densidad:** compacta en todo (filas 28–32 px, base 14 px). Nada de espacios «zen» (J), bento con radios 16 px (M) ni neones (V).
- **Profundidad = borde + regla, no sombra:** sin sombras difusas en superficies; la única sombra es la de los overlays.
- **Un solo registro de bordes:** 1 px para divisores y tarjetas, 2 px para la regla superior de paneles primarios y para el borde inferior de botones primarios. Nada de bordes negros de 3 px (brutalismo crudo).

---

## 2. Personalidad y tono

- **El Sabio + toque minimalista:** la interfaz no adorna, no grita y no bromea. Explica lo justo, muestra el dato exacto y deja que la estructura haga el trabajo. Los rótulos son cortos y precisos; las acciones dicen el verbo concreto.
- **Implicancias:** cero emojis; cero frases motivacionales; cero signos de exclamación; nada de mayúsculas sostenidas en frases (las mayúsculas con tracking sólo se usan en rótulos de 1–3 palabras vía CSS).
- **Lo que no se negocia:** los errores dicen qué pasó y qué hacer; las acciones irreversibles se explican sin humor; el detalle técnico de `problem+json` no se oculta ni se disfraza.

---

## 3. Estructura: Laboratorio + paneles (concreto, sobre el layout 12)

«Paneles» no significa paneles flotantes que el usuario arrastra, sino **módulos rectangulares con encabezado propio, alineados a la grilla y con orden fijo**. El usuario no reordena paneles en v1 (ver micro-decisión M3).

**Tablero (member y lead).**
- Encabezado del tablero (panel a ancho completo): nombre del equipo, sprint activo con su fecha fin (o «Sprint temporal — sin fecha fin»), estado de refresco («Actualizado hace 12 s»), chip «Solo lectura» si aplica, y acción «Nueva tarjeta».
- Las 4 columnas son 4 **paneles de columna** de igual ancho, en orden fijo To-do → In Progress → Blocked → Completed. Cada uno: cabecera con rótulo en mono mayúscula + contador + LED de estado; cuerpo con scroll vertical propio; las tarjetas son bloques compactos (no tarjetas flotantes con sombra).
- La columna Blocked lleva trama diagonal sutil y la etiqueta «Bloqueada» en cada tarjeta bloqueada; no cambia de lugar ni se separa del flujo.

**Gestión del lead** (Sprints, Miembros, Categorías, Solicitudes). Cada sección es una página con composición de paneles en grilla asimétrica 8 + 4 columnas: panel primario (lista/tabla tipo ledger con reglas de 1 px) + panel de acción/contexto (formulario o detalle). El panel de acción pasa debajo en anchos menores a 1024 px. Los encabezados de panel pueden llevar rótulo numerado en mono (`01 / SPRINT ACTIVO`) como guiño de laboratorio, sin más ornamento.

**Consola admin** (header + sidebar propia de 224 px): paneles de Equipos, Cuentas, Categorías globales y Log de auditoría. El log es barra de filtros (panel) + tabla de resultados + detalle expandido antes→después en dos sub-paneles monoespaciados.

**Por qué sin reorganización libre:** persistir un layout editable suma estado en cliente, un modo de teclado paralelo al arrastre y pruebas que no estaban en la comprobación de v1; el valor para 4 paneles fijos es bajo. La modularidad se ve en la composición 8 + 4 y en encabezados de panel consistentes.

---

## 4. Materialidad: vidrio y luz + toques de bordes duros

La tensión se resuelve por capas: **el vidrio vive sólo en la capa overlay (10 %); todo lo demás es mate con bordes duros (1–2 px) y radio 0–2 px.**

| Elemento | ¿Vidrio? | Superficie | Borde | Radio | Sombra |
|----------|----------|------------|-------|-------|--------|
| Fondo de app / tablero | No | `#F4F6F9` | — | 0 | Ninguna |
| Header y sidebar | No | `#FFFFFF` | 1 px `#CBD5E1` (abajo / derecha) | 0 | Ninguna |
| Paneles de columna | No | `#EAEEF3` | 1 px `#CBD5E1` + regla superior 2 px `#1E293B` | 0 | Ninguna |
| Tarjetas dentro de columna | No | `#FFFFFF` | 1 px `#CBD5E1`; hover 1 px `#64748B` | 2 px | Ninguna |
| Paneles de gestión / consola | No | `#FFFFFF` | 1 px `#CBD5E1`; primarios con regla superior 2 px | 0 | Ninguna |
| Inputs, selects, botones | No | `#FFFFFF` / tinta | 1 px `#64748B`; primarios con borde inferior 2 px más oscuro | 2 px | Ninguna |
| Tags / chips | No | `#FFFFFF` o tinte semántico | 1 px | 2 px | Ninguna |
| **Diálogos modales y popovers** | **Sí** | `rgba(255,255,255,0.82)` + `backdrop-filter: blur(12px)` | 1 px `#64748B` + luz interior `inset 0 1px 0 rgba(255,255,255,0.7)` | 2 px | `0 12px 32px rgba(15,23,42,0.16)` |
| **Toasts** | **Sí** | igual que overlays | 1 px `#64748B` | 2 px | igual que overlays |
| **Banda de emulación** | **Sí** (petróleo) | `rgba(15,76,92,0.94)` + `backdrop-filter: blur(10px)` | 1 px `#0B3A47` abajo | 0 | Ninguna |

**Reglas del vidrio:**
- Si el navegador no soporta `backdrop-filter`, los overlays y la banda caen a fondo sólido (`#FFFFFF` y `#0F4C5C`): el texto debe pasar AA contra el fondo sólido, no sólo contra el translúcido.
- `@media (prefers-reduced-transparency: reduce)`: overlays y banda pasan a fondo sólido.
- La banda de emulación usa opacidad 0.94 para que el texto blanco mantenga contraste AA sobre el contenido que pasa por debajo.
- El vidrio no se usa para «decorar» el header, el tablero ni la consola. Nunca.

**Toques de bordes duros (H):**
- Regla superior de 2 px en tinta sobre paneles primarios y columnas.
- Botón primario: relleno sólido, borde inferior 2 px más oscuro, `:active` baja 1 px (`translateY(1px)`).
- LED de estado: cuadrado de 6 px, radio 0 (no círculo), siempre acompañado de texto.

---

## 5. Tipografía

**Familias**
- UI y cuerpo: `"IBM Plex Sans", "Segoe UI", system-ui, -apple-system, sans-serif`
- Datos, fechas, IDs, contadores, log, rótulos: `"IBM Plex Mono", "Cascadia Mono", Consolas, ui-monospace, monospace`

> **Nota de honestidad offline:** la maqueta no usa CDN ni archivos externos; si IBM Plex no está instalada en la máquina del operador, se verá con los fallbacks (Segoe UI / Cascadia Mono) y la misma escala. La app real puede autoalojar IBM Plex (licencia OFL). Ver micro-decisión M5.

**Escala y jerarquías (borrador)**

| Rol | Fuente | Peso | Tamaño / line-height | Notas |
|-----|--------|------|----------------------|-------|
| Título de página | Plex Sans | 600 | 32 / 1.15 | tracking −0.02em; login puede usar 40 |
| Título de sección / panel | Plex Sans | 600 | 20 / 1.2 | tracking −0.01em |
| Título de tarjeta | Plex Sans | 600 | 14 / 1.35 | — |
| Cuerpo / UI | Plex Sans | 400 | 14 / 1.45 | base de la app |
| Cuerpo secundario | Plex Sans | 400 | 14 / 1.45 | color `--ink-2` |
| Metadatos / fechas / contadores | Plex Mono | 400/500 | 12 / 1.4 | `font-variant-numeric: tabular-nums` |
| Rótulo de columna / etiqueta | Plex Mono | 500 | 11 / 1.3 | mayúsculas, `letter-spacing: 0.08em` |
| Texto de botón | Plex Sans | 600 | 14 / 1.2 | — |

- Escala estricta: **11 / 12 / 14 / 16 / 20 / 24 / 32 / 40**. Sin tamaños intermedios.
- Números tabulares en todo dato numérico (contadores, fechas, horas, IDs, log).
- Contraste de peso, no de tamaño gigante: la jerarquía se arma con 600 vs 400, color y reglas.
- Fechas y horas se muestran en hora nativa del usuario (según lo que entrega la API), con abreviatura de zona cuando el contexto lo pida (p. ej. en sprints y log).

---

## 6. Color (borrador para validar antes del `design-system.md`)

Regla 60-30-10: **60 %** fondo neutro frío; **30 %** superficies blancas y bordes; **10 %** acento de seguridad + azul petróleo + semánticos puntuales.

### 6.1 Tokens claros (v1)

| Token | Hex | Uso | Nota de contraste (borrador) |
|-------|-----|-----|------------------------------|
| `--bg` | `#F4F6F9` | Fondo de app y tablero (60 %) | — |
| `--surface` | `#FFFFFF` | Header, sidebar, paneles, tarjetas | — |
| `--surface-2` | `#EAEEF3` | Paneles de columna, cabeceras, pozos | — |
| `--border` | `#CBD5E1` | Divisores y bordes decorativos de panel | No se usa como único borde de control |
| `--border-strong` | `#64748B` | Borde de controles, tarjetas en hover, overlays | 4.8:1 sobre blanco |
| `--ink` | `#1E293B` | Títulos y texto principal | 14.6:1 sobre blanco; 13.4:1 sobre `--bg` |
| `--ink-2` | `#475569` | Texto secundario, metadatos | 7.0:1 sobre `--bg` |
| `--ink-disabled` | `#94A3B8` | Sólo controles deshabilitados y placeholders de icono | No usar para texto informativo |
| `--accent-danger` | `#C2410C` | **Sólo** acciones destructivas irreversibles (§6.3) | Texto blanco sobre él: 5.2:1 |
| `--accent-danger-hover` | `#9A3412` | Hover del botón destructivo | — |
| `--accent-danger-active` | `#7C2D12` | Active del botón destructivo | — |
| `--accent-danger-tint` | `#FDEDE6` | Fondo de aviso de confirmación destructiva | Texto `--ink` encima |
| `--accent-danger-border` | `#F2B8A0` | Borde del aviso destructivo (no texto) | — |
| `--link` | `#0F4C5C` | Enlaces de texto | 8.7:1 sobre `--bg` |
| `--link-hover` | `#0B3A47` | Hover de enlace | — |
| `--focus` | `#0F4C5C` | Anillo de foco: `outline: 2px solid` + `offset: 2px` | 8.7:1 sobre `--bg` |
| `--error` | `#B42318` | Texto e icono de error | 6.6:1 sobre blanco |
| `--error-bg` | `#FDECEA` | Fondo de mensaje de error | — |
| `--success` | `#14663C` | Texto e icono de éxito | 7.0:1 sobre blanco |
| `--success-bg` | `#E8F4EE` | Fondo de confirmación | — |
| `--warning` | `#7A5200` | Texto e icono de aviso no destructivo | 6.9:1 sobre blanco |
| `--warning-bg` | `#FCF4DC` | Fondo de aviso | — |
| `--emulation-bg` | `#0F4C5C` | Banda de emulación (fallback sólido) | Texto blanco: 8.7:1 |
| `--emulation-glass` | `rgba(15,76,92,0.94)` | Banda de emulación con blur | — |
| `--glass-bg` | `rgba(255,255,255,0.82)` | Overlays | Texto `--ink` encima |
| `--blocked-hatch` | líneas `rgba(30,41,59,0.08)` cada 6 px | Trama diagonal de la columna Blocked | Patrón de líneas, no degradado |
| `--highlight-bg` | `#E6F2F5` | Realce breve de tarjeta movida/guardada (§9) | Con borde `#0F4C5C` |

> Los ratios son cálculos de borrador; en 2b se miden con script sobre los pares reales y quedan como evidencia en el `design-system.md`.

### 6.2 Azul petróleo vs naranja: dos roles que no se mezclan

- **Azul petróleo `#0F4C5C`:** enlaces, foco, banda de emulación, realce de «actualizado». Es el color de «navegación y contexto».
- **Naranja de seguridad `#C2410C`:** exclusivamente acciones destructivas irreversibles y sus diálogos de confirmación. Es el color de «cuidado, esto no se deshace».
- Un mismo elemento no lleva los dos: el foco siempre es petróleo, incluso sobre un botón naranja (el offset de 2 px lo separa del relleno).

### 6.3 Acento de seguridad: lista exacta de acciones

| Acción | Quién / dónde | Endpoint (openapi.yaml) | Por qué es peligrosa |
|--------|---------------|--------------------------|----------------------|
| Dar de baja a un miembro del equipo | Lead · Miembros | `DELETE /teams/{teamId}/members/{userId}` | Quita el acceso al equipo; la persona deja de ver y editar |
| Cerrar un sprint | Lead · Sprints | `POST /teams/{teamId}/sprints/{sprintId}/close` | Cierre irreversible en v1; dispara el arrastre al siguiente sprint |
| Revocar lead de un equipo | Admin · Equipos | `DELETE /admin/teams/{teamId}/leads/{userId}` | Quita la membresía de lead (409 si es el último) |
| Desactivar una cuenta | Admin · Cuentas | `PATCH /admin/users/{userId}` con `isActive=false` | Revoca sesiones y bloquea el acceso; la cuenta no se borra |
| Resetear la contraseña de una cuenta | Admin · Cuentas | `POST /admin/users/{userId}/password-reset` | Cambia la credencial y revoca las sesiones de la persona |

**Cómo se ve el acento de seguridad:** botón relleno `#C2410C` con texto blanco e icono + etiqueta con el verbo concreto («Dar de baja», «Cerrar sprint», «Desactivar cuenta», «Resetear contraseña», «Revocar lead»). El diálogo de confirmación (overlay de vidrio) lleva borde izquierdo de 3 px `--accent-danger`, icono de alerta, texto de consecuencias y dos botones: **Cancelar** (secundario, foco inicial) y el botón destructivo con el verbo concreto. Nunca «OK» ni «Aceptar». `Esc` cancela.

**Qué NO usa el acento de seguridad (y por qué):**
- **Bloquear una tarjeta:** es un paso frecuente y reversible del flujo normal; si fuera naranja, el color perdería significado. Ver §6.4.
- **Emulación (iniciar, banda, salir):** no destruye datos; es un contexto de solo lectura. La banda va en azul petróleo. Ver §6.4.
- **Revocar invitación pendiente** (`DELETE /teams/{teamId}/invitations/{invitationId}`): invalida el enlace de un solo uso, pero no quita accesos ni datos y se recrea en segundos → botón secundario estándar con confirmación breve. *Si el operador prefiere incluirlo, es la micro-decisión M1.*
- **Rechazar solicitud de categoría**, **desactivar una categoría global en el equipo** (`DELETE /teams/{teamId}/global-categories/{categoryId}`, reversible con `PUT`), **desactivar una categoría global** (el admin nunca borra, sólo desactiva): acciones neutras, botón secundario estándar.
- **Descartar cambios de un formulario**, **cerrar sesión**: no mutan datos del servidor.
- **Errores** (`--error #B42318`) y **avisos no destructivos** (`--warning #7A5200`, p. ej. «Se cerrará automáticamente el 20/12 a las 23:59 (hora del equipo)» o «Sprint temporal sin fecha fin»): son retroalimentación, no botones. El autocierre del sistema no tiene botón.

### 6.4 Bloqueo y emulación sin naranja (señales que no dependen del color)

- **Blocked:** columna fija entre In Progress y Completed; fondo con trama diagonal de líneas grises (`--blocked-hatch`); etiqueta «Bloqueada» con icono de candado y borde 1 px tinta; en el detalle, tag «Bloqueada» + motivo + «Vuelve a {columna de origen} al desbloquearse». El botón «Bloquear…» es secundario estándar; al pulsarlo, el campo de motivo obligatorio se abre en línea (en la tarjeta/columna), sin modal que tape el tablero.
- **Emulación:** banda fija en el tope (encima del header), petróleo translúcido con blur, icono de ojo + texto «Emulando a {nombre} — solo lectura» + botón «Salir de emulación». Es el único control interactivo de la pantalla; los controles de escritura no se muestran (no sólo deshabilitados). Chip estático «Solo lectura» junto al título del tablero. La banda usa `role="status"`.

### 6.5 Modo oscuro: previsto, fuera de v1 y fuera de la maqueta

No hay conmutador ni respuesta a `prefers-color-scheme` en v1; la maqueta y la app v1 se ven siempre claras. La arquitectura de tokens queda semántica para agregarlo después como `[data-theme="dark"]`.

Tokens previstos (borrador, a validar en v1.x; **no se usan en v1**):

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

## 7. Marca

- **Nombre visible:** «Tablero» (cabecera, pestaña, login) y «Tablero de tareas» como nombre completo en login e invitación. Sin logotipo, sin mascota, sin nombre inventado.
- **Wordmark:** sólo texto «Tablero» en Plex Sans 600, 16 px, `--ink`; a su izquierda, opcionalmente un favicon geométrico mínimo (cuadrícula de 2×2 cuadrados de 6 px, uno relleno en petróleo, radio 0), que se usa también como favicon.
- **Invitación:** manda el equipo: título «Invitación a {equipo}», con «Tablero de tareas» como firma discreta al pie.
- **Marca futura:** el operador anunció una marca sencilla a futuro. Se reserva el lugar del wordmark en el header (izquierda, ancho flexible); cuando exista, se reemplaza wordmark + favicon sin tocar layout ni componentes.
- **Prohibido:** nombres de fantasía, mascotas, claims, «by …».

---

## 8. Layout, densidad y evolución a responsive

### 8.1 Shell (opción 12 → 1 confirmada)

- **Header (48 px de alto, fijo):** `[Tablero]` · `[Selector de equipo ▾]` · navegación según rol · `[estado de refresco]` · `[menú de usuario]`.
  - Selector de equipo: muestra el equipo actual y el rol en él («Ventas · Lead»); desplegable de vidrio con todos los equipos del usuario y su rol en cada uno. Si el usuario pertenece a un solo equipo, igual se muestra (sin flecha de desplegable). Al cambiar de equipo se recarga el contexto y la navegación cambia según el rol en el equipo elegido.
  - Navegación member: Tablero · Solicitudes.
  - Navegación lead: Tablero · Sprints · Miembros · Categorías · Solicitudes.
  - Menú de usuario: email, «Cerrar sesión».
  - Estado de refresco: LED cuadrado + texto mono «Actualizado hace 12 s»; si falla una actualización: LED ámbar + «Sin conexión. Último dato: hace 1 min.» + «Reintentar».
- **Admin:** mismo header sin selector de equipo (reemplazado por el rótulo «Administración»); sidebar izquierda de 224 px con Equipos · Cuentas · Categorías globales · Log de auditoría; contenido a la derecha en paneles. El admin no ve el tablero salvo emulando.
- **Emulación:** banda de 36–40 px en el tope, encima del header; el resto de la pantalla es el tablero del equipo del emulado, en solo lectura.
- **Login e invitación:** página centrada de una columna, ancho máximo 400 px, panel blanco con borde 1 px y regla superior 2 px; sin decoración de fondo («El Sabio minimalista»). La invitación muestra: equipo, email invitado, estado y si el email ya tiene cuenta (crear contraseña o iniciar sesión para unirse), y el aviso de que el enlace es de un solo uso.

### 8.2 Densidad y grilla (desktop-first compacto)

- Grilla de 12 columnas, gap 16 px, padding de página 16–24 px; ancho fluido sin `max-width` en el tablero; en gestión y consola el contenido usa el ancho disponible.
- Tablero: 4 columnas `minmax(280px, 1fr)` con gap de 12 px. En ≥ 1280 px entran las 4; si no entran, scroll horizontal del tablero (no de la página). Scroll vertical dentro de cada columna.
- Filas de lista/tabla: 28–32 px. Tarjetas: padding 8–12 px, radio 2 px. Controles: 28 px (compacto) o 32 px (primario); header 48 px; sidebar 224 px.
- Objetivo v1: **≥ 1280 px**. Usable desde 768 px (tablet: 2 columnas visibles + scroll horizontal). Móvil no optimizado en v1.
- Espaciado: base 4 px; escala 4 / 8 / 12 / 16 / 24 / 32 / 48.

### 8.3 Reglas estructurales para migrar por etapas al responsive completo (punto 4)

Se dejan escritas ahora para que la migración futura no obligue a reescribir componentes:
1. **Sin anchos fijos en contenedores:** grid/flex con `minmax()` y `clamp()`; los únicos valores fijos son tokens (`--header-h`, `--sidebar-w`, `--col-min`).
2. **Tablero con scroll horizontal:** `display: grid; grid-auto-flow: column; grid-auto-columns: minmax(280px, 1fr); overflow-x: auto; overscroll-behavior-x: contain; scroll-snap-type: x proximity`. En móvil, la misma grilla se convertirá en una columna + pestañas de estado, reutilizando el componente de tarjeta.
3. **Navegación como lista semántica de enlaces** con `data-*`; puede colapsar a un menú sin cambiar el DOM.
4. **Filas de tabla/listas** marcadas como grid con `data-label` para poder apilarse en columna en pantallas chicas.
5. **Sin acciones sólo-hover:** toda acción está en un control visible o en un menú accesible por teclado (eso también la vuelve usable en táctil después).
6. **Tokens de breakpoint documentados** (`--bp-sm: 640px`, `--bp-md: 768px`, `--bp-lg: 1024px`, `--bp-xl: 1280px`) y áreas táctiles que suben a 44 px por media query en tablet/móvil, no por cambio de markup.

---

## 9. Movimiento: sutil con propósito (opción 10 → 2)

- **Tokens:** `--dur-fast: 120ms` (hover, focus, active), `--dur-emphasis: 200ms` (realce, overlays, banda), `--ease-out: cubic-bezier(0.16, 1, 0.3, 1)`. Sin rebotes ni curvas elásticas.
- **Único movimiento permitido:**
  - Transición de color/borde en hover/focus/active (120 ms) y `translateY(1px)` en `:active` de botones.
  - Aparición de overlays: opacidad 0→1 y 4 px de desplazamiento vertical (200 ms).
  - **Realce de cambio:** la tarjeta que se movió o se guardó toma fondo `--highlight-bg` y borde petróleo 200 ms al entrar, permanece 1.4 s y sale en 200 ms; sin desplazamiento ni escalado. Es la ayuda visual para encontrar el cambio tras el polling o una acción.
  - **Banda de emulación:** entra con opacidad + 4 px de desplazamiento (200 ms) y permanece fija.
- **Prohibido:** animaciones de entrada de página, parallax, pulsos, rebotes, contadores animados, skeletons con shimmer, spinners genéricos permanentes, transiciones de layout.
- **Carga:** bloques skeleton estáticos (rectángulos `--surface-2`, radio 2 px, sin brillo) + texto «Cargando…». Botón en curso: texto «Guardando…», `disabled`, `aria-busy="true"`.
- **`prefers-reduced-motion: reduce`:** duraciones a 0 y sin desplazamientos; el realce de cambio no se anima (el indicador principal sigue siendo el texto «Actualizado hace N s»).

---

## 10. Microcopy: formal y neutro (opción 11 → 2)

**Reglas**
- Trato formal e impersonal; sin voseo ni tuteo. Imperativos en usted sólo cuando hacen falta («Revise la conexión», «Intente nuevamente»), preferentemente formas impersonales («No fue posible…», «Se requiere…»).
- Botones: verbo en infinitivo o sustantivo concreto («Guardar», «Cancelar», «Dar de baja», «Cerrar sprint», «Nueva tarjeta»). Nunca «OK», «Aceptar», «Enviar» a secas.
- Sentence case en todo; mayúsculas sólo en rótulos cortos vía CSS.
- Sin signos de exclamación, sin emojis, sin humor en errores ni en acciones destructivas.
- **Errores:** qué pasó + qué hacer. El `problem+json` se traduce a una frase humana; el detalle técnico (`code`, `detail`) se conserva en una línea secundaria monoespaciada («Detalle: …»), expandible si es largo, nunca oculto del todo.
- **Acciones destructivas:** dicen la consecuencia exacta, sin adornos. El botón de confirmación repite el verbo y el objeto.
- **Vacíos:** dicen qué no hay y cuál es el siguiente paso; nunca «No hay datos».

**Ejemplos (copy de referencia para la maqueta y la app)**

| Situación | Copy |
|-----------|------|
| Vacío · tablero member | «Aún no hay tarjetas en este sprint.» · acción: «Nueva tarjeta» |
| Vacío · tablero lead | «El equipo aún no tiene tarjetas en este sprint.» · acción: «Nueva tarjeta» |
| Vacío · columna | «Sin tarjetas en esta columna.» |
| Vacío · solicitudes (member) | «No ha enviado solicitudes de categoría.» · acción: «Solicitar categoría» |
| Vacío · bandeja (lead) | «No hay solicitudes pendientes.» |
| Vacío · log con filtros | «No hay registros para los filtros seleccionados.» · acción: «Limpiar filtros» |
| Cargando | «Cargando el tablero…» · «Cargando solicitudes…» · «Guardando…» |
| Error de carga / red | «No fue posible cargar el tablero. Revise la conexión e intente nuevamente.» · «Reintentar» · Detalle: `problem+json` |
| Error de guardado | «No fue posible guardar los cambios. Intente nuevamente.» |
| Error de validación (bloqueo) | «Se requiere un motivo para bloquear la tarjeta.» |
| Error de validación (título) | «El título es obligatorio y admite hasta 120 caracteres.» |
| Conflicto (categoría repetida) | «Ya existe una categoría con ese nombre en el equipo.» |
| Sesión vencida | «La sesión expiró. Inicie sesión nuevamente.» · acción: «Iniciar sesión» |
| Login fallido | «El correo o la contraseña no son correctos.» |
| Invitación inválida o usada | «La invitación no es válida o ya fue utilizada.» · acción: «Ir al inicio de sesión» |
| Emulación · acción bloqueada | «Esta acción no está disponible durante la emulación. La emulación es de solo lectura.» |
| Emulación · banda | «Emulando a {nombre} — solo lectura» · acción: «Salir de emulación» |
| Polling normal | «Actualizado hace 12 s» |
| Polling caído | «Sin conexión. Último dato: hace 1 min.» · acción: «Reintentar» |
| Confirmar baja de miembro | «¿Dar de baja a {nombre} del equipo? La persona pierde el acceso a este equipo. Su cuenta sigue existiendo.» · «Cancelar» / «Dar de baja a {nombre}» |
| Confirmar cierre de sprint | «¿Cerrar el sprint {nombre}? El cierre no se puede deshacer. Lo completado queda en el historial del sprint; lo no completado pasa al sprint siguiente o a un sprint temporal sin fecha de fin.» · «Cancelar» / «Cerrar sprint» |
| Confirmar desactivar cuenta | «¿Desactivar la cuenta de {email}? No podrá iniciar sesión y se cerrarán sus sesiones. La cuenta no se borra y su trabajo permanece.» · «Cancelar» / «Desactivar cuenta» |
| Confirmar reset de contraseña | «¿Resetear la contraseña de {email}? Se cerrarán todas sus sesiones.» · «Cancelar» / «Resetear contraseña» |
| Éxito · tarjeta | «Cambios guardados.» |
| Éxito · invitación | «Invitación creada. El enlace es de un solo uso y vence el {fecha}.» · acción: «Copiar enlace» |
| Aviso · sprint temporal | «Sprint temporal sin fecha fin. El cierre automático no se aplicará hasta que se fije una fecha.» |

---

## 11. Iconografía e ilustración (opción 9 → 1)

- **Set propio** de SVG inline (`<symbol>` en un sprite) sobre grilla de 24×24, trazo 1.5 px, `currentColor`, terminaciones redondeadas; tamaños de uso 16 y 20 px; caja de 6 px para LEDs.
- **Lista inicial:** candado (bloqueo), flecha de movimiento, más, lápiz (editar), copiar, check, x, triángulo de alerta, reloj, chevron, ojo (emulación), salir, menú, buscar, actualizar.
- **Siempre con nombre accesible:** icono decorativo `aria-hidden="true"` junto a texto visible, o botón con `aria-label` + `title`. Nunca un icono solo sin nombre.
- **Sin ilustraciones:** los estados vacíos y de error usan tipografía + regla fina; como máximo una figura geométrica mínima de 1.5 px (cuadrado con retícula o cruz de registro de 24 px) en `--border-strong`.
- **Cero emojis** en la interfaz; también en títulos de documento y en la maqueta.

---

## 12. Bordes, radios, sombras y espaciado (resumen)

| Elemento | Radio | Borde | Sombra |
|----------|-------|-------|--------|
| Paneles, columnas, header, sidebar | 0 | 1 px `--border`; primarios con regla superior 2 px `--ink` | Ninguna |
| Tarjetas | 2 px | 1 px `--border`; hover `--border-strong` | Ninguna |
| Inputs, selects, textarea | 2 px | 1 px `--border-strong`; foco con outline 2 px `--focus` | Ninguna |
| Botones | 2 px | 1 px `--border-strong` (secundario); primario con borde inferior 2 px | Ninguna |
| Tags / chips | 2 px | 1 px | Ninguna |
| Overlays y toasts | 2 px | 1 px `--border-strong` | `0 12px 32px rgba(15,23,42,0.16)` |
| LED de estado | 0 | — | Ninguna |

- Espaciado: base 4 px; 4 / 8 / 12 / 16 / 24 / 32 / 48. Sin valores arbitrarios.
- Foco: `outline: 2px solid var(--focus); outline-offset: 2px` en todo control interactivo; nunca `outline: none`.

---

## 13. Accesibilidad (compromisos de la maqueta y de la app)

- **Contraste:** AA (4.5:1 texto normal, 3:1 texto grande y elementos de UI); el foco petróleo 8.7:1; los ratios se miden en 2b con un script y se anotan.
- **Teclado:** enlace «Saltar al contenido»; orden de tabulación lógico; acordeón de detalle de tarjeta operado por teclado; diálogos con foco atrapado, `Esc` cierra y el foco vuelve al disparador; menús (selector de equipo, menú de usuario) con flechas, Inicio/Fin, `Esc`.
- **Formularios:** etiqueta visible siempre (no sólo placeholder); errores asociados con `aria-describedby` y resumen al enviar; campo obligatorio marcado en texto («obligatorio»), no sólo con asterisco de color.
- **No sólo color:** bloqueo = trama + icono + etiqueta; emulación = banda + icono de ojo + texto «Solo lectura»; LED siempre con texto; errores con icono + texto; foco con anillo visible.
- **Regiones vivas:** `aria-live="polite"` para el estado de refresco y los toasts; `aria-live="assertive"` para errores de envío; la banda de emulación es `role="status"`. El polling de 30 s no debe reanunciar si no hubo cambios.
- **Movimiento y transparencia:** `prefers-reduced-motion` y `prefers-reduced-transparency` respetados.
- **Idioma:** `<html lang="es">`; fechas en hora nativa; en tablas (log, miembros), `<th scope>` y caption.
- **Emulación:** el HTML no contiene controles de escritura (no se ocultan con CSS); el foco no puede llegar a acciones inexistentes; «Salir de emulación» es el primer control después del enlace de salto.

---

## 14. Prohibiciones anti-slop (manifiesto de esta dirección)

- [ ] **Nada de vidrio/blur** en tarjetas, columnas, tablas, header, sidebar, inputs ni botones. Sólo overlays, toasts y banda de emulación.
- [ ] **Sin degradados decorativos** ni el clásico púrpura→azul. El único patrón permitido es la trama diagonal de Blocked (líneas, no degradado).
- [ ] **Sin emojis** en UI, microcopy, títulos ni documentación de pantalla.
- [ ] **Sin ilustraciones genéricas**, mascotas, personajes, fotos de stock ni iconos Material sin personalizar.
- [ ] **Sin Inter ni Roboto** como fuente principal; sin serif decorativa; sin manuscritas.
- [ ] **Sin radios mayores a 2 px**: nada de pills, squircles ni 8/16/24 px; sin sombras suaves en superficies.
- [ ] **Sin naranja de seguridad `#C2410C` fuera de las 5 acciones destructivas** (ni en bloqueo, ni emulación, ni enlaces, ni foco, ni decoración, ni gráficos).
- [ ] **Sin color como único portador de significado.**
- [ ] **Sin animaciones decorativas**: rebotes, pulsos infinitos, shimmer, parallax, contadores animados, spinners genéricos permanentes, transiciones de página.
- [ ] **Sin «No hay datos», «Algo salió mal», «Oops»** ni vacíos/errores mudos.
- [ ] **Sin modo oscuro ni conmutador** en v1 ni en la maqueta.
- [ ] **Sin bento de tarjetas repetidas con sombra** ni hero centrado; sin reorganización libre de paneles en v1.
- [ ] **Sin arrastre como único camino** para mover tarjetas (ver M4).
- [ ] **Sin datos inventados**: lo que no está en `openapi.yaml` o en la checklist de v1 no se muestra (nada de métricas, prioridad, fechas límite por tarjeta, comentarios, adjuntos, notificaciones).

---

## 15. Micro-decisiones a confirmar (5)

| # | Tema | Recomendación | Qué cambia si el operador la corrige |
|---|------|---------------|--------------------------------------|
| **M1** | **Acento de seguridad: tono y alcance** | `#C2410C` (naranja de seguridad) sólo para las 5 acciones de §6.3; bloqueo, emulación y «revocar invitación» quedan fuera | Cambiar el hex (p. ej. un rojo `#B42318` o un ámbar `#B45309`) cambia `--accent-danger*` y los pares de contraste; sumar «revocar invitación pendiente» o quitar alguna acción cambia la lista de botones que usan el acento |
| **M2** | **Bloqueo y emulación sin naranja** | Bloqueo = trama + icono de candado + etiqueta «Bloqueada» + columna fija; emulación = banda azul petróleo `#0F4C5C` + icono de ojo + «solo lectura» | Si se pinta el bloqueo o la emulación con el acento de seguridad, el naranja deja de significar «destructivo»: habría que dar a las acciones destructivas otra señal (borde, patrón o confirmación reforzada) y revisar contraste de la banda |
| **M3** | **Paneles fijos o reorganizables** | Orden fijo en v1 (paneles modulares en grilla 8 + 4, sin arrastrar ni redimensionar); reorganización libre queda para v1.x | Reorganización libre agrega persistencia de layout, controles de teclado equivalentes al arrastre, estados de guardado y pruebas; es viable pero suma alcance a P-14/P-15/P-16 |
| **M4** | **Cómo se mueven las tarjetas** | Botones «Mover a…» como camino principal (teclado y lector de pantalla) + arrastrar con mouse como atajo; bloquear abre el motivo en línea (no en modal); desbloquear devuelve a la columna de origen | Sólo botones (sin arrastre) simplifica y es más predecible; arrastre como camino principal exige igual un camino accesible y complica el pedido de motivo: no lo recomiendo |
| **M5** | **Tipografía en la maqueta (offline)** | Pilas fallback: IBM Plex si está instalada; si no, Segoe UI (texto) y Cascadia Mono (datos) con la misma escala y tracking; la app real autoaloja IBM Plex (OFL) | Si el operador quiere ver IBM Plex exacta ya en la maqueta, evalúo incluir los `.woff2` locales en `docs/design/v1/fuentes/` (sin CDN) y confirmo antes de 2b; la alternativa es una pila sólo de sistema para que maqueta y app se vean iguales |

**Además, para validar el color (borrador de §6.1):** confirmar el fondo `#F4F6F9` + superficies `#FFFFFF`, la tinta `#1E293B`, el azul petróleo `#0F4C5C` (enlaces, foco, emulación) y el naranja `#C2410C` (sólo acciones destructivas). Cualquier cambio de hex se aplica antes del `design-system.md` y de la maqueta.

---

## 16. Qué sigue (fase 2b, tras la confirmación del operador)

1. `docs/design/v1/design-system.md` final: tokens definitivos, componentes con todos sus estados (normal, hover, focus, disabled, cargando, vacío, error, borde), copy exacto de estados, prohibiciones, referencias visuales.
2. Maqueta estática en `docs/design/v1/`: `index.html` (índice de pantallas), HTML/CSS/JS básico sin frameworks, sin build, sin red, con datos falsos realistas en español; pantallas: login, invitación `/invite/{token}`, shell con selector de equipo, tablero member, tablero lead, detalle de tarjeta con tag de bloqueo, gestión del lead (sprints, miembros, categorías, solicitudes), consola admin (equipos, cuentas, globales, log) y emulación de solo lectura con banda; estados vacío, carga, error `problem+json` y solo lectura; teclado, etiquetas y contraste.
3. `README.md` de cómo abrir la maqueta, y revisión del operador; los ajustes se versionan en `docs/design/v1.x/` según la compuerta de UI de `docs/PLAN.md`.
