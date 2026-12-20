/**
 * Copys centralizados de autenticación (Login/Register) y mensajes
 * genéricos de UI. Ningún componente debe tener un string de validación o
 * error hardcodeado — todo pasa por aquí, para que un cambio de tono o de
 * redacción se haga en un solo lugar.
 */

export const authMessages = {
  login: {
    title: "Bienvenido de nuevo",
    subtitle: "Ingresa con tu cuenta para ver tus cuentas claras.",
    submit: "Iniciar sesión",
    submitLoading: "Ingresando...",
    switchPrompt: "¿No tienes cuenta?",
    switchAction: "Crear una cuenta",
  },
  register: {
    title: "Crea tu cuenta",
    subtitle: "Tu dinero, más claro. Empieza en menos de un minuto.",
    submit: "Crear cuenta",
    submitLoading: "Creando cuenta...",
    switchPrompt: "¿Ya tienes cuenta?",
    switchAction: "Iniciar sesión",
  },
  fields: {
    nombre: {
      label: "Nombre",
      placeholder: "Anderson",
      description: "Se usa como nombre de tu primer titular.",
    },
    email: {
      label: "Correo",
      placeholder: "tu@correo.com",
    },
    password: {
      label: "Contraseña",
      placeholder: "••••••••",
      toggleShow: "Mostrar contraseña",
      toggleHide: "Ocultar contraseña",
    },
  },
  security: {
    title: "Tus datos, aislados por titular",
    description:
      "Cada titular ve solo su propia información. La protección está en la base de datos, no solo en la app.",
  },
  notices: {
    checkEmail: "Cuenta creada. Revisa tu correo para confirmarla antes de iniciar sesión.",
  },
} as const;

export const validationMessages = {
  nombre: {
    required: "Ingresa tu nombre.",
    min: "El nombre debe tener al menos 2 caracteres.",
  },
  email: {
    required: "Ingresa tu correo.",
    invalid: "Ingresa un correo válido.",
  },
  password: {
    required: "Ingresa tu contraseña.",
    min: "La contraseña debe tener al menos 6 caracteres.",
  },
  monto: {
    required: "Ingresa un monto.",
    positive: "El monto debe ser mayor que cero.",
  },
  cuenta: {
    required: "Selecciona una cuenta.",
  },
  fecha: {
    required: "Selecciona una fecha.",
  },
  acreedor: {
    required: "Ingresa el acreedor.",
  },
  numeroCuotas: {
    required: "Ingresa el número de cuotas.",
    positive: "Debe ser mayor que cero.",
  },
  tasa: {
    required: "Ingresa la tasa de interés mensual.",
    range: "Debe estar entre 0 y 100.",
  },
} as const;

export const genericMessages = {
  unexpectedError: "Ocurrió un error inesperado. Intenta de nuevo.",
} as const;

export const titularMessages = {
  switcherLabel: "Cambiar de titular",
  dialogTitle: "Titulares",
  addLabel: "Agregar titular",
  namePlaceholder: "Nombre",
  addSubmit: "Agregar",
  addSubmitLoading: "Agregando...",
  nameRequired: "Ingresa un nombre.",
  nameTooLong: "Máximo 60 caracteres.",
  notAuthenticated: "No se encontró la sesión — vuelve a iniciar sesión.",
  invalidTitular: "Ese titular no es válido para esta cuenta.",
  createFailed: "No se pudo crear el titular.",
  createdWithoutAccount:
    "El titular se creó, pero falló su cuenta por defecto",
} as const;

export const navMessages = {
  dashboard: "Inicio",
  movimientos: "Movimientos",
  deudas: "Deudas",
  moto: "Moto",
  ahorros: "Ahorros",
  prestamos: "Préstamos",
  reportes: "Reportes",
  ajustes: "Ajustes",
  signOut: "Cerrar sesión",
  addTransaction: "Registrar movimiento",
} as const;

