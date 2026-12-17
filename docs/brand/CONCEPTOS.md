# Relevo — Dossier de conceptos de marca

> **Estado:** documento de trabajo para revisión del operador (2026-12-17). No ejecuta cambios de producto.
> **Base:** D-35 (`docs/ACLARACIONES.md` §9) — nombre **Relevo**, descriptor **«Tablero de equipo»**, marca tipográfica sencilla (wordmark IBM Plex Sans, favicon de dos cuadrados desplazados, sin mascota).
> **Dirección de diseño vigente (no se re-decide):** «El Sabio» con toque minimalista; paleta clara «Tormenta en el mar»; laboratorio + paneles; vidrio restringido a overlays y banda de emulación; IBM Plex Sans + IBM Plex Mono; acento de seguridad `#C2410C` reservado a acciones destructivas; microcopy formal/neutro (`docs/design/v1.2/design-system.md`).
> **Alcance:** evaluación del nombre, plataforma de marca, identidad verbal, identidad visual conceptual, prompt pack, guía de aplicación a la UI y decisiones abiertas. No modifica D-35 ni los identificadores técnicos (`tablero`, `tablero_session`, `Tablero.Api`).

---

## Resumen ejecutivo

- **Nombre:** «Relevo» es sólido para una herramienta interna: corto, español neutro, con tres lecturas alineadas con el producto (sucesión de lead, traspaso de trabajo entre columnas y sprints, trabajo en equipo). Su punto débil es la **colisión**: «Relevo» está densamente ocupado en software, medios y apps de tareas/turnos. Para uso interno no hay riesgo; si se publica como producto o marca registrada, hay que hacer búsqueda formal antes de invertir.
- **Naming:** aun en una exploración abierta (3 territorios, 12 candidatos), «Relevo» encabeza la puntuación (17/20). Reservas documentadas si alguna vez se reabre: **Posta** (16/20) y **Trasiego** (15/20). No se propone cambiar D-35.
- **Idea rectora recomendada:** **«El turno que se hereda»** — «El trabajo cambia de manos; el registro queda.» Dos ideas de apoyo para superficies concretas: «La bitácora del equipo» (auditoría e histórico) y «La estación de trabajo» (estados y frescura del dato).
- **Tagline recomendado:** «El trabajo cambia de manos; el registro queda.» Uso sólo en README, presentación y, si se quiere, pie de login/invitación. Nunca en el header ni en el tablero.
- **Identidad visual:** el wordmark no cambia; el isotipo de dos cuadrados se formaliza como sistema (grilla 32, variantes a una tinta, claro/futuro oscuro, lockups, área de resguardo) sin redibujarlo. El naranja `#C2410C` no es color de marca.
- **Decisiones para el operador:** 8 preguntas concretas en §6 (tagline, territorio, isotipo, lockup en login, descriptor, colisión si se publica, kit impreso, maqueta v1.3). Ninguna bloquea la UI actual, que ya implementa la marca de D-35.

---

## 1. Evaluación del nombre «Relevo»

### 1.1 Veredicto

| Criterio | Valoración | Comentario |
|---|---|---|
| Significado y ajuste al producto | Alta | El relevo es literalmente la operación de sucesión del lead (D-33) y la metáfora exacta del traspaso de trabajo entre columnas y sprints. |
| Claridad en español | Alta con descriptor | Palabra común en España y Latinoamérica; el descriptor «Tablero de equipo» ancla la categoría en la primera exposición. |
| Sonoridad | Alta | Tres sílabas llanas (re-le-vo), vocal abierta final, sin diacríticos ni eñe; fácil de decir, dictar y escribir. |
| Wordmark | Alta | Seis letras; funciona en IBM Plex Sans 600 a 16 px y a 40 px; sin kerning problemático; no requiere lettering a medida. |
| Distintividad | Media | Palabra patrimonial, no inventada: cualquiera puede usarla y muchos ya lo hacen. |
| Colisión / disponibilidad | Baja si se publica | Múltiples empresas y apps llamadas Relevo (§1.4). Nulo para una herramienta interna. |
| Memorabilidad | Alta | Corto, rima abierta con «turno» y «relevo»; se recuerda como nombre común reconvertido en nombre propio. |

**Conclusión:** D-35 es una decisión defendible para una herramienta interna y no se propone cambiarla. Dos observaciones críticas:

1. **La palabra promete «turnos».** «Relevo» remite a guardias y relevos de personal (turnos, cuadrantes). El producto no gestiona horarios de personas, sino tareas por estado. El descriptor «Tablero de equipo» debe acompañar al nombre en toda primera exposición (pestaña, login, invitación, README) para corregir la expectativa; en el header de la app, donde ya hay contexto, el wordmark solo alcanza.
2. **La metáfora no debe invadir el microcopy diario.** El producto conviene que siga hablando como habla («tarjeta», «sprint», «lead principal»). El relevo vive en la marca (nombre, README, login, presentación), no en cada etiqueta.

### 1.2 Fortalezas detalladas

- **Polisemia útil y verificable en el producto:** (a) sucesión de lead: lead principal + lead en preparación, promoción atómica (D-33); (b) traspaso de trabajo: la tarjeta pasa de columna, lo no completado pasa al siguiente sprint en la misma columna (D-15); (c) continuidad entre turnos: cierre automático en la hora del equipo, sprint temporal cuando no hay programado (D-25, D-26, D-31); (d) equipo: relevo deportivo, el testigo que no se cae.
- **Vocabulario ya instalado en el repo:** la operación de sucesión se llama «relevo» en el design-system (§6.3 y §9.11) y en la descripción de D-33. La marca y el producto usan la misma palabra, lo que evita una segunda capa de naming.
- **Neutralidad geográfica:** se entiende en España y en Latinoamérica sin variantes («relevo de guardia», «relevo deportivo», «pasar la posta» convive). No tiene connotaciones negativas fuertes ni lectura política o religiosa.
- **Brevedad operativa:** 6 letras y un solo carácter no ASCII-negativo (ninguno). Funciona en URLs, correos internos, asuntos de chat, nombres de archivo, identificadores de usuario de red y etiquetas impresas.
- **Alineación con el arquetipo:** «relevo» es un concepto de deber y continuidad, no de creatividad ni de velocidad; encaja con «El Sabio» sobrio y con la promesa de que nada se pierde en el traspaso.

### 1.3 Riesgos y límites

| Riesgo | Descripción | Mitigación |
|---|---|---|
| Ambigüedad de «relevar» | En algunos países «relevar» significa inspeccionar/mapear (relevamiento) o alzar una medida; «Relevo» puede sonar a levantamiento de datos. | Descriptor «Tablero de equipo» siempre en primera exposición; contexto interno. |
| Expectativa de turnos | Existen apps de turnos y cuadrantes llamadas Relevo; un tercero puede esperar gestión de horarios. | Descriptor y primer párrafo del README explican «tablero de tareas por estado». |
| Colisión de marca | Alta densidad de empresas y productos «Relevo» (§1.4). | Uso interno; si se publica, búsqueda formal de registro y dominio antes de invertir. |
| Búsqueda web | En España el resultado dominante para «Relevo» es el diario deportivo `relevo.com`. | Irrelevante para uso interno; considerar un nombre de proyecto/repo con calificador si se publica. |
| Desgaste de metáfora | El relevo deportivo (testigo, posta, carrera) puede volverse discurso de gestión si se abusa. | La metáfora se reserva a marca y README; el microcopy de la UI queda descriptivo. |

### 1.4 Colisiones y señales de disponibilidad

> **Límite:** esto es una señal de colisión, no una búsqueda de anterioridades ni asesoría legal o de marca registrada. No se consultaron registros de marcas (INPI, IMPI, USPTO, EUIPO, OEPM) ni WHOIS. Fecha de las búsquedas: 2026-12-17.

