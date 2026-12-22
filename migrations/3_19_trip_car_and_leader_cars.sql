-- 3.19 applied on Ali's «تحديث القاعدة البيانات» 2026-12-22
create or replace function public.hr_trip_submit(p_token text, p_trip jsonb)
 returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare
  p jsonb := hr_private.need(p_token); r text := p->>'role';
  staff boolean := r in ('admin', 'hr', 'hrmanager');
  v jsonb; e jsonb; rid text := gen_random_uuid()::text; comp jsonb; car jsonb;
begin
  if r in ('management', 'kiosk') then raise exception 'ليست لديك صلاحية لهذا الإجراء.'; end if;
  select coalesce(jsonb_object_agg(key, value), '{}'::jsonb) into v from jsonb_each(coalesce(p_trip, '{}'::jsonb))
    where key in ('employee_id', 'destination', 'district', 'purpose', 'start_date', 'end_date', 'start_time', 'end_time', 'vehicle_id', 'driver_id', 'companions', 'notes');
  -- معلومات السيارة (3.19): نوعها وصاحبها ورقمها وصورتها
  select coalesce(jsonb_object_agg(key, value), '{}'::jsonb) into car from jsonb_each(coalesce(p_trip, '{}'::jsonb))
    where key in ('car_type', 'car_owner_id', 'car_model', 'car_plate', 'car_color', 'car_photo') and jsonb_typeof(value) = 'string' and value #>> '{}' <> '';
  if coalesce(car->>'car_type', '') not in ('', 'personal', 'company') then raise exception 'نوع السيارة غير صحيح.'; end if;
  if car ? 'car_plate' and car->>'car_plate' !~ '^[0-9٠-٩]{1,8}$' then raise exception 'اكتب رقم السيارة بالأرقام.'; end if;
  if car ? 'car_photo' and (left(car->>'car_photo', 11) <> 'data:image/' or length(car->>'car_photo') > 300000) then raise exception 'صورة السيارة كبيرة أو غير صالحة.'; end if;
  if car ? 'car_owner_id' and not staff and not (car->>'car_owner_id' = any(hr_private.scope_ids(p))) then raise exception 'صاحب السيارة ليس من فريقك.'; end if;
  if car ? 'car_model' then car := car || jsonb_build_object('car_model', left(car->>'car_model', 40)); end if;
  if car ? 'car_color' then car := car || jsonb_build_object('car_color', left(car->>'car_color', 20)); end if;
  v := v || car;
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
  if coalesce(v->>'vehicle_id', '') <> '' and coalesce((select (hr_private.unseal('vehicles', data)->>'condition_score')::numeric from hr_rows where tbl = 'vehicles' and id = v->>'vehicle_id'), 100) < 50 then
    raise exception 'هذه السيارة غير صالحة للطلعات حسب آخر فحص. اختر سيارة أخرى أو أصلحها أولاً.'; end if;
  v := v || jsonb_build_object('id', rid, 'end_date', coalesce(v->>'end_date', v->>'start_date'), 'companions', comp,
    'purpose', left(v->>'purpose', 300), 'notes', left(coalesce(v->>'notes', ''), 300),
    'status', 'معلّقة', 'requested_by', p->>'id', 'requested_name', p->>'full_name', 'created_at', now());
  if hr_private.two_stage(e) and p->>'employee_id' in (e->>'team_leader_id', e->>'direct_manager_id') then
    v := v || jsonb_build_object('lead_status', 'موافق', 'lead_by', p->>'id', 'lead_at', now(), 'lead_name', p->>'full_name');
    if p->>'employee_id' = e->>'direct_manager_id' then
      v := v || jsonb_build_object('mgr_status', 'موافق', 'mgr_by', p->>'id', 'mgr_at', now(), 'mgr_name', p->>'full_name');
    end if;
  elsif hr_private.approver(e) = p->>'employee_id' then
    v := v || jsonb_build_object('mgr_status', 'موافق', 'mgr_by', p->>'id', 'mgr_at', now(), 'mgr_name', p->>'full_name');
  end if;
  insert into hr_rows (tbl, id, data) values ('trips', rid, hr_private.seal('trips', v));
  perform hr_private.audit(p, 'trips', 'INSERT', null, v - 'car_photo');
  perform hr_private.notify('trips');
  return v;
