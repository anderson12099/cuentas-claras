-- ============================================================================
-- Pruebas de 0012-0016 (docs/05-requisitos-funcionales.md R2-R9, QA1-QA26).
--
-- NO correr en Supabase de producción: crea usuarios y datos de prueba.
-- Se corre en un Postgres desechable con un stub mínimo de Supabase (schema
-- auth con auth.users y auth.uid() leyendo el setting request.jwt.claim.sub,
-- roles anon/authenticated), después de aplicar 0001..0016 en orden.
-- Cada bloque DO hace RAISE si una aserción falla (psql con ON_ERROR_STOP=1).
-- Las pruebas corren como rol `authenticated` (con RLS), salvo la de
-- migración/backfill, que necesita superusuario.
-- ============================================================================

-- ---------------------------------------------------------------- utilidades
create schema tst;
grant usage on schema tst to authenticated;

create function tst.eq(a anycompatible, b anycompatible, msg text) returns void
language plpgsql as $$
begin
  if a is distinct from b then
    raise exception 'FALLO [%]: esperado %, obtenido %', msg, b, a;
  end if;
end $$;

-- Ejecuta sql y exige que falle con un mensaje que contenga `patron`.
create function tst.raises(sql text, patron text, msg text) returns void
language plpgsql as $$
begin
  begin
    execute sql;
  exception when others then
    if position(patron in sqlerrm) = 0 then
      raise exception 'FALLO [%]: error inesperado: %', msg, sqlerrm;
    end if;
    return;
  end;
  raise exception 'FALLO [%]: se esperaba un error que contuviera "%"', msg, patron;
end $$;

create function tst.tid(p_nombre text) returns uuid
language sql security definer as $$
  select id from public.titular where nombre = p_nombre
    and user_id = 'aaaaaaaa-0000-0000-0000-000000000001' limit 1
$$;

-- Moto con los datos reales sembrados en 0007.
create function tst.new_moto(p_titular uuid) returns uuid
language sql as $$
  insert into public.motorcycle (titular_id, nombre, saldo_financiacion, cuota_pactada,
    numero_total_cuotas, cuotas_restantes, tasa_interes_mensual, fecha_inicio)
  values (p_titular, 'Moto prueba', 2776356.45, 225000, 50, 14, 1.99, '2024-11-01')
  returning id
$$;

-- Movimiento generado (activo o no) a partir de un registro de origen.
create function tst.gen(p_tipo text, p_id uuid) returns public.transaction
language sql as $$
  select * from public.transaction where origen_tipo = p_tipo and origen_id = p_id
$$;

grant execute on all functions in schema tst to authenticated;

-- ------------------------------------------------------------------- datos
-- Login A = Anderson (+ Alejandra y titulares auxiliares). Login B = otro.
insert into auth.users (id, email, raw_user_meta_data) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'a@test', '{"nombre":"Jhon andersor"}'),
  ('bbbbbbbb-0000-0000-0000-000000000001', 'b@test', '{"nombre":"Intruso"}');
insert into titular (user_id, nombre) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'Alejandra'),
  ('aaaaaaaa-0000-0000-0000-000000000001', 'Deudora13'),
  ('aaaaaaaa-0000-0000-0000-000000000001', 'Acreedor13');
insert into account (titular_id, nombre, tipo)
  select id, 'Efectivo', 'efectivo' from titular
  where nombre in ('Alejandra', 'Deudora13', 'Acreedor13')
    and user_id = 'aaaaaaaa-0000-0000-0000-000000000001';

set role authenticated;
select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-000000000001', false);

-- ------------------------------------------------------- QA1: cuota de moto
do $$
declare m uuid := tst.new_moto(tst.tid('Alejandra')); p motorcycle_payment; mo motorcycle; t transaction;
begin
  p := register_motorcycle_payment(m, 'cuota', 225000, '2026-12-10');
  perform tst.eq(p.interes_periodo, 55249.49::numeric, 'QA1 interés');
  perform tst.eq(p.capital_periodo, 169750.51::numeric, 'QA1 capital');
  select * into mo from motorcycle where id = m;
  perform tst.eq(mo.saldo_financiacion, 2606605.94::numeric, 'QA1 saldo');
  perform tst.eq(mo.cuotas_restantes, 13, 'QA1 cuotas');
  t := tst.gen('motorcycle_payment', p.id);
  perform tst.eq(t.monto, 225000::numeric, 'QA1 movimiento monto');
  perform tst.eq(t.titular_id, tst.tid('Alejandra'), 'QA1 movimiento en Alejandra');
  perform tst.eq(t.tipo, 'gasto', 'QA1 tipo gasto');
  perform tst.eq((select nombre from category where id = t.category_id), 'Pago de deudas', 'QA1 categoría');
  perform tst.eq((select count(*) from transaction where origen_id = p.id), 1::bigint, 'QA1 una sola fila');

  -- QA7: deshacer el único pago restaura 14 cuotas (no 50) y anula el movimiento
  perform undo_motorcycle_payment(p.id);
  select * into mo from motorcycle where id = m;
  perform tst.eq(mo.saldo_financiacion, 2776356.45::numeric, 'QA7 saldo');
  perform tst.eq(mo.cuotas_restantes, 14, 'QA7 cuotas');
  perform tst.eq((tst.gen('motorcycle_payment', p.id)).estado, 'anulado', 'QA7 movimiento anulado');
  raise notice 'OK QA1 + QA7';
end $$;

-- ------------------------------------------- QA5/QA6: abono a capital y plazo
do $$
declare m uuid := tst.new_moto(tst.tid('Alejandra')); pv record; mo motorcycle;
begin
  -- QA6: un abono pequeño nunca sube el plazo (la fórmula da 15 > 14)
  perform register_motorcycle_payment(m, 'abono_capital', 10000, '2026-12-01');
  select * into mo from motorcycle where id = m;
  perform tst.eq(mo.saldo_financiacion, 2766356.45::numeric, 'QA6 saldo');
  perform tst.eq(mo.cuotas_restantes, 14, 'QA6 cuotas no suben');

  m := tst.new_moto(tst.tid('Alejandra'));
  -- QA5: vista previa = mismo cálculo, sin escribir nada
  select * into pv from preview_motorcycle_payment(m, 'abono_capital', 500000, '2026-12-01');
  perform tst.eq(pv.saldo_despues, 2276356.45::numeric, 'QA5 preview saldo');
  perform tst.eq(pv.cuotas_restantes_despues, 12, 'QA5 preview cuotas');
  perform tst.eq((select count(*) from motorcycle_payment where motorcycle_id = m), 0::bigint, 'QA5 preview no escribe');
  perform register_motorcycle_payment(m, 'abono_capital', 500000, '2026-12-01');
  select * into mo from motorcycle where id = m;
  perform tst.eq(mo.saldo_financiacion, 2276356.45::numeric, 'QA5 saldo');
  perform tst.eq(mo.cuotas_restantes, 12, 'QA5 cuotas');
  perform tst.eq(mo.cuota_pactada, 225000::numeric, 'QA5 cuota no cambia');
  raise notice 'OK QA5 + QA6';

  -- 0018 (H7): saldo 2.276.356,45 -> ni un peso más de lo que falta
  perform tst.raises(format('select register_motorcycle_payment(%L, %L, 50000000, current_date)', m, 'abono_capital'), 'supera lo que falta por pagar', 'H7 abono excesivo');
  perform tst.raises(format('select register_motorcycle_payment(%L, %L, 50000000, current_date)', m, 'cuota'), 'supera lo que falta por pagar', 'H7 cuota excesiva');
  select * into pv from preview_motorcycle_payment(m, 'abono_capital', 2276357, current_date);
  perform tst.eq(pv.saldo_despues, 0::numeric, 'H7 saldar con pesos enteros');
  raise notice 'OK H7';
