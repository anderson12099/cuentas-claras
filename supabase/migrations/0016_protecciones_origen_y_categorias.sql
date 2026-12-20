-- ============================================================================
-- Protecciones en la base (no solo en las actions) — revisión de seguridad de
-- 0012-0015, pedida por el coordinador (2026-12-19).
--
-- 1. Movimientos generados (`transaction.origen_id` no nulo, 0014): solo los
--    mantiene el trigger de su registro de origen (R2.12). Un UPDATE o DELETE
--    directo desde la API se rechaza, igual que crear un movimiento "falso"
--    con origen o enlazar uno manual a un origen. Se distingue por
--    pg_trigger_depth(): el trigger de origen escribe en `transaction` con
--    profundidad >= 2; un statement del cliente llega con profundidad 1.
-- 2. Categorías del sistema (`category.sistema`, 0014: "Moto", "Pago de
--    deudas", "Ahorro"): no se renombran, archivan, borran ni pierden la
--    marca de sistema. SÍ se puede cambiar su grupo de presupuesto: R7.3 y
--    R2.8 exigen poder clasificarlas ("Moto" y "Pago de deudas" nacen sin
--    grupo y no suman al presupuesto hasta que el usuario las clasifique).
-- Idempotente: se puede correr dos veces sin error.
-- ============================================================================

-- ------------------------------------------------- 1. movimientos generados
create or replace function public.protect_generated_transaction()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if pg_trigger_depth() > 1 then
    return coalesce(new, old); -- escrito por el trigger de su origen
  end if;

  if TG_OP = 'INSERT' then
    if new.origen_id is not null or new.origen_tipo is not null then
      raise exception 'Un movimiento con origen solo lo crea su registro de origen.';
    end if;
  elsif TG_OP = 'UPDATE' then
    if old.origen_id is not null then
      raise exception 'Este movimiento se generó desde Deudas, Moto, Préstamos o Ahorros: edítalo o anúlalo allí.';
    end if;
    if new.origen_id is not null or new.origen_tipo is not null then
      raise exception 'Un movimiento manual no se puede enlazar a un registro de origen.';
    end if;
  elsif TG_OP = 'DELETE' then
    if old.origen_id is not null then
      raise exception 'Este movimiento se generó desde Deudas, Moto, Préstamos o Ahorros: anúlalo allí.';
    end if;
  end if;
  return coalesce(new, old);
end;
$$;

drop trigger if exists protect_generated_transaction on transaction;
create trigger protect_generated_transaction
  before insert or update or delete on transaction
  for each row execute function public.protect_generated_transaction();

-- ------------------------------------------------- 2. categorías del sistema
create or replace function public.protect_system_category()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if TG_OP = 'DELETE' then
    if old.sistema then
      raise exception 'Las categorías del sistema no se pueden borrar.';
    end if;
    return old;
  end if;

  if old.sistema and (
       new.nombre is distinct from old.nombre
    or new.estado is distinct from old.estado
    or new.user_id is distinct from old.user_id
    or new.tipo_movimiento is distinct from old.tipo_movimiento
    or not new.sistema
  ) then
    raise exception 'Las categorías del sistema solo permiten cambiar su grupo de presupuesto.';
  end if;
  return new;
end;
$$;

drop trigger if exists protect_system_category on category;
create trigger protect_system_category
  before update or delete on category
  for each row execute function public.protect_system_category();
