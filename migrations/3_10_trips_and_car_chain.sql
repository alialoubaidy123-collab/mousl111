-- مسودة 3.10: طلبات الطلعات خارج الموصل + مرور طلب إضافة السيارة على قائد الفريق والمسؤول المباشر.
-- لم تُطبَّق على القاعدة الحية. تنتظر موافقة علي. لم تُجرَّب على Postgres بعد.
-- المسار نفسه المطبّق على الإجازات (hr_private.two_stage / approver / approver2):
--   موظف في فريق: قائد الفريق ← المسؤول المباشر ← الموارد البشرية
--   قائد فريق أو باك أوفيس: المسؤول المباشر ← الموارد البشرية
-- البيانات تُخزّن في hr_rows (tbl='trips') مشفّرة بـ hr_private.seal كبقية الجداول.

begin;

-- ===================== الطلعات =====================
create or replace function public.hr_trip_submit(p_token text, p_trip jsonb)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare
  p jsonb := hr_private.need(p_token); r text := p->>'role';
  staff boolean := r in ('admin', 'hr', 'hrmanager');
  v jsonb; e jsonb; rid text := gen_random_uuid()::text; comp jsonb;
begin
  if r in ('management', 'kiosk') then raise exception 'ليست لديك صلاحية لهذا الإجراء.'; end if;
  perform hr_private.rate(p);
  select coalesce(jsonb_object_agg(key, value), '{}'::jsonb) into v from jsonb_each(coalesce(p_trip, '{}'::jsonb))
    where key in ('employee_id', 'destination', 'district', 'purpose', 'start_date', 'end_date', 'start_time', 'end_time', 'vehicle_id', 'driver_id', 'companions', 'notes');
  if not staff and not (v->>'employee_id' = any(hr_private.scope_ids(p))) then raise exception 'لا يمكنك تقديم طلعة لهذا الموظف.'; end if;
  select hr_private.unseal('employees', data) into e from hr_rows where tbl = 'employees' and id = v->>'employee_id';
  if e is null or e->>'status' = 'منفك' then raise exception 'الموظف غير موجود أو منفك.'; end if;
  if coalesce(v->>'district', '') = '' then raise exception 'اختر الوجهة (القضاء أو الناحية).'; end if;
  if length(coalesce(v->>'purpose', '')) < 3 then raise exception 'اكتب غرض الطلعة.'; end if;
  if coalesce(v->>'start_date', '') !~ '^\d{4}-\d{2}-\d{2}$' then raise exception 'حدّد تاريخ الطلعة.'; end if;
  if coalesce(v->>'end_date', v->>'start_date') < v->>'start_date' then raise exception 'تاريخ العودة قبل تاريخ الخروج.'; end if;
  comp := case when jsonb_typeof(v->'companions') = 'array' then v->'companions' else '[]'::jsonb end;
  if jsonb_array_length(comp) > 10 then raise exception 'المرافقون 10 كحد أقصى.'; end if;
  if v ? 'vehicle_id' and coalesce(v->>'vehicle_id', '') <> '' and not exists (select 1 from hr_rows where tbl = 'vehicles' and id = v->>'vehicle_id') then
    raise exception 'السيارة غير مسجلة.'; end if;
  -- سيارة نتيجة فحصها أقل من 50% (أو فرامل/إطارات سيئة) لا تُخصّص لطلعة
  if coalesce(v->>'vehicle_id', '') <> '' and coalesce((select (hr_private.unseal('vehicles', data)->>'condition_score')::numeric from hr_rows where tbl = 'vehicles' and id = v->>'vehicle_id'), 100) < 50 then
    raise exception 'هذه السيارة غير صالحة للطلعات حسب آخر فحص. اختر سيارة أخرى أو أصلحها أولاً.'; end if;
  v := v || jsonb_build_object('id', rid, 'end_date', coalesce(v->>'end_date', v->>'start_date'), 'companions', comp,
    'purpose', left(v->>'purpose', 300), 'notes', left(coalesce(v->>'notes', ''), 300),
    'status', 'معلّقة', 'requested_by', p->>'id', 'requested_name', p->>'full_name', 'created_at', now());
  -- تقديم القائد أو المسؤول يُحسب موافقته، كما في الإجازات
  if hr_private.two_stage(e) and p->>'employee_id' in (e->>'team_leader_id', e->>'direct_manager_id') then
    v := v || jsonb_build_object('lead_status', 'موافق', 'lead_by', p->>'id', 'lead_at', now(), 'lead_name', p->>'full_name');
    if p->>'employee_id' = e->>'direct_manager_id' then
      v := v || jsonb_build_object('mgr_status', 'موافق', 'mgr_by', p->>'id', 'mgr_at', now(), 'mgr_name', p->>'full_name');
    end if;
  elsif hr_private.approver(e) = p->>'employee_id' then
    v := v || jsonb_build_object('mgr_status', 'موافق', 'mgr_by', p->>'id', 'mgr_at', now(), 'mgr_name', p->>'full_name');
  end if;
  insert into hr_rows (tbl, id, data) values ('trips', rid, hr_private.seal('trips', v));
  perform hr_private.audit(p, 'trips', 'INSERT', null, v);
  perform hr_private.notify('trips');
  return v;
