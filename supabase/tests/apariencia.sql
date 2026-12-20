-- ============================================================================
-- Pruebas de 0017_apariencia.sql: CHECKs de las columnas nuevas y RLS de
-- user_settings (un login no ve ni pisa la apariencia de otro).
-- NO correr en producción. Todo dentro de una transacción que se revierte.
-- ============================================================================
begin;

insert into auth.users (id, email, raw_user_meta_data) values
  ('cccccccc-0000-0000-0000-000000000001', 'c@test', '{"nombre":"Apariencia C"}'),
  ('dddddddd-0000-0000-0000-000000000001', 'd@test', '{"nombre":"Apariencia D"}');

set local role authenticated;

do $$
declare
  ok boolean;
  bad text[] := array[
    $q$ update user_settings set font_key = 'comic_sans' $q$,
    $q$ update user_settings set color_primary = '#FFF' $q$,
    $q$ update user_settings set color_primary = 'red;}body{' $q$,
    $q$ update user_settings set color_accent = '#12345g' $q$,
    $q$ update user_settings set logo_data_url = 'data:image/svg+xml;base64,PHN2Zz4=' $q$,
    $q$ update user_settings set logo_data_url = 'data:image/png;base64,AA");}*{x:url("' $q$,
    $q$ update user_settings set logo_data_url = 'data:image/png;base64,' || repeat('A', 280000) $q$,
    $q$ update user_settings set app_name = '' $q$,
    $q$ update user_settings set app_name = ' Con espacios ' $q$,
    $q$ update user_settings set app_name = repeat('x', 31) $q$
  ];
  s text;
begin
  perform set_config('request.jwt.claim.sub', 'cccccccc-0000-0000-0000-000000000001', true);
  insert into user_settings (user_id, font_key, color_primary, color_accent, logo_data_url, app_name)
  values (auth.uid(), 'inter', '#2563eb', '#dbeafe', 'data:image/png;base64,iVBORw0KGgo=', 'Mis Cuentas');

  foreach s in array bad loop
    ok := false;
    begin
      execute s;
    exception when check_violation then ok := true;
    end;
    if not ok then raise exception 'FALLO: el CHECK aceptó: %', s; end if;
  end loop;

  -- NULL = valor por defecto: siempre permitido.
  update user_settings set font_key = null, color_primary = null, color_accent = null,
    logo_data_url = null, app_name = null;
  update user_settings set font_key = 'inter', app_name = 'Mis Cuentas';

  -- RLS: D no ve la fila de C ni puede modificarla.
  perform set_config('request.jwt.claim.sub', 'dddddddd-0000-0000-0000-000000000001', true);
  if exists (select 1 from user_settings where user_id = 'cccccccc-0000-0000-0000-000000000001') then
    raise exception 'FALLO: RLS deja ver la apariencia de otro login';
  end if;
  update user_settings set app_name = 'Hackeado' where user_id = 'cccccccc-0000-0000-0000-000000000001';
  ok := false;
  begin
    insert into user_settings (user_id, app_name) values ('cccccccc-0000-0000-0000-000000000001', 'X');
  exception when others then ok := true;
  end;
  if not ok then raise exception 'FALLO: RLS deja insertar para otro login'; end if;

  perform set_config('request.jwt.claim.sub', 'cccccccc-0000-0000-0000-000000000001', true);
  if (select app_name from user_settings) is distinct from 'Mis Cuentas' then
    raise exception 'FALLO: otro login modificó la apariencia';
  end if;
  raise notice 'OK apariencia (CHECKs + RLS)';
end $$;

rollback;
