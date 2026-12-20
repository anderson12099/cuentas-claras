-- ============================================================================
-- 0023 — Cuando alguien te paga un gasto que hiciste con tu tarjeta, ese pago
-- suma a tu ingreso (usuario, 2026-12-20). Idempotente. Correr después de 0022.
--
-- Solo préstamos enlazados a un gasto de tarjeta: ahí el abono a la tarjeta ya
-- se descontó de tu ingreso. Un préstamo en efectivo no se descontó al darlo
-- (R4b.6), así que su pago sigue sin ser ingreso.
-- ============================================================================

alter table transaction drop constraint if exists transaction_origen_tipo_check;
alter table transaction add constraint transaction_origen_tipo_check check (origen_tipo in (
  'debt_payment', 'motorcycle_payment', 'motorcycle_expense',
  'savings_contribution', 'loan_payment', 'debt_purchase',
  'loan_income')); -- ingreso de quien prestó; 'loan_payment' es el gasto del deudor

create or replace function public.sync_loan_income(p_loan_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  l loan%rowtype;
  p record;
  v_user uuid;
  v_cat uuid;
  v_tx uuid;
  v_desc text;
  v_con_tarjeta boolean;
  v_activo boolean;
begin
  select * into l from loan where id = p_loan_id;
  if l.id is null then
    return;
  end if;
  v_con_tarjeta := exists (
    select 1 from debt_purchase where loan_id = p_loan_id and estado = 'activo');
  v_desc := 'Te pagó ' || l.persona_entidad || coalesce(' · ' || nullif(trim(l.concepto), ''), '');

  for p in select * from loan_payment where loan_id = p_loan_id loop
    v_activo := v_con_tarjeta and p.tipo = 'abono' and p.estado = 'activo';
    select id into v_tx from transaction where origen_tipo = 'loan_income' and origen_id = p.id;
    if v_tx is not null then
      update transaction
        set monto = p.monto, fecha = p.fecha, descripcion = v_desc,
            estado = case when v_activo then 'activo' else 'anulado' end, updated_at = now()
        where id = v_tx;
    elsif v_activo then
      select user_id into v_user from titular where id = l.titular_id;
      select id into v_cat from category
        where user_id = v_user and nombre = 'Préstamos cobrados' and estado = 'activo';
      if v_cat is null then
        insert into category (user_id, nombre, tipo_movimiento, sistema)
          values (v_user, 'Préstamos cobrados', 'ingreso', true) returning id into v_cat;
      end if;
      insert into transaction (titular_id, account_id, category_id, tipo, monto, fecha, descripcion,
                               origen_tipo, origen_id)
        values (l.titular_id, default_account_id(l.titular_id), v_cat, 'ingreso', p.monto, p.fecha,
                v_desc, 'loan_income', p.id);
    end if;
  end loop;
end;
$$;
revoke execute on function public.sync_loan_income(uuid) from public, anon, authenticated;

create or replace function public.sync_loan_income_trigger()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform sync_loan_income(new.loan_id);
  -- El gasto se soltó de su préstamo: los pagos de ese préstamo dejan de ser ingreso.
  if TG_OP = 'UPDATE' and old.loan_id is distinct from new.loan_id then
    perform sync_loan_income(old.loan_id);
  end if;
  return new;
end;
$$;
drop trigger if exists sync_loan_income on loan_payment;
create trigger sync_loan_income after insert or update on loan_payment
  for each row execute function public.sync_loan_income_trigger();
drop trigger if exists sync_loan_income on debt_purchase;
create trigger sync_loan_income after insert or update on debt_purchase
  for each row execute function public.sync_loan_income_trigger();

-- Pagos ya registrados de préstamos enlazados. Dispara los triggers de arriba.
update debt_purchase set estado = estado where estado = 'activo' and loan_id is not null;

notify pgrst, 'reload schema';
