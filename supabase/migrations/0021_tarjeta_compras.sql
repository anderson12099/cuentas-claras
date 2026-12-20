-- ============================================================================
-- 0021 — Compras con tarjeta de crédito (docs/05 "Tarjetas de crédito").
-- Idempotente. Correr después de 0020.
--
-- Una deuda marcada `es_tarjeta` admite compras (`debt_purchase`) además de
-- abonos: la compra sube lo que se debe, el abono lo baja. Sin doble conteo:
--  * La COMPRA es el gasto (fecha y categoría de la compra).
--  * El ABONO solo cuenta como gasto en la parte que paga el saldo que había
--    antes de registrar compras (o intereses); el resto paga compras que ya
--    contaron. Sin compras registradas todo sigue como en 0014.
--  * Una compra hecha para otra persona no es gasto: queda enlazada a un
--    préstamo. Si ese préstamo se anula, la compra vuelve a ser gasto propio.
-- ============================================================================

-- ------------------------------------------------------------- 1. columnas
do $$
begin
  if not exists (select 1 from information_schema.columns
                 where table_schema = 'public' and table_name = 'debt' and column_name = 'es_tarjeta') then
    alter table debt add column es_tarjeta boolean not null default false;
    -- Solo la primera vez: lo que ya se llama "tarjeta …" lo es. Se puede cambiar al editar.
    perform set_config('cc.system_update', '1', true);
    update debt set es_tarjeta = true where acreedor ilike '%tarjeta%' and estado <> 'anulada';
    perform set_config('cc.system_update', '', true);
  end if;
end $$;

alter table debt drop constraint if exists debt_monto_inicial_check;
alter table debt add constraint debt_monto_inicial_check
  check (monto_inicial > 0 or (es_tarjeta and monto_inicial = 0)); -- tarjeta sin saldo

create table if not exists debt_purchase (
  id uuid primary key default gen_random_uuid(),
  debt_id uuid not null references debt(id),
  monto numeric(14,2) not null check (monto > 0),
  fecha date not null,
  descripcion text,
  category_id uuid references category(id),
  -- Informativo: la app no calcula los intereses del banco.
  cuotas int not null default 1 check (cuotas between 1 and 60),
  -- Compra hecha para otra persona: el préstamo con el que la devuelve.
  loan_id uuid references loan(id),
  loan_creado boolean not null default false,
  estado text not null default 'activo' check (estado in ('activo', 'anulado')),
  created_at timestamptz not null default now()
);
create index if not exists idx_debt_purchase_debt on debt_purchase(debt_id);
create unique index if not exists uq_debt_purchase_loan
  on debt_purchase(loan_id) where estado = 'activo' and loan_id is not null;

alter table debt_purchase enable row level security;
drop policy if exists "own_via_debt" on debt_purchase;
create policy "own_via_debt" on debt_purchase
  for all
  using (debt_id in (
    select d.id from debt d join titular t on t.id = d.titular_id where t.user_id = auth.uid()))
  with check (debt_id in (
    select d.id from debt d join titular t on t.id = d.titular_id where t.user_id = auth.uid()));
grant select, insert, update on debt_purchase to authenticated;

alter table transaction drop constraint if exists transaction_origen_tipo_check;
alter table transaction add constraint transaction_origen_tipo_check check (origen_tipo in (
  'debt_payment', 'motorcycle_payment', 'motorcycle_expense',
  'savings_contribution', 'loan_payment', 'debt_purchase'));

-- ------------------------------------------------------- 2. validar la compra
create or replace function public.debt_purchase_before_write()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_debt debt%rowtype;
begin
  if TG_OP = 'UPDATE' then
    if old.debt_id <> new.debt_id then
      raise exception 'Una compra no se puede mover a otra tarjeta.';
    end if;
    if old.estado = 'anulado' then
      raise exception 'Una compra anulada no se puede modificar.';
    end if;
  end if;

  select * into v_debt from debt where id = new.debt_id;
  if TG_OP = 'INSERT' and not coalesce(v_debt.es_tarjeta, false) then
    raise exception 'Solo las tarjetas de crédito admiten compras.';
  end if;
  if new.loan_id is not null and (TG_OP = 'INSERT' or new.loan_id is distinct from old.loan_id) then
    if not exists (select 1 from loan l where l.id = new.loan_id and l.titular_id = v_debt.titular_id
                   and l.direccion = 'otorgado' and l.estado <> 'anulado') then
      raise exception 'El préstamo elegido no es válido.';
    end if;
  end if;
  if new.category_id is not null and not exists (
    select 1 from category c join titular t on t.user_id = c.user_id
    where c.id = new.category_id and t.id = v_debt.titular_id
  ) then
    raise exception 'La categoría elegida no es válida.';
  end if;
  return new;
