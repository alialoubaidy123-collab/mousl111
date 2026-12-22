-- طُبِّق 2026-12-22 بطلب علي «اصلحها جميعاً» (migration sec_ping_hide_count_and_tfa_staff_on).
create or replace function public.hr_ping() returns jsonb language sql stable security definer set search_path to 'public' as $$
  select jsonb_build_object('ok', true, 'version', 24, 'encrypted', hr_private.key() is not null,
    'profiles', case when exists (select 1 from hr_rows where tbl = 'profiles') then 1 else 0 end,
    'app_host', hr_private.app_host(), 'org', (select data->>'org_name' from hr_rows where tbl = 'settings' limit 1));
$$;
update hr_rows set data = data || '{"tfa_staff": true}'::jsonb, updated_at = now() where tbl = 'settings';