export const dashboardMessages = {
  title: "Hola",
  saldo: "Saldo del período",
  debtPending: "Deuda pendiente — a hoy",
  debtBreakdown: { deudas: "Deudas", moto: "Moto", prestamos: "Préstamos" },
  porCobrar: "Por cobrar",
  saldoBajo: (umbral: string) => `Por debajo de ${umbral}`,
  sinIngresos: "Sin ingresos registrados este período",
  gasto: "Gasto del período",
  hideAmount: "Ocultar valor",
  showAmount: "Mostrar valor",
  gastoAlerta: {
    sobreIngreso: "Estás gastando más de lo que ingresa este período.",
    sinMargenAhorro: (meta: number) =>
      `Sin margen de ahorro: ya usaste más del ${100 - meta}% de lo que ingresa (meta: ${meta}%).`,
  },
  recentTitle: "Últimos movimientos",
  recentEmpty: "Aún no registras movimientos — toca \"+\" para el primero.",
  viewAll: "Ver todos",
  periodFilter: {
    title: "Período",
    triggerLabel: "Cambiar período",
    mes: "Mes",
    anio: "Año completo",
    anioLabel: (anio: string) => `Año ${anio}`,
    prevMonth: "Mes anterior",
    nextMonth: "Mes siguiente",
    prevYear: "Año anterior",
    nextYear: "Año siguiente",
    backToToday: "Volver a hoy",
    apply: "Aplicar",
  },
} as const;

export const budgetMessages = {
  title: "Presupuesto del período",
  groups: {
    necesidades: "Necesidades",
    futuro: "Futuro financiero",
    metas: "Metas",
    ocio: "Ocio",
  },
  sinIngreso: "Registra un ingreso del período para ver el reparto del presupuesto.",
  excedido: "Superaste lo presupuestado de este grupo.",
} as const;

export const debtMessages = {
  title: "Deudas",
  newDebt: "Nueva deuda",
  empty: "Aún no registras deudas.",
  active: "Activas",
  allPaid: "No tienes deudas pendientes.",
  paidCount: (n: number) => `Pagadas (${n})`,
  paidShare: "Porcentaje pagado",
  progress: (pagado: string, total: string) => `Pagado ${pagado} de ${total}`,
  overpaid: (monto: string) => `Pagaste ${monto} de más`,
  closedWith: (monto: string) => `Cerrada con ${monto} sin pagar`,
  due: (dias: number) => {
    const n = Math.abs(dias);
    if (dias === 0) return "Vence hoy";
    return `${dias < 0 ? "Vencida hace" : "Vence en"} ${n} ${n === 1 ? "día" : "días"}`;
  },
  summary: {
    total: "Debes en total",
    overdue: "Vencidas",
    overdueCount: (n: number) => (n === 1 ? "1 deuda" : `${n} deudas`),
    next: "Próximo vencimiento",
  },
  formTitle: "Nueva deuda",
  fields: {
    acreedor: { label: "¿A quién le debes?", placeholder: "Ej. Bancolombia" },
    descripcion: { label: "Descripción (opcional)", placeholder: "Ej. Compra del celular" },
    montoInicial: { label: "Monto inicial", placeholder: "$ 0" },
    saldoPendiente: { label: "Saldo pendiente", placeholder: "$ 0" },
    fechaInicio: { label: "Fecha de inicio" },
    fechaVencimiento: { label: "Fecha de vencimiento (opcional)" },
    cuotaPactada: { label: "Valor de cada cuota (opcional)", placeholder: "$ 0" },
    frecuencia: { label: "Frecuencia (opcional)" },
  },
  frequency: {
    semanal: "Semanal",
    quincenal: "Quincenal",
    mensual: "Mensual",
    unico: "Pago único",
  },
  submit: "Guardar deuda",
  submitLoading: "Guardando...",
  detail: {
    back: "Deudas",
    saldoPendiente: "Saldo pendiente",
    montoInicial: "Monto inicial",
    cuotaPactada: "Valor de cada cuota",
    frecuencia: "Frecuencia",
    fechaInicio: "Inicio",
    fechaVencimiento: "Vencimiento",
    history: "Abonos",
    historyEmpty: "Aún no registras abonos.",
    markPaid: "Marcar como pagada",
    markPaidConfirm: "¿Marcar esta deuda como pagada? Su historial de abonos se conserva.",
    paidBadge: "Pagada",
    activeBadge: "Activa",
    edit: "Editar",
  },
  paymentForm: {
    title: "Registrar abono",
  },
  editForm: {
    title: "Editar deuda",
    submit: "Guardar cambios",
    submitLoading: "Guardando...",
  },
  editHistory: {
    title: "Historial de ediciones",
    empty: "Aún no has editado esta deuda.",
    fieldLabels: {
      acreedor: "Acreedor",
      descripcion: "Descripción",
      monto_inicial: "Monto inicial",
      saldo_pendiente: "Saldo pendiente",
      fecha_inicio: "Fecha de inicio",
      fecha_vencimiento: "Fecha de vencimiento",
      cuota_pactada: "Cuota pactada",
      frecuencia: "Frecuencia",
      es_tarjeta: "Es tarjeta",
    },
  },
  abono: "Abono",
  prestamosRecibidos: "Préstamos que te hicieron",
} as const;

