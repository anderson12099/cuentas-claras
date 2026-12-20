-- ============================================================================
-- Apariencia por login (REQUISITO DEL USUARIO 2026-12-19: tipo de letra,
-- colores, logo y nombre de la app). SUPUESTO: es por login, no por
-- dispositivo — el celular y la web se ven igual.
-- NULL = valor por defecto (globals.css / logo de siempre). Las mismas reglas
-- de los CHECK las aplica src/lib/appearance.ts antes de escribir y al leer.
-- El logo se guarda como data URL (≤200 KB de imagen) en la misma fila: la
-- política RLS "own_by_user" de 0015 ya lo cubre, sin bucket de Storage.
-- Idempotente: se puede correr dos veces sin error.
-- ============================================================================

alter table user_settings
  add column if not exists font_key text,
  add column if not exists color_primary text,
  add column if not exists color_accent text,
  add column if not exists logo_data_url text,
  add column if not exists app_name text;

alter table user_settings drop constraint if exists user_settings_font_key_check;
alter table user_settings add constraint user_settings_font_key_check
  check (font_key in ('manrope', 'inter', 'nunito', 'dm_sans', 'source_sans', 'lora'));

alter table user_settings drop constraint if exists user_settings_color_primary_check;
alter table user_settings add constraint user_settings_color_primary_check
  check (color_primary ~ '^#[0-9a-f]{6}$');

alter table user_settings drop constraint if exists user_settings_color_accent_check;
alter table user_settings add constraint user_settings_color_accent_check
  check (color_accent ~ '^#[0-9a-f]{6}$');

-- Solo PNG/JPEG/WebP en base64 (sin SVG: puede llevar scripts). 200 KB en
-- base64 son ≈273.100 caracteres; 280.000 deja margen para el prefijo.
alter table user_settings drop constraint if exists user_settings_logo_check;
alter table user_settings add constraint user_settings_logo_check
  check (char_length(logo_data_url) <= 280000
         and logo_data_url ~ '^data:image/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$');

alter table user_settings drop constraint if exists user_settings_app_name_check;
alter table user_settings add constraint user_settings_app_name_check
  check (app_name = btrim(app_name) and char_length(app_name) between 1 and 30);
