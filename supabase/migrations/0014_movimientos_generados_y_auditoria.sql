-- ============================================================================
-- Pago vs. Gasto, movimientos generados, edición auditable y deuda total
-- (docs/05-requisitos-funcionales.md R2, R3, R6; QA1-QA4, QA10-QA15, QA25).
--
-- 1. Un hecho de dinero = UNA fila en `transaction` (R2.5). Cada abono a
--    deuda, pago de moto, gasto de moto, aporte de ahorro y abono a préstamo
--    (con deudor titular) crea/actualiza/anula su movimiento de gasto en el
--    MISMO statement, vía trigger — nunca dos llamadas desde el servidor.
--    Enlace: `transaction.origen_tipo` + `origen_id` (único). Así Gasto,
--    Ingreso, Saldo neto y presupuesto siguen saliendo solo de `transaction`.
--    Cuenta del movimiento (R2.7, SUPUESTO): la primera cuenta activa del
--    titular que paga (por antigüedad, normalmente "Efectivo"); si no tiene
--    ninguna, se le crea "Efectivo" (mismo criterio que createTitular).
--    No se pide cuenta en los formularios de pago (YAGNI hasta que haya más
--    de una cuenta en uso).
-- 2. Auditoría por trigger (R6.0, regla 17): cada UPDATE de un campo
--    financiero deja su fila en audit_log en la misma transacción. Los ajustes
--    automáticos (saldo movido por un abono, estado por el trigger de ahorro,
--    saldo/plazo de la moto por un pago) no se auditan: el registro que los
--    causó ya quedó auditado.
-- 3. Triggers de saldo de deuda y ahorro pasan a ser por DIFERENCIA (delta):
--    también recalculan ante UPDATE de monto/tipo (H5, H6), y una deuda no
--    puede quedar en negativo (R5.4).
-- 4. titular_dashboard: deuda pendiente = deudas + moto + préstamos como
--    deudor, con desglose, y "por cobrar" (R3). Vistas con security_invoker
--    (antes corrían con permisos del dueño y se saltaban RLS: cualquier login
--    podía leer los saldos de todos los titulares).
-- 5. Backfill idempotente de los registros ya existentes (R2.13).
-- Idempotente: se puede correr dos veces sin error.
-- ============================================================================

-- ------------------------------------------------------------- 1. columnas
alter table transaction
  add column if not exists origen_tipo text check (origen_tipo in (
    'debt_payment', 'motorcycle_payment', 'motorcycle_expense',
    'savings_contribution', 'loan_payment')),
  add column if not exists origen_id uuid;
alter table transaction drop constraint if exists transaction_origen_completo;
alter table transaction add constraint transaction_origen_completo
  check ((origen_tipo is null) = (origen_id is null));
create unique index if not exists uq_transaction_origen
  on transaction(origen_tipo, origen_id) where origen_id is not null;

-- Categorías del sistema (R2.8): no se renombran ni archivan desde Ajustes.
alter table category add column if not exists sistema boolean not null default false;

-- ------------------------------------------------- helpers de cuenta/categoría
create or replace function public.default_account_id(p_titular_id uuid)
returns uuid
language plpgsql
set search_path = public
as $$
declare
  v_id uuid;
begin
  select id into v_id from account
    where titular_id = p_titular_id and estado = 'activo'
    order by created_at limit 1;
  if v_id is null then
    insert into account (titular_id, nombre, tipo) values (p_titular_id, 'Efectivo', 'efectivo')
      returning id into v_id;
  end if;
  return v_id;
end;
$$;

-- Busca la categoría activa por nombre en el login; si no existe la crea
-- (solo "Ahorro" nace en el grupo "futuro"; el resto sin clasificar, R2.8).
create or replace function public.system_category_id(p_user_id uuid, p_nombre text)
returns uuid
language plpgsql
set search_path = public
as $$
declare
  v_id uuid;
begin
  select id into v_id from category
    where user_id = p_user_id and nombre = p_nombre and estado = 'activo';
  if v_id is null then
    insert into category (user_id, nombre, tipo_movimiento, grupo_presupuesto, sistema)
      values (p_user_id, p_nombre, 'gasto',
              case when p_nombre = 'Ahorro' then 'futuro' end, true)
      returning id into v_id;
  else
    update category set sistema = true where id = v_id and not sistema;
  end if;
  return v_id;
