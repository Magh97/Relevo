# Maqueta estática v1.3 — Relevo · Tablero de equipo

Maqueta navegable de la UI de v1 con la **marca Relevo aplicada** (D-35; decisiones Q1–Q8 en `docs/ACLARACIONES.md` §9 y `docs/brand/CONCEPTOS.md`) para revisión visual. Incluye las correcciones de la ronda **C-03** de v1.2: **D-33** (lead principal + sucesor en preparación) y **D-34** (combobox autocompletado), más la sincronización del fix responsive de la sidebar admin en `md`. HTML, CSS y JS básico, sin frameworks, sin npm, sin build y sin CDs externos. Datos falsos realistas en español.

Esta carpeta es una copia recursiva de `docs/design/v1.2/` (28 archivos; `v1`–`v1.2` quedan como historial congelado con el nombre genérico «Tablero») con los cambios de marca listados en `NOTAS.md`: título `Relevo — Tablero de equipo`, wordmark «Relevo» en headers/login/invitación/admin/emulado, línea de marca en login e invitación, favicon/isotipo enlazado y tagline A como pie opcional en el pie de login e invitación. «Tablero» se conserva como sección, navegación y título del board. Tokens, layout, pantallas y JS no cambiaron. La dirección visual es la misma: ver `design-system.md`, los supuestos en `SUPUESTOS.md` y el cuestionario en `CUESTIONARIO.md` (documentos históricos de la ronda v1). Índice de versiones: `../README.md`.

## Cómo abrirla

1. Doble clic en `index.html` (se abre con `file://`, sin servidor y sin red).
2. Desde el índice se llega a todas las pantallas; los enlaces del header, la sidebar y las bandas funcionan entre páginas.
3. Assets en `assets/`: `tokens.css`, `base.css`, `components.css` (incluye `.combo`), `icons.js` (sprite SVG propio) y `app.js` (interacciones + combobox en `initComboboxes`).
4. Si IBM Plex no está instalada se ven los fallbacks (Segoe UI / Cascadia Mono) con la misma escala y tracking (M5).

## Mapa pantalla ↔ archivo ↔ estados