| Señal | Qué es | Fuente | Riesgo interno | Riesgo si se publica |
|---|---|---|---|---|
| relevo.cc | Software de gestión, automatización y desarrollo a medida (Buenos Aires); también software para restaurantes y comercios | https://relevo.cc (búsqueda web, 2026-12-17) | Nulo | Alto: mismo sector |
| relevo.com | Diario deportivo digital español (Vocento), lema «El testigo del deporte» | https://relevo.com (búsqueda web, 2026-12-17) | Nulo | Alto en España: domina la búsqueda y el dominio exacto |
| App «Relevo» (Microsoft Store) | Agenda de notas y tareas pendientes para PC, uso local | https://apps.microsoft.com/detail/9pp1brhl1pxq (búsqueda web, 2026-12-17) | Nulo | Medio-alto: misma categoría (tareas) |
| getrelevo.app | App de calendario de turnos y cuadrantes para iPhone | https://getrelevo.app (búsqueda web, 2026-12-17) | Nulo | Medio: refuerza la lectura «turnos» |
| jacktrident.com/apps/relevo | App de tareas y turnos para gasolineras | https://jacktrident.com/apps/relevo (búsqueda web, 2026-12-17) | Nulo | Medio |
| «Relevo App» (App Store / Google Play) | App para capataces/cuadrillas (Semana Santa) | Búsqueda web, 2026-12-17 | Nulo | Bajo |
| Plugin «relevo» (glama.ai) | Plugin MCP para Claude Code (Gemini) | https://glama.ai/mcp/servers/sergio-romero-garrido/relevo (búsqueda web, 2026-12-17) | Nulo (herramienta interna; no se distribuye) | Bajo |
| relevo.uno | Software a medida | D-35 (búsqueda previa, 2026-12-17); no re-verificado en esta sesión | Nulo | Medio |
| Relevo Field Survey | App de relevamiento de campo | relevoapp.com.ar (D-35, 2026-12-17); no re-verificado | Nulo | Bajo |
| Relevo Sports | Marca deportiva | relevosports.com (D-35, 2026-12-17); no re-verificado | Nulo | Medio |
| Relevo (envases reutilizables) | Producto/servicio de envases retornables | relevo.app (D-35, 2026-12-17); no re-verificado | Nulo | Bajo |
| Dominios y handles | No verificados (WHOIS, registradores, redes) | Suposición etiquetada | Nulo | Asumir `.com`, `.app`, `.io`, `.dev` y handles principales tomados |

**Lectura:** la conclusión de D-35 se sostiene. Para uso interno la colisión no afecta el día a día; si el escenario cambia a producto público, la búsqueda formal de registro y la disponibilidad de dominio deben preceder cualquier inversión en identidad impresa o registro. «Relevo» no es un nombre «libre» en el mercado.

### 1.5 Comportamiento como wordmark

- **Construcción:** «Relevo» en IBM Plex Sans SemiBold (600), caja de oración (sólo la R inicial en mayúscula), sin itálica, sin subrayado, sin versalitas. Tracking `-0.01em` a 16 px (header) y `-0.02em` a 24–40 px (login, invitación, display).
- **Ritmo de letras:** R mayúscula de asta firme, e redonda, l estrecha como eje vertical, e redonda, v abierta, o redonda de cierre. La alternancia estrecha/ancha da un ritmo legible a 16 px sin necesidad de retoques.
- **Riesgos tipográficos:** no usar IBM Plex Mono para el wordmark (el mono es para rótulos y datos, no para la marca); no poner «RELEVO» en mayúsculas sostenidas (pierde la sonoridad visual de la caja de oración y compite con los rótulos mono); no aumentar el tracking por encima de `0em` (la palabra se deshace); no añadir un punto, subrayado ni filete dentro del wordmark.
- **Compatibilidad:** con el descriptor en mono mayúscula (`TABLERO DE EQUIPO`, 11 px, tracking `0.08em`) sólo en piezas impresas; en pantalla, el descriptor va en Plex Sans 400 `--ink-2`, nunca pegado al wordmark.
- **Tamaños mínimos:** 16 px de alto de fuente en pantalla (header), 6 mm de altura de mayúscula en impresión.

### 1.6 Claridad en español

- **Lectura inmediata:** «Relevo» se lee como sustantivo común; el usuario no tiene que aprender a pronunciarlo ni preguntar cómo se escribe.
- **Desambiguación:** en la pestaña, el login y la invitación convive con «Tablero de equipo», que elimina la lectura «turnos» y la lectura «relevamiento». Dentro del producto, la interfaz (4 columnas, sprint, tarjetas) hace el resto.
- **Uso en microcopy:** «Relevo» es siempre nombre propio, en singular, sin artículo («en Relevo», no «la Relevo»). «Relevo» como nombre común de la operación se admite en documentación («el relevo del lead»); en etiquetas visibles de la UI manda D-33: «Promover sucesor a principal», «Lead principal», «Lead en preparación».

### 1.7 Territorios de naming (exploración documentada; no cambia D-35)

Tres territorios distintos. Puntuación 1–5 por criterio: **significado** (ajuste al producto), **sonoridad** (pronunciación y memoria), **colisión** (5 = baja o nula colisión conocida; señal de búsqueda rápida, no exhaustiva), **wordmark** (funciona como logotipo tipográfico). Total sobre 20.

| Territorio | Candidato | Significado | Sonoridad | Colisión | Wordmark | Total | Nota |
|---|---|---:|---:|---:|---:|---:|---|
| **T1 — El turno que se hereda** (sucesión y traspaso) | **Relevo** | 5 | 5 | 2 | 5 | **17** | Decisión vigente (D-35). |
| T1 | Posta | 4 | 5 | 2 | 5 | **16** | «Pasar la posta» = traspasar el testigo; en España resuena a posta médica/correo; 5 letras. |
| T1 | Testigo | 4 | 4 | 2 | 4 | **14** | Doble sentido (testigo del relevo / testigo de auditoría), pero palabra muy común y el lema de relevo.com ya es «El testigo del deporte». |
| T1 | Estafeta | 4 | 4 | 1 | 3 | **12** | En México, «estafeta» es el relevo; también es el nombre de una paquetería mexicana muy conocida. Descartado. |
| **T2 — Registro y fe de lo ocurrido** (archivo y auditoría) | Folio | 3 | 4 | 2 | 5 | **14** | Hoja numerada de expediente; sonoro y corto; muy usado en software de facturación. |
| T2 | Acta | 3 | 4 | 2 | 5 | **14** | Lo que se asienta y da fe; cuatro letras; genérico y asociado a apps de reuniones. |
| T2 | Pliego | 3 | 4 | 3 | 4 | **14** | Documento normativo; poca colisión, pero significado lejano al tablero y sonido áspero. |
| T2 | Bitácora | 4 | 3 | 3 | 3 | **13** | Ya rechazada en D-35: 7 letras y suena a diario de viaje. Se conserva como territorio de tono, no de nombre. |
| **T3 — Léxico derivado o no obvio** (distinción y colisión baja) | Trasiego | 4 | 4 | 4 | 3 | **15** | Movimiento y traslado de cosas de un lugar a otro; 8 letras; poca colisión; algo áspero para un logo. |
| T3 | Turnar | 4 | 4 | 3 | 4 | **15** | «Turnar» = pasar un asunto a otra persona/área (muy usado en México); verbo, no sustantivo. |
| T3 | Releva | 4 | 4 | 2 | 5 | **15** | Derivado transparente de Relevo; no aporta distancia ni resuelve la colisión. Descartado. |
| T3 | Umbral | 3 | 4 | 1 | 4 | **12** | Muy usado en tecnología y cliché de nombre de producto; no dice nada del producto. Descartado. |

**Rechazados de D-35 (se mantiene el motivo):** Hito (neutro, no evoca equipo), Cauce (metáfora poco obvia), Bitácora (largo, suena a diario de viaje), Faro (decorativo y común), «Tablero» genérico (sin distintivo), Sonda (colisión con una empresa de IT conocida).

**Shortlist hipotética si se reabriera el nombre:** 1.º Relevo (17) — recomendado, ya decidido; 2.º Posta (16) — primera reserva si una búsqueda formal de registro bloqueara «Relevo»; 3.º Trasiego (15) — segunda reserva, más distintiva pero peor como wordmark. Cualquier reserva exigiría su propia búsqueda de colisión y registro.

---

## 2. Plataforma de marca

### 2.1 Esencia, promesa, misión

