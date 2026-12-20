-- ============================================================================
-- Moto: corrige H8/H9/H17 y permite motos "solo gastos"
-- (docs/05-requisitos-funcionales.md R4, R5, R6.4; QA1, QA5-QA9, QA14, QA26).
--
--   * H8  deshacer el único pago volvía cuotas_restantes a numero_total_cuotas
--         (14 -> 50 en la moto de Alejandra). Ahora cada pago guarda
--         `cuotas_restantes_antes` y deshacer/editar restaura ese valor (R5.3).
--   * H9  un abono a capital pequeño podía SUBIR el plazo (la fórmula da 15
--         para el saldo sembrado, pero quedaban 14). Ahora
--         cuotas = min(fórmula, cuotas actuales) (R5.2).
--   * H17 abonos quincenales: nuevo tipo `abono_parcial` (opción A, SUPUESTO
--         aceptado por el coordinador 2026-12-19): el interés del mes se cobra
--         una sola vez (con el saldo previo al primer abono parcial del mes;
--         si el primer abono no lo cubre, el resto lo paga el siguiente) y la
--         cuota cuenta como pagada cuando lo abonado en el mes alcanza la cuota
--         pactada. No se mezcla con `cuota`: una `cuota` sigue cobrando su
--         interés completo (dos cuotas en un mes = pago atrasado legítimo).
--   * R4  los datos del crédito son opcionales EN BLOQUE (todos o ninguno).
--
-- Idempotente: se puede correr dos veces sin error.
-- ============================================================================

-- ---------------------------------------------------------------- columnas
alter table motorcycle_payment add column if not exists cuotas_restantes_antes int;

-- Backfill (H8): cuotas antes de cada pago activo = cuotas después del pago
-- activo anterior. Sin pago anterior: una `cuota` restó 1; para un abono a
-- capital legado no hay forma de saberlo y queda null (deshacerlo conserva
-- las cuotas actuales en vez de saltar al total — nunca peor que hoy).
with chain as (
  select id, tipo, cuotas_restantes_despues,
         lag(cuotas_restantes_despues) over (
           partition by motorcycle_id order by fecha, created_at) as prev
  from motorcycle_payment
  where estado = 'activo'
)
update motorcycle_payment mp
  set cuotas_restantes_antes = coalesce(c.prev,
        case when c.tipo = 'cuota' then c.cuotas_restantes_despues + 1 end)
  from chain c
  where c.id = mp.id and mp.cuotas_restantes_antes is null;

alter table motorcycle_payment drop constraint if exists motorcycle_payment_tipo_check;
alter table motorcycle_payment add constraint motorcycle_payment_tipo_check
  check (tipo in ('cuota', 'abono_capital', 'abono_parcial'));

-- R4.2: moto con crédito (todos los datos) o solo gastos (ninguno).
alter table motorcycle
  alter column saldo_financiacion drop not null,
  alter column cuota_pactada drop not null,
  alter column numero_total_cuotas drop not null,
  alter column tasa_interes_mensual drop not null,
  alter column cuotas_restantes drop not null;
alter table motorcycle drop constraint if exists motorcycle_credito_completo;
alter table motorcycle add constraint motorcycle_credito_completo check (
  num_nonnulls(saldo_financiacion, cuota_pactada, numero_total_cuotas,
               tasa_interes_mensual, cuotas_restantes) in (0, 5)
);

-- ------------------------------------------------- cálculo (una sola fórmula)
-- Lo usan registrar, vista previa (R5.1) y editar (R6.4). `p_saldo` y
-- `p_cuotas` son el estado del crédito ANTES del pago; `p_excluir` es el pago
-- que se está editando (no debe contarse en las sumas del mes).
create or replace function public.calc_motorcycle_payment(
  p_motorcycle_id uuid,
  p_saldo numeric,
  p_cuotas int,
  p_tipo text,
  p_monto numeric,
  p_fecha date,
  p_excluir uuid default null,
  out interes numeric,
  out capital numeric,
  out saldo_despues numeric,
  out cuotas_restantes_despues int
)
language plpgsql
stable
set search_path = public
as $$
declare
  v_moto motorcycle%rowtype;
  v_r numeric;
  v_base numeric;
  v_interes_pagado numeric;
  v_acum numeric;
  v_n int;
