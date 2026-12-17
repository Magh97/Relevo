# Cuestionario de estilo — Tablero de tareas por estado

> **Estado:** respondido por el operador (2026-12-16). Reemplaza al borrador anterior de 10 preguntas, que queda superado.
> **Etapa:** diseño visual v1 · Fase 1 (cuestionario) cerrada. Las respuestas se transcriben tal cual las escribió el operador; la opción resultante es la lectura que fijó el diseño.
> **Siguiente documento:** `SUPUESTOS.md` (síntesis anti-slop a confirmar antes de dibujar).

## Resumen de respuestas

| # | Pregunta | Respuesta exacta del operador | Opción resultante |
|---|----------|-------------------------------|-------------------|
| 1 | Voz y personalidad | `1 con un toque minimalista.` | 1 — El Sabio, con un toque minimalista |
| 2 | Referencias | `1 con toque de acento de seguridad para tareas "peligrosas".` | 1 — Herramientas sobrias de trabajo + acento de seguridad reservado a acciones peligrosas |
| 3 | Energía y estructura | `3.` | 3 — Laboratorio + paneles |
| 4 | Materialidad | `3 con toques de bordes duros.` | 3 — Vidrio y luz + toques de bordes duros (vidrio sólo en overlays y banda de emulación) |
| 5 | Color: tema, paleta y acento | `1 y con modo oscuro como opción (v1 aún no lo tendrá).` | 1 — Claro «Tormenta en el mar»; modo oscuro documentado como opción futura, fuera de v1 y de la maqueta |
| 6 | Tipografía y jerarquías | `3.` | 3 — Técnico de ingeniero (IBM Plex Sans + IBM Plex Mono con fallbacks del sistema) |
| 7 | Nombre visible y marca | `O: Aún no está decidido; usaremos un nombre genérico como (1) pero a futuro crearemos una marca sencilla.` | 1 — Genérico («Tablero» / «Tablero de tareas»), sin logotipo; marca sencilla a futuro |
| 8 | Densidad y dispositivo objetivo | `1, pero evolucionado poco a poco a 4.` | 1 — Desktop-first compacto, con reglas estructurales para migrar a 4 (responsive completo) |
| 9 | Iconografía e ilustración | `1.` | 1 — Funcional y sobrio (SVG propio de trazo 1.5 px, sin ilustraciones) |
| 10 | Movimiento y animación | `2.` | 2 — Sutil con propósito |
| 11 | Tono del microcopy | `2.` | 2 — Formal y neutro |
| 12 | Layout: tablero, shell y selector de equipo | `1 está bien.` | 1 — Header + tablero a ancho completo; consola admin con sidebar propia |

## Cómo se respondió

Cada pregunta traía opciones numeradas (1–4) más `O` para texto libre, y una opción **Recomendada** que se aplicaba si la pregunta quedaba vacía. El operador respondió las 12 con número u `O:`.

---

## Bloque A — Carácter

### 1) Voz y personalidad

Si la app fuera una persona, ¿cómo hablaría?

| # | Opción | Descripción | Huella visual |
|---|--------|-------------|---------------|
| 1 | **El Sabio** | Calmada, precisa, confiable. Como un bibliotecario que sabe todo. | Tipografía clásica, colores apagados, grilla rígida |
| 2 | **El Rebelde** | Directa, irreverente, sin filtros. Como un zine punk. | Brutalismo, bold, rojo/negro, asimetría |
| 3 | **El Artista** | Poética, sensorial, imperfecta. Como un cuaderno de bocetos. | Texturas, colores tierra, trazo a mano |
| 4 | **El Futurista** | Minimalista, precisa, casi alienígena. Como una nave espacial. | Glass, monoespaciada, neones suaves, oscuro |
| O | **Otra** | Describí su voz con tus palabras. | — |

**Recomendada:** 1 — El Sabio.

> **Respuesta del operador:** `1 con un toque minimalista.`
> **Opción resultante:** 1 — El Sabio, con un toque minimalista.

### 2) Referencias: qué te gusta y qué rechazás

Elegí el paquete más cercano; en `O:` se podían agregar un producto/sitio que gusta y uno que se rechaza.

1. **Herramientas sobrias de trabajo** (Linear, Notion, Height, GitHub Issues): densidad cuidada, grises + un acento, foco en el contenido.
2. **Editorial / impreso** (Financial Times, docs de Stripe, revistas): serif, papel, jerarquía tipográfica fuerte.
3. **Industrial / hardware** (Teenage Engineering, Braun, calculadoras): rótulos en mono mayúscula, botones con relieve, un acento de seguridad.
4. **Terminal / alta densidad** (Bloomberg Terminal, paneles de log): filas compactas, monoespaciada, colores semánticos.
O. **Otra**: `me gustan: … ; no me gustan: …`.