export const cardMessages = {
  question: "¿Es una tarjeta de crédito?",
  no: "No, otra deuda",
  yes: "Sí, es tarjeta",
  hint: "Podrás registrar cada gasto y cada abono.",
  saldoHoy: "¿Cuánto debes hoy en la tarjeta?",
  saldoAnterior: "Saldo al empezar a registrarla",
  badge: "Tarjeta",
  debes: "Valor a pagar",
  mes: (compras: string, pagos: string) => `Este mes: gastos ${compras} · abonos ${pagos}`,
  register: "Registrar gasto",
  compra: "Gasto",
  pago: "Abono",
  history: "Gastos y abonos",
  historyEmpty: "Aún no registras gastos ni abonos.",
  nota: "Cada gasto sube el valor a pagar. Se descuenta de tu ingreso cuando registras el abono.",
  para: "¿Para quién es?",
  paraMi: "Para mí",
  paraOtra: "Otra persona",
  paraPrestamo: (nombre: string) => `Ya está en Préstamos: ${nombre}`,
  persona: { label: "Nombre de quien te debe", placeholder: "Ej. Carlos" },
  personaRequired: "Escribe el nombre de quien te debe este gasto.",
  helpOther: "Sube lo que debes en la tarjeta y crea un préstamo en Préstamos. Cuando te pague, se suma a tu ingreso.",
  helpLinked: "Sube lo que debes en la tarjeta y se une a ese préstamo, sin crear otro. Lo que te pague se suma a tu ingreso.",
  categoria: "Categoría (opcional)",
  sinCategoria: "Sin categoría",
  cuotas: "¿A cuántas cuotas?",
  meses: (n: number) => `a ${n} meses`,
  teDebe: (nombre: string, saldo: string) => `${nombre} te debe ${saldo}`,
  tePago: (nombre: string) => `${nombre} ya te pagó`,
  quickHint: "Sube el valor a pagar de la tarjeta; se descuenta de tu ingreso cuando la abones. Si es a cuotas o para otra persona, regístralo en Deudas.",
  cuentaMovimiento: "Tarjeta de crédito",
} as const;

export const motorcycleMessages = {
  title: "Moto",
  newMotorcycle: "Nueva moto",
  empty: "Aún no registras una moto.",
  soloGastosBadge: "Solo gastos",
  creditMode: {
    label: "¿Tiene crédito?",
    credito: "Con crédito",
    soloGastos: "Solo gastos",
    soloGastosHelp:
      "Solo llevarás el control de sus gastos (mantenimiento, SOAT…). No suma a Deuda pendiente.",
  },
  formTitle: "Nueva moto",
  fields: {
    nombre: { label: "Nombre", placeholder: "Ej. Moto Anderson" },
    valorInicial: { label: "Valor inicial (opcional)", placeholder: "$ 0" },
    saldoFinanciacion: { label: "Saldo de financiación actual", placeholder: "$ 0" },
    cuotaPactada: { label: "Cuota pactada", placeholder: "$ 0" },
    numeroTotalCuotas: { label: "Número total de cuotas", placeholder: "0" },
    tasaInteresMensual: { label: "Tasa de interés mensual (%)", placeholder: "0.0" },
    fechaInicio: { label: "Fecha de inicio" },
  },
  submit: "Guardar moto",
  submitLoading: "Guardando...",
  detail: {
    back: "Moto",
    saldoFinanciacion: "Saldo de financiación",
    cuotaPactada: "Cuota pactada",
    cuotasRestantes: (restantes: number, total: number) => `${restantes} de ${total}`,
    cuotasRestantesLabel: "Cuotas restantes",
    tasaInteresMensual: "Tasa mensual",
    fechaInicio: "Inicio del crédito",
    history: "Pagos y gastos",
    historyEmpty: "Aún no registras pagos ni gastos.",
    totalGastos: "Gastado en la moto",
    paidBadge: "Pagada",
    activeBadge: "Activa",
    edit: "Editar",
  },
  editForm: {
    title: "Editar moto",
    submit: "Guardar cambios",
    submitLoading: "Guardando...",
  },
  editHistory: {
    title: "Historial de ediciones",
    empty: "Aún no has editado esta moto.",
    fieldLabels: {
      nombre: "Nombre",
      valor_inicial: "Valor inicial",
      saldo_financiacion: "Saldo de financiación",
      cuota_pactada: "Cuota pactada",
      numero_total_cuotas: "Número total de cuotas",
      tasa_interes_mensual: "Tasa de interés mensual",
      fecha_inicio: "Fecha de inicio del crédito",
    },
  },
  register: "Registrar pago o gasto",
  registerGasto: "Registrar gasto",
  clase: {
    label: "¿Qué vas a registrar?",
    pago: "Pago",
    gasto: "Gasto",
  },
  paymentHelp: {
    cuota: "Paga el interés del mes y descuenta una cuota.",
    abono_parcial:
      "Abono quincenal: el interés del mes se cobra una vez y la cuota cuenta al completarse.",
    abono_capital: "Abono a capital: reduce el plazo, no la cuota.",
  },
  paymentSubmit: {
    cuota: "Registrar cuota",
    abono_parcial: "Registrar abono parcial",
    abono_capital: "Registrar abono a capital",
  },
  preview: (saldo: string, antes: number, despues: number, cuota: string) =>
    `Saldo quedará en ${saldo}. Cuotas restantes: ${antes} → ${despues}. La cuota sigue en ${cuota}.`,
  previewTitle: "Confirma el abono a capital",
  lastOnly:
    "Solo se puede editar o anular el último pago. Para corregir uno anterior, anula los posteriores.",
  reclassify: {
    title: "¿Era un gasto y no un pago?",
    submit: "Reclasificar como gasto",
    confirm:
      "¿Reclasificar este pago como gasto? El pago se anula (saldo y cuotas vuelven a como estaban) y se crea un gasto por el mismo monto.",
  },
  paymentForm: {
    title: "Registrar pago",
    tipo: {
      cuota: "Cuota",
      abono_parcial: "Abono parcial",
      abono_capital: "Abono a capital",
    },
  },
  paymentType: {
    cuota: "Cuota",
    abono_parcial: "Abono parcial",
    abono_capital: "Abono a capital",
  },
  expenses: {
    category: {
      soat: "SOAT",
      tecnomecanica: "Tecnomecánica",
      pastillas: "Pastillas de freno",
      correa: "Correa/Cadena",
      seguro: "Seguro",
      mantenimiento: "Mantenimiento general",
      otro: "Otro",
    },
    fields: {
      categoria: { label: "Categoría" },
    },
  },
} as const;

