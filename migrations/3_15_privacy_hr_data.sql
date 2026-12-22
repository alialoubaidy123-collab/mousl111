-- 3.15: قاعدة بيانات الموظفين للموارد البشرية فقط.
-- غير الموارد البشرية (المدير، الإدارة، القائد، الموظف) يرى سجله كاملاً فقط، ومن غيره الاسم وما تحتاجه الشاشات (الفريق والدوام ومسار الموافقة) دون الهاتف والصورة والعنوان الوظيفي.
-- الإدارة والمشرفون الذين كانوا يرون كل السجلات صاروا يرون هذه الحقول المختصرة فقط. لم يُطبَّق بعد: ينتظر موافقة علي.
create or replace function public.hr_data(p_token text)
 returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare p jsonb := hr_private.need(p_token); r text := p->>'role'; ids text[]; people text[]; res jsonb;
  staff boolean := r in ('admin', 'hr', 'hrmanager');
begin
  ids := hr_private.scope_ids(p);
  if ids is null and staff then
    select coalesce(jsonb_object_agg(tbl, arr), '{}'::jsonb) into res from (
      select tbl, jsonb_agg(case when tbl = 'profiles' then data - 'pass' - 'tfa' when tbl = 'documents' then hr_private.unseal(tbl, data) - 'file'
        when tbl = 'face_profiles' then (hr_private.unseal(tbl, data) - 'descriptors') || jsonb_build_object('n', jsonb_array_length(coalesce(hr_private.unseal(tbl, data)->'descriptors', '[]'::jsonb)))
        when tbl = 'proofs' then hr_private.unseal(tbl, data) - 'photo'
        else hr_private.unseal(tbl, data) end order by updated_at desc) arr from hr_rows where tbl <> 'attphoto' and (tbl <> 'proofs' or data->>'date' >= to_char(now() - interval '62 days', 'YYYY-MM-DD')) group by tbl) x;
    res := res || jsonb_build_object('audit_log', coalesce((select jsonb_agg(hr_private.unaudit(data) order by id desc) from (select id, data from hr_audit order by id desc limit 400) a), '[]'::jsonb));
    return res;
  end if;
  if ids is null then
    -- الإدارة والمشرف: نطاق واسع للأسماء فقط
    select array_agg(id) into ids from hr_rows where tbl = 'employees' and coalesce(data->>'status', 'مستمر') <> 'منفك';
  end if;
  select array_agg(distinct x) into people from (
    select unnest(ids) x union select data->>'team_leader_id' from hr_rows where tbl = 'employees' and id = any(ids)
    union select data->>'direct_manager_id' from hr_rows where tbl = 'employees' and id = any(ids)) s where x is not null;
  return jsonb_build_object(
    'settings', coalesce((select jsonb_agg(data) from hr_rows where tbl = 'settings'), '[]'::jsonb),
    'employees', coalesce((select jsonb_agg(case when id = p->>'employee_id' then u else jsonb_build_object('id', id, 'full_name', u->'full_name',
        'is_leader', u->'is_leader', 'status', u->'status', 'team_leader_id', u->'team_leader_id', 'direct_manager_id', u->'direct_manager_id', 'team_role', u->'team_role',
        'approver_route', u->'approver_route', 'shift_start', u->'shift_start', 'shift_end', u->'shift_end') end)
        from (select id, hr_private.unseal('employees', data) u from hr_rows where tbl = 'employees' and id = any(people)) z), '[]'::jsonb),
    'leaves', coalesce((select jsonb_agg(hr_private.unseal('leaves', data) order by updated_at desc) from hr_rows where tbl = 'leaves' and data->>'employee_id' = any(ids)
      and (coalesce(data->>'end_date', data->>'start_date') >= to_char(now() - interval '62 days', 'YYYY-MM-DD') or data->>'status' = 'معلّقة')), '[]'::jsonb),
    'documents', coalesce((select jsonb_agg(hr_private.unseal('documents', data) - 'file' order by updated_at desc) from hr_rows where tbl = 'documents' and data->>'employee_id' = p->>'employee_id'), '[]'::jsonb),
    'plans', coalesce((select jsonb_agg(hr_private.unseal('plans', data) order by data->>'date' desc) from hr_rows where tbl = 'plans' and data->>'date' >= to_char(now() - interval '60 days', 'YYYY-MM-DD') and (
      data->>'leader_id' = p->>'employee_id' or (r = 'manager' and data->>'leader_id' = any(ids))
      or (r = 'employee' and data->>'leader_id' = (select data->>'team_leader_id' from hr_rows where tbl = 'employees' and id = p->>'employee_id') and data->>'date' >= to_char(now() - interval '7 days', 'YYYY-MM-DD')))), '[]'::jsonb),
    'attendance', coalesce((select jsonb_agg(hr_private.unseal('attendance', data) - 'in' - 'out' - 'has_photo' order by data->>'day' desc) from hr_rows where tbl = 'attendance' and (
        (data->>'employee_id' = p->>'employee_id' and data->>'day' >= to_char(now() - interval '62 days', 'YYYY-MM-DD'))
        or (data->>'employee_id' = any(ids) and data->>'day' = to_char(now() at time zone 'Asia/Baghdad', 'YYYY-MM-DD')))), '[]'::jsonb),
    'loc', case when p->>'role' = 'leader' then coalesce(hr_private.team_loc(p), '[]'::jsonb) else '[]'::jsonb end,
    'loc_pending', coalesce((select (data->>'req_at')::timestamptz > coalesce((data->>'at')::timestamptz, 'epoch') from hr_rows where tbl = 'loc' and id = p->>'employee_id'), false),
    'face_ready', exists (select 1 from hr_rows where tbl = 'face_profiles' and id = p->>'employee_id'),
    'duties', coalesce((select jsonb_agg(hr_private.unseal('duties', data) order by data->>'date') from hr_rows where tbl = 'duties' and (data->>'employee_id' = any(ids) or data->>'employee_id' = p->>'employee_id')
      and data->>'date' >= to_char(now() - interval '62 days', 'YYYY-MM-DD')), '[]'::jsonb),
    'proofs', case when r in ('leader', 'manager') then coalesce((select jsonb_agg(hr_private.unseal('proofs', data) - 'photo' order by data->>'at' desc) from hr_rows where tbl = 'proofs'
      and data->>'date' >= to_char(now() - interval '31 days', 'YYYY-MM-DD') and (data->>'leader_id' = p->>'employee_id' or (r = 'manager' and data->>'leader_id' = any(ids)))), '[]'::jsonb) else '[]'::jsonb end,
    'vehicles', coalesce((select jsonb_agg(hr_private.unseal('vehicles', data) - 'photos' - 'documents' - 'monthly_notes') from hr_rows where tbl = 'vehicles' and data->>'employee_id' = p->>'employee_id'), '[]'::jsonb),
    'trips', '[]'::jsonb, 'warnings', '[]'::jsonb, 'audit_log', '[]'::jsonb, 'face_profiles', '[]'::jsonb,
    'profiles', jsonb_build_array(p - 'pass' - 'tfa'));
end $function$;