begin
  if p_tipo not in ('cuota', 'abono_capital', 'abono_parcial') then
    raise exception 'Tipo de pago inválido: %', p_tipo;
  end if;
  if p_monto is null or p_monto <= 0 then
    raise exception 'El monto debe ser mayor que cero.';
  end if;

  select * into v_moto from motorcycle where id = p_motorcycle_id;
  v_r := v_moto.tasa_interes_mensual / 100.0;
  interes := null;

  if p_tipo = 'cuota' then
    interes := round(p_saldo * v_r, 2);
    capital := p_monto - interes;
    if capital < 0 then
      raise exception 'El monto no cubre ni siquiera el interés del período (%).', interes;
    end if;
    saldo_despues := greatest(p_saldo - capital, 0);
    cuotas_restantes_despues := greatest(p_cuotas - 1, 0);

  elsif p_tipo = 'abono_parcial' then
    -- Interés del mes una sola vez, sobre el saldo previo al primer abono
    -- parcial activo del mes calendario.
    select mp.saldo_antes into v_base
      from motorcycle_payment mp
      where mp.motorcycle_id = p_motorcycle_id and mp.estado = 'activo'
        and mp.tipo = 'abono_parcial' and mp.id is distinct from p_excluir
        and date_trunc('month', mp.fecha) = date_trunc('month', p_fecha)
      order by mp.fecha, mp.created_at
      limit 1;
    select coalesce(sum(mp.interes_periodo), 0), coalesce(sum(mp.monto), 0)
      into v_interes_pagado, v_acum
      from motorcycle_payment mp
      where mp.motorcycle_id = p_motorcycle_id and mp.estado = 'activo'
        and mp.tipo = 'abono_parcial' and mp.id is distinct from p_excluir
        and date_trunc('month', mp.fecha) = date_trunc('month', p_fecha);

    interes := least(p_monto, greatest(round(coalesce(v_base, p_saldo) * v_r, 2) - v_interes_pagado, 0));
    capital := p_monto - interes;
    saldo_despues := greatest(p_saldo - capital, 0);
    -- cuántas veces cruza la cuota pactada lo abonado en el mes
    v_n := floor((v_acum + p_monto) / v_moto.cuota_pactada) - floor(v_acum / v_moto.cuota_pactada);
    cuotas_restantes_despues := greatest(p_cuotas - v_n, 0);

  else -- abono_capital: reduce plazo, nunca lo aumenta (R5.2)
    capital := p_monto;
    saldo_despues := greatest(p_saldo - p_monto, 0);
    if saldo_despues <= 0 then
      cuotas_restantes_despues := 0;
    elsif v_r = 0 then
      cuotas_restantes_despues := ceil(saldo_despues / v_moto.cuota_pactada)::int;
    else
      if v_r * saldo_despues / v_moto.cuota_pactada >= 1 then
        raise exception 'La cuota pactada no alcanza a cubrir el interés del nuevo saldo.';
      end if;
      -- n = ln(1 - r*P/A) / ln(1/(1+r)) — despeje estándar de una anualidad
      cuotas_restantes_despues := ceil(
        ln(1 - v_r * saldo_despues / v_moto.cuota_pactada) / ln(1 / (1 + v_r))
      )::int;
    end if;
    cuotas_restantes_despues := least(cuotas_restantes_despues, p_cuotas);
  end if;

  if saldo_despues <= 0 then
    cuotas_restantes_despues := 0;
  end if;
end;
$$;

-- Carga la moto con bloqueo y verifica dueño (security definer se salta RLS:
-- esta verificación es la que aísla por login) y que tenga crédito.
create or replace function public.lock_motorcycle_for_payment(p_motorcycle_id uuid)
returns motorcycle
language plpgsql
security definer
set search_path = public
as $$
declare
  v_moto motorcycle%rowtype;
begin
  select * into v_moto from motorcycle where id = p_motorcycle_id for update;
  if not found then
    raise exception 'Moto no encontrada.';
  end if;
  if not exists (
    select 1 from titular t where t.id = v_moto.titular_id and t.user_id = auth.uid()
  ) then
    raise exception 'No autorizado.';
  end if;
  if v_moto.saldo_financiacion is null then
    raise exception 'Esta moto no tiene crédito: solo admite gastos.';
  end if;
  return v_moto;
end;
$$;
revoke execute on function public.lock_motorcycle_for_payment(uuid) from public, anon, authenticated;