export const transactionMessages = {
  formTitle: {
    gasto: "Registrar gasto",
    ingreso: "Registrar ingreso",
  },
  type: {
    gasto: "Gasto",
    ingreso: "Ingreso",
  },
  fields: {
    monto: { label: "Monto", placeholder: "$ 0" },
    cuenta: { label: "Cuenta" },
    categoria: { label: "Categoría (opcional)" },
    fecha: { label: "Fecha" },
    descripcion: { label: "Descripción (opcional)", placeholder: "Agregar nota..." },
  },
  submit: "Guardar",
  submitLoading: "Guardando...",
  empty: "No hay movimientos con estos filtros.",
  noAccounts:
    "Este titular todavía no tiene cuentas activas — crea una antes de registrar un movimiento.",
  filters: {
    type: "Tipo",
    category: "Categoría",
    account: "Cuenta",
    month: "Mes",
    allMonths: "Todos los meses",
    range: (desde: string | null, hasta: string) =>
      desde === hasta ? desde : desde ? `Del ${desde} al ${hasta}` : `Hasta el ${hasta}`,
    search: "Buscar",
    searchPlaceholder: "Buscar por descripción...",
    all: "Todos",
    apply: "Filtrar",
    clear: "Limpiar filtros",
    export: "Exportar CSV",
  },
  summary: {
    totalGastos: "Total gastado",
    totalIngresos: "Total ingresos",
    byCategory: "Gastos por categoría",
    hideAmount: "Ocultar valor",
    showAmount: "Mostrar valor",
  },
} as const;

