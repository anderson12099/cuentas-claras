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
