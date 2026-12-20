# Fase 4 — Requisitos funcionales

Especificación por módulo. Para cada módulo, marcar cada campo/función como **MVP**,
**Fase 2**, **Fase 3** o **Fase 4**, según `13-plan-desarrollo-roadmap.md`.

## Módulo de autenticación

Registro, inicio de sesión, cierre de sesión, recuperación de acceso, verificación de correo
(si aplica), sesiones activas, dispositivos autorizados, cierre remoto de sesiones,
autenticación multifactor (futuro).

## Módulo de dashboard

Mínimo a mostrar: saldo total, dinero disponible, ingresos del período, gastos del período,
ahorros, deudas pendientes, préstamos por cobrar, cuotas próximas, gastos recurrentes, balance
mensual, alertas importantes, progreso de metas de ahorro.

Distinguir explícitamente: saldo contable vs. saldo disponible vs. dinero comprometido vs.
dinero ahorrado vs. deuda pendiente vs. patrimonio neto — con definición precisa de cada uno
(ver también `08-modelo-datos.md`).

## Módulo de movimientos

Gastos, ingresos, transferencias, abonos, ajustes; descripción, fecha, monto, categoría,
cuenta, etiquetas, notas, comprobante (a decidir); marcar como recurrente; editar; anular
(nunca borrado físico — ver regla de auditoría); historial.

El flujo de registro rápido debe minimizar campos obligatorios (ver `09-experiencia-usuario.md`).

## Módulo de categorías

Crear, editar, archivar categorías; subcategorías; icono; color; asociación con tipo de
movimiento; evitar duplicados; importar desde Excel.

## Módulo de deudas

Acreedor, monto inicial, saldo pendiente, fecha de inicio/vencimiento, tasa de interés (si
aplica), cuota pactada, frecuencia, estado, abonos, intereses, cargos, historial, progreso de
pago, recordatorios, marcar como pagada sin perder historial.

### Tarjetas de crédito (2026-12-20, migraciones `0021` a `0023`)

REQUISITO (usuario): ver el historial de compras y pagos de la tarjeta, y poder registrar una compra
que otra persona le debe (ej. el GPS). REQUISITO: los campos de monto solo aceptan números y muestran
el punto de miles en toda la app.

- Una deuda se marca como tarjeta. Admite compras (monto, fecha, categoría, cuotas, descripción) y abonos. La migración marca las que ya se llaman "tarjeta…".
- REQUISITO (usuario, 2026-12-20): el gasto con tarjeta sube el valor a pagar; **el abono es lo que se descuenta del ingreso**, completo y en su fecha (igual que R2). El gasto con tarjeta no crea movimiento: su categoría se ve en la tarjeta, y en Reportes el abono sale como "Pago de deudas".
- Compra para otra persona: sube el valor a pagar y crea un préstamo o se enlaza a uno que ya existe. Anular la compra anula el préstamo que creó (se rechaza si ya tiene abonos). Anular el préstamo deja la compra como propia.
- REQUISITO (usuario, 2026-12-20): cuando la otra persona paga ese préstamo, su pago **suma al ingreso** del dueño de la tarjeta, en la fecha en que paga (categoría "Préstamos cobrados"). Un préstamo sin gasto de tarjeta no: tampoco se descontó al darlo (R4b.6).
- Las cuotas son informativas: la app no calcula intereses ni pago mínimo. Para cuadrar con el banco se edita el saldo.
- En el registro rápido la tarjeta aparece junto a las cuentas (1 cuota, propia).

## Módulo de préstamos

Distinguir: que debo / que me deben; con o sin intereses; con o sin cuotas; informales; con
fecha de vencimiento. Registrar persona/entidad, monto, fecha, acuerdo, cuotas, abonos, saldo,
estado, notas, evidencias opcionales.

## Módulo de moto (funcionalidad especializada)

Campos candidatos — **clasificar por prioridad, no asumir que todos van al MVP**: moto,
valor inicial, financiación, cuota, número total de cuotas, cuotas pagadas/pendientes, fecha
de pago, intereses, seguros, mantenimiento, combustible, impuestos, gastos asociados, costo
mensual, costo acumulado, saldo de financiación, alertas de vencimiento.

Propuesta preliminar de prioridad (a confirmar en `03-propuesta-valor.md` y con datos reales
del Excel): **MVP** = financiación básica (cuota, total de cuotas, cuotas pagadas, saldo,
abonos a capital y su recálculo — ver abajo). **Fase 2** = seguros, mantenimiento, combustible,
impuestos, costo mensual/acumulado.

### Abonos a capital (requisito expresado por el usuario, 2026-09-13)

> Contexto: el crédito de la moto está activo hoy y sus datos de partida son los de la hoja
> "Deuda Moto" del Excel (ver `01-analisis-excel.md` §2, §11 y `00-plan-trabajo.md` §3.3) — una
> tabla de amortización mes a mes (saldo inicial, interés mensual, pago a capital, amortización,
> saldo final). Este requisito extiende esa tabla con la capacidad de registrar pagos
> extraordinarios.

- El usuario debe poder registrar un **abono a capital**: un pago adicional a la cuota pactada
  que se aplica directamente a reducir el saldo del crédito.
- Al registrar un abono, la aplicación **recalcula automáticamente** la tabla de amortización
  restante: nuevo saldo, intereses futuros sobre el saldo reducido, y el efecto sobre plazo y/o
  cuota — nunca se actualiza el saldo "a mano" (mismo principio de fuente de verdad en backend
  que el resto de la app, ver `07-arquitectura-tecnologica.md`).
- **Resuelto con el usuario (2026-09-13)**: la única modalidad de recálculo que necesita el
  módulo de moto es **reducción de plazo** (la cuota pactada se mantiene igual; el abono a
  capital reduce el número de cuotas restantes). No hace falta modelar "reducción de cuota"
  como opción alternativa — se deja fuera de alcance salvo que el usuario lo pida más adelante
  para otro tipo de deuda.
- El historial de abonos a capital se conserva íntegro (nunca se sobrescribe la tabla de
  amortización original — ver regla 17 de `CLAUDE.md` sobre auditoría).
- Esta misma lógica de recálculo por abono a capital es candidata a reutilizarse en el módulo
  de **deudas** (`Debt`) en general, no solo en la moto — evaluar en `08-modelo-datos.md` si
  conviene modelarla como comportamiento compartido en vez de duplicarla.

## Módulo de ahorros

Meta, monto objetivo, fecha objetivo, aportes, retiros, porcentaje de avance, monto faltante,
aporte sugerido (cálculo informativo, no asesoría financiera — regla 16 de `CLAUDE.md`),
varios bolsillos, historial.

## Módulo de gastos recurrentes

Crear, frecuencia, fecha de inicio/fin, monto fijo o variable, categoría, cuenta, generación
de próximos movimientos, confirmación antes de registrar (si corresponde), evitar duplicados.

## Módulo de actividades/finca familiar (nuevo — Fase 2)

> Origen: reemplaza y generaliza lo que hoy son las hojas "MARRANADA" y "FINCA FAUNER" del
> Excel (control de costos de un evento/actividad compartida entre varias personas — una
> finca, un paseo, una recolecta). Ver `01-analisis-excel.md` §9-11. Decisión del usuario
> (2026-09-13): sí entra al alcance, pero como módulo genérico reutilizable, no como
> importación literal de esas dos hojas.