export const savingsMessages = {
  title: "Ahorros",
  newGoal: "Nueva meta",
  empty: "No tienes una meta de ahorro activa.",
  goalsLabel: "Metas de ahorro",
  inactiveCount: (n: number) => `Inactivas (${n})`,
  formTitle: "Nueva meta de ahorro",
  editTitle: "Editar meta",
  edit: "Editar",
  fields: {
    nombre: { label: "Nombre", placeholder: "Ej. Colchón de emergencia" },
    montoObjetivo: { label: "Monto objetivo", placeholder: "$ 0" },
    fechaObjetivo: { label: "Fecha objetivo (opcional)" },
  },
  submit: "Guardar meta",
  submitLoading: "Guardando...",
  detail: {
    saved: "Ahorrado",
    goal: "Meta",
    progress: (ahorrado: string, objetivo: string) => `${ahorrado} de ${objetivo}`,
    fechaObjetivo: "Fecha objetivo",
    suggestedContribution: (monto: string) =>
      `Aporte sugerido: ${monto}/mes para llegar a tiempo (cálculo informativo, no es asesoría financiera).`,
    archive: "Inactivar meta",
    archiveConfirm:
      "¿Inactivar esta meta? Deja de pedir aportes, pero conserva lo ahorrado y su historial. Puedes reactivarla cuando quieras.",
    reactivate: "Reactivar meta",
    editHistory: "Historial de ediciones",
    editHistoryEmpty: "Aún no has editado esta meta.",
    fieldLabels: {
      nombre: "Nombre",
      monto_objetivo: "Monto objetivo",
      fecha_objetivo: "Fecha objetivo",
      estado: "Estado",
    },
    doneBadge: "Cumplida",
    activeBadge: "Activa",
    archivedBadge: "Inactiva",
    history: "Aportes y retiros",
    historyEmpty: "Aún no registras aportes ni retiros.",
  },
  contributionForm: {
    title: "Registrar aporte o retiro",
    submitByTipo: { aporte: "Registrar aporte", retiro: "Registrar retiro" },
    tipo: {
      aporte: "Aporte",
      retiro: "Retiro",
    },
  },
  contributionType: {
    aporte: "Aporte",
    retiro: "Retiro",
  },
} as const;

/** Analítica (Reportes → Para decidir y Movimientos). Describe; nunca aconseja (regla 16). */
export const analyticsMessages = {
  empty: "Registra algunos gastos y aquí verás tu ritmo, tus patrones y un simulador.",
  weekdays: ["lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"],
  signals: "Para mirar con calma",
  disclaimer:
    "Son cálculos sobre lo que has registrado en los últimos 6 meses. Es información, no asesoría financiera.",
  pace: {
    title: (mes: string) => `Cómo va ${mes.toLowerCase()}`,
    basis: (n: number) =>
      n === 1
        ? "Comparado con 1 mes cerrado. Con más meses la estimación será mejor."
        : `Comparado con tus últimos ${n} meses cerrados.`,
    noBasis: "Cuando cierres tu primer mes completo verás aquí cuánto terminarías gastando.",
    close: "Cerrarías el mes cerca de",
    status: (llevas: string, dif: string, signo: number) =>
      signo === 0
        ? `Llevas ${llevas}, lo mismo que a esta fecha en un mes típico.`
        : `Llevas ${llevas}: ${dif} ${signo > 0 ? "más" : "menos"} que a esta fecha en un mes típico.`,
    range: (min: string, max: string) => `Según el mes que se repita, entre ${min} y ${max}.`,
    thisMonth: "Este mes",
    typical: "Mes típico",
    chartLabel: "Gasto acumulado por día",
    readout: (dia: number, real: string | null, tipico: string) =>
      real === null
        ? `Día ${dia}: en un mes típico, ${tipico}`
        : `Día ${dia}: llevabas ${real}; en un mes típico, ${tipico}`,
  },
  sim: {
    title: "¿Y si gastas menos?",
    help: "Mueve las categorías y mira cuánto quedaría libre. No guarda ni cambia nada.",
    perMonth: (monto: string) => `${monto} al mes`,
    perYear: (monto: string) => `${monto} en un año`,
    cut: (pct: number) => (pct === 0 ? "Sin cambio" : `${pct}% menos`),
    freed: "Quedarían libres",
    hint: "Mueve un control para ver el efecto.",
    goal: (nombre: string, meses: number) =>
      `Si lo ahorras, llegarías a «${nombre}» en ${meses} ${meses === 1 ? "mes" : "meses"}.`,
    note: "Usa tu promedio mensual por categoría. No incluye moto, deudas ni ahorro, porque son compromisos.",
    empty: "Ponle categoría a tus gastos para poder simular.",
  },
  unusual: {
    title: "Fuera de lo normal este mes",
    none: "Ningún gasto de este mes se sale de lo habitual en su categoría.",
    usual: (categoria: string, monto: string) => `en ${categoria} lo habitual es ${monto}`,
    badge: (veces: string) => `${veces} veces lo habitual`,
  },
  recurring: {
    title: "Gastos que se repiten",
    none: "Aún no hay gastos con la misma descripción en varios meses.",
    total: (monto: string) => `Suman unos ${monto} al mes. ¿Los sigues usando todos?`,
    months: (n: number) => `Aparece en ${n} meses`,
  },
  small: {
    title: "Compras pequeñas este mes",
    none: (tope: string) => `No tienes compras de hasta ${tope} este mes.`,
    summary: (n: number, tope: string, pct: number) =>
      `${n === 1 ? "1 compra" : `${n} compras`} de hasta ${tope}: el ${pct}% de tu gasto del mes.`,
  },
  week: {
    title: "Tu semana",
    none: "Con 4 semanas de registros verás qué día gastas más.",
    summary: (dia: string, monto: string) => `El ${dia} es tu día más caro: ${monto} en promedio.`,
  },
  calendar: {
    title: (mes: string) => `Gasto por día · ${mes}`,
    show: "Ver gasto por día",
    summary: (dia: string, monto: string, n: number) =>
      `Día más alto: ${dia}, con ${monto}. Gastaste en ${n} ${n === 1 ? "día" : "días"}.`,
  },
} as const;

