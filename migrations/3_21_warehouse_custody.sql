-- 3.21: صلاحية «ذمم المخزن» (طُبّق على «اوفق على كلشي» من علي 2026-12-22)
-- الموارد البشرية تمنح حساب المخزن صلاحية إضافة عهدة لذمة الموظف، بدون أن يرى قاعدة بيانات الموظفين.
-- الصلاحية: profiles.data->>'perm_custody' = 'true'، يضعها الموارد البشرية فقط (هذه الدالة).
create or replace function public.hr_custody(p_token text, p_name text, p_args jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare p jsonb := hr_private.need(p_token); r text := p->>'role'; staff boolean := r in ('admin','hr','hrmanager');
  a jsonb := coalesce(p_args, '{}'::jsonb); allowed boolean; d jsonb; item jsonb; prof jsonb;
begin
  allowed := staff or coalesce((select (data->>'perm_custody')::boolean from hr_rows where tbl = 'profiles' and id = p->>'id'), false);
  if p_name = 'grant' then
    if not staff then raise exception 'تمنح الموارد البشرية الصلاحيات فقط.'; end if;
    select data into prof from hr_rows where tbl = 'profiles' and id = a->>'p_profile';
    if prof is null then raise exception 'الحساب غير موجود.'; end if;
    update hr_rows set data = prof || jsonb_build_object('perm_custody', coalesce((a->>'p_on')::boolean, false)), updated_at = now() where tbl = 'profiles' and id = a->>'p_profile';
    perform hr_private.audit(p, 'profiles', 'UPDATE', jsonb_build_object('id', a->>'p_profile'), jsonb_build_object('id', a->>'p_profile', 'perm_custody', coalesce((a->>'p_on')::boolean, false)));
    return jsonb_build_object('ok', true);
  end if;
  if not allowed then raise exception 'ليست لديك صلاحية ذمم المخزن.'; end if;
  if p_name = 'people' then
    -- الأسماء فقط، بلا أي معلومات أخرى
    return coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'name', hr_private.unseal('employees', e.data)->>'full_name') order by hr_private.unseal('employees', e.data)->>'full_name')
      from hr_rows e where e.tbl = 'employees' and coalesce(e.data->>'status', 'مستمر') <> 'منفك'), '[]'::jsonb);
  elsif p_name = 'add' then
    select hr_private.unseal('employees', data) into d from hr_rows where tbl = 'employees' and id = a->>'p_emp';
    if d is null or d->>'status' = 'منفك' then raise exception 'الموظف غير موجود.'; end if;
    if coalesce(btrim(a->>'p_item'), '') = '' then raise exception 'اكتب اسم العهدة.'; end if;
    item := jsonb_build_object('id', gen_random_uuid()::text, 'item', left(a->>'p_item', 80), 'kind', left(coalesce(a->>'p_kind', 'جهاز'), 30),
      'serial', left(coalesce(a->>'p_serial', ''), 60), 'value', case when coalesce(a->>'p_value', '') ~ '^\d{1,12}$' then (a->>'p_value')::numeric end,
      'given_on', coalesce(nullif(a->>'p_date', ''), to_char(now() at time zone 'Asia/Baghdad', 'YYYY-MM-DD')), 'note', left(coalesce(a->>'p_note', ''), 200),
      'given_by', p->>'full_name', 'from_store', true, 'returned_on', null);
    d := d || jsonb_build_object('custody', coalesce(d->'custody', '[]'::jsonb) || jsonb_build_array(item));
    update hr_rows set data = hr_private.seal('employees', d), updated_at = now() where tbl = 'employees' and id = a->>'p_emp';
    perform hr_private.audit(p, 'employees', 'UPDATE', jsonb_build_object('id', a->>'p_emp'), jsonb_build_object('id', a->>'p_emp', 'note', 'أضاف المخزن عهدة: ' || (item->>'item')));
    perform hr_private.notify('employees');
    return item;
  end if;
  raise exception 'عملية غير معروفة.';
end $$;
revoke all on function public.hr_custody(text, text, jsonb) from public;
grant execute on function public.hr_custody(text, text, jsonb) to anon, authenticated;
