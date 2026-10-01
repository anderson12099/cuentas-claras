-- ============================================================================
-- Ajusta el estado de una meta de ahorro para que "cumplida" sea automático
-- (feedback de Anderson probando producción, 2026-10-01: con meta $50.000 y
-- un aporte de $20.000, la meta aparecía como "cumplida" porque esa acción
-- era 100% manual e independiente del avance real — diseño confuso).
--
-- Reglas nuevas:
--   - La meta pasa a 'cumplida' automáticamente cuando total_ahorrado >=
--     monto_objetivo (dentro del mismo trigger que ya mantiene
--     total_ahorrado — 0008_savings_trigger.sql — para que sea una sola
--     fuente de verdad, nunca el frontend).
--   - Si luego se anula un aporte (o se registra un retiro) y el total baja
--     de monto_objetivo, vuelve automáticamente a 'activa' — salvo que el
--     usuario la haya archivado manualmente (ver abajo), que es una decisión
--     explícita que este trigger no debe revertir.
--   - La acción manual que antes era "marcar como cumplida" ya no existe:
--     se reemplaza por "archivar" (estado 'archivada', ya contemplado en el
--     check constraint original de 08-modelo-datos.md) para una meta que el
--     usuario quiere cerrar/pausar sin que dependa de llegar al monto.
-- ============================================================================

create or replace function public.apply_savings_contribution()
returns trigger as $$
declare
  v_delta numeric(14,2);
  v_total_actual numeric(14,2);
  v_goal_id uuid;
  v_new_total numeric(14,2);
  v_objetivo numeric(14,2);
  v_estado_actual text;
begin
  if TG_OP = 'INSERT' then
    if new.estado = 'activo' then
      v_goal_id := new.savings_goal_id;
      v_delta := case new.tipo when 'aporte' then new.monto else -new.monto end;

      select total_ahorrado into v_total_actual from public.savings_goal where id = v_goal_id;
      if v_total_actual + v_delta < 0 then
        raise exception 'Un retiro no puede dejar el total ahorrado en negativo.';
      end if;

      update public.savings_goal
        set total_ahorrado = total_ahorrado + v_delta,
            updated_at = now()
        where id = v_goal_id;
    end if;
  elsif TG_OP = 'UPDATE' then
    -- Anulación de un aporte/retiro (nunca borrado físico — regla 17 de
    -- CLAUDE.md): revierte su efecto. El caso inverso (reactivar uno
    -- anulado) también se cubre, aunque hoy no hay UI para eso.
    if old.estado = 'activo' and new.estado = 'anulado' then
      v_goal_id := old.savings_goal_id;
      v_delta := case old.tipo when 'aporte' then -old.monto else old.monto end;
      update public.savings_goal
        set total_ahorrado = total_ahorrado + v_delta,
            updated_at = now()
        where id = v_goal_id;
    elsif old.estado = 'anulado' and new.estado = 'activo' then
      v_goal_id := new.savings_goal_id;
      v_delta := case new.tipo when 'aporte' then new.monto else -new.monto end;

      select total_ahorrado into v_total_actual from public.savings_goal where id = v_goal_id;
      if v_total_actual + v_delta < 0 then
        raise exception 'Un retiro no puede dejar el total ahorrado en negativo.';
      end if;

      update public.savings_goal
        set total_ahorrado = total_ahorrado + v_delta,
            updated_at = now()
        where id = v_goal_id;
    end if;
  end if;

  -- Re-evalúa 'cumplida' vs 'activa' en base al total ya actualizado arriba.
  -- Nunca toca una meta 'archivada' — esa es una decisión manual del usuario
  -- que este trigger no revierte.
  if v_goal_id is not null then
    select total_ahorrado, monto_objetivo, estado
      into v_new_total, v_objetivo, v_estado_actual
      from public.savings_goal where id = v_goal_id;

    if v_estado_actual in ('activa', 'cumplida') then
      if v_new_total >= v_objetivo and v_objetivo > 0 then
        update public.savings_goal set estado = 'cumplida' where id = v_goal_id and estado <> 'cumplida';
      else
        update public.savings_goal set estado = 'activa' where id = v_goal_id and estado <> 'activa';
      end if;
    end if;
  end if;

  return new;
end;
$$ language plpgsql security definer set search_path = public;

-- El trigger (0008) ya apunta a esta función — no hace falta recrearlo, solo
-- se reemplazó el cuerpo de apply_savings_contribution().