- **Esencia (una frase):** «El trabajo pasa de mano en mano; el registro queda.»
- **Promesa:** «Sepa siempre dónde está cada tarea del equipo, quién la tiene y qué cambió, sin ruido y sin sorpresas.»
- **Misión interna:** «Dar a los equipos internos un tablero de tareas sobrio y predecible donde el trabajo avanza por estados, los sprints se cierran en la hora del equipo y el mando se traspasa sin huecos, con registro auditable de cada cambio.»

### 2.2 Arquetipo y personalidad

**Arquetipo:** El Sabio con toque minimalista — el guardián del turno y del registro. Habla formal y neutro; explica lo justo, muestra el dato exacto y no adorna. No es el Sabio académico ni el oráculo: es el bibliotecario que lleva el libro de turnos y sabe exactamente qué pasó, cuándo y quién lo hizo.

| Atributo | Es | No es |
|---|---|---|
| Preciso | Dato exacto, hora nativa, zona del equipo, ID, contador mono | Aproximaciones, «hace poco», cifras redondeadas |
| Calmo | Una acción principal por pantalla, silencio visual, movimiento de 120–200 ms | Urgencia, exclamaciones, pulsos, rebotes |
| Sobrio | Tinta, petróleo y blancos; paneles rectos con borde de 1 px | Adornos, color decorativo, sombras suaves |
| Íntegro | Permisos visibles, límites explícitos, registro de toda mutación, emulación señalizada | Opacidad, excepciones silenciosas, «modo dios» |
| Previsor | Cierre automático en la hora del equipo; relevo con sucesor; sprint temporal explícito | Sorpresas, huecos de mando, cierres sin aviso |

### 2.3 Valores (5)

1. **Claridad antes que adorno.** Si un elemento no ayuda a decidir o a moverse, sobra.
2. **Registro y memoria.** Lo que cambia queda asentado; lo completado se conserva; lo cerrado no se reabre en v1.
3. **Traspaso limpio.** Siempre un lead principal, siempre un sprint activo, lo pendiente pasa al siguiente sprint en su columna: el trabajo no se cae en la mano.
4. **Límites explícitos.** Cada rol ve y hace exactamente lo que le corresponde; el admin no ve el tablero salvo emulando en solo lectura y eso también se registra.
5. **Sobriedad operativa.** Es una herramienta de uso diario y denso: rápida, compacta, sin notificaciones ni gamificación que compitan con el trabajo.

### 2.4 Enemigo

**«La sorpresa.»** Con cuatro caras concretas que la marca combate:

- **Ruido:** adorno, color decorativo, animaciones, notificaciones y promesas de marketing dentro de la herramienta.
- **Opacidad:** cambios sin rastro, permisos que no se entienden, estados que no dicen qué pasó ni qué hacer.
- **Desorden:** tarjetas sin estado, bloqueos sin motivo, categorías que nadie pidió.
- **Hueco de mando:** un equipo sin lead, un cierre de sprint imprevisto, un traspaso que deja el trabajo a la deriva.

### 2.5 Territorio conceptual / idea rectora

**Principal — «El turno que se hereda»**
Bajada: «El trabajo cambia de manos; el registro queda.»
La idea: el trabajo y el mando pasan de mano en mano sin que el testigo se caiga. Cada elemento del producto es un traspaso con continuidad: la tarjeta cambia de columna, lo pendiente pasa de sprint, el lead en preparación toma el mando sin que el equipo quede sin lead, y todo queda asentado.

| Dimensión del producto | Cómo se traduce «El turno que se hereda» |
|---|---|
| **Tablero** | Las 4 columnas fijas son las estaciones del recorrido; la tarjeta es el testigo que avanza de To-do a Completed. Blocked es una parada obligatoria con motivo que devuelve la tarjeta a su carril de origen. Las columnas no se reordenan ni se renombran: el recorrido es el mismo para todos los equipos. |
| **Sprints** | Cada sprint es un turno con inicio y fin en la hora del equipo. Al cerrar, lo completado queda como acta del turno (histórico de solo lectura) y lo no completado pasa al siguiente turno en la misma columna. El cierre automático cumple la promesa de continuidad; el sprint temporal es un turno sin reloj hasta que el lead le fija fecha. |
| **Relevo (lead)** | Es el testigo humano: Lead principal + Lead en preparación. El sucesor tiene los mismos permisos y toma el mando en una operación atómica; si se retira o desactiva al principal, se promueve al sucesor en la misma operación. Nunca hay un equipo sin lead. |
| **Auditoría** | El libro de turnos firmado: actor, equipo, entidad, antes, después, fecha. Inmutable, sin secretos, legible sólo por el administrador. Es la prueba de que el traspaso quedó bien hecho. |
| **Emulación** | Ver el turno desde el puesto de otro sin tocar nada: el admin se sienta en el lugar del member o del lead en solo lectura; la banda petróleo es la señal de que está observando, no operando, y el inicio y el fin quedan asentados. |

**Apoyo A — «La bitácora del equipo»**
Bajada: «Lo que se mueve queda anotado.»
Énfasis en el registro y la fe de lo ocurrido: sprint cerrado como acta, log de auditoría como bitácora, emulación como lectura sin escritura. **Dónde se usa:** textos de histórico, log de auditoría, descripciones de la consola admin y documentación técnica. **Cuidado:** no usarla como nombre ni como metáfora recurrente en la UI diaria (suena a diario de viaje, motivo por el que se rechazó el nombre).

**Apoyo B — «La estación de trabajo»**
Bajada: «Cada tarea en su estado. Cada equipo en su hora.»
Énfasis en la precisión y la telemetría: 4 columnas fijas, contadores, LED de estado, «Actualizado hace N s», autocierre puntual, zona horaria del equipo. **Dónde se usa:** estados de refresco, banners de solo lectura, sprints, documentación de operación. **Cuidado:** no derivar en estética de dashboard genérico ni en jerga técnica en los textos de cara al miembro.

**Regla de convivencia:** la idea principal gobierna la narrativa (nombre, README, login, presentación). Las dos de apoyo son tonos para superficies concretas. En el microcopy cotidiano manda el lenguaje del producto: tarjeta, columna, sprint, lead principal, emulación.

---

## 3. Identidad verbal

### 3.1 Descriptor y tagline

- **Descriptor (fijo, D-35):** **«Tablero de equipo»**. No se cambia. Uso: título de pestaña («Relevo — Tablero de equipo»), línea de marca en login e invitación, README y primera exposición en cualquier material.
- **Tagline:** opciones, con recomendación.

| Opción | Texto | Dónde se usa | Valoración |
|---|---|---|---|
| **A (recomendada)** | **«El trabajo cambia de manos; el registro queda.»** | README (bajo el H1), presentación, pie opcional de login/invitación | 8 palabras; dice relevo y dice registro; sobria, sin adorno; se sostiene en el tiempo. |
| B | «Cada tarea en su estado; cada cambio, con registro.» | README, presentación | Más funcional y literal; buena si el operador prefiere no narrar. |
| C | «El relevo del equipo, en orden.» | Presentación, materiales impresos | Corta y de marca, pero roza el eslogan de gestión. |
| D | Sin tagline (sólo descriptor) | — | Válido para el mínimo absoluto; se pierde la idea rectora en materiales externos. |

**Recomendación:** opción A. **Regla dura:** ningún tagline se muestra en el header de la app ni en el tablero; la UI diaria usa sólo el descriptor cuando hace falta contexto.

### 3.2 Elevator pitch (47 palabras)

> Relevo es un tablero de tareas por estado para equipos internos. Cada equipo tiene su tablero, su sprint activo y su zona horaria; cada cambio queda registrado y el mando del equipo se traspasa sin huecos: un lead principal y, si hace falta, un sucesor en preparación.

### 3.3 Mensajes clave por audiencia

| Audiencia | Mensaje clave | Apoyo | Dónde vive |
|---|---|---|---|
| **Member** | «Su trabajo, en orden y a la vista: mueva sus tarjetas, bloquéelas con motivo y sepa qué sigue.» | Ve sólo sus tarjetas y sus contadores; el bloqueo exige motivo y vuelve a la columna de origen; puede solicitar categorías para su equipo. | Login, invitación, estados vacíos, ayuda contextual. |
| **Lead** | «El equipo completo a la vista, el sprint a tiempo y el relevo asegurado.» | Ve todas las tarjetas del equipo, programa y cierra sprints, invita y da de baja miembros, gestiona categorías; el cierre ocurre a las 23:59 de la zona horaria del equipo. | Páginas de gestión, correos internos de adopción, README. |
| **Admin / operador** | «Todo lo que cambia queda registrado; la consola administra sin intervenir el tablero.» | Cuentas, equipos, leads (principal y en preparación), categorías globales, log inmutable; emulación de solo lectura auditada; sin correo saliente ni tiempo real. | Consola admin, README, documentación de operación. |