Permite:

- Crear una **actividad** (nombre, tipo libre — finca, paseo, recolecta, otro —, fecha,
  descripción).
- Registrar **participantes** de la actividad (nombre, teléfono opcional). **No pedir número
  de documento de identidad por defecto** — si en algún momento se necesita (p. ej. control de
  acceso a una finca), debe ser un campo explícitamente opcional y claramente marcado como
  dato sensible, nunca obligatorio (regla de minimización de datos, `06-requisitos-no-funcionales.md`).
- Registrar **aportes/pagos** de cada participante hacia la actividad (equivalente al "PAGO"
  de las hojas originales).
- Registrar **gastos/insumos** de la actividad (equivalente a las tablas de insumos con
  cantidad y precio).
- Calcular automáticamente, por participante: cuánto aportó, cuánto le corresponde según el
  costo total repartido, y su saldo (a favor / debe) — reemplaza las columnas manuales
  "ABONO" / "DEBE" que hoy se calculan a mano.
- Cerrar una actividad y conservar su historial (no se borra, igual que un movimiento
  financiero normal — regla 17 de `CLAUDE.md`).
- Opcionalmente, vincular el saldo de un participante que "debe" con el módulo de préstamos
  (`Loan`), si el usuario decide cobrarlo como una deuda formal.

**Prioridad**: Fase 2 del roadmap (`13-plan-desarrollo-roadmap.md`) — depende de que
`Transaction` y el modelo de saldo básico ya estén sólidos en el MVP. No es un diferenciador
confirmado hasta contrastarlo con la investigación de mercado (`02-investigacion-mercado.md`);
como hipótesis, la mayoría de apps de finanzas personales no cubren "gastos compartidos de un
evento familiar" dentro de la misma app (eso hoy lo resuelven apps tipo Splitwise, no apps de
finanzas personales) — sería un diferenciador real si se confirma que no hay solapamiento
bueno entre ambas categorías.

## Módulo de reportes

Gastos por categoría/período, ingresos vs. gastos, evolución del saldo, deudas por estado,
pagos de moto, ahorros por meta, gastos recurrentes, flujo de caja personal, movimientos
pendientes, comparación entre períodos, exportación a Excel/CSV.

**Construido (2026-12-19, REQUISITO DEL USUARIO: "ver el historial de todo lo gastado, qué sector me
gasta más")**, en `/reportes`: períodos (este mes, mes pasado, 3 y 6 meses, este año, año pasado,
todo), gasto por categoría con participación y cambio, gasto por mes, gastos más grandes, hallazgos
por reglas fijas (sin IA) y CSV del período. Reglas: solo movimientos activos del titular activo; los
pagos de deudas, moto y ahorro cuentan una sola vez; la comparación usa el mismo tramo de días y no
se muestra si el período anterior está incompleto; el promedio solo usa meses cerrados. Pendiente:
evolución del saldo, gastos recurrentes.

**Analítica para decidir (2026-12-19, REQUISITO DEL USUARIO)**, en `/reportes/decidir` y `/movimientos`.
Reglas fijas sobre los últimos 6 meses y el actual, calculadas en `src/lib/analytics.ts`; sin IA
(regla 10) y sin recomendar qué hacer (regla 16):

- **Ritmo y cierre del mes**: lo que llevas + lo que sueles gastar desde hoy hasta fin de mes. Exige un
  mes cerrado; el primero se descarta si empezó después del día 5 y hay otro.
- **Simulador**: recorta el promedio mensual de hasta 5 categorías y muestra lo que liberas y en cuántos
  meses llegarías a la meta activa. No incluye moto, deudas ni ahorro. No guarda nada.
- **Fuera de lo normal** (SUPUESTO): $50.000 o más y 2,5 veces la mediana de los gastos con la misma
  descripción (2 o más) o de su categoría (4 o más). También se marca en la lista de Movimientos.
- **Se repiten**: misma descripción en 3 meses, o en 2 con valor parejo (±10%), vigente este mes o el anterior.
- **Compras pequeñas** (SUPUESTO): hasta $20.000. **Tu semana**: exige 4 semanas de registros.
- **Calendario de calor** en Movimientos: respeta los filtros; tocar un día filtra la lista.

También el 2026-12-19: las metas de ahorro se editan, inactivan, reactivan y anulan (anular exige no
tener aportes activos) y las deudas tienen una descripción opcional; todo queda en `audit_log`.

## Reglas de registros, pagos/gastos, edición y Ajustes (2026-12-19)

> Resuelve BA-1..BA-5 y B9 de `09-experiencia-usuario.md` §6 con las respuestas del usuario del
> 2026-12-19. Etiquetas: **HECHO** (verificado en código/migraciones, con archivo:línea),
> **REQUISITO** (dicho por el usuario), **SUPUESTO** (declarado, a confirmar si cambia algo),
> **RECOMENDACIÓN** (propuesta; el esquema exacto lo decide Backend). No se modifica ninguna regla
> ya confirmada: cuota pactada fija, abono a capital recalcula **plazo**, anulación lógica, saldo
> calculado en base de datos, aislamiento por titular. Nada de esta sección está construido.

### R0. Respuestas del usuario (REQUISITO, citadas literalmente)

| # | Texto del usuario | Lectura acordada con el coordinador |
|---|---|---|
| a | "registro una cuota se disminuye de la deuda, debería existir una lista para poder seleccionar si es un pago o un gasto, la cuota es un pago pero los mantenimientos son gastos y se deberían debitar del ingreso" | Al registrar algo de una moto/deuda se elige **Pago** (reduce el saldo de la obligación) o **Gasto** (mantenimiento, etc.: cuenta como gasto del período y aparece en Movimientos). |
| b | "es necesario tener la opción de editar, no necesariamente anular" | Editar registros (movimientos incluidos), conservando historial (regla 17). |
| c | "se debería llevar el control total de la deuda, pero tenemos una regla: yo le llevo el control a otro usuario de una moto, y de la moto mía es llevar el control de los gastos" | "Deuda pendiente" incluye el crédito de moto. Una moto puede tener crédito (Alejandra) o ser **solo de gastos** (Anderson). |
| d | Ajustes incluye todo lo propuesto | Titulares, categorías y su grupo, % 50/20/20/10, umbrales $600.000 y 15%, ocultar montos, exportar CSV, cerrar sesión, modo oscuro. |
| e | presupuesto y alertas iguales para todos los titulares | Configuración **por login**, no por titular (reemplaza la recomendación "por titular" de `09` §6.3). |
| f | Ajustes como módulo propio | Destino de navegación propio (la ubicación exacta la decide UX). |
| g | nombre del titular editable desde Ajustes, "lo más dinámico" | Renombrar titular desde Ajustes. |
| P1 | "sí, se descuenta" (respuesta a la opción B) | Cuotas y abonos de moto, abonos a deudas y préstamos, y aportes de ahorro **restan del Saldo del período** del titular que paga. |
| P2 | "no, solo los registré en la moto" | Los gastos de moto ya registrados **no** están duplicados en Movimientos: se reflejan allí sin riesgo de doble conteo. |
| L0 | "yo hago préstamos de cada usuario, eso se debe controlar, lo que sucede es que en el caso de alejandra yo le hice un préstamo para la moto y cada 15 días ella abona a la deuda por eso es necesario llevar el control, pero no necesariamente cada perfil tiene deuda puede tener solo gastos como el perfil de anderson" | Hay un control de **préstamos que hace Anderson**. Un titular puede no tener ninguna deuda. |
| L1 | "podemos manejarlo como crédito de un banco, pero aparte de esos créditos yo le presto plata a ella por ejemplo le presté 200 del gps y otros préstamos y necesito llevar el control y esto no lo he registrado aún" | El crédito de la moto de Alejandra sigue en el módulo de moto, tal como está. **Aparte** se lleva el control de los demás préstamos (p. ej. $200.000 del GPS). |
| L2 | "sí, algunas veces le cobro intereses" | El interés es **opcional** en cada préstamo. |
| L3 | "pueden variar pero generalmente son fijos" | Abonos de monto libre, con una cuota sugerida opcional. |
| L4 | "no, para la moto, cada que ella abona en su perfil se debe descontar pero lo que no es usable es que tenga que hacer el ingreso de lo que me da para luego registrar el pago de la moto y del mercado" | (a) Lo que Alejandra le abona a Anderson **no** es ingreso de Anderson. (b) Registrar un pago o gasto **nunca** exige registrar antes un ingreso. El Saldo del período puede quedar negativo. |
| L5 | "sí y es necesario llevar el control" | También hay préstamos a personas que **no** son titulares de la app (deudor por nombre). |