end;
$$;

-- ------------------------------------------- 1. sincronizar movimiento generado
-- Upsert del movimiento de un registro de origen. Si ya existe se actualiza
-- (monto, fecha, descripción, estado); si no existe y debe estar activo, se
-- crea. Nunca crea dos filas para el mismo origen (índice único).
create or replace function public.sync_generated_transaction(
  p_origen_tipo text, p_origen_id uuid, p_titular_id uuid, p_monto numeric,
  p_fecha date, p_activo boolean, p_categoria text, p_descripcion text
) returns void
language plpgsql
set search_path = public
as $$
declare
  v_tx uuid;
begin
  select id into v_tx from transaction
    where origen_tipo = p_origen_tipo and origen_id = p_origen_id;
  if v_tx is not null then
    update transaction
      set monto = p_monto, fecha = p_fecha, descripcion = p_descripcion,
          estado = case when p_activo then 'activo' else 'anulado' end,
          updated_at = now()
      where id = v_tx;
  elsif p_activo and p_titular_id is not null then
    insert into transaction (titular_id, account_id, category_id, tipo, monto, fecha,
                             descripcion, origen_tipo, origen_id)
    select p_titular_id, default_account_id(p_titular_id),
           system_category_id(t.user_id, p_categoria), 'gasto', p_monto, p_fecha,
           p_descripcion, p_origen_tipo, p_origen_id
    from titular t where t.id = p_titular_id;
  end if;
end;
$$;

create or replace function public.moto_expense_label(p text) returns text
language sql immutable as $$
  select case p
    when 'soat' then 'SOAT' when 'tecnomecanica' then 'Tecnomecánica'
    when 'pastillas' then 'Pastillas' when 'correa' then 'Correa'
    when 'seguro' then 'Seguro' when 'mantenimiento' then 'Mantenimiento'
    else 'Otro' end
$$;

-- Un solo trigger para las cinco tablas de origen (R2.6: el movimiento va al
-- titular que paga — dueño de la deuda/moto/meta, o el DEUDOR del préstamo).
-- security definer: los helpers de arriba no quedan expuestos como RPC (se
-- revocan abajo). Es seguro porque NEW ya pasó la RLS de su tabla (el registro
-- de origen pertenece a un titular del login) y el deudor de un préstamo se
-- valida como titular del mismo login en loan_before_write (0013).
create or replace function public.sync_origin_transaction()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  case TG_TABLE_NAME
  when 'debt_payment' then
    perform sync_generated_transaction(TG_TABLE_NAME, new.id, d.titular_id, new.monto, new.fecha,
      new.estado = 'activo', 'Pago de deudas', 'Deuda · ' || d.acreedor)
    from debt d where d.id = new.debt_id;
  when 'motorcycle_payment' then
    perform sync_generated_transaction(TG_TABLE_NAME, new.id, m.titular_id, new.monto, new.fecha,
      new.estado = 'activo', 'Pago de deudas',
      'Moto · ' || case new.tipo when 'cuota' then 'Cuota' when 'abono_capital' then 'Abono a capital'
                                 else 'Abono parcial' end)
    from motorcycle m where m.id = new.motorcycle_id;
  when 'motorcycle_expense' then
    perform sync_generated_transaction(TG_TABLE_NAME, new.id, m.titular_id, new.monto, new.fecha,
      new.estado = 'activo', 'Moto',
      'Moto · ' || moto_expense_label(new.categoria) || coalesce(' · ' || nullif(trim(new.descripcion), ''), ''))
    from motorcycle m where m.id = new.motorcycle_id;
  when 'savings_contribution' then
    -- R2.10: un retiro no crea movimiento; pasar de aporte a retiro lo anula.
    perform sync_generated_transaction(TG_TABLE_NAME, new.id, g.titular_id, new.monto, new.fecha,
      new.estado = 'activo' and new.tipo = 'aporte', 'Ahorro', 'Ahorro · ' || g.nombre)
    from savings_goal g where g.id = new.savings_goal_id;
  when 'loan_payment' then
    -- Solo abonos de un deudor titular (R4b.4); nunca ingreso del prestamista.
    if new.tipo = 'abono' then
      perform sync_generated_transaction(TG_TABLE_NAME, new.id, l.deudor_titular_id, new.monto, new.fecha,
        new.estado = 'activo' and l.deudor_titular_id is not null, 'Pago de deudas',
        'Préstamo · ' || coalesce(nullif(trim(l.concepto), ''), l.persona_entidad))
      from loan l where l.id = new.loan_id;
    end if;
  end case;
  return new;