### 3.4 Principios de microcopy (coherentes con el tono formal/neutro vigente)

1. **Usted formal o impersonal.** «Ingrese con su correo y contraseña.» «Se requiere un motivo para bloquear la tarjeta.» Nunca voseo ni tuteo.
2. **El error dice qué pasó, por qué y qué hacer a continuación.** Sin culpar al usuario, sin «Oops» ni «Algo salió mal», sin exclamaciones.
3. **Lo irreversible se dice llano y con la consecuencia exacta.** El botón nombra verbo + objeto («Cerrar sprint», «Promover sucesor a principal»), nunca «OK» ni «Aceptar»; el foco inicial queda en «Cancelar».
4. **El dato exacto manda.** Fechas, horas, zona horaria, IDs y contadores en mono con números tabulares; nada de «hace poco» ni «aprox.».
5. **Sin adornos verbales.** El éxito se dice en una línea; nada de «¡Listo!», mayúsculas sostenidas ni emojis.
6. **Consistencia léxica.** Se usan los términos de §3.5; no se inventan sinónimos creativos para variar.
7. **Presente y voz activa, frases de hasta 20 palabras.** «Relevo» es nombre propio, no verbo ni saludo.
8. **La metáfora vive en la marca, no en el microcopy.** El relevo se cuenta en el README y en el login; las pantallas hablan de tarjetas, columnas y sprints.

### 3.5 Léxico propio

| Concepto | Sí se usa | No se usa | Nota |
|---|---|---|---|
| App | «Relevo» | «la app», «la plataforma», «Tablero» como nombre | Nombre propio, sin artículo. |
| Sucesión de lead | «relevo» (documentación), «Lead principal», «Lead en preparación», «Promover sucesor a principal», «Retirar sucesor» | «jefe», «líder», «team lead», «sucesor» como etiqueta visible | «Sucesor» se admite en texto de ayuda («Designe un sucesor para poder cambiar de lead»), no en etiqueta. |
| Sprint | «sprint activo / programado / cerrado / temporal», «cerrar sprint», «fecha de fin» | «iteración», «ciclo», «período», «turno» | «Turno» pertenece a la narrativa de marca, no a la UI. |
| Tarjeta | «tarjeta», «tarjeta bloqueada», «motivo del bloqueo», «columna de origen», «desbloquear» | «tarea», «ticket», «card», «post-it», «ítem», «pausada», «stuck» | «Tarea» se admite en texto divulgativo («tablero de tareas»), no como etiqueta. |
| Emulación | «emulación», «Emulando a X — solo lectura», «Solo lectura» | «modo fantasma», «suplantar», «simular», «ver como» (en etiquetas) | La banda y el chip usan el texto exacto del design-system. |
| Personas | «cuenta» (identidad), «miembro» (membresía), «dar de baja» (del equipo), «desactivar cuenta» | «usuario» en etiquetas visibles, «borrar cuenta», «eliminar» | Nunca «borrar» ni «eliminar» para cuentas: se desactivan. |
| Invitación | «invitación», «enlace de un solo uso», «revocar invitación» | «reenviar invitación», «invitar por correo» | No hay correo saliente: el enlace se copia y se comparte. |
| Categorías | «categoría global», «categoría del equipo», «solicitud de categoría» | «etiqueta», «tag», «label», «tipo» | «Solicitud» con estados pendiente / aprobada / rechazada. |
| Registro | «log de auditoría», «registro de auditoría» | «historial de actividad», «tracking» | Inmutable y de lectura exclusiva del admin. |
| Acciones destructivas | «dar de baja», «cerrar sprint», «revocar lead», «promover sucesor a principal», «retirar sucesor», «desactivar cuenta», «resetear contraseña» | «finalizar», «terminar», «quitar», «kickear» | Sólo estas llevan el acento `#C2410C`. |
| Tono prohibido | — | «potenciar», «sinergia», «revolucionar», «ágil», «inteligente», «mágico», «seamless», «productividad» | Ni en UI ni en documentación de marca. |

### 3.6 Ejemplos cortos

**Header (member / lead):**
- Wordmark: `Relevo` (IBM Plex Sans 600, 16 px; sin tagline).
- Título de pestaña: `Relevo — Tablero de equipo`.
- Contexto: selector `Equipo`, navegación por rol, `Actualizado hace 12 s`, menú de usuario.

**Login:**
- Línea de marca: `Relevo · Tablero de equipo`.
- Título: `Iniciar sesión`.
- Bajada: `Ingrese con su correo y contraseña.`
- Pie: `Acceso restringido a cuentas autorizadas.`
- Variante opcional con tagline (si el operador elige Q1-A): segunda línea del pie `El trabajo cambia de manos; el registro queda.`

**Invitación (`/invite/{token}`):**
- Línea de marca: `Relevo · Invitación`.
- Título: `Invitación a {Equipo}`.
- Bajada: `Ha sido invitado a unirse al equipo {Equipo}.`
- Pie: `Enlace de un solo uso.`
- Inválida: `La invitación no es válida o ya fue utilizada.` / `El enlace es de un solo uso y puede haber vencido. Solicite una nueva invitación al lead del equipo.`

**Vacío (tablero, member):**
- `Aún no hay tarjetas en este sprint.`
- `Cree la primera tarjeta para empezar.`
- Botón: `Nueva tarjeta`.

**Confirmación destructiva (ejemplo de consecuencia exacta):**
- Título: `Cerrar sprint`.
- Texto: `El sprint quedará cerrado y no se podrá reabrir. Lo completado pasará al histórico; lo no completado pasará al sprint siguiente en la misma columna.`
- Botones: `Cancelar` (foco inicial) / `Cerrar sprint`.

---

## 4. Identidad visual (conceptos)

> Esta sección define conceptos y especificaciones para que el rol `ui` (o un imprentero) las ejecute. No se escribió ni modificó código. La app real usa SVG y CSS, nunca imágenes generadas (§4.7).

### 4.1 Concepto: wordmark e isotipo

**Wordmark.** «Relevo» en IBM Plex Sans SemiBold (600), caja de oración, tinta `#1E293B`. No hay logotipo dibujado ni mascota (D-35). La marca es tipográfica: la personalidad la cargan la fuente, el peso y el espacio en blanco.

**Isotipo (favicon actual).** Dos cuadrados iguales desplazados en diagonal: el de tinta (`#1E293B`, arriba a la izquierda) entrega; el de petróleo (`#0F4C5C`, abajo a la derecha) recibe. El solape de las esquinas es el relevo: el testigo que pasa de una mano a otra. El avance en diagonal (abajo-derecha) es el mismo sentido del tablero (To-do → Completed). Dos formas, dos colores de la paleta, cero naranja.

**Cómo evolucionarlo sin perder sencillez.** No se redibuja: se formaliza como sistema.

| Parámetro | Valor |
|---|---|
| Grilla | 32 × 32 unidades |
| Cuadrado | 14 × 14 unidades, sin radio, relleno plano |
| Posiciones (esquina superior izquierda) | Cuadrado 1: (4, 4) tinta `#1E293B` · Cuadrado 2: (14, 14) petróleo `#0F4C5C` |
| Desplazamiento | 10 unidades en x y en y |
| Solape | 4 × 4 unidades; el cuadrado de petróleo se dibuja encima, opaco, sin transparencia ni mezcla |
| Margen en la caja | 4 unidades por lado (24 unidades de ancho total) |
| Área de resguardo | 4 unidades alrededor (≈ 1/6 del ancho del icono); nada la invade |
| Tamaño mínimo digital | 16 px (favicon); 24 px en barra o ficha; 32 px en avatar o app |
| Tamaño mínimo impreso | 8 mm de ancho total |
| Variante clara (por defecto) | Tinta `#1E293B` + petróleo `#0F4C5C` sobre fondo claro |
| Variante oscura (futura, a validar con el modo oscuro) | `#EDEDEF` + `#7DD3FC` sobre `#121215`; no usar en v1 |
| Variante a una tinta | Todo en tinta: el cuadrado inferior se recorta con un halo de 2 unidades para que las dos piezas no se fusionen |
| Prohibido | Rotar, invertir el orden de colores, redondear, delinear, añadir degradado, sombra, brillo, animación o un tercer elemento |