export const reportMessages = {
  title: "Reportes",
  tabs: { resumen: "Resumen", decidir: "Para decidir" },
  export: "Exportar gastos",
  rangeLabel: "Período del reporte",
  ranges: {
    mes: "Este mes",
    mes_pasado: "Mes pasado",
    "3m": "3 meses",
    "6m": "6 meses",
    anio: "Este año",
    anio_pasado: "Año pasado",
    todo: "Todo",
  },
  empty: "No hay gastos en este período. Prueba con otro.",
  total: "Gasto",
  vsPrev: "que en el período anterior",
  topCategory: "En lo que más gastas",
  topCategoryNote: (monto: string, pct: number) => `${monto}, el ${pct}% del total`,
  average: "Promedio por mes",
  averageNote: "Solo meses completos",
  averageLine: (monto: string) => `Promedio ${monto}`,
  others: "Otras",
  count: "Número de gastos",
  countNote: (monto: string) => `${monto} en promedio`,
  income: "Ingresos",
  insights: "Lo que muestran tus datos",
  byCategory: "En qué se va tu plata",
  byCategoryHelp: "Toca una categoría para ver sus movimientos.",
  byCategoryHelpPrev:
    "Cada cambio compara con el mismo tramo del período anterior. Toca una categoría para ver sus movimientos.",
  share: (pct: number) => (pct < 1 ? "Menos del 1%" : `${pct}%`),
  byMonth: "Tendencia por mes",
  byMonthHelp: "Toca un mes para ver sus movimientos.",
  inProgress: "en curso",
  table: "Ver como tabla",
  month: "Mes",
  biggest: "Gastos más grandes",
  seeAll: (n: number) => (n === 1 ? "Ver el gasto del período" : `Ver los ${n} gastos del período`),
  change: (pct: number) => (pct === 0 ? "Igual" : `${Math.abs(pct)}% ${pct > 0 ? "más" : "menos"}`),
} as const;

/** Modelo único de registro (docs/09 §6.1.4): mismo vocabulario en todos los módulos. */
/** Anular una deuda, un préstamo o una moto creados por error. */
export const voidMessages = {
  debt: "Anular deuda",
  loan: "Anular préstamo",
  moto: "Anular moto",
  goal: "Anular meta",
  confirm:
    "¿Anular este registro? Úsalo solo si lo creaste por error. Dejará de sumar en tus totales y no se puede reactivar.",
  listTitle: (n: number) => `Anulados (${n})`,
} as const;

/** Evita contar dos veces un pago que ya tiene su propio módulo. */
export const duplicateMessages = {
  systemCategory:
    "Los pagos que registras en Moto, Deudas, Préstamos o Ahorros ya cuentan como gasto. Si lo anotaste allí, no lo repitas aquí.",
  found: (monto: string, descripcion: string, fecha: string) =>
    `Ya hay un pago de ${monto} del ${fecha} (${descripcion}). Si es el mismo, contaría dos veces. ¿Guardarlo de todas formas?`,
} as const;