end $$;

-- -------------------------------------- QA26: dos abonos parciales en un mes
do $$
declare m uuid := tst.new_moto(tst.tid('Alejandra')); p1 motorcycle_payment; p2 motorcycle_payment; mo motorcycle;
begin
  p1 := register_motorcycle_payment(m, 'abono_parcial', 112500, '2026-12-05');
  perform tst.eq(p1.interes_periodo, 55249.49::numeric, 'QA26 interés en el primer abono');
  perform tst.eq((select cuotas_restantes from motorcycle where id = m), 14, 'QA26 cuota aún incompleta');
  p2 := register_motorcycle_payment(m, 'abono_parcial', 112500, '2026-12-20');
  perform tst.eq(p2.interes_periodo, 0::numeric, 'QA26 sin segundo interés');
  select * into mo from motorcycle where id = m;
  perform tst.eq(mo.cuotas_restantes, 13, 'QA26 cuota completa');
  perform tst.eq(mo.saldo_financiacion, 2606605.94::numeric, 'QA26 saldo igual a QA1');
  perform tst.eq((select count(*) from transaction where origen_id in (p1.id, p2.id) and estado = 'activo'), 2::bigint, 'QA26 dos movimientos');
  -- deshacer el segundo devuelve la cuota pendiente
  perform undo_motorcycle_payment(p2.id);
  perform tst.eq((select cuotas_restantes from motorcycle where id = m), 14, 'QA26 deshacer parcial');
  raise notice 'OK QA26';
end $$;

-- ----------------------------- QA8/QA9: editar solo el último pago de moto
do $$
declare m uuid := tst.new_moto(tst.tid('Alejandra')); p motorcycle_payment; p2 motorcycle_payment; mo motorcycle;
begin
  p := register_motorcycle_payment(m, 'cuota', 225000, '2026-11-10');
  perform edit_motorcycle_payment(p.id, 'cuota', 250000, '2026-11-10');
  select * into p from motorcycle_payment where id = p.id;
  perform tst.eq(p.interes_periodo, 55249.49::numeric, 'QA8 interés');
  perform tst.eq(p.capital_periodo, 194750.51::numeric, 'QA8 capital');
  select * into mo from motorcycle where id = m;
  perform tst.eq(mo.saldo_financiacion, 2581605.94::numeric, 'QA8 saldo');
  perform tst.eq(mo.cuotas_restantes, 13, 'QA8 cuotas');
  perform tst.eq((tst.gen('motorcycle_payment', p.id)).monto, 250000::numeric, 'QA8 movimiento');
  perform tst.eq((select count(*) from audit_log where entidad_id = p.id and campo = 'monto'
                  and valor_anterior = '225000.00' and valor_nuevo = '250000.00'), 1::bigint, 'QA8 audit');
  -- QA9: con un pago posterior, el primero ya no se puede editar
  p2 := register_motorcycle_payment(m, 'cuota', 225000, '2026-12-10');
  perform tst.raises(format('select edit_motorcycle_payment(%L, %L, 200000, %L)', p.id, 'cuota', '2026-11-10'),
                     'Solo se puede editar el último pago', 'QA9');
  -- fecha anterior al pago previo: rechazada
  perform tst.raises(format('select edit_motorcycle_payment(%L, %L, 225000, %L)', p2.id, 'cuota', '2026-10-01'),
                     'anterior', 'R6.4 fecha');
  raise notice 'OK QA8 + QA9';
end $$;

-- ------------------------------------------- QA10: reclasificar pago -> gasto
do $$
declare m uuid := tst.new_moto(tst.tid('Alejandra')); p motorcycle_payment; e uuid; mo motorcycle;
begin
  p := register_motorcycle_payment(m, 'cuota', 225000, '2026-12-10');
  e := reclassify_motorcycle_payment(p.id, 'otro');
  select * into mo from motorcycle where id = m;
  perform tst.eq(mo.saldo_financiacion, 2776356.45::numeric, 'QA10 saldo');
  perform tst.eq(mo.cuotas_restantes, 14, 'QA10 cuotas');
  perform tst.eq((select estado from motorcycle_payment where id = p.id), 'anulado', 'QA10 pago anulado');
  perform tst.eq((tst.gen('motorcycle_expense', e)).monto, 225000::numeric, 'QA10 gasto con movimiento');
  perform tst.eq((select coalesce(sum(monto), 0) from transaction
                  where origen_id in (p.id, e) and estado = 'activo'), 225000::numeric, 'QA10 gasto del mes igual');
  perform tst.eq((select count(*) from audit_log where entidad_id = p.id and campo = 'reclasificado_como'
                  and valor_nuevo = e::text), 1::bigint, 'QA10 audit enlaza');
  raise notice 'OK QA10';
end $$;

-- ------------------------------------- QA2/3/4: gasto de moto y su movimiento
do $$
declare m uuid := tst.new_moto(tst.tid('Alejandra')); e uuid; t transaction;
begin
  insert into motorcycle_expense (motorcycle_id, categoria, monto, fecha)
    values (m, 'soat', 500000, '2026-12-03') returning id into e;
  t := tst.gen('motorcycle_expense', e);
  perform tst.eq(t.monto, 500000::numeric, 'QA2 movimiento');
  perform tst.eq((select nombre from category where id = t.category_id), 'Moto', 'QA2 categoría');
  perform tst.eq(t.descripcion, 'Moto · SOAT', 'QA2 descripción');
  perform tst.eq((select saldo_financiacion from motorcycle where id = m), 2776356.45::numeric, 'QA2 saldo intacto');
  update motorcycle_expense set monto = 450000 where id = e;
  perform tst.eq((tst.gen('motorcycle_expense', e)).monto, 450000::numeric, 'QA4 movimiento editado');
  perform tst.eq((select count(*) from audit_log where entidad_id = e and campo = 'monto'), 1::bigint, 'QA4 audit');
  update motorcycle_expense set estado = 'anulado' where id = e;
  perform tst.eq((tst.gen('motorcycle_expense', e)).estado, 'anulado', 'QA3 anulado');
  raise notice 'OK QA2 + QA3 + QA4';
