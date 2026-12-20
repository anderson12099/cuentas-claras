-- ============================================================================
-- 0022 — En las tarjetas, el ABONO es lo que se descuenta del ingreso (usuario,
-- 2026-12-20). El gasto con tarjeta (`debt_purchase`) solo sube lo que se debe.
-- Cambia lo que 0021 hacía al revés. Idempotente. Correr después de 0021.
-- ============================================================================

-- Cada abono cuenta completo como gasto del período, igual que en 0014.
create or replace function public.sync_debt_payments(p_debt_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  perform sync_generated_transaction('debt_payment', p.id, d.titular_id, p.monto, p.fecha,
    p.estado = 'activo', 'Pago de deudas', 'Deuda · ' || d.acreedor)
  from debt_payment p join debt d on d.id = p.debt_id
  where p.debt_id = p_debt_id;
end;
$$;
revoke execute on function public.sync_debt_payments(uuid) from public, anon, authenticated;

-- Ya no hace falta: el saldo no cambia cuánto del abono cuenta.
drop trigger if exists debt_after_saldo_edit on debt;
drop function if exists public.debt_after_saldo_edit();

create or replace function public.apply_debt_purchase()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  d debt%rowtype;
  v_old numeric := 0;
  v_new numeric := 0;
  v_loan_saldo numeric;
begin
  if TG_OP = 'UPDATE' and old.estado = 'activo' then v_old := old.monto; end if;
  if new.estado = 'activo' then v_new := new.monto; end if;

  select * into d from debt where id = new.debt_id for update;
  if v_new <> v_old then
    if v_new < v_old and d.saldo_pendiente + v_new - v_old < 0 then
      raise exception 'Ya abonaste parte de este gasto (la tarjeta quedaría en negativo). Anula o corrige primero el abono.';
    end if;
    update debt
      set saldo_pendiente = d.saldo_pendiente + v_new - v_old,
          estado = case when v_new > v_old then 'activa' else estado end, -- comprar reabre una tarjeta pagada
          updated_at = now()
      where id = d.id;
  end if;

  -- 0021 creaba un movimiento por compra: si quedó alguno, deja de sumar.
  update transaction set estado = 'anulado', updated_at = now()
    where origen_tipo = 'debt_purchase' and origen_id = new.id and estado = 'activo';

  -- El préstamo que nació con la compra la sigue; uno que ya existía no se toca.
  if TG_OP = 'UPDATE' and new.loan_creado and new.loan_id is not null then
    if new.estado = 'anulado' then
      update loan set estado = 'anulado' where id = new.loan_id and estado <> 'anulado';
    elsif new.monto <> old.monto or new.fecha <> old.fecha
          or new.descripcion is distinct from old.descripcion then
      select saldo_pendiente + new.monto - old.monto into v_loan_saldo from loan where id = new.loan_id;
      if v_loan_saldo < 0 then
        raise exception 'El monto no puede ser menor que lo que ya te abonaron de este préstamo.';
      end if;
      update loan
        set monto = monto + new.monto - old.monto, saldo_pendiente = v_loan_saldo,
            fecha = case when tipo_interes = 'ninguno' then new.fecha else fecha end,
            concepto = new.descripcion
        where id = new.loan_id;
    end if;
  end if;
  return new;
end;
$$;

-- Corrige lo registrado con 0021: un UPDATE sin cambios dispara los triggers.
update debt_purchase set estado = estado where estado = 'activo';
update debt_payment set estado = estado
  where debt_id in (select id from debt where es_tarjeta);

notify pgrst, 'reload schema';