Lectura a 16 px: cuadrados de 7 px con solape de 2 px y margen de 2 px; sigue leyéndose como dos piezas. No hace falta simplificar más.

### 4.2 Anatomía de marca y lockups

| Pieza | Definición | Uso |
|---|---|---|
| **Wordmark** | «Relevo», IBM Plex Sans 600; tracking `-0.01em` (16 px) / `-0.02em` (24–40 px); tinta | Header de la app, consola admin, login, invitación, README, papelería |
| **Descriptor** | «Tablero de equipo», IBM Plex Sans 400, `--ink-2`, 0,6–0,75 × el tamaño del wordmark; en impreso puede ir en Plex Mono 500, mayúsculas, 11 px equivalentes, tracking `0.08em` | Junto al wordmark sólo en primera exposición; nunca dentro del wordmark |
| **Isotipo** | Dos cuadrados desplazados (§4.1) | Favicon, marca de agua de login/invitación (opcional, Q4), papelería, stickers, sello, avatar |
| **Lockup horizontal** | Isotipo a la izquierda (alto igual a la altura de mayúscula del wordmark, o 20 px con wordmark de 16 px) + 8 px de separación + wordmark | README, presentación, papelería, señalética, redes |
| **Lockup vertical** | Isotipo arriba + 8 px + wordmark debajo centrado; descriptor debajo a 12 px | Sticker cuadrado, sello, portada de documento |
| **Wordmark solo** | «Relevo» | Header de la app y de la consola admin (densidad), pie de login/invitación |

**Regla de convivencia con el diseño actual:** en el header de 48 px manda el wordmark solo (sin isotipo, sin descriptor): espacio denso y la marca ya tiene contexto. El lockup completo se reserva a login, invitación, README y piezas impresas.

### 4.3 Color y regla del naranja

- **Paleta de marca:** tinta `#1E293B`, petróleo `#0F4C5C`, blanco `#FFFFFF`, fondo `#F4F6F9`, panel `#EAEEF3`, bordes `#CBD5E1` / `#64748B`, texto secundario `#475569`. Es la misma paleta de la UI: no se agrega ningún color nuevo.
- **La marca usa sólo tinta + petróleo + blanco.** El isotipo y el wordmark nunca llevan un tercer color.
- **Naranja de seguridad `#C2410C`: no es color de marca.** No aparece en el wordmark, el isotipo, el favicon, la papelería, los stickers, la ropa, la señalética ni las redes. Su único territorio es la UI, en las acciones destructivas tipificadas en `design-system.md` §6.3 (dar de baja a un miembro, cerrar sprint, revocar/promover/retirar lead, desactivar cuenta, resetear contraseña) y sus diálogos de confirmación. En materiales impresos el naranja no existe.
- **Futuro modo oscuro (fuera de v1):** la marca invertida se documenta pero no se usa hasta que exista el tema oscuro (ver §4.1).

### 4.4 Tipografía de marca

| Rol | Fuente | Peso | Detalle |
|---|---|---|---|
| Wordmark | IBM Plex Sans | 600 | Caja de oración, tracking negativo leve |
| Descriptor | IBM Plex Sans | 400 | `#475569`; en impreso puede ir en Plex Mono 500 versalita con tracking `0.08em` |
| Rótulos de piezas impresas y etiquetas de marca | IBM Plex Mono | 500 | Mayúsculas, tracking `0.08em`, 11 px equivalentes |
| Cuerpo de documentos de marca | IBM Plex Sans | 400 / 600 | La misma escala de la UI (11/12/14/16/20/24/32/40) |

Sin serif, sin manuscritas, sin itálicas, sin Inter ni Roboto, sin lettering a medida. La fuente se autoaloja (OFL); no hay CDN.

### 4.5 Aplicaciones de marca

| Aplicación | Especificación | Estado |
|---|---|---|
| **Pestaña del navegador** | Título `Relevo — Tablero de equipo` (raya con espacios); `meta description` `Relevo — Tablero de equipo: tablero de tareas por estado para equipos.`; favicon SVG de dos cuadrados; opcional `meta name="theme-color" content="#F4F6F9"` | Implementado en `web/index.html`; `theme-color` es sugerencia opcional |
| **Login** | Panel centrado de 400 px, regla superior de 2 px tinta; línea de marca `Relevo · Tablero de equipo`; sin imagen ni fondo decorativo. Opcional (Q4): isotipo de 20 px sobre la línea de marca | Implementado (variante opcional pendiente de decisión) |
| **Invitación `/invite/{token}`** | Línea de marca `Relevo · Invitación`; el nombre del equipo manda en el título (`Invitación a {Equipo}`); pie `Enlace de un solo uso.` Misma variante opcional de isotipo | Implementado |
| **README** | H1 `Relevo — Tablero de equipo`; primer párrafo ya describe el producto y la marca; sin banner de imagen generada; el README es texto | Implementado; enlace a este dossier en §12 (sugerido a `docs`) |
| **Pantalla / tablero** | Header de 48 px con wordmark solo; consola admin con wordmark + tag «Administración»; columnas con rótulos mono en inglés (To-do / In Progress / Blocked / Completed) | Implementado; no se toca |
| **Piezas impresas opcionales** | Sticker troquelado 70 × 70 mm, lockup vertical, 2 tintas; sello de goma 40 × 40 mm, 1 tinta; tote de algodón con lockup horizontal, 2 tintas (especificación en §4.6) | Sólo si el operador elige Q7-B/C |
| **Avatar / redes (si alguna vez se usa)** | Isotipo al 60 % del ancho sobre tinta `#1E293B`, sin texto; o sobre blanco con borde de 1 px `#CBD5E1` | No aplica en v1; documentado |

### 4.6 Especificación de serigrafía (para piezas impresas de marca)

> Regla general: **cero degradados y cero fotografías** en la marca. Formas planas al 100 %. Si una aplicación futura exigiera trama, requiere una separación explícita (§4.6, halftone) y nunca se aplica al isotipo ni al wordmark.

| Parámetro | Textil (tote, remera) | Papel / vinilo (sticker, afiche, tarjeta) |
|---|---|---|
| Tintas | **2 tintas directas**: INK `#1E293B` y PETROLEUM `#0F4C5C` (variante de 1 tinta: INK con recorte de 2 uds) | **2 tintas directas**: INK `#1E293B` y PETROLEUM `#0F4C5C` (o 1 tinta para sello) |
| Separaciones | 1 archivo vectorial por tinta, 100 % de cobertura, sin tintas compuestas ni transparencias; las capas no se solapan (el cuadrado de petróleo lleva un halo de recorte de 2 uds sobre el de tinta si el soporte lo requiere) | Igual |
| Línea mínima | 1,2 mm de trazo positivo / 1,0 mm de contraforma | 0,5 mm / 0,4 mm |
| Texto mínimo | Altura de mayúscula 3 mm (wordmark mínimo 8 mm de alto de mayúscula) | Altura de mayúscula 2 mm (wordmark mínimo 6 mm) |
| Separación mínima entre elementos | 1,0 mm | 0,5 mm |
| Halftone | **No permitido** en la marca. Si se usara para una imagen ajena a la marca: separación explícita, 1 sola tinta, trama de puntos redondos a 45°, 45–55 lpi, rango 20–80 % | **No permitido** en la marca. Igual criterio si se usara |
| Marcas de registro y corte | 4 cruces de registro + marcas de corte, a 5 mm del área de impresión; sangrado 3 mm | Igual |
| Sustrato | Algodón natural o blanco (tote 380 × 420 mm; remera estándar) | Vinilo blanco (sticker), papel mate 120–250 g (tarjeta, afiche), goma (sello) |
| Área de impresión | Tote: 280 × 280 mm centrada, a 100 mm del borde superior; remera: 250 × 300 mm | Sticker: 70 × 70 mm troquelado, arte 60 × 60 mm + 3 mm de sangrado; A4: 180 × 260 mm; sello: 40 × 40 mm |
| Piezas | Tote y remera: lockup horizontal (isotipo + wordmark + descriptor en Plex Mono versalita, petróleo) | Sticker: lockup vertical. Sello: isotipo a 1 tinta. Tarjeta: wordmark + descriptor, tinta sobre blanco |

