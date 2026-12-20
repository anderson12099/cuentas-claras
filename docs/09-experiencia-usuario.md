# Fase 9 — Experiencia de usuario

> Depende de `05-requisitos-funcionales.md`, `07-arquitectura-tecnologica.md` y
> `08-modelo-datos.md` (Fases 4-8, cerradas). Este documento define el flujo de registro rápido
> de gasto, las pantallas principales, la navegación, los estados vacíos/carga/error y los
> requisitos de accesibilidad — la base sobre la que se construye el resto del MVP.
>
> **Regla 9 de `CLAUDE.md`**: el flujo de registrar un gasto desde el celular en menos de 10
> segundos es la interacción más importante del producto. Todo lo demás en este documento está
> subordinado a esa prioridad.

## 0. Estado actual — HECHO (ya implementado, no es diseño propuesto)

Antes de diseñar lo que falta, se deja constancia de lo que ya existe en código (rama
`mergeCalidad`), para no rediseñarlo dos veces:

- **Login / Registro** (`src/app/login/`): una sola pantalla con toggle de modo (no dos rutas
  separadas), construida con Supabase Auth + `react-hook-form` + `zod`.
  - **Layout**: split-panel en pantallas ≥768px (`md:`) — panel izquierdo con gradiente de marca
    propio (`--brand-gradient-*`, tokens en `globals.css`, tono teal/azul oscuro, no un color
    tomado de ninguna referencia externa) + logo + tagline; panel derecho con la tarjeta de
    formulario. En mobile el panel de marca se oculta y el logo aparece dentro de la tarjeta.
  - **Formulario**: campo Nombre solo visible en modo registro; Correo y Contraseña en ambos
    modos; validación con `zod` (`loginSchema`/`registerSchema`); estado de error "llamativo"
    (borde sólido 2px rojo, ícono de alerta a la derecha, etiqueta y mensaje en rojo — no un
    anillo difuso); íconos de contexto a la izquierda (`Mail`, `User`, `Lock`); toggle
    mostrar/ocultar contraseña; botón con estado `loading` (spinner + auto-disable, evita doble
    submit).
  - **Tipografía**: Manrope (pesos 400-800) en toda la app, no una fuente distinta para
    encabezados vs. cuerpo — el contraste se logra con peso, no con familia.
  - **Sistema de diseño centralizado**: `src/config/theme.ts` (marca + mapa de tokens
    semánticos → variable CSS) y `src/config/messages.ts` (copys de auth) como fuente única —
    ningún componente tiene un string o un color sueltos.
  - **Componentes reutilizables ya construidos**: `Logo`, `BrandPanel`, `IconInput`,
    `PasswordInput`, `FormField` (envuelve `Field`/`FieldLabel`/`FieldError` de shadcn),
    `SecurityNotice`, `Button` (con variantes + prop `loading`).
- **Dashboard placeholder** (`src/app/page.tsx`): lista los titulares del usuario autenticado
  (confirma que RLS filtra correctamente) y botón de cerrar sesión. **No es el dashboard final**
  — se reemplaza con lo definido en §3.1 de este documento.
- **Trigger de titular automático** (`0002_auto_titular.sql`): al registrarse, se crea un
  `Titular` con el nombre indicado — cubre el paso 1 del caso de uso 0.

Todo lo que sigue en este documento es **diseño propuesto (INTERPRETACIÓN/RECOMENDACIÓN)**, aún
no construido, salvo que se indique lo contrario.

## 1. Flujo de registro rápido de gasto (<10s) — RECOMENDACIÓN, prioridad máxima

Basado en el caso de uso 1 (`04-casos-de-uso.md`) y su criterio de aceptación: completar el
registro en menos de 10 segundos, con el **monto como único campo obligatorio**.

### 1.1 Punto de entrada

- Botón de acción flotante (**FAB**), visible desde cualquier pantalla del área autenticada, fijo
  en la esquina inferior derecha en mobile y en la barra de navegación en desktop (ver §2).
- Al tocarlo, se abre un **panel deslizante desde abajo (bottom sheet)** en mobile, o un **diálogo
  centrado** en desktop — no una navegación a otra ruta, para no perder contexto ni tiempo de
  carga.

### 1.2 Campos, en orden de aparición

1. **Monto** — único campo obligatorio. Input grande (tipográficamente el elemento dominante de
   la pantalla), `inputmode="decimal"` para forzar teclado numérico en mobile, con foco
   automático al abrir el panel. Formato de miles en vivo (`$ 45.000`), sin símbolo de moneda
   editable (COP fijo, ver `00-plan-trabajo.md` §3.2).
2. **Tipo** (gasto/ingreso) — segmented control de dos opciones, "Gasto" preseleccionado (es el
   caso de uso más frecuente).
3. **Categoría** — fila de chips horizontal con scroll, mostrando las 4-6 categorías más usadas
   por el titular activo (no un `<select>` con todas — reduce toques). Un chip "Otra" abre la
   lista completa. Ninguna preseleccionada por defecto: se declara como **SUPUESTO** que no
   conviene autoseleccionar una categoría (podría guardarse mal sin que el usuario lo note); a
   confirmar con uso real si conviene preseleccionar la más frecuente.
4. **Cuenta** — mismo patrón de chips, con la cuenta más usada por el titular activo
   preseleccionada (a diferencia de categoría: aquí sí hay una cuenta "obvia" en la mayoría de
   los casos — típicamente una sola cuenta de efectivo o débito de uso diario).
5. **Fecha** — hoy por defecto, no visible como campo expandido; un texto pequeño "Hoy" que abre
   un selector de fecha solo si se toca.
6. **Descripción** — opcional, colapsada como placeholder de una línea ("Agregar nota..."), no
   ocupa espacio visual si no se usa.
7. **Guardar** — botón de ancho completo, fijo en la parte inferior del panel (alcance del
   pulgar en mobile), con el mismo patrón `loading` ya construido en `Button`.

Con monto + tipo + guardar (los únicos tres toques imprescindibles, ya que categoría/cuenta/fecha
traen valores por defecto), el registro cumple el objetivo de <10s.

### 1.3 Confirmación y deshacer

