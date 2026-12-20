# Fase 14 — Plan de pruebas

## Tipos de prueba a cubrir

Unitarias, integración, API, base de datos, interfaz, end-to-end, migración, concurrencia,
sincronización, seguridad, rendimiento, accesibilidad, recuperación, regresión.

## Casos de prueba mínimos

Registrar/editar/anular un gasto; registrar un abono; calcular saldo de una deuda; registrar
una cuota de moto; crear una meta de ahorro; importar Excel; detectar duplicados; operar sin
conexión; reintentar una operación fallida; evitar que un usuario consulte datos de otro
usuario.

Cada caso de prueba se detalla junto con el requisito funcional que valida (referenciar
`04-casos-de-uso.md` y `05-requisitos-funcionales.md`).

## Verificación de la entrega 2026-12-19

> Alcance: cambios sin commit sobre `a16c58b` (migraciones 0012-0017, modelo único de registros,
> Préstamos, Ajustes con pestañas, escritorio y apariencia). QA solo reporta: no se corrigió código.
> **Límite de esta verificación:** ninguna pantalla con sesión iniciada se probó en navegador. Los
> hallazgos salen de leer el código y de probar la base de datos en un Postgres desechable; la parte
> visual queda para el plan manual (c).

### (a) Verificaciones automáticas

Ejecutadas el 2026-12-19. `tsc`, `lint`, `build` y los tres checks se repitieron con las pestañas de
Ajustes (`?seccion=`) ya incluidas.

| Verificación | Resultado |
|---|---|
| `npx tsc --noEmit` | Pasa (código 0, sin errores) |
| `npm run lint` | Pasa (código 0, sin avisos) |
| `npm run build` | Pasa (código 0). Un aviso: la convención `middleware` está obsoleta en Next.js 16 (usar `proxy`) |
| `monto.check.mjs`, `record-groups.check.mjs`, `appearance.check.mjs` | Pasan los tres |
| SQL: 0001-0017 en Postgres 16, con 0012-0017 corridas **dos veces** | Pasa: las 6 se re-ejecutan sin error |
| SQL: `supabase/tests/apariencia.sql` y `registros_pagos_edicion.sql` | "TODAS LAS PRUEBAS PASARON": QA1-QA18, QA20-QA26, protecciones de 0016 y RLS entre logins |

Sin prueba automática: la interfaz (incluido QA19), las server actions y el aislamiento entre titulares
del **mismo** login. La base de prueba usa un sustituto mínimo de Supabase, no el proyecto real.

### (b) Hallazgos

**Bloqueantes:** ninguno. **Revisado y sin problema:** no hay `DELETE` físico en acciones ni en
migraciones 0012-0017; los montos pasan por `parseMonto`; Gasto, Saldo y presupuesto salen solo de
`transaction`, así que los pagos no se suman dos veces; la pantalla solo ofrece editar o anular el
último pago de moto, igual que la base; no hay rutas de `docs/` en los textos.

"Comprobado" = leído en el código o reproducido. "Plausible" = depende de algo no verificable aquí.