-- Aplica el nuevo estado al crédito. El flag `cc.system_update` le indica a la
-- auditoría (0014) que este cambio es consecuencia de un pago (ya auditado en
-- motorcycle_payment) y no una edición manual de la moto.
create or replace function public.set_motorcycle_credit_state(
  p_motorcycle_id uuid, p_saldo numeric, p_cuotas int
) returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  perform set_config('cc.system_update', '1', true);
  update motorcycle
    set saldo_financiacion = p_saldo,
        cuotas_restantes = p_cuotas,
        estado = case when p_saldo <= 0 then 'pagada' else 'activa' end,
        updated_at = now()
    where id = p_motorcycle_id;
  perform set_config('cc.system_update', '', true);
end;
$$;
revoke execute on function public.set_motorcycle_credit_state(uuid, numeric, int) from public, anon, authenticated;

-- Último pago activo (el único que se puede deshacer o editar).
create or replace function public.last_motorcycle_payment(p_motorcycle_id uuid)
returns uuid
language sql
stable
set search_path = public
as $$
  select id from motorcycle_payment
  where motorcycle_id = p_motorcycle_id and estado = 'activo'
  order by fecha desc, created_at desc
  limit 1
$$;

-- --------------------------------------------------------------- vista previa
create or replace function public.preview_motorcycle_payment(
  p_motorcycle_id uuid, p_tipo text, p_monto numeric, p_fecha date
) returns table (
  interes numeric, capital numeric, saldo_despues numeric,
  cuotas_restantes_antes int, cuotas_restantes_despues int, cuota_pactada numeric
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_moto motorcycle%rowtype;
  c record;
begin
  select * into v_moto from motorcycle where id = p_motorcycle_id;
  if not found or not exists (
    select 1 from titular t where t.id = v_moto.titular_id and t.user_id = auth.uid()
  ) then
    raise exception 'Moto no encontrada.';
  end if;
  if v_moto.saldo_financiacion is null then
    raise exception 'Esta moto no tiene crédito: solo admite gastos.';
  end if;
  select * into c from calc_motorcycle_payment(p_motorcycle_id, v_moto.saldo_financiacion,
                               v_moto.cuotas_restantes, p_tipo, p_monto, p_fecha);
  return query select c.interes, c.capital, c.saldo_despues, v_moto.cuotas_restantes,
                      c.cuotas_restantes_despues, v_moto.cuota_pactada;
end;
$$;

-- ------------------------------------------------------------------ registrar
create or replace function public.register_motorcycle_payment(
  p_motorcycle_id uuid,
  p_tipo text,
  p_monto numeric,
  p_fecha date
) returns motorcycle_payment
language plpgsql
security definer
set search_path = public
as $$
declare
  v_moto motorcycle%rowtype;
  v_last date;
  c record;
  v_payment motorcycle_payment%rowtype;
begin
  v_moto := lock_motorcycle_for_payment(p_motorcycle_id);
  if v_moto.estado = 'pagada' then
    raise exception 'El crédito ya está saldado.';
  end if;

  -- Los pagos forman una cadena (saldo_antes -> saldo_despues): uno con fecha
  -- anterior al último dejaría el historial fuera de orden (R6.4).
  select max(fecha) into v_last from motorcycle_payment
    where motorcycle_id = p_motorcycle_id and estado = 'activo';
  if v_last is not null and p_fecha < v_last then
    raise exception 'La fecha no puede ser anterior al último pago registrado (%).', to_char(v_last, 'DD/MM/YYYY');
  end if;

  select * into c from calc_motorcycle_payment(p_motorcycle_id, v_moto.saldo_financiacion,
                               v_moto.cuotas_restantes, p_tipo, p_monto, p_fecha);

  insert into motorcycle_payment (
    motorcycle_id, tipo, monto, fecha, saldo_antes, saldo_despues,
    interes_periodo, capital_periodo, cuotas_restantes_antes, cuotas_restantes_despues
  ) values (
    p_motorcycle_id, p_tipo, p_monto, p_fecha, v_moto.saldo_financiacion, c.saldo_despues,
    c.interes, c.capital, v_moto.cuotas_restantes, c.cuotas_restantes_despues
  ) returning * into v_payment;

  perform set_motorcycle_credit_state(p_motorcycle_id, c.saldo_despues, c.cuotas_restantes_despues);
  return v_payment;
end;
$$;

-- -------------------------------------------------------------------- deshacer
create or replace function public.undo_motorcycle_payment(p_payment_id uuid)
returns motorcycle_payment
language plpgsql
security definer
set search_path = public
as $$
declare
  v_payment motorcycle_payment%rowtype;
  v_moto motorcycle%rowtype;
begin
  select * into v_payment from motorcycle_payment where id = p_payment_id for update;
  if not found then
    raise exception 'Movimiento no encontrado.';
  end if;
  v_moto := lock_motorcycle_for_payment(v_payment.motorcycle_id);
  if v_payment.estado <> 'activo' then
    raise exception 'Este movimiento ya está anulado.';
  end if;
  if last_motorcycle_payment(v_moto.id) is distinct from p_payment_id then
    raise exception 'Solo puedes deshacer el último movimiento registrado de este crédito.';
  end if;

  update motorcycle_payment set estado = 'anulado' where id = p_payment_id
    returning * into v_payment;

  -- R5.3: vuelve a las cuotas que había ANTES de este pago (nunca al total).
  perform set_motorcycle_credit_state(
    v_moto.id, v_payment.saldo_antes,
    coalesce(v_payment.cuotas_restantes_antes, v_moto.cuotas_restantes));
  return v_payment;
end;
$$;

-- ---------------------------------------------------------------------- editar
-- R6.4: solo el último pago activo; equivale a deshacer + registrar con los
-- valores nuevos, en la misma transacción, pero conserva la fila (y por eso el
-- historial de auditoría queda pegado al mismo pago).
create or replace function public.edit_motorcycle_payment(
  p_payment_id uuid, p_tipo text, p_monto numeric, p_fecha date
) returns motorcycle_payment
language plpgsql
security definer
set search_path = public
as $$
declare
  v_payment motorcycle_payment%rowtype;
  v_moto motorcycle%rowtype;
  v_prev date;
  c record;
begin
  select * into v_payment from motorcycle_payment where id = p_payment_id for update;
  if not found then
    raise exception 'Movimiento no encontrado.';
  end if;
  v_moto := lock_motorcycle_for_payment(v_payment.motorcycle_id);
  if v_payment.estado <> 'activo' then
    raise exception 'Un pago anulado no se puede editar.';
  end if;
  if last_motorcycle_payment(v_moto.id) is distinct from p_payment_id then
    raise exception 'Solo se puede editar el último pago. Para corregir uno anterior, deshaz los posteriores.';
  end if;
  if v_payment.cuotas_restantes_antes is null then
    raise exception 'Este pago es anterior a la corrección de plazos: deshazlo y vuelve a registrarlo.';
  end if;

  select max(fecha) into v_prev from motorcycle_payment
    where motorcycle_id = v_moto.id and estado = 'activo' and id <> p_payment_id;
  if v_prev is not null and p_fecha < v_prev then
    raise exception 'La fecha no puede ser anterior al pago previo (%).', to_char(v_prev, 'DD/MM/YYYY');
  end if;

  select * into c from calc_motorcycle_payment(v_moto.id, v_payment.saldo_antes, v_payment.cuotas_restantes_antes,
                               p_tipo, p_monto, p_fecha, p_payment_id);

  update motorcycle_payment
    set tipo = p_tipo, monto = p_monto, fecha = p_fecha,
        interes_periodo = c.interes, capital_periodo = c.capital,
        saldo_despues = c.saldo_despues, cuotas_restantes_despues = c.cuotas_restantes_despues
    where id = p_payment_id
    returning * into v_payment;

  perform set_motorcycle_credit_state(v_moto.id, c.saldo_despues, c.cuotas_restantes_despues);
  return v_payment;
end;
$$;

revoke execute on function public.calc_motorcycle_payment(uuid, numeric, int, text, numeric, date, uuid) from public, anon, authenticated;
grant execute on function public.register_motorcycle_payment(uuid, text, numeric, date) to authenticated;
grant execute on function public.undo_motorcycle_payment(uuid) to authenticated;
grant execute on function public.edit_motorcycle_payment(uuid, text, numeric, date) to authenticated;
grant execute on function public.preview_motorcycle_payment(uuid, text, numeric, date) to authenticated;

-- Los pagos solo se escriben a través de las funciones de arriba (que
-- mantienen saldo, plazo e historial en cadena). La política "for all" de 0001
-- permitía a un cliente cambiar monto/saldo de un pago directo vía API; se deja
-- solo lectura para el login dueño.
drop policy if exists "own_via_motorcycle" on motorcycle_payment;
drop policy if exists "read_via_motorcycle" on motorcycle_payment;
create policy "read_via_motorcycle" on motorcycle_payment
  for select
  using (motorcycle_id in (
    select m.id from motorcycle m join titular t on t.id = m.titular_id
    where t.user_id = auth.uid()));
