# NOTAS — v1.1 (ronda C-03)

> **Base:** copia de `docs/design/v1/` (27 archivos), que queda como historial sin tocar.
> **Correcciones del operador:** D-33 (lead principal + sucesor en preparación) y D-34 (combobox autocompletado en todos los controles de selección, incluido el selector de equipo del header).
> **Sin cambios de tokens ni de dirección visual.** Sin emojis; microcopy formal/neutro.

## Cambios numerados respecto de v1

1. **`admin-teams.html` reescrito para D-33.** La lista de equipos pasa a filas con `Lead principal`, `Sucesión` y acciones por estado:
   - **Ventas** (principal Valeria Méndez + sucesor Tomás Ibarra): «Promover sucesor a principal» y «Retirar sucesor», ambos `btn--danger` con `confirm-dialog` (foco inicial en Cancelar) y consecuencia exacta.
   - **Soporte** (principal Tomás Ibarra, sin sucesor): «Designar sucesor» (diálogo con combobox de cuentas) y «Retirar lead principal» **deshabilitado** con ayuda visible «Un equipo necesita un lead principal. Designe un sucesor para poder cambiar de lead.».
   - **Logística** (principal Lucía Ferrer, sin sucesor): mismo estado sin sucesor. Se cambió la principal de Logística a Lucía Ferrer para que Valeria Méndez tenga un solo equipo como principal (Ventas, con sucesor) y los textos de `admin-users` sean coherentes.
   - **Compras** (equipo recién creado, sin lead principal): etiqueta «Sin lead principal» y «Asignar lead principal» (diálogo con combobox de cuentas, no destructivo).
   - Formularios: «Crear equipo» con **Lead principal inicial (opcional)** («Asignar después»); panel «Designar lead» con combobox de equipo, cuenta y rol (Lead principal / Lead en preparación). Ya no existe el panel «Asignar lead» genérico.
   - Panel «Reglas de sucesión» con el error `409 primary_lead_required` traducido («Un equipo necesita un lead principal. Designe un sucesor para poder cambiar de lead.»).
   - Los textos del prompt usaban voseo («Designá», «podés»); por la regla de microcopy formal/neutro quedaron «Designe…» / «puede…».
2. **D-33 en textos cruzados:**
   - `admin-users.html`: la confirmación de desactivar a **Valeria** explica que es Lead principal de Ventas con sucesor y que **Tomás Ibarra pasará a Lead principal**; en **Tomás** (principal de Soporte sin sucesor) y **Lucía** (principal de Logística sin sucesor) la confirmación explica que no se puede desactivar a un lead principal sin sucesor y el toast avisa que la cuenta no se desactivó (el estado queda «Activa»). Se actualizó el pie del panel.
   - `admin-audit.html`: dos filas nuevas con `membership` y `leadKind`: «Designar sucesor» (`role: 'lead', leadKind: 'sucesor'`) y «Asignar lead principal» (`role: 'lead', leadKind: 'principal'`), con su antes→después en el `diff`. Pager actualizado a «Mostrando 1–9 de 134».
   - `index.html`: descripción de Equipos actualizada, etiqueta de versión v1.1 y enlace a `NOTAS.md`.
   - `README.md`: mapa, decisiones y desviaciones de v1.1.
3. **D-34 combobox accesible (mejora progresiva).** `assets/app.js` incorpora `createCombo`, `enhanceSelect` e `initComboboxes`; `assets/components.css` incorpora `.combo`, `.combo__list`, `.combo__option`, `.combo__empty`, `.combo__toggle` y el ajuste compacto del header. Todos los `<select class="select">` se convierten automáticamente en combobox (ARIA 1.2: `role="combobox"`, `aria-expanded`, `aria-controls`, `aria-autocomplete="list"`, `aria-activedescendant`; listbox con `role="option"` y `aria-selected`), con filtrado *contains* insensible a mayúsculas y acentos, «Sin resultados», teclado ↓ ↑ Home End Enter Escape Tab, selección, deshabilitado, obligatorio, error heredado y reset de formulario.
   - **Selects convertidos en v1.1: 15** (2 en `admin-audit.html`; 7 en `admin-teams.html`; 4 en `board-lead.html`; 2 en `board-member.html`).
   - **Selector de equipo del header:** los 7 headers con `.team-switch` (board-member, member-requests, board-lead, lead-sprints, lead-members, lead-categories, lead-requests) se transforman al mismo combobox compacto («Equipo · Rol», filtro al escribir, navega al elegir). Total de combobox en la maqueta: **22** (15 + 7).
4. **Documentación:** `design-system.md` actualizado (§6.3 acciones destructivas de sucesión, §9.2 nota, §9.10 Combobox, §9.11 Lead principal y lead en preparación, encabezado v1.1). `states.html` suma el bloque 12 con el error `PRIMARY_LEAD_REQUIRED` y la muestra «Sin resultados».
5. **Índice y versionado:** `docs/design/README.md` (índice y changelog de versiones + regla de versionado). `index.html` de v1.1 enlaza `NOTAS.md`; se verificó que todas las rutas enlazadas existen dentro de `docs/design/v1.1/`.

## Vistas y estados cubiertos en v1.1

- **Sucesión (D-33):** equipo sin lead principal (Compras); con principal y sin sucesor (Soporte, Logística) con acción destructiva deshabilitada + ayuda; con principal y sucesor (Ventas) con promover y retirar sucesor; diálogos «Designar lead en preparación» y «Asignar lead principal»; confirmación destructiva con foco inicial en Cancelar; error `409 primary_lead_required`; textos de desactivación de cuentas con y sin sucesor; log con `leadKind` principal/sucesor.
- **Combobox (D-34):** normal, abierto, filtrado (case- y acento-insensible), opción activa y opción seleccionada (borde petróleo + tilde, no sólo color), «Sin resultados», deshabilitado, obligatorio, error heredado (`aria-invalid`), reset de formulario, teclado y ARIA; versión compacta en el header.

## Pendientes y notas

- **Sin prueba en navegador:** la sesión no tuvo shell ni navegador; el JS del combobox (foco, teclado, blur/click en listbox y navegación del selector de equipo) se escribió a mano. Al abrir, revisar la consola y probar con teclado: Tab → escribir → ↓ → Enter; Escape; Tab; y el selector de equipo.
- Las acciones de sucesión y de alta siguen siendo **simuladas con toast** (como en v1): no mutan la lista de equipos ni las cuentas; el equipo «Compras» sin principal y el sucesor de Ventas son datos de ejemplo fijos.
- El combobox conserva el `<select>` oculto como fuente de valor; los formularios de la maqueta leen `select.value` como antes. En la app real (React) se implementa como componente propio con la misma anatomía/ARIA y los catálogos paginados (log, cuentas, usuarios) se consultan al servidor.
- Las etiquetas «Lead principal» / «Lead en preparación» reemplazan cualquier mención genérica a «leads» en las pantallas de v1.1; `lead-members.html` mantiene la nota «Los leads se revocan desde Administración» y los roles de fila sin cambios.
- **Acento naranja:** además de las 5 acciones destructivas de v1, D-33 agrega «Promover sucesor a principal» y «Retirar sucesor» (acciones sobre personas) con `btn--danger` + confirmación. «Asignar lead principal» y «Designar sucesor» no usan naranja.
- No se tocó `docs/design/v1/` ni nada fuera de `docs/design/v1.1/` y `docs/design/README.md`. Sin commits.
