-- ============================================================================
-- Módulo de moto — registrar una cuota o un abono a capital exige el mismo
-- cálculo que hoy se lleva a mano en la hoja "Deuda Moto" del Excel (interés
-- del período sobre el saldo, capital = resto; y, para abonos a capital,
-- recalcular las cuotas restantes bajo "reducción de plazo" — la cuota
-- pactada nunca cambia, solo el número de cuotas — decisión del usuario,
-- docs/05-requisitos-funcionales.md).
--
-- docs/07-arquitectura-tecnologica.md proponía una Edge Function para este
-- cálculo; se implementa aquí como función de Postgres (misma garantía de
-- "el saldo se calcula siempre en backend, nunca en el frontend ni a mano")
-- porque no agrega un paso de despliegue aparte (`supabase functions
-- deploy`) al flujo que el usuario ya tiene (pegar SQL en el editor) —
-- RECOMENDACIÓN técnica, no un requisito distinto del usuario.
-- ============================================================================

-- `cuotas_restantes`: cuántas cuotas le quedan al crédito ahora mismo.
-- Se mantiene como columna (igual que `debt.saldo_pendiente`) para no tener
-- que recorrer todo el historial de `motorcycle_payment` cada vez que se
-- muestra en pantalla.
alter table motorcycle add column if not exists cuotas_restantes int;
update motorcycle set cuotas_restantes = numero_total_cuotas where cuotas_restantes is null;
alter table motorcycle alter column cuotas_restantes set not null;

-- ----------------------------------------------------------------------------
-- Registrar una cuota o un abono a capital.
-- `tasa_interes_mensual` se guarda como porcentaje (p. ej. 2.3 = 2.3% mensual).
-- ----------------------------------------------------------------------------
create or replace function public.register_motorcycle_payment(
  p_motorcycle_id uuid,
  p_tipo text,
  p_monto numeric,
  p_fecha date
) returns motorcycle_payment
language plpgsql
security definer
set search_path = public
as $$
declare
  v_moto motorcycle%rowtype;
  v_saldo_antes numeric(14,2);
  v_interes numeric(14,2) := null;
  v_capital numeric(14,2);
  v_saldo_despues numeric(14,2);
  v_cuotas_restantes_despues int;
  v_r numeric;
  v_payment motorcycle_payment%rowtype;
begin
  if p_tipo not in ('cuota', 'abono_capital') then
    raise exception 'Tipo de pago inválido: %', p_tipo;
  end if;
  if p_monto is null or p_monto <= 0 then
    raise exception 'El monto debe ser mayor que cero.';
  end if;

  select * into v_moto from motorcycle where id = p_motorcycle_id for update;
  if not found then
    raise exception 'Moto no encontrada.';
  end if;

  -- security definer se salta RLS a propósito para poder actualizar
  -- `motorcycle` de forma atómica junto con el insert; esta verificación
  -- manual es la que realmente aísla por titular/login.
  if not exists (
    select 1 from titular t where t.id = v_moto.titular_id and t.user_id = auth.uid()
  ) then
    raise exception 'No autorizado.';
  end if;

  if v_moto.estado = 'pagada' then
    raise exception 'El crédito ya está saldado.';
  end if;

  v_saldo_antes := v_moto.saldo_financiacion;
  v_r := v_moto.tasa_interes_mensual / 100.0;

  if p_tipo = 'cuota' then
    v_interes := round(v_saldo_antes * v_r, 2);
    v_capital := p_monto - v_interes;
    if v_capital < 0 then
      raise exception 'El monto no cubre ni siquiera el interés del período (%).', v_interes;
    end if;
    v_saldo_despues := greatest(v_saldo_antes - v_capital, 0);
    v_cuotas_restantes_despues := greatest(v_moto.cuotas_restantes - 1, 0);
  else
    v_capital := p_monto;
    v_saldo_despues := greatest(v_saldo_antes - p_monto, 0);
    if v_saldo_despues <= 0 then
      v_cuotas_restantes_despues := 0;
    elsif v_r = 0 then
      v_cuotas_restantes_despues := ceil(v_saldo_despues / v_moto.cuota_pactada)::int;
    else
      if v_r * v_saldo_despues / v_moto.cuota_pactada >= 1 then
        raise exception 'La cuota pactada no alcanza a cubrir el interés del nuevo saldo.';
      end if;
      -- n = ln(1 - r*P/A) / ln(1/(1+r)) -- despeje estándar de una anualidad
      -- (P = saldo restante, A = cuota pactada, r = tasa mensual).
      v_cuotas_restantes_despues := ceil(
        ln(1 - v_r * v_saldo_despues / v_moto.cuota_pactada) / ln(1 / (1 + v_r))
      )::int;
    end if;
  end if;

  insert into motorcycle_payment (
    motorcycle_id, tipo, monto, fecha, saldo_antes, saldo_despues,
    interes_periodo, capital_periodo, cuotas_restantes_despues
  ) values (
    p_motorcycle_id, p_tipo, p_monto, p_fecha, v_saldo_antes, v_saldo_despues,
    v_interes, v_capital, v_cuotas_restantes_despues
  ) returning * into v_payment;

  update motorcycle
    set saldo_financiacion = v_saldo_despues,
        cuotas_restantes = v_cuotas_restantes_despues,
        estado = case when v_saldo_despues <= 0 then 'pagada' else estado end,
        updated_at = now()
    where id = p_motorcycle_id;

  return v_payment;