end $$;

-- ------------------------------------------------- QA14: moto solo de gastos
do $$
declare m uuid; e uuid;
begin
  insert into motorcycle (titular_id, nombre, fecha_inicio)
    values (tst.tid('Jhon andersor'), 'Moto Anderson', '2025-01-01') returning id into m;
  perform tst.raises(format('select register_motorcycle_payment(%L, %L, 1000, %L)', m, 'cuota', '2026-12-01'),
                     'no tiene crédito', 'QA14 sin pagos');
  perform tst.raises(format($q$insert into motorcycle (titular_id, nombre, fecha_inicio, cuota_pactada)
                     values (%L, 'x', '2025-01-01', 225000)$q$, tst.tid('Jhon andersor')),
                     'motorcycle_credito_completo', 'QA14 crédito parcial rechazado');
  insert into motorcycle_expense (motorcycle_id, categoria, monto, fecha)
    values (m, 'mantenimiento', 80000, '2026-12-03') returning id into e;
  perform tst.eq((tst.gen('motorcycle_expense', e)).titular_id, tst.tid('Jhon andersor'), 'QA14/QA19 gasto en Anderson');
  perform tst.eq((select deuda_moto from titular_dashboard where titular_id = tst.tid('Jhon andersor')), 0::numeric, 'QA14 no suma deuda');
  raise notice 'OK QA14';
end $$;

-- --------------------------------------- QA11: abono a deuda, edición, tope
do $$
declare d uuid; p uuid;
begin
  insert into debt (titular_id, acreedor, monto_inicial, saldo_pendiente, fecha_inicio)
    values (tst.tid('Alejandra'), 'Banco X', 1000000, 1000000, '2026-01-01') returning id into d;
  insert into debt_payment (debt_id, monto, fecha) values (d, 200000, '2026-12-01') returning id into p;
  perform tst.eq((select saldo_pendiente from debt where id = d), 800000::numeric, 'QA11 saldo 1');
  perform tst.eq((tst.gen('debt_payment', p)).monto, 200000::numeric, 'QA11 movimiento');
  update debt_payment set monto = 250000 where id = p;
  perform tst.eq((select saldo_pendiente from debt where id = d), 750000::numeric, 'QA11 saldo editado');
  perform tst.eq((tst.gen('debt_payment', p)).monto, 250000::numeric, 'QA11 movimiento editado');
  perform tst.eq((select count(*) from audit_log where entidad_id = p and campo = 'monto'), 1::bigint, 'QA11 audit');
  perform tst.raises(format('update debt_payment set monto = 1200000 where id = %L', p),
                     'El abono supera el saldo pendiente ($1.000.000)', 'QA11 tope');
  perform tst.eq((select saldo_pendiente from debt where id = d), 750000::numeric, 'QA11 saldo intacto');
  perform tst.raises(format($q$insert into debt_payment (debt_id, monto, fecha) values (%L, 750001, '2026-12-02')$q$, d),
                     'supera el saldo', 'R5.4 abono nuevo');
  -- la edición del saldo manual de la deuda deja rastro (trigger, no la app)
  update debt set acreedor = 'Banco Y' where id = d;
  perform tst.eq((select count(*) from audit_log where entidad_id = d and campo = 'acreedor'), 1::bigint, 'debt audit');
  -- el ajuste automático de saldo por un abono no ensucia el historial
  perform tst.eq((select count(*) from audit_log where entidad_id = d and campo = 'saldo_pendiente'), 0::bigint, 'debt sin ruido');
  raise notice 'OK QA11';
end $$;

-- ------------------------------------------------------ QA12: ahorro editado
do $$
declare g uuid; c uuid;
begin
  insert into savings_goal (titular_id, nombre, monto_objetivo)
    values (tst.tid('Alejandra'), 'Meta', 5000000) returning id into g;
  insert into savings_contribution (savings_goal_id, tipo, monto, fecha) values (g, 'aporte', 300000, '2026-11-01');
  insert into savings_contribution (savings_goal_id, tipo, monto, fecha)
    values (g, 'aporte', 100000, '2026-12-01') returning id into c;
  perform tst.eq((select total_ahorrado from savings_goal where id = g), 400000::numeric, 'QA12 total');
  perform tst.eq((tst.gen('savings_contribution', c)).monto, 100000::numeric, 'QA12 movimiento');
  perform tst.eq((select nombre from category where id = (tst.gen('savings_contribution', c)).category_id), 'Ahorro', 'QA12 categoría');
  perform tst.eq((select grupo_presupuesto from category where id = (tst.gen('savings_contribution', c)).category_id), 'futuro', 'QA12 grupo futuro');
  update savings_contribution set tipo = 'retiro' where id = c;
  perform tst.eq((select total_ahorrado from savings_goal where id = g), 200000::numeric, 'QA12 total tras editar');
  perform tst.eq((tst.gen('savings_contribution', c)).estado, 'anulado', 'QA12 movimiento anulado');
  perform tst.raises(format('update savings_contribution set monto = 900000 where id = %L', c),
                     'negativo', 'QA12 retiro no deja negativo');
  -- un retiro nuevo no crea movimiento
  insert into savings_contribution (savings_goal_id, tipo, monto, fecha)
    values (g, 'retiro', 1000, '2026-12-02') returning id into c;
  perform tst.eq((select count(*) from transaction where origen_id = c), 0::bigint, 'R2.10 retiro sin movimiento');
  raise notice 'OK QA12';
end $$;

