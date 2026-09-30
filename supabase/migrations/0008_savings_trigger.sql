-- ============================================================================
-- Módulo de ahorros (docs/05-requisitos-funcionales.md, caso de uso 13/14 —
-- MVP, una sola meta simple por titular). El total ahorrado nunca se calcula
-- en el frontend ni "a mano" en el server action — lo mantiene este trigger
-- sobre `savings_goal.total_ahorrado`, igual patrón que
-- 0005_debt_trigger.sql para `debt.saldo_pendiente`.
--
-- `total_ahorrado` no existía en el esquema inicial (0001) porque
-- `08-modelo-datos.md` no lo detalla campo por campo — se agrega aquí junto
-- con el trigger que lo mantiene, mismo criterio que `motorcycle.cuotas_restantes`
-- en 0006.
-- ============================================================================

alter table savings_goal
  add column if not exists total_ahorrado numeric(14,2) not null default 0;

create or replace function public.apply_savings_contribution()
returns trigger as $$
declare
  v_delta numeric(14,2);
  v_total_actual numeric(14,2);
begin
  if TG_OP = 'INSERT' then
    if new.estado = 'activo' then
      v_delta := case new.tipo when 'aporte' then new.monto else -new.monto end;

      select total_ahorrado into v_total_actual from public.savings_goal where id = new.savings_goal_id;
      if v_total_actual + v_delta < 0 then
        raise exception 'Un retiro no puede dejar el total ahorrado en negativo.';
      end if;

      update public.savings_goal
        set total_ahorrado = total_ahorrado + v_delta,
            updated_at = now()
        where id = new.savings_goal_id;
    end if;
  elsif TG_OP = 'UPDATE' then
    -- Anulación de un aporte/retiro (nunca borrado físico — regla 17 de
    -- CLAUDE.md): revierte su efecto. El caso inverso (reactivar uno
    -- anulado) también se cubre, aunque hoy no hay UI para eso.
    if old.estado = 'activo' and new.estado = 'anulado' then
      v_delta := case old.tipo when 'aporte' then -old.monto else old.monto end;
      update public.savings_goal
        set total_ahorrado = total_ahorrado + v_delta,
            updated_at = now()
        where id = old.savings_goal_id;
    elsif old.estado = 'anulado' and new.estado = 'activo' then
      v_delta := case new.tipo when 'aporte' then new.monto else -new.monto end;

      select total_ahorrado into v_total_actual from public.savings_goal where id = new.savings_goal_id;
      if v_total_actual + v_delta < 0 then
        raise exception 'Un retiro no puede dejar el total ahorrado en negativo.';
      end if;

      update public.savings_goal
        set total_ahorrado = total_ahorrado + v_delta,
            updated_at = now()
        where id = new.savings_goal_id;
    end if;
  end if;
  return new;
end;
$$ language plpgsql security definer set search_path = public;

drop trigger if exists on_savings_contribution_change on savings_contribution;
create trigger on_savings_contribution_change
  after insert or update on savings_contribution
  for each row execute function public.apply_savings_contribution();