**Recomendada:** 1 — herramientas sobrias.

> **Respuesta del operador:** `1 con toque de acento de seguridad para tareas "peligrosas".`
> **Opción resultante:** 1 — Herramientas sobrias de trabajo, con un acento de seguridad reservado a tareas peligrosas.

### 3) Energía y estructura

¿Cómo se siente usarla y cuán ordenada debe verse?

1. **Estudio de grabación + Catedral** — enfocada y profesional; todo alineado a una grilla estricta, jerarquía clara, sin ruido.
2. **Zen Garden + Catedral** — lenta y aireada; mucho blanco, pesos livianos, controles que aparecen al pasar el mouse.
3. **Laboratorio + paneles** — modular, tipo dashboard científico; paneles reorganizables. Más flexible, más ruido y más decisiones para el usuario.
4. **Café de Madrid + Mercado** — cálida y conversacional, densidad informativa, varios focos a la vez.
O. **Otra**.

**Recomendada:** 1 — Estudio de grabación + Catedral.

> **Respuesta del operador:** `3.`
> **Opción resultante:** 3 — Laboratorio + paneles. (Cómo se concreta, sin reorganización libre, en `SUPUESTOS.md` §3.)

### 4) Materialidad

¿De qué material parece hecha la app? (Define bordes, radios, sombras, texturas.)

1. **Metal y concreto** — sólida, industrial, sin adornos: bordes duros, radio 0–2 px, líneas de 1–2 px, superficies mate, tipografía firme.
2. **Papel de estación de trabajo** — marfil cálido, tarjetas blancas, divisores finos, tags tipo pill; más cercano a Notion.
3. **Vidrio y luz** — translúcido, blur, brillos; reservado sólo para overlays o barras flotantes (en todas las tarjetas se vuelve genérico).
4. **Tela y hilo** — suave, redondeado, pastel; amable, pero pierde seriedad en la consola de admin y en los errores.
O. **Otra**.

**Recomendada:** 1 — Metal y concreto.

> **Respuesta del operador:** `3 con toques de bordes duros.`
> **Opción resultante:** 3 — Vidrio y luz, con toques de bordes duros. (Resolución de la tensión en `SUPUESTOS.md` §4: el vidrio queda acotado a overlays y a la banda de emulación; el resto, superficies mate con borde 1–2 px y radio chico.)

---

## Bloque B — Color, letra y marca

### 5) Color: tema, paleta y acento

Cada opción es un juego completo (fondo 60 / superficies y bordes 30 / acento 10). En todas: AA (≥ 4.5:1 en texto normal, ≥ 3:1 en texto grande y controles), foco visible de 2 px y color nunca solo como significado.

1. **Claro — Tormenta en el mar**: fondo `#F4F6F9`, superficies `#FFFFFF`, bordes `#CBD5E1`, tinta `#1E293B`, secundario `#475569`; acento naranja de seguridad `#C2410C`; enlaces azul petróleo `#0F4C5C`; semánticos: error `#B42318`, éxito `#1B7F4B`, aviso `#9A6700`.
2. **Claro — Amanecer en el desierto**: fondo `#FAF6EF`, superficies `#FFFFFF`, bordes `#E3D6C3`, tinta `#2B2118`; acento terracota `#B4441F`; apoyo azul pálido `#3A6B8C`.
3. **Oscuro — Medianoche contenida**: fondo `#0A0A0C`, superficies `#121215`, bordes `#26262B`, texto `#EDEDEF`, secundario `#9CA3AF`; acento cian `#22D3EE`; error `#FF6B6B`, éxito `#34D399`.
4. **Ambos** — claro por defecto y oscuro según `prefers-color-scheme` (sin conmutador en v1): dos juegos de tokens; acento terracota `#C2410C` en claro / `#FB923C` en oscuro.
O. **Otra** — describir o pasar hex; o agregar `acento: #XXXXXX` a una de las anteriores.

**Recomendada:** 1 — Claro Tormenta en el mar.

> **Respuesta del operador:** `1 y con modo oscuro como opción (v1 aún no lo tendrá).`
> **Opción resultante:** 1 — Claro «Tormenta en el mar», con los tokens de modo oscuro documentados como opción futura, fuera de v1 y fuera de la maqueta.

### 6) Tipografía y jerarquías

La maqueta se abre offline: pilas del sistema (sin CDN ni archivos externos). Si se elige una familia puntual, la app real puede autoalojarla después.

