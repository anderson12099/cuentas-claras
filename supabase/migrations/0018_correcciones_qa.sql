-- ============================================================================
-- 0018 — Correcciones de QA (docs/14-plan-pruebas.md, H5 y H7). Idempotente.
-- Redefine funciones completas de 0012 y 0013; los cambios van marcados "0018".
-- ============================================================================

-- H7: un pago de moto no puede superar lo que falta por pagar.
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

  -- 0018: antes un pago mayor al saldo se aceptaba y quedaba completo como
  -- gasto. Se tolera el redondeo a pesos enteros que muestra la pantalla.
  if p_monto > ceil(p_saldo + coalesce(interes, 0)) then
    raise exception 'El pago supera lo que falta por pagar ($%).', fmt_cop(ceil(p_saldo + coalesce(interes, 0)));
  end if;

  if saldo_despues <= 0 then
    cuotas_restantes_despues := 0;
  end if;
end;
$$;

-- H5: corregir la fecha de un préstamo con % mensual recalcula sus intereses.
create or replace function public.loan_before_write()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.deudor_titular_id is not null then
    if new.deudor_titular_id = new.titular_id then
      raise exception 'El deudor no puede ser el mismo titular que presta.';
    end if;
    if not exists (
      select 1 from titular d join titular a on a.user_id = d.user_id
      where d.id = new.deudor_titular_id and a.id = new.titular_id
    ) then
      raise exception 'El deudor debe ser un titular de tu misma cuenta.';
    end if;
  end if;

  if TG_OP = 'INSERT' then
    new.saldo_pendiente := new.monto;
    new.interes_meses := 0;
    new.estado := 'activo';
    return new;
  end if;

  if new.tipo_interes is distinct from old.tipo_interes then
    raise exception 'El tipo de interés no se puede cambiar después de crear el préstamo.';
  end if;
  if old.tipo_interes = 'monto_fijo' and new.valor_interes is distinct from old.valor_interes then
    raise exception 'Para cambiar el interés fijo edita su cargo en el historial del préstamo.';
  end if;
  if new.deudor_titular_id is distinct from old.deudor_titular_id and exists (
    select 1 from loan_payment where loan_id = old.id and tipo = 'abono' and estado = 'activo'
  ) then
    raise exception 'No se puede cambiar el deudor de un préstamo con abonos registrados.';
  end if;

  -- Cambios hechos por el trigger de abonos (pg_trigger_depth() > 1) traen el
  -- saldo ya calculado; cualquier otro UPDATE (cliente) no puede tocarlo.
  if pg_trigger_depth() = 1 and coalesce(current_setting('cc.system_update', true), '') <> '1' then
    new.saldo_pendiente := old.saldo_pendiente + (new.monto - old.monto);
    -- 0018: con otra fecha los cargos mensuales se vuelven a generar desde cero
    -- (los anteriores los anula loan_after_date_change).
    new.interes_meses := case
      when new.tipo_interes = 'porcentaje_mensual' and new.fecha is distinct from old.fecha then 0
      else old.interes_meses end;
    if new.saldo_pendiente < 0 then
      raise exception 'El monto no puede ser menor que lo ya abonado (saldo quedaría en $%).',
        fmt_cop(new.saldo_pendiente);
    end if;
  end if;
  new.estado := case when new.saldo_pendiente = 0 then 'pagado' else 'activo' end;
  new.updated_at := now();
  return new;
end;
$$;

create or replace function public.loan_after_date_change()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_cargos numeric;
begin
  select coalesce(sum(monto), 0) into v_cargos
    from loan_payment
    where loan_id = new.id and tipo = 'cargo_interes' and estado = 'activo';
  if v_cargos = 0 then
    return new;
  end if;
  if new.saldo_pendiente < v_cargos then
    raise exception 'No se puede cambiar la fecha: ya hay abonos que cubrieron intereses. Anula primero esos abonos.';
  end if;
  update loan_payment set estado = 'anulado'
    where loan_id = new.id and tipo = 'cargo_interes' and estado = 'activo';
  return new;
end;
$$;

drop trigger if exists loan_after_date_change on loan;
create trigger loan_after_date_change
  after update of fecha on loan
  for each row
  when (new.tipo_interes = 'porcentaje_mensual' and new.fecha is distinct from old.fecha)
  execute function public.loan_after_date_change();

create or replace function public.accrue_loans_interest()
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  l loan%rowtype;
  v_fecha date;
  v_capital numeric;
  v_cargo numeric;
  v_creados int := 0;
begin
  for l in
    select lo.* from loan lo join titular t on t.id = lo.titular_id
    where t.user_id = auth.uid() and lo.tipo_interes = 'porcentaje_mensual'
      and lo.estado = 'activo'
    for update of lo
  loop
    loop
      v_fecha := (l.fecha + make_interval(months => l.interes_meses + 1))::date;
      exit when v_fecha > (now() at time zone 'America/Bogota')::date; -- 0018: hora de Colombia
      -- capital pendiente a esa fecha = least(monto, saldo a esa fecha)
      select least(l.monto, l.monto + coalesce(sum(case tipo when 'abono' then -monto else monto end), 0))
        into v_capital
        from loan_payment
        where loan_id = l.id and estado = 'activo' and fecha <= v_fecha;
      v_cargo := round(greatest(v_capital, 0) * l.valor_interes / 100.0, 2);
      if v_cargo > 0 then
        insert into loan_payment (loan_id, tipo, monto, fecha)
          values (l.id, 'cargo_interes', v_cargo, v_fecha);
        v_creados := v_creados + 1;
      end if;
      l.interes_meses := l.interes_meses + 1;
      perform set_config('cc.system_update', '1', true);
      update loan set interes_meses = l.interes_meses where id = l.id;
      perform set_config('cc.system_update', '', true);
    end loop;
  end loop;
  return v_creados;
end;
$$;

notify pgrst, 'reload schema';
