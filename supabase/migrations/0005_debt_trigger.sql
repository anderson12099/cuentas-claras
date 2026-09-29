-- ============================================================================
-- Módulo de deudas — el `saldo_pendiente` de `debt` nunca se calcula en el
-- frontend ni "a mano" dentro del server action (regla de CLAUDE.md: "el
-- saldo se calcula siempre en backend"). Este trigger es quien realmente lo
-- ajusta cada vez que se inserta o anula un abono (`debt_payment`), a nivel
-- de base de datos — igual de estricto que las vistas `account_balance` /
-- `titular_dashboard` de 0001, pero aquí como columna mantenida por trigger
-- porque `debt.saldo_pendiente` también se usa directo en `titular_dashboard`
-- (docs/08-modelo-datos.md §18) sin recalcularlo cada vez.
-- ============================================================================

create or replace function public.apply_debt_payment()
returns trigger as $$
begin
  if TG_OP = 'INSERT' then
    if new.estado = 'activo' then
      update public.debt
        set saldo_pendiente = saldo_pendiente - new.monto,
            updated_at = now()
        where id = new.debt_id;
    end if;
  elsif TG_OP = 'UPDATE' then
    -- Anulación de un abono (nunca borrado físico — regla 17 de CLAUDE.md):
    -- revierte el efecto sobre el saldo. El caso inverso (reactivar un abono
    -- anulado) también se cubre, aunque hoy no hay UI para eso.
    if old.estado = 'activo' and new.estado = 'anulado' then
      update public.debt
        set saldo_pendiente = saldo_pendiente + old.monto,
            updated_at = now()
        where id = old.debt_id;
    elsif old.estado = 'anulado' and new.estado = 'activo' then
      update public.debt
        set saldo_pendiente = saldo_pendiente - new.monto,
            updated_at = now()
        where id = new.debt_id;
    end if;
  end if;
  return new;
end;
$$ language plpgsql security definer set search_path = public;

drop trigger if exists on_debt_payment_change on debt_payment;
create trigger on_debt_payment_change
  after insert or update on debt_payment
  for each row execute function public.apply_debt_payment();