-- ------------------------------------- QA20-22: préstamo a titular (GPS)
do $$
declare l uuid; p uuid; lo loan;
begin
  insert into loan (titular_id, direccion, persona_entidad, deudor_titular_id, concepto, monto, fecha,
                    cuota_sugerida, frecuencia)
    values (tst.tid('Jhon andersor'), 'otorgado', 'Alejandra', tst.tid('Alejandra'), 'GPS', 200000,
            '2026-12-01', 50000, 'quincenal') returning id into l;
  select * into lo from loan where id = l;
  perform tst.eq(lo.saldo_pendiente, 200000::numeric, 'QA20 saldo inicial');
  perform tst.eq((select count(*) from transaction where origen_tipo = 'loan_payment'
                  and origen_id in (select id from loan_payment where loan_id = l)), 0::bigint, 'QA20 sin movimientos');
  insert into loan_payment (loan_id, monto, fecha) values (l, 70000, '2026-12-05') returning id into p;
  perform tst.eq((select saldo_pendiente from loan where id = l), 130000::numeric, 'QA21 saldo');
  perform tst.eq((tst.gen('loan_payment', p)).titular_id, tst.tid('Alejandra'), 'QA21 movimiento en la deudora');
  perform tst.eq((tst.gen('loan_payment', p)).descripcion, 'Préstamo · GPS', 'QA21 descripción');
  perform tst.eq((select count(*) from transaction where titular_id = tst.tid('Jhon andersor') and tipo = 'ingreso'),
                 0::bigint, 'QA21 Anderson sin ingreso');
  perform tst.raises(format($q$insert into loan_payment (loan_id, monto, fecha) values (%L, 150000, '2026-12-06')$q$, l),
                     'El abono supera el saldo pendiente ($130.000)', 'QA22 tope');
  insert into loan_payment (loan_id, monto, fecha) values (l, 130000, '2026-12-06');
  select * into lo from loan where id = l;
  perform tst.eq(lo.saldo_pendiente, 0::numeric, 'QA22 saldo 0');
  perform tst.eq(lo.estado, 'pagado', 'QA22 pagado');
  -- editar un abono recalcula el saldo y reabre el préstamo
  update loan_payment set monto = 60000 where id = p;
  select * into lo from loan where id = l;
  perform tst.eq(lo.saldo_pendiente, 10000::numeric, 'R6.2 préstamo editado');
  perform tst.eq(lo.estado, 'activo', 'R6.2 reabierto');
  perform tst.eq((tst.gen('loan_payment', p)).monto, 60000::numeric, 'R6.2 movimiento editado');
  -- no se puede cambiar el deudor con abonos activos
  perform tst.raises(format('update loan set deudor_titular_id = null where id = %L', l), 'deudor', 'R4b deudor fijo');
  -- el saldo no se puede escribir a mano
  update loan set saldo_pendiente = 999 where id = l;
  perform tst.eq((select saldo_pendiente from loan where id = l), 10000::numeric, 'saldo protegido');
  raise notice 'OK QA20 + QA21 + QA22';
end $$;

-- ------------------------------------------- QA23: préstamo a no titular
do $$
declare l uuid; p uuid;
begin
  insert into loan (titular_id, direccion, persona_entidad, monto, fecha)
    values (tst.tid('Jhon andersor'), 'otorgado', 'Carlos', 300000, '2026-12-01') returning id into l;
  insert into loan_payment (loan_id, monto, fecha) values (l, 100000, '2026-12-02') returning id into p;
  perform tst.eq((select saldo_pendiente from loan where id = l), 200000::numeric, 'QA23 saldo');
  perform tst.eq((select count(*) from transaction where origen_id = p), 0::bigint, 'QA23 sin movimiento');
  raise notice 'OK QA23';
end $$;

-- ------------------------------------- H18 (0019): anular deuda, préstamo, moto
do $$
declare d uuid; l uuid; m uuid; p uuid; a0 numeric; b0 numeric;
begin
  select deuda_pendiente, por_cobrar into a0, b0 from titular_dashboard where titular_id = tst.tid('Jhon andersor');

  insert into debt (titular_id, acreedor, monto_inicial, saldo_pendiente, fecha_inicio)
    values (tst.tid('Jhon andersor'), 'Error', 300000, 300000, '2026-12-01') returning id into d;
  insert into debt_payment (debt_id, monto, fecha) values (d, 100000, '2026-12-02') returning id into p;
  perform tst.raises(format('update debt set estado = %L where id = %L', 'anulada', d), 'No se puede anular', 'H18 deuda con abono');
  update debt_payment set estado = 'anulado' where id = p;
  update debt set estado = 'anulada' where id = d;
  perform tst.raises(format('insert into debt_payment (debt_id, monto, fecha) values (%L, 1000, current_date)', d), 'está anulado', 'H18 abono a deuda anulada');
  perform tst.raises(format('update debt set estado = %L where id = %L', 'activa', d), 'está anulado', 'H18 no se reactiva');
  perform tst.eq((select count(*) from audit_log where entidad_id = d and campo = 'estado'), 1::bigint, 'H18 auditoría deuda');

  insert into loan (titular_id, direccion, persona_entidad, monto, fecha, tipo_interes, valor_interes)
    values (tst.tid('Jhon andersor'), 'otorgado', 'Error', 200000, '2026-12-01', 'monto_fijo', 20000) returning id into l;
  insert into loan_payment (loan_id, monto, fecha) values (l, 50000, '2026-12-02') returning id into p;
  perform tst.raises(format('update loan set estado = %L where id = %L', 'anulado', l), 'No se puede anular', 'H18 préstamo con abono');
  update loan_payment set estado = 'anulado' where id = p;
  update loan set estado = 'anulado' where id = l;
  perform tst.eq((select estado from loan where id = l), 'anulado', 'H18 préstamo anulado con cargo de interés');
  perform tst.raises(format('insert into loan_payment (loan_id, monto, fecha) values (%L, 1000, current_date)', l), 'está anulado', 'H18 abono a préstamo anulado');
  perform tst.eq((select count(*) from audit_log where entidad_id = l and campo = 'estado'), 1::bigint, 'H18 auditoría préstamo');

  perform tst.eq((select deuda_pendiente from titular_dashboard where titular_id = tst.tid('Jhon andersor')), a0, 'H18 deuda pendiente');
  perform tst.eq((select por_cobrar from titular_dashboard where titular_id = tst.tid('Jhon andersor')), b0, 'H18 por cobrar');

  m := tst.new_moto(tst.tid('Alejandra'));
  insert into motorcycle_expense (motorcycle_id, categoria, monto, fecha) values (m, 'soat', 1000, '2026-12-02') returning id into p;
  perform tst.raises(format('update motorcycle set estado = %L where id = %L', 'anulada', m), 'No se puede anular', 'H18 moto con gasto');
  update motorcycle_expense set estado = 'anulado' where id = p;
  update motorcycle set estado = 'anulada' where id = m;
  perform tst.raises(format('insert into motorcycle_expense (motorcycle_id, categoria, monto, fecha) values (%L, %L, 1000, current_date)', m, 'soat'), 'está anulada', 'H18 gasto a moto anulada');
  perform tst.raises(format('select register_motorcycle_payment(%L, %L, 225000, current_date)', m, 'cuota'), 'está anulado', 'H18 pago a moto anulada');
  raise notice 'OK H18';
end $$;