### R1. Hechos de partida verificados en código

| # | HECHO | Fuente |
|---|---|---|
| H1 | Gasto, Ingreso y Saldo neto del período se calculan **solo** con `transaction` (`tipo in gasto/ingreso`, `estado='activo'`); Saldo neto = Ingreso − Gasto. | `src/app/(app)/page.tsx:93-100,125-131` |
| H2 | `debt_payment`, `motorcycle_payment` y `motorcycle_expense` no tienen `transaction_id` ni `account_id`; no generan movimientos. | `0001_initial_schema.sql:109-116,169-182`; `0010_motorcycle_expense.sql:215-226` |
| H3 | `deuda_pendiente` = suma de `debt.saldo_pendiente` de deudas `activa`; no incluye `motorcycle.saldo_financiacion`. | `0001_initial_schema.sql:370-378` |
| H4 | Presupuesto: presupuestado = Ingreso del período × %; gastado = gastos del período agrupados por `category.grupo_presupuesto` (sin grupo = no cuenta); en "futuro" se suman además los aportes netos (aporte − retiro) de la meta de ahorro activa. % fijos en código. | `src/lib/budget.ts:15-20,40-57`; `page.tsx:140-165`; `0011_budget_groups.sql:55-76` |
| H5 | `debt.saldo_pendiente` lo ajusta un trigger **solo** al insertar o al cambiar `estado`; un `UPDATE` de `monto` o `fecha` no lo recalcula. No hay `check` que impida un saldo negativo (abono mayor que el saldo). | `0005_debt_trigger.sql:15-37` |
| H6 | `savings_goal.total_ahorrado` igual: trigger solo en insert y cambio de `estado`. | `0008_savings_trigger.sql`, `0009_savings_goal_auto_cumplida.sql` |
| H7 | Pago de moto: interés = round(saldo × tasa, 2), capital = monto − interés, cuotas −1; abono a capital: saldo − monto y plazo recalculado con la fórmula de anualidad. Solo se puede deshacer el **último** pago activo. | `0006_motorcycle_functions.sql:77-102,161-169` |
| H8 | **Defecto**: al deshacer el único pago activo, `cuotas_restantes` vuelve a `numero_total_cuotas`. La moto de Alejandra se sembró con 50 totales y **14** restantes, así que deshacer su primer pago registrado en la app la deja en **50**. | `0006_motorcycle_functions.sql:173-181`; `0007_seed_motorcycle_alejandra.sql:62-81` |
| H9 | **Defecto**: un abono a capital pequeño puede **aumentar** el plazo. Con los datos sembrados (saldo $2.776.356,45, tasa 1,99%, cuota $225.000) la fórmula da 15 cuotas para el saldo actual, pero `cuotas_restantes` = 14. Un abono de $10.000 o de $50.000 deja 15 restantes (sube de 14 a 15). | Cálculo con la fórmula de `0006:98-100` sobre los valores de `0007` |
| H10 | `motorcycle` exige `saldo_financiacion`, `cuota_pactada > 0`, `numero_total_cuotas > 0` y `tasa_interes_mensual` (`not null`): hoy **no se puede** crear una moto sin crédito. | `0001_initial_schema.sql:153-166` |
| H11 | Editar existe solo para los datos maestros de deuda y moto: se actualiza la fila y después se inserta en `audit_log` una fila por campo cambiado, en dos operaciones separadas (si la segunda falla, el cambio queda sin rastro). `transaction` solo tiene crear y anular. | `deudas/actions.ts:161-276`; `moto/actions.ts:97-224`; `movimientos/transaction-actions.ts:20,82`; `src/lib/audit-log.ts:79-91` |
| H12 | Doble conteo en "futuro" (BA-2): **latente, no activo hoy**. Ninguna migración asigna `grupo_presupuesto='futuro'` a una categoría (`0011` solo asigna necesidades y ocio, y las categorías por defecto de `0003:30-40` no incluyen "Ahorro"). Ocurre en cuanto una categoría de gasto se clasifique como `futuro` (posible desde Ajustes con R7) y el usuario registre el mismo aporte en Ahorros y también con el FAB. No se pudo verificar si ya se clasificó alguna categoría por SQL directo (no hay acceso a la base). Además, un aporte **sí** cuenta en "futuro" pero **no** resta del Saldo neto. | `page.tsx:101-112,160-165`; `budget.ts:48` |
| H13 | Si en el período hay más retiros que aportes, "futuro" recibe un valor negativo (`budget.ts:48` no lo limita a 0). | `page.tsx:160-163` |
| H14 | B9: la sección de presupuesto 50/20/20/10 que citan `budget.ts:2` y `0011:47` **nunca existió** en este archivo (`git log -S"50/20/20/10" -- docs/05-requisitos-funcionales.md` no devuelve ningún commit). Se documenta en R8. | git |
| H15 | `loan` / `loan_payment` existen en el esquema, pero **no hay ninguna pantalla, acción ni trigger** que los use (`loan` solo aparece en `0001`). `loan.saldo_pendiente` tiene `default 0` y nada lo mantiene. `loan` **no tiene**: deudor como titular (solo `persona_entidad` en texto), cuota sugerida, frecuencia ni datos de interés (solo `tiene_intereses` booleano). `loan_payment` no tiene tipo (abono / cargo de interés) ni enlace a `transaction`. La RLS de `loan_payment` va vía `loan` (`0001:454-461`). | `0001_initial_schema.sql:122-148` |
| H16 | Sin ingresos en el período, la tarjeta de Gasto ya **no** muestra alertas (`gasto-period-card.tsx:50`) y el presupuesto se oculta (`budget-section.tsx:31`). En cambio, la alerta de saldo bajo se dispara siempre que el Saldo neto sea < $600.000, también cuando es negativo solo porque no hay ingresos (`balance-cards.tsx:31`). | código citado |
| H17 | Cada "cuota" de moto cobra un interés de período completo y descuenta 1 cuota (`0006:77-84`). Si Alejandra abona **cada 15 días** (L0) y cada abono quincenal se registra como cuota, en un mes se cobran **dos** intereses y se descuentan **dos** cuotas. Con $112.500 por quincena sobre el saldo sembrado, el primer abono paga $55.249,49 de interés y deja 13 cuotas; el segundo vuelve a cobrar interés y deja 12. | cálculo sobre `0006` + `0007` |

