-- ============================================================================
-- Gastos de mantenimiento de la moto (SOAT, tecnomecánica, pastillas, correa,
-- seguro, mantenimiento general, otro), por categoría y fecha — pedido de
-- Anderson tras probar producción (2026-10-01, confirmado): Deudas y Moto se
-- mantienen como módulos separados (no se fusionan), pero Moto se amplía con
-- este registro para llevar control de gastos "todo lo relacionado con la
-- moto", independiente del crédito/financiación que ya vive en `motorcycle` /
-- `motorcycle_payment`.
--
-- Esto adelanta a la fase actual parte de lo que `05-requisitos-funcionales.md`
-- había dejado para Fase 2 (gastos de moto: seguros, mantenimiento,
-- documentos), y coincide con la segunda tabla de `Deuda_Aleja.xlsx`
-- (SOAT/pase/GPS) que `01-analisis-excel.md` ya había identificado como un
-- concepto separado del crédito de la moto.
--
-- A diferencia de `motorcycle_payment`, este registro NO mantiene un saldo
-- acumulado — es un log categorizado que se agrega (suma por categoría/mes)
-- al leer, no al escribir. No hace falta un trigger: no hay una cifra
-- "corriente" que deba quedar siempre consistente, como sí pasa con
-- `saldo_financiacion` o `total_ahorrado` (regla de CLAUDE.md: el saldo se
-- calcula en backend, pero aquí no hay "saldo" — solo una suma de reporte).
-- ============================================================================

create table motorcycle_expense (
  id uuid primary key default gen_random_uuid(),
  motorcycle_id uuid not null references motorcycle(id),
  categoria text not null check (categoria in (
    'soat', 'tecnomecanica', 'pastillas', 'correa', 'seguro', 'mantenimiento', 'otro'
  )),
  monto numeric(14,2) not null check (monto > 0),
  fecha date not null,
  descripcion text,
  estado text not null default 'activo' check (estado in ('activo', 'anulado')),
  created_at timestamptz not null default now()
);
create index idx_motorcycle_expense_moto_fecha on motorcycle_expense(motorcycle_id, fecha);

-- RLS: mismo patrón que motorcycle_payment (0001) — no tiene titular_id
-- directo, se valida vía el padre `motorcycle`. El grant a `authenticated`
-- ya lo cubre `alter default privileges` de 0004_grants.sql.
alter table motorcycle_expense enable row level security;
create policy "own_via_motorcycle" on motorcycle_expense
  for all
  using (motorcycle_id in (
    select m.id from motorcycle m join titular t on t.id = m.titular_id
    where t.user_id = auth.uid()))
  with check (motorcycle_id in (
    select m.id from motorcycle m join titular t on t.id = m.titular_id
    where t.user_id = auth.uid()));
