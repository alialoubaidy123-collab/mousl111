-- 3.22b مسودات لم تُطبَّق بعد: تنتظر موافقة علي.
-- 1) الموارد البشرية تعتمد الطلعة نيابةً عن القائد والمسؤول المباشر. 2) المرافقون في الطلعة 2 كحد أقصى.
-- 3) قائد الفريق يزيل معلومات سيارة عضو في فريقه (والموارد البشرية). 4) إعفاء موظف من الموقع (حكم نمير والباك اوفيس).
-- 5) أوفر تايم للباك اوفيس فقط.
do $m$
declare d text; n text;
begin
  -- (1)
  d := pg_get_functiondef('public.hr_trip_decide(text,text,boolean,text)'::regprocedure);
  n := replace(d, $q$    if p_approve and coalesce(t->>'mgr_status', '') <> 'موافق' then raise exception 'الطلب لم يمر على المسؤول المباشر بعد.'; end if;
    patch := jsonb_build_object($q$, $q$    patch := '{}'::jsonb;
    if p_approve and coalesce(t->>'mgr_status', '') <> 'موافق' then
      patch := jsonb_build_object('mgr_status', 'موافق', 'mgr_by', p->>'id', 'mgr_at', now(), 'mgr_name', (p->>'full_name') || ' (الموارد البشرية نيابةً)', 'on_behalf', true);
      if coalesce(t->>'lead_status', '') = '' and hr_private.two_stage(e) then
        patch := patch || jsonb_build_object('lead_status', 'موافق', 'lead_by', p->>'id', 'lead_at', now(), 'lead_name', (p->>'full_name') || ' (الموارد البشرية نيابةً)'); end if;
    end if;
    patch := patch || jsonb_build_object($q$);
  if n = d then raise exception 'trip_decide patch failed'; end if;
  execute n;
  -- (2)
  d := pg_get_functiondef('public.hr_trip_submit(text,jsonb)'::regprocedure);
  n := replace(replace(d, 'jsonb_array_length(comp) > 10', 'jsonb_array_length(comp) > 2 or jsonb_array_length(comp) < 1'), 'المرافقون 10 كحد أقصى.', 'المرافقون شخص أو شخصان.');
  if n = d then raise exception 'trip_submit patch failed'; end if;
  execute n;
  -- (4) متابعة الموقع
  d := pg_get_functiondef('hr_private.track_window(text)'::regprocedure);
  n := replace(d, E'  if p_emp is null then return null; end if;\n', E'  if p_emp is null then return null; end if;\n  if coalesce((hr_private.unseal(''employees'', (select data from hr_rows where tbl = ''employees'' and id = p_emp))->>''no_location'')::boolean, false) then return null; end if;\n');
  if n = d then raise exception 'track_window patch failed'; end if;
  execute n;
  -- (4) البصمة: بلا موقع العمل والدقة والقفزة لمن أُعفي، وتبقى بصمة الوجه وكشف برنامج الموقع المزيف
  d := pg_get_functiondef('hr_private.att_check(jsonb,jsonb)'::regprocedure);
  n := replace(d, E'  if lat is null or lng is null then raise exception', E'  if coalesce((e->>''no_location'')::boolean, false) then best := jsonb_build_object(''name'', ''معفى من الموقع''); bd := 0; det := det || jsonb_build_object(''no_location'', true); else\n  if lat is null or lng is null then raise exception');
  n := replace(n, E'  select data into fp from hr_rows where tbl = ''face_profiles''', E'  end if;\n  select data into fp from hr_rows where tbl = ''face_profiles''');
  if n = d then raise exception 'att_check patch failed'; end if;
  execute n;
end $m$;

-- (3) إزالة معلومات السيارة: الموارد البشرية أو قائد فريق الموظف فقط. يُحذف سجل المركبة ويصير «ليس لديه سيارة»، ويُسجَّل في سجل العمليات.
create or replace function public.hr_car_remove(p_token text, p_emp text)
 returns jsonb language plpgsql security definer set search_path to 'public' as $f$
declare p jsonb := hr_private.need(p_token); r text := p->>'role'; staff boolean := r in ('admin', 'hr', 'hrmanager'); e jsonb; n int;
begin
  select hr_private.unseal('employees', data) into e from hr_rows where tbl = 'employees' and id = p_emp;
  if e is null then raise exception 'الموظف غير موجود.'; end if;
  if not (staff or (r = 'leader' and e->>'team_leader_id' = p->>'employee_id')) then raise exception 'إزالة معلومات السيارة للموارد البشرية أو قائد فريق الموظف فقط.'; end if;
  perform hr_private.audit(p, 'vehicles', 'DELETE', jsonb_build_object('employee_id', p_emp), null);
  delete from hr_rows where tbl = 'vehicles' and data->>'employee_id' = p_emp; get diagnostics n = row_count;
  update hr_rows set data = hr_private.seal('employees', hr_private.unseal('employees', data) || jsonb_build_object('has_car', false)), updated_at = now() where tbl = 'employees' and id = p_emp;
  perform hr_private.notify('vehicles');
  return jsonb_build_object('ok', true, 'removed', n);
end $f$;
revoke all on function public.hr_car_remove(text, text) from public; grant execute on function public.hr_car_remove(text, text) to anon, authenticated;

-- (5) أوفر تايم للباك اوفيس فقط: يقدّم الموظف (العنوان الوظيفي أو القسم فيه «باك» أو back office) التاريخ والساعات والسبب،
-- يوافق المسؤول المباشر ثم تعتمده الموارد البشرية.
create or replace function public.hr_ot(p_token text, p_name text, p_args jsonb default '{}'::jsonb)
 returns jsonb language plpgsql security definer set search_path to 'public' as $f$
declare p jsonb := hr_private.need(p_token); r text := p->>'role'; me text := p->>'employee_id'; staff boolean := r in ('admin', 'hr', 'hrmanager');
  a jsonb := coalesce(p_args, '{}'::jsonb); e jsonb; rid text; rw jsonb; h numeric;
begin
  if p_name = 'submit' then
    select hr_private.unseal('employees', data) into e from hr_rows where tbl = 'employees' and id = me;
    if e is null or concat_ws(' ', e->>'job_title', e->>'actual_role', e->>'department', e->>'team_role') !~* 'باك|back' then raise exception 'الأوفر تايم للباك اوفيس فقط.'; end if;
    if coalesce(a->>'p_date', '') !~ '^\d{4}-\d{2}-\d{2}$' then raise exception 'حدّد اليوم.'; end if;
    h := nullif(a->>'p_hours', '')::numeric; if h is null or h <= 0 or h > 12 then raise exception 'الساعات من 0.5 إلى 12.'; end if;
    if length(coalesce(a->>'p_reason', '')) < 3 then raise exception 'اكتب سبب العمل الإضافي.'; end if;
    rid := gen_random_uuid()::text;
    insert into hr_rows (tbl, id, data) values ('overtime', rid, jsonb_build_object('id', rid, 'employee_id', me, 'name', p->>'full_name', 'date', a->>'p_date', 'hours', h,
      'reason', left(a->>'p_reason', 300), 'manager_id', e->>'direct_manager_id', 'status', 'معلّق', 'created_at', now()));
    perform hr_private.notify('overtime');
    return jsonb_build_object('ok', true, 'id', rid);
  elsif p_name = 'list' then
    return coalesce((select jsonb_agg(data order by data->>'date' desc) from hr_rows where tbl = 'overtime' and (staff or data->>'employee_id' = me or data->>'manager_id' = me)
      and data->>'date' >= to_char(now() - interval '120 days', 'YYYY-MM-DD')), '[]'::jsonb);
  elsif p_name = 'decide' then
    select data into rw from hr_rows where tbl = 'overtime' and id = a->>'p_id' for update;
    if rw is null then raise exception 'الطلب غير موجود.'; end if;
    if rw->>'status' <> 'معلّق' then raise exception 'تم البت فيه.'; end if;
    if staff then
      rw := rw || jsonb_build_object('status', case when (a->>'p_ok')::boolean then 'معتمد' else 'مرفوض' end, 'hr_by', p->>'full_name', 'hr_at', now());
      if (a->>'p_ok')::boolean and coalesce(rw->>'mgr_status', '') = '' then rw := rw || jsonb_build_object('mgr_status', 'موافق', 'mgr_name', (p->>'full_name') || ' (نيابةً)'); end if;
    elsif rw->>'manager_id' = me and coalesce(rw->>'mgr_status', '') = '' then
      rw := rw || jsonb_build_object('mgr_status', case when (a->>'p_ok')::boolean then 'موافق' else 'مرفوض' end, 'mgr_name', p->>'full_name', 'mgr_at', now());
      if not (a->>'p_ok')::boolean then rw := rw || jsonb_build_object('status', 'مرفوض'); end if;
    else raise exception 'ليس موجّهاً إليك.'; end if;
    update hr_rows set data = rw, updated_at = now() where tbl = 'overtime' and id = a->>'p_id';
    perform hr_private.audit(p, 'overtime', 'UPDATE', null, rw);
    perform hr_private.notify('overtime');
    return jsonb_build_object('ok', true);
  end if;
  raise exception 'عملية غير معروفة';
end $f$;
revoke all on function public.hr_ot(text, text, jsonb) from public; grant execute on function public.hr_ot(text, text, jsonb) to anon, authenticated;