### R2. Pago vs. Gasto y su efecto en el período (resuelve BA-1 y BA-2)

| Regla | Fuente | Detalle |
|---|---|---|
| R2.1 Todo registro de una moto se crea eligiendo primero **Pago** o **Gasto** en una lista. | REQUISITO (a) | Moto con crédito: Pago (sub-tipo cuota / abono a capital) o Gasto. Moto solo de gastos (R4): solo Gasto, sin mostrar la lista. Deuda y préstamo: solo Pago (SUPUESTO: el usuario no mencionó gastos asociados a una deuda). |
| R2.2 **Pago** = reduce el saldo de la obligación (moto: H7, sin cambios; deuda: `saldo_pendiente − monto`; préstamo: R4b) **y además** es una salida del período del titular que paga: aparece en Movimientos, suma al Gasto y resta del Saldo neto. | REQUISITO (a) + P1 "sí, se descuenta" | En la cuota de moto cuenta el **monto completo** pagado (interés + capital), porque es lo que sale del bolsillo. |
| R2.3 **Gasto** de moto (mantenimiento, SOAT, tecnomecánica, pastillas, correa, seguro, otro) = **no** toca el saldo de financiación ni las cuotas; **sí** es gasto del período del titular dueño de la moto. | REQUISITO (a) "se deberían debitar del ingreso" | "Debitar del ingreso" = restar del Saldo neto (Ingreso − Gasto). No reduce la cifra de Ingreso, que es la base del presupuesto (H4). |
| R2.4 **Aporte de ahorro** = salida del período: aparece en Movimientos, suma al Gasto y resta del Saldo neto. | REQUISITO P1 | — |
| R2.5 Un hecho de dinero = **una** fila en `transaction`. El pago, el gasto de moto y el aporte crean **en la misma transacción de BD** su `transaction` (`tipo='gasto'`), enlazada al registro de origen. Gasto, Ingreso, Saldo neto y presupuesto salen **solo** de `transaction` (H1). | RECOMENDACIÓN | Así no hay una segunda fórmula del período. Cómo se enlaza (FK en cada tabla de origen, o columnas de origen en `transaction`) lo decide Backend. |
| R2.6 El movimiento generado pertenece al **titular que paga**: el dueño de la moto, de la deuda o de la meta; en un préstamo, el **deudor** si es titular (R4b.4). Nunca al titular activo en pantalla si es otro. | REQUISITO L4 "cada que ella abona en su perfil se debe descontar" | — |
| R2.7 Cuenta del movimiento generado: la elegida en el formulario; por defecto, la primera cuenta activa de ese titular ("Efectivo"). | SUPUESTO | `transaction.account_id` es obligatorio (`0001:58`). |
| R2.8 Categorías de los movimientos generados (se crean si no existen en el login): **"Moto"** (gastos de moto), **"Pago de deudas"** (cuotas y abonos a capital de moto, abonos a deudas y a préstamos) y **"Ahorro"** (aportes). "Ahorro" nace en el grupo **futuro**, porque los aportes ya cuentan en "futuro" hoy (H4). "Moto" y "Pago de deudas" nacen **sin clasificar**: no suman a ningún grupo del presupuesto hasta que el usuario las clasifique en Ajustes. | SUPUESTO | No se inventa a qué grupo pertenecen la moto ni las deudas. |
| R2.9 Doble conteo en "futuro" (BA-2): como el aporte ya genera el movimiento "Ahorro", el presupuesto **deja de sumar aparte** los aportes de `savings_contribution` (se quita `futuroAdicional`, `budget.ts:35-48`). Queda una sola fuente: `transaction`. | RECOMENDACIÓN (resuelve H12 y H13) | Si el usuario además registra el mismo aporte con el FAB, sí habría doble conteo: lo mitiga el aviso de R7.3. |
| R2.10 Retiro de ahorro: **no** crea movimiento, **no** es ingreso y **no** suma al Saldo; solo baja `total_ahorrado`. | SUPUESTO | El usuario no habló de retiros. Contarlo como ingreso inflaría la base del presupuesto. Es conservador: tras un retiro, el Saldo puede quedar por debajo de lo real. |
| R2.11 Registrar un pago, gasto o aporte **nunca exige** un ingreso previo ni saldo suficiente. No hay validación de "fondos" y el Saldo neto puede ser negativo. | REQUISITO L4(b) | Cómo se muestra: R2.14. |
| R2.12 En Movimientos, una fila generada muestra su origen ("Moto · Cuota", "Préstamo · GPS", "Ahorro · Aporte") enlazado al detalle. **Editar y anular se hacen desde el origen**; en Movimientos la acción lleva al detalle. Anular el origen anula su movimiento en la misma operación. | RECOMENDACIÓN (regla 17) | Una sola ruta de escritura por registro. |
| R2.13 Migración de lo ya registrado: los `motorcycle_expense` activos existentes reciben su movimiento con la **fecha original** (REQUISITO P2: no están duplicados). Lo mismo se hace con los pagos de moto, abonos a deudas y aportes ya registrados (SUPUESTO, por extensión de P2). La migración **lista** (no anula) los movimientos manuales del mismo titular, fecha y monto, por si alguno sí se registró dos veces. | REQUISITO P2 + SUPUESTO | Cambian los totales de los meses pasados; es lo esperado. |
| R2.14 Titular sin ingresos en el período: la tarjeta principal muestra **Gasto del período** como dato central y el Saldo neto como dato secundario en color neutro, con la nota "Sin ingresos registrados este mes". La alerta de saldo bajo **no** aparece cuando el Ingreso del período es 0 (hoy sí aparece, H16). El presupuesto sigue oculto (ya lo hace, H16). | RECOMENDACIÓN para UX (L4) | No bloquea ni alarma. |

**Efectos (en la misma operación):**