end;
$$;
drop trigger if exists debt_purchase_before_write on debt_purchase;
create trigger debt_purchase_before_write before insert or update on debt_purchase
  for each row execute function public.debt_purchase_before_write();

-- -------------------------------------- 3. abonos: qué parte cuenta como gasto
-- Saldo anterior = lo que se debe + lo abonado − lo comprado. Los abonos lo
-- pagan primero, del más viejo al más nuevo.
create or replace function public.sync_debt_payments(p_debt_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  d debt%rowtype;
  p record;
  v_compras numeric;
  v_anterior numeric;
  v_parte numeric;
begin
  select * into d from debt where id = p_debt_id;
  select coalesce(sum(monto), 0) into v_compras
    from debt_purchase where debt_id = p_debt_id and estado = 'activo';
  select d.saldo_pendiente + coalesce(sum(monto), 0) - v_compras into v_anterior
    from debt_payment where debt_id = p_debt_id and estado = 'activo';

  for p in select * from debt_payment where debt_id = p_debt_id order by fecha, created_at, id loop
    if p.estado <> 'activo' or v_compras = 0 then
      v_parte := p.monto;
    else
      v_parte := greatest(0, least(p.monto, v_anterior));
      v_anterior := v_anterior - v_parte;
    end if;
    perform sync_generated_transaction('debt_payment', p.id, d.titular_id,
      case when v_parte > 0 then v_parte else p.monto end, p.fecha,
      p.estado = 'activo' and v_parte > 0, 'Pago de deudas',
      'Deuda · ' || d.acreedor || case when v_parte > 0 and v_parte < p.monto then ' (saldo anterior)' else '' end);
  end loop;
end;
$$;
revoke execute on function public.sync_debt_payments(uuid) from public, anon, authenticated;

-- Igual que 0014, salvo el caso 'debt_payment'.
create or replace function public.sync_origin_transaction()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  case TG_TABLE_NAME
  when 'debt_payment' then
    perform sync_debt_payments(new.debt_id); -- 0021
  when 'motorcycle_payment' then
    perform sync_generated_transaction(TG_TABLE_NAME, new.id, m.titular_id, new.monto, new.fecha,
      new.estado = 'activo', 'Pago de deudas',
      'Moto · ' || case new.tipo when 'cuota' then 'Cuota' when 'abono_capital' then 'Abono a capital'
                                 else 'Abono parcial' end)
    from motorcycle m where m.id = new.motorcycle_id;
  when 'motorcycle_expense' then
    perform sync_generated_transaction(TG_TABLE_NAME, new.id, m.titular_id, new.monto, new.fecha,
      new.estado = 'activo', 'Moto',
      'Moto · ' || moto_expense_label(new.categoria) || coalesce(' · ' || nullif(trim(new.descripcion), ''), ''))
    from motorcycle m where m.id = new.motorcycle_id;
  when 'savings_contribution' then
    -- R2.10: un retiro no crea movimiento; pasar de aporte a retiro lo anula.
    perform sync_generated_transaction(TG_TABLE_NAME, new.id, g.titular_id, new.monto, new.fecha,
      new.estado = 'activo' and new.tipo = 'aporte', 'Ahorro', 'Ahorro · ' || g.nombre)
    from savings_goal g where g.id = new.savings_goal_id;
  when 'loan_payment' then
    -- Solo abonos de un deudor titular (R4b.4); nunca ingreso del prestamista.
    if new.tipo = 'abono' then
      perform sync_generated_transaction(TG_TABLE_NAME, new.id, l.deudor_titular_id, new.monto, new.fecha,
        new.estado = 'activo' and l.deudor_titular_id is not null, 'Pago de deudas',
        'Préstamo · ' || coalesce(nullif(trim(l.concepto), ''), l.persona_entidad))
      from loan l where l.id = new.loan_id;
    end if;
  end case;
  return new;
end;
$$;

-- Corregir el saldo a mano también cambia qué parte de los abonos es gasto.
create or replace function public.debt_after_saldo_edit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform sync_debt_payments(new.id);
  return new;
end;
$$;
drop trigger if exists debt_after_saldo_edit on debt;
create trigger debt_after_saldo_edit after update of saldo_pendiente on debt
  for each row when (pg_trigger_depth() = 0 and new.es_tarjeta
                     and new.saldo_pendiente is distinct from old.saldo_pendiente)
  execute function public.debt_after_saldo_edit();

-- ------------------------------------------- 4. efecto de la compra
create or replace function public.apply_debt_purchase()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  d debt%rowtype;
  v_old numeric := 0;
  v_new numeric := 0;
  v_tx uuid;
  v_gasto boolean;
  v_desc text;
  v_loan_saldo numeric;
begin
  if TG_OP = 'UPDATE' and old.estado = 'activo' then v_old := old.monto; end if;
  if new.estado = 'activo' then v_new := new.monto; end if;

  select * into d from debt where id = new.debt_id for update;
  if v_new <> v_old then
    if v_new < v_old and d.saldo_pendiente + v_new - v_old < 0 then
      raise exception 'Ya abonaste parte de esta compra (la tarjeta quedaría en negativo). Anula o corrige primero el abono.';
    end if;
    update debt
      set saldo_pendiente = d.saldo_pendiente + v_new - v_old,
          estado = case when v_new > v_old then 'activa' else estado end, -- comprar reabre una tarjeta pagada
          updated_at = now()
      where id = d.id;
  end if;

  -- Movimiento de gasto, salvo que la compra sea de otra persona.
  v_gasto := new.estado = 'activo' and new.loan_id is null;
  v_desc := coalesce(nullif(trim(new.descripcion), ''), 'Compra') || ' · ' || d.acreedor;
  select id into v_tx from transaction where origen_tipo = 'debt_purchase' and origen_id = new.id;
  if v_tx is not null then
    update transaction
      set monto = new.monto, fecha = new.fecha, descripcion = v_desc, category_id = new.category_id,
          estado = case when v_gasto then 'activo' else 'anulado' end, updated_at = now()
      where id = v_tx;
  elsif v_gasto then
    insert into transaction (titular_id, account_id, category_id, tipo, monto, fecha, descripcion,
                             origen_tipo, origen_id)
      values (d.titular_id, default_account_id(d.titular_id), new.category_id, 'gasto', new.monto,
              new.fecha, v_desc, 'debt_purchase', new.id);
  end if;

  -- El préstamo que nació con la compra la sigue; uno que ya existía no se toca.
  if TG_OP = 'UPDATE' and new.loan_creado and new.loan_id is not null then
    if new.estado = 'anulado' then
      update loan set estado = 'anulado' where id = new.loan_id and estado <> 'anulado';
    elsif new.monto <> old.monto or new.fecha <> old.fecha
          or new.descripcion is distinct from old.descripcion then
      select saldo_pendiente + new.monto - old.monto into v_loan_saldo from loan where id = new.loan_id;
      if v_loan_saldo < 0 then
        raise exception 'El monto no puede ser menor que lo que ya te abonaron de este préstamo.';
      end if;
      update loan
        set monto = monto + new.monto - old.monto, saldo_pendiente = v_loan_saldo,
            fecha = case when tipo_interes = 'ninguno' then new.fecha else fecha end,
            concepto = new.descripcion
        where id = new.loan_id;
    end if;
  end if;

  perform sync_debt_payments(new.debt_id);
  return new;
end;
$$;
drop trigger if exists apply_debt_purchase on debt_purchase;
create trigger apply_debt_purchase after insert or update on debt_purchase
  for each row execute function public.apply_debt_purchase();

-- Anular el préstamo: la compra deja de ser de otra persona y cuenta como gasto propio.
create or replace function public.loan_annulled_release_purchase()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update debt_purchase set loan_id = null, loan_creado = false
    where loan_id = new.id and estado = 'activo';
  return new;
end;
$$;
drop trigger if exists loan_annulled_release_purchase on loan;
create trigger loan_annulled_release_purchase after update of estado on loan
  for each row when (new.estado = 'anulado' and old.estado <> 'anulado')
  execute function public.loan_annulled_release_purchase();

-- ------------------------------------------------- 5. registrar en un paso
-- Compra y, si es para alguien más, su préstamo: todo o nada. security invoker:
-- manda la RLS de debt, loan y debt_purchase.
create or replace function public.register_debt_purchase(
  p_debt_id uuid, p_monto numeric, p_fecha date, p_descripcion text default null,
  p_category_id uuid default null, p_cuotas int default 1,
  p_loan_id uuid default null, p_deudor_titular_id uuid default null, p_persona text default null
) returns uuid
language plpgsql
set search_path = public
as $$
declare
  v_titular uuid;
  v_loan uuid := p_loan_id;
  v_id uuid;
  v_persona text := nullif(trim(p_persona), '');
begin
  select titular_id into v_titular from debt where id = p_debt_id;
  if v_titular is null then
    raise exception 'La tarjeta seleccionada no es válida.';
  end if;
  if v_loan is null and (p_deudor_titular_id is not null or v_persona is not null) then
    if p_deudor_titular_id is not null then
      select nombre into v_persona from titular where id = p_deudor_titular_id;
    end if;
    insert into loan (titular_id, direccion, persona_entidad, deudor_titular_id, concepto, monto, fecha)
      values (v_titular, 'otorgado', coalesce(v_persona, ''), p_deudor_titular_id,
              nullif(trim(p_descripcion), ''), p_monto, p_fecha)
      returning id into v_loan;
  end if;
  insert into debt_purchase (debt_id, monto, fecha, descripcion, category_id, cuotas, loan_id, loan_creado)
    values (p_debt_id, p_monto, p_fecha, nullif(trim(p_descripcion), ''),
            case when v_loan is null then p_category_id end, coalesce(p_cuotas, 1),
            v_loan, v_loan is not null and p_loan_id is null)
    returning id into v_id;
  return v_id;
end;
$$;
revoke execute on function public.register_debt_purchase(uuid, numeric, date, text, uuid, int, uuid, uuid, text)
  from public, anon;
grant execute on function public.register_debt_purchase(uuid, numeric, date, text, uuid, int, uuid, uuid, text)
  to authenticated;

-- ------------------------------------------------- 6. anular y auditar
-- Igual que 0019; en deudas también cuentan las compras.
create or replace function public.void_guard()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_pagos boolean;
begin
  if old.estado in ('anulada', 'anulado') then
    raise exception 'Este registro está anulado y no se puede modificar.';
  end if;
  if TG_TABLE_NAME = 'debt' then
    if old.es_tarjeta and not new.es_tarjeta
       and exists (select 1 from debt_purchase where debt_id = new.id and estado = 'activo') then
      raise exception 'Esta tarjeta tiene compras registradas: no puede dejar de ser tarjeta.';
    end if;
  end if;
  if new.estado not in ('anulada', 'anulado') then
    return new;
  end if;

  if TG_TABLE_NAME = 'debt' then
    v_pagos := exists (select 1 from debt_payment where debt_id = new.id and estado = 'activo')
      or exists (select 1 from debt_purchase where debt_id = new.id and estado = 'activo');
  elsif TG_TABLE_NAME = 'loan' then
    v_pagos := exists (select 1 from loan_payment
                       where loan_id = new.id and estado = 'activo' and tipo = 'abono');
  else
    v_pagos := exists (select 1 from motorcycle_payment where motorcycle_id = new.id and estado = 'activo')
      or exists (select 1 from motorcycle_expense where motorcycle_id = new.id and estado = 'activo');
  end if;
  if v_pagos then
    raise exception 'No se puede anular: tiene pagos, compras o gastos registrados. Anúlalos primero en su historial.';
  end if;
  return new;
end;
$$;

create or replace function public.audit_row_changes()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_old jsonb := to_jsonb(old);
  v_new jsonb := to_jsonb(new);
  v_titular uuid;
  v_col text;
begin
  if pg_trigger_depth() > 1 or coalesce(current_setting('cc.system_update', true), '') = '1' then
    return new;
  end if;

  v_titular := case TG_TABLE_NAME
    when 'titular' then new.id
    when 'debt_payment' then (select titular_id from debt where id = (v_new->>'debt_id')::uuid)
    when 'debt_purchase' then (select titular_id from debt where id = (v_new->>'debt_id')::uuid) -- 0021
    when 'loan_payment' then (select titular_id from loan where id = (v_new->>'loan_id')::uuid)
    when 'motorcycle_payment' then (select titular_id from motorcycle where id = (v_new->>'motorcycle_id')::uuid)
    when 'motorcycle_expense' then (select titular_id from motorcycle where id = (v_new->>'motorcycle_id')::uuid)
    when 'savings_contribution' then (select titular_id from savings_goal where id = (v_new->>'savings_goal_id')::uuid)
    else (v_new->>'titular_id')::uuid
  end;

  foreach v_col in array TG_ARGV loop
    if (v_old->v_col) is distinct from (v_new->v_col) then
      insert into audit_log (entidad_tipo, entidad_id, titular_id, campo, valor_anterior, valor_nuevo, changed_by)
        values (TG_TABLE_NAME, new.id, v_titular, v_col, v_old->>v_col, v_new->>v_col, auth.uid());
    end if;
  end loop;
  return new;
end;
$$;

drop trigger if exists audit_changes on debt_purchase;
create trigger audit_changes after update on debt_purchase
  for each row execute function public.audit_row_changes(
    'monto', 'fecha', 'descripcion', 'category_id', 'cuotas', 'estado');
drop trigger if exists audit_changes on debt;
create trigger audit_changes after update on debt
  for each row execute function public.audit_row_changes(
    'acreedor', 'descripcion', 'monto_inicial', 'saldo_pendiente', 'fecha_inicio', 'fecha_vencimiento',
    'cuota_pactada', 'frecuencia', 'es_tarjeta', 'estado');

notify pgrst, 'reload schema';
