-- ============================================================================
-- GRANTs de PostgREST — capa distinta de RLS.
--
-- RLS (0001) decide qué FILAS ve cada usuario; esto decide si el rol
-- `authenticated` puede siquiera tocar la TABLA. Con "Automatically expose
-- new tables" desactivado (decisión registrada en CLAUDE.md), las tablas
-- creadas por SQL en el editor no reciben el grant automático que sí aplica
-- Supabase cuando se usa el Table Editor — de ahí el error
-- "permission denied for table titular" al consultar desde la app, aunque
-- las políticas RLS estén bien escritas.
--
-- Es seguro conceder esto ampliamente a `authenticated`: RLS sigue siendo
-- el control real de qué filas puede leer/escribir cada quien (política
-- "own_by_titular"/"own_by_user" por tabla, ver 0001). `anon` no recibe
-- nada — todo en esta app requiere sesión iniciada.
-- ============================================================================

grant usage on schema public to authenticated;

grant select, insert, update, delete on all tables in schema public
  to authenticated;

grant usage, select on all sequences in schema public to authenticated;

-- Para que las migraciones futuras no tengan que repetir esto: cualquier
-- tabla/secuencia nueva creada por el rol que corre las migraciones hereda
-- el mismo grant automáticamente.
alter default privileges in schema public
  grant select, insert, update, delete on tables to authenticated;
alter default privileges in schema public
  grant usage, select on sequences to authenticated;