| Acción | Saldo de la obligación | Gasto del período (de quien paga) | Ingreso del período | Saldo neto | Presupuesto | Movimientos |
|---|---|---|---|---|---|---|
| Pago a deuda | − monto | + monto | — | − monto | grupo de "Pago de deudas" (0 si sin clasificar) | 1 fila |
| Cuota de moto | − capital; cuotas −1 | + monto completo | — | − monto | ídem | 1 fila |
| Abono a capital de moto | − monto; plazo recalculado | + monto | — | − monto | ídem | 1 fila |
| Abono a préstamo, deudor titular | − capital (R4b) | + monto en el **deudor** | — (ni en el deudor ni en Anderson, L4a) | − monto en el deudor | ídem, en el deudor | 1 fila en el deudor |
| Abono a préstamo, deudor no titular | − capital | — | — | — | — | — |
| Gasto de moto | — | + monto | — | − monto | grupo de "Moto" | 1 fila |
| Aporte de ahorro | + `total_ahorrado` | + monto | — | − monto | + monto en "futuro" | 1 fila |
| Retiro de ahorro | − `total_ahorrado` | — | — | — | — | — |
| Desembolso de un préstamo de Anderson | crea el saldo del préstamo | — | — | — | — | — (R4b.6) |

### R3. Deuda pendiente total (resuelve BA-3)

| Regla | Fuente |
|---|---|
| R3.1 `deuda_pendiente` del titular = Σ `debt.saldo_pendiente` (estado `activa`) + Σ `motorcycle.saldo_financiacion` (motos **con crédito**, estado `activa`) + Σ saldo de los préstamos activos en los que **ese titular es el deudor** (R4b.3). Se calcula en la vista `titular_dashboard`, nunca en el frontend. | REQUISITO (c) "control total de la deuda" + L0 + regla de saldo en backend |
| R3.2 **Por cobrar** (nuevo dato del inicio de Anderson) = Σ saldo de los préstamos activos que Anderson otorgó (a titulares y a no titulares). Ya figuraba como "préstamos por cobrar" en la lista mínima del dashboard de este documento. | REQUISITO L0/L5 |
| R3.3 La tarjeta muestra el desglose "Deudas $X · Moto $Y · Préstamos $Z" para que el total se pueda comprobar. | RECOMENDACIÓN |
| R3.4 Las cifras son **por titular activo**: el crédito de la moto de Alejandra y lo que le debe a Anderson aparecen en el inicio de Alejandra. En el inicio de Anderson aparece solo como "Por cobrar". Un titular sin deudas (Anderson) ve Deuda pendiente $0, o la tarjeta oculta (lo decide UX). | REQUISITO L0 "no necesariamente cada perfil tiene deuda" |

### R4. Moto con crédito y moto solo de gastos

| Regla | Fuente |
|---|---|
| R4.1 Hay dos clases de moto: **con crédito** (cuotas, saldo, abonos a capital y gastos; p. ej. "Moto Alejandra", que sigue tal cual en el módulo de moto) y **solo gastos** (sin financiación; la moto de Anderson). | REQUISITO (c) + L1 |
| R4.2 Es la **misma entidad** `motorcycle`, con los datos del crédito opcionales como bloque: o vienen todos (saldo, cuota pactada, total de cuotas, tasa) o ninguno. Hoy es imposible (H10). Backend decide la forma (columnas `null` + `check` de "todos o ninguno", o una tabla aparte para el crédito). | RECOMENDACIÓN |
| R4.3 En una moto solo de gastos no existe el formulario de Pago, no aparece la barra de progreso del crédito y no suma a Deuda pendiente. | REQUISITO (c) |
| R4.4 Agregar un crédito a una moto solo de gastos (o quitarlo) no se construye ahora. | SUPUESTO (YAGNI) |

### R4b. Préstamos que hace Anderson (nuevo, MVP)