### 4.7 Prompt pack (exploración y referencia; no se usa como entregable final)

**Regla de uso.** Los prompts siguientes son para **explorar, comparar y presentar** conceptos ante el operador (imagen de referencia, tablero de marca, hoja de construcción). La app real usa **SVG y CSS** (isotipo en `<svg>`, wordmark en IBM Plex Sans real, variables CSS de la paleta); **nunca** se exporta una imagen generada al producto, al repo ni a una imprenta. Cualquier pieza impresa se dibuja en vector con la especificación de §4.6. Los modelos de imagen no escriben tipografía con fidelidad: el wordmark de los prompts es una referencia de composición; el definitivo se compone en IBM Plex Sans.

**Negative prompt global (agregar a todos):**

```text
negative prompt: gradients, purple-to-blue gradient, neon, glow, glassmorphism, blur, soft drop shadows, 3D render, bevel, emboss, rounded corners, pill shapes, squircle, stock icons, emoji, mascot, cartoon, illustration, serif font, script font, handwriting, distorted letterforms, misspelled text, extra symbols, orange (#C2410C), busy background, texture, grunge, grain, lens flare, watermark, device mockup, people, perspective skew
```

**Prompt 1 — Hoja de construcción del isotipo (logo / símbolo)**

```text
Purpose: logo construction sheet for a minimal geometric brand mark for "Relevo", a sober team task board.
Medium and format: flat vector-style graphic, square 1:1, 2048 x 2048 px, pure white background (#FFFFFF), no mockup, no paper texture.
Subject: two identical solid squares, 14 units each, on a 32 x 32 unit grid with 4-unit outer margins: first square at x4 y4 in ink #1E293B, second square at x14 y14 in petroleum teal #0F4C5C; they overlap by 4 units and the petroleum square is opaque on top, no blend, no transparency.
Composition: centered construction sheet; thin 1 px light grey (#CBD5E1) grid lines showing the 32-unit module; one large primary mark; below it a small scale row showing the same mark at 64, 32 and 16 px equivalent; one extra cell with the single-ink variant: both squares in #1E293B, the lower square separated by a 2-unit white knockout gap.
Colour limit: exactly two inks (#1E293B and #0F4C5C) plus white and #CBD5E1 grid lines; no orange.
Do: crisp edges, flat fills, geometric precision, Swiss grid, generous white space, print-specimen clarity.
Do not: rounded corners, outlines, shadows, 3D, glow, gradients, textures, letters inside the mark, extra symbols, mockups.
```

**Prompt 2 — Estudio de wordmark y descriptor**

```text
Purpose: typographic wordmark study for "Relevo".
Medium and format: flat typographic specimen, landscape 3:2, 2400 x 1600 px, pure white background, print-like, no mockup.
Subject: the word "Relevo" set in IBM Plex Sans SemiBold (600), sentence case, tight tracking (-0.01 em), ink #1E293B: one dominant instance, left-aligned on a 12-column Swiss grid; beneath it the same word repeated in a row at 40, 32, 24 and 16 px-equivalent sizes on a shared baseline; descriptor "Tablero de equipo" in IBM Plex Sans Regular (400), 0.6x the wordmark size, ink-secondary #475569, placed under the dominant wordmark.
Composition: asymmetrical Swiss editorial layout, top-left aligned, thin #CBD5E1 hairline guides, generous white space; three small micro-labels in IBM Plex Mono Medium, uppercase, letter-spaced 0.08 em, 11 px-equivalent, colour #475569: "WORDMARK / 600", "DESCRIPTOR / 400", "IBM PLEX SANS".
Colour: only #1E293B, #475569, #CBD5E1 on #FFFFFF; black-and-white first.
Do: authentic IBM Plex Sans letterforms, flat, sober, typographic archive feeling.
Do not: custom lettering, swashes, underline, icons, all-caps wordmark, italic, a second typeface, effects, colour accents.
```

**Prompt 3 — Serigrafía a dos tintas: tote y sticker (arte y separación)**

```text
Purpose: two-colour screen-print artwork and separation sheet for the "Relevo" brand mark on a cotton tote bag.
Medium and format: flat print-ready artwork, portrait 3:4, A4 artboard 210 x 297 mm with 300 dpi-equivalent crisp edges, white background, no photography, no fabric mockup, no perspective.
Print area: 280 x 280 mm centred print field for a natural cotton tote, shown 1:1 with 20 mm inner safe area; 3 mm bleed outside the artboard; four registration crosshairs and 5 mm crop marks in the corners.
Artwork: horizontal lockup: small two-square isotipo at left (ink #1E293B square top-left, petroleum #0F4C5C square bottom-right, 2 mm white knockout gap between overlapping edges), 8 mm gap, wordmark "Relevo" in IBM Plex Sans SemiBold (600) with 38 mm cap-height-equivalent in ink #1E293B; below, descriptor "TABLERO DE EQUIPO" in IBM Plex Mono Medium, uppercase, 6 mm cap height, 0.08 em tracking, petroleum #0F4C5C.
Separations: exactly 2 spot inks, INK #1E293B (layer 1) and PETROLEUM #0F4C5C (layer 2); every element 100 % solid; no tints, no halftone, no gradients; the two inks never overlap.
Do: bold simple shapes, minimum line 1.2 mm, minimum gap 1.0 mm, crisp vector edges, flat solid fills, technical spec-sheet layout.
Do not: orange, gradients, halftone dots, photographic detail, distress texture, shadows, extra colours, more than 2 inks, tote-bag photo.
```

**Prompt 4 — Papelería: A4 y tarjeta (dos tintas)**

```text
Purpose: brand stationery concept for "Relevo": A4 letterhead and 85 x 55 mm business card, flat print layout.
Medium and format: landscape 4:3, 2400 x 1800 px, pure white paper, straight-on view, no perspective mockup, no desk props, no shadows.
Layout: left area shows the A4 sheet with a 2 px ink top rule; top-left the two-square isotipo (20 mm, #1E293B + #0F4C5C, 2-unit white knockout gap), 8 mm gap, wordmark "Relevo" in IBM Plex Sans SemiBold (600) at 14 mm, descriptor "Tablero de equipo" in IBM Plex Sans Regular (400) at 5 mm in #475569 beneath; a 0.5 pt hairline divider in 20 % tint of ink; right side a blank writing area with a faint 12-column grid in #CBD5E1; footer micro-label in IBM Plex Mono Medium, uppercase, 4 mm, 0.08 em tracking, 55 % tint of ink.
Right area shows the business card: wordmark alone at top-left, name and role lines in sans as placeholders, no invented contact data.
Colour: 2 spot inks only, INK #1E293B and PETROLEUM #0F4C5C, plus paper white and 20 %/55 % tints of ink; no orange.
Do: Swiss editorial restraint, hairline rules, hard 0–2 px corners, generous margins, exact hex/swatch labels as tiny annotations.
Do not: gradients, photography, icons, rounded corners, shadows, colours beyond the two inks.
```

**Prompt 5 — Tablero de marca para revisión (brand board)**

