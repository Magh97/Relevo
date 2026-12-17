# P-16 — Aceptación en navegador (QA/Chrome)

> Fecha: 2026-12-16 (hora local) · Estado: **PASS** — todos los puntos verificados.
> Método: Chrome real vía relay `browse` (pestaña `1262676037`, grupo `p16-qa`, sesión `admin@example.com`), viewport base **1280×800** y layout a **900×800 / 768×800**.
> Nota de ejecución: la corrida la hizo el master sobre el relay (los subagentes qa/tester de esta sesión no tienen `shell`/escritura; ver `docs/PLAN.md` §10). Primera carga necesitó recarga forzada por bundle viejo en caché del navegador; no es defecto de la app.

## Resultados

| Punto | Resultado | Evidencia |
|---|---|---|
| 1. Equipos y sucesión | **PASS** | Crear «Equipo P16 QA 1797470199859» con zona `America/Mexico_City` (combobox texto libre) → fila «Sin lead principal»; «Asignar lead principal» (combobox de cuentas) → `p16.lead.1797470199859@demo.local` como Lead principal; «Retirar lead principal» queda **deshabilitado** con la ayuda «Un equipo necesita un lead principal. Designe un sucesor para poder cambiar de lead.»; «Designar sucesor» → `p16.succ.1797470199859@demo.local` en «En preparación»; «Promover sucesor a principal» → confirm-dialog `btn--danger` «p16.succ… pasará a ser Lead principal. p16.lead… saldrá del equipo. Esta acción no se puede deshacer.» → tras confirmar, Lead principal = `p16.succ…`, «Sin sucesor», y `p16.lead…` ya no figura en la página |
| 2. Cuentas | **PASS** | Crear cuentas `p16.lead…`, `p16.baja…`, `p16.succ…` (`P16-Password-2026`); «Desactivar cuenta» de `p16.baja…` → confirm `btn--danger` con el texto de consecuencia (no podrá iniciar sesión, se cierran sus sesiones, relevo o bloqueo si es Lead principal) → fila **Inactiva** con «Reactivar cuenta»; no se borra |
| 3. Categorías globales | **PASS** | Crear «Cat P16 QA 1797470199859» → fila `Activa`; repetir nombre → alerta `Detalle: 409 · CATEGORY_NAME_DUPLICATE · application/problem+json`; «Desactivar» → `Inactiva` + botón «Reactivar» → «Reactivar» → `Activa`; no hay «Borrar» |
| 4. Log de auditoría | **PASS** | Página con filtros (Desde/Hasta/Equipo/Entidad/Actor/ID de entidad/Tamaño de página), paginación «Página 1 de 14» y tabla; «Ver detalle» expande **ANTES / DESPUÉS** en dos paneles monoespaciados con JSON (visto: `isActive: false → true` de la categoría global) y el botón cambia a «Ocultar detalle» |
| 5. Emulación solo lectura | **PASS** | «Iniciar emulación» sobre `member@demo.local` → **banda fija petróleo «Emulando a member@demo.local — solo lectura» + «Salir de emulación»**; sección «Emulación activa · Equipos para abrir el tablero»; «Abrir tablero» de *Equipo Demo* → `/t/<id>` mode read-only: «Sólo sus tarjetas · Solo lectura», **sin «Nueva tarjeta»**, sólo se ve su tarjeta «Llamar al proveedor» (no la del lead sin responsable); detalle de tarjeta sólo con «Cerrar» (sin Editar/Mover/Bloquear/Reasignar); en un equipo donde el emulado no es miembro (Equipo P16 QA) → «member@demo.local no pertenece a ese equipo… Detalle: 404 · NOT_FOUND · application/problem+json» + «Volver a la consola»; «Salir de emulación» → vuelve a `/admin`, la banda desaparece y `/api/me` → `emulation: null` |
| 6. Layout 1280 / 900 / 768 | **PASS** | En `/admin`, `/admin/cuentas`, `/admin/categorias`, `/admin/auditoria`, `/admin/emulacion`: `documentElement.scrollWidth ≤ innerWidth` en los 3 anchos (`pageH=false`; p. ej. 768 → 753, 900 → 885, 1280 → 1265 por barra vertical); tablas con scroll horizontal interno donde no entran (Cuentas en los 3 anchos; Auditoría a 900/768) |

## Datos de prueba que quedaron (dev)

- Equipo «Equipo P16 QA 1797470199859» (`America/Mexico_City`), Lead principal `p16.succ.1797470199859@demo.local`, sin sucesor.
- Cuentas `p16.lead.1797470199859@demo.local` (ex-lead, fuera del equipo), `p16.baja.1797470199859@demo.local` (Inactiva), `p16.succ…` (activa).
- Categoría global `Cat P16 QA 1797470199859` (Activa).
- Sin emulación abierta. Cuentas y datos demo intactos.

## Veredicto

**PASS** — todos los puntos de P-16 verificados. P-16 se cierra en `docs/PLAN.md`.
