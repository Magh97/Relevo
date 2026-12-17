# Maqueta estática v1 — Tablero de tareas por estado

Maqueta navegable de la UI de v1, hecha con HTML, CSS y JS básico (sin frameworks, sin npm, sin build, sin CDNs externos). Datos falsos realistas en español. La dirección visual está en `design-system.md`, los supuestos confirmados en `SUPUESTOS.md` y las respuestas del operador en `CUESTIONARIO.md`.

## Cómo abrirla

1. Doble clic en `index.html` (se abre en el navegador con `file://`, sin servidor y sin red).
2. Desde el índice se llega a todas las pantallas. Los enlaces del header, la sidebar y las bandas funcionan entre páginas.
3. Los estilos están en `assets/tokens.css`, `assets/base.css` y `assets/components.css`; los iconos SVG propios en `assets/icons.js` (sprite inline) y la interacción en `assets/app.js`.
4. Si IBM Plex no está instalada en la máquina, se ven los fallbacks (Segoe UI / Cascadia Mono) con la misma escala y tracking (decisión M5).

## Mapa pantalla ↔ archivo ↔ estados

| Pantalla | Archivo | Estados / notas |
|----------|---------|-----------------|
| Índice de pantallas | `index.html` | Enlaces a todas las vistas y documentos |
| Login | `login.html` | Formulario; al enviar muestra carga («Ingresando…», controles deshabilitados) y luego error de credenciales con `problem+json` traducido |
| Invitación pública | `invite.html` | Tabs: crear contraseña (cuenta nueva), iniciar sesión para unirse (cuenta existente), enlace inválido o usado. Encabezada por «Ventas» |
| Tablero · member (Soporte) | `board-member.html` | Sólo tarjetas de Valeria Méndez; columna To-do vacía; «Mover a…» + arrastre; bloqueo con motivo en línea; desbloquear a columna de origen; detalle con tag «Bloqueada» + motivo + columna de origen; editar; nueva tarjeta; `aria-label` y teclado |
| Tablero · lead (Ventas) | `board-lead.html` | Todas las tarjetas del equipo (7); sprint activo + fecha fin; próximo sprint; reasignar responsable; resto de acciones igual que member |
| Solicitudes · member | `member-requests.html` | Formulario nombre + motivo opcional; tabla propia con Pendiente / Aprobada / Rechazada |
| Sprints · lead | `lead-sprints.html` | Sprint activo + cierre destructivo con confirmación; tabs con/sin sprint programado (formulario crear/programar y aviso 409); histórico cerrado solo lectura (enlaza a `states.html#sprint-cerrado`) |
| Miembros · lead | `lead-members.html` | Filas con rol; dar de baja destructivo con confirmación; invitar; invitación pendiente con enlace de un solo uso, expiración, copiar y revocar |
| Categorías · lead | `lead-categories.html` | Propias (renombrar, activar/desactivar); globales con opt-in; nueva categoría; nunca «borrar» |
| Solicitudes · lead | `lead-requests.html` | Bandeja con Informes y Importaciones pendientes (aprobar/rechazar), Cobranzas aprobada, Viajes rechazada; estado vacío en `states.html#vacio-bandeja` |
| Admin · Equipos | `admin-teams.html` | Lista con zona horaria IANA; crear equipo con lead inicial; asignar lead; revocar lead destructivo con confirmación |
| Admin · Cuentas | `admin-users.html` | Crear cuenta; activas/inactivas; desactivar destructivo; resetear contraseña destructivo; reactivar (neutro) |
| Admin · Categorías globales | `admin-categories.html` | Catálogo global: renombrar, activar/desactivar; crear; nunca borrar |
| Admin · Log de auditoría | `admin-audit.html` | Filtros; tabla paginada; «Ver detalle» despliega el antes→después en dos sub-paneles mono; vacío en `states.html#vacio-log` |
| Admin · Emulación | `admin-emulate.html` | Elige member o lead y «Iniciar emulación» lleva a la vista emulada; aviso de solo lectura |
| Emulación · member | `emulated.html` | Banda petróleo fija «Emulando a Diego Salas — solo lectura» + «Salir de emulación» (vuelve a `admin-emulate.html`); tablero de Diego (Ventas) sin ningún control de escritura, tarjetas sin `draggable`, `data-board-readonly` |
| Emulación · lead | `emulated-lead.html` | Banda «Emulando a Valeria Méndez — solo lectura»; tablero completo de Ventas en solo lectura, incluida la tarjeta bloqueada con tag, motivo y columna de origen visibles; sin controles |
| Estados del sistema | `states.html` | Vacío de tablero, columna vacía, skeleton estático, errores 401/403/409/422 y red con detalle `problem+json`, solo lectura por emulación, `#sprint-cerrado`, `#sprint-temporal` con formulario «Fijar fecha de fin», polling normal y sin conexión, bandeja vacía, log vacío, login con error y en carga |