- Al guardar: el panel se cierra, aparece un **snackbar/toast** en la parte inferior:
  "Guardado — $45.000 en Mercado" con una acción **Deshacer** visible por ~5 segundos (cubre el
  flujo alternativo del caso de uso 1: "el usuario deshace el registro inmediatamente después de
  guardar").
- El saldo de la cuenta y las cifras del dashboard se actualizan **sin recargar la página**,
  siempre por una consulta nueva al backend (revalidación), nunca sumando/restando el monto en el
  estado del cliente — el saldo mostrado nunca se calcula en el frontend (regla 2 y 8 de
  `CLAUDE.md`).
- "Deshacer" ejecuta la anulación (caso de uso 4: nunca borrado físico), no un `DELETE`.

### 1.4 Errores

- Monto vacío o no numérico: el botón "Guardar" queda deshabilitado hasta que el monto sea
  válido (validación en cliente, espejada en backend) — no se llega a mostrar un error después
  de intentar guardar, se previene antes.
- Error de guardado en backend (conexión, sesión expirada, etc.): banner rojo dentro del panel
  (mismo patrón visual "llamativo" ya construido en el login: borde/ícono/texto en rojo), sin
  cerrar el panel ni perder lo ya escrito.

## 2. Navegación

- **Selector de titular**: persistente en la parte superior de toda pantalla autenticada (no
  solo el dashboard) — nombre del titular activo + ícono de flecha, abre una lista para cambiar
  o ver el **consolidado**. Cambiar de titular no dispara ninguna re-autenticación (caso de uso
  0, criterio de aceptación).
- **Mobile** (`<768px`): barra de navegación inferior fija con 4-5 destinos — Dashboard,
  Movimientos, **FAB central** (registrar), Obligaciones (agrupa deudas + moto + préstamos
  cuando entren), Más (ahorros, categorías, titulares, cerrar sesión).
- **Desktop** (`≥768px`): barra lateral fija a la izquierda en vez de barra inferior, mismos
  destinos. El panel con gradiente de marca (`BrandPanel`) es exclusivo de las pantallas
  públicas de login/registro — dentro del área autenticada la barra lateral usa los tokens
  neutros normales de la app (`background`/`card`/`border`), no el gradiente, para no competir
  visualmente con los datos financieros que es lo que el usuario necesita leer con claridad.
- Esta arquitectura de navegación es **RECOMENDACIÓN**, no hay una decisión previa del usuario
  al respecto — queda abierta a ajuste cuando se construya.

## 3. Pantallas principales (texto, no mockup visual — se construyen directamente en código)

### 3.1 Dashboard

- Encabezado: selector de titular + toggle "Individual / Consolidado".
- Tarjetas de cifras clave: saldo total, disponible, comprometido, ahorrado, deuda pendiente.
  **Pendiente explícito**: la fórmula exacta de "disponible" vs. "comprometido" vs. "patrimonio
  neto" no está definida todavía (`08-modelo-datos.md` §19) — estas tarjetas no se implementan
  con datos reales hasta que esa pregunta tenga respuesta; mientras tanto, si se necesita un
  dashboard de prueba, se limita a **saldo total** y **deuda pendiente** (los dos únicos valores
  ya definidos con fórmula clara en la vista `titular_dashboard`).
- Lista de los últimos 5-10 movimientos, con acceso directo a "Ver todos" (pantalla de
  Movimientos).
- Accesos rápidos (tarjetas pequeñas) a Moto y Ahorros si el titular tiene datos activos ahí.

### 3.2 Movimientos

- Lista cronológica (más reciente primero), agrupada visualmente por fecha.
- Filtros: fecha, categoría, cuenta, tipo, texto libre — combinables (caso de uso 18). Chips de
  filtros activos siempre visibles cuando hay alguno aplicado (criterio de aceptación del caso
  18: nunca debe ser ambiguo qué filtro está activo).
- Tocar un movimiento abre el mismo formulario del registro rápido, pre-rellenado, más una
  sección de historial de cambios (caso de uso 23) si el movimiento fue editado antes.

### 3.3 Moto

- Tarjeta de resumen: saldo de financiación, cuota pactada, cuotas restantes, próxima fecha de
  pago.
- Dos acciones: "Registrar cuota" y "Registrar abono a capital" (caso 11 y 11b) — dos flujos
  distintos, no un único formulario con un switch fácil de pasar por alto (mismo principio
  aplicado al caso 9/10 de préstamos).
- Historial de pagos con el snapshot saldo antes/después de cada fila (igual que se modeló en
  `08-modelo-datos.md` §9) — el historial de cuotas ya pagadas nunca cambia cuando se hace un
  abono a capital.

### 3.4 Titulares

- Lista simple de titulares (activo/archivado), botón "Agregar titular" (solo nombre, sin datos
  de acceso — caso de uso 0), acción de archivar con confirmación.

## 4. Estados vacíos, de carga y de error

- **Vacío**: cada lista (movimientos, deudas, moto, ahorros) tiene un estado vacío con un texto
  breve orientado a la acción ("Aún no registras gastos — toca + para el primero") en vez de una
  tabla en blanco. No se usa una ilustración genérica de stock por ahora (mantiene el principio
  de evitar decoración sin función — regla 8 de `CLAUDE.md`); si más adelante se agrega
  ilustración, debe ser coherente con la marca, no un ícono de librería suelto.
- **Carga**: listas y tarjetas del dashboard usan *skeletons* (placeholders con la misma forma
  del contenido final) en vez de un spinner centrado — reduce el salto visual cuando llega el
  dato real. Las acciones puntuales (guardar, iniciar sesión) usan el `loading` de `Button` ya
  construido (spinner inline + auto-disable), no un skeleton.
- **Error**: mismo patrón visual ya validado en login — borde/ícono/texto en rojo, mensaje
  específico cuando el backend lo da (nunca un "Error desconocido" genérico si hay información
  mejor disponible) y una acción de reintentar cuando aplica (listas) o de no perder lo escrito
  (formularios).
- **Offline / sin conexión**: **no resuelto en este documento** — depende de la tolerancia
  offline que se defina en `11-tiempo-real-sincronizacion.md` (fase pendiente); por ahora se
  asume conexión activa y, si falla, se aplica el estado de error genérico de arriba. No se
  promete ningún comportamiento offline que la arquitectura no soporte todavía (regla 11 de
  `CLAUDE.md`).

## 5. Accesibilidad

- **Ya aplicado en login** (verificar que se replique en cada pantalla nueva): `aria-invalid` en
  campos con error, `role="alert"` en mensajes de error y `role="status"` en avisos informativos,
  `aria-label` en botones de solo ícono (toggle de contraseña), foco visible (`focus-visible`)
  en todo elemento interactivo, nunca solo color para indicar estado (el error siempre lleva
  ícono + texto, no solo un borde rojo).
- **Contraste de color**: los tokens de marca (`--primary`, `--destructive`, `--success`, etc.)
  se eligieron para dar contraste suficiente sobre fondo blanco/oscuro, pero **no se ha corrido
  todavía una verificación automatizada de contraste (WCAG AA, 4.5:1 para texto normal)** contra
  los valores finales — se deja como **RECOMENDACIÓN pendiente**: correr una auditoría (p. ej.
  Lighthouse o axe) antes de dar por cerrada cualquier pantalla, no asumir que "se ve bien" basta.
- **Objetivo táctil**: los inputs actuales miden 36px de alto (`h-9`); para el botón "Guardar"
  del registro rápido y el FAB, que son las acciones más repetidas del producto, se recomienda un
  mínimo de 44×44px (guía de accesibilidad táctil estándar), aunque sea mayor que el resto de la
  UI — a implementar explícitamente en esos dos componentes, no heredar el tamaño por defecto de
  `Button`.
- **Teclado numérico**: `inputmode="decimal"` en el campo Monto (no `type="number"`, que en
  varios navegadores muestra flechas de incremento innecesarias para montos de dinero).
- **Navegación por teclado**: pendiente de revisión explícita del orden de tabulación en el
  bottom sheet/diálogo de registro rápido cuando se construya — no se puede verificar antes de
  tener el componente real.

## Cierre de esta fase

- **Decisiones tomadas**: flujo de registro rápido de gasto definido campo por campo, con el
  monto como único obligatorio y valores por defecto para categoría/cuenta/fecha, cumpliendo el
  criterio de <10 segundos; patrón de confirmación con "Deshacer"; arquitectura de navegación
  (bottom nav mobile / sidebar desktop + selector de titular persistente); el gradiente de marca
  se confirma exclusivo de las pantallas públicas de auth, no de la app autenticada; patrones de
  estado vacío/carga/error unificados con lo ya construido en login.
- **Supuestos pendientes de confirmar**: si conviene preseleccionar una categoría por defecto en
  el registro rápido (se dejó sin preseleccionar, a revisar con uso real); tamaño exacto de
  objetivo táctil para FAB/botón guardar (44px propuesto, no confirmado con el usuario).
- **Riesgos detectados**: (1) las tarjetas de dashboard dependen de una fórmula de
  disponible/comprometido/patrimonio neto aún no definida (`08-modelo-datos.md` §19) — bloquea
  la implementación completa del dashboard, no solo su diseño; (2) el estado offline queda sin
  resolver hasta `11-tiempo-real-sincronizacion.md` — cualquier implementación del registro
  rápido antes de esa fase debe asumir conexión activa y fallar de forma visible, no silenciosa;
  (3) no se ha verificado contraste de color de forma automatizada — riesgo de accesibilidad no
  confirmado, solo diseñado con la intención de cumplirlo.
- **Entregables generados**: este documento.
- **Próxima etapa recomendada**: construir el **módulo de movimientos** (registro rápido +
  dashboard mínimo con saldo total/deuda pendiente, los dos valores ya definidos) como la
  siguiente porción vertical real del producto, usando este documento como especificación de
  UX — es la interacción más importante del producto (regla 9 de `CLAUDE.md`) y ya hay
  autenticación y aislamiento por titular funcionando para construirla sobre una base sólida.

## 6. Auditoría UX/UI y módulo de Ajustes (2026-12-19)

> Alcance: auditoría del código real de `src/app/(app)/**`, `src/app/login/**`,
> `src/components/app/**`, `src/components/forms/**`, `src/config/theme.ts` y
> `src/app/globals.css` (rama `main`, commit `a16c58b`), más las migraciones de `supabase/`
> cuando hizo falta comprobar cómo se relacionan los registros. Las pantallas autenticadas se
> auditaron **solo sobre el código** (sin sesión real). `/login` se verificó además en un navegador
> headless a 390×844 y 1280×800: capturas, envío vacío para ver los errores y medición de la caja
> de cada control con `getBoundingClientRect`. Los contrastes se **calcularon** convirtiendo los
> tokens OKLCH de `globals.css` a sRGB y aplicando la fórmula de WCAG 2.1. Es una medición
> matemática de los tokens, no una corrida de Lighthouse/axe sobre la app autenticada (esa sigue
> pendiente, ver §5).
>
> Etiquetas: **HECHO** (verificado en código o en navegador), **REQUISITO** (lo dijo el usuario),
> **SUPUESTO** (a confirmar), **RECOMENDACIÓN** (propuesta). Nada de esta sección está construido
> todavía.

### 6.1 Eje #1: cómo se crean, muestran y corrigen los registros

> **REQUISITO del usuario** (2026-12-19, vía coordinador): *"más importante que la tarjeta de
> crédito es cómo se manejan los registros y cómo se muestran — es confuso actualmente"*. Esta
> subsección va primero por esa razón. Todo lo marcado HECHO se verificó leyendo el código y las
> migraciones; nada se supuso.

#### 6.1.1 Inventario: hoy hay 5 tipos de registro, cada uno con su propio ciclo (HECHO)

| Registro | Tabla | Dónde se crea | Dónde se ve | Corrección | ¿Aparece en Movimientos / Gasto / Saldo del dashboard? |
|---|---|---|---|---|---|
| Gasto / ingreso | `transaction` | FAB → diálogo `AddTransactionDialog` (solo en Inicio y Movimientos) | `/movimientos` (agrupado por mes, con totales) + "Últimos movimientos" del dashboard (`TransactionList`) | "Anular" en cada fila, con `window.confirm`; "Deshacer" en el toast. **No se puede editar** (`transaction-actions.ts` solo tiene crear y anular). | Sí: es la única fuente de esas cifras |
| Abono a deuda | `debt_payment` (sin `account_id` ni `transaction_id`, `0001_initial_schema.sql:109-116`) | Formulario inline en `/deudas/[id]` | Historial plano en el detalle (sin agrupar por mes, sin signo, sin ícono) | "Deshacer" en cada fila, **sin confirmación** (`debt-detail.tsx:82-91`) | **No** |
| Pago de moto (cuota o abono a capital) | `motorcycle_payment` (RPC `register_motorcycle_payment`) | Formulario inline en `/moto/[id]` con un chip de tipo | Historial plano: "Cuota · $X" + interés o cuotas restantes | "Deshacer" **solo en el último** pago activo (`motorcycle-detail.tsx:344`; tiene sentido porque la amortización es secuencial), sin confirmación | **No** |
| Gasto de mantenimiento de moto | `motorcycle_expense` | Segundo formulario inline en `/moto/[id]` | Agrupado por mes con subtotal (mismo criterio que Movimientos) | "Anular" con confirmación | **No** |
| Aporte / retiro de ahorro | `savings_contribution` | Formulario inline en `/ahorros` | Historial plano con signo +/− y verde en aportes | "Anular" con confirmación | No en Movimientos ni en Gasto/Saldo; **sí** en la barra "Futuro" del presupuesto (`app/(app)/page.tsx:101-112,160-163`) |

Además: los registros anulados **no se muestran en ningún historial** (todos filtran
`estado='activo'`). El dato se conserva en la base (regla 17 cumplida a nivel de datos), pero el
usuario no ve rastro de que algo se anuló. "Historial de ediciones" (`EditHistoryList`) existe
solo para la **entidad** deuda o moto (cambios a sus datos maestros), no para sus registros.

#### 6.1.2 Por qué hoy resulta confuso (HECHO → impacto de UX)

1. **Un mismo hecho de dinero vive en un solo módulo y no aparece en los demás.** Pagar la cuota de
   la moto o abonar a una deuda no aparece en Movimientos, no suma al "Gasto del período" y no
   baja el "Saldo del período". El usuario tiene dos salidas y las dos confunden: no registrarlo
   como gasto (y el dashboard dice que gastó menos de lo real) o registrarlo **dos veces** a mano,
   en el módulo y con el FAB, sin ningún vínculo entre ambos registros (si anula uno, el otro
   queda).
2. **Cinco maneras de pintar una fila.** Título: descripción o categoría (Movimientos), monto
   (Deudas), "Tipo · monto" (Moto), nombre de categoría (mantenimiento), tipo (Ahorros). Signo:
   −/+ (Movimientos, Ahorros), sin signo (Deudas, Moto, mantenimiento). Ícono de dirección: solo
   Movimientos. Agrupación por mes: Movimientos y mantenimiento sí; Deudas, pagos de moto y Ahorros
   no.
3. **Tres verbos para "quitar un registro".** "Anular" (con confirmación), "Deshacer" (sin
   confirmación, deudas y moto) y "Deshacer" (en el toast, con otro significado: revertir lo
   recién guardado). Los dos primeros hacen lo mismo en la base de datos (`estado='anulado'`).
4. **Corregir = anular y volver a crear**, sin enlace entre el original y la corrección. Un
   movimiento con el monto mal escrito no se puede editar (§3.2 pedía "tocar para editar con
   historial"), y el rastro de lo anulado no es visible.
5. **El punto de entrada varía por módulo.** El FAB solo aparece en Inicio y Movimientos (decisión
   del 2026-10-01). En Deudas, Moto y Ahorros el formulario está incrustado en la página de
   detalle, en otra posición. En `/moto/[id]` hay dos formularios seguidos (pago y mantenimiento)
   con el mismo estilo de botón "Guardar…".
6. **"Deuda pendiente" del dashboard no incluye el crédito de la moto.** La vista
   `titular_dashboard` solo suma `debt.saldo_pendiente` (`0001_initial_schema.sql`, vista
   `titular_dashboard`); el saldo de financiación de la moto (~$2,78 M de Alejandra) no entra en
   esa cifra, aunque el usuario lo vive como una deuda.

#### 6.1.3 Cuestiones de reglas financieras → para el Business Analyst (NO se resuelven aquí)

| # | Cuestión (HECHO que la origina) | Pregunta para el BA |
|---|---|---|
| BA-1 | Abonos a deuda, pagos de moto y gastos de mantenimiento no generan `transaction` (no hay FK ni trigger que lo haga). | ¿Un pago a una obligación es un **gasto del período** (sale plata de la cuenta) y debe contar en Gasto, Saldo y presupuesto? Si es así, ¿se crea automáticamente un movimiento vinculado o se enlaza a uno existente? |
| BA-2 | Los aportes de ahorro cuentan en la barra "Futuro" del presupuesto, pero no en Gasto ni en Saldo. Si el usuario además registra con el FAB un gasto de una categoría clasificada como `futuro`, ese dinero suma **dos veces** en "Futuro". | ¿Un aporte de ahorro sale del Saldo del período? ¿Cómo se evita el doble conteo con una categoría "Ahorro"? |
| BA-3 | `deuda_pendiente` excluye `motorcycle.saldo_financiacion`. | ¿"Deuda pendiente" debe incluir el crédito de la moto (y los préstamos cuando existan)? |
| BA-4 | Abono a capital vs. cuota se eligen con un chip en el mismo formulario; un error cambia el recálculo de plazo. | ¿Hace falta una confirmación específica del efecto ("quedarán N cuotas") antes de guardar un abono a capital? |
| BA-5 | Corregir un movimiento obliga a anular y volver a crear. | ¿Se permite **editar** monto, fecha o categoría de un registro (con auditoría, regla 17), o la política es solo anular y recrear? Esto cambia el diseño de la fila (6.1.4). |

#### 6.1.4 Propuesta: un modelo único de "registro" y una lista reutilizable (RECOMENDACIÓN)

**Modelo de presentación común** (es de UI, no de base de datos: cada módulo sigue con su tabla).
Todo registro se muestra con los mismos 6 campos:

| Campo | Regla | Ejemplos |
|---|---|---|
| `titulo` | Lo que el usuario reconoce primero: descripción, si no categoría, si no tipo | "Mercado Éxito", "Cuota moto", "Abono — Banco X", "SOAT", "Aporte" |
| `contexto` | Una línea gris: módulo u origen · cuenta o detalle · fecha | "Moto · interés $45.000 · 12 dic" |
| `monto` | Siempre con signo desde el punto de vista del bolsillo del titular: **−** sale, **+** entra. Abonos, cuotas y mantenimiento son **−**; retiro de ahorro **+**, aporte **−** (SUPUESTO ligado a BA-2) | −$225.000 |
| `direccion` | Ícono ↗ sale / ↙ entra (el que ya usa `TransactionList`) + color: `foreground` si sale, `success` si entra. El signo y el ícono garantizan que el estado no dependa solo del color | |
| `estado` | activo / anulado. Los anulados se muestran **tachados y atenuados con la etiqueta "Anulado"**, ocultos por defecto detrás de un interruptor "Mostrar anulados" en cada historial | |
| `acciones` | Un único menú por fila (botón `⋯` de 44×44, `aria-label="Acciones de {titulo}"`) con "Anular" (siempre con confirmación) y "Editar" (solo si BA-5 lo aprueba). Excepción explícita: en los pagos de moto, "Anular" solo está habilitado en el último, con un texto que explica por qué | |

**Componente único** (RECOMENDACIÓN de implementación, generaliza lo que ya existe): extender
`TransactionList` a un `RecordList` que reciba `RecordRow[]` con esos 6 campos y una función
`onAnular(id)`, con agrupación por mes y subtotal opcional (lo que hoy hacen a mano
`movimientos/page.tsx` y `motorcycle-detail.tsx:94-103`). Así se sustituyen las cinco listas
actuales sin reescribir la lógica de cada módulo: cada página solo convierte sus filas a
`RecordRow`.

**Vocabulario único** (copy en `config/messages.ts`):

- **Anular**: quitar un registro del cálculo sin borrarlo. Siempre con confirmación: "¿Anular
  {titulo} por {monto}? Seguirá en el historial marcado como anulado."
- **Deshacer**: solo en el toast, durante unos segundos después de guardar.
- **Registrar {cosa}**: título de todo formulario de creación ("Registrar gasto", "Registrar
  abono", "Registrar pago de cuota", "Registrar abono a capital", "Registrar gasto de
  mantenimiento", "Registrar aporte").

**Creación coherente**: un mismo patrón de formulario en todos los módulos: monto grande
(`h-14 text-3xl`, como el registro rápido) → chips → fecha "Hoy" → descripción opcional →
botón de 44px. En los detalles (deuda, moto, ahorro), el formulario se abre desde un botón
primario "Registrar …" en lugar de estar siempre desplegado, para que el historial quede visible
arriba. El FAB **no cambia** (regla 9): sigue siendo el gasto diario a un toque. Hacer que el FAB
pueda registrar también un pago de obligación depende de BA-1.

**Trazabilidad visible entre módulos** (depende de BA-1, se diseña ahora para no rehacerlo):
si un pago de obligación genera un movimiento, la fila en Movimientos muestra el contexto
"Moto · Cuota" o "Deuda · Banco X" como enlace al detalle de origen. Anular desde cualquiera de
los dos lados anula ambos, y la confirmación lo dice explícitamente.

#### 6.1.5 Criterios de aceptación del eje #1

| Criterio verificable |
|---|
| R1. Las 5 listas (movimientos, abonos de deuda, pagos de moto, mantenimiento, aportes) usan el mismo componente: misma estructura de fila, signo −/+, ícono de dirección y formato de fecha (inspección del DOM: misma clase/`data-slot` raíz). |
| R2. Ningún historial ofrece "Deshacer" como acción de fila; la única acción de quitar se llama "Anular" y siempre pide confirmación (probarlo en los 5 historiales). |
| R3. Con "Mostrar anulados" activo, un registro anulado aparece tachado y con la etiqueta textual "Anulado"; no suma en ningún total visible. Desactivado, no aparece. |
| R4. Todos los historiales con más de un mes de datos se agrupan por mes con su subtotal. |
| R5. Todos los botones de acción de fila y de "Registrar …" miden ≥44px. |
| R6. Después de que el BA resuelva BA-1: registrar un pago de cuota de moto se refleja (o no, según su decisión) en Movimientos y en Gasto/Saldo del período, sin que el usuario deba registrarlo dos veces, y anular cualquiera de los dos lados deja ambos módulos coherentes. |
| R7. El registro rápido desde el FAB sigue completándose en <10s y sin pasos nuevos (regresión de la regla 9). |

### 6.2 Hallazgos generales priorizados (HECHO + RECOMENDACIÓN)

Severidad: **Alta** = bloquea o degrada la interacción principal, o incumple WCAG AA en un dato
financiero; **Media** = fricción real o incumplimiento AA en un elemento secundario; **Baja** =
consistencia o pulido. Los hallazgos sobre registros e historiales están en §6.1 y no se repiten
aquí.

#### Alta

| # | Pantalla / archivo:línea | Problema (HECHO) | Propuesta (RECOMENDACIÓN) |
|---|---|---|---|
| A1 | Registro rápido — `components/app/add-transaction-dialog.tsx:223` | El botón "Guardar" usa el tamaño por defecto de `Button` (`h-8` = 32px). §5 ya pedía ≥44px para este botón y no se aplicó. En `/login` se midió lo mismo: "Iniciar sesión" 326×**32**px, inputs de 36px. | `className="h-11 w-full text-base"` en el botón de envío del registro rápido y en el del login. No cambiar el `size="default"` global de `Button`. |
| A2 | Header móvil — `components/app/app-shell.tsx:91-96` | Por debajo de 640px, "Cerrar sesión" muestra solo el ícono. El texto está en un `<span class="hidden sm:inline">` y el ícono es `aria-hidden`, así que el **botón no tiene nombre accesible** (WCAG 4.1.2). Además mide 28px y queda junto al selector de titular: es fácil cerrar sesión por error. | Llevar "Cerrar sesión" a `/ajustes` (§6.3). En su lugar, un enlace con ícono de engranaje de 44×44 y `aria-label="Ajustes"`. |
| A3 | Dashboard, tarjeta Gasto — `components/app/gasto-period-card.tsx:55,71` | La alerta "Sin margen de ahorro" está en `text-warning` sobre blanco: contraste **2,03:1** (se requiere 4,5:1). | Usar el nuevo token `--warning-text` (§6.4) o una pastilla `bg-warning/15 text-warning-foreground` (≈13:1). |
| A4 | Dashboard, tarjeta Saldo — `components/app/balance-cards.tsx:31,44` | "Saldo bajo" (< $600.000) se indica **solo con color** (WCAG 1.4.1). El azul normal (`text-info`) da 4,18:1 a 20px semibold. | Cuando el saldo esté bajo, añadir el texto "Por debajo de $600.000" con ícono `AlertTriangle` (mismo patrón que la tarjeta Gasto). En estado normal, el monto va en `text-foreground`. |
| A5 | Toast "Deshecho" — `components/app/add-transaction-fab.tsx:267-275` | Se cierra con `onAnimationEnd`, pero el `div` no tiene ninguna animación, así que **nunca se cierra** hasta recargar y tapa contenido sobre la barra inferior. | Cerrarlo con el mismo `setTimeout` de 5s del toast de guardado (líneas 217-218). |

#### Media

| # | Pantalla / archivo:línea | Problema (HECHO) | Propuesta (RECOMENDACIÓN) |
|---|---|---|---|
| M1 | Registro rápido — `components/ui/dialog.tsx:63-72` | En móvil es un modal **centrado**, no el panel inferior de §1.1. Con el teclado numérico abierto (el monto tiene `autoFocus`), "Guardar" queda fuera de la vista dentro de `max-h-[85vh]`. | Solo en `AddTransactionDialog` y por debajo de `sm`: anclar el panel abajo y dejar "Guardar" fijo (`sticky bottom-0`). No tocar el `Dialog` global. |
| M2 | `add-transaction-dialog.tsx:133` | El `radiogroup` Gasto/Ingreso tiene `aria-label` = "Monto". | Etiquetarlo como "Tipo". |
| M3 | Inputs nativos a `text-sm`: `add-transaction-dialog.tsx:203`, campos de fecha en `debt-detail.tsx`, `motorcycle-detail.tsx` y `savings-goal-detail.tsx:238`, y `movimientos/page.tsx:83-84,153` | Con menos de 16px, **iOS Safari amplía la página** al enfocar el campo. El `Input` de shadcn ya lo evita (`text-base md:text-sm`); estos campos nativos no. | Usar `text-base md:text-sm`. |
| M4 | `components/app/chip-select.tsx:56` | Los chips miden ~32px de alto y son el control más usado del registro rápido. Tienen `role="radiogroup"`, pero cada chip es una parada de Tab y las flechas no hacen nada. | `min-h-11` en cada chip; tabindex itinerante y navegación con ←/→. |
| M5 | Barra inferior — `app-shell.tsx:101-119` | El destino activo se marca **solo con color** y sin `aria-current`; cada destino mide ≈40px de alto. | `aria-current="page"`, un indicador que no sea solo color (barra superior o peso de fuente) y `min-h-11`. |
| M6 | Dashboard — `app/(app)/page.tsx:192-197` | Falta "Ver todos" (§3.1): el texto `viewAll` existe en `messages.ts:132` pero no se usa. Si no hay movimientos, se muestra "No hay movimientos con estos filtros." aunque aquí no hay filtros, y `recentEmpty` tampoco se usa. | Añadir el enlace "Ver todos" y pasar a la lista un mensaje vacío propio del dashboard. |
| M7 | Dashboard — `config/messages.ts:129-130` | La pantalla muestra "(docs/08-modelo-datos.md §19)", una referencia interna. | Quitar esa nota de la interfaz. |
| M8 | Dashboard — `balance-cards.tsx`, `gasto-period-card.tsx:64-66` | "Saldo" es el neto del período, pero el selector de período está dentro de la tarjeta Gasto, y Saldo está junto a "Deuda pendiente", que no depende del período. | Llevar el selector a un encabezado común para Saldo y Gasto ("Diciembre 2026 ▾"); renombrar a "Saldo del período"; poner "Deuda pendiente — a hoy" en su propia fila. |
| M9 | Montos en `--success`: `transaction-list.tsx:89`, `movimientos/page.tsx:188`, `deudas/page.tsx:90`, `savings-goal-detail.tsx:281` | **3,73:1** sobre blanco. | Subir el contraste del token (§6.4). |
| M10 | Moto — formulario de pago en `motorcycle-detail.tsx` | Cuota y abono a capital comparten formulario y solo los distingue un chip; §3.3 pedía flujos separados (ver BA-4). | Bajo el chip, una línea que explique el efecto ("Abono a capital: reduce el plazo, no la cuota") y un botón que nombre el tipo ("Registrar abono a capital"). |
| M11 | Filtros — `movimientos/page.tsx:115-154` | Los `<select>` y el campo de búsqueda no tienen etiqueta (WCAG 3.3.2). A 390px, los 6 controles ocupan 3 filas antes del primer dato. | `aria-label` en cada control. Opcional (Baja): agruparlos detrás de un botón "Filtros (n)". |
| M12 | `app/layout.tsx:28` | `<html lang="en">`, verificado en el navegador. | `lang="es-CO"`. |

#### Baja

| # | Archivo:línea | Problema (HECHO) | Propuesta |
|---|---|---|---|
| B1 | `app-shell.tsx:74-89` | En escritorio, la navegación es una fila en el header, no la barra lateral de §2. | Aceptar lo construido: §2 queda superado en este punto. |
| B2 | `titular-switcher.tsx:367` | El `aria-label` reemplaza el nombre visible del titular (WCAG 2.5.3). | `"{nombre} — cambiar de titular"`. |
| B3 | `add-transaction-fab.tsx:218,257-263` | El toast "Deshacer" se cierra a los 5s sin poder pausarse (WCAG 2.2.1), y su botón no tiene área táctil. | Pausar el cierre al pasar el puntero o enfocar; `min-h-11` en el botón. |
| B4 | `movimientos/page.tsx:174-211`, detalles de deuda, moto y ahorros | Hay contenedores hechos a mano (`rounded-xl border p-3/p-4`) junto al componente `Card` del dashboard. | Usar `Card` en lo nuevo y migrar lo existente cuando se toque por otro motivo. |
| B5 | `globals.css:205` | `--subtle-foreground` da 3,23:1. | Ver §6.4. |
| B6 | Barras de progreso: `budget-section.tsx:51`, `deudas/page.tsx` | No tienen `role="progressbar"` (el texto de al lado ya da la cifra). | Añadir `role` y los `aria-value*`. |
| B7 | `/login` — `SecurityNotice` | Texto técnico ("row-level security"), visible en las capturas. | "Cada titular ve solo su propia información. La protección está en la base de datos, no solo en la app." |
| B8 | Confirmaciones con `window.confirm` | Funcionan, son accesibles y no requieren código. | Mantenerlas (evita sobreingeniería). |
| B9 | Documentación | `src/lib/budget.ts` y `0011_budget_groups.sql` citan una sección de presupuesto 50/20/20/10 en `05-requisitos-funcionales.md` que **no existe** (comprobado buscando el texto). | Avisar al coordinador (fuera del alcance de este documento). |

Verificado como correcto: foco visible en todos los controles revisados; errores con ícono, texto
y `role="alert"` (captura de `/login` en móvil); `inputmode="decimal"` en los montos; FAB de
56×56px con `aria-label`; un `h1` por pantalla; ningún error de consola ni petición fallida al
cargar `/login`.

### 6.3 Módulo de Ajustes — `/ajustes` (RECOMENDACIÓN; contenido = SUPUESTO)

El usuario **no ha dicho** qué debe ir en Ajustes. Cada ítem sale de algo que ya existe en el
código o que ya está documentado como pendiente, y **todos son SUPUESTO** hasta que él los
confirme (§6.6). La persistencia es una recomendación de UX: el modelo de datos lo decide el
especialista de backend.

**Navegación**: un enlace con ícono de engranaje de 44×44 en el header, en el lugar de "Cerrar
sesión", igual en móvil y en escritorio. `aria-current` en las rutas `/ajustes/*`. **No se añade
a la barra inferior** (ya tiene 5 destinos y a 390px no cabe otro). El FAB y su visibilidad no
cambian, así que el registro rápido sigue a un toque. Las subpáginas usan el mismo "← Volver" que
los detalles.

| Ítem | Dónde vive hoy (HECHO) | Persistencia recomendada | Alcance | Patrón de UI |
|---|---|---|---|---|
| **Titulares** → `/ajustes/titulares` (renombrar, agregar, archivar) | Solo "crear" y "cambiar", en `TitularSwitcher` (`app/(app)/actions.ts`). **No hay acción para renombrar ni para archivar**, aunque `titular.estado` admite `activo/archivado` (`0001_initial_schema.sql:15`). Caso real: "Jhon andersor" tiene una errata. | Base de datos (`titular`) | Login | Lista con "Renombrar" (diálogo con un `Input` de 60 caracteres como máximo) y "Archivar" (con confirmación; deshabilitado si es el único titular activo). El selector de titular solo lista los activos. |
| **Categorías** → `/ajustes/categorias` (crear, renombrar, archivar, grupo de presupuesto) | `category` es compartida por login y tiene `grupo_presupuesto` (`0011`). No hay pantalla para gestionarla: la clasificación se hizo por SQL. | Base de datos (`category`) | Login | Lista separada en Gasto e Ingreso; en las de gasto, un `<select>` de grupo (Necesidades / Futuro / Metas / Ocio / Sin clasificar). Un aviso cuenta las categorías de gasto sin clasificar, porque no suman al presupuesto. Se archivan, no se borran (regla 17). |
| **Presupuesto** (% 50/20/20/10) | Constante `BUDGET_GROUPS`, `src/lib/budget.ts:120-125`, marcada en el código como "pendiente editable por titular". | Base de datos | Titular activo (indicar "Se aplica a: {nombre}") | 4 campos numéricos con "%" y la suma en vivo. "Guardar" se deshabilita si la suma no da 100%, con el motivo escrito. Botón "Restablecer 50/20/20/10". |
| **Alertas**: saldo bajo ($600.000) y meta de ahorro (15%) | Constantes `SALDO_BAJO_UMBRAL` (`balance-cards.tsx:7`) y `META_AHORRO_PORCENTAJE` (`gasto-period-card.tsx:16`). | Base de datos | Titular activo | Monto en COP y porcentaje, con la nota "Cálculo informativo, no es asesoría financiera" (regla 16). |
| **Privacidad**: ocultar montos de ingreso | `localStorage` `cuentas-claras:hide-amount` mediante `useAmountVisibility` (`src/lib/amount-visibility.ts`). | Local (navegador): depende de quién mira la pantalla | Dispositivo | Interruptor (`role="switch"`) conectado al **mismo** hook que el ojito. Ayuda: "Solo en este dispositivo". |
| **Apariencia**: claro / oscuro / según el sistema | `next-themes` está instalado pero **no está conectado**: no hay `ThemeProvider` ni `useTheme`, y la clase `.dark` nunca se aplica. Los tokens `.dark` existen, pero no se ven en ninguna pantalla. | Local (`next-themes`) | Dispositivo | Selector segmentado (`ChipSelect`). **SUPUESTO de baja prioridad**: el usuario nunca lo pidió. Si no lo confirma, se omite. |
| **Apariencia de marca** (REQUISITO DEL USUARIO 2026-12-19): tipografía (6 fuentes curadas), color principal y de acento (4 temas de partida + hex), logo y nombre de la app | `user_settings` (`0017_apariencia.sql`), aplicada en el servidor por el layout de `(app)` (`src/lib/appearance.ts`) | Base de datos | Login (SUPUESTO: celular y web iguales) | Temas con franja de color, swatch nativo + hex, vista previa claro/oscuro en vivo, "Volver a los de siempre". El texto sobre principal/acento se elige negro o blanco (≥4,5:1) y el principal se aclara/oscurece solo lo necesario para leerse sobre el fondo. Colores semánticos y `/login` no cambian. |
| **Exportar** | `GET /movimientos/export`; sin filtros exporta todos los movimientos activos del titular activo (`src/lib/transactions.ts:42-48`). | No guarda nada | Titular activo | Un enlace "Exportar todos los movimientos (CSV)" que reutiliza esa ruta. Si BA-1 lleva los pagos de obligaciones a Movimientos, también saldrían en el CSV. |
| **Sesión** | `signOut` en `app/(app)/actions.ts:10`. | No guarda nada | Login | Correo de solo lectura y botón "Cerrar sesión" (`outline`, `h-11`, ancho completo), sin confirmación. |

Se dejan fuera a propósito (YAGNI): cambiar correo o contraseña, idioma o moneda (solo COP),
notificaciones (el módulo no existe) y "Acerca de".

### 6.4 Sistema visual: paleta y tipografía

**Lo que hay (HECHO)**: Manrope 400-800 como única familia (`--font-sans` y `--font-heading`); la
jerarquía se da con el peso. Geist Mono se carga, pero **ningún componente usa `font-mono`**. La
escala real es: `h1` `text-xl` en las listas y `text-lg` en los detalles, `h2` `text-sm
font-semibold`, cifras en `text-xl/2xl` (`text-3xl` en el monto rápido) y metadatos en
`text-xs` atenuado. El color de marca es teal (`--primary oklch(0.5 0.12 185)`), con neutros de
shadcn y los roles `success / warning / info / destructive`. El gradiente de marca solo aparece en
el login (lo confirman las capturas). `theme.ts` mapea cada rol a su token. Radio base
`0.625rem`.

**Contraste calculado** (claro: sobre blanco; oscuro: sobre `--background` / `--card`):

| Token | Claro | Oscuro | AA (4,5:1) |
|---|---|---|---|
| `--primary` | 5,38 | 8,49 / 7,69 | Cumple |
| `--primary-foreground` sobre `--primary` | 5,15 | — | Cumple |
| `--muted-foreground` | 4,73 | 7,63 / 6,91 | Cumple |
| `--destructive` | 4,76 | 6,84 / 6,19 | Cumple |
| `--info` | **4,18** | 6,99 / 6,32 | No cumple en claro |
| `--success` | **3,73** | 7,85 / 7,10 | No cumple en claro |
| `--subtle-foreground` | **3,23** | **4,08 / 3,69** | No cumple |
| `--warning` usado como texto | **2,03** | 10,44 / 9,44 | No cumple en claro |

**Ajustes (RECOMENDACIÓN)**: solo donde hay un problema medido; la marca no cambia.

1. En `:root`, `--success: oklch(0.52 0.13 145)` (≈5,2:1): mismo tono, más oscuro.
2. En `:root`, `--info: oklch(0.54 0.14 240)` (≈4,9:1), si se sigue usando como color de texto.
3. Nuevo token `--warning-text` (`:root oklch(0.48 0.11 70)` ≈6,7:1; en `.dark`, `var(--warning)`),
   registrado en `@theme inline` y en `theme.ts`. Regla: `--warning` se usa para fondos e
   indicadores; los textos de alerta usan `--warning-text`.
4. `--subtle-foreground` solo para elementos decorativos, o subirlo a `oklch(0.556 0 0)`.
5. Tipografía: se mantiene la familia. Quitar Geist Mono si no se le da uso. Usar `h1 text-xl`
   también en los detalles.
6. Tamaño táctil: `min-h-11` (44px) para acciones primarias, chips del registro rápido, la barra
   inferior y las acciones de fila. Los controles densos de solo lectura conservan `h-8/h-9`.

### 6.5 Criterios de aceptación (QA) de §6.2-6.4

Se verifican a 390×844 y a 1280×800. Los del eje de registros están en §6.1.5.

| Cambio | Criterio verificable |
|---|---|
| A1 | "Guardar" del registro rápido e "Iniciar sesión" miden ≥44px de alto (`getBoundingClientRect`). |
| A2 | En el árbol de accesibilidad del header, todos los botones y enlaces tienen nombre. Existe un enlace "Ajustes" de ≥44×44 que lleva a `/ajustes`. "Cerrar sesión" ya no está en el header. |
| A3 | Con gasto > 85% del ingreso, el texto de la alerta tiene ≥4,5:1 (axe/Lighthouse sin errores `color-contrast` en `/`). |
| A4 | Con saldo del período < $600.000 aparece el texto "Por debajo de $600.000" con ícono, y se distingue también en escala de grises. |
| A5 | Después de "Deshacer", el aviso desaparece solo en 6s o menos. |
| M1 | En móvil, con el teclado numérico abierto, "Guardar" se ve sin hacer scroll, y el registro sigue tomando menos de 10s. |
| M2 | El lector de pantalla anuncia el grupo como "Tipo". |
| M3 | En iOS Safari no hay zoom al enfocar los campos de fecha, mes, búsqueda ni los select (todos a ≥16px en móvil). |
| M4 | Los chips miden ≥44px de alto. Al grupo se entra con un solo Tab y ←/→ cambian la selección. |
| M5 | El destino activo tiene `aria-current="page"` y una marca visible que no es solo color. |
| M6 | El dashboard muestra "Ver todos"; sin movimientos, se lee el texto de `recentEmpty`. |
| M7 | Ningún texto visible contiene "docs/" ni "§". |
| M8 | El selector de período está en un encabezado común para Saldo y Gasto; "Deuda pendiente" dice "a hoy". |
| M9 | Los montos en `text-success` dan ≥4,5:1 en modo claro. |
| M10 | Al elegir "Abono a capital" se muestra el efecto y el botón dice "Registrar abono a capital". |
| M11 | Cada filtro de `/movimientos` tiene nombre accesible. |
| M12 | `document.documentElement.lang === "es-CO"`. |
| Ajustes — Titulares | Al renombrar "Jhon andersor", el nombre nuevo se ve en el header y en el saludo sin cerrar sesión. No se puede archivar el único titular activo. Un titular archivado no aparece en el selector y sus datos no se borran. |
| Ajustes — Categorías | Cambiar el grupo de una categoría cambia la barra del presupuesto en la que suma. El contador de "sin clasificar" coincide con la base de datos. Una categoría archivada desaparece de los chips, pero sigue visible en los movimientos antiguos. |
| Ajustes — Presupuesto | Con una suma distinta de 100%, "Guardar" está deshabilitado y el motivo se lee. Si el titular A guarda 60/15/15/10, su dashboard usa esos valores y el de B sigue en 50/20/20/10. "Restablecer" vuelve a 50/20/20/10. |
| Ajustes — Alertas | Cambiar el umbral cambia cuándo aparece la alerta A4, solo para el titular activo. |
| Ajustes — Privacidad | El interruptor y el ojito muestran siempre el mismo estado. La preferencia se mantiene al recargar en ese navegador y no pasa a otro. |
| Ajustes — Apariencia (si se confirma) | "Oscuro" se aplica sin destello del tema claro al recargar. "Según el sistema" sigue a `prefers-color-scheme`. Ambos modos pasan la revisión de contraste. |
| Ajustes — Exportar | El enlace descarga el mismo CSV que `/movimientos/export` sin filtros: solo el titular activo y solo movimientos activos. |
| Ajustes — Sesión | "Cerrar sesión" lleva a `/login`, y el botón Atrás del navegador no muestra datos sin volver a autenticarse. |
| Regresión de la regla 9 | En Inicio y Movimientos el FAB sigue a un toque. Ajustes no aparece en la barra inferior ni mueve el FAB. |

### 6.6 Decisiones pendientes del usuario (una sola pregunta agrupada)

> **Para cerrar el rediseño de los registros y de Ajustes, ¿puedes confirmar o corregir lo
> siguiente?** (a) Cuando pagas la cuota de la moto, abonas a una deuda o registras un gasto de
> mantenimiento, ¿esperas verlo también en Movimientos y que cuente en el Gasto y el Saldo del mes?
> ¿Hoy lo registras dos veces? (b) ¿Necesitas **editar** un registro mal escrito, o te basta con
> anularlo y crearlo de nuevo si el anulado queda visible (tachado)? (c) ¿"Deuda pendiente" del
> inicio debería incluir lo que falta del crédito de la moto? (d) De lo propuesto para `/ajustes`
> (titulares, categorías con su grupo de presupuesto, % del presupuesto, umbrales de $600.000 y
> 15%, ocultar montos, exportar CSV, cerrar sesión), ¿qué sobra o qué falta? ¿Quieres modo oscuro?
> (e) ¿El presupuesto y las alertas deben ser distintos para Anderson y para Alejandra, o iguales
> para los dos? (f) ¿Te parece bien un engranaje en el encabezado y "Cerrar sesión" dentro de
> Ajustes? (g) ¿Cómo se escribe tu nombre de titular (hoy aparece "Jhon andersor")?

### 6.7 Requisito del usuario — distribución en escritorio (2026-12-19)

> REQUISITO DEL USUARIO (sobre captura del Inicio en escritorio, ~1880px): "cuando está en la web
> debe mejorar la distribución ya que se ve muy simple y no es usable; cuando está en mobile sí
> debe verse así".

- **HECHO**: todo el contenido autenticado vive en una sola columna `max-w-2xl` (672px)
  centrada (`src/components/app/app-shell.tsx:99`), así que en escritorio queda ~65% de la
  pantalla vacía y las tarjetas, el presupuesto y la lista se apilan como en el celular.
- **Regla**: mobile (<768px) se conserva tal como está hoy. Desde `md`/`lg` cada pantalla usa un
  layout de escritorio propio (más ancho, rejilla de varias columnas: p.ej. en Inicio indicadores
  en fila, presupuesto y últimos movimientos lado a lado; en detalles de deuda/moto/préstamo,
  resumen + formulario a un lado e historial al otro).
- Quitar de la UI textos internos de desarrollo (p.ej. "Disponible, comprometido y patrimonio
  neto quedan pendientes de definir (docs/08-modelo-datos.md §19)" en Inicio).
- **Criterios de aceptación (QA)**: (1) a 390px el Inicio se ve igual que antes del cambio;
  (2) a 1280px y 1920px no hay una columna única angosta: el contenido ocupa el ancho útil en
  rejilla y ninguna tarjeta supera ~1 línea de lectura cómoda; (3) sin scroll horizontal en
  ningún ancho entre 320px y 1920px; (4) ningún texto de la UI menciona rutas de `docs/`.