-- ------------------------------ 0020: metas de ahorro, deudas y reporte
do $$
declare g uuid; p uuid; d uuid; tid uuid := tst.tid('Acreedor13'); r jsonb; acc uuid;
begin
  insert into savings_goal (titular_id, nombre, monto_objetivo) values (tid, 'Viaje', 100000) returning id into g;
  insert into savings_contribution (savings_goal_id, tipo, monto, fecha) values (g, 'aporte', 60000, '2031-01-10') returning id into p;
  perform tst.raises(format('update savings_goal set estado = %L where id = %L', 'anulada', g), 'No se puede anular', '0020 meta con aportes');
  update savings_goal set monto_objetivo = 50000 where id = g;
  perform tst.eq((select estado from savings_goal where id = g), 'cumplida', '0020 bajar objetivo cumple');
  update savings_goal set monto_objetivo = 80000 where id = g;
  perform tst.eq((select estado from savings_goal where id = g), 'activa', '0020 subir objetivo reabre');
  update savings_goal set estado = 'archivada' where id = g;
  update savings_contribution set monto = 90000 where id = p;
  perform tst.eq((select estado from savings_goal where id = g), 'archivada', '0020 editar aporte no reactiva');
  update savings_goal set estado = 'activa' where id = g;
  perform tst.eq((select estado from savings_goal where id = g), 'cumplida', '0020 reactivar recalcula');
  perform tst.eq((select count(*) from audit_log where entidad_id = g and campo = 'monto_objetivo'), 2::bigint, '0020 auditoría');

  -- reporte: el aporte entra una vez como gasto; ingresos aparte; anulados y otros meses fuera
  select id into acc from account where titular_id = tid limit 1;
  insert into transaction (titular_id, account_id, tipo, monto, fecha) values
    (tid, acc, 'gasto', 10000, '2031-01-31'), (tid, acc, 'gasto', 5000, '2031-02-01'), (tid, acc, 'ingreso', 70000, '2031-01-05');
  insert into transaction (titular_id, account_id, tipo, monto, fecha) values (tid, acc, 'gasto', 999, '2031-01-15');
  update transaction set estado = 'anulado' where titular_id = tid and monto = 999;
  r := expense_report(tid, '2031-01-01', '2031-02-01');
  perform tst.eq((select sum((x->>'total')::numeric) from jsonb_array_elements(r) x where x->>'tipo' = 'gasto'), 100000::numeric, '0020 gasto de enero');
  perform tst.eq((select sum((x->>'total')::numeric) from jsonb_array_elements(r) x where x->>'tipo' = 'ingreso'), 70000::numeric, '0020 ingreso de enero');
  perform tst.eq((select x->>'categoria' from jsonb_array_elements(r) x where (x->>'total')::numeric = 90000), 'Ahorro', '0020 categoría');
  perform set_config('request.jwt.claim.sub', 'bbbbbbbb-0000-0000-0000-000000000001', true);
  perform tst.eq(expense_report(tid, null, null), '[]'::jsonb, '0020 otro login no ve nada');
  perform set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-000000000001', true);

  update savings_contribution set estado = 'anulado' where id = p;
  update savings_goal set estado = 'anulada' where id = g;
  perform tst.raises(format('insert into savings_contribution (savings_goal_id, tipo, monto, fecha) values (%L, %L, 1, %L)', g, 'aporte', '2031-01-01'), 'está anulada', '0020 aporte a meta anulada');

  insert into debt (titular_id, acreedor, monto_inicial, saldo_pendiente, fecha_inicio)
    values (tid, 'Banco', 1000, 1000, '2031-01-01') returning id into d;
  update debt set descripcion = 'Celular' where id = d;
  perform tst.eq((select valor_nuevo from audit_log where entidad_id = d and campo = 'descripcion'), 'Celular', '0020 descripción auditada');
  update debt set estado = 'anulada' where id = d;
  raise notice 'OK 0020';
end $$;

-- ------------------------------------------- 0021: compras con tarjeta
do $$
declare tid uuid := tst.tid('Acreedor13'); ale uuid := tst.tid('Alejandra'); d uuid; n uuid; p1 uuid; p2 uuid;
  c1 uuid; c2 uuid; c3 uuid; l uuid; cat uuid; g0 numeric;
begin
  insert into debt (titular_id, acreedor, monto_inicial, saldo_pendiente, fecha_inicio, es_tarjeta)
    values (tid, 'Tarjeta Prueba', 490000, 490000, '2032-01-01', true) returning id into d;
  insert into debt (titular_id, acreedor, monto_inicial, saldo_pendiente, fecha_inicio)
    values (tid, 'Normal', 1000, 1000, '2032-01-01') returning id into n;
  perform tst.raises(format('select register_debt_purchase(%L, 100, %L)', n, '2032-01-02'), 'Solo las tarjetas', '0021 deuda normal');
  perform tst.raises(format('insert into debt (titular_id, acreedor, monto_inicial, fecha_inicio) values (%L, %L, 0, %L)', tid, 'x', '2032-01-01'), 'monto_inicial', '0021 deuda normal en 0');
  update debt set estado = 'anulada' where id = n;

  -- sin compras, el abono cuenta completo (como antes)
  insert into debt_payment (debt_id, monto, fecha) values (d, 250000, '2032-01-10') returning id into p1;
  perform tst.eq((tst.gen('debt_payment', p1)).monto, 250000::numeric, '0021 abono sin compras');

  -- compra propia: sube la deuda y no descuenta del ingreso (0022)
  select id into cat from category where nombre = 'Mercado' limit 1;
  c1 := register_debt_purchase(d, 300000, '2032-02-01', 'Homecenter', cat, 2);
  perform tst.eq((select saldo_pendiente from debt where id = d), 540000::numeric, '0021 compra sube saldo');
  perform tst.eq((tst.gen('debt_purchase', c1)).id, null::uuid, '0022 compra no es movimiento');
  perform tst.eq((tst.gen('debt_payment', p1)).monto, 250000::numeric, '0021 abono viejo intacto');

  -- compra para otra persona: préstamo, no gasto
  c2 := register_debt_purchase(d, 200000, '2032-02-02', 'GPS', null, 1, null, ale);
  select loan_id into l from debt_purchase where id = c2;
  perform tst.eq((select saldo_pendiente from debt where id = d), 740000::numeric, '0021 compra ajena sube saldo');
  perform tst.eq((select saldo_pendiente from loan where id = l), 200000::numeric, '0021 crea préstamo');
  perform tst.eq((tst.gen('debt_purchase', c2)).id, null::uuid, '0021 compra ajena no es gasto');
  perform tst.raises(format('select register_debt_purchase(%L, 1, %L, null, null, 1, %L)', d, '2032-02-02', l), 'uq_debt_purchase_loan', '0021 préstamo ya enlazado');

  -- abono: se descuenta completo del ingreso
  insert into debt_payment (debt_id, monto, fecha) values (d, 300000, '2032-02-10') returning id into p2;
  perform tst.eq((tst.gen('debt_payment', p2)).monto, 300000::numeric, '0022 abono completo');
  insert into debt_payment (debt_id, monto, fecha) values (d, 440000, '2032-03-10');
  perform tst.eq((select saldo_pendiente from debt where id = d), 0::numeric, '0021 tarjeta al día');
  select sum(monto) into g0 from transaction where titular_id = tid and estado = 'activo' and fecha >= '2032-01-01';
  perform tst.eq(g0, 990000::numeric, '0022 se descuenta exactamente lo abonado, sin doble conteo');
  perform tst.raises(format('update debt_purchase set estado = %L where id = %L', 'anulado', c1), 'Ya abonaste', '0021 anular compra pagada');
  perform tst.raises(format('update debt set es_tarjeta = false where id = %L', d), 'tiene compras', '0021 desmarcar');

  -- editar la compra ajena mueve su préstamo; anular el préstamo la suelta
  update debt_purchase set monto = 210000 where id = c2;
  perform tst.eq((select saldo_pendiente from loan where id = l), 210000::numeric, '0021 préstamo sigue a la compra');
  perform tst.eq((select valor_nuevo from audit_log where entidad_id = c2 and campo = 'monto'), '210000.00', '0021 auditoría');
  update loan set estado = 'anulado' where id = l;
  perform tst.eq((select loan_id from debt_purchase where id = c2), null::uuid, '0021 sin préstamo queda propia');
  perform tst.eq((tst.gen('debt_purchase', c2)).id, null::uuid, '0022 sigue sin ser movimiento');

  -- anular una compra ajena anula el préstamo que creó, salvo que ya tenga abonos
  c3 := register_debt_purchase(d, 50000, '2032-04-01', 'Regalo', null, 1, null, null, 'Carlos');
  select loan_id into l from debt_purchase where id = c3;
  insert into loan_payment (loan_id, monto, fecha) values (l, 1000, '2032-04-02') returning id into p1;
  perform tst.raises(format('update debt_purchase set estado = %L where id = %L', 'anulado', c3), 'No se puede anular', '0021 préstamo con abonos');
  update loan_payment set estado = 'anulado' where id = p1;
  update debt_purchase set estado = 'anulado' where id = c3;
  perform tst.eq((select estado from loan where id = l), 'anulado', '0021 anula su préstamo');
  perform tst.eq((select saldo_pendiente from debt where id = d), 10000::numeric, '0021 saldo tras anular');
  perform tst.raises(format('update debt_purchase set monto = 1 where id = %L', c3), 'anulada no se puede', '0021 anulada congelada');

  -- otro login no puede comprar con esta tarjeta
  perform set_config('request.jwt.claim.sub', 'bbbbbbbb-0000-0000-0000-000000000001', true);
  perform tst.eq((select count(*) from debt_purchase), 0::bigint, '0021 RLS');
  perform tst.raises(format('select register_debt_purchase(%L, 1, %L)', d, '2032-01-01'), 'no es válida', '0021 tarjeta ajena');
  perform set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-000000000001', true);

  insert into debt_payment (debt_id, monto, fecha) values (d, 10000, '2032-05-01'); -- deja el total en 0 para QA13
  raise notice 'OK 0021';
