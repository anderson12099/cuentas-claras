-- ============================================================================
-- Valores por defecto para el registro rápido de movimientos.
-- Precondición del caso de uso 1 (docs/04-casos-de-uso.md): "al menos una
-- cuenta y una categoría existentes (o valores por defecto ya creados al
-- registrarse)". Sin esto, el formulario de registro rápido no tiene qué
-- ofrecer como cuenta/categoría sugerida.
-- ============================================================================

-- 1) Extiende el trigger de registro: además del Titular (0002), crea una
--    cuenta "Efectivo" para ese titular y un set de categorías básicas para
--    el login (compartidas entre titulares, ver docs/08-modelo-datos.md §3).
create or replace function public.handle_new_user()
returns trigger as $$
declare
  new_titular_id uuid;
begin
  insert into public.titular (user_id, nombre)
  values (
    new.id,
    coalesce(
      nullif(new.raw_user_meta_data->>'nombre', ''),
      split_part(new.email, '@', 1)
    )
  )
  returning id into new_titular_id;

  insert into public.account (titular_id, nombre, tipo, saldo_inicial)
  values (new_titular_id, 'Efectivo', 'efectivo', 0);

  insert into public.category (user_id, nombre, tipo_movimiento)
  values
    (new.id, 'Mercado', 'gasto'),
    (new.id, 'Transporte', 'gasto'),
    (new.id, 'Arriendo', 'gasto'),
    (new.id, 'Servicios', 'gasto'),
    (new.id, 'Salud', 'gasto'),
    (new.id, 'Ocio', 'gasto'),
    (new.id, 'Otros gastos', 'gasto'),
    (new.id, 'Salario', 'ingreso'),
    (new.id, 'Otros ingresos', 'ingreso');

  return new;
end;
$$ language plpgsql security definer set search_path = public;

-- 2) Backfill idempotente para titulares/usuarios que ya existían antes de
--    este cambio (p. ej. la cuenta de prueba usada para validar el login).
insert into public.account (titular_id, nombre, tipo, saldo_inicial)
select t.id, 'Efectivo', 'efectivo', 0
from public.titular t
where not exists (
  select 1 from public.account a where a.titular_id = t.id
);

insert into public.category (user_id, nombre, tipo_movimiento)
select u.id, c.nombre, c.tipo
from auth.users u
cross join (values
  ('Mercado', 'gasto'),
  ('Transporte', 'gasto'),
  ('Arriendo', 'gasto'),
  ('Servicios', 'gasto'),
  ('Salud', 'gasto'),
  ('Ocio', 'gasto'),
  ('Otros gastos', 'gasto'),
  ('Salario', 'ingreso'),
  ('Otros ingresos', 'ingreso')
) as c(nombre, tipo)
where not exists (
  select 1 from public.category cat
  where cat.user_id = u.id and cat.nombre = c.nombre and cat.estado = 'activo'
);