end $function$;

create or replace function public.hr_car_submit_for(p_token text, p_emp text, p_has boolean, p_car jsonb default null, p_photos jsonb default null)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare p jsonb := hr_private.need(p_token); r text := p->>'role'; staff boolean := r in ('admin','hr','hrmanager');
  me jsonb; d jsonb; l jsonb; ph jsonb;
begin
  select data into me from hr_rows where tbl = 'employees' and id = p_emp;
  if me is null then raise exception 'الموظف غير موجود.'; end if;
  d := hr_private.unseal('employees', me);
  if not staff and not (r = 'leader' and d->>'team_leader_id' = p->>'employee_id') then raise exception 'تُضاف السيارة لأعضاء فريقك فقط.'; end if;
  if d ? 'upd_pending' then raise exception 'لهذا الموظف معلومات بانتظار اعتماد الموارد البشرية.'; end if;
  if not coalesce(p_has, false) then
    d := d || jsonb_build_object('has_car', false, 'car_answer', 'لا يوجد', 'car_answer_at', now());
    update hr_rows set data = hr_private.seal('employees', d), updated_at = now() where tbl = 'employees' and id = p_emp;
    perform hr_private.audit(p, 'employees', 'UPDATE', jsonb_build_object('id', p_emp), jsonb_build_object('id', p_emp, 'note', 'سُجّل: لا يملك سيارة'));
    perform hr_private.notify('employees'); return jsonb_build_object('ok', true, 'answer', 'لا يوجد');
  end if;
  if jsonb_typeof(p_car) <> 'object' then raise exception 'اكتب معلومات السيارة.'; end if;
  select coalesce(jsonb_object_agg(key, left(value #>> '{}', 120)), '{}'::jsonb) into l from jsonb_each(p_car)
    where key in ('car_class','model','color','plate_number','governorate_ar','plate_letter_ar','owner_name_on_card','ownership_type','registration_expiry','license_expiry','has_license','model_year');
  if coalesce(l->>'model','') = '' or coalesce(l->>'plate_number','') = '' then raise exception 'اكتب نوع السيارة ورقمها.'; end if;
  if l ? 'has_license' then l := l || jsonb_build_object('has_license', (l->>'has_license') in ('true','نعم','1')); end if;
  if jsonb_typeof(p_photos) <> 'array' or jsonb_array_length(p_photos) not between 1 and 4
     or exists (select 1 from jsonb_array_elements_text(p_photos) x where left(x, 11) <> 'data:image/' or length(x) > 450000)
  then raise exception 'أضف صورة للسيارة (من 1 إلى 4 صور).'; end if;
  select jsonb_agg(jsonb_build_object('path', x, 'name', 'صورة السيارة ' || n, 'at', now())) into ph from jsonb_array_elements_text(p_photos) with ordinality t(x, n);
  d := (d - 'upd') || jsonb_build_object('car_answer', 'نعم', 'car_answer_at', now(), 'car_photos_pending', ph,
    'upd_pending', jsonb_build_object('data', '{}'::jsonb, 'car', l, 'at', now(), 'scope', '["car"]'::jsonb, 'by', p->>'full_name'));
  update hr_rows set data = hr_private.seal('employees', d), updated_at = now() where tbl = 'employees' and id = p_emp;
  perform hr_private.audit(p, 'employees', 'UPDATE', jsonb_build_object('id', p_emp), jsonb_build_object('id', p_emp, 'note', format('أضاف %s معلومات سيارة بانتظار الاعتماد', p->>'full_name')));
  perform hr_private.notify('employees');
  return jsonb_build_object('ok', true, 'answer', 'نعم');
end $$;
revoke all on function public.hr_car_submit_for(text, text, boolean, jsonb, jsonb) from public;
grant execute on function public.hr_car_submit_for(text, text, boolean, jsonb, jsonb) to anon, authenticated;