| # | Severidad | Dónde | Escenario → resultado incorrecto |
|---|---|---|---|
| H1 | Alta | `src/app/(app)/page.tsx:53`, `src/lib/transactions.ts:52`, `src/app/(app)/ajustes/page.tsx:49` | Se abre la app sin haber corrido la 0014 → las consultas piden columnas que no existen y el error se ignora. Inicio muestra Deuda pendiente $0 y "Aún no registras movimientos", Movimientos y el CSV salen vacíos y Ajustes queda sin categorías. Parece pérdida de datos. Comprobado por lectura. **Publicar solo después de correr las migraciones.** |
| H2 | Alta | `src/app/(app)/ajustes/actions.ts:39` (caso del usuario); también 126, 172 y 193 | Guardar Apariencia sin la 0017 → aparece "Could not find the 'color_accent' column of 'user_settings' in the schema cache". El `error.message` de Supabase llega tal cual al usuario. El patrón se repite en **todas** las acciones: `actions.ts` 107, 117, 156, 194; `ahorros/actions.ts` 52, 116, 170, 215, 248; `deudas/actions.ts` 61, 114, 167, 210, 297, 331; `moto/actions.ts` 93, 158, 198, 246, 288, 320, 342, 387, 424, 452; `movimientos/transaction-actions.ts` 70, 158, 179; `prestamos/actions.ts` 89, 141, 184, 237, 255; `login/actions.ts` 19 y 44. Al corregir, conservar los mensajes en español que lanza la base (código `P0001`, p. ej. "El abono supera el saldo pendiente"). |
| H3 | Alta (previo a esta entrega) | `src/lib/format.ts:28-38` | La fecha por defecto se calcula en hora UTC. Registrar un gasto el 31-dic a las 8:00 p. m. en Colombia → queda con fecha 1-ene y cuenta en el mes siguiente; el Inicio también cambia de mes a las 7:00 p. m. En la moto, además, impide registrar después un pago con la fecha real. Comprobado. |
| H4 | Media | `src/lib/validations/motorcycle.ts:51-54` y 75-79 | Moto totalmente pagada (saldo $0) → Editar → cambiar el nombre → Guardar: se rechaza con "El monto debe ser mayor que cero". No se puede editar una moto pagada. |
| H5 | Media | `supabase/migrations/0013_prestamos.sql:97-98` y 199 | Préstamo de $1.000.000 al 2 % creado por error con fecha de hace 3 meses → se generan 3 cargos ($60.000). Se corrige la fecha a hoy → los cargos siguen (saldo $1.060.000) y el próximo cargo se genera en 4 meses, no en 1. Reproducido en la base. |
| H6 | Media | `src/app/(app)/page.tsx:58-62` | Los intereses mensuales solo se liquidan al abrir Préstamos o Deudas. Cumplido el mes, Inicio sigue mostrando "Por cobrar" y "Deuda pendiente" sin el interés hasta visitar esas pantallas. Reproducido en la base ($1.000.000 antes, $1.060.000 después). |
| H7 | Media | `supabase/migrations/0012_moto_credito.sql:106`, 128 y 135 | Con saldo $2.606.605,94, un abono a capital mal digitado de $50.000.000 se acepta: la moto queda pagada y el Gasto del mes sube $50.000.000. Deudas y préstamos sí rechazan un pago mayor al saldo. Reproducido en la base. |
| H8 | Media | `src/lib/validations/monto.ts:12` | Escribir `50,000` (coma como separador de miles) → se guarda **$50**. Una coma seguida de tres dígitos no es un decimal válido en pesos; debería rechazarse o leerse como 50.000. Comprobado. |
| H9 | Media | `src/app/(app)/moto/actions.ts:280`, 313 y 337 | Estas acciones validan que la moto sea del titular activo, pero no que el pago sea de esa moto. Con Anderson activo, una petición armada con su moto y el id de un pago de Alejandra modifica el de ella. No ocurre desde la pantalla ni entre logins distintos, pero rompe el aislamiento entre titulares. |
| H10 (corregido: se leen todas las páginas) | Media | `src/lib/transactions.ts:39`, `src/app/(app)/movimientos/page.tsx:46-60` | La consulta trae máximo 500 filas, los totales se suman sobre ellas y ahora los **anulados** también ocupan cupo. Con 450 activos y 100 anulados en "todos los meses", el total puede quedar incompleto sin aviso. El CSV "todos los movimientos" también se corta en 500. Plausible: en Inicio, "Año completo" se cortaría en 1.000 filas (tope por defecto de Supabase). |
| H11 (corregido: metas inactivas accesibles) | Media | `src/app/(app)/ahorros/page.tsx:30` | Al archivar una meta desaparece de Ahorros. Sus movimientos siguen sumando al Gasto y ofrecen "Ver en Ahorros", pero allí ya no está: un aporte mal digitado no se puede corregir ni anular. |
| H12 | Media | `src/app/(app)/layout.tsx:45-50` | El registro rápido ofrece las categorías "Moto", "Pago de deudas" y "Ahorro" sin aviso. Quien registre la cuota en Moto y también con el botón "+" la cuenta dos veces. |
| H13 | Baja | `src/components/app/record-list.tsx:187` | Un registro anulado no se puede abrir, así que su historial (quién era, qué se cambió) no se ve desde la app, aunque está guardado. |
| H14 | Baja | `src/components/app/loan-detail.tsx:183`, `src/components/app/debt-detail.tsx:217`, `src/components/app/motorcycle-detail.tsx:361` | Historiales con texto técnico: el deudor de un préstamo aparece como un código largo, los montos como `2776356.45`, y se ven nombres internos como `cuotas_restantes` o `estado`. |
| H15 | Baja | `src/app/(app)/actions.ts:81-103` | Al **crear** un titular no se revisa si el nombre ya existe (al renombrar sí): quedan dos "Alejandra". |
| H16 | Baja | `supabase/migrations/0012_moto_credito.sql:326-328` y 371 | Cuota, luego corrección manual del saldo de la moto, luego anular o editar esa cuota → se recalcula desde el saldo previo y la corrección manual se pierde sin aviso. |
| H17 | Baja | `src/lib/validations/monto.ts:13-14` | Porcentajes con tres decimales: `0.015` se lee como 15 %. (`1.995` se rechaza.) |
| H18 | Baja | Deudas, Préstamos y Moto | No hay forma de anular una deuda, un préstamo o una moto creados por error; solo se pueden editar, saldar o marcar como pagados. |