end $$;

-- ------------------------ 0023: te pagan un gasto hecho con tu tarjeta
do $$
declare tid uuid := tst.tid('Acreedor13'); ale uuid := tst.tid('Alejandra'); d uuid; c uuid; l uuid; p uuid; q uuid; e uuid;
begin
  insert into debt (titular_id, acreedor, monto_inicial, saldo_pendiente, fecha_inicio, es_tarjeta)
    values (tid, 'Tarjeta Ingreso', 0, 0, '2033-01-01', true) returning id into d;
  c := register_debt_purchase(d, 200000, '2033-01-02', 'GPS', null, 1, null, ale);
  select loan_id into l from debt_purchase where id = c;
  insert into debt_payment (debt_id, monto, fecha) values (d, 200000, '2033-01-10');
  perform tst.eq((select count(*) from transaction where titular_id = tid and tipo = 'ingreso' and fecha >= '2033-01-01'), 0::bigint, '0023 sin pago no hay ingreso');

  insert into loan_payment (loan_id, monto, fecha) values (l, 120000, '2033-01-20') returning id into p;
  perform tst.eq((tst.gen('loan_income', p)).titular_id, tid, '0023 ingreso de quien prestó');
  perform tst.eq((tst.gen('loan_income', p)).tipo, 'ingreso', '0023 tipo');
  perform tst.eq((tst.gen('loan_payment', p)).titular_id, ale, '0023 gasto del deudor intacto');
  insert into loan_payment (loan_id, monto, fecha) values (l, 80000, '2033-02-01') returning id into q;
  perform tst.eq((select sum(case tipo when 'ingreso' then monto else -monto end) from transaction
                  where titular_id = tid and estado = 'activo' and fecha >= '2033-01-01'), 0::numeric, '0023 queda a mano');
  update loan_payment set monto = 70000 where id = q;
  perform tst.eq((tst.gen('loan_income', q)).monto, 70000::numeric, '0023 editar');
  update loan_payment set estado = 'anulado' where id = q;
  perform tst.eq((tst.gen('loan_income', q)).estado, 'anulado', '0023 anular');
  perform tst.raises(format('update transaction set monto = 1 where origen_id = %L and origen_tipo = %L', p, 'loan_income'), 'se generó desde', '0023 protegido');

  -- préstamo en efectivo: no es ingreso, hasta que se une a un gasto de tarjeta
  insert into loan (titular_id, direccion, persona_entidad, monto, fecha) values (tid, 'otorgado', 'Carlos', 50000, '2033-03-01') returning id into e;
  insert into loan_payment (loan_id, monto, fecha) values (e, 50000, '2033-03-05') returning id into p;
  perform tst.eq((tst.gen('loan_income', p)).id, null::uuid, '0023 efectivo no es ingreso');
  c := register_debt_purchase(d, 50000, '2033-03-01', 'Pasajes', null, 1, e);
  perform tst.eq((tst.gen('loan_income', p)).estado, 'activo', '0023 al unir pasa a ingreso');
  update debt_purchase set estado = 'anulado' where id = c;
  perform tst.eq((tst.gen('loan_income', p)).estado, 'anulado', '0023 al anular el gasto deja de serlo');
  insert into loan_payment (loan_id, monto, fecha) values (l, 80000, '2033-04-01'); -- deja por cobrar en 0 para QA13
  raise notice 'OK 0023';
end $$;