end;
$$;

revoke execute on function public.default_account_id(uuid) from public, anon, authenticated;
revoke execute on function public.system_category_id(uuid, text) from public, anon, authenticated;
revoke execute on function public.sync_generated_transaction(text, uuid, uuid, numeric, date, boolean, text, text)
  from public, anon, authenticated;

do $$
declare
  t text;
begin
  foreach t in array array['debt_payment', 'motorcycle_payment', 'motorcycle_expense',
                           'savings_contribution', 'loan_payment'] loop
    execute format('drop trigger if exists sync_origin_transaction on %I', t);
    execute format('create trigger sync_origin_transaction after insert or update on %I
                    for each row execute function public.sync_origin_transaction()', t);
  end loop;
end $$;

-- ------------------------------------------- 3. saldo de deuda por diferencia
create or replace function public.apply_debt_payment()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_old numeric := 0;
  v_new numeric := 0;
  v_saldo numeric;
begin
  if TG_OP = 'UPDATE' and old.debt_id <> new.debt_id then
    raise exception 'Un abono no se puede mover a otra deuda.';
  end if;
  if TG_OP = 'UPDATE' and old.estado = 'activo' then
    v_old := old.monto;
  end if;
  if new.estado = 'activo' then
    v_new := new.monto;
  end if;
  if v_new = v_old then
    return new;
  end if;

  select saldo_pendiente into v_saldo from debt where id = new.debt_id for update;
  -- R5.4: solo se rechaza cuando el cambio BAJA el saldo por debajo de 0 (una
  -- deuda ya negativa por datos viejos se puede seguir corrigiendo hacia arriba).
  if v_new > v_old and v_saldo - (v_new - v_old) < 0 then
    raise exception 'El abono supera el saldo pendiente ($%)', fmt_cop(v_saldo + v_old);
  end if;
  update debt set saldo_pendiente = v_saldo - (v_new - v_old), updated_at = now()
    where id = new.debt_id;
  return new;
end;
$$;

-- ------------------------------------------ 3. total ahorrado por diferencia
create or replace function public.apply_savings_contribution()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_old numeric := 0;
  v_new numeric := 0;
  v_total numeric;
  v_objetivo numeric;
  v_estado text;
begin
  if TG_OP = 'UPDATE' and old.savings_goal_id <> new.savings_goal_id then
    raise exception 'Un aporte no se puede mover a otra meta.';
  end if;
  if TG_OP = 'UPDATE' and old.estado = 'activo' then
    v_old := case old.tipo when 'aporte' then old.monto else -old.monto end;
  end if;
  if new.estado = 'activo' then
    v_new := case new.tipo when 'aporte' then new.monto else -new.monto end;
  end if;
  if v_new = v_old then
    return new;
  end if;

  select total_ahorrado, monto_objetivo, estado into v_total, v_objetivo, v_estado
    from savings_goal where id = new.savings_goal_id for update;
  v_total := v_total + v_new - v_old;
  if v_total < 0 then
    raise exception 'Un retiro no puede dejar el total ahorrado en negativo.';
  end if;

  -- misma regla de 0009: cumplida/activa automático, nunca toca 'archivada'
  update savings_goal
    set total_ahorrado = v_total,
        estado = case when v_estado = 'archivada' then v_estado
                      when v_total >= v_objetivo then 'cumplida' else 'activa' end,
        updated_at = now()
    where id = new.savings_goal_id;
  return new;
end;
$$;

-- --------------------------------------------------------- 2. auditoría
-- TG_ARGV = columnas a auditar. titular_id del registro: propio o vía padre.
create or replace function public.audit_row_changes()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_old jsonb := to_jsonb(old);
  v_new jsonb := to_jsonb(new);
  v_titular uuid;
  v_col text;
begin
  -- Cambios en cascada (saldo ajustado por el trigger de un abono, estado de
  -- la meta, saldo/plazo de la moto por un pago): ya auditados en su origen.
  if pg_trigger_depth() > 1 or coalesce(current_setting('cc.system_update', true), '') = '1' then
    return new;
  end if;

  v_titular := case TG_TABLE_NAME
    when 'titular' then new.id
    when 'debt_payment' then (select titular_id from debt where id = (v_new->>'debt_id')::uuid)
    when 'loan_payment' then (select titular_id from loan where id = (v_new->>'loan_id')::uuid)
    when 'motorcycle_payment' then (select titular_id from motorcycle where id = (v_new->>'motorcycle_id')::uuid)
    when 'motorcycle_expense' then (select titular_id from motorcycle where id = (v_new->>'motorcycle_id')::uuid)
    when 'savings_contribution' then (select titular_id from savings_goal where id = (v_new->>'savings_goal_id')::uuid)
    else (v_new->>'titular_id')::uuid
  end;

  foreach v_col in array TG_ARGV loop
    if (v_old->v_col) is distinct from (v_new->v_col) then
      insert into audit_log (entidad_tipo, entidad_id, titular_id, campo, valor_anterior, valor_nuevo, changed_by)
        values (TG_TABLE_NAME, new.id, v_titular, v_col, v_old->>v_col, v_new->>v_col, auth.uid());
    end if;
  end loop;
  return new;
end;
$$;

drop trigger if exists audit_changes on transaction;
create trigger audit_changes after update on transaction
  for each row when (new.origen_id is null) -- los generados se auditan en su origen
  execute function public.audit_row_changes('tipo', 'monto', 'fecha', 'category_id', 'account_id', 'descripcion', 'estado');
drop trigger if exists audit_changes on debt_payment;
create trigger audit_changes after update on debt_payment
  for each row execute function public.audit_row_changes('monto', 'fecha', 'estado');
drop trigger if exists audit_changes on loan_payment;
create trigger audit_changes after update on loan_payment
  for each row execute function public.audit_row_changes('tipo', 'monto', 'fecha', 'estado');
drop trigger if exists audit_changes on savings_contribution;
create trigger audit_changes after update on savings_contribution
  for each row execute function public.audit_row_changes('tipo', 'monto', 'fecha', 'estado');
drop trigger if exists audit_changes on motorcycle_expense;
create trigger audit_changes after update on motorcycle_expense
  for each row execute function public.audit_row_changes('categoria', 'monto', 'fecha', 'descripcion', 'estado');
drop trigger if exists audit_changes on motorcycle_payment;
create trigger audit_changes after update on motorcycle_payment
  for each row execute function public.audit_row_changes('tipo', 'monto', 'fecha', 'estado');
-- Datos maestros (antes los auditaba la app en una segunda llamada, H11).
drop trigger if exists audit_changes on debt;
create trigger audit_changes after update on debt
  for each row execute function public.audit_row_changes(
    'acreedor', 'monto_inicial', 'saldo_pendiente', 'fecha_inicio', 'fecha_vencimiento',
    'cuota_pactada', 'frecuencia', 'estado');
drop trigger if exists audit_changes on motorcycle;
create trigger audit_changes after update on motorcycle
  for each row execute function public.audit_row_changes(
    'nombre', 'valor_inicial', 'saldo_financiacion', 'cuota_pactada', 'numero_total_cuotas',
    'cuotas_restantes', 'tasa_interes_mensual', 'fecha_inicio', 'estado');
drop trigger if exists audit_changes on loan;
create trigger audit_changes after update on loan
  for each row execute function public.audit_row_changes(
    'persona_entidad', 'deudor_titular_id', 'concepto', 'monto', 'fecha', 'fecha_vencimiento',
    'cuota_sugerida', 'frecuencia', 'valor_interes', 'notas');
drop trigger if exists audit_changes on titular;
create trigger audit_changes after update on titular
  for each row execute function public.audit_row_changes('nombre', 'estado');

-- ----------------------------------------------- R6.6: pago de moto -> gasto
-- Anula el último pago (restaura saldo y plazo) y crea el gasto equivalente,
-- en una operación, dejando el enlace en audit_log.
create or replace function public.reclassify_motorcycle_payment(
  p_payment_id uuid, p_categoria text, p_descripcion text default null
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_payment motorcycle_payment%rowtype;
  v_expense uuid;
begin
  v_payment := undo_motorcycle_payment(p_payment_id); -- valida dueño y "último"
  insert into motorcycle_expense (motorcycle_id, categoria, monto, fecha, descripcion)
    values (v_payment.motorcycle_id, p_categoria, v_payment.monto, v_payment.fecha, p_descripcion)
    returning id into v_expense;
  insert into audit_log (entidad_tipo, entidad_id, titular_id, campo, valor_anterior, valor_nuevo, changed_by)
    select 'motorcycle_payment', p_payment_id, m.titular_id, 'reclasificado_como',
           'pago:' || v_payment.tipo, v_expense::text, auth.uid()
    from motorcycle m where m.id = v_payment.motorcycle_id;
  return v_expense;
end;
$$;
grant execute on function public.reclassify_motorcycle_payment(uuid, text, text) to authenticated;

-- ------------------------------------------------------ 4. vistas (R3)
alter view account_balance set (security_invoker = true);

create or replace view titular_dashboard with (security_invoker = true) as
select
  ti.id as titular_id,
  coalesce((select sum(ab.saldo_actual) from account_balance ab where ab.titular_id = ti.id), 0)
    as saldo_total,
  x.deudas + x.moto + x.prestamos as deuda_pendiente,
  x.deudas as deuda_deudas,
  x.moto as deuda_moto,
  x.prestamos as deuda_prestamos,
  coalesce((select sum(l.saldo_pendiente) from loan l
            where l.titular_id = ti.id and l.direccion = 'otorgado' and l.estado = 'activo'), 0)
    as por_cobrar
from titular ti
cross join lateral (
  select
    coalesce((select sum(d.saldo_pendiente) from debt d
              where d.titular_id = ti.id and d.estado = 'activa'), 0) as deudas,
    coalesce((select sum(m.saldo_financiacion) from motorcycle m
              where m.titular_id = ti.id and m.estado = 'activa'), 0) as moto,
    coalesce((select sum(l.saldo_pendiente) from loan l
              where l.deudor_titular_id = ti.id and l.estado = 'activo'), 0) as prestamos
) x;

-- ------------------------------------------------------ 5. backfill (R2.13)
-- Re-sincroniza todos los registros de origen. Idempotente: el upsert por
-- (origen_tipo, origen_id) nunca duplica. Usa la fecha ORIGINAL de cada
-- registro, así que los totales de meses pasados suben (esperado: P2 dijo que
-- los gastos de moto no estaban registrados también en Movimientos).
create or replace function public.backfill_generated_transactions()
returns void
language plpgsql
set search_path = public
as $$
begin
  -- un UPDATE sin cambios dispara el trigger de sincronización de cada fila
  update debt_payment set estado = estado;
  update motorcycle_payment set estado = estado;
  update motorcycle_expense set estado = estado;
  update savings_contribution set estado = estado;
  update loan_payment set estado = estado;
end;
$$;
revoke execute on function public.backfill_generated_transactions() from public, anon, authenticated;

select public.backfill_generated_transactions();

-- R2.13: lista (no anula) movimientos manuales que podrían ser el mismo hecho
-- ya registrado a mano (mismo titular, fecha y monto). Revisar los NOTICE.
do $$
declare
  r record;
begin
  for r in
    select g.titular_id, g.fecha, g.monto, g.descripcion, m.id as manual_id
    from transaction g
    join transaction m on m.titular_id = g.titular_id and m.fecha = g.fecha
      and m.monto = g.monto and m.origen_id is null and m.estado = 'activo' and m.tipo = 'gasto'
    where g.origen_id is not null and g.estado = 'activo'
  loop
    raise notice 'Posible duplicado: movimiento manual % (% $%) coincide con "%"',
      r.manual_id, r.fecha, r.monto, r.descripcion;
  end loop;
end $$;