export const recordMessages = {
  showAnulados: "Mostrar anulados",
  anuladoBadge: "Anulado",
  monthNet: "Neto del mes",
  openActions: (titulo: string) => `Editar o anular: ${titulo}`,
  editTitle: "Editar registro",
  anular: "Anular",
  anulando: "Anulando...",
  anularConfirm: (titulo: string, monto: string) =>
    `¿Anular "${titulo}" por ${monto}? Seguirá en el historial marcado como anulado y deja de contar en los totales.`,
  saveChanges: "Guardar cambios",
  saving: "Guardando...",
  confirm: "Confirmar",
  back: "Volver",
  saved: (monto: string) => `Guardado — ${monto}`,
  undo: "Deshacer",
  undone: "Registro anulado.",
  error: "No se pudo guardar. Intenta de nuevo.",
  history: "Historial de cambios",
  historyEmpty: "Este registro no se ha editado.",
  historyLoading: "Cargando historial...",
  fields: {
    monto: { label: "Monto", placeholder: "$ 0" },
    fecha: { label: "Fecha" },
    descripcion: { label: "Descripción (opcional)", placeholder: "Agregar nota..." },
  },
  fieldLabels: {
    monto: "Monto",
    fecha: "Fecha",
    estado: "Estado",
    tipo: "Tipo",
    categoria: "Categoría",
    category_id: "Categoría",
    account_id: "Cuenta",
    descripcion: "Descripción",
    cuotas: "Cuotas",
    reclasificado_como: "Reclasificado como gasto",
  } as Record<string, string>,
  /** Movimientos generados (R2.12): se editan y anulan desde su origen. */
  origen: {
    debt_payment: { href: "/deudas", label: "Ver en Deudas" },
    debt_purchase: { href: "/deudas", label: "Ver en Deudas" },
    motorcycle_payment: { href: "/moto", label: "Ver en Moto" },
    motorcycle_expense: { href: "/moto", label: "Ver en Moto" },
    savings_contribution: { href: "/ahorros", label: "Ver en Ahorros" },
    loan_payment: { href: "/prestamos", label: "Ver en Préstamos" },
    loan_income: { href: "/prestamos", label: "Ver en Préstamos" },
  } as Record<string, { href: string; label: string }>,
} as const;

export const loanMessages = {
  title: "Préstamos",
  newLoan: "Nuevo préstamo",
  empty: "Aún no registras préstamos.",
  porCobrar: "Por cobrar",
  loQueDebes: "Lo que debes",
  paid: "Pagados",
  progress: (pagado: string, total: string) => `${pagado} de ${total}`,
  otorgadoA: (nombre: string) => `Le prestaste a ${nombre}`,
  recibidoDe: (nombre: string) => `Te prestó ${nombre}`,
  form: {
    createTitle: "Nuevo préstamo",
    editTitle: "Editar préstamo",
    deudor: "¿A quién le prestas?",
    otraPersona: "Otra persona",
    personaEntidad: { label: "Nombre de quien recibe", placeholder: "Ej. Carlos" },
    concepto: { label: "Concepto (opcional)", placeholder: "Ej. GPS" },
    monto: { label: "Monto prestado", placeholder: "$ 0" },
    fecha: { label: "Fecha del préstamo" },
    fechaVencimiento: { label: "Fecha límite (opcional)" },
    cuotaSugerida: { label: "Cuota sugerida (opcional)", placeholder: "$ 0" },
    frecuencia: "Frecuencia de la cuota (opcional)",
    sinFrecuencia: "Sin definir",
    tipoInteres: "Interés",
    tipoInteresFijo: "El tipo de interés no se cambia después de crear el préstamo.",
    interes: {
      ninguno: "Sin interés",
      porcentaje_mensual: "% mensual",
      monto_fijo: "Monto fijo",
    },
    valorInteres: {
      porcentaje_mensual: { label: "% mensual sobre lo que falta por pagar", placeholder: "2" },
      monto_fijo: { label: "Interés acordado (se suma una vez)", placeholder: "$ 0" },
    },
    usuraNote:
      "Informativo: en Colombia la Superintendencia Financiera certifica una tasa de usura; conviene revisar que el % no la supere. No es asesoría legal ni financiera.",
    notas: { label: "Notas (opcional)", placeholder: "Agregar nota..." },
    personaRequired: "Elige un titular o escribe el nombre de quien recibe.",
    submit: "Guardar préstamo",
    submitLoading: "Guardando...",
  },
  detail: {
    back: "Préstamos",
    saldo: "Saldo pendiente",
    montoPrestado: "Monto prestado",
    fecha: "Fecha",
    vencimiento: "Fecha límite",
    interes: "Interés",
    sinInteres: "Sin interés",
    porcentaje: (v: number) => `${v}% mensual sobre el saldo`,
    montoFijo: (v: string) => `${v} fijo`,
    cuotaSugerida: (monto: string, frecuencia: string | null) =>
      `Cuota sugerida ${monto}${frecuencia ? ` ${frecuencia}` : ""}`,
    frecuencia: {
      semanal: "cada semana",
      quincenal: "cada 15 días",
      mensual: "cada mes",
      unico: "en un solo pago",
    } as Record<string, string>,
    activeBadge: "Activo",
    paidBadge: "Pagado",
    edit: "Editar",
    register: "Registrar abono",
    history: "Abonos e intereses",
    historyEmpty: "Aún no hay abonos.",
    abono: "Abono",
    cargoInteres: "Cargo de interés",
    cargoInteresContexto: "Suma al saldo · no es un movimiento",
    editHistory: "Historial de ediciones",
    editHistoryEmpty: "Aún no has editado este préstamo.",
    fieldLabels: {
      persona_entidad: "Deudor",
      deudor_titular_id: "Deudor (titular)",
      concepto: "Concepto",
      monto: "Monto",
      fecha: "Fecha",
      fecha_vencimiento: "Fecha límite",
      cuota_sugerida: "Cuota sugerida",
      frecuencia: "Frecuencia",
      valor_interes: "Interés",
      notas: "Notas",
    } as Record<string, string>,
  },
} as const;