end $$;

create or replace function public.hr_trip_decide(p_token text, p_id text, p_approve boolean, p_note text default null)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare
  p jsonb := hr_private.need(p_token); r text := p->>'role';
  staff boolean := r in ('admin', 'hr', 'hrmanager');
  t jsonb; e jsonb; patch jsonb;
begin
  select hr_private.unseal('trips', data) into t from hr_rows where tbl = 'trips' and id = p_id;
  if t is null then raise exception 'الطلب غير موجود.'; end if;
  if t->>'status' <> 'معلّقة' then raise exception 'تم البت في هذا الطلب مسبقاً.'; end if;
  select hr_private.unseal('employees', data) into e from hr_rows where tbl = 'employees' and id = t->>'employee_id';
  if staff then
    if p_approve and coalesce(t->>'mgr_status', '') <> 'موافق' then raise exception 'الطلب لم يمر على المسؤول المباشر بعد.'; end if;
    patch := jsonb_build_object('status', case when p_approve then 'موافق عليها' else 'مرفوضة' end, 'decided_by', p->>'id', 'decided_name', p->>'full_name', 'decided_at', now(), 'hr_note', left(coalesce(p_note, ''), 300));
  else
    if not (r in ('leader', 'manager') and hr_private.approver2(e, t) = p->>'employee_id') then raise exception 'هذا الطلب ليس موجّهاً إليك.'; end if;
    if coalesce(t->>'mgr_status', '') <> '' then raise exception 'الطلب لدى الموارد البشرية.'; end if;
    if hr_private.two_stage(e) and coalesce(t->>'lead_status', '') = '' then
      patch := jsonb_build_object('lead_status', case when p_approve then 'موافق' else 'مرفوض' end, 'lead_by', p->>'id', 'lead_at', now(), 'lead_name', p->>'full_name', 'lead_note', left(coalesce(p_note, ''), 300));
    else
      patch := jsonb_build_object('mgr_status', case when p_approve then 'موافق' else 'مرفوض' end, 'mgr_by', p->>'id', 'mgr_at', now(), 'mgr_name', p->>'full_name', 'mgr_note', left(coalesce(p_note, ''), 300));
    end if;
    if not p_approve then patch := patch || jsonb_build_object('status', 'مرفوضة', 'decided_by', p->>'id', 'decided_at', now()); end if;
  end if;
  update hr_rows set data = hr_private.seal('trips', t || patch), updated_at = now() where tbl = 'trips' and id = p_id;
  perform hr_private.audit(p, 'trips', 'UPDATE', t, t || patch);
  perform hr_private.notify('trips');
  return t || patch;
end $$;

create or replace function public.hr_trip_list(p_token text, p_from text default null)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare p jsonb := hr_private.need(p_token); ids text[] := hr_private.scope_ids(p);
  since text := coalesce(nullif(p_from, ''), to_char(now() - interval '62 days', 'YYYY-MM-DD'));
begin
  return coalesce((select jsonb_agg(hr_private.unseal('trips', data) order by data->>'start_date' desc) from hr_rows
    where tbl = 'trips' and data->>'start_date' >= since and (ids is null or data->>'employee_id' = any(ids))), '[]'::jsonb);
end $$;