1. **Clásico editorial** — títulos en serif (Source Serif 4 → Georgia → Cambria), UI y cuerpo en sans del sistema, metadatos, fechas, contadores, IDs y log en monoespaciada con `tabular-nums`.
2. **Suiza funcional** — una sola sans del sistema en pesos 400/600/700, escala estricta, tracking negativo en títulos grandes, cero serif.
3. **Técnico de ingeniero** — todo técnico: IBM Plex Sans + IBM Plex Mono (o Segoe UI + Cascadia Mono como fallback), números tabulares en todo, rótulos en mono mayúscula.
4. **Contraste fuerte** — títulos en sans geométrica muy bold y compacta, cuerpo en sans normal; gran salto de peso entre jerarquías.
O. **Otra**.

**Recomendada:** 1 — Clásico editorial.

> **Respuesta del operador:** `3.`
> **Opción resultante:** 3 — Técnico de ingeniero: IBM Plex Sans + IBM Plex Mono con fallbacks del sistema.

### 7) Nombre visible y marca

La app no tiene nombre definido. ¿Qué aparece en la pestaña, login, cabecera e invitación?

1. **Genérico, sin logotipo** — «Tablero» / «Tablero de tareas» en la UI; en la invitación manda el nombre del equipo («Te invitaron a [Equipo]»). Sin isotipo ni mascota: sólo wordmark tipográfico y, si acaso, una marca geométrica mínima como favicon.
2. **Nombre propuesto por el diseño** — una palabra corta en español, coherente con la dirección elegida, sin mascota; wordmark tipográfico + favicon geométrico. Si se elige, se proponen 3 candidatos antes de fijarlo.
3. **Ya tengo nombre** — escribirlo en `O:` e indicar si se quiere logotipo, isotipo o sólo texto.
4. **Nombre + logotipo dibujado a medida** — más trabajo y más cosas que sostener en la app real; no recomendado para v1.
O. **Otra**.

**Recomendada:** 1 — Genérico.

> **Respuesta del operador:** `O: Aún no está decidido; usaremos un nombre genérico como (1) pero a futuro crearemos una marca sencilla.`
> **Opción resultante:** 1 — Genérico («Tablero» / «Tablero de tareas»), sin logotipo, con nota de marca sencilla a futuro.

---

## Bloque C — Pantalla, movimiento y palabras

### 8) Densidad y dispositivo objetivo

1. **Desktop-first, compacto** — pensado para ≥ 1280 px; filas de 28–32 px, tarjetas densas, las 4 columnas visibles a la vez en 1280 px, scroll horizontal sólo si la ventana no alcanza. Tablet (768–1024) usable con 2 columnas visibles y scroll horizontal. Móvil no es objetivo de v1.
2. **Desktop-first, aireado** — tarjetas amplias, más padding y tipografía más grande, menos tarjetas por pantalla; más scroll.
3. **Desktop + tablet con paridad** — ambos cuidados por igual (controles táctiles ≥ 44 px), columnas que pasan a 2 o 1 con scroll horizontal en tablet.
4. **Responsive completo, incluido móvil** — una columna con pestañas por estado en teléfono; más trabajo y fuera del alcance declarado de v1.
O. **Otra**.

**Recomendada:** 1 — Desktop-first, compacto.

> **Respuesta del operador:** `1, pero evolucionado poco a poco a 4.`
> **Opción resultante:** 1 — Desktop-first compacto, con reglas estructurales que permiten migrar por etapas al punto 4 (responsive completo).

### 9) Iconografía e ilustración

Cuánto dibujo en tablero, consola, login, invitación, vacíos y errores. (Regla fija: cero emojis.)

1. **Funcional y sobrio** — set propio de iconos SVG de trazo 1.5 px, sólo donde reemplazan a una palabra obvia y siempre con etiqueta o `aria-label`. Sin ilustraciones: vacíos y errores se resuelven con tipografía y, si hace falta, una figura geométrica simple. La banda de emulación usa icono + texto.
2. **Iconos + ilustraciones puntuales** — lo anterior más una ilustración propia (línea o tinta, sin personajes ni mascotas) sólo en login, invitación y estados vacíos; nada de ilustración dentro del tablero.
3. **Sólo tipografía, cero iconos** — todas las acciones con etiqueta de texto; cero ambigüedad, pero ocupa más ancho en tarjetas y barras.
4. **Otra** — nombrar un set open source concreto (Lucide, Phosphor, Radix Icons) o describir.
O. **Otra**.

**Recomendada:** 1 — Funcional y sobrio.