-- ------------------------------------------------ QA24: tipos de interés
do $$
declare l uuid; n int;
begin
  -- % mensual simple: un mes cumplido desde la fecha del préstamo
  insert into loan (titular_id, direccion, persona_entidad, monto, fecha, tipo_interes, valor_interes)
    values (tst.tid('Jhon andersor'), 'otorgado', 'Pedro', 1000000,
            (current_date - interval '1 month' - interval '3 days')::date, 'porcentaje_mensual', 2)
    returning id into l;
  n := accrue_loans_interest();
  perform tst.eq((select count(*) from loan_payment where loan_id = l and tipo = 'cargo_interes'), 1::bigint, 'QA24 un cargo');
  perform tst.eq((select monto from loan_payment where loan_id = l and tipo = 'cargo_interes'), 20000::numeric, 'QA24 cargo 2%');
  perform tst.eq((select saldo_pendiente from loan where id = l), 1020000::numeric, 'QA24 saldo con interés');
  perform accrue_loans_interest();
  perform tst.eq((select count(*) from loan_payment where loan_id = l and tipo = 'cargo_interes'), 1::bigint, 'QA24 idempotente');
  insert into loan_payment (loan_id, monto, fecha) values (l, 100000, current_date);
  perform tst.eq((select saldo_pendiente from loan where id = l), 920000::numeric, 'QA24 abono');
  perform tst.eq((select count(*) from transaction where origen_tipo = 'loan_payment'
                  and origen_id in (select id from loan_payment where loan_id = l)), 0::bigint, 'QA24 sin movimientos');

  -- monto fijo: se suma una vez al crear, sin cargos mensuales
  insert into loan (titular_id, direccion, persona_entidad, monto, fecha, tipo_interes, valor_interes)
    values (tst.tid('Jhon andersor'), 'otorgado', 'Pedro', 1000000, '2026-01-01', 'monto_fijo', 50000)
    returning id into l;
  perform tst.eq((select saldo_pendiente from loan where id = l), 1050000::numeric, 'QA24 fijo saldo');
  perform accrue_loans_interest();
  perform tst.eq((select count(*) from loan_payment where loan_id = l), 1::bigint, 'QA24 fijo un solo cargo');

  -- ninguno: sin cargos aunque pasen meses
  insert into loan (titular_id, direccion, persona_entidad, monto, fecha)
    values (tst.tid('Jhon andersor'), 'otorgado', 'Pedro', 500000, '2026-01-01') returning id into l;
  perform accrue_loans_interest();
  perform tst.eq((select saldo_pendiente from loan where id = l), 500000::numeric, 'QA24 sin interés');
  perform tst.raises(format($q$insert into loan (titular_id, direccion, persona_entidad, monto, fecha, tipo_interes)
                     values (%L, 'otorgado', 'x', 1, '2026-01-01', 'porcentaje_mensual')$q$, tst.tid('Jhon andersor')),
                     'loan_interes_valido', 'interés sin valor rechazado');
  raise notice 'OK QA24';

  -- 0018 (H5): corregir la fecha regenera los cargos en vez de dejar los viejos
  insert into loan (titular_id, direccion, persona_entidad, monto, fecha, tipo_interes, valor_interes)
    values (tst.tid('Jhon andersor'), 'otorgado', 'Pedro', 1000000,
            (current_date - interval '3 months' - interval '3 days')::date, 'porcentaje_mensual', 2)
    returning id into l;
  perform accrue_loans_interest();
  perform tst.eq((select saldo_pendiente from loan where id = l), 1060000::numeric, 'H5 tres cargos');
  update loan set fecha = (current_date - interval '1 month' - interval '3 days')::date where id = l;
  perform tst.eq((select saldo_pendiente from loan where id = l), 1000000::numeric, 'H5 cargos viejos anulados');
  perform accrue_loans_interest();
  perform tst.eq((select saldo_pendiente from loan where id = l), 1020000::numeric, 'H5 un cargo con la fecha nueva');
  insert into loan_payment (loan_id, monto, fecha) values (l, 1010000, current_date);
  perform tst.raises(format('update loan set fecha = current_date where id = %L', l), 'ya hay abonos que cubrieron intereses', 'H5 abonos sobre intereses');
  raise notice 'OK H5';
end $$;

-- ----------------------------------------------- QA13: deuda pendiente total
do $$
declare dash titular_dashboard;
begin
  insert into debt (titular_id, acreedor, monto_inicial, saldo_pendiente, fecha_inicio)
    values (tst.tid('Deudora13'), 'Banco', 750000, 750000, '2026-01-01');
  perform tst.new_moto(tst.tid('Deudora13'));
  insert into loan (titular_id, direccion, persona_entidad, deudor_titular_id, monto, fecha)
    values (tst.tid('Acreedor13'), 'otorgado', 'Deudora13', tst.tid('Deudora13'), 200000, '2026-12-01');
  select * into dash from titular_dashboard where titular_id = tst.tid('Deudora13');
  perform tst.eq(dash.deuda_pendiente, 3726356.45::numeric, 'QA13 total');
  perform tst.eq(dash.deuda_deudas, 750000::numeric, 'QA13 deudas');
  perform tst.eq(dash.deuda_moto, 2776356.45::numeric, 'QA13 moto');
  perform tst.eq(dash.deuda_prestamos, 200000::numeric, 'QA13 préstamos');
  select * into dash from titular_dashboard where titular_id = tst.tid('Acreedor13');
  perform tst.eq(dash.por_cobrar, 200000::numeric, 'QA13 por cobrar');
  perform tst.eq(dash.deuda_pendiente, 0::numeric, 'QA13 acreedor sin deuda');
  raise notice 'OK QA13';
end $$;

-- ------------------------------- QA15: editar movimiento manual con auditoría
do $$
declare t uuid;
begin
  insert into transaction (titular_id, account_id, tipo, monto, fecha)
    select tst.tid('Jhon andersor'), id, 'gasto', 80000, '2026-12-15' from account
    where titular_id = tst.tid('Jhon andersor') limit 1
    returning id into t;
  update transaction set monto = 90000, fecha = '2027-01-02' where id = t;
  perform tst.eq((select count(*) from audit_log where entidad_id = t), 2::bigint, 'QA15 dos filas de audit');
  raise notice 'OK QA15';
end $$;

-- ----------------------------------- QA16-18: ajustes por login y titular
do $$
begin
  perform tst.raises($q$insert into user_settings (user_id, pct_necesidades, pct_futuro, pct_metas, pct_ocio)
                     values ('aaaaaaaa-0000-0000-0000-000000000001', 60, 20, 20, 10)$q$,
                     'user_settings_pct_suma_100', 'QA16 suma 110');
  insert into user_settings (user_id, pct_necesidades, pct_futuro, pct_metas, pct_ocio, umbral_saldo_bajo)
    values ('aaaaaaaa-0000-0000-0000-000000000001', 60, 15, 15, 10, 400000);
  perform tst.eq((select umbral_saldo_bajo from user_settings), 400000::numeric, 'QA17 umbral');
  perform tst.eq((select meta_ahorro_pct from user_settings), 15, 'R7.5 default 15%');
  update titular set nombre = 'Anderson' where id = tst.tid('Jhon andersor');
  perform tst.eq((select count(*) from audit_log where entidad_tipo = 'titular' and campo = 'nombre'
                  and valor_anterior = 'Jhon andersor' and valor_nuevo = 'Anderson'), 1::bigint, 'QA18 audit');
  update titular set nombre = 'Jhon andersor' where nombre = 'Anderson';
  raise notice 'OK QA16 + QA17 + QA18';
end $$;