-- ===================== مرور طلب السيارة على القائد والمسؤول =====================
-- hr_car_submit يبقى كما هو (يضع upd_pending على سجل الموظف). هذه الدالة تختم مرحلة القائد ثم المسؤول.
create or replace function public.hr_car_review(p_token text, p_emp text, p_approve boolean, p_note text default null)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare p jsonb := hr_private.need(p_token); r text := p->>'role'; d jsonb; u jsonb; patch jsonb;
begin
  if r not in ('leader', 'manager') then raise exception 'المراجعة لقائد الفريق والمسؤول المباشر.'; end if;
  select hr_private.unseal('employees', data) into d from hr_rows where tbl = 'employees' and id = p_emp;
  if d is null or not (d ? 'upd_pending') or jsonb_typeof(d->'upd_pending'->'car') <> 'object' then raise exception 'لا يوجد طلب سيارة معلّق لهذا الموظف.'; end if;
  u := d->'upd_pending';
  if hr_private.approver2(d, u) <> p->>'employee_id' then raise exception 'هذا الطلب ليس موجّهاً إليك.'; end if;
  if coalesce(u->>'mgr_status', '') <> '' then raise exception 'الطلب لدى الموارد البشرية.'; end if;
  if hr_private.two_stage(d) and coalesce(u->>'lead_status', '') = '' then
    patch := jsonb_build_object('lead_status', case when p_approve then 'موافق' else 'مرفوض' end, 'lead_name', p->>'full_name', 'lead_at', now(), 'lead_note', left(coalesce(p_note, ''), 300));
  else
    patch := jsonb_build_object('mgr_status', case when p_approve then 'موافق' else 'مرفوض' end, 'mgr_name', p->>'full_name', 'mgr_at', now(), 'mgr_note', left(coalesce(p_note, ''), 300));
  end if;
  if p_approve then
    d := jsonb_set(d, '{upd_pending}', u || patch);
  else
    d := (d - 'upd_pending' - 'car_photos_pending') || jsonb_build_object('upd_last', jsonb_build_object('status', 'rejected', 'at', now(), 'by', p->>'full_name', 'note', left(coalesce(p_note, ''), 300)));
  end if;
  update hr_rows set data = hr_private.seal('employees', d), updated_at = now() where tbl = 'employees' and id = p_emp;
  perform hr_private.audit(p, 'employees', 'UPDATE', jsonb_build_object('id', p_emp), jsonb_build_object('id', p_emp, 'note', 'مراجعة طلب سيارة: ' || case when p_approve then 'موافق' else 'مرفوض' end));
  perform hr_private.notify('employees');
  return jsonb_build_object('ok', true);
end $$;

-- طلبات السيارات المعلّقة لفريق القائد أو المسؤول (بلا الصور الكبيرة)
create or replace function public.hr_car_pending(p_token text)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare p jsonb := hr_private.need(p_token); ids text[] := hr_private.scope_ids(p);
begin
  return coalesce((select jsonb_agg(jsonb_build_object('employee_id', x.id, 'name', d->>'full_name', 'car', d->'upd_pending'->'car',
      'lead_status', d->'upd_pending'->>'lead_status', 'mgr_status', d->'upd_pending'->>'mgr_status', 'at', d->'upd_pending'->'at',
      'photos', coalesce(jsonb_array_length(d->'car_photos_pending'), 0)))
    from (select id, hr_private.unseal('employees', data) d from hr_rows where tbl = 'employees' and (ids is null or id = any(ids))) x
    where d ? 'upd_pending' and jsonb_typeof(d->'upd_pending'->'car') = 'object'), '[]'::jsonb);
end $$;

revoke all on function public.hr_trip_submit(text, jsonb), public.hr_trip_decide(text, text, boolean, text), public.hr_trip_list(text, text),
  public.hr_car_review(text, text, boolean, text), public.hr_car_pending(text) from public;
grant execute on function public.hr_trip_submit(text, jsonb), public.hr_trip_decide(text, text, boolean, text), public.hr_trip_list(text, text),
  public.hr_car_review(text, text, boolean, text), public.hr_car_pending(text) to anon, authenticated;

-- ملاحظة: info_decide داخل hr_rpc لا يتحقق من مرحلتي القائد والمسؤول قبل اعتماد السيارة.
-- الواجهة الجديدة لا تعرض الطلب على الموارد البشرية إلا بعد موافقة المسؤول، وإضافة الشرط في الخادم
-- تحتاج تعديل hr_rpc نفسه (تغيير منفصل يُراجع لاحقاً).

commit;
