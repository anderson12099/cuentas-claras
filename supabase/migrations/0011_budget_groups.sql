-- ============================================================================
-- Módulo de presupuesto por porcentajes (docs/05-requisitos-funcionales.md,
-- sección agregada 2026-10-02). Modelo 50/20/20/10 fijo por ahora (Necesidades/
-- Futuro financiero/Metas/Ocio) — ver esa sección para las decisiones
-- tomadas con el usuario. Cada categoría se clasifica en un grupo; una
-- categoría sin grupo (null) simplemente no cuenta en ningún bolsillo, no
-- bloquea el registro rápido de gastos (regla 9 de CLAUDE.md).
-- ============================================================================

alter table category
  add column grupo_presupuesto text
    check (grupo_presupuesto in ('necesidades', 'futuro', 'metas', 'ocio'));

comment on column category.grupo_presupuesto is
  'Grupo del presupuesto 50/20/20/10 al que pertenece esta categoría de gasto. Null = sin clasificar, no cuenta en ningún bolsillo todavía.';

-- Clasificación inicial de las categorías ya existentes (confirmada con el
-- usuario 2026-10-02 — "Otros gastos" queda explícitamente sin clasificar,
-- y Diezmo/Gimnasio son SUPUESTO declarado, no una confirmación literal del
-- usuario, ver docs/05-requisitos-funcionales.md).
update category
set grupo_presupuesto = 'necesidades'
where tipo_movimiento in ('gasto', 'ambos')
  and estado = 'activo'
  and nombre in ('Mercado', 'Transporte', 'Arriendo', 'Servicios', 'Salud', 'Hipoteca', 'Diezmo', 'Gimnasio');

update category
set grupo_presupuesto = 'ocio'
where tipo_movimiento in ('gasto', 'ambos')
  and estado = 'activo'
  and nombre = 'Ocio';
-- 'Otros gastos' y cualquier categoría no listada arriba quedan sin
-- clasificar (grupo_presupuesto = null) a propósito.
