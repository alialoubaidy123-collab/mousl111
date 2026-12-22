-- مسودة 3.17 (لم تُطبَّق): طلبات السلف. تُطبَّق فقط بعد موافقة علي.
-- لا تمس أي بيانات موجودة: سجلات جديدة داخل hr_rows (tbl = 'advances') ودالة جديدة hr_adv فقط.
-- الاعتماد لمسؤول الحسابات وحده: الموظف المحدد في الإعدادات (accounts_officer_id)، ولا تعتمده الموارد البشرية.
-- الموارد البشرية ترى كل الطلبات وتسجّل الاستقطاع من الراتب، ومسؤول الحسابات كذلك. الموظف يرى طلباته فقط.

create or replace function public.hr_adv(p_token text, p_name text, p_args jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare
  p jsonb := hr_private.need(p_token);
  r text := p->>'role';
  me text := p->>'employee_id';
  staff boolean := r in ('admin', 'hr', 'hrmanager');
  a jsonb := coalesce(p_args, '{}'::jsonb);
  st jsonb; officer text; acc boolean; rid text; rw jsonb; amt bigint; mon int; paid bigint; e jsonb;
begin
  if r = 'kiosk' then raise exception 'غير متاح لهذا الحساب.'; end if;
  select hr_private.unseal('settings', data) into st from hr_rows where tbl = 'settings' limit 1;
  officer := nullif(st->>'accounts_officer_id', '');
  acc := officer is not null and me = officer;

  if p_name = 'whoami' then
    return jsonb_build_object('accounts', acc, 'staff', staff, 'officer_set', officer is not null,
      'officer_name', (select hr_private.unseal('employees', data)->>'full_name' from hr_rows where tbl = 'employees' and id = officer));

  elsif p_name = 'request' then
    if me is null then raise exception 'حسابك غير مرتبط بسجل موظف.'; end if;
    if officer is null then raise exception 'لم تحدد الموارد البشرية مسؤول الحسابات بعد.'; end if;
    amt := nullif(regexp_replace(coalesce(a->>'p_amount', ''), '[^0-9]', '', 'g'), '')::bigint;
    mon := coalesce(nullif(a->>'p_months', '')::int, 1);
    if amt is null or amt < 1000 or amt > 100000000 then raise exception 'اكتب مبلغ السلفة بالدينار.'; end if;
    if mon < 1 or mon > 24 then raise exception 'عدد أشهر الاستقطاع من 1 إلى 24.'; end if;
    if exists (select 1 from hr_rows where tbl = 'advances' and data->>'employee_id' = me and data->>'status' = 'بانتظار الحسابات') then
      raise exception 'لديك طلب سلفة بانتظار موافقة الحسابات.'; end if;
    select hr_private.unseal('employees', data) into e from hr_rows where tbl = 'employees' and id = me;
    rid := gen_random_uuid()::text;
    insert into hr_rows (tbl, id, data) values ('advances', rid, jsonb_build_object('id', rid, 'employee_id', me, 'name', coalesce(e->>'full_name', p->>'full_name'),
      'amount', amt, 'months', mon, 'monthly', ceil(amt::numeric / mon)::bigint, 'reason', left(coalesce(a->>'p_reason', ''), 300),
      'status', 'بانتظار الحسابات', 'paid', 0, 'payments', '[]'::jsonb, 'date', to_char(now() at time zone 'Asia/Baghdad', 'YYYY-MM-DD'), 'created_at', now()));
    perform hr_private.audit(p, 'advances', 'INSERT', null, jsonb_build_object('id', rid, 'amount', amt));
    perform hr_private.notify('advances');
    return jsonb_build_object('ok', true, 'id', rid);

  elsif p_name = 'list' then
    return coalesce((select jsonb_agg(data order by data->>'created_at' desc) from hr_rows where tbl = 'advances'
      and (staff or acc or data->>'employee_id' = me)), '[]'::jsonb);

  elsif p_name = 'pending_count' then
    return jsonb_build_object('n', case when acc then (select count(*) from hr_rows where tbl = 'advances' and data->>'status' = 'بانتظار الحسابات') else 0 end);

  elsif p_name = 'decide' then
    if not acc then raise exception 'يعتمد السلفة مسؤول الحسابات فقط.'; end if;
    select data into rw from hr_rows where tbl = 'advances' and id = a->>'p_id' for update;
    if rw is null then raise exception 'الطلب غير موجود.'; end if;
    if rw->>'status' <> 'بانتظار الحسابات' then raise exception 'سبق البت في هذا الطلب.'; end if;
    if rw->>'employee_id' = me then raise exception 'لا يعتمد مسؤول الحسابات سلفته بنفسه.'; end if;
    update hr_rows set data = rw || jsonb_build_object('status', case when (a->>'p_ok')::boolean then 'معتمدة' else 'مرفوضة' end,
        'decided_by', p->>'full_name', 'decided_at', now(), 'decision_note', left(coalesce(a->>'p_note', ''), 300)), updated_at = now()
      where tbl = 'advances' and id = a->>'p_id';
    perform hr_private.audit(p, 'advances', 'UPDATE', rw, null);
    perform hr_private.notify('advances');
    return jsonb_build_object('ok', true);

  elsif p_name = 'pay' then
    -- تسجيل قسط مستقطع من الراتب
    if not (staff or acc) then raise exception 'للموارد البشرية ومسؤول الحسابات.'; end if;
    select data into rw from hr_rows where tbl = 'advances' and id = a->>'p_id' for update;
    if rw is null or rw->>'status' not in ('معتمدة') then raise exception 'السلفة غير معتمدة أو مسددة.'; end if;
    amt := nullif(regexp_replace(coalesce(a->>'p_amount', ''), '[^0-9]', '', 'g'), '')::bigint;
    if amt is null or amt < 1 then raise exception 'اكتب مبلغ القسط.'; end if;
    if coalesce(a->>'p_month', '') !~ '^\d{4}-\d{2}$' then raise exception 'حدد شهر الاستقطاع.'; end if;
    paid := coalesce((rw->>'paid')::bigint, 0) + amt;
    if paid > (rw->>'amount')::bigint then raise exception 'المبلغ أكبر من المتبقي.'; end if;
    update hr_rows set data = rw || jsonb_build_object('paid', paid,
        'payments', coalesce(rw->'payments', '[]'::jsonb) || jsonb_build_array(jsonb_build_object('month', a->>'p_month', 'amount', amt, 'by', p->>'full_name', 'at', now())),
        'status', case when paid >= (rw->>'amount')::bigint then 'مسددة' else 'معتمدة' end), updated_at = now()
      where tbl = 'advances' and id = a->>'p_id';
    perform hr_private.audit(p, 'advances', 'UPDATE', rw, null);
    perform hr_private.notify('advances');
    return jsonb_build_object('ok', true, 'paid', paid);

  else
    raise exception 'عملية غير معروفة.';
  end if;
end $$;

revoke all on function public.hr_adv(text, text, jsonb) from public;
grant execute on function public.hr_adv(text, text, jsonb) to anon, authenticated, service_role;