```text
Purpose: single brand overview board for internal review of the "Relevo" identity; not a product mockup.
Medium and format: flat editorial Swiss layout, landscape 16:9, 2560 x 1440 px, background #F4F6F9, no devices, no people, no photos, no UI screens.
Content blocks on a 12-column grid with 1 px #CBD5E1 borders and 0–2 px corner radii: (1) lockup of the two-square isotipo plus wordmark "Relevo" in IBM Plex Sans SemiBold (600) #1E293B with descriptor "Tablero de equipo" in #475569; (2) the isotipo enlarged as a construction diagram on a 32-unit grid in #CBD5E1 lines; (3) five flat colour swatches with hex labels in IBM Plex Mono 11 px: #F4F6F9, #FFFFFF, #EAEEF3, #1E293B, #0F4C5C; (4) type pair labels "IBM PLEX SANS 600" and "IBM PLEX MONO 500"; (5) a small favicon row at 32 and 16 px; (6) one short line of text in Spanish: "El trabajo cambia de manos; el registro queda." in IBM Plex Sans Regular #475569.
Colour limit: #F4F6F9, #FFFFFF, #EAEEF3, #CBD5E1, #1E293B, #0F4C5C, #475569 only; no orange.
Do: telemetry-lab precision, flat fills, mono uppercase micro-labels with 0.08 em tracking, generous white space, rectilinear structure.
Do not: gradients, glass panels, blur, shadows, 3D, floating cards, bento gallery, purple-blue, emoji, stock icons, orange accent, decorative illustrations.
```

**Uso recomendado de los prompts:** Prompt 1 y Prompt 2 para validar construcción y wordmark; Prompt 5 para una lámina de revisión; Prompt 3 y Prompt 4 sólo como referencia de composición para piezas impresas, que después se dibujan en vector con §4.6. Nunca sustituyen al SVG/CSS de la app.

---

## 5. Guía de aplicación a la UI actual

### 5.1 Qué NO se cambia (sistema validado)

- Tokens y paleta «Tormenta en el mar» (`--bg #F4F6F9`, `--surface #FFFFFF`, `--surface-2 #EAEEF3`, `--border #CBD5E1`, `--border-strong #64748B`, `--ink #1E293B`, `--ink-2 #475569`, `--link`/`--focus #0F4C5C`, semánticos y tintes).
- Regla del naranja `#C2410C`: sólo acciones destructivas (design-system §6.3) y sus diálogos; nunca en marca, navegación, foco ni decoración.
- Tipografía IBM Plex Sans + IBM Plex Mono autoalojada; escala 11/12/14/16/20/24/32/40; números tabulares; rótulos mono en mayúscula.
- Radios 0–2 px, bordes duros de 1 px, sin sombras en superficies; composición en 3 capas (60/30/10) y vidrio sólo en modales, popovers, menús, toasts y banda de emulación.
- Iconos SVG propios de trazo 1.5 px; sin ilustraciones, sin emojis.
- Movimiento 120/200 ms, sin rebote; realce breve de tarjeta movida; `prefers-reduced-motion`.
- Estructura «laboratorio + paneles»: 4 columnas fijas, panel con encabezado, sidebar admin de 224 px, header de 48 px, banda de emulación de 40 px.
- Pestañas y estados en inglés (`To-do`, `In Progress`, `Blocked`, `Completed`); interfaz en español formal/neutro.
- Sin modo oscuro en v1; sin tiempo real (polling 30 s); sin correo saliente.
- Textos de marca ya implementados: título `Relevo — Tablero de equipo`, `web/index.html` meta description, línea de marca en login e invitación, wordmark en `TopBar`, `AdminShell`, `TeamShell`, `NoTeamsPage`, favicon SVG.
- Identificadores técnicos intactos: base/servicio `tablero`, cookie `tablero_session`, proyecto `Tablero.Api`, compose `name: tablero`.
- Las maquetas `docs/design/v1`, `v1.1`, `v1.2` quedan como historial con «Tablero»; no se editan.

### 5.2 Qué SÍ puede reforzar la marca (detalles concretos y baratos)

| Propuesta | Dónde | Costo | Comentario |
|---|---|---|---|
| `meta name="theme-color" content="#F4F6F9"` | `web/index.html` | 1 línea | Pinta la barra del navegador en móvil/tableta con el fondo de la app. |
| Isotipo de 20 px sobre la línea de marca en login e invitación | `LoginPage`, `InvitePage` | SVG inline reutilizado; sin imagen | Opcional (Q4-B). Refuerza la marca en el primer contacto sin tocar el header ni el layout. |
| Título de pestaña por sección: `{Sección} · Relevo` (p. ej. `Sprints · Relevo`) | router / `document.title` | Bajo | Opcional; si no, mantener `Relevo — Tablero de equipo` en toda la app. No mezclar ambos formatos. |
| Enlace a `docs/brand/CONCEPTOS.md` en README §12 y mención en §11 (estructura) | `README.md` | Texto | Lo ejecuta `docs` cuando el operador apruebe este dossier. |
| `apple-touch-icon` 180 × 180 e iconos 192/512 | `web/public` | Bajo, sólo si se instala como PWA | Fuera de v1; el isotipo escala bien. |
| Revisión de consistencia léxica (lead principal / lead en preparación; tarjeta vs. tarea; sucesor sólo en ayuda) | textos de la SPA | Revisión puntual | Sin cambio de diseño; alinear con §3.5. |
| `aria-label` del enlace del wordmark: «Relevo — inicio» (si no lo tiene ya) | `TopBar`, `AdminShell`, `TeamShell`, `NoTeamsPage` | 1 atributo | Sólo accesibilidad; el texto visible sigue siendo «Relevo». |

### 5.2.1 Sitio de presentación (ADR-11, D-36; comunitario por ADR-12, D-37)

- **Dónde:** sitio estático en `/sitio/` (`web/public/sitio/`), servido por el `web` existente; maqueta revisable en `docs/design/sitio-v1/` (presentación base, aprobada) y **`docs/design/sitio-v2/`** (comunidad + descarga/instalación) antes de implementar.
- **Audiencia (D-37):** comunidad y equipos que instalan Relevo en su propio servidor (on-premise/LAN, VPS o Docker local). El sitio es **solo presentación y descarga**; no es una demo ni un SaaS alojado.
- **Marca y tono:** portada con isotipo de dos cuadrados, wordmark «Relevo», descriptor «Tablero de equipo» y **tagline A** («El trabajo cambia de manos; el registro queda.») sólo en la portada (nunca en el header ni en el tablero de la app); territorio «El turno que se hereda» como eje narrativo de las secciones; el tagline no se repite como cabecera de cada sección.
- **CTA y descarga (ADR-13, D-38):** CTA principal «Descargar Relevo» → archivo fuente de la etiqueta `v1.0.0` en GitHub (`https://github.com/Magh97/Relevo/archive/refs/tags/v1.0.0.zip`, nunca una URL supuesta ni «próximamente»), CTA secundario «Cómo instalar» → sección 05; enlaces de repo `https://github.com/Magh97/Relevo` y licencia MIT (`LICENSE`); no hay CTA «Abrir Relevo» a `localhost`. La landing se publica gratis en GitHub Pages (`https://magh97.github.io/Relevo/`) sin dominio propio por ahora: **Q6** queda registrado con el riesgo de colisión aceptado sin inversión; no se invierte en registro/dominio sin búsqueda formal si el proyecto crece; MIT no concede derechos de marca. La instalación soportada es Docker Compose; no se promete un clic, instalador nativo, correo saliente ni hosting gestionado.
- **Contenido:** beneficios y reglas trazables a D-01…D-37/ADR; nada de cifras, testimonios, clientes ni capturas con datos reales inventados; sin emojis; español formal/neutro; límites de v1 declarados; en la instalación, secretos de desarrollo claramente marcados solo-desarrollo.
- **Simplificación admitida para el sitio:** al ser una presentación externa a la app, se permite una **portada editorial** con jerarquía tipográfica y composición propia (siempre dentro de la paleta «Tormenta en el mar», bordes duros, radios 0–2 px, sin sombras decorativas, sin ilustraciones ni imágenes generadas), a diferencia de la UI diaria, donde el tagline no entra. Regla del naranja igual: `#C2410C` no es color de marca ni decorativo.
- **Prohibido:** fuentes o CDN externos, scripts inline (CSP), analítica/cookies, formularios (el único recurso remoto admitido es el `href` de descarga a la release), `noindex`/«uso interno» en la versión comunitaria, prometer tiempo real/correo/métricas fuera de v1, prometer SaaS/demo alojada/un clic, o publicar la página/marca fuera de la LAN sin licencia y búsqueda formal Q6.
- **Primer inicio guiado (ADR-14, D-39):** cuando exista el wizard `/setup`, la landing podrá mencionar en la sección 05 que la primera ejecución se completa en el navegador («primer inicio guiado»), sin cambiar estructura, tagline ni promesas; en la pantalla `/setup` de la app la marca es la línea «Relevo · Tablero de equipo» como en login, sin tagline (Q1: tagline sólo en portada del sitio/README) y sin el naranja de seguridad como color decorativo.

