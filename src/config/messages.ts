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
      "Cada titular ve solo su propia información financiera, protegida a nivel de base de datos (row-level security) desde el primer registro.",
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
  signOut: "Cerrar sesión",
  addTransaction: "Registrar movimiento",
} as const;

export const dashboardMessages = {
  title: "Hola",
  saldo: "Saldo",
  debtPending: "Deuda pendiente",
  gasto: "Gasto",
  hideAmount: "Ocultar valor",
  showAmount: "Mostrar valor",
  gastoAlerta: {
    sobreIngreso: "Estás gastando más de lo que ingresa este período.",
    sinMargenAhorro: "Sin margen de ahorro: ya usaste más del 85% de lo que ingresa (meta: 15%).",
  },
  pendingNote:
    "Disponible, comprometido y patrimonio neto quedan pendientes de definir (docs/08-modelo-datos.md §19).",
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
    necesidades: "Necesidades (50%)",
    futuro: "Futuro financiero (20%)",
    metas: "Metas (20%)",
    ocio: "Ocio (10%)",
  },
  sinIngreso: "Registra un ingreso del período para ver el reparto del presupuesto.",
  excedido: "Superaste lo presupuestado de este grupo.",
} as const;

export const debtMessages = {
  title: "Deudas",
  newDebt: "Nueva deuda",
  empty: "Aún no registras deudas.",
  active: "Activas",
  paid: "Pagadas",
  progress: (pagado: string, total: string) => `${pagado} de ${total}`,
  formTitle: "Nueva deuda",
  fields: {
    acreedor: { label: "Acreedor", placeholder: "Ej. Bancolombia" },
    montoInicial: { label: "Monto inicial", placeholder: "$ 0" },
    saldoPendiente: { label: "Saldo pendiente", placeholder: "$ 0" },
    fechaInicio: { label: "Fecha de inicio" },
    fechaVencimiento: { label: "Fecha de vencimiento (opcional)" },
    cuotaPactada: { label: "Cuota pactada (opcional)", placeholder: "$ 0" },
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
    cuotaPactada: "Cuota pactada",
    frecuencia: "Frecuencia",
    fechaInicio: "Inicio",
    fechaVencimiento: "Vencimiento",
    history: "Abonos",
    historyEmpty: "Aún no registras abonos.",
    registerPayment: "Registrar abono",
    markPaid: "Marcar como pagada",
    markPaidConfirm: "¿Marcar esta deuda como pagada? Su historial de abonos se conserva.",
    paidBadge: "Pagada",
    activeBadge: "Activa",
    edit: "Editar",
  },
  paymentForm: {
    title: "Registrar abono",
    fields: {
      monto: { label: "Monto del abono", placeholder: "$ 0" },
      fecha: { label: "Fecha" },
    },
    submit: "Guardar abono",
    submitLoading: "Guardando...",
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
      monto_inicial: "Monto inicial",
      saldo_pendiente: "Saldo pendiente",
      fecha_inicio: "Fecha de inicio",
      fecha_vencimiento: "Fecha de vencimiento",
      cuota_pactada: "Cuota pactada",
      frecuencia: "Frecuencia",
    },
  },
  undo: "Deshacer",
  undone: "Abono anulado.",
} as const;

export const motorcycleMessages = {
  title: "Moto",
  newMotorcycle: "Nueva moto",
  empty: "Aún no registras una moto financiada.",
  formTitle: "Nueva moto",
  fields: {
    nombre: { label: "Nombre", placeholder: "Ej. Moto Anderson" },
    valorInicial: { label: "Valor inicial (opcional)", placeholder: "$ 0" },
    saldoFinanciacion: { label: "Saldo de financiación actual", placeholder: "$ 0" },
    cuotaPactada: { label: "Cuota pactada", placeholder: "$ 0" },
    numeroTotalCuotas: { label: "Número total de cuotas", placeholder: "0" },
    tasaInteresMensual: { label: "Tasa de interés mensual (%)", placeholder: "0.0" },
    fechaInicio: { label: "Fecha de inicio del crédito" },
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
    history: "Historial",
    historyEmpty: "Aún no registras cuotas ni abonos.",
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
  paymentForm: {
    title: "Registrar pago",
    tipo: {
      cuota: "Cuota",
      abono_capital: "Abono a capital",
    },
    fields: {
      monto: { label: "Monto", placeholder: "$ 0" },
      fecha: { label: "Fecha" },
    },
    submit: "Guardar pago",
    submitLoading: "Guardando...",
  },
  paymentType: {
    cuota: "Cuota",
    abono_capital: "Abono a capital",
  },
  undo: "Deshacer",
  undone: "Movimiento anulado.",
  undoLastOnly: "Solo puedes deshacer el último movimiento registrado de este crédito.",
  expenses: {
    title: "Gastos de mantenimiento",
    subtitle: "SOAT, tecnomecánica, pastillas, correa y demás — por categoría y mes.",
    empty: "Aún no registras gastos de mantenimiento.",
    newExpense: "Registrar gasto",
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
      monto: { label: "Monto", placeholder: "$ 0" },
      fecha: { label: "Fecha" },
      descripcion: { label: "Descripción (opcional)", placeholder: "Agregar nota..." },
    },
    submit: "Guardar gasto",
    submitLoading: "Guardando...",
    totalMonth: "Total del mes",
    allMonths: "Todos los meses",
    undo: "Anular",
    undoLoading: "Anulando...",
    undoConfirm: "¿Anular este gasto? No se borra — queda en el historial marcado como anulado.",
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
  saved: (monto: string) => `Guardado — ${monto}`,
  undo: "Deshacer",
  undone: "Movimiento anulado.",
  list: {
    undo: "Anular",
    undoLoading: "Anulando...",
    undoConfirm:
      "¿Anular este movimiento? No se borra — queda en el historial marcado como anulado, y deja de contar en los totales.",
    undoError: "No se pudo anular el movimiento.",
  },
  empty: "No hay movimientos con estos filtros.",
  noAccounts:
    "Este titular todavía no tiene cuentas activas — crea una antes de registrar un movimiento.",
  filters: {
    type: "Tipo",
    category: "Categoría",
    account: "Cuenta",
    month: "Mes",
    allMonths: "Todos los meses",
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
  empty: "Aún no tienes una meta de ahorro.",
  formTitle: "Nueva meta de ahorro",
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
    archive: "Archivar meta",
    archiveConfirm:
      "¿Archivar esta meta? Deja de pedir aportes y no vuelve a activarse sola. Su historial se conserva.",
    doneBadge: "Cumplida",
    activeBadge: "Activa",
    archivedBadge: "Archivada",
    history: "Aportes y retiros",
    historyEmpty: "Aún no registras aportes ni retiros.",
  },
  contributionForm: {
    title: "Registrar aporte o retiro",
    tipo: {
      aporte: "Aporte",
      retiro: "Retiro",
    },
    fields: {
      monto: { label: "Monto", placeholder: "$ 0" },
      fecha: { label: "Fecha" },
    },
    submit: "Guardar",
    submitLoading: "Guardando...",
  },
  contributionType: {
    aporte: "Aporte",
    retiro: "Retiro",
  },
  undo: "Anular",
  undoLoading: "Anulando...",
  undoConfirm: "¿Anular este movimiento? No se borra — queda en el historial marcado como anulado.",
} as const;