| Pantalla | Archivo | Estados / notas v1.3 |
|----------|---------|----------------------|
| Índice de pantallas | `index.html` | Enlaces a todas las vistas y documentos (incluye `NOTAS.md`) |
| Login | `login.html` | Formulario; al enviar muestra carga («Ingresando…») y luego error de credenciales con `problem+json` traducido |
| Invitación pública | `invite.html` | Tabs: crear contraseña (cuenta nueva), iniciar sesión para unirse (cuenta existente), enlace inválido o usado. Encabezada por «Ventas» |
| Tablero · member (Soporte) | `board-member.html` | Sólo tarjetas de Valeria Méndez; To-do vacía; «Mover a…» + arrastre; bloqueo con motivo en línea; desbloquear a origen; detalle con tag «Bloqueada» + motivo + columna de origen; editar; nueva tarjeta. Combobox de equipo en header y de categoría en diálogos |
| Tablero · lead (Ventas) | `board-lead.html` | Todas las tarjetas del equipo (7); sprint activo + fecha fin; próximo sprint; reasignar responsable; resto de acciones igual que member. Combobox en header, categoría, reasignar y responsable |
| Solicitudes · member | `member-requests.html` | Formulario nombre + motivo opcional; tabla propia con Pendiente / Aprobada / Rechazada. Combobox de equipo en header |
| Sprints · lead | `lead-sprints.html` | Sprint activo + cierre destructivo con confirmación; tabs con/sin sprint programado (formulario crear/programar y aviso 409); histórico cerrado solo lectura (`states.html#sprint-cerrado`). Combobox de equipo en header |
| Miembros · lead | `lead-members.html` | Filas con rol; dar de baja destructivo; invitar; invitación pendiente con enlace de un solo uso, expiración, copiar y revocar. Combobox de equipo en header |
| Categorías · lead | `lead-categories.html` | Propias (renombrar, activar/desactivar); globales con opt-in; nueva categoría; nunca «borrar». Combobox de equipo en header |
| Solicitudes · lead | `lead-requests.html` | Bandeja con Informes y Importaciones pendientes (aprobar/rechazar), Cobranzas aprobada, Viajes rechazada; vacío en `states.html#vacio-bandeja`. Combobox de equipo en header |
| Admin · Equipos | `admin-teams.html` | **D-33:** lista con Lead principal y Sucesión. Ventas (principal + sucesor): «Promover sucesor a principal» y «Retirar sucesor» destructivos con confirmación. Soporte y Logística (sin sucesor): «Designar sucesor» + «Retirar lead principal» deshabilitado con ayuda. Compras (recién creado, sin principal): «Asignar lead principal». Formularios con combobox: crear equipo (nombre, zona horaria IANA, lead principal inicial opcional), designar lead (equipo, cuenta, rol), y diálogos de sucesor / lead principal. Error `409 primary_lead_required` de ejemplo |
| Admin · Cuentas | `admin-users.html` | Crear cuenta; activas/inactivas; desactivar destructivo; resetear contraseña destructivo; reactivar (neutro). **D-33:** desactivar a Valeria (principal con sucesor) avisa que Tomás Ibarra pasa a Lead principal; Tomás y Lucía (principales sin sucesor) no se pueden desactivar y el toast lo indica |
| Admin · Categorías globales | `admin-categories.html` | Catálogo global: renombrar, activar/desactivar; crear; nunca borrar |
| Admin · Log de auditoría | `admin-audit.html` | Filtros (combobox de equipo y entidad); tabla paginada con «Ver detalle» → antes→después en dos sub-paneles mono; filas nuevas con `membership` y `leadKind: 'principal' | 'sucesor'`; vacío en `states.html#vacio-log` |
| Admin · Emulación | `admin-emulate.html` | Elige member o lead e «Iniciar emulación» lleva a la vista emulada; aviso de solo lectura |
| Emulación · member | `emulated.html` | Banda petróleo fija «Emulando a Diego Salas — solo lectura» + «Salir de emulación» (vuelve a `admin-emulate.html`); tablero de Diego (Ventas) sin controles de escritura, tarjetas sin `draggable`, `data-board-readonly` |
| Emulación · lead | `emulated-lead.html` | Banda «Emulando a Valeria Méndez — solo lectura»; tablero completo de Ventas en solo lectura, incluida la tarjeta bloqueada con tag, motivo y columna de origen; sin controles |
| Estados del sistema | `states.html` | Vacíos, skeleton estático, errores 401/403/409/422 y red, solo lectura por emulación, `#sprint-cerrado`, `#sprint-temporal` (fijar fecha de fin), polling normal y sin conexión, bandeja/log vacíos, login error/carga, y bloque 12 con `409 primary_lead_required` + muestra «Sin resultados» del combobox |

## Combobox (D-34)

- Todos los `<select class="select">` se convierten automáticamente en combobox accesible al cargar la página (mejora progresiva; el `<select>` original queda oculto como fuente de valor). Total en v1.1: **15 selects de formularios** (2 en `admin-audit`, 7 en `admin-teams`, 4 en `board-lead`, 2 en `board-member`).
- El selector de equipo del header (`.team-switch`) se transforma en un combobox compacto con las opciones «Equipo · Rol» (7 headers) y navega al elegir. Total: **22 comboboxes**.
- Teclado: ↓ ↑ (abrir/mover), Home/End, Enter (elegir), Escape (cerrar y restaurar), Tab (cerrar), escribir para filtrar (insensible a mayúsculas y acentos), «Sin resultados». Los menús de acciones («Mover a…», menú de usuario) siguen siendo menús, no catálogos.

## Qué es maqueta y qué queda para la app real (P-13 a P-16)

**La maqueta es** una referencia visual e interactiva estática: tokens, componentes, copy exacto, estados y flujos con datos falsos. Sirve para validar la dirección antes de implementar.

