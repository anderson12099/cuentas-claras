-- ============================================================================
-- Seed: registro real de la moto financiada (Alejandra), extraído de
-- docs/Deuda_Aleja.xlsx (hoja "Deuda Moto") y corregido por el usuario
-- (2026-09-30). Ver CLAUDE.md §Excel findings / valores confirmados para el
-- detalle HECHO/INTERPRETACIÓN/SUPUESTO de cada campo.
--
-- Corrección sobre el primer intento de esta migración: el crédito es de
-- **Alejandra** (el propio archivo se llama "Deuda_Aleja.xlsx"), no de
-- Anderson — de ahí que la versión anterior fallara buscando un titular
-- llamado 'Anderson' que no existe. También se corrige el saldo y las
-- cuotas: el usuario confirmó estar en la **cuota 36** (no 34) a septiembre
-- 2026, así que el saldo actual es el **saldo final** de esa fila del Excel
-- ($2.776.356,45, después de pagar la cuota de septiembre), no el saldo
-- inicial de esa fila ($2.942.653,42, que ya habíamos usado antes).
--
-- Por qué una migración y no el formulario "Nueva moto": el usuario espera
-- que el dato que ya estaba en el Excel esté disponible en la app sin
-- reescribirlo a mano — mismo patrón ya usado para el esquema y los triggers.
--
-- Por qué por nombre y no por auth.uid(): el SQL Editor de Supabase corre
-- como rol superusuario/postgres, no como el usuario autenticado de la app,
-- así que auth.uid() no está disponible aquí. Se ubica al titular por
-- nombre (asignado en el registro, ver 0002_auto_titular.sql), comparando
-- sin distinguir mayúsculas/minúsculas ni espacios sobrantes (trim + lower)
-- para no volver a fallar por una diferencia de formato como la anterior.
--
-- Requiere haber corrido 0006_motorcycle_functions.sql antes (agrega la
-- columna motorcycle.cuotas_restantes usada aquí).
-- ============================================================================

do $$
declare
  v_titular_id uuid;
  v_count int;
begin
  select count(*) into v_count
  from titular
  where trim(lower(nombre)) = 'alejandra';

  if v_count = 0 then
    raise exception
      'No se encontró ningún titular cuyo nombre sea "Alejandra" (comparación sin mayúsculas/espacios). Verifica el nombre exacto guardado con: select id, nombre from titular; y ajusta esta migración antes de correrla de nuevo.';
  elsif v_count > 1 then
    raise exception
      'Se encontró más de un titular con nombre "Alejandra" (% registros). Ajusta esta migración para identificar el titular correcto por id antes de correrla.', v_count;
  end if;

  select id into v_titular_id
  from titular
  where trim(lower(nombre)) = 'alejandra';

  -- Idempotencia: si ya existe una moto con este nombre para este titular
  -- (por ejemplo, porque la migración ya se corrió antes), no duplicar.
  if exists (
    select 1 from motorcycle
    where titular_id = v_titular_id and nombre = 'Moto Alejandra'
  ) then
    raise notice 'Ya existe una moto llamada "Moto Alejandra" para este titular — no se inserta de nuevo.';
    return;
  end if;

  insert into motorcycle (
    titular_id,
    nombre,
    valor_inicial,
    saldo_financiacion,
    cuota_pactada,
    numero_total_cuotas,
    cuotas_restantes,
    tasa_interes_mensual,
    fecha_inicio,
    estado
  ) values (
    v_titular_id,
    'Moto Alejandra',
    7800000,        -- HECHO: valor inicial del crédito (Excel, "Deuda Moto")
    2776356.45,     -- HECHO: saldo final de la fila de septiembre 2026 (Excel), confirmado por el usuario como saldo actual tras pagar la cuota 36
    225000,         -- HECHO: cuota pactada constante (Excel)
    50,             -- SUPUESTO confirmado por el usuario: número total de cuotas
    14,             -- HECHO/confirmado por el usuario: 50 - 36 cuotas ya pagadas (van en la cuota 36, septiembre 2026)
    1.99,           -- SUPUESTO confirmado por el usuario: tasa derivada del Excel (no la tasa exacta del contrato)
    '2024-11-01',   -- INTERPRETACIÓN: calculada contando 14 cuotas hacia atrás desde el ancla de enero 2026; no confirmada por el usuario
    'activa'
  );

  raise notice 'Moto Alejandra insertada correctamente para el titular %.', v_titular_id;
end $$;