-- ------------------ 0016: movimientos generados y categorías del sistema
do $$
declare m uuid := tst.new_moto(tst.tid('Alejandra')); e uuid; t transaction; manual uuid; cat uuid;
begin
  insert into motorcycle_expense (motorcycle_id, categoria, monto, fecha)
    values (m, 'correa', 70000, '2026-12-04') returning id into e;
  t := tst.gen('motorcycle_expense', e);
  -- (1) la API no puede tocar un movimiento generado
  perform tst.raises(format('update transaction set monto = 1 where id = %L', t.id), 'edítalo o anúlalo allí', '0016 update generado');
  perform tst.raises(format($q$update transaction set estado = 'anulado' where id = %L$q$, t.id), 'edítalo o anúlalo allí', '0016 anular generado');
  perform tst.raises(format('delete from transaction where id = %L', t.id), 'anúlalo allí', '0016 delete generado');
  perform tst.raises(format($q$insert into transaction (titular_id, account_id, tipo, monto, origen_tipo, origen_id)
                     values (%L, %L, 'gasto', 1, 'motorcycle_expense', gen_random_uuid())$q$, t.titular_id, t.account_id),
                     'solo lo crea su registro de origen', '0016 origen falso');
  insert into transaction (titular_id, account_id, tipo, monto) values (t.titular_id, t.account_id, 'gasto', 5000)
    returning id into manual;
  perform tst.raises(format($q$update transaction set origen_tipo = 'motorcycle_expense', origen_id = %L where id = %L$q$, e, manual),
                     'no se puede enlazar', '0016 enlazar manual');
  -- el origen sigue pudiendo actualizarlo
  update motorcycle_expense set monto = 75000 where id = e;
  perform tst.eq((tst.gen('motorcycle_expense', e)).monto, 75000::numeric, '0016 origen sí actualiza');
  -- un movimiento manual se sigue editando normalmente
  update transaction set monto = 6000 where id = manual;

  -- (2) categorías del sistema
  cat := t.category_id;
  perform tst.raises(format($q$update category set nombre = 'Motos' where id = %L$q$, cat), 'solo permiten cambiar su grupo', '0016 renombrar');
  perform tst.raises(format($q$update category set estado = 'archivado' where id = %L$q$, cat), 'solo permiten cambiar su grupo', '0016 archivar');
  perform tst.raises(format('update category set sistema = false where id = %L', cat), 'solo permiten cambiar su grupo', '0016 quitar marca');
  perform tst.raises(format('delete from category where id = %L', cat), 'no se pueden borrar', '0016 borrar');
  update category set grupo_presupuesto = 'necesidades' where id = cat;
  perform tst.eq((select grupo_presupuesto from category where id = cat), 'necesidades', '0016 reclasificar permitido (R7.3)');
  raise notice 'OK 0016 protecciones';
end $$;

-- ------------------------------------------- RLS: otro login no ve nada de A
select set_config('request.jwt.claim.sub', 'bbbbbbbb-0000-0000-0000-000000000001', false);
do $$
declare x int;
begin
  perform tst.eq((select count(*) from titular where user_id <> 'bbbbbbbb-0000-0000-0000-000000000001'), 0::bigint, 'RLS titular');
  perform tst.eq((select count(*) from transaction), 0::bigint, 'RLS transaction');
  perform tst.eq((select count(*) from motorcycle), 0::bigint, 'RLS motorcycle');
  perform tst.eq((select count(*) from motorcycle_payment), 0::bigint, 'RLS motorcycle_payment');
  perform tst.eq((select count(*) from loan), 0::bigint, 'RLS loan');
  perform tst.eq((select count(*) from loan_payment), 0::bigint, 'RLS loan_payment');
  perform tst.eq((select count(*) from audit_log), 0::bigint, 'RLS audit_log');
  perform tst.eq((select count(*) from user_settings), 0::bigint, 'RLS user_settings');
  perform tst.eq((select count(*) from titular_dashboard td join titular t on t.id = td.titular_id), 1::bigint, 'RLS dashboard solo propio');
  perform tst.eq((select count(*) from titular_dashboard), 1::bigint, 'RLS dashboard (security_invoker)');
  perform tst.eq((select count(*) from account_balance), 1::bigint, 'RLS account_balance (security_invoker)');

  -- ids de A obtenidos con privilegios de prueba: B intenta operar sobre ellos
  perform tst.raises(format('select register_motorcycle_payment(%L, %L, 1000, %L)',
                     (select id from public.motorcycle limit 1), 'cuota', '2026-12-30'), 'no encontrada', 'RLS rpc moto');
  perform tst.raises(format($q$insert into loan (titular_id, direccion, persona_entidad, deudor_titular_id, monto, fecha)
                     select id, 'otorgado', 'x', %L, 1000, '2026-12-01' from titular limit 1$q$, tst.tid('Alejandra')),
                     'deudor', 'RLS deudor de otro login');
  raise notice 'OK RLS';
end $$;

-- B no puede mover pagos de A aunque conozca el id (la función revisa auth.uid())
reset role;
do $$
declare p uuid := (select id from motorcycle_payment where estado = 'activo' limit 1);
begin
  perform set_config('request.jwt.claim.sub', 'bbbbbbbb-0000-0000-0000-000000000001', false);
  perform tst.raises(format('select undo_motorcycle_payment(%L)', p), 'No autorizado', 'RLS undo ajeno');
  perform tst.raises(format('select edit_motorcycle_payment(%L, %L, 1000, %L)', p, 'cuota', '2027-01-01'),
                     'No autorizado', 'RLS edit ajeno');
  raise notice 'OK RLS funciones';
end $$;

-- -------------------- QA25: migración de registros previos (superusuario)
do $$
declare m uuid := (select id from motorcycle where titular_id = tst.tid('Alejandra') limit 1); n0 bigint;
begin
  alter table motorcycle_expense disable trigger user;
  insert into motorcycle_expense (motorcycle_id, categoria, monto, fecha) values
    (m, 'pastillas', 1000, '2026-10-01'), (m, 'correa', 2000, '2026-10-15'), (m, 'otro', 3000, '2026-11-01');
  alter table motorcycle_expense enable trigger user;
  select count(*) into n0 from transaction where origen_tipo = 'motorcycle_expense';
  perform backfill_generated_transactions();
  perform tst.eq((select count(*) from transaction where origen_tipo = 'motorcycle_expense') - n0, 3::bigint, 'QA25 crea 3');
  perform tst.eq((select t.fecha from transaction t join motorcycle_expense e on e.id = t.origen_id
                  where e.categoria = 'correa' and e.monto = 2000), '2026-10-15'::date, 'QA25 fecha original');
  perform backfill_generated_transactions();
  perform tst.eq((select count(*) from transaction where origen_tipo = 'motorcycle_expense') - n0, 3::bigint, 'QA25 idempotente');
  raise notice 'OK QA25';
end $$;

select 'TODAS LAS PRUEBAS PASARON' as resultado;