| Regla | Fuente | Detalle |
|---|---|---|
| R4b.1 Se lleva el control de los préstamos de dinero que Anderson hace, **aparte** del crédito de la moto (p. ej. $200.000 del GPS). | REQUISITO L0, L1 | Todavía no están registrados en ningún sitio (L1). Nota: `08-modelo-datos.md` §16 mapea la hoja "Hoja1" del Excel a `Loan`, pero esa hoja es de deudas de **terceros con Alejandra** (`01-analisis-excel.md` §1), no de préstamos de Anderson. No se importa nada de ahí para este módulo. |
| R4b.2 Un préstamo **vive en el titular acreedor** (Anderson), con `direccion='otorgado'`. | RECOMENDACIÓN | Encaja con el esquema actual (`loan.titular_id`, `direccion`; H15). Los préstamos "recibidos" (`direccion='recibido'`) no se construyen: los créditos de banco ya van en Deudas (YAGNI). |
| R4b.3 El deudor puede ser **otro titular** del mismo login (Alejandra) o una **persona que no es titular** (nombre libre). Si es titular, el préstamo guarda la referencia al titular deudor (columna nueva, p. ej. `deudor_titular_id`, nullable). Si no, solo el nombre (`persona_entidad`, ya existe). | REQUISITO L5 + RECOMENDACIÓN | El deudor-titular **ve** el préstamo en su perfil (en Deudas y en Deuda pendiente, R3.1) aunque la fila pertenezca a Anderson. La consulta filtra `deudor_titular_id = titular activo`. La RLS por login ya lo permite (los dos titulares son del mismo login); hay que revisar que ningún otro login pueda verlo. |
| R4b.4 **Abono** (monto libre): baja el saldo del préstamo. Si el deudor es titular, genera su movimiento de gasto en el **deudor** (R2.6, P1). **Nunca** genera ingreso para Anderson (L4a), salvo que el préstamo venga de un gasto hecho con su tarjeta (2026-12-20, `0023`). Si el deudor no es titular, no genera ningún movimiento. | REQUISITO L3, L4, P1 | Se puede registrar desde el perfil de cualquiera de los dos; el movimiento siempre va al deudor. |
| R4b.5 **Cuota sugerida** opcional y frecuencia opcional (p. ej. quincenal): solo se muestran ("Cuota sugerida $X cada 15 días"). No generan cobros ni bloquean abonos de otro monto. | REQUISITO L3 | Columnas nuevas. |
| R4b.6 **Desembolso**: crear el préstamo **no** es gasto de Anderson ni ingreso del deudor. Solo crea el saldo por cobrar. | SUPUESTO | Simétrico con L4a (si el abono no es ingreso de Anderson, prestar no es su gasto). Para el deudor, el gasto se refleja a medida que abona (como un crédito de banco, L1). Así no hace falta registrar un "ingreso" para luego gastar (L4b). |
| R4b.7 **Interés opcional** por préstamo (`tipo_interes`): **ninguno** (por defecto) · **porcentaje mensual simple sobre el saldo pendiente** · **monto fijo acordado**. El cálculo se hace en backend. Sin interés compuesto ni mora en el MVP. | REQUISITO L2 (opcional) + **RECOMENDACIÓN** del coordinador | El usuario respondió: "no lo tengo claro pero podemos ajustar a como actualmente otras aplicaciones lo manejan". **INVESTIGACIÓN EXTERNA** (búsqueda web del coordinador, 2026-12-19; son descripciones de fichas de tiendas de apps declaradas por sus desarrolladores, no verificadas): Wallet Plus ofrece interés porcentual opcional y abonos en cuotas ([Play](https://play.google.com/store/apps/details?id=com.walletplusapp)); KorLoans, interés simple "flat" sobre el principal ([App Store](https://apps.apple.com/app/id6744571158)); LendWise / YouOweMe, interés opcional ([App Store](https://apps.apple.com/us/app/id6764729120)); Préstamos CLOUD y PrestaBIT (apps para prestamistas), cuota fija o interés compuesto y mora ([1](https://apps.apple.com/app/id6471036762), [2](https://apps.apple.com/mx/app/prestabit/id1671026232)). Patrón común entre personas: interés opcional por préstamo y abonos libres. Queda como **decisión pendiente de confirmación ligera** (no bloquea). |
| R4b.8 Cómo se aplica el interés (RECOMENDACIÓN, sigue a R4b.7): **porcentaje mensual** → al cierre de cada mes desde la fecha del préstamo, el backend agrega un **cargo de interés** = round(saldo × tasa, 2), como fila propia del historial, visible y anulable. **Monto fijo** → se agrega una sola vez al crear el préstamo, como cargo separado. Cada abono se aplica primero a los intereses pendientes y luego a capital. | RECOMENDACIÓN | Necesita un tipo en `loan_payment` (abono / cargo_interes) o una tabla de cargos. Los cargos **no** son movimientos de nadie: solo cambian el saldo. Generar los cargos mensuales necesita un proceso programado o el cálculo al leer: lo decide Backend. |
| R4b.9 Nota legal (regla 12): en Colombia la Superintendencia Financiera certifica una **tasa de usura**. Si se cobra interés, conviene revisar que no la supere. **No se afirma** que esa norma aplique a préstamos entre particulares; solo se señala que debe revisarse. La app puede mostrar un texto informativo al poner un %, sin validarlo. | Fuente: [Bancolombia, blog](https://blog.bancolombia.com/educacion-financiera/como-salir-rapido-prestamos-terceros/) (citada por el coordinador, 2026-12-19) | No es asesoría legal (regla 16). |
| R4b.10 Saldo del préstamo = monto + cargos de interés activos − abonos activos, mantenido **en BD** con un trigger como el de `0005` (H15: hoy no existe) y con `saldo_pendiente` inicial = `monto` (hoy `default 0`). Un abono que deje el saldo < 0 se rechaza. Saldo 0 → estado `pagado` automáticamente (SUPUESTO, igual que en ahorros con `0009`). | RECOMENDACIÓN | — |
| R4b.11 Editar y anular abonos y cargos siguen R6 (delta en el trigger, `audit_log`, el movimiento del deudor se actualiza o anula en la misma operación). Editar los datos del préstamo (monto, tasa, deudor) deja rastro como `updateDebt`. | REQUISITO (b) | — |

**Qué le falta al esquema `loan` / `loan_payment` (H15; RECOMENDACIÓN, decide Backend):**
`deudor_titular_id` (nullable, FK a `titular`); `cuota_sugerida`, `frecuencia`; `tipo_interes`
(`ninguno`/`porcentaje_mensual`/`monto_fijo`) y `tasa_o_monto_interes` (reemplazan a
`tiene_intereses`); en `loan_payment`, `tipo` (`abono`/`cargo_interes`) y el enlace al movimiento
generado; un trigger de saldo; `saldo_pendiente` inicial = `monto`; RLS de lectura para el
deudor-titular dentro del mismo login. Lo demás (`persona_entidad`, `fecha`, `fecha_vencimiento`,
`estado`, `notas`) sirve tal cual. `tiene_cuotas` sobra si existe `cuota_sugerida`.

### R5. Moto: pagos, plazo y confirmación (resuelve BA-4 y corrige H8/H9)

| Regla | Fuente |
|---|---|
| R5.1 Antes de guardar un **abono a capital**, se muestra el efecto calculado por el backend con la misma fórmula: "Saldo quedará en $X. Cuotas restantes: N → M. La cuota sigue en $225.000." El usuario confirma. En una **cuota** basta con el texto fijo "Interés $I, capital $C". | RECOMENDACIÓN (BA-4) |
| R5.2 Un abono a capital **nunca aumenta** el plazo: `cuotas_restantes_despues = min(fórmula, cuotas_restantes_actuales)`. | RECOMENDACIÓN (corrige H9; no cambia la regla confirmada de reducir plazo) |
| R5.3 Deshacer o editar un pago restaura las `cuotas_restantes` que había **antes** de ese pago, guardadas en el propio pago (p. ej. `cuotas_restantes_antes`). Nunca se vuelve a `numero_total_cuotas`. | RECOMENDACIÓN (corrige H8; **bloquea** R6.4) |
| R5.4 Ningún pago puede dejar en negativo el saldo de una deuda o de un préstamo (hoy en deudas sí puede, H5). Se rechaza con "El abono supera el saldo pendiente ($X)". | SUPUESTO |
| R5.5 **Abonos quincenales a la moto** (H17): la cuota pactada es mensual, pero Alejandra abona cada 15 días (L0). Propuesta: sub-tipo **"abono parcial de cuota"**. Cada abono parcial va a capital después de cubrir el interés del mes **una sola vez**: el primer abono del mes paga primero el interés de ese mes. `cuotas_restantes` baja en 1 cuando la suma de abonos del mes alcanza la cuota pactada. Cada abono genera su propio movimiento de gasto (P1). Mientras se confirma, la alternativa sin código nuevo es registrar **una** cuota al mes por la suma de las dos quincenas. | RECOMENDACIÓN, **a confirmar** (pregunta final) |

### R6. Edición con historial (resuelve BA-5)

Regla general **R6.0** (REQUISITO b + regla 17): todo registro **activo** se puede editar; los
anulados no. Cada edición deja en `audit_log` una fila por campo cambiado (valor anterior y
nuevo, fecha, usuario), y el historial se ve en el detalle del registro (reutilizar
`EditHistoryList` / `fetchEditHistory`, que hoy solo se usa para deuda y moto). **RECOMENDACIÓN**:
la actualización y su auditoría se hacen en **una sola operación de BD** (función o trigger), no
en dos llamadas como hoy (H11). Ya lo pedía `08-modelo-datos.md` §0 ("vía triggers"). Al editar
un registro de origen, su movimiento generado (R2.5) se actualiza en la misma operación.

| Registro | Campos editables | Efecto en saldos (siempre en BD) | Casos borde |
|---|---|---|---|
| R6.1 Movimiento (`transaction`) manual | monto, fecha, categoría, cuenta, descripción, tipo gasto↔ingreso | Gasto/Ingreso/Saldo neto/presupuesto se recalculan solos (H1). Cambiar la fecha a otro mes mueve el monto a ese mes. | Un movimiento **generado** (R2.5) solo se edita desde su origen (R2.12). |
| R6.2 Abono a deuda o a préstamo | monto, fecha | `saldo += monto_anterior − monto_nuevo`. Hoy el trigger de deudas no lo hace (H5) y el de préstamos no existe (H15). El movimiento del pagador cambia igual. | Se rechaza si el saldo queda < 0 (R5.4). Una deuda `pagada` no se reabre sola al editar (SUPUESTO; reabrir es manual). |
| R6.3 Aporte/retiro de ahorro | monto, fecha, tipo aporte↔retiro | `total_ahorrado` se recalcula con el delta y el estado `activa`↔`cumplida` se reevalúa (misma lógica de `0009`). Hoy el trigger no lo hace (H6). Pasar de aporte a retiro **anula** su movimiento (R2.10); de retiro a aporte lo **crea**. | Se rechaza si `total_ahorrado` queda < 0 (misma excepción de hoy). |
| R6.4 Pago de moto (cuota / abono a capital / abono parcial) | monto, fecha, sub-tipo | **Solo el último pago activo** se puede editar, igual que hoy solo el último se puede deshacer (H7). La edición = deshacer + volver a registrar con los valores nuevos, **atómico**, en la misma función de BD: interés, capital, saldo y plazo se recalculan con la fórmula vigente. | La nueva fecha no puede ser anterior a la del pago activo previo (rompería el orden de `0006:161-165`). Para corregir un pago intermedio: deshacer hasta él y volver a registrar (la UI lo explica). Depende de R5.3. RECOMENDACIÓN. |
| R6.5 Gasto de moto | monto, fecha, categoría, descripción, cuenta | Su movimiento se actualiza en la misma operación. | — |
| R6.6 Cambiar **Pago ↔ Gasto** | — | No es una edición de campo: se **anula** el original y se **crea** el nuevo en la otra clase, en una operación, y los dos quedan enlazados en `audit_log` ("reclasificado como…"). De Pago de moto a Gasto: solo si es el último pago activo (R6.4). | RECOMENDACIÓN |

### R7. Ajustes (resuelve d, e, f, g)

| Regla | Fuente | Detalle |
|---|---|---|
| R7.1 Ajustes es un módulo propio de navegación. | REQUISITO (f) | La posición (barra inferior o encabezado) la decide UX sin mover el FAB (regla 9). |
| R7.2 Titulares: crear, **renombrar**, archivar. | REQUISITO (d, g) | Nombre: 1-60 caracteres tras recortar espacios, único por login sin distinguir mayúsculas (SUPUESTO). Renombrar deja rastro en `audit_log`. Archivar: con confirmación; no se permite si es el único titular activo **ni si tiene préstamos activos como deudor o acreedor** (SUPUESTO); sus datos se conservan; deja de aparecer en el selector; si era el activo, se pasa al primer activo. Desarchivar no se construye ahora (SUPUESTO). |
| R7.3 Categorías: crear, renombrar, archivar, asignar grupo de presupuesto. | REQUISITO (d) | Únicas por login entre las activas (HECHO, `0001:49-50`). Una categoría archivada no sale en el registro rápido, pero los movimientos viejos siguen mostrando su nombre y sumando. **Cambiar el grupo afecta a todos los períodos**, también los pasados, porque el presupuesto lee el grupo actual (HECHO, `page.tsx:140-157`); se avisa al guardar. Al clasificar como "futuro" una categoría que no es "Ahorro", se avisa: "Los aportes en Ahorros ya suman a Futuro; no registres el mismo dinero también como gasto". Las categorías del sistema de R2.8 se pueden reclasificar, pero no archivar ni renombrar (SUPUESTO). |
| R7.4 Porcentajes del presupuesto: **por login** (iguales para todos los titulares). | REQUISITO (e) | 4 enteros de 0 a 100 que suman exactamente 100; por defecto 50/20/20/10; botón "Restablecer". Se aplican a todos los períodos que se consulten (no hay historial de % por mes, SUPUESTO). |
| R7.5 Umbrales de alerta: saldo bajo (por defecto **$600.000**) y meta de ahorro (por defecto **15%**), **por login**. | REQUISITO (d, e) + HECHO (`balance-cards.tsx:7`, `gasto-period-card.tsx:16`) | Saldo bajo: entero ≥ 0 en COP; no aplica sin ingresos (R2.14). Meta: 0-100%. Texto "Cálculo informativo, no es asesoría financiera" (regla 16). |
| R7.6 Ocultar montos | REQUISITO (d) | Por dispositivo (mismo hook que el ojito, `09` §6.3). |
| R7.7 Exportar CSV, cerrar sesión, modo oscuro | REQUISITO (d) | Como en `09` §6.3; el modo oscuro pasa de SUPUESTO a requisito confirmado. El CSV incluye los movimientos generados por R2.5. |

### R8. Presupuesto 50/20/20/10 (resuelve B9)

R8.1-R8.4 documentan lo que ya está en código (HECHO, H4). R8.5 y R8.6 son los cambios de esta sección.

- R8.1 Grupos y % por defecto: Necesidades 50%, Futuro financiero 20%, Metas 20%, Ocio 10%.
- R8.2 Presupuestado del grupo = Ingreso del período × %. Sin ingresos, el presupuesto no se muestra (`budget-section.tsx:31`).
- R8.3 Gastado del grupo = Σ gastos activos del período cuya categoría tiene ese grupo; las categorías sin grupo no suman a ninguno (hoy "Otros gastos", a propósito). Hoy, en "futuro" se suma además el neto aportes − retiros de la meta activa (`page.tsx:160-165`).
- R8.4 Clasificación inicial: Mercado, Transporte, Arriendo, Servicios, Salud, Hipoteca → necesidades; Ocio → ocio (`0011:66-76`). Diezmo y Gimnasio → necesidades es **SUPUESTO** (así lo dice el propio `0011:63-65`).
- R8.5 Con R2.9, "futuro" se calcula **solo** con movimientos (la categoría "Ahorro" incluida); se quita la suma aparte de los aportes.
- R8.6 Los % y la clasificación son editables en Ajustes (R7.3, R7.4), por login.

### R9. Criterios de aceptación (QA)

Datos base: titular "Alejandra", moto con crédito: saldo $2.776.356,45, cuota $225.000, tasa
1,99%, 14 cuotas restantes (`0007`); cuenta "Efectivo"; ingreso del mes $2.000.000 y sin gastos
(salvo donde se indique). Titular "Anderson" sin ingresos ni deudas.

| # | Dado / cuando | Entonces |
|---|---|---|
| QA1 | Alejandra: Pago → cuota de $225.000. | Interés $55.249,49; capital $169.750,51; saldo $2.606.605,94; cuotas 13. Deuda pendiente baja en $169.750,51. Movimientos de Alejandra: −$225.000 "Moto · Cuota" (categoría "Pago de deudas"). Gasto $225.000; Saldo neto $1.775.000. Ingreso de Anderson sin cambios. |
| QA2 | Alejandra: Gasto → SOAT $500.000 en esa moto. | Saldo y cuotas de la moto sin cambios. Movimientos: −$500.000 "Moto · SOAT". Gasto $500.000; Saldo neto $1.500.000. Presupuesto: suma en el grupo de "Moto", o en ninguno si está sin clasificar. |
| QA3 | Anulo el SOAT de QA2 desde Moto. | Su fila de Movimientos queda anulada en el mismo momento; Gasto $0; Saldo neto $2.000.000. En Movimientos no hay editar ni anular directo, solo "Ver en Moto". |
| QA4 | Edito el SOAT de $500.000 a $450.000. | Gasto $450.000; Saldo neto $1.550.000; `audit_log` tiene 1 fila `monto 500000 → 450000`, visible en el historial del registro. |
| QA5 | Antes de guardar un abono a capital de $500.000 (estado inicial). | La confirmación dice saldo $2.276.356,45 y cuotas 14 → 12; la cuota sigue en $225.000. Al confirmar quedan esos valores, y el Gasto del mes sube $500.000. |
| QA6 | Abono a capital de $10.000 (estado inicial). | Saldo $2.766.356,45; cuotas **14** (no 15), por R5.2. |
| QA7 | Tras QA1, deshago esa cuota (es el único pago). | Saldo $2.776.356,45, cuotas **14** (no 50) — R5.3 —, y el movimiento de $225.000 queda anulado. |
| QA8 | Tras QA1, edito la cuota a $250.000. | Interés $55.249,49; capital $194.750,51; saldo $2.581.605,94; cuotas 13; movimiento −$250.000; `audit_log` registra el cambio de monto. |
| QA9 | Hay dos pagos de moto activos; intento editar el primero. | La acción está deshabilitada con el texto "Solo se puede editar el último pago. Para corregir uno anterior, deshaz los posteriores". |
| QA10 | Reclasifico la cuota de QA1 (último pago) como Gasto "otro". | El pago queda anulado (saldo $2.776.356,45, cuotas 14) y existe un Gasto $225.000 con su movimiento; el Gasto del mes sigue en $225.000; `audit_log` enlaza ambos registros. |
| QA11 | Deuda "Banco X" con saldo $1.000.000; pago de $200.000 y luego lo edito a $250.000. | Saldo $800.000 y luego $750.000; el movimiento pasa de −$200.000 a −$250.000. Editar a $1.200.000 se rechaza y el saldo sigue en $750.000. |
| QA12 | Meta con total $300.000: aporto $100.000; luego edito ese aporte a retiro de $100.000. | Tras el aporte: total $400.000, Gasto +$100.000, "futuro" +$100.000 (**una** vez, no dos). Tras la edición: total $200.000, el movimiento del aporte queda anulado y el retiro no crea ninguno. |
| QA13 | Alejandra tiene una deuda de $750.000, la moto en $2.776.356,45 y debe $200.000 a Anderson (GPS). | Deuda pendiente de Alejandra $3.726.356,45, con el desglose "Deudas $750.000 · Moto $2.776.356,45 · Préstamos $200.000". El inicio de Anderson muestra "Por cobrar $200.000" y Deuda pendiente $0. |
| QA14 | Creo una moto "solo gastos" para Anderson, sin datos de crédito. | Se crea; no ofrece Pago; no suma a Deuda pendiente; sus gastos suman al Gasto de Anderson. Una moto con solo parte de los datos del crédito (p. ej. cuota sin tasa) se rechaza. |
| QA15 | Edito un gasto manual de $80.000 (15-dic) a $90.000 con fecha 2-ene. | Diciembre −$80.000; enero +$90.000; 2 filas en `audit_log`. Un movimiento anulado no ofrece "Editar". |
| QA16 | En Ajustes pongo 60/15/15/10. | Se guarda y el presupuesto de Anderson y el de Alejandra usan esos %. Con 60/20/20/10 (suma 110), "Guardar" está deshabilitado y explica el motivo. |
| QA17 | Cambio el umbral de saldo bajo a $400.000. | La alerta cambia para los dos titulares. |
| QA18 | Renombro "Jhon andersor" a "Anderson". | El selector y el saludo muestran "Anderson"; `audit_log` guarda el nombre anterior. No se puede archivar al único titular activo. |
| QA19 | Anderson (sin ingresos) registra un gasto de moto de $80.000. | Se guarda sin pedir ningún ingreso. El inicio muestra "Gasto del período $80.000" como dato principal y Saldo neto −$80.000 en color neutro, con "Sin ingresos registrados este mes"; **no** aparece la alerta de saldo bajo. |
| QA20 | Anderson presta $200.000 a Alejandra (GPS), sin interés, con cuota sugerida $50.000 quincenal. | Ningún movimiento ni cambio en Gasto/Ingreso/Saldo de nadie. Préstamo activo con saldo $200.000, visible en el perfil de Anderson (por cobrar) y en el de Alejandra (deuda), con el texto "Cuota sugerida $50.000 cada 15 días". |
| QA21 | Alejandra abona $70.000 a ese préstamo (monto distinto al sugerido). | Saldo $130.000. Movimientos de Alejandra: −$70.000 "Préstamo · GPS"; su Saldo neto baja $70.000. El Ingreso y el Saldo de Anderson **no** cambian. |
| QA22 | Abono de $150.000 a ese préstamo (saldo $130.000). | Se rechaza: "El abono supera el saldo pendiente ($130.000)". Un abono de $130.000 lo deja en $0 y el préstamo pasa a `pagado`. |
| QA23 | Anderson presta $300.000 a "Carlos" (no titular); Carlos abona $100.000. | Saldo $200.000; "Por cobrar" de Anderson incluye $200.000. No se crea ningún movimiento en ningún titular. |
| QA24 | Préstamo de $1.000.000 con interés del 2% mensual simple sobre el saldo (si se confirma R4b.7). Pasa un mes sin abonos. | Aparece un cargo de interés de $20.000 en el historial; saldo $1.020.000; ningún movimiento. Un abono posterior de $100.000 cubre primero los $20.000 de interés y luego $80.000 de capital: saldo $920.000. Con tipo "monto fijo $50.000": saldo inicial $1.050.000 y ningún cargo mensual. |
| QA25 | Migración (R2.13): existen 3 `motorcycle_expense` activos de oct-nov. | Cada uno tiene ahora su movimiento con la fecha original y los meses de octubre y noviembre suben en esos montos; ninguno se crea dos veces si la migración se corre de nuevo (idempotente). |
| QA26 | Alejandra paga dos quincenas de $112.500 en el mismo mes como "abono parcial" (si se confirma R5.5). | Interés cobrado **una** vez ($55.249,49 en el primer abono); cuotas 14 → 13 solo al completar los $225.000; saldo final igual al de QA1 ($2.606.605,94); dos movimientos de −$112.500. |

### Preguntas para el usuario

> **Para cerrar préstamos y moto, ¿confirmas lo siguiente?** (1) **Interés de los préstamos**:
> por cada préstamo eliges *sin interés* (por defecto), *un % mensual sobre lo que falta por
> pagar* (si te debe $1.000.000 al 2%, el mes siguiente debe $1.020.000) o *un monto fijo
> acordado* (p. ej. "me devuelves $50.000 de más"). Así lo hacen otras apps de préstamos entre
> personas. ¿Te sirve? (2) **Abonos quincenales de la moto de Alejandra**: si ella abona dos veces
> al mes ($112.500 + $112.500), ¿se registra cada abono por separado y la app cobra el interés del
> mes una sola vez y cuenta la cuota cuando se completan los $225.000? ¿O prefieres registrar una
> sola cuota al mes por el total? (3) Cuando le prestas plata a Alejandra (p. ej. los $200.000 del
> GPS), ¿está bien que **no** cuente como gasto tuyo, igual que sus abonos no cuentan como
> ingreso tuyo?

Mientras no responda: (1) se construye con la RECOMENDACIÓN R4b.7-R4b.8 (es fácil cambiarla
después); (2) se registra **una** cuota al mes por el total, sin código nuevo; (3) se mantiene el
SUPUESTO R4b.6. Nada de esto bloquea Backend ni Frontend. Todo lo demás de esta sección queda como
SUPUESTO declarado.
