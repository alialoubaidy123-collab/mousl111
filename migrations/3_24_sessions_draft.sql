-- 3.24 (طُبّقت 2026-12-22 بموافقة علي «طبق وانشر»): الموارد البشرية تنهي جلسات أي موظف، جلسة جلسة أو كلها، وتشيل أجهزة الإشعارات.
-- تضيف دالة واحدة hr_sess. لا تغيّر الجداول. إنهاء الجلسة = حذف صفها من hr_sessions، فيُطلب من الموظف الدخول من جديد على ذلك الجهاز.
create or replace function public.hr_sess(p_token text, p_name text, p_args jsonb default '{}'::jsonb)
 returns jsonb language plpgsql security definer set search_path to 'public' as $f$
declare p jsonb := hr_private.need(p_token); staff boolean := p->>'role' in ('admin', 'hr', 'hrmanager'); a jsonb := coalesce(p_args, '{}'::jsonb); v jsonb; n int := 0;
begin
  if not staff then raise exception 'للموارد البشرية فقط.'; end if;
  select data into v from hr_rows where tbl = 'profiles' and id = a->>'p_user';
  if v is null then raise exception 'الحساب غير موجود.'; end if;
  if v->>'role' = 'admin' and p->>'role' <> 'admin' then raise exception 'حساب مدير النظام لا يعدّله إلا مدير النظام.'; end if;
  if p_name = 'end' then
    if coalesce((a->>'p_all')::boolean, false) then
      delete from hr_sessions where pid = v->>'id' and token <> hr_private.th(p_token);
    else
      if coalesce(a->>'p_sid', '') !~ '^.{12}$' then raise exception 'الجلسة غير محددة.'; end if;
      delete from hr_sessions where pid = v->>'id' and left(token, 12) = a->>'p_sid' and token <> hr_private.th(p_token);
    end if;
    get diagnostics n = row_count;
    perform hr_private.audit(p, 'profiles', 'UPDATE', jsonb_build_object('id', v->>'id'), jsonb_build_object('id', v->>'id', 'note', 'إنهاء ' || n || ' جلسة'));
    return jsonb_build_object('ok', true, 'ended', n);
  elsif p_name = 'push_list' then
    return coalesce((select jsonb_agg(jsonb_build_object('id', id, 'ua', data->>'ua', 'at', updated_at) order by updated_at desc) from hr_rows where tbl = 'push_subs' and data->>'profile_id' = v->>'id'), '[]'::jsonb);
  elsif p_name = 'push_remove' then
    delete from hr_rows where tbl = 'push_subs' and data->>'profile_id' = v->>'id' and (coalesce((a->>'p_all')::boolean, false) or id = a->>'p_id');
    get diagnostics n = row_count;
    return jsonb_build_object('ok', true, 'removed', n);
  end if;
  raise exception 'عملية غير معروفة';
end $f$;
revoke all on function public.hr_sess(text, text, jsonb) from public; grant execute on function public.hr_sess(text, text, jsonb) to anon, authenticated;
