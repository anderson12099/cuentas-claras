-- ============================================================================
-- Ajustes por login (docs/05-requisitos-funcionales.md R7.4, R7.5; QA16-17).
-- Una fila por login; si no existe, la app usa los valores por defecto
-- (src/lib/settings.ts) — no hace falta sembrar nada. Ocultar montos y tema
-- siguen siendo por dispositivo (R7.6, R7.7), no se guardan aquí.
-- Idempotente: se puede correr dos veces sin error.
-- ============================================================================

create table if not exists user_settings (
  user_id uuid primary key references auth.users(id) default auth.uid(),
  pct_necesidades int not null default 50 check (pct_necesidades between 0 and 100),
  pct_futuro int not null default 20 check (pct_futuro between 0 and 100),
  pct_metas int not null default 20 check (pct_metas between 0 and 100),
  pct_ocio int not null default 10 check (pct_ocio between 0 and 100),
  umbral_saldo_bajo numeric(14,2) not null default 600000 check (umbral_saldo_bajo >= 0),
  meta_ahorro_pct int not null default 15 check (meta_ahorro_pct between 0 and 100),
  updated_at timestamptz not null default now(),
  constraint user_settings_pct_suma_100
    check (pct_necesidades + pct_futuro + pct_metas + pct_ocio = 100)
);

alter table user_settings enable row level security;
drop policy if exists "own_by_user" on user_settings;
create policy "own_by_user" on user_settings
  for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- 0004 deja `alter default privileges` para tablas nuevas; se repite explícito
-- por si esta migración la corre un rol distinto del que corrió 0004.
grant select, insert, update on user_settings to authenticated;