**No es la app.** El estado vive en el DOM y se pierde al recargar; no hay API, autenticación, persistencia, polling real a 30 s (sólo avanza el texto del contador), enrutamiento ni validaciones de servidor. Las acciones de alta y de sucesión son simuladas con toast. Las reglas de API (409 del último lead, 409 de principal sin sucesor, 409 de sprint programado, 403 de emulación, 401 de sesión) se representan con copy y estados, no con lógica real.

**Queda para `dev` en `web/**` (React 19, P-13 a P-16):** implementar las pantallas y el componente Combobox (misma anatomía y ARIA; catálogos paginados como log o cuentas consultan al servidor, el resto filtra en cliente), consumir `docs/openapi.yaml` con `leadKind` en membresías y las nuevas reglas D-33, sesión httpOnly, polling 30 s, permisos por `(usuario, equipo, rol)`, errores reales de `problem+json`, foco atrapado en diálogos y autoalojar IBM Plex Sans + IBM Plex Mono (OFL).

## Decisiones aplicadas (resumen)

- Composición A–Z `[A + Q]` 60 % + `[T + H]` 30 % + `[G]` 10 %; claro «Tormenta en el mar»; IBM Plex con fallbacks; marca «Relevo» (D-35): wordmark tipográfico, descriptor «Tablero de equipo», favicon/isotipo de dos cuadrados desplazados y tagline A opcional al pie de login e invitación. «Tablero» se conserva como sección, navegación y título del board.
- Acento naranja `#C2410C` sólo en acciones destructivas: las 5 de v1 (dar de baja miembro, cerrar sprint, revocar lead, desactivar cuenta, resetear contraseña) más las 2 de sucesión de D-33 (promover sucesor a principal, retirar sucesor). Siempre con confirmación y foco inicial en Cancelar.
- **D-33:** cada equipo tiene exactamente un Lead principal y, opcionalmente, un Lead en preparación (máximo 2 leads). El sucesor tiene los mismos permisos. Retirar al principal sin sucesor queda deshabilitado con ayuda; con sucesor, el relevo es promoverlo. «Asignar lead principal» y «Designar sucesor» no son destructivos.
- **D-34:** combobox autocompletado accesible en todos los controles de selección y en el selector de equipo del header.

## Desviaciones y cosas a saber al abrirla

- **Login simulado:** cualquier correo/contraseña muestra carga y luego error de credenciales; no autentica. Navegue desde `index.html` o los enlaces del pie.
- **Acciones simuladas con toast:** altas (invitar, crear equipo/cuenta/categoría, designar lead/sucesor, asignar lead principal, programar sprint, fijar fecha fin, pedir categoría), «Editar fechas», «Renombrar», filtros, paginación y las acciones de sucesión (promover sucesor, retirar sucesor) sólo muestran el toast; no mutan las filas ni la lista de equipos. El equipo «Compras» sin principal y el sucesor de Ventas son datos fijos de ejemplo.
- **Enlace de invitación falso:** `https://tablero.ejemplo.test/invite/8f3c2a9d1e4b`; «Copiar enlace» intenta el portapapeles con fallback.
- **Arrastrar y soltar** es sólo un atajo con mouse; todo se puede hacer con «Mover a…», «Bloquear…» y «Desbloquear».
- **Combobox:** al enfocar se abre la lista y se selecciona el texto del input para reemplazarlo al escribir; lo escrito que no se elige con Enter/clic se descarta al salir (Escape, Tab o blur restauran la selección). En la maqueta el `<select>` original sigue en el DOM oculto; si JavaScript está deshabilitado se ve el `<select>` nativo (sin combobox) y las variantes con `hidden` no se ven.
- **Vistas emuladas:** las tarjetas no tienen botones ni diálogo de detalle; descripción y bloqueo se ven directamente en la tarjeta.
- **Emulación:** `admin-emulate.html` lista las dos vistas de ejemplo (Diego Salas member y Valeria Méndez lead, ambos en Ventas).
- **No probado en navegador:** la sesión no tuvo shell ni navegador; el CSS y el JS (incluido el combobox) se escribieron a mano. Si algo no responde, revisar la consola del navegador (`assets/app.js`, `assets/icons.js`).
- **Modo oscuro:** fuera de v1/v1.1; tokens futuros documentados en `design-system.md` §6.5.