**Recomendación:** correr las migraciones antes de publicar (H1) y corregir H2 y H3 antes de dar la
entrega por cerrada. H4 a H9 son cambios pequeños y afectan dinero o aislamiento.

**Estado tras la corrección (Coordinador, 2026-12-19):** H1-H9 y H17 corregidos. H5 y H7 van en
`supabase/migrations/0018_correcciones_qa.sql`, con pruebas nuevas en `registros_pagos_edicion.sql`; H8 y H17,
en `monto.check.mjs`. Se repitieron SQL 0001-0018 (0012-0018 dos veces), `tsc`, `lint` y `build`: pasan. H1-H4,
H6 y H9 no tienen prueba automática. 
`0019_anular_entidades.sql` cierra H18 (con pruebas) y H12 queda mitigado: aviso al elegir una categoría del sistema
y confirmación si ya hay un pago generado del mismo monto en ±3 días (sin prueba automática). Abiertos:
H13-H16.

### (c) Plan de prueba manual

**Antes de empezar.** Usa dos titulares de prueba para no tocar las cuentas reales. La pantalla redondea
a pesos: $2.606.605,94 se ve como `$ 2.606.606`. Escribe los montos con punto para miles y coma para
centavos. Si un resultado no coincide, anota el
número del paso y toma una captura.

**Preparación**

1. En Supabase → SQL Editor, corre los archivos `0012` a `0023` de `supabase/migrations/`, en orden. → Cada uno termina sin error. Si la `0014` muestra avisos "Posible duplicado", guárdalos: son movimientos que quizá registraste dos veces.
2. Ejecuta `npm run dev`, abre `http://localhost:3000` e inicia sesión. → Ves Inicio con tus movimientos. Los meses pasados pueden mostrar más gasto: ahora incluyen pagos y gastos de moto ya registrados.
3. Elige a Alejandra y abre Moto → Moto Alejandra. **Solo mira.** → Si no has registrado pagos en la app: `$ 2.776.356` y `14 de 50`.
4. Ve a Ajustes → General y agrega "Prueba A" y luego "Prueba B". → Los dos aparecen en la lista y "Prueba B" queda como "Activo ahora".

**Registro rápido, edición y anulación (con Prueba B)**

5. En Inicio toca "+", escribe `50.000`, categoría Mercado, Guardar. → Gasto `$ 50.000`, nota "Sin ingresos registrados" y **sin** alerta de saldo bajo.
6. Toca "+", elige Ingreso, escribe `2.000.000`, Guardar. → Saldo del período `$ 1.950.000` y aparece el presupuesto.
7. Toca el gasto de $50.000, cámbialo a `80.000`, Guardar cambios. → Gasto `$ 80.000`, Saldo `$ 1.920.000`.
8. Vuelve a tocar ese gasto. → "Historial de cambios" muestra el monto anterior y el nuevo.
9. Toca Anular y confirma. → Gasto `$ 0`, Saldo `$ 2.000.000`.
10. En Movimientos marca "Mostrar anulados". → El gasto aparece tachado y con la etiqueta "Anulado"; el total gastado sigue en `$ 0`.