end;
$$;

grant execute on function public.register_motorcycle_payment(uuid, text, numeric, date)
  to authenticated;

-- ----------------------------------------------------------------------------
-- Deshacer un pago (nunca borrado físico — regla 17 de CLAUDE.md). Solo se
-- permite deshacer el ÚLTIMO movimiento activo del crédito: revertir uno
-- intermedio dejaría el saldo y el plazo recalculado inconsistentes con los
-- movimientos posteriores. SUPUESTO documentado, coherente con que el
-- "Deshacer" de la UI aparece justo después de registrar el pago.
-- ----------------------------------------------------------------------------
create or replace function public.undo_motorcycle_payment(p_payment_id uuid)
returns motorcycle_payment
language plpgsql
security definer
set search_path = public
as $$
declare
  v_payment motorcycle_payment%rowtype;
  v_moto motorcycle%rowtype;
  v_latest_id uuid;
  v_prev_cuotas_restantes int;
begin
  select * into v_payment from motorcycle_payment where id = p_payment_id for update;
  if not found then
    raise exception 'Movimiento no encontrado.';
  end if;
  if v_payment.estado <> 'activo' then
    raise exception 'Este movimiento ya está anulado.';
  end if;

  select * into v_moto from motorcycle where id = v_payment.motorcycle_id for update;

  if not exists (
    select 1 from titular t where t.id = v_moto.titular_id and t.user_id = auth.uid()
  ) then
    raise exception 'No autorizado.';
  end if;

  select id into v_latest_id
    from motorcycle_payment
    where motorcycle_id = v_moto.id and estado = 'activo'
    order by fecha desc, created_at desc
    limit 1;

  if v_latest_id is distinct from p_payment_id then
    raise exception 'Solo puedes deshacer el último movimiento registrado de este crédito.';
  end if;

  update motorcycle_payment set estado = 'anulado' where id = p_payment_id;

  select cuotas_restantes_despues into v_prev_cuotas_restantes
    from motorcycle_payment
    where motorcycle_id = v_moto.id and estado = 'activo'
    order by fecha desc, created_at desc
    limit 1;

  update motorcycle
    set saldo_financiacion = v_payment.saldo_antes,
        cuotas_restantes = coalesce(v_prev_cuotas_restantes, v_moto.numero_total_cuotas),
        estado = case when v_payment.saldo_antes > 0 then 'activa' else estado end,
        updated_at = now()
    where id = v_moto.id;

  select * into v_payment from motorcycle_payment where id = p_payment_id;
  return v_payment;
end;
$$;

grant execute on function public.undo_motorcycle_payment(uuid) to authenticated;
