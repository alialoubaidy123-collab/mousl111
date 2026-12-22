-- 3.19 (مسودة، لا تُطبَّق إلا بموافقة علي)
-- 1) طلب الطلعة يحفظ نوع السيارة ومعلوماتها وصورتها (سيارة شخصية / سيارة الشركة)
-- 2) قائد الفريق يضيف معلومات سيارة لعضو في فريقه (لمن لديه سيارة فقط)، وتمر على الموارد البشرية للاعتماد كالمعتاد
--    الموارد البشرية تضيف لأي موظف.

-- (1) نسخة hr_trip_submit الحالية مع حقول السيارة: يُضاف السطر التالي بعد تجميع v:
--   select v || coalesce(jsonb_object_agg(key, value), '{}') from jsonb_each(p_trip) where key in ('car_type','car_owner_id','car_model','car_plate','car_color','car_photo')
--   مع التحقق: car_type in ('personal','company',''), car_plate أرقام فقط حتى 8، car_photo صورة data:image حتى 300KB، car_owner_id ضمن الفريق.
-- (يُكتب النص الكامل للدالة عند التطبيق بعد الموافقة، من تعريفها الحالي في القاعدة.)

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
  d := (d - 'upd') || jsonb_build_object('has_car', true, 'car_answer', 'نعم', 'car_answer_at', now(), 'car_photos_pending', ph,
    'upd_pending', jsonb_build_object('data', '{}'::jsonb, 'car', l, 'at', now(), 'scope', '["car"]'::jsonb, 'by', p->>'full_name'));
  update hr_rows set data = hr_private.seal('employees', d), updated_at = now() where tbl = 'employees' and id = p_emp;
  perform hr_private.audit(p, 'employees', 'UPDATE', jsonb_build_object('id', p_emp), jsonb_build_object('id', p_emp, 'note', format('أضاف %s معلومات سيارة بانتظار الاعتماد', p->>'full_name')));
  perform hr_private.notify('employees');
  return jsonb_build_object('ok', true, 'answer', 'نعم');
end $$;
revoke all on function public.hr_car_submit_for(text, text, boolean, jsonb, jsonb) from public;
grant execute on function public.hr_car_submit_for(text, text, boolean, jsonb, jsonb) to anon, authenticated;