> **Respuesta del operador:** `1.`
> **Opción resultante:** 1 — Funcional y sobrio: SVG propio de trazo 1.5 px, sin ilustraciones.

### 10) Movimiento y animación

En todas las opciones: `prefers-reduced-motion` desactiva todo y el polling de 30 s se comunica con texto («Actualizado hace 12 s»), no con un spinner permanente.

1. **Mínimo funcional** — sólo estados de hover/focus/active (120–150 ms, `cubic-bezier(0.16, 1, 0.3, 1)`); nada de animaciones de entrada ni pulsos; una tarjeta que cambia de columna simplemente aparece en su nuevo lugar.
2. **Sutil con propósito** — lo anterior + un realce breve, sin rebote, en la tarjeta que se movió o guardó y en la banda «Emulando a X» al aparecer (150–200 ms), para que el ojo encuentre lo que cambió; sin parallax ni skeletons animados.
3. **Expresivo** — transiciones visibles al mover tarjetas, contadores animados, cargas con carácter. Más llamativo; fácil de volver molesto en uso diario.
4. **Cero movimiento** — ni transiciones de hover/focus (sólo cambios instantáneos de color/borde).
O. **Otra**.

**Recomendada:** 2 — Sutil con propósito.

> **Respuesta del operador:** `2.`
> **Opción resultante:** 2 — Sutil con propósito.

### 11) Tono del microcopy

Fijo en todas las opciones: los errores dicen qué pasó y qué hacer, sin culpar al usuario; las acciones irreversibles son llanas y sin chistes; sin signos de exclamación ni emojis; el `problem+json` se traduce a lenguaje humano sin ocultar el detalle técnico.

1. **Sobrio y directo, en voseo** — «Todavía no tenés tarjetas en este sprint.» · «No pudimos guardar la tarjeta. Revisá tu conexión y probá de nuevo.»
2. **Formal y neutro** — «Aún no hay tarjetas en este sprint.» · «No fue posible guardar la tarjeta. Intente nuevamente.» · «Se requiere un motivo para bloquear la tarjeta.»
3. **Con carácter** — «Nada por acá todavía. Creá la primera tarjeta.» · «Se cayó el guardado. Probá otra vez.»
4. **En tuteo neutro** — «Todavía no tienes tarjetas en este sprint.» · «No pudimos guardar la tarjeta. Inténtalo de nuevo.»
O. **Otra** — pegar una frase de ejemplo.

**Recomendada:** 1 — Sobrio y directo, voseo.

> **Respuesta del operador:** `2.`
> **Opción resultante:** 2 — Formal y neutro.

### 12) Layout: tablero, shell y selector de equipo

En todas las opciones: el sprint activo y su fecha fin están siempre visibles en el tablero; durante la emulación hay una banda fija arriba con «Emulando a X — solo lectura» y la acción de salir; el selector de equipo es alcanzable desde cualquier pantalla.

1. **Header + tablero a ancho completo** — barra superior con marca, selector de equipo (desplegable con el equipo actual y el rol), navegación según rol (Tablero / Solicitudes para member; + Sprints / Miembros / Categorías / Solicitudes para lead) y menú de usuario. Debajo, el tablero ocupa todo el ancho: 4 columnas iguales visibles a la vez en ≥ 1280 px, scroll horizontal si no entran; su encabezado muestra sprint activo, fecha fin, estado de refresco («Actualizado hace 12 s») y «Nueva tarjeta». La consola admin usa una sidebar izquierda propia (Equipos, Cuentas, Categorías globales, Log de auditoría) + área de contenido; al emular, la banda queda fija en el tope.
2. **Sidebar izquierda persistente para todo** — una sola sidebar en toda la app: selector de equipo arriba, navegación debajo, usuario al pie; el contenido a la derecha.
3. **Híbrido por rol** — member y lead sin sidebar (header compacto + pestañas, tablero a ancho completo); admin y gestión del lead con sidebar.
4. **Otra** — describir.
O. **Otra**.

**Recomendada:** 1 — Header + tablero a ancho completo.

> **Respuesta del operador:** `1 está bien.`
> **Opción resultante:** 1 — Header + tablero a ancho completo; consola admin con sidebar propia.

---

## Cierre

Las 12 preguntas quedaron respondidas y ninguna dejó la recomendada por defecto: el operador eligió explícitamente en todas. La síntesis de decisiones, la lista de acciones que llevan el acento de seguridad, los hex de borrador, las prohibiciones anti-slop y las micro-decisiones abiertas están en `SUPUESTOS.md`. La maqueta y el `design-system.md` final se escriben en la fase 2b, después de que el operador confirme o corrija esos supuestos.
