-- ============================================================================
-- 0019 — Anular deudas, préstamos y motos creados por error (H18). Idempotente.
-- Nunca borra: el registro queda 'anulada'/'anulado' y en audit_log. Solo se
-- permite sin pagos ni gastos activos, para que anular no cambie en silencio
-- los totales de meses anteriores. Un registro anulado queda congelado.
-- Correr después de 0018: redefine loan_before_write (cambio marcado "0019").
-- ============================================================================

alter table debt drop constraint if exists debt_estado_check;
alter table debt add constraint debt_estado_check check (estado in ('activa', 'pagada', 'anulada'));
alter table motorcycle drop constraint if exists motorcycle_estado_check;
alter table motorcycle add constraint motorcycle_estado_check check (estado in ('activa', 'pagada', 'anulada'));
alter table loan drop constraint if exists loan_estado_check;
alter table loan add constraint loan_estado_check check (estado in ('activo', 'pagado', 'anulado'));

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
  new.estado := case when new.estado = 'anulado' then 'anulado' -- 0019
    when new.saldo_pendiente = 0 then 'pagado' else 'activo' end;
  new.updated_at := now();
  return new;
end;
$$;

create or replace function public.void_guard()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_pagos boolean;
begin
  -- También cubre los pagos nuevos: todos actualizan el saldo de esta fila.
  if old.estado in ('anulada', 'anulado') then
    raise exception 'Este registro está anulado y no se puede modificar.';
  end if;
  if new.estado not in ('anulada', 'anulado') then
    return new;
  end if;

  if TG_TABLE_NAME = 'debt' then
    v_pagos := exists (select 1 from debt_payment where debt_id = new.id and estado = 'activo');
  elsif TG_TABLE_NAME = 'loan' then
    v_pagos := exists (select 1 from loan_payment
                       where loan_id = new.id and estado = 'activo' and tipo = 'abono');
  else
    v_pagos := exists (select 1 from motorcycle_payment where motorcycle_id = new.id and estado = 'activo')
      or exists (select 1 from motorcycle_expense where motorcycle_id = new.id and estado = 'activo');
  end if;
  if v_pagos then
    raise exception 'No se puede anular: tiene pagos o gastos registrados. Anúlalos primero en su historial.';
  end if;
  return new;
end;
$$;

-- Los BEFORE corren en orden alfabético: en loan va después de loan_before_write.
drop trigger if exists void_guard on debt;
create trigger void_guard before update on debt for each row execute function public.void_guard();
drop trigger if exists void_guard on loan;
create trigger void_guard before update on loan for each row execute function public.void_guard();
drop trigger if exists void_guard on motorcycle;
create trigger void_guard before update on motorcycle for each row execute function public.void_guard();

-- Los gastos de moto no tocan la fila de la moto: se validan aquí.
create or replace function public.motorcycle_expense_void_guard()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.estado = 'activo' and exists (
    select 1 from motorcycle where id = new.motorcycle_id and estado = 'anulada'
  ) then
    raise exception 'Esta moto está anulada: no admite gastos.';
  end if;
  return new;
end;
$$;
drop trigger if exists motorcycle_expense_void_guard on motorcycle_expense;
create trigger motorcycle_expense_void_guard before insert or update on motorcycle_expense
  for each row execute function public.motorcycle_expense_void_guard();

-- El estado del préstamo no se auditaba; anularlo debe dejar rastro.
drop trigger if exists audit_changes on loan;
create trigger audit_changes after update on loan
  for each row execute function public.audit_row_changes(
    'persona_entidad', 'deudor_titular_id', 'concepto', 'monto', 'fecha', 'fecha_vencimiento',
    'cuota_sugerida', 'frecuencia', 'valor_interes', 'notas', 'estado');

notify pgrst, 'reload schema';
