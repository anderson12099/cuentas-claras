-- ============================================================================
-- Seed: registro real de la moto financiada (Anderson), extraído de
-- docs/Deuda_Aleja.xlsx (hoja "Deuda Moto"). Ver CLAUDE.md §Excel findings /
-- valores confirmados por el usuario para el detalle HECHO/INTERPRETACIÓN/
-- SUPUESTO de cada campo.
--
-- Por qué una migración y no el formulario "Nueva moto": el usuario espera
-- que el dato que ya estaba en el Excel esté disponible en la app sin
-- reescribirlo a mano — mismo patrón ya usado para el esquema y los triggers.
--
-- Por qué por nombre y no por auth.uid(): el SQL Editor de Supabase corre
-- como rol superusuario/postgres, no como el usuario autenticado de la app,
-- así que auth.uid() no está disponible aquí. Se ubica al titular por
-- nombre (asignado en el registro, ver 0002_auto_titular.sql) en vez de por
-- auth.uid().
--
-- Requiere haber corrido 0006_motorcycle_functions.sql antes (agrega la
-- columna motorcycle.cuotas_restantes usada aquí).
-- ============================================================================

do $$
declare
  v_titular_id uuid;
  v_count int;
begin
  select count(*) into v_count from titular where nombre = 'Anderson';

  if v_count = 0 then
    raise exception
      'No se encontró ningún titular con nombre ''Anderson''. Verifica el nombre exacto usado al registrarte (tabla titular) y ajusta esta migración antes de correrla de nuevo.';
  elsif v_count > 1 then
    raise exception
      'Se encontró más de un titular con nombre ''Anderson'' (% registros). Ajusta esta migración para identificar el titular correcto (por id) antes de correrla.', v_count;
  end if;

  select id into v_titular_id from titular where nombre = 'Anderson';

  -- Idempotencia: si ya existe una moto con este nombre para este titular
  -- (por ejemplo, porque la migración ya se corrió antes), no duplicar.
  if exists (
    select 1 from motorcycle
    where titular_id = v_titular_id and nombre = 'Moto Anderson'
  ) then
    raise notice 'Ya existe una moto llamada "Moto Anderson" para este titular — no se inserta de nuevo.';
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
    'Moto Anderson',
    7800000,        -- HECHO: valor inicial del crédito (Excel, "Deuda Moto")
    2942653.42,     -- HECHO: saldo de financiación a septiembre 2026 (Excel)
    225000,         -- HECHO: cuota pactada constante (Excel)
    50,             -- SUPUESTO confirmado por el usuario: número total de cuotas
    16,             -- INTERPRETACIÓN: 50 - 34 cuotas ya registradas en el Excel hasta la fila de septiembre 2026
    1.99,           -- SUPUESTO confirmado por el usuario: tasa derivada del Excel (no la tasa exacta del contrato)
    '2024-11-01',   -- INTERPRETACIÓN: calculada contando 14 cuotas hacia atrás desde el ancla de enero 2026; no confirmada por el usuario
    'activa'
  );

  raise notice 'Moto Anderson insertada correctamente para el titular %.', v_titular_id;
end $$;