**Moto con crédito (con Prueba B)**

11. Moto → Nueva moto → Con crédito: saldo `2.776.356,45`, cuota `225.000`, cuotas `14`, tasa `1,99`. → Se ve `$ 2.776.356` y `14 de 14`.
12. Entra a la moto → Registrar pago o gasto → Pago → Cuota, `225.000`. → Saldo `$ 2.606.606`, `13 de 14`, interés `$ 55.249`.
13. Abre Movimientos. → **Una sola** fila "Moto · Cuota" por $225.000, con "Ver en Moto".
14. Abre Inicio. → Gasto `$ 225.000` (no $450.000), Saldo `$ 1.775.000`, Deuda pendiente `$ 2.606.606`.
15. En la moto toca la cuota y cámbiala a `250.000`. → Saldo `$ 2.581.606`, sigue `13 de 14`; en Movimientos la misma fila dice $250.000.
16. Toca la cuota y anúlala. → Saldo `$ 2.776.356` y `14 de 14`; en Inicio, Gasto `$ 0`.
17. Registra Pago → Abono a capital, `500.000`. → Antes de guardar avisa: saldo `$ 2.276.356`, cuotas `14 → 12`, la cuota sigue en `$ 225.000`.
18. Confirma y revisa; luego anula ese abono. → Queda en 12 cuotas y, al anular, vuelve a `$ 2.776.356` y 14.
19. Registra Pago → Abono parcial, `112.500`. → Saldo `$ 2.719.106`, siguen **14** cuotas.
20. Registra otro Abono parcial de `112.500`. → Saldo `$ 2.606.606`, **13** cuotas: el interés se cobró una sola vez.
21. Toca el **primer** abono que hiciste (el de más abajo). → No deja editar: "Solo se puede editar o anular el último pago".
22. Registra Gasto → SOAT, `500.000`. → El saldo de la moto no cambia. En Inicio: Gasto `$ 725.000`, Saldo `$ 1.275.000`.

**Préstamos y cambio de titular**

23. Cambia a **Prueba A** → Préstamos → Nuevo préstamo: a Prueba B, concepto `GPS`, `200.000`, cuota sugerida `50.000`, quincenal, sin interés. → Saldo `$ 200.000`, "Cuota sugerida $ 50.000 cada 15 días"; no aparece nada en Movimientos.
24. Nuevo préstamo a Otra persona, "Carlos", `1.000.000`, fecha de **hace exactamente un mes**, interés `2` % mensual. Ábrelo. → Un cargo de interés de `$ 20.000` y saldo `$ 1.020.000`.
25. Nuevo préstamo a Otra persona, "Marta", `500.000`, interés Monto fijo `50.000`. → Saldo `$ 550.000`.
26. Registra a Carlos un abono de `100.000` y vuelve a Inicio. → Carlos debe `$ 920.000`; Por cobrar `$ 1.670.000`; Gasto `$ 0`.
27. Cambia a **Prueba B** y abre Inicio. → Deuda pendiente `$ 2.806.606` (Moto $2.606.606 + Préstamos $200.000). No ves a Carlos ni a Marta.
28. Préstamos → GPS → Registrar abono, `70.000`. → Saldo `$ 130.000`; Movimientos muestra "Préstamo · GPS"; en Inicio, Gasto `$ 795.000` y Saldo `$ 1.205.000`.
29. Intenta un abono de `150.000`. → Se rechaza: "El abono supera el saldo pendiente ($130.000)".
30. Cambia a **Prueba A**. → Gasto `$ 0`, ningún ingreso, Movimientos vacío y Por cobrar `$ 1.600.000`. Cambia un momento a Anderson y a Alejandra: sus datos siguen igual que antes de la prueba.

**Ajustes (cuatro pestañas arriba)**

