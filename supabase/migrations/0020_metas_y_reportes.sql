-- ============================================================================
-- 0020 — Metas de ahorro editables, inactivables y anulables, descripción de
-- las deudas y reporte de gastos. Idempotente. Correr después de 0019.
-- ============================================================================

alter table savings_goal drop constraint if exists savings_goal_estado_check;
alter table savings_goal add constraint savings_goal_estado_check
  check (estado in ('activa', 'cumplida', 'archivada', 'anulada'));

-- Misma regla de 0019: sin aportes activos, y lo anulado queda congelado.
-- `activa`/`cumplida` siempre sale del monto (0009), también al editar el
-- objetivo o al reactivar una meta inactiva.
create or replace function public.savings_goal_before_update()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if old.estado = 'anulada' then
    raise exception 'Esta meta está anulada y no se puede modificar.';
  end if;
  if new.estado = 'anulada' then
    if exists (select 1 from savings_contribution where savings_goal_id = new.id and estado = 'activo') then
      raise exception 'No se puede anular: la meta tiene aportes o retiros registrados. Anúlalos primero o inactívala.';
    end if;
  elsif new.estado <> 'archivada' then
    new.estado := case when new.total_ahorrado >= new.monto_objetivo then 'cumplida' else 'activa' end;
  end if;
  return new;
end;
$$;
drop trigger if exists savings_goal_before_update on savings_goal;
create trigger savings_goal_before_update before update on savings_goal
  for each row execute function public.savings_goal_before_update();

drop trigger if exists audit_changes on savings_goal;
create trigger audit_changes after update on savings_goal
  for each row execute function public.audit_row_changes('nombre', 'monto_objetivo', 'fecha_objetivo', 'estado');

-- Descripción opcional de la deuda ("de qué es"), también auditada.
alter table debt add column if not exists descripcion text;
drop trigger if exists audit_changes on debt;
create trigger audit_changes after update on debt
  for each row execute function public.audit_row_changes(
    'acreedor', 'descripcion', 'monto_inicial', 'saldo_pendiente', 'fecha_inicio', 'fecha_vencimiento',
    'cuota_pactada', 'frecuencia', 'estado');

-- Totales por mes, tipo y categoría de los movimientos activos en [p_from, p_to).
-- Devuelve un solo jsonb: no lo corta el tope de filas de la API.
-- security invoker: RLS aísla por login; p_titular_id, por titular.
create or replace function public.expense_report(p_titular_id uuid, p_from date, p_to date)
returns jsonb
language sql
stable
set search_path = public
as $$
  select coalesce(jsonb_agg(to_jsonb(r) order by r.mes), '[]'::jsonb)
  from (
    select to_char(t.fecha, 'YYYY-MM') as mes, t.tipo, t.category_id,
           c.nombre as categoria, sum(t.monto) as total, count(*) as n
    from transaction t
    left join category c on c.id = t.category_id
    where t.titular_id = p_titular_id and t.estado = 'activo'
      and t.tipo in ('gasto', 'ingreso')
      and (p_from is null or t.fecha >= p_from)
      and (p_to is null or t.fecha < p_to)
    group by 1, 2, 3, 4
  ) r
$$;
revoke execute on function public.expense_report(uuid, date, date) from public, anon;
grant execute on function public.expense_report(uuid, date, date) to authenticated;

notify pgrst, 'reload schema';
