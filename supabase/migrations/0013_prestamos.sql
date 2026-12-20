-- ============================================================================
-- Préstamos que hace Anderson (docs/05-requisitos-funcionales.md R4b; QA20-24).
-- Completa `loan` / `loan_payment` de 0001, que no tenían deudor-titular,
-- cuota sugerida, tipo de interés ni trigger de saldo (H15).
--
-- SUPUESTOS aceptados por el coordinador (2026-12-19, el usuario dijo "haz los
-- ajustes" sin responder explícitamente las preguntas de R9):
--   * Interés por préstamo: `ninguno` (defecto) | `porcentaje_mensual` simple |
--     `monto_fijo` acordado. Sin interés compuesto ni mora.
--   * % mensual simple: al cumplirse cada mes desde `fecha` se agrega un cargo
--     = round(capital pendiente a esa fecha × tasa, 2). Capital pendiente =
--     least(monto, saldo): los abonos pagan primero los intereses (R4b.8), así
--     que mientras haya interés pendiente el capital sigue completo. Los cargos
--     se generan "al leer" con accrue_loans_interest() (sin cron), idempotente.
--   * Monto fijo: un único cargo con la fecha del préstamo, al crearlo.
--   * El desembolso NO es gasto del prestamista ni ingreso del deudor (R4b.6).
--   * Saldo 0 -> `pagado` automático; > 0 -> `activo` (R4b.10).
-- Idempotente: se puede correr dos veces sin error.
-- ============================================================================

alter table loan
  add column if not exists deudor_titular_id uuid references titular(id),
  add column if not exists concepto text,
  add column if not exists cuota_sugerida numeric(14,2) check (cuota_sugerida > 0),
  add column if not exists frecuencia text
    check (frecuencia in ('semanal', 'quincenal', 'mensual', 'unico')),
  add column if not exists tipo_interes text not null default 'ninguno'
    check (tipo_interes in ('ninguno', 'porcentaje_mensual', 'monto_fijo')),
  -- % mensual (p. ej. 2 = 2%) o monto fijo en COP, según tipo_interes
  add column if not exists valor_interes numeric(14,4),
  -- meses ya liquidados para porcentaje_mensual (cargo n = fecha + n meses)
  add column if not exists interes_meses int not null default 0;

alter table loan drop constraint if exists loan_interes_valido;
alter table loan add constraint loan_interes_valido check (
  (tipo_interes = 'ninguno' and valor_interes is null)
  or (tipo_interes <> 'ninguno' and valor_interes is not null and valor_interes > 0)
);
create index if not exists idx_loan_deudor on loan(deudor_titular_id);

alter table loan_payment
  add column if not exists tipo text not null default 'abono'
    check (tipo in ('abono', 'cargo_interes'));

-- Formato COP para mensajes de error: 130000 -> "130.000", 1500,5 -> "1.500,50".
create or replace function public.fmt_cop(p numeric) returns text
language sql immutable as $$
  select replace(to_char(trunc(p), 'FM999,999,999,990'), ',', '.')
         || case when p <> trunc(p) then ',' || lpad(((p - trunc(p)) * 100)::int::text, 2, '0') else '' end
$$;

-- ------------------------------------------------------------ loan (maestro)
-- BEFORE: el saldo nunca lo escribe el cliente. Al crear = monto; al editar
-- el monto se ajusta por la diferencia. También valida el deudor-titular:
-- debe ser OTRO titular del MISMO login (si no, un login podría escribir
-- movimientos en titulares ajenos — R4b.3).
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
    new.interes_meses := old.interes_meses;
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

drop trigger if exists loan_before_write on loan;
create trigger loan_before_write
  before insert or update on loan
  for each row execute function public.loan_before_write();

-- AFTER INSERT: interés de monto fijo = un cargo con la fecha del préstamo.
create or replace function public.loan_after_insert()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.tipo_interes = 'monto_fijo' then
    insert into loan_payment (loan_id, tipo, monto, fecha)
      values (new.id, 'cargo_interes', new.valor_interes, new.fecha);
  end if;
  return new;
end;
$$;

drop trigger if exists loan_after_insert on loan;
create trigger loan_after_insert
  after insert on loan
  for each row execute function public.loan_after_insert();

-- --------------------------------------------- loan_payment -> saldo (R4b.10)
-- Delta-based: cubre insertar, anular, reactivar y EDITAR monto/tipo (R6.2).
create or replace function public.apply_loan_payment()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_old numeric := 0;
  v_new numeric := 0;
  v_saldo numeric;
begin
  if TG_OP = 'UPDATE' and old.loan_id <> new.loan_id then
    raise exception 'Un abono no se puede mover a otro préstamo.';
  end if;
  if TG_OP = 'UPDATE' and old.estado = 'activo' then
    v_old := case old.tipo when 'abono' then -old.monto else old.monto end;
  end if;
  if new.estado = 'activo' then
    v_new := case new.tipo when 'abono' then -new.monto else new.monto end;
  end if;
  if v_new = v_old then
    return new;
  end if;

  select saldo_pendiente into v_saldo from loan where id = new.loan_id for update;
  if v_saldo + v_new - v_old < 0 then
    raise exception 'El abono supera el saldo pendiente ($%)', fmt_cop(v_saldo - v_old);
  end if;
  update loan set saldo_pendiente = v_saldo + v_new - v_old where id = new.loan_id;
  return new;
end;
$$;

drop trigger if exists on_loan_payment_change on loan_payment;
create trigger on_loan_payment_change
  after insert or update on loan_payment
  for each row execute function public.apply_loan_payment();

-- ------------------------------------------- interés mensual "al leer"
-- Genera los cargos de % mensual vencidos de los préstamos del login actual.
-- Se llama antes de mostrar préstamos (src/lib/loans.ts). Idempotente:
-- `interes_meses` registra hasta dónde se liquidó; un cargo anulado por el
-- usuario no se vuelve a crear.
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
      exit when v_fecha > current_date;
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
grant execute on function public.accrue_loans_interest() to authenticated;