31. General: renombra "Prueba A" a "Prueba Uno". → El selector de titular muestra el nombre nuevo.
32. Categorías: crea "Prueba QA" en el grupo Ocio, renómbrala y archívala. → Al archivarla deja de salir en el "+". "Moto", "Pago de deudas" y "Ahorro" no ofrecen renombrar ni archivar.
33. Presupuesto y alertas: escribe 60/20/20/10. → Avisa que suma 110 y no deja guardar. Con 60/15/15/10 guarda. Luego toca Restablecer. → Vuelve a 50/20/20/10.
34. Cambia el saldo bajo a `1.300.000`, guarda y mira el Inicio de Prueba B. → Alerta "Por debajo de $ 1.300.000". Vuelve a dejarlo en `600.000` (o tu valor).
35. Apariencia → Este dispositivo: prueba Oscuro y "Ocultar montos de ingreso". → La app se oscurece con textos legibles y los ingresos se ven como puntos. Devuélvelos a como estaban.
36. Apariencia: elige otro tema y otra tipografía, Guardar apariencia y recorre Inicio, Movimientos y Moto. → Cambian en toda la app y siguen al recargar. "Volver a los de siempre" los restaura.
37. Apariencia → Logo y nombre: sube un PNG de menos de 200 KB y cambia el nombre. → Se ven en la barra lateral y el nombre y el logo siguen al recargar. Una imagen de más de 200 KB se rechaza. Quita el logo y vacía el nombre.

**Computador y celular**

38. En el computador (ventana de 1440 px) recorre Inicio, Movimientos, la moto, un préstamo y las cuatro pestañas de Ajustes. → Menú a la izquierda, contenido en columnas que llenan el ancho, sin grandes vacíos ni textos cortados.
39. En el celular (o F12 → modo móvil, 390 px) repite el recorrido. → Una columna, seis opciones abajo y el engranaje de Ajustes arriba. Nada se sale por los lados; las pestañas de Ajustes se deslizan; al tocar "+", Guardar queda visible.

**Metas, deudas y reportes (0020)**

39a. Ahorros: crea una meta de `100.000`, registra un aporte de `60.000` y edita el objetivo a `50.000`. → Queda "Cumplida" y el cambio sale en Historial de ediciones.
39b. Toca Anular meta. → Se rechaza porque tiene aportes. Toca Inactivar meta. → Pasa a "Inactivas"; ábrela ahí y reactívala.
39c. Anula el aporte y luego la meta. → Queda tachada en "Anulados".
39d. Deudas: crea una con descripción y vencimiento de ayer. → La tarjeta muestra la descripción y "Vencida hace 1 día"; Registrar abono funciona desde la lista.
39e. Reportes → Este mes. → "Gasto" es igual al de Inicio en el mismo mes; tocar una categoría abre sus movimientos y la suma coincide. Exportar gastos descarga ese mismo período.

39f. Reportes → Para decidir. → "Llevas" es igual al Gasto de Inicio de este mes (sin contar gastos con fecha futura). Mueve un control del simulador: cambia el total y no se guarda nada al recargar.
39g. Movimientos: toca un día del calendario. → La lista queda solo con ese día y el total coincide.

**Tarjeta de crédito y montos (0021 a 0023)**

39h. En cualquier Monto escribe `abc1500000`. → Queda `1.500.000`.
39i. Deudas: crea "Tarjeta prueba" marcada como tarjeta, con `100.000`. Registra una compra propia de `50.000` con categoría. → Valor a pagar `150.000`; el Gasto de Inicio no cambia.
39j. Registra una compra de `200.000` para el otro titular. → Debes `350.000`; aparece en Préstamos.
39k. Abona `150.000`. → Debes `200.000`; en Movimientos sale un gasto de `150.000` y el Saldo de Inicio baja lo mismo.
39k2. En Préstamos, registra que el otro titular te pagó `50.000` de los `200.000`. → El Ingreso de Inicio sube `50.000` y le faltan `150.000`.
39l. En Inicio toca "+", elige la tarjeta como cuenta y guarda `10.000`. → Debes `210.000`. Toca Deshacer. → Vuelve a `200.000`.

**Limpieza**

40. Con Prueba Uno, abona lo que falta: GPS `130.000`, Carlos `920.000`, Marta `550.000`. → Los tres quedan "Pagado". Luego, en Ajustes → General, archiva los dos titulares de prueba. → Desaparecen del selector; sus datos no suman a los tuyos.
