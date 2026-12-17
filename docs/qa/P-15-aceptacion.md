# P-15 — Aceptación en navegador (QA/Chrome)

> Fecha: 2026-12-16 (hora local) · Estado: **PASS** — 5/5 puntos verificados.
> Método: Chrome real vía relay `browse` (pestaña del agente QA `1262676034`, sesión `lead@demo.local`, equipo *Equipo Demo*), viewports **1280×800, 900×800, 768×800**.
> Nota de ejecución: el agente **qa** abrió la pestaña y la sesión, pero su entorno no tenía `shell` ni escritura de archivos; el recorrido y este reporte los completó el master sobre la misma pestaña. Queda como lección de entorno en `docs/PLAN.md` §10.

## Resultados por punto

| Punto | Resultado | Evidencia |
|---|---|---|
| 1. Categorías (lead, `/t/<id>/categorias`) | **PASS** | «Crear categoría» `Soporte P15` → aviso «Categoría creada…» y aparece en Propias; duplicado `Ventas` → alerta con `Detalle: 409 · CATEGORY_NAME_DUPLICATE · application/problem+json`; «Renombrar» → diálogo con nombre precargado → `Soporte P15 bis`; «Desactivar» → fila `Inactiva` con botón «Activar» → «Activar» → `Activa`; global `CatGlobal-1797445978-1138` «Activar para el equipo» → `Activada en el equipo · Disponible · Desactivar para el equipo`; global **inactiva** `Reunion-1797445965-1161` al activarla queda `Activada en el equipo · No disponible` con nota «La categoría global está inactiva; no se ofrece al equipo aunque esté activada.» y se desactiva de vuelta; no existe «Borrar» |
| 2. Bandeja de solicitudes del lead (`/t/<id>/solicitudes`) | **PASS** | Reemplaza el mensaje de P-14; bandeja con `Logistica` (motivo «Para envíos locales») y `logistica` pendientes; **Aprobar `Logistica`** → aviso «Solicitud aprobada. Se creó la categoría «Logistica» en el equipo.», fila `Aprobada … Resuelta` sin acciones; **Aprobar `logistica`** → alerta `409 · CATEGORY_NAME_DUPLICATE` «…la solicitud sigue pendiente…» y la fila sigue `Pendiente` con Aprobar/Rechazar; **Rechazar `logistica`** → «Solicitud rechazada…», fila `Rechazada … Resuelta`, sin botones de acción |
| 3. Invitación y baja end-to-end (usuario desechable) | **PASS** | Lead invita `qa.p15.baja.1797469817810@demo.local` → diálogo con enlace `…/invite/RNzv…` (una sola vez, vence 24 dic, «Copiar enlace» → «Enlace copiado»); en contexto limpio `/invite/{token}` → «Este correo no tiene una cuenta. Cree una contraseña…», Contraseña + Repetir, «Crear cuenta y unirme» → entra como **member** (nav Tablero/Solicitudes, Sprint 3); lead → Miembros: el nuevo aparece en el roster como `Member`; **Dar de baja** → confirmación `btn--danger` «…saldrá del equipo y dejará de ver el tablero. Su cuenta sigue existiendo. Esta acción no se puede deshacer.» → aviso «Miembro dado de baja…», desaparece del roster (la invitación queda `Aceptada` en el listado); el usuario vuelve a iniciar sesión con su contraseña → entra a `/sin-equipos` «Aún no pertenece a ningún equipo» (cuenta sigue existiendo). No se tocó `member@demo.local` |
| 4. Layout 1280 / 900 / 768 en `/tablero`, `/sprints`, `/miembros`, `/categorias`, `/solicitudes` | **PASS** | En las 15 combinaciones `document.documentElement.scrollWidth ≤ innerWidth` (sin scroll horizontal de página; p. ej. 768: `docScrollW` 768 en tablero/sprints/solicitudes y 753 en miembros/categorías por scrollbar vertical), `main` acorde al viewport y `table` sin desborde sobre su contenedor (`wrapScroll == wrapClient`) |
| 5. Cierre de pestañas/navegador | **PASS** | Pestaña `1262676034` cerrada vía relay; no quedan pestañas del agente |

## Observaciones menores (no bloquean; deuda UI para P-16 o iteración)

- La página pública de invitación muestra `VENCE 24 dic 2026, 1:10 a.m. UTC`: el resto de la UI usa la convención de hora nativa/zona del equipo (A-4); unificar a hora local/equipo cuando se toque `InvitePage`.
- Ruta de solicitudes en español `/t/:teamId/solicitudes` (no `/requests`): coherente con la UI; documentado en el plan.

## Datos de prueba que quedaron en Equipo Demo (dev)

- Sprints 1 y 2 cerrados; **Sprint 3** temporal activo con fecha de fin **2027-02-15**.
- Categorías propias: `Ventas`, `Logistica` (creada al aprobar), `Soporte P15 bis`; global `CatGlobal-1797445978-1138` activada para el equipo; `Reunion-1797445965-1161` desactivada.
- Solicitudes del member: `Logistica` aprobada, `logistica` rechazada.
- Invitaciones: `p15.invitado@demo.local` revocada; `qa.p15.baja.1797469817810@demo.local` aceptada (cuenta existe, sin equipo).
- Tarjetas: «Revisar pedido de cliente» (Completed, Ventas, member), «Llamar al proveedor» (To-do, member), «Nota interna del lead» (To-do, sin responsable).

## Veredicto

**PASS** — todos los puntos de aceptación de P-15 verificados en navegador real. P-15 se cierra en `docs/PLAN.md`.