/** Ajustes (docs/09 §6.3, docs/05 R7). */
export const settingsMessages = {
  title: "Ajustes",
  saved: "Guardado.",
  error: "No se pudo guardar. Intenta de nuevo.",
  cancel: "Cancelar",
  save: "Guardar",
  titulares: {
    title: "Titulares",
    description: "Cada titular tiene sus propios movimientos, deudas, moto, préstamos y ahorros.",
    active: "Activo ahora",
    rename: "Renombrar",
    renameLabel: (nombre: string) => `Nuevo nombre para ${nombre}`,
    archive: "Archivar",
    archiveConfirm: (nombre: string) =>
      `¿Archivar a ${nombre}? Sus datos se conservan, pero deja de aparecer en el selector de titular.`,
    archiveOnlyOne: "No se puede archivar el único titular activo.",
    addLabel: "Nombre del nuevo titular",
    add: "Agregar",
  },
  categorias: {
    title: "Categorías",
    description:
      "Compartidas por todos los titulares. El grupo decide en qué barra del presupuesto suma cada gasto.",
    gasto: "De gasto",
    ingreso: "De ingreso",
    sistema: "Del sistema",
    sinClasificar: (n: number) =>
      n === 1
        ? "1 categoría de gasto sin clasificar: no suma a ningún grupo del presupuesto."
        : `${n} categorías de gasto sin clasificar: no suman a ningún grupo del presupuesto.`,
    grupoLabel: (nombre: string) => `Grupo de presupuesto de ${nombre}`,
    sinGrupo: "Sin clasificar",
    grupoAviso: "Cambiar el grupo afecta todos los períodos, también los pasados.",
    futuroConfirm:
      "Los aportes en Ahorros ya suman a Futuro; no registres el mismo dinero también como gasto. ¿Clasificar esta categoría como Futuro?",
    rename: "Renombrar",
    renameLabel: (nombre: string) => `Nuevo nombre para ${nombre}`,
    archive: "Archivar",
    archiveConfirm: (nombre: string) =>
      `¿Archivar "${nombre}"? Deja de salir al registrar, pero los movimientos antiguos la conservan.`,
    newTitle: "Nueva categoría",
    nameLabel: "Nombre",
    tipoLabel: "Tipo",
    tipo: { gasto: "Gasto", ingreso: "Ingreso", ambos: "Ambos" },
    add: "Agregar categoría",
  },
  presupuesto: {
    title: "Presupuesto",
    description: "Porcentaje del ingreso del período para cada grupo. Igual para todos los titulares.",
    suma: (n: number) => `Suma: ${n}%`,
    sumaInvalida: (n: number) => `Los cuatro porcentajes deben sumar 100 (hoy suman ${n}).`,
    reset: "Restablecer 50/20/20/10",
  },
  alertas: {
    title: "Alertas",
    description: "Iguales para todos los titulares.",
    umbral: "Saldo bajo — avisar por debajo de",
    meta: "Meta de ahorro (% del ingreso)",
    nota: "Cálculo informativo, no es asesoría financiera.",
  },
  dispositivo: {
    title: "Este dispositivo",
    description: "Solo se guardan en este navegador.",
    ocultar: "Ocultar montos de ingreso",
    ocultarAyuda: "Lo mismo que el ojito de Movimientos y del inicio.",
    tema: "Apariencia",
    temas: { light: "Claro", dark: "Oscuro", system: "Según el sistema" },
  },
  datos: {
    title: "Exportar",
    export: (nombre: string) => `Exportar todos los movimientos de ${nombre} (CSV)`,
    ayuda: "Solo movimientos activos del titular activo.",
  },
  sesion: {
    title: "Sesión",
    signOut: "Cerrar sesión",
  },
} as const;