### 5.3 Qué evitar

- Imágenes generadas por IA en la app, el README o el repo; banners, portadas o «hero» para una herramienta interna.
- Taglines o eslóganes dentro del header, del tablero, de los estados vacíos o de los diálogos: la UI diaria es descriptiva.
- Naranja `#C2410C` en el isotipo, el favicon, botones primarios, enlaces, foco, banderas o decoración.
- Redibujar el isotipo, animarlo, rotarlo, redondearlo, darle sombra o convertirlo en mascota o personaje.
- «RELEVO» en mayúsculas sostenidas como wordmark; IBM Plex Mono como wordmark; tipografía a medida; serif; lettering decorativo.
- Renombrar «Tablero» a «Relevo» en identificadores técnicos, base de datos, cookie o namespaces.
- Introducir términos de la narrativa («turno», «testigo», «posta», «carrera») en etiquetas o mensajes de la UI.
- Editar las maquetas de `docs/design/v1…v1.2` para poner la marca; si se quiere vista previa, va en una versión nueva (Q8-B).
- Modo oscuro, animaciones de marca, splash screen, onboarding ilustrado o gamificación (rachas, insignias, confeti) en v1.

---

## 6. Decisiones que necesita el operador

| # | Decisión | Opciones | Recomendación |
|---|---|---|---|
| **Q1** | **Tagline** | A. «El trabajo cambia de manos; el registro queda.» · B. «Cada tarea en su estado; cada cambio, con registro.» · C. «El relevo del equipo, en orden.» · D. Sin tagline | **A**, con uso sólo en README, presentación y pie opcional de login/invitación; nunca en header ni tablero. |
| **Q2** | **Territorio conceptual** | A. Principal «El turno que se hereda», con apoyos «La bitácora del equipo» (auditoría/histórico) y «La estación de trabajo» (estados/telemetría) · B. «La bitácora del equipo» como principal · C. «La estación de trabajo» como principal · D. Sin territorio narrativo, sólo descriptor | **A.** |
| **Q3** | **Isotipo** | A. Formalizar el actual (grilla 32, variantes 1 tinta / claro / futuro oscuro, lockups, área de resguardo) sin cambiar el dibujo · B. Dejarlo sólo como favicon, sin sistema documentado · C. Rediseñarlo | **A.** Mascota y logotipo dibujado: no (ya D-35; no se reabre). |
| **Q4** | **Lockup en login e invitación** | A. Mantener la línea de marca textual actual (cero cambio) · B. Agregar isotipo de 20 px sobre «Relevo · Tablero de equipo» en login e invitación · C. Agregar isotipo de 16 px junto al wordmark del header | **A** para v1; **B** si se desea reforzar el primer contacto con costo casi nulo. **C** no: el header de 48 px es denso y ya tiene contexto. |
| **Q5** | **Descriptor** | A. «Tablero de equipo» en pestaña, login, invitación, README y primera exposición; en el header de la app sólo «Relevo» (ya implementado) · B. «Relevo · Tablero de equipo» también en el header · C. Otro descriptor («Tablero de tareas», «Tablero de equipo interno») | **A.** |
| **Q6** | **Colisión si se publica** | A. Mantener «Relevo» como nombre interno y no publicar marca (D-35) · B. Si se publica: antes de invertir, búsqueda formal de registro (clases 9 y 42) y de dominio; decidir entonces entre «Relevo» con su riesgo o la reserva «Posta» / «Trasiego» · C. Registrar ahora «Relevo» + isotipo | **A** mientras sea interna. Si cambia el escenario: **B** como paso previo obligatorio; **C** no sin búsqueda formal y asesoría legal. |
| **Q7** | **Aplicación impresa** | A. Sólo documentar (sin piezas físicas) · B. Set mínimo: sticker troquelado 70 × 70 mm y sello de goma 40 × 40 mm (1–2 tintas, §4.6) · C. Tote de algodón serigrafiado a 2 tintas, 280 × 280 mm | **A** para v1; **B** si se quiere material físico mínimo. |
| **Q8** | **Maqueta v1.3 con la marca** | A. No ahora: la app ya implementa wordmark, favicon y título; las maquetas son historial · B. Vista estática nueva (login + tablero con marca) para revisión visual · C. Además actualizar la portada del README | **A** ahora. **B** (y **C**) sólo si se quiere ver la marca aplicada en una maqueta; se encarga a `ui` en una tarea aparte, sin tocar `v1…v1.2`. |

**Decisión del operador (2026-12-17):** Q1=A · Q2=A · Q3=A · Q4=A (se mantiene la línea de marca textual en login/invitación; sin isotipo añadido en v1) · Q5=A · Q6=A (nombre interno; si se publica, B como paso previo) · Q7=A (sin piezas impresas por ahora) · Q8 = B + C (se crea la maqueta `docs/design/v1.3` con la marca Relevo —en curso por otro agente— y se actualiza la portada de este README).

---

## 7. Fuentes y evidencia usada

**Leído en el repo (2026-12-17):**

- `docs/ACLARACIONES.md` — decisiones D-01 a D-35, §8 (D-33, D-34) y §9 (D-35: nombre, descriptor, colisiones declaradas, alternativas rechazadas).
- `README.md` — descripción del producto, reglas de negocio, §14 fuera de alcance; línea de marca ya presente.
- `docs/design/v1.2/design-system.md` — filosofía, paleta, tipografía, componentes, lista de acciones destructivas (§6.3), copy de estados (§9.9), lead principal y en preparación (§9.11), manifiesto anti-slop (§12).
- `docs/design/v1.2/NOTAS.md` y `docs/design/v1.2/CUESTIONARIO.md` — dirección validada por el operador; respuestas de personalidad, color, tipografía, marca, tono.
- `docs/ARQUITECTURA.md` (encabezado, ADR-01 a ADR-10, §1) — topología y ADR-10 (sucesión de lead), para no contradecir identificadores técnicos.
- `web/index.html`, `web/public/favicon.svg`, `web/src/styles/base.css` (`.wordmark`), `web/src/pages/LoginPage.jsx`, `web/src/pages/InvitePage.jsx` y búsqueda de «Relevo / favicon / wordmark» en `web/` — estado actual de la marca en la app.

**Búsquedas web (2026-12-17, señales de colisión, no asesoría legal):**

- `Relevo software empresa relevo.cc relevo.uno` — confirma `relevo.cc` activo (gestión, automatización, desarrollo a medida y software sectorial; Buenos Aires).
- `"Relevo" app tablero tareas equipo` — halla app «Relevo» de notas/tareas en Microsoft Store, `getrelevo.app` (calendario de turnos), `jacktrident.com/apps/relevo` (tareas y turnos), «Relevo App» (App Store / Google Play) y el plugin «relevo» en glama.ai.
- `Relevo diario deportivo español relevo.com` — confirma `relevo.com`, diario deportivo digital (Vocento), lema «El testigo del deporte».

**No verificado en esta sesión:**

- Disponibilidad real de dominios (`relevo.com`, `.app`, `.io`, `.dev`, `.es`) y handles sociales: no se consultó WHOIS ni registradores; se asume ocupación.
- Registros de marca (INPI, IMPI, USPTO, EUIPO, OEPM) y anterioridades: no consultados.
- `relevo.uno`, `relevoapp.com.ar`, `relevosports.com`, `relevo.app`: provienen de la búsqueda previa citada en D-35; no se re-verificaron.
- Tipografía: no se verificó la disponibilidad de los `.woff2` de IBM Plex en el entorno; la app ya define las pilas y la autoalojada está declarada en el design-system.
- Rendimiento real del favicon a 16 px en navegadores: valorado por geometría (§4.1); no se probó en Chrome/Firefox en esta sesión.

**Límites:** este dossier es una evaluación de marca y un conjunto de recomendaciones; no constituye asesoría legal ni de registro marcario. No se modificó código, configuración, tests ni git; el único archivo escrito es `docs/brand/CONCEPTOS.md`.