## Qué es maqueta y qué queda para la app real (P-13 a P-16)

**La maqueta es** una referencia visual e interactiva estática: define tokens, componentes, copy exacto, estados y flujos con datos falsos. Sirve para que el operador valide la dirección antes de implementar.

**No es la app.** Todo el estado vive en el DOM de la página y se pierde al recargar; no hay API, autenticación, persistencia, polling real a 30 s (sólo el texto del contador avanza), enrutamiento ni validaciones de servidor. Las acciones que en la API dependen de reglas (409 del último lead, 409 de sprint programado, 409 de nombre repetido, 403 de emulación, 401 de sesión) están representadas por copy y estados de ejemplo, no por lógica real.

**Queda para `dev` en `web/**` (React 19, P-13 a P-16):** implementar las pantallas con los componentes reales, consumir `docs/openapi.yaml`, manejar sesión con cookie httpOnly, polling cada 30 s, permisos por `(usuario, equipo, rol)`, validaciones y errores reales de `problem+json`, foco atrapado/gestión de foco en diálogos, y autoalojar IBM Plex Sans + IBM Plex Mono (OFL).

## Decisiones y supuestos aplicados

- Composición A–Z: `[A + Q]` macro-layout 60 % + `[T + H]` componentes 30 % + `[G]` overlay 10 %; claro «Tormenta en el mar», tipografía técnica IBM Plex con fallbacks; marca genérica «Tablero» / «Tablero de tareas».
- Acento naranja `#C2410C` **sólo** en las 5 acciones destructivas: dar de baja miembro, cerrar sprint, revocar lead, desactivar cuenta, resetear contraseña. Siempre con diálogo de confirmación con consecuencia exacta y foco inicial en «Cancelar».
- Bloqueo: trama diagonal + candado + etiqueta «Bloqueada» + columna fija; el motivo se pide en línea (obligatorio) y el detalle muestra motivo y columna de origen. Sin naranja.
- Emulación: banda pétreo translúcida fija arriba, icono de ojo + texto, chip «Solo lectura» y ausencia total de controles de escritura; «Salir de emulación» es la única acción y vuelve a la consola.
- Paneles de orden fijo (sin reorganización libre). «Mover a…» es el camino principal; arrastrar con mouse es atajo (no funciona en táctil en la maqueta). El detalle de tarjeta, editar, reasignar, nueva tarjeta y confirmación destructiva son diálogos de vidrio; el motivo de bloqueo es en línea.
- Microcopy formal y neutro, sin voseo/tuteo ni emojis. Fechas en formato `dd/mm/aaaa` con `ART` en los ejemplos; «hora nativa» en la app real.

## Desviaciones y cosas a saber al abrirla

- **Login simulado:** cualquier correo/contraseña muestra la carga y luego el error de credenciales; no hay forma de «entrar» desde el formulario. Navegue desde `index.html` o desde los enlaces del pie.
- **Acciones simuladas con toast:** «Editar fechas», «Renombrar», «Aplicar filtros», «Limpiar filtros», «Siguiente» y los formularios de alta (invitar, crear equipo/cuenta/categoría, asignar lead, programar sprint, fijar fecha fin, pedir categoría) sólo muestran el toast de confirmación; no crean ni modifican filas.
- **Enlace de invitación falso:** `https://tablero.ejemplo.test/invite/8f3c2a9d1e4b`; «Copiar enlace» intenta el portapapeles y tiene fallback.
- **Arrastrar y soltar** funciona sólo con mouse (atajo); todo lo que mueve o bloquea se puede hacer con los botones.
- **Detalles en solo lectura:** en `emulated.html` y `emulated-lead.html` las tarjetas no tienen botones ni diálogo; la descripción y el bloqueo se muestran directamente en la tarjeta.
- **Sin JavaScript:** las variantes que arrancan con `hidden` (tabs de invitación/sprints, filas de detalle del log, diálogos) no se ven; el resto del contenido estático sí.
- **Emulación:** las filas de `admin-emulate.html` son las dos vistas de ejemplo (Diego Salas member y Valeria Méndez lead, ambos en Ventas); no se listan todas las cuentas.
- **No probado en navegador:** esta sesión no tuvo shell ni navegador disponibles, así que el CSS y el JS se escribieron a mano sin prueba en vivo; si algo no responde al abrirla, revisar la consola del navegador (archivos `assets/app.js` e `assets/icons.js`).
- **Modo oscuro:** no se incluye (fuera de v1); los tokens futuros están documentados en `design-system.md` §6.5.
